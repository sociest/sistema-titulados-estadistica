import type { Metadata } from "next";

/** Los portales de titulados y egresados contienen datos personales: no se indexan. */
export const metadata: Metadata = {
  title: "Portal personal",
  robots: { index: false, follow: false },
};

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return children;
}
