"use client";

import Link from "next/link";
import {
  BarChart3,
  CheckCircle2,
  FileCheck2,
  Upload,
  Users,
} from "lucide-react";

interface KardexNavProps {
  activa: "solicitudes" | "personas" | "importar" | "dashboard";
  /** Si la página ya incluye sus propios botones de exportación (ej. /admin/personas), oculta este bloque para no duplicarlo. */
  ocultarExportar?: boolean;
}

export default function KardexNav({ activa, ocultarExportar = false }: KardexNavProps) {
  const btnInactivo =
    "inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 transition";

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/kardex/solicitudes"
            className={
              activa === "solicitudes"
                ? "inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition"
                : btnInactivo
            }
          >
            {activa === "solicitudes" ? (
              <FileCheck2 className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            )}
            Solicitudes de Titulación
          </Link>
          <Link
            href="/admin/personas"
            className={
              activa === "personas"
                ? "inline-flex items-center gap-2 rounded-xl bg-blue-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition"
                : btnInactivo
            }
          >
            <Users className={activa === "personas" ? "h-4 w-4" : "h-4 w-4 text-blue-800 dark:text-blue-400"} />
            Registrar Personas
          </Link>
          <Link
            href="/admin/importar"
            className={
              activa === "importar"
                ? "inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition"
                : btnInactivo
            }
          >
            <Upload className={activa === "importar" ? "h-4 w-4" : "h-4 w-4 text-teal-700 dark:text-teal-400"} />
            Importar Usuarios (Excel / CSV)
          </Link>
          <Link
            href="/admin/dashboard"
            className={
              activa === "dashboard"
                ? "inline-flex items-center gap-2 rounded-xl bg-blue-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition"
                : btnInactivo
            }
          >
            <BarChart3 className={activa === "dashboard" ? "h-4 w-4" : "h-4 w-4 text-blue-800 dark:text-blue-400"} />
            Indicadores
          </Link>
        </div>
      </div>
    </>
  );
}
