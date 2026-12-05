import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cambiar credencial de acceso",
  robots: { index: false, follow: false },
};

export default function CambiarCorreoLayout({ children }: { children: React.ReactNode }) {
  return children;
}
