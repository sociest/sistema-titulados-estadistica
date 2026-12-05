import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Registro de egresados y titulados",
  description:
    "Formulario público para que titulados y egresados de la Carrera de Estadística actualicen su información institucional.",
  alternates: { canonical: "/registro" },
};

export default function RegistroLayout({ children }: { children: React.ReactNode }) {
  return children;
}
