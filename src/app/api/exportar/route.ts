import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { personas, type Persona } from "@/db/schema";
import { eq, and, gt, sql, type SQL } from "drizzle-orm";
import * as XLSX from "xlsx";
import { exigirAdminOKardex, errorInterno, leerSesionVigente } from "@/lib/guards";
import { aFiltroEnum } from "@/lib/filtros";
import { registrarAuditoria } from "@/lib/auditoria";
import { sanearCeldaExportacion } from "@/lib/privacidad";
import { verificarDescarga } from "@/lib/descargas";
import { nombreCompleto } from "@/lib/nombrePersona";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const COLUMNAS_REPORTE = [
  "N°",
  "Tipo",
  "Cédula de Identidad (K)",
  "Nombres y Apellidos (K)",
  "Género (K)",
  "Año Egreso",
  "Año Titulación (K)",
  "Modalidad Titulación (K)",
  "Área de Especialización (K)",
  "Planea Titularse (Egresados)",
  "Inició Proceso Titulación",
  "Motivo No Titulación",
  "Estado Laboral",
  "Sector de Trabajo",
  "Sector Otro (especificado)",
  "Ocupación / Cargo",
  "Trabaja en Estadística",
  "Ubicación Geográfica",
  "T. Egreso-Titulación (meses)",
  "T. Inserción Laboral (meses)",
  "Correo Electrónico",
  "Teléfono",
  "Redes Sociales",
  "Observaciones",
  "Carrera",
  "Fecha de Generación",
  "Apellido Paterno",
  "Apellido Materno",
  "Nombre(es)",
] as const;

const ANCHOS_COLUMNAS = [
  { wch: 8 },  // N°
  { wch: 12 }, // Tipo
  { wch: 16 }, // CI
  { wch: 30 }, // Nombres
  { wch: 14 }, // Genero
  { wch: 14 }, // Año Egreso
  { wch: 14 }, // Año Titulacion
  { wch: 22 }, // Modalidad
  { wch: 25 }, // Especializacion
  { wch: 15 }, // Planea titularse
  { wch: 15 }, // Inicio proceso
  { wch: 20 }, // Motivo no titulacion
  { wch: 16 }, // Estado laboral
  { wch: 16 }, // Sector
  { wch: 30 }, // Sector Otro (especificado)
  { wch: 25 }, // Ocupacion
  { wch: 14 }, // Trabaja estadistica
  { wch: 22 }, // Ubicacion
  { wch: 16 }, // T Egreso-Titulacion
  { wch: 16 }, // T Insercion
  { wch: 25 }, // Correo
  { wch: 16 }, // Telefono
  { wch: 20 }, // Redes
  { wch: 30 }, // Observaciones
  { wch: 14 }, // Carrera
  { wch: 20 }, // Fecha Generacion
  { wch: 16 }, // Apellido Paterno
  { wch: 16 }, // Apellido Materno
  { wch: 24 }, // Nombre(es)
];

function filaReporteArreglo(r: Persona, idx: number, fechaGeneracion: string): string[] {
  return [
    String(idx + 1),
    sanearCeldaExportacion(r.tipo),
    sanearCeldaExportacion(r.cedulaIdentidad),
    sanearCeldaExportacion(nombreCompleto(r)),
    sanearCeldaExportacion(r.genero),
    sanearCeldaExportacion(r.anioEgreso || "—"),
    sanearCeldaExportacion(r.anioTitulacion || "—"),
    sanearCeldaExportacion(r.modalidadTitulacion || "—"),
    sanearCeldaExportacion(r.areaEspecializacion || "—"),
    sanearCeldaExportacion(r.planeaTitularse || "—"),
    sanearCeldaExportacion(r.inicioProcesoTitulacion || "—"),
    sanearCeldaExportacion(r.motivoNoTitulacion || "—"),
    sanearCeldaExportacion(r.estadoLaboral || "—"),
    sanearCeldaExportacion(r.sectorTrabajo || "—"),
    sanearCeldaExportacion(r.sectorTrabajo === "OTRO" ? r.sectorTrabajoOtro || "—" : "—"),
    sanearCeldaExportacion(r.ocupacionCargo || "—"),
    sanearCeldaExportacion(r.trabajaEnEstadistica ? "SÍ" : "NO"),
    sanearCeldaExportacion(r.ciudadRegionTrabajo || "—"),
    sanearCeldaExportacion(r.tiempoEgresoTitulacionMeses ?? "—"),
    sanearCeldaExportacion(r.tiempoInsercionLaboralMeses ?? "—"),
    sanearCeldaExportacion(r.correoElectronico || "—"),
    sanearCeldaExportacion(r.telefono || "—"),
    sanearCeldaExportacion(r.redesSociales || "—"),
    sanearCeldaExportacion(r.observaciones || "—"),
    sanearCeldaExportacion("Estadística"),
    sanearCeldaExportacion(fechaGeneracion),
    sanearCeldaExportacion(r.apPaterno || "—"),
    sanearCeldaExportacion(r.apMaterno || "—"),
    sanearCeldaExportacion(r.nombre || "—"),
  ];
}

