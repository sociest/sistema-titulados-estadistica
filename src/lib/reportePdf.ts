import PDFDocument from "pdfkit";

/**
 * Generación del reporte PDF del dashboard, EN MEMORIA.
 *
 * `important.md` §2 prohíbe explícitamente escribir el archivo en disco
 * (`fs.writeFileSync('./exports/...')`), porque rompe en despliegues serverless o
 * contenedores efímeros. Por eso todo se arma con pdfkit como flujo en memoria y el API
 * Route lo devuelve directo en el cuerpo de la respuesta.
 *
 * El reporte incluye lo que pide la especificación: nombre de la carrera y fecha de
 * generación, KPIs, tablas de distribución y el detalle de registros.
 */

export interface KpiReporte {
  totalTitulados: number;
  tasaEmpleabilidadTitulados: number;
  tiempoPromedioEgresoTitulacion: number;
  tiempoPromedioInsercionTitulados: number;
  porcentajeEmpleoEstadistica: number;
  totalEgresados: number;
  tasaEmpleabilidadEgresados: number;
  tiempoPromedioInsercionEgresados: number;
}

export interface FirmaReporte {
  cargo: string;
  nombre: string;
}

export interface DatosReporte {
  vista: "TITULADOS" | "EGRESADOS" | "COMPARATIVO";
  filtrosTexto?: string;
  kpis: KpiReporte;
  porAnio: Array<{ anio: number; titulados: number; egresados: number }>;
  sectoresTitulados: Array<{ name: string; valor: number }>;
  sectoresEgresados: Array<{ name: string; valor: number }>;
  geografiaTitulados: Array<{ ciudad: string; total: number }>;
  geografiaEgresados: Array<{ ciudad: string; total: number }>;
  cohortes: Array<{
    cohorte: string;
    titulados: number;
    egresados?: number;
    total?: number;
    empleados?: number;
    enEstadistica?: number;
  }>;
  modalidades: Array<{ modalidad: string; total: number }>;
  motivos: Array<{ motivo: string; total: number }>;
  intencionEgresados?: Array<{ categoria: string; cantidad: number }>;
  personas: Array<Record<string, unknown>>;
  firma?: FirmaReporte;
}

const AZUL = "#0f2d52";
const GRIS = "#64748b";
const VERDE = "#047857";
const AMBAR = "#b45309";

/** Dibuja una barra horizontal proporcional, para los gráficos sin dependencias. */
function barra(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  ancho: number,
  alto: number,
  fraccion: number,
  color: string
) {
  doc.rect(x, y, Math.max(ancho, 0.1), alto).fill("#e2e8f0");
  const w = Math.max(0, Math.min(1, fraccion)) * ancho;
  if (w > 0) doc.rect(x, y, w, alto).fill(color);
}

/** Etiqueta de valor legible para enums de la base. */
function etiqueta(valor: unknown, mapa: Record<string, string>): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  return mapa[String(valor)] ?? String(valor);
}

const ETIQUETAS: Record<string, string> = {
  MASCULINO: "Masculino",
  FEMENINO: "Femenino",
  PREFIERO_NO_DECIR: "Prefiero no decir",
  EMPLEADO: "Empleado",
  DESEMPLEADO: "Desempleado",
  INDEPENDIENTE: "Independiente",
  PUBLICO: "Público",
  PRIVADO: "Privado",
  ACADEMICO: "Académico",
  ONG: "ONG",
  OTRO: "Otro",
  SI: "Sí",
  NO: "No",
  NO_SABE: "No sabe",
  TITULADO: "Titulado",
  EGRESADO: "Egresado",
  LABORAL: "Laboral",
  ECONOMICO: "Económico",
  PERSONAL: "Personal",
  EN_PROCESO: "En proceso",
};

