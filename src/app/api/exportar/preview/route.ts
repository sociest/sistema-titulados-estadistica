import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { personas } from "@/db/schema";
import { eq, and, or, asc, sql, type SQL } from "drizzle-orm";
import { exigirAdminOKardex, errorInterno } from "@/lib/guards";
import { aFiltroEnum } from "@/lib/filtros";
import { sanearReporte } from "@/lib/privacidad";
import { nombreCompleto } from "@/lib/nombrePersona";

export const dynamic = "force-dynamic";

function estimarSegundosExportacion(totalRegistros: number, formato: string): number {
  if (totalRegistros <= 0) return 1;
  // Excel comprime hojas XML en memoria (~5 500 filas/s promedio con 25 columnas);
  // CSV transmite por flujo directo (~18 000 filas/s).
  const tasaPorSegundo = formato.toLowerCase() === "csv" ? 18_000 : 5_500;
  return Math.max(1, Math.ceil(totalRegistros / tasaPorSegundo));
}

/**
 * GET /api/exportar/preview  (SOLO ADMIN / KARDEX)
 *
 * Muestra los primeros 50 registros (ordenados: Titulados y luego Egresados) junto con
 * el conteo total real por hoja y el tiempo estimado de exportación sin límite de filas.
 */
export async function GET(request: NextRequest) {
  const denegado = await exigirAdminOKardex(request);
  if (denegado) return denegado;

  try {
    const { searchParams } = new URL(request.url);
    const tipo = searchParams.get("tipo") || "TODOS";
    const formato = (searchParams.get("formato") || "excel").toLowerCase();
    const sector = searchParams.get("sector");
    const modalidad = searchParams.get("modalidad");
    const incluirBajas = searchParams.get("incluirBajas") === "true";

    const condsComunes: SQL[] = [];
    if (!incluirBajas) {
      condsComunes.push(eq(personas.activo, true), eq(personas.estadoRegistro, "VALIDADO"));
    }

    const anioMinRaw = searchParams.get("anioMin");
    const anioMaxRaw = searchParams.get("anioMax");
    const anioMin = anioMinRaw ? parseInt(anioMinRaw, 10) : null;
    const anioMax = anioMaxRaw ? parseInt(anioMaxRaw, 10) : null;

    if (sector && sector !== "TODOS") {
      const sectorValido = aFiltroEnum(personas.sectorTrabajo, sector);
      if (sectorValido) condsComunes.push(eq(personas.sectorTrabajo, sectorValido));
    }

    const condsTitulados: SQL[] = [...condsComunes, eq(personas.tipo, "TITULADO")];
    if (modalidad && modalidad !== "TODAS") {
      const modalidadValida = aFiltroEnum(personas.modalidadTitulacion, modalidad, "TODAS");
      if (modalidadValida) condsTitulados.push(eq(personas.modalidadTitulacion, modalidadValida));
    }
    if (anioMin !== null && Number.isFinite(anioMin)) {
      condsTitulados.push(sql`${personas.anioTitulacion} >= ${anioMin}`);
    }
    if (anioMax !== null && Number.isFinite(anioMax)) {
      condsTitulados.push(sql`${personas.anioTitulacion} <= ${anioMax}`);
    }

    const condsEgresados: SQL[] = [...condsComunes, eq(personas.tipo, "EGRESADO")];

    const whereTitulados = and(...condsTitulados);
    const whereEgresados = and(...condsEgresados);
    const wherePreview =
      tipo === "TITULADOS"
        ? whereTitulados
        : tipo === "EGRESADOS"
          ? whereEgresados
          : or(whereTitulados, whereEgresados);

    const [registros, totalTitulados, totalEgresados] = await Promise.all([
      db
        .select()
        .from(personas)
        .where(wherePreview)
        .orderBy(
          sql`CASE WHEN ${personas.tipo} = 'TITULADO' THEN 0 ELSE 1 END`,
          asc(personas.id)
        )
        .limit(50),
      tipo === "EGRESADOS"
        ? Promise.resolve(0)
        : db
            .select({ total: sql<number>`count(*)::int` })
            .from(personas)
            .where(whereTitulados)
            .then((rows) => rows[0]?.total ?? 0),
      tipo === "TITULADOS"
        ? Promise.resolve(0)
        : db
            .select({ total: sql<number>`count(*)::int` })
            .from(personas)
            .where(whereEgresados)
            .then((rows) => rows[0]?.total ?? 0),
    ]);

    const totalReal = totalTitulados + totalEgresados;
    const tiempoEstimadoSeg = estimarSegundosExportacion(totalReal, formato);

    const dataPreview = sanearReporte(
      registros.map((r, idx) => ({
        "N°": idx + 1,
        Tipo: r.tipo,
        "Cédula de Identidad (K)": r.cedulaIdentidad,
        "Nombres y Apellidos (K)": nombreCompleto(r),
        "Género (K)": r.genero,
        "Año Egreso": r.anioEgreso || "—",
        "Año Titulación (K)": r.anioTitulacion || "—",
        "Modalidad Titulación (K)": r.modalidadTitulacion || "—",
        "Área de Especialización (K)": r.areaEspecializacion || "—",
        "Planea Titularse (Egresados)": r.planeaTitularse || "—",
        "Inició Proceso Titulación": r.inicioProcesoTitulacion || "—",
        "Motivo No Titulación": r.motivoNoTitulacion || "—",
        "Estado Laboral": r.estadoLaboral || "—",
        "Sector de Trabajo": r.sectorTrabajo || "—",
        "Sector Otro (especificado)": r.sectorTrabajo === "OTRO" ? (r.sectorTrabajoOtro || "—") : "—",
        "Ocupación / Cargo": r.ocupacionCargo || "—",
        "Trabaja en Estadística": r.trabajaEnEstadistica ? "SÍ" : "NO",
        "Ubicación Geográfica": r.ciudadRegionTrabajo || "—",
        "T. Egreso-Titulación (meses)": r.tiempoEgresoTitulacionMeses ?? "—",
        "T. Inserción Laboral (meses)": r.tiempoInsercionLaboralMeses ?? "—",
        "Correo Electrónico": r.correoElectronico || "—",
        Teléfono: r.telefono || "—",
        "Redes Sociales": r.redesSociales || "—",
        Observaciones: r.observaciones || "—",
        "Apellido Paterno": r.apPaterno || "—",
        "Apellido Materno": r.apMaterno || "—",
        "Nombre(es)": r.nombre || "—",
      }))
    );

    return NextResponse.json({
      total: registros.length,
      totalReal,
      totalTitulados,
      totalEgresados,
      tiempoEstimadoSeg,
      data: dataPreview,
    });
  } catch (error: unknown) {
    return errorInterno(error, "api/exportar/preview");
  }
}
