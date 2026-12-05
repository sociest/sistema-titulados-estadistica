/**
 * Datos base para metadata, sitemap, robots y datos estructurados.
 *
 * La URL pública se toma de `NEXT_PUBLIC_APP_URL` (la misma variable que usan los
 * enlaces de correo). Si el build no la define, se usa el dominio institucional
 * documentado en `DOKPLOY.md` para no generar URLs relativas en el sitemap.
 */
export const URL_BASE = (
  process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://titulados.umsa.bo"
).replace(/\/+$/, "");

export const NOMBRE_SITIO = "Sistema de Seguimiento a Titulados";
export const NOMBRE_INSTITUCION = "Carrera de Estadística · Universidad Mayor de San Andrés";
export const DESCRIPCION_SITIO =
  "Sistema oficial de seguimiento a titulados y egresados de la Carrera de Estadística de la Universidad Mayor de San Andrés: indicadores de empleabilidad, trayectoria profesional, noticias y convocatorias.";

/** Imagen social compartida por las páginas públicas. */
export const OG_IMAGE = {
  url: "/og-image.png",
  width: 1200,
  height: 630,
  alt: "Carrera de Estadística · Universidad Mayor de San Andrés",
} as const;

/** Convierte una ruta interna en una URL absoluta para datos estructurados. */
export function urlAbsoluta(ruta: string): string {
  return `${URL_BASE}${ruta.startsWith("/") ? ruta : `/${ruta}`}`;
}

/** Primer párrafo de un texto, recortado para descripciones y metadatos. */
export function resumenTexto(texto: string, maximo = 160): string {
  const limpio = texto
    .replace(/\s+/g, " ")
    .replace(/[#*_`>\[\]]/g, "")
    .trim();
  if (limpio.length <= maximo) return limpio;
  return `${limpio.slice(0, maximo - 1).trimEnd()}…`;
}
