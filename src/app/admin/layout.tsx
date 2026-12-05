import type { Metadata } from "next";

/** Las rutas administrativas nunca se indexan ni se siguen desde buscadores. */
export const metadata: Metadata = {
  title: "Administración",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
