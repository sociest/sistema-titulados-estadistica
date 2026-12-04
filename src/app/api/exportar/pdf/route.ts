import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { aFiltroEnum } from "@/lib/filtros";
import { personas } from "@/db/schema";
import { and, eq, or, sql, type SQL } from "drizzle-orm";
import { exigirAdminOKardex, errorInterno, leerSesionVigente } from "@/lib/guards";
import { registrarAuditoria } from "@/lib/auditoria";
import { verificarDescarga } from "@/lib/descargas";
import { generarReportePdf } from "@/lib/reportePdf";
import { z } from "zod";

export const dynamic = "force-dynamic";
// pdfkit y xlsx son pesados; el runtime debe ser Node, no Edge.
export const runtime = "nodejs";

const firmaSchema = z.object({
  grado: z.string().trim().min(1, "Grado académico obligatorio").max(80, "Grado académico demasiado largo"),
  nombre: z.string().trim().min(1, "Nombre obligatorio").max(120, "Nombre demasiado largo"),
  cargo: z.string().trim().min(1, "Cargo en la institución obligatorio").max(120, "Cargo demasiado largo"),
});

/**
 * GET /api/exportar/pdf  (ADMIN / KARDEX)
 *
 * Exporta el dashboard completo a PDF, generado EN MEMORIA (nunca en disco), como exige
 * `important.md` §2. Es la evidencia que pide la especificación (apartado 3.3):
 * "Exportar el dashboard completo a PDF para incluir como evidencia en el informe de
 * acreditación".
 *
 * Antes solo existía `window.print()`, que abre el diálogo del navegador y no produce
 * un archivo.
 *
 * Parámetros:
 *   vista=TITULADOS|EGRESADOS|COMPARATIVO
 *   sector, modalidad, anioMin, anioMax  → mismos filtros que el dashboard
 *   conDetalle=1                       → agrega la tabla de registros
 *   cargo, nombre                      → datos para la firma del informe
 *
 * NOTA SOBRE PRIVACIDAD: este PDF es una descarga autenticada de la base completa y su
 * destinatario es la Carrera, que es la finalidad declarada del sistema. A diferencia de
 * `/api/dashboard`, que solo devuelve agregados, este documento incluye datos
 * personales porque quien lo descarga tiene rol admin y necesita la base para acreditar.
 * Lo que sí lleva es firma de descarga temporal (A.8.12) y registro en auditoría.
 */

