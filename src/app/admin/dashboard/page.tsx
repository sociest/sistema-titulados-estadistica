"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Users,
  Briefcase,
  GraduationCap,
  Clock,
  TrendingUp,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  RefreshCw,
  MapPin,
  CheckCircle2,
  PieChart as PieIcon,
  BarChart3,
  Layers,
  BookOpen,
  ArrowRight,
  Newspaper,
  UserCog,
  ScrollText,
  Upload,
  Mail,
  Printer,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { useAuth } from "@/lib/auth";
import Link from "next/link";
import ExportModal from "@/components/ExportModal";
import PdfSignatureModal, { type PdfPreviewResult } from "@/components/PdfSignatureModal";
import KardexNav from "@/components/KardexNav";
import GraficoSector from "@/components/GraficoSector";
import InfoTooltip from "@/components/InfoTooltip";
import { useTemaOscuro } from "@/lib/useTemaOscuro";
import { estilosEjes, estilosTooltip } from "@/lib/graficoTema";
import { SUBTITULO_SECTOR } from "@/lib/sectores";

interface DashboardData {
  kpisTitulados: {
    totalTitulados: number;
    tasaEmpleabilidadTitulados: number;
    tiempoPromedioEgresoTitulacion: number;
    tiempoPromedioInsercionTitulados: number;
    porcentajeEmpleoEstadistica: number;
  };
  kpisEgresados: {
    totalEgresados: number;
    tasaEmpleabilidadEgresados: number;
    tiempoPromedioInsercionEgresados: number;
  };
  seriesPorAnio: Array<{ anio: number; titulados: number; egresados: number }>;
  seriesSectorTitulados: Array<{ name: string; valor: number; key: string }>;
  seriesSectorEgresados: Array<{ name: string; valor: number; key: string }>;
  seriesGeoTitulados: Array<{ ciudad: string; total: number }>;
  seriesGeoEgresados: Array<{ ciudad: string; total: number }>;
  tablaCohortes: Array<{
    cohorte: string;
    titulados: number;
    egresados?: number;
    total: number;
    empleados?: number;
    enEstadistica?: number;
  }>;
  seriesModalidades: Array<{ modalidad: string; total: number }>;
  seriesMotivosNoTitulacion: Array<{ motivo: string; total: number }>;
  seriesIntencionEgresados?: Array<{ categoria: string; cantidad: number }>;
}

const ETIQUETAS_MOTIVO: Record<string, string> = {
  LABORAL: "Motivos laborales",
  ECONOMICO: "Motivos económicos",
  PERSONAL: "Motivos personales",
  EN_PROCESO: "Trámite en proceso",
  OTRO: "Otros motivos",
};