export function generarReportePdf(datos: DatosReporte): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      bufferPages: true,
      margins: { top: 45, bottom: 50, left: 45, right: 45 },
      info: {
        Title: `Reporte de Seguimiento a Titulados y Egresados - ${datos.vista}`,
        Author: "Carrera de Estadística - UMSA",
        Subject: "Indicadores para la evaluación externa de acreditación",
      },
    });

    const trozos: Buffer[] = [];
    doc.on("data", (c: Buffer) => trozos.push(c));
    doc.on("end", () => resolve(Buffer.concat(trozos)));
    doc.on("error", reject);

    const M = 45;
    const ANCHO = doc.page.width - M * 2;

    const fecha = new Date().toLocaleString("es-BO", {
      dateStyle: "long",
      timeStyle: "short",
    });

    const tituloInforme =
      datos.vista === "TITULADOS"
        ? "INFORME OFICIAL DE INDICADORES DE TITULADOS"
        : datos.vista === "EGRESADOS"
          ? "INFORME OFICIAL DE INDICADORES DE EGRESADOS"
          : "INFORME COMPARATIVO DE TITULADOS Y EGRESADOS";

    const etiquetaVista =
      datos.vista === "TITULADOS"
        ? "Titulados (Con título profesional)"
        : datos.vista === "EGRESADOS"
          ? "Egresados (Plan de estudios concluido)"
          : "Comparativo General";

    // ── Carátula institucional formal ─────────────────────────────────────────
    doc.rect(0, 0, doc.page.width, 82).fill(AZUL);
    doc.rect(0, 82, doc.page.width, 3.5).fill("#d97706");

    doc.fillColor("#e2e8f0").fontSize(8.5).font("Helvetica-Bold")
      .text("UNIVERSIDAD MAYOR DE SAN ANDRÉS  ·  FACULTAD DE CIENCIAS PURAS Y NATURALES", M, 20, { characterSpacing: 0.7 });
    doc.fillColor("#ffffff").fontSize(15).font("Helvetica-Bold")
      .text("CARRERA DE ESTADÍSTICA", M, 35);
    doc.fillColor("#cbd5e1").fontSize(9.5).font("Helvetica")
      .text("Sistema de Seguimiento a Titulados y Egresados · Documento para Impresión y Acreditación", M, 56);

    // Caja formal de carátula y alcance del informe
    const yCaratula = 98;
    doc.rect(M, yCaratula, ANCHO, 80).fill("#f8fafc").lineWidth(0.8).strokeColor("#cbd5e1").stroke();
    doc.rect(M, yCaratula, 4, 80).fill(AZUL);

    doc.fillColor(AZUL).fontSize(13).font("Helvetica-Bold")
      .text(tituloInforme, M + 14, yCaratula + 11, { width: ANCHO - 24 });
    doc.fillColor("#334155").fontSize(8.5).font("Helvetica")
      .text(`Selección del informe: ${etiquetaVista}`, M + 14, yCaratula + 32, { width: ANCHO - 24 });
    doc.text(`Filtros aplicados: ${datos.filtrosTexto ?? "Sin filtros adicionales"}`, M + 14, yCaratula + 45, {
      width: ANCHO - 24,
      ellipsis: true,
    });
    const textoFirmaMeta = datos.firma
      ? `Emitido: ${fecha}   |   Responsable: ${datos.firma.cargo} ${datos.firma.nombre}`
      : `Emitido: ${fecha}`;
    doc.fillColor(GRIS).fontSize(8)
      .text(textoFirmaMeta, M + 14, yCaratula + 60, { width: ANCHO - 24, ellipsis: true });

    doc.fillColor("#0f172a").y = yCaratula + 94;

    let numSeccion = 1;
    const seccion = (titulo: string) => {
      if (doc.y > doc.page.height - 95) doc.addPage();
      doc.moveDown(0.5);
      const y = doc.y;
      doc.rect(M, y + 1, 3, 13).fill("#d97706");
      doc.fillColor(AZUL).fontSize(11.5).font("Helvetica-Bold").text(`${numSeccion++}. ${titulo}`, M + 9, y);
      doc.font("Helvetica");
      doc.y = y + 19;
    };

    const tabla = (
      cabeceras: string[],
      anchos: number[],
      filas: string[][],
      colorFila?: (i: number) => string,
      despuesDeFila?: (idx: number, yFila: number) => void
    ) => {
      const y = doc.y;
      let x = M;
      doc.rect(M, y, ANCHO, 16).fill("#f1f5f9");
      doc.fillColor(AZUL).fontSize(8).font("Helvetica-Bold");
      cabeceras.forEach((h, i) => {
        doc.text(h, x + 4, y + 4.5, { width: anchos[i]! - 8, ellipsis: true });
        x += anchos[i]!;
      });
      doc.font("Helvetica").fontSize(8);
      doc.y = y + 16;

      filas.forEach((fila, idx) => {
        if (doc.y > doc.page.height - 70) {
          doc.addPage();
          // Repetir cabecera al cambiar de página.
          const yy = doc.y;
          doc.rect(M, yy, ANCHO, 16).fill("#f1f5f9");
          doc.fillColor(AZUL).fontSize(8).font("Helvetica-Bold");
          let xx = M;
          cabeceras.forEach((h, i) => {
            doc.text(h, xx + 4, yy + 4.5, { width: anchos[i]! - 8, ellipsis: true });
            xx += anchos[i]!;
          });
          doc.font("Helvetica").fontSize(8);
          doc.y = yy + 16;
        }

        const yf = doc.y;
        if (idx % 2 === 1) doc.rect(M, yf, ANCHO, 14).fill("#f8fafc");
        let xf = M;
        fila.forEach((celda, i) => {
          if (i === 0) doc.fillColor("#0f172a");
          else if (colorFila) doc.fillColor(colorFila(idx));
          doc.text(celda ?? "", xf + 4, yf + 3.5, { width: anchos[i]! - 8, ellipsis: true, lineBreak: false });
          xf += anchos[i]!;
        });
        despuesDeFila?.(idx, yf);
        doc.fillColor("#0f172a").fontSize(8);
        doc.y = yf + 14;
      });
      doc.moveDown(0.4);
    };

    // ── 1. Indicadores según la vista seleccionada ────────────────────────────
    const k = datos.kpis;
    const dibujarTarjetasKpi = (tarjetas: Array<[string, string, string]>, cols: number) => {
      const gap = 6;
      const anchoCaja = (ANCHO - gap * (cols - 1)) / cols;
      const altoCaja = 48;
      const yBase = doc.y;
      tarjetas.forEach(([titulo, valor, nota], i) => {
        const col = i % cols;
        const fila = Math.floor(i / cols);
        const x = M + col * (anchoCaja + gap);
        const y = yBase + fila * (altoCaja + 6);
        doc.rect(x, y, anchoCaja, altoCaja).fill("#f8fafc").lineWidth(0.6).strokeColor("#cbd5e1").stroke();
        doc.rect(x, y, anchoCaja, 2.5).fill(AZUL);
        doc.fillColor(GRIS).fontSize(6.8).font("Helvetica-Bold")
          .text(titulo.toUpperCase(), x + 6, y + 6, { width: anchoCaja - 12, ellipsis: true, lineBreak: false });
        doc.fillColor(AZUL).fontSize(13).font("Helvetica-Bold")
          .text(valor, x + 6, y + 17, { width: anchoCaja - 12, lineBreak: false });
        doc.fillColor("#64748b").fontSize(6.2).font("Helvetica")
          .text(nota, x + 6, y + 34, { width: anchoCaja - 12, ellipsis: true, lineBreak: false });
      });
      doc.y = yBase + (altoCaja + 6) * Math.ceil(tarjetas.length / cols) + 4;
    };

    const kpisTitulados: Array<[string, string, string]> = [
      ["Nro Titulados Registrados", String(k.totalTitulados), "Titulados registrados en el sistema"],
      ["Empleabilidad", `${k.tasaEmpleabilidadTitulados.toFixed(1)} %`, "Titulados empleados o independientes"],
      ["Tiempo promedio: Egreso a Titulación", `${k.tiempoPromedioEgresoTitulacion.toFixed(1)} meses`, "Meses promedio desde egreso a título"],
      ["Inserción Laboral: 1er empleo", `${k.tiempoPromedioInsercionTitulados.toFixed(1)} meses`, "Meses promedio hasta el 1er empleo"],
      ["Área Estadística: Empleo afín", `${k.porcentajeEmpleoEstadistica.toFixed(1)} %`, "Empleo en área afín a la carrera"],
    ];

    const kpisEgresados: Array<[string, string, string]> = [
      ["Nro Egresados Registrados", String(k.totalEgresados), "Con plan de estudios concluido"],
      ["Empleabilidad: Tasa en egresados", `${k.tasaEmpleabilidadEgresados.toFixed(1)} %`, "Egresados con empleo activo"],
      ["Inserción: Tiempo hasta 1er empleo", `${k.tiempoPromedioInsercionEgresados.toFixed(1)} meses`, "Meses desde egreso al 1er empleo"],
    ];

    if (datos.vista === "TITULADOS") {
      seccion("Indicadores clave — Titulados");
      dibujarTarjetasKpi(kpisTitulados.slice(0, 3), 3);
      dibujarTarjetasKpi(kpisTitulados.slice(3), 2);
    } else if (datos.vista === "EGRESADOS") {
      seccion("Indicadores clave — Egresados");
      dibujarTarjetasKpi(kpisEgresados, 3);
    } else {
      seccion("Indicadores clave — Titulados y Egresados");
      dibujarTarjetasKpi(kpisTitulados.slice(0, 3), 3);
      dibujarTarjetasKpi(kpisTitulados.slice(3), 2);
      dibujarTarjetasKpi(kpisEgresados, 3);
    }
    doc.font("Helvetica").fillColor("#0f172a");

    // ── Secciones exclusivas de Titulados ─────────────────────────────────────
    if (datos.vista !== "EGRESADOS") {
      if (datos.porAnio.length) {
        seccion("Titulados por año de titulación (validados)");
        const max = Math.max(...datos.porAnio.map((a) => a.titulados), 1);
        const anchoBarras = ANCHO - 135;
        tabla(
          ["Año", "Titulados", "Distribución"],
          [60, 75, anchoBarras],
          datos.porAnio.map((a) => [String(a.anio), String(a.titulados), " "]),
          undefined,
          (idx, yf) => {
            const item = datos.porAnio[idx];
            if (!item) return;
            const x = M + 60 + 75 + 4;
            const w = anchoBarras - 32;
            barra(doc, x, yf + 2.5, w, 9, item.titulados / max, AZUL);
            doc.fillColor("#475569").fontSize(7)
              .text(`${((item.titulados / max) * 100).toFixed(0)}%`, x + w + 4, yf + 3, { lineBreak: false });
          }
        );
      }
    }

    // ── Egresados por año de egreso (exclusiva Egresados / Comparativo) ───────
    if (datos.vista !== "TITULADOS") {
      const porAnioEgresados = datos.porAnio.filter((a) => a.egresados > 0);
      if (porAnioEgresados.length) {
        seccion("Egresados por año de egreso");
        const maxEgr = Math.max(...porAnioEgresados.map((a) => a.egresados), 1);
        const anchoBarrasEgr = ANCHO - 135;
        tabla(
          ["Año", "Egresados", "Distribución"],
          [60, 75, anchoBarrasEgr],
          porAnioEgresados.map((a) => [String(a.anio), String(a.egresados), " "]),
          undefined,
          (idx, yf) => {
            const item = porAnioEgresados[idx];
            if (!item) return;
            const x = M + 60 + 75 + 4;
            const w = anchoBarrasEgr - 32;
            barra(doc, x, yf + 2.5, w, 9, item.egresados / maxEgr, AMBAR);
            doc.fillColor("#475569").fontSize(7)
              .text(`${((item.egresados / maxEgr) * 100).toFixed(0)}%`, x + w + 4, yf + 3, { lineBreak: false });
          }
        );
      }
    }

    // ── Situación e intención de titulación (exclusiva Egresados) ─────────────
    if (datos.vista !== "TITULADOS" && datos.intencionEgresados?.length) {
      seccion("Situación e intención de titulación (egresados)");
      const totalInt = datos.intencionEgresados.reduce((a, b) => a + b.cantidad, 0) || 1;
      tabla(
        ["Situación declarada", "Egresados", "%", "Distribución"],
        [ANCHO - 250, 70, 50, 130],
        datos.intencionEgresados.map((item) => [
          item.categoria,
          String(item.cantidad),
          `${((item.cantidad / totalInt) * 100).toFixed(1)} %`,
          " ",
        ]),
        undefined,
        (idx, yf) => {
          const item = datos.intencionEgresados?.[idx];
          if (!item) return;
          barra(doc, M + ANCHO - 250 + 70 + 50 + 6, yf + 2.5, 118, 9, item.cantidad / totalInt, AMBAR);
        }
      );
    }

    // ── Sector laboral de la vista seleccionada ───────────────────────────────
    const sectores = datos.vista === "EGRESADOS" ? datos.sectoresEgresados : datos.sectoresTitulados;
    if (sectores.length) {
      seccion(`Distribución por sector laboral (${datos.vista === "EGRESADOS" ? "egresados" : "titulados"})`);
      const totalSector = sectores.reduce((a, s) => a + s.valor, 0) || 1;
      tabla(
        ["Sector", "Registros", "%", "Distribución"],
        [ANCHO - 250, 70, 50, 130],
        sectores.map((s) => [s.name, String(s.valor), `${((s.valor / totalSector) * 100).toFixed(1)} %`, " "]),
        undefined,
        (idx, yf) => {
          const s = sectores[idx];
          if (!s) return;
          barra(doc, M + ANCHO - 250 + 70 + 50 + 6, yf + 2.5, 118, 9, s.valor / totalSector, VERDE);
        }
      );
    }

    // ── Geografía de la vista seleccionada ────────────────────────────────────
    const geo = datos.vista === "EGRESADOS" ? datos.geografiaEgresados : datos.geografiaTitulados;
    if (geo.length) {
      seccion(`Distribución geográfica (${datos.vista === "EGRESADOS" ? "egresados" : "titulados"})`);
      const totalGeo = geo.reduce((a, g) => a + g.total, 0) || 1;
      tabla(
        ["Ciudad / región / país", "Registros", "%"],
        [ANCHO - 180, 90, 90],
        geo.map((g) => [g.ciudad, String(g.total), `${((g.total / totalGeo) * 100).toFixed(1)} %`])
      );
    }

    // ── Resumen de Titulados por Gestión ──────────────────────────────────────
    if (datos.cohortes.length && datos.vista !== "EGRESADOS") {
      seccion("Resumen de titulados por gestión");
      tabla(
        ["Año Titulación", "Titulados", "Empleados", "En Estadística", "% Empleabilidad"],
        [95, 75, 80, 90, ANCHO - 340],
        datos.cohortes.map((c) => {
          const emp = c.empleados ?? 0;
          const est = c.enEstadistica ?? 0;
          const pctEmp = c.titulados > 0 ? `${((emp / c.titulados) * 100).toFixed(1)} %` : "—";
          return [
            c.cohorte,
            String(c.titulados),
            String(emp),
            String(est),
            pctEmp,
          ];
        })
      );
    }

    // ── Modalidades (Titulados) / Motivos (Egresados) ─────────────────────────
    if (datos.modalidades.length && datos.vista !== "EGRESADOS") {
      seccion("Modalidades de titulación");
      const total = datos.modalidades.reduce((a, m) => a + m.total, 0) || 1;
      tabla(
        ["Modalidad", "Titulados", "%"],
        [ANCHO - 200, 100, 100],
        datos.modalidades.map((m) => [
          m.modalidad,
          String(m.total),
          `${((m.total / total) * 100).toFixed(1)} %`,
        ])
      );
    }

    if (datos.motivos.length && datos.vista !== "TITULADOS") {
      seccion("Motivos de no titulación (egresados)");
      const total = datos.motivos.reduce((a, m) => a + m.total, 0) || 1;
      tabla(
        ["Motivo", "Egresados", "%"],
        [ANCHO - 200, 100, 100],
        datos.motivos.map((m) => [
          etiqueta(m.motivo, ETIQUETAS),
          String(m.total),
          `${((m.total / total) * 100).toFixed(1)} %`,
        ])
      );
    }

    // ── Detalle de registros (si fue solicitado) ──────────────────────────────
    if (datos.personas.length) {
      seccion("Detalle de registros");
      tabla(
        ["N°", "Cédula", "Nombre y apellidos", "Tipo", "Año", "Modalidad / Sector", "Ciudad"],
        [28, 58, ANCHO - 336, 55, 38, 78, 79],
        datos.personas.slice(0, 600).map((p, i) => [
          String(i + 1),
          String(p.cedulaIdentidad ?? ""),
          String(p.nombresApellidos ?? ""),
          etiqueta(p.tipo, ETIQUETAS),
          String(p.anioTitulacion ?? "—"),
          String(p.modalidadTitulacion ?? etiqueta(p.sectorTrabajo, ETIQUETAS) ?? "—"),
          String(p.ciudadRegionTrabajo ?? "—"),
        ]),
        () => GRIS
      );
      if (datos.personas.length > 600) {
        const totalReal =
          datos.vista === "TITULADOS"
            ? datos.kpis.totalTitulados
            : datos.vista === "EGRESADOS"
              ? datos.kpis.totalEgresados
              : datos.kpis.totalTitulados + datos.kpis.totalEgresados;
        doc.fillColor(GRIS).fontSize(8).text(
          `Se muestran los primeros 600 registros de ${Math.max(totalReal, datos.personas.length)}. Para el detalle completo use la exportación a Excel o CSV.`,
          M, doc.y, { align: "left" }
        );
        doc.fillColor("#0f172a");
      }
    }

    if (doc.y > doc.page.height - 155) {
      doc.addPage();
    }

    doc.moveDown(0.8);
    doc.fillColor(AMBAR).fontSize(7).text(
      "Documento generado automáticamente desde la base de datos del sistema. Los indicadores se calculan sobre los registros vigentes al momento de la emisión.",
      M, doc.y, { width: ANCHO, align: "left" }
    );

    const rango = doc.bufferedPageRange();
    const ultimaPagina = rango.start + rango.count - 1;

    for (let i = rango.start; i <= ultimaPagina; i++) {
      doc.switchToPage(i);
      const margenInferiorOriginal = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const yPie = doc.page.height - 34;

      if (i === ultimaPagina && datos.firma) {
        const yFirma = yPie - 52;
        const xCentro = doc.page.width / 2;
        const textoFirma = `${datos.firma.cargo} ${datos.firma.nombre}`.trim();
        doc.strokeColor("#0f172a").lineWidth(1);
        doc.moveTo(xCentro - 120, yFirma).lineTo(xCentro + 120, yFirma).stroke();
        doc.fillColor("#0f172a").fontSize(9.5).font("Helvetica-Bold");
        doc.text(textoFirma, M, yFirma + 8, { width: ANCHO, align: "center", lineBreak: false });
      }

      doc.rect(0, yPie, doc.page.width, 34).fill("#f1f5f9");
      doc.fillColor(GRIS).fontSize(7).font("Helvetica");
      doc.text(
        "Sistema de Seguimiento a Titulados y Egresados · Carrera de Estadística · UMSA",
        M,
        yPie + 8,
        { lineBreak: false }
      );
      doc.text(`Página ${i + 1} de ${rango.count}`, M, yPie + 8, {
        width: ANCHO,
        align: "right",
        lineBreak: false,
      });
      doc.text(`Generado el ${fecha}`, M, yPie + 18, {
        width: ANCHO,
        align: "right",
        lineBreak: false,
      });
      doc.page.margins.bottom = margenInferiorOriginal;
    }

    doc.end();
  });
}