import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Megaphone, Newspaper } from "lucide-react";
import { CardPublicacion } from "@/components/Publicaciones";
import JsonLd from "@/components/JsonLd";
import { listarNoticiasPublicas } from "@/lib/noticiasPublicas";
import { NOMBRE_SITIO, OG_IMAGE, urlAbsoluta } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Noticias y convocatorias",
  description:
    "Noticias institucionales, cursos, eventos y convocatorias de la Carrera de Estadística de la Universidad Mayor de San Andrés.",
  alternates: { canonical: "/noticias" },
  openGraph: {
    type: "website",
    url: "/noticias",
    title: "Noticias y convocatorias | Carrera de Estadística - UMSA",
    description:
      "Noticias institucionales, cursos, eventos y convocatorias de la Carrera de Estadística.",
    images: [OG_IMAGE],
  },
};

export default async function NoticiasPage() {
  const publicaciones = await listarNoticiasPublicas();
  const noticias = publicaciones.filter((item) => item.categoria === "noticia");
  const convocatorias = publicaciones.filter((item) => item.categoria === "convocatoria");

  const datosEstructurados = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Noticias y convocatorias",
    description:
      "Publicaciones institucionales de la Carrera de Estadística de la Universidad Mayor de San Andrés.",
    url: urlAbsoluta("/noticias"),
    isPartOf: { "@type": "WebSite", name: NOMBRE_SITIO, url: urlAbsoluta("/titulados") },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: publicaciones.slice(0, 20).map((n, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: urlAbsoluta(`/noticias/${n.id}`),
        name: n.titulo,
      })),
    },
  };

  return (
    <div className="min-h-screen dark:bg-transparent">
      <JsonLd data={datosEstructurados} />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <Link
          href="/titulados#noticias"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" /> Volver al seguimiento
        </Link>
        <h1 className="mt-6 text-2xl font-black uppercase text-[#0f2d52] dark:text-white">
          Noticias y convocatorias
        </h1>

        {publicaciones.length === 0 ? (
          <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
            Aún no hay publicaciones.
          </p>
        ) : (
          <div className="mt-8 space-y-10">
            {[
              { titulo: "Noticias", icono: Newspaper, items: noticias },
              { titulo: "Convocatorias", icono: Megaphone, items: convocatorias },
            ].map(({ titulo, icono: Icono, items }) => (
              <section key={titulo} aria-labelledby={`seccion-${titulo.toLowerCase()}`}>
                <h2
                  id={`seccion-${titulo.toLowerCase()}`}
                  className="mb-4 flex items-center gap-2 text-lg font-black uppercase tracking-wider text-[#0f2d52] dark:text-white"
                >
                  <Icono className="h-5 w-5" /> {titulo}
                </h2>
                {items.length ? (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {items.map((item) => (
                      <CardPublicacion key={item.id} n={item} />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Aún no hay {titulo.toLowerCase()} publicadas.
                  </p>
                )}
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
