import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Verificación de correo",
  robots: { index: false, follow: false },
};

export default function VerificarLayout({ children }: { children: React.ReactNode }) {
  return children;
}
