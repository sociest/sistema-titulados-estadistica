import type { Metadata, Viewport } from "next";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { AuthProvider } from "@/lib/auth";
import {
  DESCRIPCION_SITIO,
  NOMBRE_INSTITUCION,
  NOMBRE_SITIO,
  URL_BASE,
} from "@/lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(URL_BASE),
  title: {
    default: "Seguimiento a Titulados | Carrera de Estadística · UMSA",
    template: "%s | Carrera de Estadística · UMSA",
  },
  description: DESCRIPCION_SITIO,
  applicationName: NOMBRE_SITIO,
  authors: [{ name: NOMBRE_INSTITUCION }],
  creator: NOMBRE_INSTITUCION,
  publisher: "Universidad Mayor de San Andrés",
  category: "education",
  keywords: [
    "Carrera de Estadística",
    "UMSA",
    "titulados",
    "egresados",
    "seguimiento a titulados",
    "empleabilidad",
    "Universidad Mayor de San Andrés",
    "La Paz",
    "Bolivia",
  ],
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/site.webmanifest",
  openGraph: {
    type: "website",
    locale: "es_BO",
    siteName: NOMBRE_SITIO,
    title: "Seguimiento a Titulados | Carrera de Estadística - UMSA",
    description: DESCRIPCION_SITIO,
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Carrera de Estadística · Universidad Mayor de San Andrés",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Seguimiento a Titulados | Carrera de Estadística - UMSA",
    description: DESCRIPCION_SITIO,
    images: ["/og-image.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f2d52",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var d=document.documentElement,p=localStorage.getItem('palette'),t=localStorage.getItem('theme'),m=window.matchMedia('(prefers-color-scheme: dark)').matches;if(p){d.setAttribute('data-palette',p);if(p.indexOf('noche')===0)d.classList.add('dark');else d.classList.remove('dark');}else if(t==='dark'||(!t&&m)){d.classList.add('dark');d.setAttribute('data-palette','noche1');}else{d.classList.remove('dark');d.setAttribute('data-palette','dis1');}}catch(_){}`,
          }}
        />
      </head>
      <body className="min-h-screen bg-[#e3ebf4] text-slate-800 dark:bg-slate-950 dark:text-slate-100 transition-colors duration-200 antialiased">
        <AuthProvider>
          <a
            href="#contenido"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-xl focus:bg-white focus:px-4 focus:py-3 focus:text-sm focus:font-bold focus:text-[#0f2d52] focus:shadow-xl focus:outline-none focus:ring-2 focus:ring-amber-400 dark:focus:bg-slate-900 dark:focus:text-white"
          >
            Saltar al contenido principal
          </a>
          <header>
            <Navbar />
          </header>
          <main id="contenido" tabIndex={-1}>
            {children}
          </main>
          <Footer />
        </AuthProvider>
      </body>
    </html>
  );
}
