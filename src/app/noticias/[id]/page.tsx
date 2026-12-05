import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ArrowLeft, Calendar, FileText, Tag } from "lucide-react";
import { db } from "@/db";
import { noticiasCursos } from "@/db/schema";
import JsonLd from "@/components/JsonLd";
import NoticiaPortada from "@/components/NoticiaPortada";
import { NOMBRE_INSTITUCION, NOMBRE_SITIO, resumenTexto, urlAbsoluta } from "@/lib/seo";

export const dynamic = "force-dynamic";

const tipoLabel: Record<string, string> = {
  noticia_institucional: "Noticia institucional",
  curso_evento: "Curso / evento",
  noticia_social: "Noticia social",
};

const obtenerNoticia = cache(async (id: number) => {
  if (!Number.isInteger(id) || id <= 0) return null;
  const filas = await db
    .select()
    .from(noticiasCursos)
    .where(and(eq(noticiasCursos.id, id), eq(noticiasCursos.publicado, true)))
    .limit(1);
  return filas[0] ?? null;
});

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const n = await obtenerNoticia(Number(params.id));
  if (!n) {
    return {
      title: "Publicación no disponible",
      robots: { index: false, follow: false },
    };
  }

  const descripcion = resumenTexto(n.cuerpo);
  const imagen = n.imagenUrl
    ? n.imagenUrl.startsWith("http")
      ? n.imagenUrl
      : urlAbsoluta(n.imagenUrl)
    : "/og-image.png";

  return {
    title: n.titulo,
    description: descripcion,
    alternates: { canonical: `/noticias/${n.id}` },
    openGraph: {
      type: "article",
      url: `/noticias/${n.id}`,
      title: n.titulo,
      description: descripcion,
      publishedTime: String(n.fecha),
      images: [{ url: imagen, alt: n.titulo }],
    },
    twitter: {
      card: "summary_large_image",
      title: n.titulo,
      description: descripcion,
      images: [imagen],
    },
  };
}

export default async function NoticiaDetallePage({ params }: { params: { id: string } }) {
  const n = await obtenerNoticia(Number(params.id));
  if (!n) notFound();

  const parrafos = n.cuerpo
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const datosEstructurados = {
    "@context": "https://schema.org",
    "@type": n.categoria === "convocatoria" ? "Announcement" : "NewsArticle",
    headline: n.titulo,
    description: resumenTexto(n.cuerpo),
    datePublished: String(n.fecha),
    dateModified: n.actualizadoEn ? new Date(n.actualizadoEn).toISOString() : String(n.fecha),
    inLanguage: "es-BO",
    author: { "@type": "Organization", name: NOMBRE_INSTITUCION },
    publisher: { "@type": "Organization", name: NOMBRE_INSTITUCION },
    mainEntityOfPage: urlAbsoluta(`/noticias/${n.id}`),
    ...(n.imagenUrl
      ? { image: n.imagenUrl.startsWith("http") ? n.imagenUrl : urlAbsoluta(n.imagenUrl) }
      : {}),
    isPartOf: { "@type": "WebSite", name: NOMBRE_SITIO, url: urlAbsoluta("/titulados") },
  };

  return (
    <div className="min-h-screen dark:bg-transparent">
      <JsonLd data={datosEstructurados} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        <Link
          href="/noticias"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-bold px-4 py-2 rounded-xl bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-sm hover:bg-slate-100 dark:hover:bg-slate-700 transition"
        >
          <ArrowLeft className="w-4 h-4" /> Volver a noticias y convocatorias
        </Link>

        <article className="mt-8">
          <NoticiaPortada
            imagenUrl={n.imagenUrl}
            titulo={n.titulo}
            categoria={n.categoria}
          />

          <div className="mt-8 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full ${
                n.categoria === "convocatoria"
                  ? "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                  : "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              {n.categoria}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Calendar className="w-3.5 h-3.5" />
              {new Date(`${n.fecha}T00:00:00`).toLocaleDateString("es-ES", {
                day: "numeric",
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              })}
            </span>
          </div>

          <h1 className="mt-4 text-3xl sm:text-4xl font-black tracking-tight text-[#0f2d52] dark:text-white leading-tight">
            {n.titulo}
          </h1>

          <div className="mt-8 grid sm:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex gap-3 items-start">
              <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                <Tag className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Categoría
                </p>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100 capitalize">
                  {n.categoria}
                </p>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex gap-3 items-start">
              <div className="w-9 h-9 rounded-xl bg-purple-50 dark:bg-purple-950 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Tipo
                </p>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {tipoLabel[n.tipo] || n.tipo.replace(/_/g, " ")}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-sm">
            <h2 className="text-base font-black uppercase tracking-widest text-[#0f2d52] dark:text-white mb-5">
              Descripción {n.categoria === "convocatoria" ? "de la convocatoria" : "completa"}
            </h2>
            <div className="space-y-4">
              {parrafos.map((p, i) => (
                <p
                  key={i}
                  className="text-[15px] leading-relaxed text-slate-600 dark:text-slate-300"
                >
                  {p}
                </p>
              ))}
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
