import { unlink } from "node:fs/promises";
import path from "node:path";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  personas,
  solicitudTitulado,
  solicitudTituladoDocumento,
  solicitudTituladoHistorial,
} from "@/db/schema";

const RUTA_STORAGE_SOLICITUDES = path.join(process.cwd(), "storage", "solicitudes");

/**
 * Elimina físicamente las personas indicadas y todas sus solicitudes/documentos
 * relacionados, limpiando además los archivos adjuntos en disco tras confirmar
 * la transacción para evitar archivos huérfanos.
 */
export async function eliminarPersonasConArchivos(
  ids: number[],
  cis: string[]
): Promise<number> {
  const idsUnicos = Array.from(new Set(ids)).filter((n) => Number.isInteger(n) && n > 0);
  if (idsUnicos.length === 0) return 0;

  const cisLimpios = Array.from(
    new Set(cis.map((c) => c.trim()).filter((c) => c.length > 0))
  );

  let archivosAEliminar: string[] = [];

  if (cisLimpios.length > 0) {
    const docs = await db
      .select({ nombreAlmacenado: solicitudTituladoDocumento.nombreAlmacenado })
      .from(solicitudTituladoDocumento)
      .innerJoin(
        solicitudTitulado,
        eq(solicitudTituladoDocumento.solicitudId, solicitudTitulado.id)
      )
      .where(inArray(solicitudTitulado.ci, cisLimpios));
    archivosAEliminar = docs.map((d) => d.nombreAlmacenado);
  }

  const eliminadas = await db.transaction(async (tx) => {
    if (cisLimpios.length > 0) {
      await tx
        .delete(solicitudTituladoHistorial)
        .where(inArray(solicitudTituladoHistorial.ci, cisLimpios));
      await tx
        .delete(solicitudTitulado)
        .where(inArray(solicitudTitulado.ci, cisLimpios));
    }
    const res = await tx
      .delete(personas)
      .where(inArray(personas.id, idsUnicos))
      .returning({ id: personas.id });
    return res.length;
  });

  if (archivosAEliminar.length > 0) {
    await Promise.allSettled(
      archivosAEliminar.map((nombre) =>
        unlink(path.join(RUTA_STORAGE_SOLICITUDES, path.basename(nombre))).catch(
          (err: NodeJS.ErrnoException) => {
            if (err?.code !== "ENOENT") throw err;
          }
        )
      )
    );
  }

  return eliminadas;
}