export async function GET(req: NextRequest) {
  const denegado = await exigirAdminOKardex(req);
  if (denegado) return denegado;

  try {
    const sp = new URL(req.url).searchParams;

    // Firma de descarga: liga este archivo a esta sesión y a los próximos minutos.
    const sesion = await leerSesionVigente(req);
    if (!sesion) return NextResponse.json({ error: "Debe iniciar sesión" }, { status: 401 });

    const firma = verificarDescarga(
      "/api/exportar/pdf",
      sp.get("sig"),
      sp.get("exp") ? Number(sp.get("exp")) : null,
      sp.get("sub"),
      String(sesion.sub),
      sp
    );
    if (!firma.valida) {
      await registrarAuditoria({
        accion: "exportar",
        entidad: "dashboard",
        idUsuario: sesion.sub,
        detalles: `PDF rechazado por firma inválida (motivo: ${firma.motivo})`,
        req,
      });
      return NextResponse.json(
        {
          error:
            firma.motivo === "expirada"
              ? "El enlace de descarga expiró. Genere uno nuevo."
              : "Enlace de descarga no válido.",
          motivo: firma.motivo,
        },
        { status: 403 }
      );
    }
    const vista = (sp.get("vista") ?? "TITULADOS").toUpperCase();
    const conDetalle = sp.get("conDetalle") === "1";

    // Exige firma institucional obligatoria (grado académico, nombre y cargo en la institución).
    const checkFirma = firmaSchema.safeParse({
      grado: sp.get("grado") ?? "",
      nombre: sp.get("nombre") ?? "",
      cargo: sp.get("cargo") ?? "",
    });
    if (!checkFirma.success) {
      return NextResponse.json(
        { error: checkFirma.error.issues[0]?.message ?? "La firma (cargo y nombre) es obligatoria para generar el PDF." },
        { status: 400 }
      );
    }
    const firmaData = checkFirma.data;

    if (!["TITULADOS", "EGRESADOS", "COMPARATIVO"].includes(vista)) {
      return NextResponse.json({ error: "Vista inválida" }, { status: 400 });
    }

    const condsComun: SQL[] = [];
    // Baja lógica (decisión D3): los reportes de acreditación no cuentan las bajas.
    if (sp.get("incluirBajas") !== "true") {
      condsComun.push(eq(personas.activo, true), eq(personas.estadoRegistro, "VALIDADO"));
    }
    const anioMinRaw = sp.get("anioMin");
    const anioMaxRaw = sp.get("anioMax");
    const anioMin = anioMinRaw ? parseInt(anioMinRaw, 10) : null;
    const anioMax = anioMaxRaw ? parseInt(anioMaxRaw, 10) : null;
    const sector = sp.get("sector");
    const sectorValido = aFiltroEnum(personas.sectorTrabajo, sector);
    if (sectorValido) condsComun.push(eq(personas.sectorTrabajo, sectorValido));

    const modalidad = sp.get("modalidad");
    const modalidadValida = aFiltroEnum(personas.modalidadTitulacion, modalidad, "TODAS");

    const condsTit: SQL[] = [...condsComun, eq(personas.tipo, "TITULADO")];
    if (modalidadValida) condsTit.push(eq(personas.modalidadTitulacion, modalidadValida));
    if (anioMin !== null && Number.isFinite(anioMin)) {
      condsTit.push(sql`${personas.anioTitulacion} >= ${anioMin}`);
    }
    if (anioMax !== null && Number.isFinite(anioMax)) {
      condsTit.push(sql`${personas.anioTitulacion} <= ${anioMax}`);
    }

    const condsEgr: SQL[] = [...condsComun, eq(personas.tipo, "EGRESADO")];
    const whereTit = and(...condsTit)!;
    const whereEgr = and(...condsEgr)!;
    const whereVista =
      vista === "TITULADOS"
        ? whereTit
        : vista === "EGRESADOS"
          ? whereEgr
          : or(whereTit, whereEgr);

    const ETIQUETA_SECTOR: Record<string, string> = {
      PUBLICO: "Público", PRIVADO: "Privado", ACADEMICO: "Académico / Investigación",
      ONG: "ONG / Fundaciones", OTRO: "Otro", NO_ESPECIFICADO: "Sin Especificar",
    };
    const partesFiltro: string[] = [
      `Sector: ${sectorValido ? ETIQUETA_SECTOR[sectorValido] ?? sectorValido : "Todos"}`,
    ];
    if (vista !== "EGRESADOS") {
      partesFiltro.push(`Modalidad: ${modalidadValida ?? "Todas"}`);
      const rango =
        anioMin != null || anioMax != null
          ? `${anioMin ?? "..."} - ${anioMax ?? "..."}`
          : "Todas las gestiones";
      partesFiltro.push(`Gestión: ${rango}`);
    }
    const filtrosTexto = partesFiltro.join("  ·  ");

    const exprSector = sql<string>`coalesce(case when ${personas.sectorTrabajo} = 'OTRO'
      then coalesce(nullif(trim(${personas.sectorTrabajoOtro}), ''), 'OTRO')
      else ${personas.sectorTrabajo}::text end, 'NO_ESPECIFICADO')`;
    const exprCiudad = sql<string>`coalesce(nullif(trim(${personas.ciudadRegionTrabajo}),''),'No especificado')`;
    const exprIntencion = sql<string>`case
      when ${personas.planeaTitularse} = 'SI' and ${personas.inicioProcesoTitulacion} = 'SI' then 'En trámite de titulación'
      when ${personas.planeaTitularse} = 'SI' then 'Planea titularse (sin iniciar)'
      when ${personas.planeaTitularse} = 'NO' then 'No planea titularse'
      when ${personas.planeaTitularse} = 'NO_SABE' then 'Aún no decide'
      else 'Sin especificar'
    end`;

    const necesitaTit = vista !== "EGRESADOS";
    const necesitaEgr = vista !== "TITULADOS";

    const [kpis, aniosRaw, egresadosPorAnioRaw, sectores, geos, cohortes, modalidades, motivos, intencionRaw, cohortesEgr, filasDetalle] = await Promise.all([
      db
        .select({
          tipo: personas.tipo,
          total: sql<number>`count(*)::int`,
          empleados: sql<number>`count(*) filter (where ${personas.estadoLaboral} in ('EMPLEADO','INDEPENDIENTE'))::int`,
          enEstadistica: sql<number>`count(*) filter (where ${personas.estadoLaboral} in ('EMPLEADO','INDEPENDIENTE') and ${personas.trabajaEnEstadistica} is true)::int`,
          promEgrTit: sql<number>`coalesce(round(avg(${personas.tiempoEgresoTitulacionMeses})::numeric,2),0)::float`,
          promInsercion: sql<number>`coalesce(round(avg(${personas.tiempoInsercionLaboralMeses})::numeric,2),0)::float`,
        })
        .from(personas)
        .where(whereVista)
        .groupBy(personas.tipo),
      necesitaTit
        ? db
            .select({
              anio: sql<number>`${personas.anioTitulacion}::int`,
              tipo: personas.tipo,
              n: sql<number>`count(*)::int`,
            })
            .from(personas)
            .where(and(whereTit, sql`${personas.anioTitulacion} is not null`))
            .groupBy(sql`1`, personas.tipo)
            .orderBy(sql`1`)
        : Promise.resolve([]),
      // Egresados por año de egreso (para COMPARATIVO - sección 3.1)
      necesitaEgr
        ? db
            .select({
              anio: sql<number>`${personas.anioEgreso}::int`,
              egresados: sql<number>`count(*)::int`,
            })
            .from(personas)
            .where(and(whereEgr, sql`${personas.anioEgreso} is not null`))
            .groupBy(sql`1`)
            .orderBy(sql`1`)
        : Promise.resolve([]),
      db
        .select({
          tipo: personas.tipo,
          key: exprSector,
          n: sql<number>`count(*)::int`,
        })
        .from(personas)
        .where(whereVista)
        .groupBy(personas.tipo, exprSector)
        .orderBy(sql`3 desc`),
      db
        .select({
          tipo: personas.tipo,
          ciudad: exprCiudad,
          n: sql<number>`count(*)::int`,
        })
        .from(personas)
        .where(whereVista)
        .groupBy(personas.tipo, exprCiudad)
        .orderBy(sql`3 desc`),
      necesitaTit
        ? db
            .select({
              cohorte: sql<string>`${personas.anioTitulacion}::text`,
              titulados: sql<number>`count(*)::int`,
              egresados: sql<number>`0::int`,
              total: sql<number>`count(*)::int`,
              empleados: sql<number>`count(*) filter (where ${personas.estadoLaboral} in ('EMPLEADO','INDEPENDIENTE'))::int`,
              enEstadistica: sql<number>`count(*) filter (where ${personas.estadoLaboral} in ('EMPLEADO','INDEPENDIENTE') and ${personas.trabajaEnEstadistica} is true)::int`,
            })
            .from(personas)
            .where(and(whereTit, sql`${personas.anioTitulacion} is not null`))
            .groupBy(personas.anioTitulacion)
            .orderBy(sql`${personas.anioTitulacion} desc`)
        : Promise.resolve([]),
      necesitaTit
        ? db
            .select({
              modalidad: sql<string>`coalesce(${personas.modalidadTitulacion}::text,'Sin especificar')`,
              n: sql<number>`count(*)::int`,
            })
            .from(personas)
            .where(whereTit)
            .groupBy(sql`1`)
            .orderBy(sql`2 desc`)
        : Promise.resolve([]),
      necesitaEgr
        ? db
            .select({
              motivo: sql<string>`coalesce(${personas.motivoNoTitulacion}::text,'Sin especificar')`,
              n: sql<number>`count(*)::int`,
            })
            .from(personas)
            .where(and(whereEgr, sql`${personas.motivoNoTitulacion} is not null`))
            .groupBy(sql`1`)
            .orderBy(sql`2 desc`)
        : Promise.resolve([]),
      necesitaEgr
        ? db
            .select({
              categoria: exprIntencion,
              cantidad: sql<number>`count(*)::int`,
            })
            .from(personas)
            .where(whereEgr)
            .groupBy(exprIntencion)
            .orderBy(sql`2 desc`)
        : Promise.resolve([]),
      conDetalle
        ? db
            .select({
              cedulaIdentidad: personas.cedulaIdentidad,
              apPaterno: personas.apPaterno,
              apMaterno: personas.apMaterno,
              nombre: personas.nombre,
              tipo: personas.tipo,
              anioTitulacion: personas.anioTitulacion,
              modalidadTitulacion: personas.modalidadTitulacion,
              sectorTrabajo: personas.sectorTrabajo,
              ciudadRegionTrabajo: personas.ciudadRegionTrabajo,
            })
            .from(personas)
            .where(whereVista)
            .orderBy(personas.apPaterno, personas.apMaterno, personas.nombre)
            .limit(601)
        : Promise.resolve([]),
      // Cohortes de Egresados (para COMPARATIVO y vista EGRESADOS individual) — incluir "Sin año"
      necesitaEgr
        ? db
            .select({
              cohorte: sql<string>`coalesce(${personas.anioEgreso}::text, 'Sin año')`,
              egresados: sql<number>`count(*)::int`,
              empleados: sql<number>`count(*) filter (where ${personas.estadoLaboral} in ('EMPLEADO','INDEPENDIENTE'))::int`,
              enEstadistica: sql<number>`count(*) filter (where ${personas.estadoLaboral} in ('EMPLEADO','INDEPENDIENTE') and ${personas.trabajaEnEstadistica} is true)::int`,
            })
            .from(personas)
            .where(whereEgr)
            .groupBy(sql`1`)
            .orderBy(sql`1`)
        : Promise.resolve([]),
    ]);

    const t = kpis.find((k) => k.tipo === "TITULADO");
    const e = kpis.find((k) => k.tipo === "EGRESADO");
    const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 10000) / 100 : 0);

    const mapa = new Map<number, { titulados: number; egresados: number }>();
    for (const f of aniosRaw) {
      if (!f.anio) continue;
      const v = mapa.get(f.anio) ?? { titulados: 0, egresados: 0 };
      if (f.tipo === "TITULADO") v.titulados += f.n;
      else v.egresados += f.n;
      mapa.set(f.anio, v);
    }
    const porAnio = Array.from(mapa.entries())
      .map(([anio, v]) => ({ anio, titulados: v.titulados, egresados: v.egresados }))
      .sort((a, b) => a.anio - b.anio);

    // Egresados por año de egreso (para COMPARATIVO - sección 3.1)
    const egresadosPorAnio = (egresadosPorAnioRaw as Array<{ anio: number; egresados: number }>)
      .map((a) => ({ anio: a.anio, egresados: a.egresados }))
      .sort((a, b) => a.anio - b.anio);

    const aSectores = (tipo: string) =>
      sectores.filter((s) => s.tipo === tipo).map((s) => ({ name: ETIQUETA_SECTOR[s.key] ?? s.key, valor: s.n }));

    const aGeo = (tipo: string) => geos.filter((g) => g.tipo === tipo).map((g) => ({ ciudad: g.ciudad, total: g.n }));

    const detalle = filasDetalle as unknown as Array<Record<string, unknown>>;
    
    const cohortesEgresados = (cohortesEgr as Array<{ cohorte: string; egresados: number; empleados?: number; enEstadistica?: number }>).map((c) => ({
      cohorte: c.cohorte,
      egresados: c.egresados,
      empleados: c.empleados ?? 0,
      enEstadistica: c.enEstadistica ?? 0,
    }));

    const buffer = await generarReportePdf({
      vista: vista as "TITULADOS" | "EGRESADOS" | "COMPARATIVO",
      filtrosTexto,
      kpis: {
        totalTitulados: t?.total ?? 0,
        tasaEmpleabilidadTitulados: pct(t?.empleados ?? 0, t?.total ?? 0),
        tiempoPromedioEgresoTitulacion: t?.promEgrTit ?? 0,
        tiempoPromedioInsercionTitulados: t?.promInsercion ?? 0,
        porcentajeEmpleoEstadistica: pct(t?.enEstadistica ?? 0, t?.empleados ?? 0),
        totalEgresados: e?.total ?? 0,
        tasaEmpleabilidadEgresados: pct(e?.empleados ?? 0, e?.total ?? 0),
        tiempoPromedioInsercionEgresados: e?.promInsercion ?? 0,
      },
      porAnio,
      egresadosPorAnio,
      sectoresTitulados: aSectores("TITULADO"),
      sectoresEgresados: aSectores("EGRESADO"),
      geografiaTitulados: aGeo("TITULADO"),
      geografiaEgresados: aGeo("EGRESADO"),
      cohortes,
      cohortesEgresados,
      modalidades: modalidades.map((m) => ({ modalidad: m.modalidad, total: m.n })),
      motivos: motivos.map((m) => ({ motivo: m.motivo, total: m.n })),
      intencionEgresados: intencionRaw,
      personas: conDetalle ? detalle : [],
      firma: firmaData,
    });

    const sello = new Date().toISOString().slice(0, 10);

    await registrarAuditoria({
      accion: "exportar",
      entidad: "dashboard",
      idUsuario: sesion.sub,
      detalles: `Reporte PDF · ${vista} · detalle=${conDetalle ? "sí" : "no"} · ${(buffer.length / 1024).toFixed(0)} KB`,
      req,
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Indicadores_${vista}_${sello}.pdf"`,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (e) {
    return errorInterno(e, "api/exportar/pdf");
  }
}