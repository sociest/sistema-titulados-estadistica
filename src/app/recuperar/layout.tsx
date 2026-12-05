import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Recuperar acceso",
  description: "Recuperación de contraseña del Sistema de Seguimiento a Titulados - UMSA.",
  robots: { index: false, follow: false },
};

export default function RecuperarLayout({ children }: { children: React.ReactNode }) {
  return children;
}
