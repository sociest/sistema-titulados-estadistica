import type { Metadata } from "next";
import TituladosClient from "./TituladosClient";
import JsonLd from "@/components/JsonLd";
import { listarNoticiasPublicas } from "@/lib/noticiasPublicas";
import {
  DESCRIPCION_SITIO,
  NOMBRE_INSTITUCION,
  NOMBRE_SITIO,
  OG_IMAGE,
  urlAbsoluta,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Seguimiento a titulados y egresados",
  description: DESCRIPCION_SITIO,
  alternates: { canonical: "/titulados" },
  openGraph: {
    type: "website",
    url: "/titulados",
    title: "Seguimiento a titulados y egresados | Carrera de Estadística - UMSA",
    description: DESCRIPCION_SITIO,
    images: [OG_IMAGE],
  },
};

export default async function TituladosPage() {
  const noticias = await listarNoticiasPublicas();

  const datosEstructurados = {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    name: NOMBRE_INSTITUCION,
    url: urlAbsoluta("/titulados"),
    description: DESCRIPCION_SITIO,
    address: {
      "@type": "PostalAddress",
      streetAddress: "Av. Villazón N° 1995, Monoblock Central, 2do piso",
      addressLocality: "La Paz",
      addressCountry: "BO",
    },
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "secretaría",
      email: "estadistica@umsa.bo",
      telephone: "+591-2-2442100",
      availableLanguage: ["es"],
    },
    department: {
      "@type": "EducationalOrganization",
      name: NOMBRE_SITIO,
      url: urlAbsoluta("/titulados"),
    },
  };

  return (
    <>
      <JsonLd data={datosEstructurados} />
      <TituladosClient noticias={noticias} />
    </>
  );
}
