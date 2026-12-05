import type { MetadataRoute } from "next";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { noticiasCursos } from "@/db/schema";
import { URL_BASE } from "@/lib/seo";

/**
 * Índice de URLs públicas para buscadores.
 *
 * Solo incluye páginas abiertas: las rutas /admin, /kardex, /portal y /api quedan
 * fuera y además se marcan con `noindex` en sus layouts. La protección real de esas
 * rutas sigue siendo el middleware y los guards del servidor.
 *
 * Se genera en cada petición para incluir las noticias publicadas. Si la base de
 * datos no responde, se entrega igualmente el listado de páginas fijas.
 */
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const ahora = new Date();

  const fijas: MetadataRoute.Sitemap = [
    {
      url: `${URL_BASE}/titulados`,
      lastModified: ahora,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${URL_BASE}/kpis/titulados`,
      lastModified: ahora,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${URL_BASE}/kpis/egresados`,
      lastModified: ahora,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${URL_BASE}/noticias`,
      lastModified: ahora,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${URL_BASE}/login`,
      lastModified: ahora,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${URL_BASE}/registro`,
      lastModified: ahora,
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];

  try {
    const publicaciones = await db
      .select({
        id: noticiasCursos.id,
        fecha: noticiasCursos.fecha,
        actualizadoEn: noticiasCursos.actualizadoEn,
      })
      .from(noticiasCursos)
      .where(eq(noticiasCursos.publicado, true))
      .orderBy(desc(noticiasCursos.fecha), desc(noticiasCursos.id))
      .limit(500);

    const articulos: MetadataRoute.Sitemap = publicaciones.map((n) => ({
      url: `${URL_BASE}/noticias/${n.id}`,
      lastModified: n.actualizadoEn ?? new Date(`${n.fecha}T00:00:00Z`),
      changeFrequency: "monthly",
      priority: 0.6,
    }));

    return [...fijas, ...articulos];
  } catch {
    return fijas;
  }
}
