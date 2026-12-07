/**
 * Normaliza URLs de imágenes subidas al sistema de noticias.
 *
 * Antes se guardaban como `/api/noticias/imagen/<uuid>.<ext>`, ruta bloqueada por
 * el middleware para visitantes sin sesión (`APIS_ADMIN_O_KARDEX`). Al reescribirlas
 * a `/noticias/imagen/<uuid>.<ext>`, las imágenes nuevas y existentes vuelven a ser
 * visibles para usuarios externos sin abrir `/api/noticias/imagen` en el middleware.
 */
export function normalizarUrlImagenNoticia(url: string | null | undefined): string | null {
  if (!url) return null;
  const limpia = url.trim();
  if (!limpia) return null;
  return limpia.replace(
    /^\/api\/noticias\/imagen\/([a-f0-9-]{36}\.(?:jpg|png|webp))$/i,
    "/noticias/imagen/$1"
  );
}