function escaparCeldaCsv(valor: unknown): string {
  const limpio = sanearCeldaExportacion(valor);
  if (/[",\r\n]/.test(limpio)) {
    return `"${limpio.replace(/"/g, '""')}"`;
  }
  return limpio;
}

/**
 * GET /api/exportar  (SOLO ADMIN)
 *
 * SEGURIDAD (tres capas):
 *  1. `exigirAdmin`: sin sesión de administrador no se entra.
 *  2. Firma de descarga: la petición debe traer `sig`+`exp` válidos, atados a esta
 *     ruta y a este usuario, con caducidad de 5 minutos. Impide que el enlace se
 *     reutilice desde el historial, un proxy o el `Referer` de otra página.
 *     (ISO/IEC 27001:2022, A.8.12 prevención de fuga de datos.)
 *  3. Sanitización de fórmulas: cada celda se neutraliza antes de serializar.
 *     (A.8.11 enmascarado de datos + A.8.12.)
 *
 * La sesión se sigue validando aunque la firma sea correcta: la firma prueba que el
 * enlace es auténtico y no ha caducado, NO que quien lo usa siga autorizado. Un token
 * revocado debe cortar el acceso aunque el enlace sea de hace un minuto.
 */
export async function GET(request: NextRequest) {
  const denegado = await exigirAdminOKardex(request);
  if (denegado) return denegado;

  try {
    const { searchParams } = new URL(request.url);

    // ── Verificación de la firma de descarga ──────────────────────────────────
    const sesion = await leerSesionVigente(request);
    if (!sesion || (sesion.rol !== "admin" && sesion.rol !== "KARDEX")) {
      return NextResponse.json({ error: "Debe iniciar sesión" }, { status: 401 });
    }

    const firma = verificarDescarga(
      "/api/exportar",
      searchParams.get("sig"),
      searchParams.get("exp") ? Number(searchParams.get("exp")) : null,
      searchParams.get("sub"),
      String(sesion.sub),
      searchParams
    );
    if (!firma.valida) {
      await registrarAuditoria({
        accion: "exportar",
        entidad: "personas",
        idUsuario: sesion.sub,
        detalles: `Descarga rechazada por firma inválida (motivo: ${firma.motivo})`,
        req: request,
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
    const tipo = searchParams.get("tipo") || "TODOS"; // TITULADO, EGRESADO, TITULADOS, EGRESADOS, TODOS
    const formato = searchParams.get("formato") || "excel"; // excel, csv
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
    const whereTitulados = and(...condsTitulados)!;
    const whereEgresados = and(...condsEgresados)!;

    // Lectura keyset por lotes (.limit(LOTE)) sin tope de filas. Orden determinístico:
    // Titulados primero, luego Egresados.
    const LOTE = 2000;

    const [totalTitulados, totalEgresados] = await Promise.all([
      tipo === "EGRESADOS" || tipo === "EGRESADO"
        ? Promise.resolve(0)
        : db
            .select({ total: sql<number>`count(*)::int` })
            .from(personas)
            .where(whereTitulados)
            .then((rows) => rows[0]?.total ?? 0),
      tipo === "TITULADOS" || tipo === "TITULADO"
        ? Promise.resolve(0)
        : db
            .select({ total: sql<number>`count(*)::int` })
            .from(personas)
            .where(whereEgresados)
            .then((rows) => rows[0]?.total ?? 0),
    ]);

    const totalRegistros = totalTitulados + totalEgresados;

    const fechaGeneracion = new Date().toLocaleDateString("es-BO", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    const dateStr = new Date().toISOString().split("T")[0];

    // Exportación a CSV por streaming keyset en orden: Titulados -> Egresados
    if (formato.toLowerCase() === "csv") {
      await registrarAuditoria({
        accion: "exportar",
        entidad: "personas",
        idUsuario: sesion.sub,
        detalles: `Exportación CSV · ${tipo} · ${totalRegistros} registros`,
        req: request,
      });

      const fases: SQL[] =
        tipo === "TITULADOS" || tipo === "TITULADO"
          ? [whereTitulados]
          : tipo === "EGRESADOS" || tipo === "EGRESADO"
            ? [whereEgresados]
            : [whereTitulados, whereEgresados];

      const encoder = new TextEncoder();
      let faseIdx = 0;
      let ultimoId = 0;
      let contador = 0;
      let cabeceraEnviada = false;

      const stream = new ReadableStream<Uint8Array>({
        async pull(controller) {
          try {
            if (!cabeceraEnviada) {
              cabeceraEnviada = true;
              const head = "\uFEFF" + COLUMNAS_REPORTE.map((c) => escaparCeldaCsv(c)).join(",") + "\n";
              controller.enqueue(encoder.encode(head));
            }

            while (faseIdx < fases.length) {
              const whereFase = fases[faseIdx]!;
              const lote = await db
                .select()
                .from(personas)
                .where(and(whereFase, gt(personas.id, ultimoId)))
                .orderBy(personas.id)
                .limit(LOTE);

              if (lote.length === 0) {
                faseIdx++;
                ultimoId = 0;
                continue;
              }

              const lineas: string[] = [];
              for (const r of lote) {
                const fila = filaReporteArreglo(r, contador++, fechaGeneracion);
                lineas.push(fila.map((celda) => escaparCeldaCsv(celda)).join(","));
                ultimoId = r.id;
              }
              controller.enqueue(encoder.encode(lineas.join("\n") + "\n"));
              return;
            }

            controller.close();
          } catch (err) {
            controller.error(err);
          }
        },
      });

      return new NextResponse(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="Reporte_${tipo}_Estadistica_${dateStr}.csv"`,
          "Cache-Control": "no-store, max-age=0",
        },
      });
    }

    // Exportación a Excel (.xlsx) sin límite de filas, siempre con 2 hojas ordenadas:
    // 1) "Titulados"  2) "Egresados"
    const workbook = XLSX.utils.book_new();

    const construirHoja = async (
      nombreHoja: "Titulados" | "Egresados",
      habilitada: boolean,
      whereHoja: SQL,
      totalHoja: number
    ): Promise<number> => {
      const headerMetadata: (string | number)[][] = [
        ["UNIVERSIDAD MAYOR DE SAN ANDRÉS - FACULTAD DE CIENCIAS PURAS Y NATURALES"],
        ["CARRERA DE ESTADÍSTICA - SISTEMA DE SEGUIMIENTO A TITULADOS Y EGRESADOS"],
        [`REPORTE OFICIAL · ${nombreHoja.toUpperCase()}`],
        [`Fecha de Generación: ${fechaGeneracion}`, `Total de Registros: ${habilitada ? totalHoja : 0}`],
        [],
        [...COLUMNAS_REPORTE],
      ];

      const worksheet = XLSX.utils.aoa_to_sheet(headerMetadata);
      worksheet["!cols"] = ANCHOS_COLUMNAS;

      if (!habilitada || totalHoja === 0) {
        const avisoVacio = habilitada
          ? "Sin registros para esta hoja con los filtros actuales."
          : `No incluido en la selección actual (filtro: solo ${tipo}).`;
        XLSX.utils.sheet_add_aoa(worksheet, [[avisoVacio]], { origin: -1 });
        XLSX.utils.book_append_sheet(workbook, worksheet, nombreHoja);
        return 0;
      }

      let ultimoId = 0;
      let indice = 0;
      while (true) {
        const lote = await db
          .select()
          .from(personas)
          .where(and(whereHoja, gt(personas.id, ultimoId)))
          .orderBy(personas.id)
          .limit(LOTE);
        if (lote.length === 0) break;

        const batchAoa = lote.map((r) => filaReporteArreglo(r, indice++, fechaGeneracion));
        XLSX.utils.sheet_add_aoa(worksheet, batchAoa, { origin: -1 });
        ultimoId = lote[lote.length - 1]!.id;
        if (lote.length < LOTE) break;
      }

      XLSX.utils.book_append_sheet(workbook, worksheet, nombreHoja);
      return indice;
    };

    const expTitulados = await construirHoja(
      "Titulados",
      tipo !== "EGRESADOS" && tipo !== "EGRESADO",
      whereTitulados,
      totalTitulados
    );
    const expEgresados = await construirHoja(
      "Egresados",
      tipo !== "TITULADOS" && tipo !== "TITULADO",
      whereEgresados,
      totalEgresados
    );
    const totalExportado = expTitulados + expEgresados;

    const excelBuffer = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    });

    await registrarAuditoria({
      accion: "exportar",
      entidad: "personas",
      idUsuario: sesion.sub,
      detalles: `Exportación Excel (${tipo === "TODOS" ? "2 hojas" : "1 hoja"}) · ${tipo} · ${totalExportado} registros (${expTitulados} titulados, ${expEgresados} egresados)`,
      req: request,
    });

    return new NextResponse(excelBuffer, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Reporte_${tipo}_Estadistica_${dateStr}.xlsx"`,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error: unknown) {
    return errorInterno(error, "api/exportar");
  }
}
