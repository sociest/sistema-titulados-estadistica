import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/db";
import { errorInterno, exigirAdmin, leerSesionVigente } from "@/lib/guards";
import { registrarAuditoria } from "@/lib/auditoria";
import { TABLAS_RESPALDO, identificadorSql, literalSql } from "@/lib/backup";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const LOTE_STREAM = 500;
const TIMEOUT_INACTIVIDAD_MS = 60_000;

/**
 * GET /api/respaldar → respaldo lógico consistente en STREAMING real con backpressure.
 *
 * Lee directamente de PostgreSQL mediante paginación keyset (`WHERE pk > $1 LIMIT 500`)
 * dentro de una transacción `REPEATABLE READ READ ONLY` invocada bajo demanda en `pull()`:
 *  1. Obtiene nombres reales de columna en PostgreSQL (`snake_case`), generando SQL 100 %
 *     restaurable con `psql` (más `setval` para secuencias `SERIAL`).
 *  2. Respeta contrapresión de Web Streams: solo lee el siguiente lote cuando el cliente
 *     consume el anterior, manteniendo la memoria en < 5 MB.
 */
export async function GET(req: NextRequest) {
  const denegado = await exigirAdmin(req);
  if (denegado) return denegado;

  const sesion = await leerSesionVigente(req);
  if (!sesion || sesion.rol !== "admin") {
    return NextResponse.json({ error: "Debe iniciar sesión" }, { status: 401 });
  }

  try {
    const formato = (new URL(req.url).searchParams.get("formato") ?? "json").toLowerCase();
    if (formato !== "json" && formato !== "sql") {
      return NextResponse.json(
        { error: "Formato no soportado. Use formato=json o formato=sql." },
        { status: 400 }
      );
    }

    const cliente = await pool.connect();
    let liberado = false;
    let timerInactividad: ReturnType<typeof setTimeout> | null = null;

    const limpiarTimer = () => {
      if (timerInactividad) {
        clearTimeout(timerInactividad);
        timerInactividad = null;
      }
    };

    const liberar = async () => {
      limpiarTimer();
      if (liberado) return;
      liberado = true;
      await cliente.query("COMMIT").catch(() => {});
      cliente.release();
    };

    try {
      await cliente.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");

      const expresionesConteo = TABLAS_RESPALDO.map(
        ({ nombre }) => `(SELECT count(*)::int FROM ${identificadorSql(nombre)}) AS ${identificadorSql(nombre)}`
      ).join(", ");
      const resConteos = await cliente.query<Record<string, number>>(`SELECT ${expresionesConteo}`);
      const filaConteos = resConteos.rows[0] ?? {};
      const conteos: Record<string, number> = {};
      for (const { nombre } of TABLAS_RESPALDO) {
        conteos[nombre] = Number(filaConteos[nombre] ?? 0);
      }

      const sello = new Date().toISOString().replace(/[:.]/g, "-");
      const nombreArchivo = `respaldo_sistema_${sello}.${formato}`;
      const origen = new URL(req.url).origin;

      const promesaAuditoria = registrarAuditoria({
        accion: "exportar",
        entidad: "respaldo",
        idUsuario: sesion.sub,
        detalles: `Respaldo completo en streaming · formato ${formato} · ${Object.entries(conteos)
          .map(([t, n]) => `${t}=${n}`)
          .join(", ")}`,
        req,
      });

      const enc = new TextEncoder();

      if (formato === "json") {
        let cabeceraEnviada = false;
        let idxTabla = 0;
        let tablaAbierta = false;
        let ultimoPk = 0;
        let primeraFila = true;

        const stream = new ReadableStream<Uint8Array>({
          async pull(control) {
            limpiarTimer();
            timerInactividad = setTimeout(() => {
              void liberar();
              try {
                control.error(new Error("Tiempo de espera agotado durante la descarga del respaldo"));
              } catch {}
            }, TIMEOUT_INACTIVIDAD_MS);

            try {
              if (!cabeceraEnviada) {
                cabeceraEnviada = true;
                const meta = {
                  respaldo: "Sistema de Seguimiento a Titulados y Egresados",
                  generadoEn: new Date().toISOString(),
                  generadoPor: origen,
                  nota: "Volcado consistente generado en streaming por lotes.",
                  conteos,
                };
                const cabecera = JSON.stringify(meta, null, 2).slice(0, -2);
                control.enqueue(enc.encode(`${cabecera},\n  "datos": {\n`));
                return;
              }

              if (idxTabla >= TABLAS_RESPALDO.length) {
                control.enqueue(enc.encode("  }\n}\n"));
                await liberar();
                await promesaAuditoria;
                control.close();
                return;
              }

              const { nombre, pk } = TABLAS_RESPALDO[idxTabla]!;
              const tablaSql = identificadorSql(nombre);
              const pkSql = identificadorSql(pk);

              if (!tablaAbierta) {
                tablaAbierta = true;
                ultimoPk = 0;
                primeraFila = true;
                control.enqueue(enc.encode(`    ${JSON.stringify(nombre)}: [`));
                return;
              }

              const lote = await cliente.query<Record<string, unknown>>(
                `SELECT * FROM ${tablaSql} WHERE ${pkSql} > $1 ORDER BY ${pkSql} ASC LIMIT $2`,
                [ultimoPk, LOTE_STREAM]
              );

              if (lote.rows.length > 0) {
                const trozo: string[] = [];
                for (const fila of lote.rows) {
                  ultimoPk = Number(fila[pk] ?? ultimoPk);
                  trozo.push(`${primeraFila ? "\n      " : ",\n      "}${JSON.stringify(fila)}`);
                  primeraFila = false;
                }
                control.enqueue(enc.encode(trozo.join("")));
                if (lote.rows.length === LOTE_STREAM) return;
              }

              const comaTabla = idxTabla < TABLAS_RESPALDO.length - 1 ? "," : "";
              control.enqueue(enc.encode(`${primeraFila ? "" : "\n    "}]${comaTabla}\n`));
              idxTabla++;
              tablaAbierta = false;
            } catch (err) {
              await liberar();
              control.error(err);
            }
          },
          async cancel() {
            await liberar();
          },
        });

        return new NextResponse(stream, {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
            "Cache-Control": "no-store, max-age=0",
            "X-Content-Type-Options": "nosniff",
          },
        });
      }

      // ── formato SQL: sentencias INSERT válidas con columnas reales de PostgreSQL ──
      let cabeceraSqlEnviada = false;
      let idxTabla = 0;
      let tablaIniciada = false;
      let ultimoPk = 0;
      let tieneFilas = false;

      const stream = new ReadableStream<Uint8Array>({
        async pull(control) {
          limpiarTimer();
          timerInactividad = setTimeout(() => {
            void liberar();
            try {
              control.error(new Error("Tiempo de espera agotado durante la descarga del respaldo"));
            } catch {}
          }, TIMEOUT_INACTIVIDAD_MS);

          try {
            if (!cabeceraSqlEnviada) {
              cabeceraSqlEnviada = true;
              control.enqueue(
                enc.encode(`-- Respaldo generado por la aplicación el ${new Date().toISOString()}\nBEGIN;\n`)
              );
              return;
            }

            if (idxTabla >= TABLAS_RESPALDO.length) {
              control.enqueue(enc.encode("\nCOMMIT;\n"));
              await liberar();
              await promesaAuditoria;
              control.close();
              return;
            }

            const { nombre, pk, secuencia } = TABLAS_RESPALDO[idxTabla]!;
            const tablaSql = identificadorSql(nombre);
            const pkSql = identificadorSql(pk);

            if (!tablaIniciada) {
              tablaIniciada = true;
              ultimoPk = 0;
              tieneFilas = false;
              control.enqueue(enc.encode(`\n-- Tabla: ${nombre} (${conteos[nombre] ?? 0} registros)\n`));
              return;
            }

            const lote = await cliente.query<Record<string, unknown>>(
              `SELECT * FROM ${tablaSql} WHERE ${pkSql} > $1 ORDER BY ${pkSql} ASC LIMIT $2`,
              [ultimoPk, LOTE_STREAM]
            );

            if (lote.rows.length > 0) {
              tieneFilas = true;
              const lineas: string[] = [];
              for (const fila of lote.rows) {
                ultimoPk = Number(fila[pk] ?? ultimoPk);
                const cols = Object.keys(fila);
                const colsSql = cols.map(identificadorSql).join(", ");
                const valsSql = cols.map((c) => literalSql(fila[c])).join(", ");
                lineas.push(`INSERT INTO ${tablaSql} (${colsSql}) VALUES (${valsSql});\n`);
              }
              control.enqueue(enc.encode(lineas.join("")));
              if (lote.rows.length === LOTE_STREAM) return;
            }

            if (secuencia && tieneFilas) {
              control.enqueue(
                enc.encode(
                  `SELECT setval(pg_get_serial_sequence('${nombre}', '${pk}'), COALESCE((SELECT MAX(${pkSql}) FROM ${tablaSql}), 1), true);\n`
                )
              );
            }

            idxTabla++;
            tablaIniciada = false;
          } catch (err) {
            await liberar();
            control.error(err);
          }
        },
        async cancel() {
          await liberar();
        },
      });

      return new NextResponse(stream, {
        status: 200,
        headers: {
          "Content-Type": "application/sql; charset=utf-8",
          "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
          "Cache-Control": "no-store, max-age=0",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch (e) {
      await liberar();
      throw e;
    }
  } catch (error: unknown) {
    return errorInterno(error, "api/respaldar");
  }
}