export default function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  // El bloqueo real de /admin/** lo hace src/middleware.ts en el servidor.
  // Acá solo se evita el parpadeo mientras se resuelve la sesión.
  const [vista, setVista] = useState<"TITULADOS" | "EGRESADOS">("TITULADOS");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState("");
  const [data, setData] = useState<DashboardData | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Filtros
  const [sector, setSector] = useState<string>("TODOS");
  const [modalidad, setModalidad] = useState<string>("TODAS");
  const oscuro = useTemaOscuro();
  const ejes = estilosEjes(oscuro);
  const [anioMin, setAnioMin] = useState<string>("");
  const [anioMax, setAnioMax] = useState<string>("");

  // Modal de exportación
  const [exportModal, setExportModal] = useState<{
    open: boolean;
    formato: "excel" | "csv";
    params: URLSearchParams;
  }>({ open: false, formato: "excel", params: new URLSearchParams() });
  const [exportError, setExportError] = useState<string | null>(null);

  // Modal de firma para PDF
  const [pdfSignatureModal, setPdfSignatureModal] = useState<{
    open: boolean;
    params: URLSearchParams;
  }>({ open: false, params: new URLSearchParams() });
  const [pdfExportError, setPdfExportError] = useState<string | null>(null);

  const fetchData = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append("scope", "admin");
      if (sector !== "TODOS") params.append("sector", sector);
      if (vista === "TITULADOS" && modalidad !== "TODAS") params.append("modalidad", modalidad);
      if (vista === "TITULADOS" && anioMin) params.append("anioMin", anioMin);
      if (vista === "TITULADOS" && anioMax) params.append("anioMax", anioMax);

      const res = await fetch(`/api/dashboard?${params.toString()}`, { signal: controller.signal });
      if (res.status === 401 || res.status === 403) {
        setError("Su sesión expiró. Vuelva a iniciar sesión.");
        setData(null);
        return;
      }
      if (res.ok) {
        const json = await res.json();
        if (!controller.signal.aborted) {
          setError("");
          setData(json);
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return;
      console.error("Error al cargar datos:", err);
      setError("No se pudieron cargar los indicadores.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    const demora = vista === "TITULADOS" && (anioMin || anioMax) ? 300 : 0;
    const timer = setTimeout(() => {
      void fetchData();
    }, demora);
    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vista, sector, modalidad, anioMin, anioMax]);

  const dispararDescarga = (url: string) => {
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.rel = "noopener";
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
  };

  const handleExport = (formato: "excel" | "csv") => {
    const params = new URLSearchParams();
    // Excel siempre incluye 2 hojas ordenadas: 1. Titulados y 2. Egresados.
    params.append("tipo", formato === "excel" ? "TODOS" : vista === "TITULADOS" ? "TITULADOS" : "EGRESADOS");
    if (sector !== "TODOS") params.append("sector", sector);
    if (vista === "TITULADOS" || formato === "excel") {
      if (modalidad !== "TODAS") params.append("modalidad", modalidad);
      if (anioMin) params.append("anioMin", anioMin);
      if (anioMax) params.append("anioMax", anioMax);
    }

    // `formato` NO viaja en los params firmados: lo elige el endpoint que firma el enlace,
    // para que el cliente no pueda obtener una firma y usarla con otro formato distinto.
    setExportError(null);
    setExportModal({ open: true, formato, params });
  };

  const handleExportSeleccion = (formato: "excel" | "csv") => {
    const params = new URLSearchParams();
    // Excel con tipo específico: solo la hoja de la vista actual
    const tipoSeleccion = vista === "TITULADOS" ? "TITULADO" : "EGRESADO";
    params.append("tipo", tipoSeleccion);
    if (sector !== "TODOS") params.append("sector", sector);
    if (vista === "TITULADOS") {
      if (modalidad !== "TODAS") params.append("modalidad", modalidad);
      if (anioMin) params.append("anioMin", anioMin);
      if (anioMax) params.append("anioMax", anioMax);
    }

    setExportError(null);
    setExportModal({ open: true, formato, params });
  };

  const handleExportPdf = () => {
    const params = new URLSearchParams();
    params.append("vista", vista);
    if (sector !== "TODOS") params.append("sector", sector);
    if (vista === "TITULADOS") {
      if (modalidad !== "TODAS") params.append("modalidad", modalidad);
      if (anioMin) params.append("anioMin", anioMin);
      if (anioMax) params.append("anioMax", anioMax);
    }
    setPdfExportError(null);
    setPdfSignatureModal({ open: true, params });
  };

  const handleExportPdfComparativo = () => {
    const params = new URLSearchParams();
    params.append("vista", "COMPARATIVO");
    if (sector !== "TODOS") params.append("sector", sector);
    // Los filtros de modalidad y año solo aplican a titulados en vista COMPARATIVO
    if (modalidad !== "TODAS") params.append("modalidad", modalidad);
    if (anioMin) params.append("anioMin", anioMin);
    if (anioMax) params.append("anioMax", anioMax);
    setPdfExportError(null);
    setPdfSignatureModal({ open: true, params });
  };

  /**
   * Pide al servidor una URL de descarga TEMPORAL y la abre.
   *
   * Antes se abría `/api/exportar?params` directamente. Eso ya no funciona, y no por
   * un capricho del servidor: una URL de descarga protegida solo con cookie se queda en
   * el historial del navegador y en el log del proxy, y quien la lea después descarga la
   * base de datos completa sin tener sesión. El enlace firmado caduca en 5 minutos y
   * está atado a este usuario (ISO/IEC 27001:2022, A.8.12).
   */
  const confirmExport = async () => {
    setExportError(null);
    try {
      const res = await fetch("/api/exportar/enlace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destino: exportModal.formato,
          params: Object.fromEntries(exportModal.params.entries()),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setExportError(data.error ?? "No se pudo generar el enlace de descarga.");
        return;
      }
      dispararDescarga(data.url);
      setExportModal((m) => ({ ...m, open: false }));
    } catch {
      setExportError("Error de red al generar el enlace de descarga.");
    }
  };

  const generatePdfPreview = async (
    gradoAcademico: string,
    nombre: string,
    cargoInstitucion: string
  ): Promise<PdfPreviewResult | null> => {
    setPdfExportError(null);
    try {
      const params = new URLSearchParams(pdfSignatureModal.params);
      params.append("grado", gradoAcademico);
      params.append("nombre", nombre);
      params.append("cargo", cargoInstitucion);

      const res = await fetch("/api/exportar/enlace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destino: "pdf",
          params: Object.fromEntries(params.entries()),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPdfExportError(data.error ?? "No se pudo generar el enlace del informe.");
        return null;
      }

      const pdfRes = await fetch(data.url);
      if (!pdfRes.ok) {
        let mensaje = "No se pudo generar la vista previa del PDF.";
        try {
          const errJson = await pdfRes.json();
          if (errJson?.error) mensaje = errJson.error;
        } catch {
          // respuesta no JSON
        }
        setPdfExportError(mensaje);
        return null;
      }

      const buf = await pdfRes.arrayBuffer();
      const blobUrl = URL.createObjectURL(new Blob([buf], { type: "application/pdf" }));
      const sello = new Date().toISOString().slice(0, 10);
      return {
        blobUrl,
        filename: `Indicadores_${vista}_${sello}.pdf`,
      };
    } catch {
      setPdfExportError("Error de red al generar la vista previa del PDF.");
      return null;
    }
  };

  // Nota: los botones "PDF" y "PDF + detalle" se eliminaron a pedido del usuario
  // (bugs.md §3 caso 2). El endpoint /api/exportar/pdf sigue existiendo en el
  // servidor por si más adelante se decide rehabilitarlo; lo que ya no hay es la
  // forma de dispararlo desde la interfaz. El informe oficial se obtiene con
  // "Imprimir Informe", que ahora sale con carátula y solo con las métricas.

  if (authLoading) {
    return <div className="max-w-3xl mx-auto p-8 text-sm text-slate-500 dark:text-slate-400">Verificando sesión…</div>;
  }

  if (!user || (user.rol !== "admin" && user.rol !== "KARDEX")) {
    return (
      <div className="max-w-3xl mx-auto p-8">
        <div className="bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-900 rounded-xl p-6 text-sm">
          <b>Acceso restringido:</b> el dashboard completo es exclusivo de administrador o Kardex.
          <br />
          <a href="/login" className="text-blue-800 dark:text-blue-400 font-bold underline">
            Ir a iniciar sesión
          </a>
          <span className="mx-2">·</span>
          <a href="/" className="underline">Volver al inicio informativo</a>
        </div>
      </div>
    );
  }
  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {user.rol === "KARDEX" && <KardexNav activa="dashboard" ocultarExportar />}
      {error && (
        <div className="bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-900 rounded-xl px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
          {error}
        </div>
      )}

      {/* Header Institucional de Acreditación */}
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4 transition-colors">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-900 dark:text-blue-400 mb-1">
              <span className="w-2 h-2 rounded-full bg-blue-700 dark:bg-blue-500" />
              Carrera de Estadística · UMSA
            </div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                Panel de Seguimiento y Acreditación
              </h1>
              <InfoTooltip
                side="bottom"
                title="Alcance del panel"
                content="Consolida indicadores oficiales sobre registros activos y validados. Permite filtrar por sector, modalidad o año de titulación y exportar reportes con firma."
              />
            </div>
          </div>

           <div className="flex items-center gap-2 flex-wrap">
             <button
               onClick={() => handleExport("excel")}
               className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/70 text-emerald-900 hover:text-emerald-950 dark:text-emerald-200 dark:hover:text-white border border-emerald-300/80 dark:border-emerald-800 rounded-xl text-xs font-bold shadow-xs transition-all"
             >
               <FileSpreadsheet className="w-3.5 h-3.5" />
               Excel conjunto (Titulados y Egresados)
             </button>
             <button
               onClick={() => handleExportSeleccion("excel")}
               className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/60 dark:hover:bg-emerald-800/70 text-emerald-900 hover:text-emerald-950 dark:text-emerald-200 dark:hover:text-white border border-emerald-300/80 dark:border-emerald-800 rounded-xl text-xs font-bold shadow-xs transition-all"
             >
               <FileSpreadsheet className="w-3.5 h-3.5" />
               {vista === "TITULADOS" ? "Excel (Titulados)" : "Excel (Egresados)"}
             </button>
             <button
               onClick={() => handleExport("csv")}
               className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white border border-slate-300/80 dark:border-slate-700 rounded-xl text-xs font-bold shadow-xs transition-all"
             >
               <Download className="w-3.5 h-3.5" />
               CSV ({vista === "TITULADOS" ? "Titulados" : "Egresados"})
             </button>
             <button
               onClick={handleExportPdf}
               className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-900 hover:bg-blue-950 dark:bg-blue-700 dark:hover:bg-blue-600 text-white border border-blue-950 dark:border-blue-600 rounded-xl text-xs font-bold shadow-sm transition-all"
             >
               <Printer className="w-3.5 h-3.5" />
               {vista === "TITULADOS"
                 ? "Imprimir indicadores de titulados"
                 : "Imprimir indicadores de egresados"}
             </button>
             <button
               onClick={handleExportPdfComparativo}
               className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-900 hover:bg-indigo-950 dark:bg-indigo-700 dark:hover:bg-indigo-600 text-white border border-indigo-950 dark:border-indigo-600 rounded-xl text-xs font-bold shadow-sm transition-all"
             >
               <Printer className="w-3.5 h-3.5" />
               Imprimir indicadores conjuntos (Titulados y Egresados)
             </button>
           </div>
        </div>

        {/* Accesos directos a módulos administrativos */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 flex-wrap">
          <Link
            href="/admin/personas"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/70 text-blue-900 hover:text-blue-950 dark:text-blue-200 dark:hover:text-white border border-blue-300/80 dark:border-blue-800 rounded-xl text-xs font-bold transition-all"
          >
            <Users className="w-3.5 h-3.5" />
            {vista === "TITULADOS" ? "Registrar titulados" : "Registrar egresados"}
          </Link>
          <Link
            href="/admin/importar"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-900/70 text-teal-900 hover:text-teal-950 dark:text-teal-200 dark:hover:text-white border border-teal-300/80 dark:border-teal-800 rounded-xl text-xs font-bold transition-all"
          >
            <Upload className="w-3.5 h-3.5" />
            {vista === "TITULADOS" ? "Importar titulados" : "Importar egresados"}
          </Link>
          {user.rol === "admin" && (
            <>
              <Link
                href="/admin/noticias"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/70 text-amber-900 hover:text-amber-950 dark:text-amber-200 dark:hover:text-white border border-amber-300/80 dark:border-amber-800 rounded-xl text-xs font-bold transition-all"
              >
                <Newspaper className="w-3.5 h-3.5" />
                Crear/editar noticia
              </Link>
              <Link
                href="/admin/usuarios"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white border border-slate-300/80 dark:border-slate-700 rounded-xl text-xs font-bold transition-all"
              >
                <UserCog className="w-3.5 h-3.5" />
                Gestión de usuarios
              </Link>
              <Link
                href="/admin/auditoria"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white border border-slate-300/80 dark:border-slate-700 rounded-xl text-xs font-bold transition-all"
              >
                <ScrollText className="w-3.5 h-3.5" />
                Auditoría de acciones en la bd
              </Link>
              <Link
                href="/admin/correo"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white border border-slate-300/80 dark:border-slate-700 rounded-xl text-xs font-bold transition-all"
              >
                <Mail className="w-3.5 h-3.5" />
                Correo
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Selector de Perspectiva */}
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {vista === "TITULADOS" ? (
            <GraduationCap className="w-5 h-5 text-blue-900 dark:text-blue-400 shrink-0" />
          ) : (
            <BookOpen className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
          )}
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
            {vista === "TITULADOS"
              ? "Vista actual: Titulados (Oficial)"
              : "Vista actual: Egresados (Complementaria)"}
          </span>
          <InfoTooltip
            align="left"
            side="bottom"
            content={
              vista === "TITULADOS"
                ? "Indicadores oficiales de profesionales que obtuvieron su título profesional."
                : "Seguimiento de estudiantes con plan de estudios concluido pendientes de titulación."
            }
          />
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
          <button
            type="button"
            onClick={() => setVista("TITULADOS")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              vista === "TITULADOS"
                ? "bg-blue-900 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            Titulados
          </button>
          <button
            type="button"
            onClick={() => setVista("EGRESADOS")}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              vista === "EGRESADOS"
                ? "bg-amber-600 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            Egresados
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Carátula institucional: solo aparece en el informe impreso.
          Replica la del PDF (reportePdf.ts) para que el papel tenga la misma
          identificación institucional. */}
      <div className="solo-impresion mb-6 text-center">
        <div className="h-[3px] w-24 mx-auto bg-[#0f2d52] mb-4" />
        <h1 className="text-lg font-black tracking-[0.15em] text-[#0f2d52]">
          UNIVERSIDAD MAYOR DE SAN ANDRÉS
        </h1>
        <h2 className="text-base font-black tracking-[0.12em] text-[#0f2d52] mt-1">
          CARRERA DE ESTADÍSTICA
        </h2>
        <p className="text-sm text-black dark:text-slate-100 mt-1">
          Sistema de Seguimiento a Titulados y Egresados
        </p>
        <p className="text-xs text-black dark:text-slate-100 mt-1">
          Vista: {vista} · Generado:{" "}
          {new Date().toLocaleString("es-BO", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </p>
        <div className="h-[1px] w-full bg-black/30 mt-4" />
      </div>

      {/* Título que sí se imprime: va justo encima de los filtros de análisis */}
      <div className="mb-3">
        <h2 className="text-base font-black tracking-tight text-black dark:text-slate-100">
          Métricas de {vista === "TITULADOS" ? "titulados" : "egresados"}
        </h2>
      </div>

      {/* Barra de Filtros Global */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex items-center justify-between flex-wrap gap-3 transition-colors">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
          <Filter className="w-4 h-4 text-blue-900 dark:text-blue-400" />
          <span>Filtros de Análisis:</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={sector}
            onChange={(e) => setSector(e.target.value)}
            className="no-print text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600 hover:border-slate-400 dark:hover:border-slate-500 transition"
          >
            <option value="TODOS">Todos los sectores laborales</option>
            <option value="PUBLICO">Público</option>
            <option value="PRIVADO">Privado</option>
            <option value="ACADEMICO">Académico / Investigación</option>
            <option value="ONG">ONG / Fundaciones</option>
            <option value="OTRO">Otro</option>
          </select>

          {vista === "TITULADOS" && (
            <select
              value={modalidad}
              onChange={(e) => setModalidad(e.target.value)}
              className="no-print text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600 hover:border-slate-400 dark:hover:border-slate-500 transition"
            >
              <option value="TODAS">Todas las modalidades</option>
              <option value="TESIS">TESIS</option>
              <option value="PROYECTO DE GRADO">PROYECTO DE GRADO</option>
              <option value="EXAMEN DE GRADO">EXAMEN DE GRADO</option>
              <option value="TRABAJO DIRIGIDO">TRABAJO DIRIGIDO</option>
              <option value="EXCELENCIA">EXCELENCIA</option>
              <option value="OTRO">OTRO</option>
            </select>
          )}

          {vista === "TITULADOS" && (
            <>
              <input
                type="number"
                placeholder="Año mín."
                value={anioMin}
                onChange={(e) => setAnioMin(e.target.value)}
                className="no-print w-24 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <input
                type="number"
                placeholder="Año máx."
                value={anioMax}
                onChange={(e) => setAnioMax(e.target.value)}
                className="no-print w-24 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </>
          )}

          <button
            onClick={fetchData}
            className="no-print p-1.5 text-slate-500 hover:text-blue-900 dark:text-slate-400 dark:hover:text-blue-400 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition"
            title="Recargar datos"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          {/* Lectura de los filtros solo en papel */}
          <div className="solo-impresion w-full text-[11px] text-black leading-relaxed">
            <b>Filtros aplicados:</b> Sector&nbsp;={" "}
            {sector === "TODOS"
              ? "Todos los sectores laborales"
              : sector === "PUBLICO"
                ? "Público"
                : sector === "PRIVADO"
                  ? "Privado"
                  : sector === "ACADEMICO"
                    ? "Académico / Investigación"
                    : sector === "ONG"
                      ? "ONG / Fundaciones"
                      : "Otro"}
            {vista === "TITULADOS" && (
              <>
                {" · "}Modalidad&nbsp;= {modalidad}
                {" · "}Años&nbsp;= {anioMin || "sin mínimo"} — {anioMax || "sin máximo"}
              </>
            )}
          </div>
        </div>
      </div>

      {/* SECCIÓN KPIS */}
      {vista === "TITULADOS" ? (
        /* 5 KPIS PRINCIPALES DE TITULADOS */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* KPI 1: Nro Titulados Registrados */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm relative transition-colors hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600">
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-blue-900 dark:text-blue-400">
                1. Nro Titulados Registrados
                <InfoTooltip
                  align="left"
                  side="bottom"
                  content="Titulados registrados en el sistema bajo los filtros aplicados."
                />
              </span>
              <div className="p-2 bg-blue-50 dark:bg-blue-950 text-blue-800 dark:text-blue-400 rounded-xl">
                <GraduationCap className="w-5 h-5" />
              </div>
            </div>
            <div className="text-3xl font-black text-slate-900 dark:text-white">
              {data?.kpisTitulados.totalTitulados ?? 0}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Titulados registrados en el sistema</p>
            <div className="absolute bottom-0 left-0 right-0 h-1 rounded-b-2xl bg-blue-900 dark:bg-blue-600"></div>
          </div>

          {/* KPI 2: Empleabilidad */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm relative transition-colors hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600">
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
                2. Empleabilidad
                <InfoTooltip
                  side="bottom"
                  content="Porcentaje de titulados empleados o independientes respecto al total del grupo."
                />
              </span>
              <div className="p-2 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 rounded-xl">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>
            <div className="text-3xl font-black text-slate-900 dark:text-white">
              {(data?.kpisTitulados.tasaEmpleabilidadTitulados ?? 0).toFixed(1)}%
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Porcentaje de titulados empleados o independientes</p>
            <div className="absolute bottom-0 left-0 right-0 h-1 rounded-b-2xl bg-emerald-600 dark:bg-emerald-500"></div>
          </div>

          {/* KPI 3: Tiempo promedio: Egreso -> Titulación */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm relative transition-colors hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600">
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-400">
                3. Tiempo promedio: Egreso → Titulación
                <InfoTooltip
                  side="bottom"
                  content="Meses transcurridos en promedio desde completar el egreso hasta la titulación."
                />
              </span>
              <div className="p-2 bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-400 rounded-xl">
                <Clock className="w-5 h-5" />
              </div>
            </div>
            <div className="text-3xl font-black text-slate-900 dark:text-white">
              {(data?.kpisTitulados.tiempoPromedioEgresoTitulacion ?? 0).toFixed(1)}
              <span className="text-sm font-normal text-slate-500 dark:text-slate-400 ml-1">m</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Meses transcurridos en promedio desde completar el egreso hasta la titulación.</p>
            <div className="absolute bottom-0 left-0 right-0 h-1 rounded-b-2xl bg-amber-600 dark:bg-amber-500"></div>
          </div>

          {/* KPI 4: Inserción Laboral */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm relative transition-colors hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600">
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-purple-800 dark:text-purple-400">
                4. Inserción Laboral: Tiempo hasta 1er empleo
                <InfoTooltip
                  side="bottom"
                  content="Meses transcurridos en promedio hasta conseguir el primer empleo."
                />
              </span>
              <div className="p-2 bg-purple-50 dark:bg-purple-950 text-purple-700 dark:text-purple-400 rounded-xl">
                <Briefcase className="w-5 h-5" />
              </div>
            </div>
            <div className="text-3xl font-black text-slate-900 dark:text-white">
              {(data?.kpisTitulados.tiempoPromedioInsercionTitulados ?? 0).toFixed(1)}
              <span className="text-sm font-normal text-slate-500 dark:text-slate-400 ml-1">m</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Meses transcurridos en promedio hasta conseguir el primer empleo.</p>
            <div className="absolute bottom-0 left-0 right-0 h-1 rounded-b-2xl bg-purple-600 dark:bg-purple-500"></div>
          </div>

          {/* KPI 5: Área Estadística */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm relative transition-colors hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600">
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-800 dark:text-indigo-400">
                5. Área Estadística: Empleo en área afín
                <InfoTooltip
                  align="right"
                  side="bottom"
                  content="Porcentaje de titulados empleados en un área relacionada con su carrera."
                />
              </span>
              <div className="p-2 bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-400 rounded-xl">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
            <div className="text-3xl font-black text-slate-900 dark:text-white">
              {(data?.kpisTitulados.porcentajeEmpleoEstadistica ?? 0).toFixed(1)}%
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Porcentaje de titulados empleados en un área relacionada con su carrera.</p>
            <div className="absolute bottom-0 left-0 right-0 h-1 rounded-b-2xl bg-indigo-600 dark:bg-indigo-500"></div>
          </div>
        </div>
      ) : (
        /* 3 KPIS COMPLEMENTARIOS DE EGRESADOS */
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm relative transition-colors hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600">
            <div className="flex items-center justify-between mb-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-900 dark:text-amber-400">
                1. Nro Egresados Registrados
                <InfoTooltip
                  align="left"
                  side="bottom"
                  content="Estudiantes registrados que concluyeron el plan de estudios."
                />
              </span>
              <div className="p-2.5 bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-400 rounded-xl">
                <BookOpen className="w-5 h-5" />
              </div>
            </div>
            <div className="text-4xl font-black text-slate-900 dark:text-white">
              {data?.kpisEgresados.totalEgresados ?? 0}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">Estudiantes registrados que concluyeron el plan de estudios.</p>
            <div className="absolute bottom-0 left-0 right-0 h-1.5 rounded-b-2xl bg-amber-600"></div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm relative transition-colors hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600">
            <div className="flex items-center justify-between mb-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
                2. Empleabilidad: Tasa en egresados
                <InfoTooltip
                  side="bottom"
                  content="Porcentaje de egresados con empleo activo en cualquier área."
                />
              </span>
              <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 rounded-xl">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>
            <div className="text-4xl font-black text-slate-900 dark:text-white">
              {(data?.kpisEgresados.tasaEmpleabilidadEgresados ?? 0).toFixed(1)}%
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">Porcentaje de egresados con empleo activo en cualquier área.</p>
            <div className="absolute bottom-0 left-0 right-0 h-1.5 rounded-b-2xl bg-emerald-600"></div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm relative transition-colors hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600">
            <div className="flex items-center justify-between mb-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-purple-800 dark:text-purple-400">
                3. Inserción: Tiempo promedio hasta el 1er empleo
                <InfoTooltip
                  align="right"
                  side="bottom"
                  content="Meses transcurridos en promedio desde el egreso hasta conseguir empleo."
                />
              </span>
              <div className="p-2.5 bg-purple-50 dark:bg-purple-950 text-purple-700 dark:text-purple-400 rounded-xl">
                <Briefcase className="w-5 h-5" />
              </div>
            </div>
            <div className="text-4xl font-black text-slate-900 dark:text-white">
              {(data?.kpisEgresados.tiempoPromedioInsercionEgresados ?? 0).toFixed(1)}
              <span className="text-base font-normal text-slate-500 dark:text-slate-400 ml-1">meses</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">Meses transcurridos en promedio desde el egreso hasta conseguir empleo.</p>
            <div className="absolute bottom-0 left-0 right-0 h-1.5 rounded-b-2xl bg-purple-600"></div>
          </div>
        </div>
      )}

      {/* GRÁFICOS RECHARTS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gráfico 1: Evolución por Año / Situación de Titulación */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm transition-colors hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600">
          <div className="mb-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-blue-800 dark:text-blue-400" />
                {vista === "TITULADOS" ? "Titulados por Gestión" : "Egresados por Año de Egreso"}
              </h2>
              <InfoTooltip
                align="right"
                content={
                  vista === "TITULADOS"
                    ? "Distribución anual de titulados según gestión de titulación validada en Kardex."
                    : "Cantidad de egresados agrupados por su año de egreso registrado."
                }
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {vista === "TITULADOS"
                ? "Distribución por año de titulación"
                : "Distribución por año de egreso"}
            </p>
          </div>
          <div className="solo-pantalla h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {vista === "TITULADOS" ? (
                <BarChart
                  data={data?.seriesPorAnio || []}
                  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={ejes.rejilla} strokeOpacity={oscuro ? 0.35 : 0.25} />
                  <XAxis dataKey="anio" stroke={ejes.eje} tick={{ fill: ejes.textoEje, fontSize: 12 }} />
                  <YAxis stroke={ejes.eje} tick={{ fill: ejes.textoEje, fontSize: 12 }} allowDecimals={false} />
                  <Tooltip {...estilosTooltip(oscuro)} />
                  <Legend wrapperStyle={{ color: ejes.textoEje }} />
                  <Bar isAnimationActive={false} dataKey="titulados" name="Titulados" fill={oscuro ? "#3b82f6" : "#1e3a8a"} radius={[4, 4, 0, 0]} />
                </BarChart>
              ) : (
                <BarChart
                  data={data?.seriesPorAnio || []}
                  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={ejes.rejilla} strokeOpacity={oscuro ? 0.35 : 0.25} />
                  <XAxis dataKey="anio" stroke={ejes.eje} tick={{ fill: ejes.textoEje, fontSize: 12 }} />
                  <YAxis stroke={ejes.eje} tick={{ fill: ejes.textoEje, fontSize: 12 }} allowDecimals={false} />
                  <Tooltip {...estilosTooltip(oscuro)} />
                  <Legend wrapperStyle={{ color: ejes.textoEje }} />
                  <Bar isAnimationActive={false} dataKey="egresados" name="Egresados" fill={oscuro ? "#f59e0b" : "#d97706"} radius={[4, 4, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
          <div className="solo-impresion">
            <div className="w-full flex items-center justify-center">
              {vista === "TITULADOS" ? (
                <BarChart
                  width={600}
                  height={230}
                  data={data?.seriesPorAnio || []}
                  margin={{ top: 10, right: 16, left: -10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" strokeOpacity={0.5} />
                  <XAxis dataKey="anio" stroke="#334155" tick={{ fill: "#334155", fontSize: 11 }} />
                  <YAxis stroke="#334155" tick={{ fill: "#334155", fontSize: 11 }} allowDecimals={false} />
                  <Legend wrapperStyle={{ color: "#334155", fontSize: 11 }} />
                  <Bar isAnimationActive={false} dataKey="titulados" name="Titulados" fill="#1e3a8a" radius={[4, 4, 0, 0]} />
                </BarChart>
              ) : (
                <BarChart
                  width={600}
                  height={230}
                  data={data?.seriesPorAnio || []}
                  margin={{ top: 10, right: 16, left: -10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" strokeOpacity={0.5} />
                  <XAxis dataKey="anio" stroke="#334155" tick={{ fill: "#334155", fontSize: 11 }} />
                  <YAxis stroke="#334155" tick={{ fill: "#334155", fontSize: 11 }} allowDecimals={false} />
                  <Legend wrapperStyle={{ color: "#334155", fontSize: 11 }} />
                  <Bar isAnimationActive={false} dataKey="egresados" name="Egresados" fill="#d97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              )}
            </div>
          </div>
        </div>

        {/* Gráfico 2: Distribución por Sector Laboral */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm transition-colors hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <PieIcon className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
              Distribución por Sector Laboral ({vista === "TITULADOS" ? "Titulados" : "Egresados"})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {SUBTITULO_SECTOR}
            </p>
          </div>
          <GraficoSector
            series={
              vista === "TITULADOS"
                ? data?.seriesSectorTitulados || []
                : data?.seriesSectorEgresados || []
            }
            etiqueta={vista === "TITULADOS" ? "Titulados" : "Egresados"}
          />
        </div>
      </div>

      {/* Gráfico exclusivo de egresados: Situación e Intención de Titulación */}
      {vista === "EGRESADOS" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm transition-colors hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600">
          <div className="mb-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                Situación e Intención de Titulación
              </h2>
              <InfoTooltip
                align="right"
                content="Cantidad de egresados agrupados por su intención declarada e inicio de trámite de titulación."
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Avance declarado hacia la titulación
            </p>
          </div>
          <div className="solo-pantalla h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data?.seriesIntencionEgresados || []}
                layout="vertical"
                margin={{ top: 10, right: 20, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={ejes.rejilla} strokeOpacity={oscuro ? 0.35 : 0.25} />
                <XAxis type="number" stroke={ejes.eje} tick={{ fill: ejes.textoEje, fontSize: 12 }} allowDecimals={false} />
                <YAxis
                  type="category"
                  dataKey="categoria"
                  width={150}
                  stroke={ejes.eje}
                  tick={{ fill: ejes.textoEje, fontSize: 11 }}
                />
                <Tooltip {...estilosTooltip(oscuro)} />
                <Bar isAnimationActive={false} dataKey="cantidad" name="Egresados" fill={oscuro ? "#f59e0b" : "#d97706"} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="solo-impresion">
            <div className="w-full flex items-center justify-center">
              <BarChart
                width={600}
                height={230}
                layout="vertical"
                data={data?.seriesIntencionEgresados || []}
                margin={{ top: 10, right: 20, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" strokeOpacity={0.5} />
                <XAxis type="number" stroke="#334155" tick={{ fill: "#334155", fontSize: 11 }} allowDecimals={false} />
                <YAxis type="category" dataKey="categoria" width={150} stroke="#334155" tick={{ fill: "#334155", fontSize: 11 }} />
                <Bar isAnimationActive={false} dataKey="cantidad" name="Egresados" fill="#d97706" radius={[0, 4, 4, 0]} />
              </BarChart>
            </div>
          </div>
        </div>
      )}

      {/* SECCIÓN DISTRIBUCIÓN GEOGRÁFICA Y MODALIDAD */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Distribución Geográfica */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm transition-colors hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600">
          {/* El título va como grupo de encabezado: al partirse la lista entre hojas, el
              motor de impresión lo vuelve a dibujar arriba. */}
          <div className="tabla-impresion">
            <div className="tabla-impresion-titulo">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-1">
                <MapPin className="w-5 h-5 text-red-700 dark:text-red-400" />
                Distribución Geográfica ({vista === "TITULADOS" ? "Titulados" : "Egresados"})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Ubicación laboral (ciudad, departamento o exterior)
              </p>
            </div>

            <div className="tabla-impresion-cuerpo">
              <div className="space-y-3 max-h-60 overflow-y-auto pr-2">
                {(vista === "TITULADOS"
                  ? data?.seriesGeoTitulados || []
                  : data?.seriesGeoEgresados || []
                ).map((geo, index) => {
                  const totalItems =
                    (vista === "TITULADOS"
                      ? data?.kpisTitulados.totalTitulados
                      : data?.kpisEgresados.totalEgresados) || 1;
                  const porcentaje = ((geo.total / totalItems) * 100).toFixed(1);

                  return (
                    <div key={index} className="flex items-center justify-between text-xs sm:text-sm">
                      <div className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                        <span className="w-2 h-2 rounded-full bg-blue-700 dark:bg-blue-400"></span>
                        {geo.ciudad}
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="w-24 sm:w-32 bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden hidden sm:block">
                          <div
                            className="bg-blue-800 dark:bg-blue-500 h-full rounded-full"
                            style={{ width: `${porcentaje}%` }}
                          ></div>
                        </div>
                        <span className="font-bold text-slate-900 dark:text-white whitespace-nowrap tabular-nums text-right min-w-[5.25rem]">
                          {geo.total} ({porcentaje}%)
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Modalidades / Motivos */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm transition-colors hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600">
          {/* El título se declara como grupo de encabezado dentro de una tabla de impresión:
              si la lista salta de hoja, el motor vuelve a dibujar el título arriba. */}
          <div className="tabla-impresion">
            {vista === "TITULADOS" ? (
              <>
                <div className="tabla-impresion-titulo">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-1">
                    <Layers className="w-5 h-5 text-indigo-800 dark:text-indigo-400" />
                    Modalidades de Titulación
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                    Tesis, Proyecto de Grado, Examen de Grado, Trabajo Dirigido
                  </p>
                </div>
                <div className="tabla-impresion-cuerpo space-y-2.5">
                  {data?.seriesModalidades.map((mod, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
                    >
                      <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">
                        {mod.modalidad}
                      </span>
                      <span className="text-xs font-extrabold px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-blue-900 dark:text-blue-400 shadow-sm whitespace-nowrap shrink-0">
                        {mod.total} {mod.total === 1 ? "titulado" : "titulados"}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="tabla-impresion-titulo">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-1">
                    <Clock className="w-5 h-5 text-amber-700 dark:text-amber-400" />
                    Motivos de No Titulación (Egresados)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                    Factores laborales, económicos, personales o en proceso
                  </p>
                </div>
                <div className="tabla-impresion-cuerpo space-y-2.5">
                  {data?.seriesMotivosNoTitulacion.map((mot, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/50 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/40"
                    >
                      <span className="text-xs sm:text-sm font-semibold text-amber-950 dark:text-amber-200">
                        {ETIQUETAS_MOTIVO[mot.motivo] ?? mot.motivo}
                      </span>
                      <span className="text-xs font-extrabold px-2.5 py-1 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 rounded-lg text-amber-900 dark:text-amber-400 shadow-sm whitespace-nowrap shrink-0">
                        {mot.total} {mot.total === 1 ? "egresado" : "egresados"}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* RESUMEN DE TITULADOS POR GESTIÓN */}
      {vista === "TITULADOS" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm overflow-hidden transition-colors">
          <div className="tabla-impresion">
            <div className="tabla-impresion-titulo">
              <div className="mb-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Users className="w-5 h-5 text-blue-900 dark:text-blue-400" />
                    Resumen de Titulados por Gestión
                  </h2>
                  <InfoTooltip
                    align="right"
                    content="Desglose anual de titulados validados, ocupación laboral declarada y ejercicio en el área estadística."
                  />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Empleabilidad y desempeño en área afín según año de titulación
                </p>
              </div>
            </div>

            <div className="tabla-impresion-cuerpo overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider">
                    <th className="py-3 px-4">Año de Titulación</th>
                    <th className="py-3 px-4 text-center">Titulados</th>
                    <th className="py-3 px-4 text-center">Con Empleo</th>
                    <th className="py-3 px-4 text-center">En Estadística</th>
                    <th className="py-3 px-4 text-right">% Empleabilidad</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data?.tablaCohortes.map((row, idx) => {
                    const empleados = row.empleados ?? 0;
                    const enEst = row.enEstadistica ?? 0;
                    const pctEmp = row.titulados > 0 ? (empleados / row.titulados) * 100 : 0;
                    return (
                      <tr
                        key={idx}
                        className="hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <td className="py-3 px-4 font-bold text-slate-800 dark:text-slate-200">
                          {row.cohorte}
                        </td>
                        <td className="py-3 px-4 text-center text-blue-900 dark:text-blue-400 font-semibold">
                          {row.titulados}
                        </td>
                        <td className="py-3 px-4 text-center text-emerald-700 dark:text-emerald-400 font-semibold">
                          {empleados}
                        </td>
                        <td className="py-3 px-4 text-center font-extrabold text-slate-900 dark:text-white">
                          {enEst}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-emerald-700 dark:text-emerald-400">
                          {pctEmp.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Error al generar el enlace temporal. Se muestra fuera del modal para que el
          mensaje no desaparezca al cerrarlo, y explica qué hacer (reintentar). */}
      {(exportError || pdfExportError) && (
        <div className="no-print fixed bottom-6 right-6 z-[150] max-w-sm rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950 px-4 py-3 text-sm text-red-900 dark:text-red-200 shadow-lg">
          <b className="block font-bold">No se pudo descargar</b>
          {exportError || pdfExportError}
          <button
            onClick={() => {
              setExportError(null);
              setPdfExportError(null);
            }}
            className="mt-2 block text-xs font-bold underline"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Modal de confirmación de exportación */}
      <ExportModal
        isOpen={exportModal.open}
        onClose={() => setExportModal((m) => ({ ...m, open: false }))}
        onConfirm={confirmExport}
        title={
          exportModal.formato === "excel"
            ? "titulados y egresados"
            : vista === "TITULADOS"
              ? "titulados"
              : "egresados"
        }
        formato={exportModal.formato}
        params={exportModal.params}
        // Nota de seguridad: el enlace que se genera es temporal y caduca en minutos.
        aviso="La descarga se realiza mediante un enlace seguro que caduca en 5 minutos y solo puede usarse desde esta sesión."
      />

      {/* Modal de firma y previsualización obligatoria para PDF */}
      <PdfSignatureModal
        isOpen={pdfSignatureModal.open}
        onClose={() => setPdfSignatureModal((m) => ({ ...m, open: false }))}
        onGeneratePreview={generatePdfPreview}
        vista={vista}
        aviso="La descarga se realiza mediante un enlace seguro que caduca en 5 minutos y solo puede usarse desde esta sesión."
      />
    </div>
  );
}
