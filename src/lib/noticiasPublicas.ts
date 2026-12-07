import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { noticiasCursos } from "@/db/schema";
import type { NoticiaPublica } from "@/components/Publicaciones";
import { normalizarUrlImagenNoticia } from "@/lib/urlImagenNoticia";

/**
 * Lista las publicaciones visibles para el público. Se usa desde Server Components
 * para que noticias y convocatorias lleguen en el HTML inicial (contenido rastreable)
 * en lugar de cargarse después con `fetch` en el navegador.
 *
 * Si la base de datos no está disponible, devuelve una lista vacía para que la página
 * muestre su estado informativo en vez de fallar por completo.
 */
export async function listarNoticiasPublicas(): Promise<NoticiaPublica[]> {
  try {
    const filas = await db
      .select()
      .from(noticiasCursos)
      .where(eq(noticiasCursos.publicado, true))
      .orderBy(desc(noticiasCursos.fecha), desc(noticiasCursos.id));

    return filas.map((n) => ({
      id: n.id,
      titulo: n.titulo,
      cuerpo: n.cuerpo,
      tipo: n.tipo,
      categoria: n.categoria,
      fecha: String(n.fecha),
      imagenUrl: normalizarUrlImagenNoticia(n.imagenUrl),
      publicado: n.publicado,
    }));
  } catch {
    return [];
  }
}
