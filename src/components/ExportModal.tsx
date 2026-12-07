"use client";

import { useEffect, useState } from "react";
import { X, Download, FileSpreadsheet, FileText, Loader2, ShieldCheck, Clock, Layers } from "lucide-react";
import InfoTooltip from "@/components/InfoTooltip";

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (tipoSeleccionado: "TODOS" | "TITULADOS" | "EGRESADOS") => Promise<void> | void;
  title: string;
  formato: "excel" | "csv";
  params: URLSearchParams;
  /** Aviso de seguridad que se muestra sobre los botones. */
  aviso?: string;
}

type PreviewRow = Record<string, string | number>;

interface PreviewMeta {
  totalReal: number;
  totalTitulados: number;
  totalEgresados: number;
  tiempoEstimadoSeg: number;
}

function formatearTiempoEstimado(segundos: number): string {
  if (segundos < 60) return `~${segundos} ${segundos === 1 ? "segundo" : "segundos"}`;
  const mins = Math.floor(segundos / 60);
  const segs = segundos % 60;
  return segs > 0 ? `~${mins} min ${segs} s` : `~${mins} min`;
}

export default function ExportModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  formato,
  params,
  aviso,
}: ExportModalProps) {
  const [data, setData] = useState<PreviewRow[]>([]);
  const [meta, setMeta] = useState<PreviewMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [previewVista, setPreviewVista] = useState<"ambos" | "titulados" | "egresados">("ambos");

  useEffect(() => {
    if (!isOpen) {
      setSubmitting(false);
      setPreviewVista("ambos");
      return;
    }
    const tipoInicial = (params.get("tipo") ?? "TODOS").toUpperCase();
    if (tipoInicial === "TITULADOS" || tipoInicial === "TITULADO") {
      setPreviewVista("titulados");
    } else if (tipoInicial === "EGRESADOS" || tipoInicial === "EGRESADO") {
      setPreviewVista("egresados");
    } else {
      setPreviewVista("ambos");
    }
  }, [isOpen, params]);

  useEffect(() => {
    if (!isOpen) return;

    const controller = new AbortController();
    const fetchPreview = async () => {
      setLoading(true);
      setError("");
      try {
        const query = new URLSearchParams(params);
        // Sobrescribir tipo según la vista de previsualización seleccionada
        query.set(
          "tipo",
          previewVista === "titulados"
            ? "TITULADOS"
            : previewVista === "egresados"
              ? "EGRESADOS"
              : "TODOS"
        );
        query.set("formato", formato);
        const res = await fetch(`/api/exportar/preview?${query.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("Error al cargar datos");
        const json = await res.json();
        if (!controller.signal.aborted) {
          const rows = Array.isArray(json.data) ? json.data : [];
          setData(rows);
          setMeta({
            totalReal: typeof json.totalReal === "number" ? json.totalReal : rows.length,
            totalTitulados: typeof json.totalTitulados === "number" ? json.totalTitulados : 0,
            totalEgresados: typeof json.totalEgresados === "number" ? json.totalEgresados : 0,
            tiempoEstimadoSeg: typeof json.tiempoEstimadoSeg === "number" ? json.tiempoEstimadoSeg : 1,
          });
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setError("No se pudieron cargar los datos para previsualizar.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void fetchPreview();
    return () => controller.abort();
  }, [isOpen, params, formato, previewVista]);

  if (!isOpen) return null;

  const columns = data.length > 0 ? Object.keys(data[0]!) : [];

  /**
 * No se cierra el modal aquí: `onConfirm` es asíncrono (pide el enlace temporal al
 * servidor) y cerrarlo de inmediato se tragaría el mensaje de error si la descarga
 * falla. Quien lo cierra es el propio callback cuando la llamada termina bien.
 */
  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    const tipoSeleccionado: "TODOS" | "TITULADOS" | "EGRESADOS" =
      previewVista === "titulados"
        ? "TITULADOS"
        : previewVista === "egresados"
          ? "EGRESADOS"
          : "TODOS";
    try {
      await onConfirm(tipoSeleccionado);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[85vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900 flex items-center justify-center">
              {formato === "excel" ? (
                <FileSpreadsheet className="w-5 h-5 text-emerald-700 dark:text-emerald-300" />
              ) : (
                <FileText className="w-5 h-5 text-emerald-700 dark:text-emerald-300" />
              )}
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                Vista previa de exportación ({title})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {meta
                  ? `Mostrando ${data.length} de ${meta.totalReal.toLocaleString("es-BO")} registros (sin límite máximo de exportación)`
                  : `Primeros ${data.length} registros (máximo 50 en previsualización)`}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                onClick={() => setPreviewVista("ambos")}
                className={`px-2 py-1 rounded-md text-xs font-bold border transition ${
                  previewVista === "ambos"
                    ? "bg-blue-900 text-white border-blue-900 dark:bg-blue-900 dark:border-blue-300"
                    : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700"
                }`}
              >
                Ambos
              </button>
              <button
                onClick={() => setPreviewVista("titulados")}
                className={`px-2 py-1 rounded-md text-xs font-bold border transition ${
                  previewVista === "titulados"
                    ? "bg-blue-900 text-white border-blue-900 dark:bg-blue-900 dark:border-blue-300"
                    : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700"
                }`}
              >
                Titulados
              </button>
              <button
                onClick={() => setPreviewVista("egresados")}
                className={`px-2 py-1 rounded-md text-xs font-bold border transition ${
                  previewVista === "egresados"
                    ? "bg-blue-900 text-white border-blue-900 dark:bg-blue-900 dark:border-blue-300"
                    : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700"
                }`}
              >
                Egresados
              </button>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5 text-slate-500 dark:text-slate-400" />
          </button>
        </div>

        {/* Resumen de estructura y tiempo estimado */}
        {!loading && !error && meta && (
          <div className="px-6 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-slate-700 dark:text-slate-200">
              {formato === "excel" && (
                <span className="inline-flex items-center gap-1.5 font-semibold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 rounded-lg">
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  {previewVista === "ambos"
                    ? `2 hojas ordenadas: 1. Titulados (${meta.totalTitulados.toLocaleString("es-BO")}) · 2. Egresados (${meta.totalEgresados.toLocaleString("es-BO")})`
                    : previewVista === "titulados"
                      ? `1 hoja: Titulados (${meta.totalTitulados.toLocaleString("es-BO")})`
                      : `1 hoja: Egresados (${meta.totalEgresados.toLocaleString("es-BO")})`}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                <Clock className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                Tiempo estimado: <b>{formatearTiempoEstimado(meta.tiempoEstimadoSeg)}</b>
                <InfoTooltip
                  icon="help"
                  align="left"
                  content="Cálculo aproximado según el volumen de registros (p. ej., 1 000 000 registros puede demorar ~3 min en Excel o ~1 min en CSV). No existe tope máximo de filas."
                />
              </span>
            </div>
            {meta.totalReal >= 50_000 && (
              <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 px-2.5 py-1 rounded-lg">
                Volumen alto: mantenga esta pestaña abierta hasta que finalice la descarga.
              </span>
            )}
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-auto p-6">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
              <span className="ml-3 text-sm text-slate-500 dark:text-slate-400">Cargando datos...</span>
            </div>
          ) : error ? (
            <div className="text-center py-12">
              <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
            </div>
          ) : data.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-sm text-slate-500 dark:text-slate-400">No hay datos para mostrar.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    {columns.map((col) => (
                      <th
                        key={col}
                        className="px-3 py-2 text-left font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.map((row, i) => (
                    <tr
                      key={i}
                      className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      {columns.map((col) => (
                        <td
                          key={col}
                          className="px-3 py-2 text-slate-600 dark:text-slate-400 whitespace-nowrap"
                        >
                          {String(row[col] ?? "")}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
          {aviso ? (
            <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="font-semibold">Enlace temporal seguro</span>
              <InfoTooltip title="Descarga protegida" align="left" content={aviso} />
            </div>
          ) : (
            <span />
          )}
          <div className="flex items-center justify-end gap-3">
            <button
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-600 transition disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              onClick={handleConfirm}
              disabled={submitting || loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 transition disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {submitting ? "Generando enlace…" : "Sí, exportar datos"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
