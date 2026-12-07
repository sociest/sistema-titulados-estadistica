"use client";

import { useState } from "react";
import { Megaphone, Newspaper } from "lucide-react";
import { normalizarUrlImagenNoticia } from "@/lib/urlImagenNoticia";

/**
 * Portada de una publicación con degradado de respaldo si la imagen falla.
 * Se aísla en un componente cliente para que la página de detalle siga siendo
 * un Server Component y su contenido quede en el HTML inicial.
 */
export default function NoticiaPortada({
  imagenUrl,
  titulo,
  categoria,
}: {
  imagenUrl: string | null;
  titulo: string;
  categoria: string;
}) {
  const [error, setError] = useState(false);
  const esConvocatoria = categoria === "convocatoria";
  const srcNormalizada = normalizarUrlImagenNoticia(imagenUrl);

  if (srcNormalizada && !error) {
    return (
      <div className="rounded-3xl overflow-hidden shadow-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
        <img
          src={srcNormalizada}
          alt={titulo}
          onError={() => setError(true)}
          className="w-full max-h-[440px] object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`rounded-3xl flex flex-col items-center justify-center bg-gradient-to-br text-white shadow-lg border border-white/10 h-64 sm:h-80 ${
        esConvocatoria
          ? "from-teal-700 via-teal-800 to-slate-900"
          : "from-blue-800 via-blue-900 to-slate-900"
      }`}
    >
      <div className="w-20 h-20 rounded-3xl bg-white/15 border border-white/25 flex items-center justify-center">
        {esConvocatoria ? (
          <Megaphone className="w-10 h-10" />
        ) : (
          <Newspaper className="w-10 h-10" />
        )}
      </div>
      <p className="mt-4 text-xs font-black uppercase tracking-[0.25em] opacity-80">
        {esConvocatoria ? "Convocatoria" : "Noticia"} · Carrera de Estadística
      </p>
    </div>
  );
}
