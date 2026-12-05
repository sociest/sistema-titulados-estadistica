import type { MetadataRoute } from "next";
import { URL_BASE } from "@/lib/seo";

/**
 * Reglas para crawlers. `Disallow` es una convención de exclusión voluntaria: no
 * sustituye a la autenticación. Las rutas privadas se protegen en el middleware.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin/",
          "/kardex/",
          "/portal/",
          "/api/",
          "/cambiar-correo",
          "/verificar",
          "/recuperar",
        ],
      },
    ],
    sitemap: `${URL_BASE}/sitemap.xml`,
    host: URL_BASE,
  };
}
