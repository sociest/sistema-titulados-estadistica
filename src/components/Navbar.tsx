"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sun, Moon, LogOut, LogIn, Menu, X, PlayCircle, ChevronDown } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useCierreSesion } from "@/lib/useCierreSesion";
import { TUTORIALES_ADMIN, TUTORIALES_KARDEX, type TutorialItem } from "@/lib/tutoriales";

type Palette = "dis1" | "dis2" | "dis3" | "noche1" | "noche2" | "noche3";

export default function Navbar() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [palette, setPalette] = useState<Palette>("dis1");
  const [menuOpen, setMenuOpen] = useState(false);
  const [tutorialMenuAbierto, setTutorialMenuAbierto] = useState(false);
  const [tutorialActivo, setTutorialActivo] = useState<TutorialItem | null>(null);
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [salidaAbierta, setSalidaAbierta] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const { volverSeguimiento, pedir, overlay } = useCierreSesion();
  const isEstadistica = pathname === "/";
  const rolUpper = user?.rol?.toUpperCase();
  const tutorialesDisponibles: TutorialItem[] =
    rolUpper === "KARDEX"
      ? TUTORIALES_KARDEX
      : rolUpper === "ADMIN"
      ? TUTORIALES_ADMIN
      : [];
  // Páginas donde se muestra el botón home secundario hacia el inicio del seguimiento
  const isSeguimientoSub = pathname === "/titulados" || pathname === "/login" || pathname === "/admin/dashboard" || pathname.startsWith("/portal/") || pathname.startsWith("/kpis/") || pathname.startsWith("/noticias/") || pathname.startsWith("/kardex/");

  useEffect(() => {
    if (!tutorialActivo && !tutorialMenuAbierto) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setTutorialActivo(null);
        setTutorialMenuAbierto(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tutorialActivo, tutorialMenuAbierto]);

  useEffect(() => {
    const savedTheme = localStorage.getItem("theme") as "light" | "dark" | null;
    const savedPalette = localStorage.getItem("palette") as Palette | null;
    if (savedPalette) {
      setPalette(savedPalette);
      document.documentElement.setAttribute("data-palette", savedPalette);
      const isDark = savedPalette.startsWith("noche");
      setTheme(isDark ? "dark" : "light");
      if (isDark) document.documentElement.classList.add("dark");
      else document.documentElement.classList.remove("dark");
    } else if (savedTheme === "dark" || (!savedTheme && window.matchMedia("(prefers-color-scheme: dark)").matches)) {
      setTheme("dark");
      setPalette("noche1");
      document.documentElement.classList.add("dark");
      document.documentElement.setAttribute("data-palette", "noche1");
    } else {
      setTheme("light");
      setPalette("dis1");
      document.documentElement.classList.remove("dark");
      document.documentElement.setAttribute("data-palette", "dis1");
    }
  }, []);

  // Cerrar el menú al cambiar de ruta
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const applyPalette = (p: Palette) => {
    setPalette(p);
    localStorage.setItem("palette", p);
    document.documentElement.setAttribute("data-palette", p);
    const isDark = p.startsWith("noche");
    setTheme(isDark ? "dark" : "light");
    if (isDark) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  };

  const toggleTheme = () => {
    if (theme === "light") {
      applyPalette("noche1");
    } else {
      applyPalette("dis1");
    }
  };

  // Botón de rol: lleva al dashboard del usuario que inició sesión.
  const rutaRol =
    user?.rol === "admin" ? "/admin/dashboard"
    : user?.rol === "KARDEX" ? "/kardex/solicitudes"
    : user?.rol === "TITULADO" ? "/portal/titulado"
    : "/portal/egresado";
  const etiquetaRol =
    user?.rol === "admin" ? "Admin"
    : user?.rol === "KARDEX" ? "Kardex"
    : user?.rol === "TITULADO" ? "Titulado"
    : "Egresado";

  const rolActivo =
    user?.rol === "admin"
      ? pathname.startsWith("/admin")
      : user?.rol === "KARDEX"
        ? pathname.startsWith("/kardex") || pathname.startsWith("/admin/personas") || pathname.startsWith("/admin/importar")
        : pathname.startsWith(rutaRol);

  const menuItems = [
    // Inicio sale del portal. Con sesión abierta se pide confirmación antes de cerrarla.
    { label: "Inicio", href: "https://estadistica-prueba.sociest.org/", active: false, externo: true },
    { label: "Seguimiento", href: "/titulados", active: pathname === "/titulados" },
    { label: "Indicadores", href: "/kpis/titulados", active: pathname.startsWith("/kpis/") },
    { label: "Noticias", href: "/titulados#noticias", active: false },
    ...(user ? [{ label: etiquetaRol, href: rutaRol, active: rolActivo, externo: false }] : []),
  ];

  const manejarItem = (e: React.MouseEvent, item: { externo?: boolean }) => {
    if (item.externo && user) {
      e.preventDefault();
      setSalidaAbierta(true);
    }
  };

  return (
    <>
      {/* Espacio reservado para el navbar fijo (se mantiene visible al deslizar) */}
      <div className="h-[76px] w-full" aria-hidden="true" data-nav-espaciador />
      <nav data-navbar className="fixed top-0 inset-x-0 z-50 h-[76px] w-full border-b text-white" style={{ backgroundColor: "var(--nav-bg)", borderColor: "var(--nav-border)" }}>
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="flex items-center justify-between h-[76px] gap-2">
          <Link href="/titulados" data-nav-cta className="flex items-center shrink-0 min-w-0 hover:no-underline" title="Seguimiento a Titulados · Inicio">
            <img
              src="/2png/logocla.svg?v=3"
              alt="Seguimiento a Titulados"
              width={207}
              height={60}
              className="block dark:hidden h-[50px] sm:h-[56px] md:h-[60px] w-auto object-contain select-none"
            />
            <img
              src="/2png/logoosc.svg?v=3"
              alt="Seguimiento a Titulados"
              width={207}
              height={60}
              className="hidden dark:block h-[50px] sm:h-[56px] md:h-[60px] w-auto object-contain select-none"
            />
          </Link>

          {/* Menú desplegado en laptop/pc; hamburguesa al reducir resolución */}
          <ul className="hidden lg:flex items-center gap-0.5 xl:gap-1 ml-1 xl:ml-2">
            {menuItems.map((item) =>
              item.href ? (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    onClick={(e) => manejarItem(e, item)}
                    className={`px-2 xl:px-2.5 py-2 text-sm xl:text-[15px] font-normal tracking-wide rounded-lg transition whitespace-nowrap ${
                      item.active
                        ? "bg-white/15 text-white"
                        : "text-white/80 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              ) : (
                <li key={item.label}>
                    <span className="px-2 xl:px-2.5 py-2 text-sm xl:text-[15px] font-normal tracking-wide text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition cursor-pointer whitespace-nowrap">
                    {item.label}
                  </span>
                </li>
              )
            )}
            {tutorialesDisponibles.length > 0 && (
              <li className="relative">
                <button
                  type="button"
                  onClick={() => setTutorialMenuAbierto((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 text-sm xl:text-[15px] font-semibold tracking-wide rounded-lg text-teal-200 hover:text-white hover:bg-white/15 transition whitespace-nowrap"
                  title="Ver tutoriales en video por caso de uso"
                  aria-expanded={tutorialMenuAbierto}
                  aria-haspopup="menu"
                >
                  <PlayCircle className="w-4 h-4 shrink-0" />
                  Tutoriales
                  <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${tutorialMenuAbierto ? "rotate-180" : ""}`} />
                </button>
                {tutorialMenuAbierto && (
                  <>
                    <div
                      className="fixed inset-0 z-[115]"
                      onClick={() => setTutorialMenuAbierto(false)}
                    />
                    <div
                      role="menu"
                      className="absolute right-0 mt-2 w-80 max-h-[75vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl z-[120] p-1.5"
                    >
                      <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                        <p className="text-xs font-extrabold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                          Tutoriales {rolUpper === "KARDEX" ? "Kardex" : "Administrador"}
                        </p>
                      </div>
                      <ul className="py-1 space-y-0.5">
                        {tutorialesDisponibles.map((tut) => (
                          <li key={tut.id}>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setTutorialMenuAbierto(false);
                                setTutorialActivo(tut);
                              }}
                              className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition flex items-start gap-2.5"
                            >
                              <PlayCircle className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                              <span className="min-w-0">
                                <span className="block text-xs font-bold leading-snug">{tut.titulo}</span>
                                <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                                  {tut.descripcion}
                                </span>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                )}
              </li>
            )}
          </ul>

          <div className="flex items-center gap-1.5 shrink-0 justify-end min-w-0">
            <button
              onClick={toggleTheme}
              aria-label={theme === "light" ? "Cambiar a modo oscuro" : "Cambiar a modo claro"}
              className="p-2 rounded-lg border border-white/20 text-white/80 hover:bg-white/10 min-h-11 min-w-11 justify-center flex items-center"
              title={theme === "light" ? "Cambiar a modo oscuro" : "Cambiar a modo claro"}
            >
              {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-300" />}
            </button>

            {user ? (
              <button
                onClick={() => pedir("home")}
                className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-[15px] min-h-[44px] shadow-sm transition shrink-0"
                title="Cerrar sesión"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Cerrar sesión</span>
              </button>
            ) : !isEstadistica ? (
                <Link
                  href="/login"
                  data-nav-cta
                  className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl bg-white text-[#0f2d52] font-extrabold text-[15px] hover:bg-blue-50 hover:text-[#082040] hover:no-underline shrink-0 min-h-[44px] shadow-sm ring-1 ring-white/80"
                >
                <LogIn className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Ingresar</span>
              </Link>
            ) : null}

            {/* Hamburguesa - todas las opciones (solo al reducir resolución) */}
            <button
              onClick={() => setMenuOpen((o) => !o)}
              className="flex lg:hidden p-2 rounded-lg border border-white/20 text-white/90 hover:bg-white/10 min-h-11 min-w-11 justify-center items-center gap-1.5 text-xs font-bold"
              aria-label={menuOpen ? "Cerrar menú de navegación" : "Abrir menú de navegación"}
              aria-expanded={menuOpen}
              aria-controls="menu-movil"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Dropdown hamburguesa */}
      {menuOpen && (
        <div id="menu-movil" className="border-t border-white/10 shadow-2xl max-h-[calc(100svh-76px)] overflow-y-auto" style={{ backgroundColor: "var(--nav-bg)" }}>
          <ul className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col">
            {menuItems.map((item) =>
              item.href ? (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    data-nav-cta={item.active ? "true" : undefined}
                    onClick={(e) => manejarItem(e, item)}
                    className={`block px-3 py-3 rounded-xl text-[17px] font-normal transition ${item.active ? "bg-white text-[var(--nav-bg)] font-semibold hover:no-underline" : "text-white hover:bg-white/10"}`}
                  >
                    {item.label}
                  </Link>
                </li>
              ) : (
                <li key={item.label}>
                  <span className="block px-3 py-3 rounded-xl text-[17px] font-normal text-white/60 cursor-default opacity-70">
                    {item.label} ▾
                  </span>
                </li>
              )
            )}
            {tutorialesDisponibles.length > 0 && (
              <li className="pt-2 mt-2 border-t border-white/10">
                <p className="px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-teal-200/90">
                  Tutoriales {rolUpper === "KARDEX" ? "Kardex" : "Administrador"}
                </p>
                <div className="space-y-0.5">
                  {tutorialesDisponibles.map((tut) => (
                    <button
                      key={tut.id}
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setTutorialActivo(tut);
                      }}
                      className="w-full text-left flex items-center gap-2 px-3 py-2.5 rounded-xl text-[15px] font-semibold text-teal-200 hover:bg-white/10 transition"
                    >
                      <PlayCircle className="w-4 h-4 shrink-0" />
                      <span className="truncate">{tut.titulo}</span>
                    </button>
                  ))}
                </div>
              </li>
            )}
            {/* Con sesión activa tampoco hay salida en el menú desplegable. */}
            {isSeguimientoSub && !user && (
              <li>
                <button onClick={volverSeguimiento} className="w-full text-left px-3 py-3 rounded-xl text-[17px] font-normal text-white hover:bg-white/10">
                  ← Inicio del seguimiento
                </button>
              </li>
            )}
          </ul>
        </div>
      )}
      </nav>

      {salidaAbierta && (
        <div className="fixed inset-0 z-[130] bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4">
            <h2 className="font-black text-lg">¿Cerrar sesión para continuar?</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">Saldrá del sistema de seguimiento y será llevado al sitio oficial de la Carrera.</p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setSalidaAbierta(false)} disabled={saliendo} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 font-bold text-sm">No, quedarme</button>
              <button
                disabled={saliendo}
                onClick={async () => {
                  setSaliendo(true);
                  try { await logout(); } finally { window.location.href = "https://estadistica-prueba.sociest.org/"; }
                }}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm disabled:opacity-50"
              >
                {saliendo ? "Cerrando…" : "Sí, cerrar sesión"}
              </button>
            </div>
          </div>
        </div>
      )}
      {tutorialActivo && tutorialesDisponibles.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-tutorial-activo"
          onClick={() => setTutorialActivo(null)}
          className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(ev) => ev.stopPropagation()}
            className="w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                <PlayCircle className="h-5 w-5 text-teal-700 dark:text-teal-400 shrink-0" />
                <h2
                  id="titulo-tutorial-activo"
                  className="text-sm font-bold text-slate-900 dark:text-white truncate"
                >
                  {tutorialActivo.titulo}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTutorialActivo(null)}
                aria-label="Cerrar guía"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-black p-2 sm:p-3">
              <video
                key={tutorialActivo.archivo}
                src={tutorialActivo.archivo}
                controls
                autoPlay
                playsInline
                preload="metadata"
                className="aspect-video w-full rounded-lg bg-black"
              />
            </div>
          </div>
        </div>
      )}
      {overlay}
    </>
  );
}