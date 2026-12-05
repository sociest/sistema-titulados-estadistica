import type { Metadata } from "next";

/** El portal de Kardex es privado: no debe aparecer en buscadores. */
export const metadata: Metadata = {
  title: "Kardex",
  robots: { index: false, follow: false },
};

export default function KardexLayout({ children }: { children: React.ReactNode }) {
  return children;
}
