"use client";

import { useEffect, useRef, useState } from "react";
import {
  X,
  Loader2,
  ShieldCheck,
  User,
  Award,
  Eye,
  Download,
  Printer,
  ArrowLeft,
  ExternalLink,
} from "lucide-react";
import InfoTooltip from "@/components/InfoTooltip";

export interface PdfPreviewResult {
  blobUrl: string;
  filename: string;
}

interface PdfSignatureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGeneratePreview: (cargo: string, nombre: string) => Promise<PdfPreviewResult | null>;
  vista?: "TITULADOS" | "EGRESADOS" | "COMPARATIVO";
  aviso?: string;
}

export default function PdfSignatureModal({
  isOpen,
  onClose,
  onGeneratePreview,
  vista = "TITULADOS",
  aviso,
}: PdfSignatureModalProps) {
  const [cargo, setCargo] = useState<string>("");
  const [cargoOtro, setCargoOtro] = useState<string>("");
  const [nombre, setNombre] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>("");
  const [preview, setPreview] = useState<PdfPreviewResult | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const CARGO_OPTIONS = ["Lic.", "M. Sc.", "Ph. D.", "Otro"] as const;

  const limpiarPreview = (actual: PdfPreviewResult | null) => {
    if (actual?.blobUrl) {
      URL.revokeObjectURL(actual.blobUrl);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setLoading(false);
      setError("");
      setPreview((prev) => {
        limpiarPreview(prev);
        return null;
      });
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      limpiarPreview(preview);
    };
  }, [preview]);

  const validateNombre = (value: string): string | null => {
    const trimmed = value.trim();
    if (!trimmed) return "El nombre completo es obligatorio";
    const words = trimmed.split(/\s+/).filter((w) => w.length > 0);
    if (words.length < 3) {
      return "Ingrese Nombre/s, Apellido Paterno y Apellido Materno (mínimo 3 palabras)";
    }
    for (const word of words) {
      if (word.length < 2) {
        return "Cada palabra del nombre debe tener al menos 2 letras";
      }
    }
    return null;
  };

  const validateCargo = (): string | null => {
    if (!cargo) return "Debe seleccionar un cargo";
    if (cargo === "Otro" && !cargoOtro.trim()) return "Debe especificar el cargo";
    return null;
  };

  const handleGeneratePreview = async () => {
    setError("");
    const cargoError = validateCargo();
    const nombreError = validateNombre(nombre);
    if (cargoError || nombreError) {
      setError([cargoError, nombreError].filter(Boolean).join(" · "));
      return;
    }
    const cargoFinal = cargo === "Otro" ? cargoOtro.trim() : cargo;
    setLoading(true);
    try {
      const resultado = await onGeneratePreview(cargoFinal, nombre.trim());
      if (resultado) {
        setPreview((prev) => {
          limpiarPreview(prev);
          return resultado;
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVolverAFirma = () => {
    setPreview((prev) => {
      limpiarPreview(prev);
      return null;
    });
  };

  const handleImprimirPreview = () => {
    if (!preview) return;
    try {
      const win = iframeRef.current?.contentWindow;
      if (win) {
        win.focus();
        win.print();
        return;
      }
    } catch {
      // Fallback en navegadores con visor PDF restringido en iframe
    }
    window.open(preview.blobUrl, "_blank", "noopener,noreferrer");
  };

  if (!isOpen) return null;

  const etiquetaVista = vista === "EGRESADOS" ? "egresados" : vista === "COMPARATIVO" ? "titulados y egresados" : "titulados";
  const cargoFinalDisplay = cargo === "Otro" ? cargoOtro.trim() : cargo;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      <div
        className={`relative bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden transition-all ${
          preview ? "max-w-5xl h-[90vh]" : "max-w-md max-h-[90vh]"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/60 flex items-center justify-center">
              {preview ? (
                <Eye className="w-5 h-5 text-blue-900 dark:text-blue-300" />
              ) : (
                <Award className="w-5 h-5 text-blue-900 dark:text-blue-300" />
              )}
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                {preview
                  ? `Vista previa — Indicadores de ${etiquetaVista}`
                  : `Imprimir indicadores de ${etiquetaVista}`}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {preview
                  ? `Firmante: ${cargoFinalDisplay} ${nombre.trim()} · Verifique el documento antes de imprimir o descargar`
                  : `Firma obligatoria para generar la vista previa formal (solo selección: ${etiquetaVista})`}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition disabled:opacity-50"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5 text-slate-500 dark:text-slate-400" />
          </button>
        </div>

        {preview ? (
          <>
            {/* Previsualización embebida del PDF */}
            <div className="flex-1 bg-slate-100 dark:bg-slate-950 p-3 sm:p-4 overflow-hidden">
              <iframe
                ref={iframeRef}
                src={preview.blobUrl}
                title={`Vista previa de indicadores de ${etiquetaVista}`}
                className="w-full h-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white"
              />
            </div>

            {/* Pie de acciones en vista previa */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 shrink-0">
              <button
                type="button"
                onClick={handleVolverAFirma}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                Cambiar firma
              </button>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <a
                  href={preview.blobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                >
                  <ExternalLink className="w-4 h-4" />
                  Abrir en pestaña
                </a>
                <button
                  type="button"
                  onClick={handleImprimirPreview}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-blue-900 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900 transition"
                >
                  <Printer className="w-4 h-4" />
                  Imprimir
                </button>
                <a
                  href={preview.blobUrl}
                  download={preview.filename}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-900 hover:bg-blue-950 dark:bg-blue-700 dark:hover:bg-blue-600 transition shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  Descargar PDF
                </a>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Formulario de firma obligatoria */}
            <div className="flex-1 overflow-auto p-6 space-y-5">
              {error && (
                <div className="bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-900 rounded-lg p-3 text-sm text-red-800 dark:text-red-300">
                  {error}
                </div>
              )}

              {/* Cargo */}
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">
                  Cargo <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {CARGO_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => {
                        setCargo(option);
                        if (option !== "Otro") setCargoOtro("");
                      }}
                      disabled={loading}
                      className={`px-3 py-2 rounded-lg text-sm font-medium border-2 transition ${
                        cargo === option
                          ? "border-blue-700 bg-blue-50 dark:bg-blue-950 text-blue-900 dark:text-blue-200"
                          : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500"
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
                {cargo === "Otro" && (
                  <input
                    type="text"
                    value={cargoOtro}
                    onChange={(e) => setCargoOtro(e.target.value)}
                    placeholder="Especifique el cargo"
                    disabled={loading}
                    className="mt-2 w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                )}
              </div>

              {/* Nombre completo */}
              <div>
                <label className="flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">
                  <span>
                    Nombre completo <span className="text-red-500">*</span>
                  </span>
                  <InfoTooltip
                    icon="help"
                    content="Ingrese Nombre/s, Apellido Paterno y Apellido Materno tal como figurarán en la carátula y firma del informe."
                  />
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    placeholder="Nombre/s Ap Paterno Ap Materno"
                    disabled={loading}
                    className="w-full px-10 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {aviso && (
                <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="font-semibold">Enlace firmado temporal</span>
                  <InfoTooltip title="Descarga protegida" align="left" content={aviso} />
                </div>
              )}
            </div>

            {/* Pie del formulario */}
            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="px-4 py-2 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-600 transition disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleGeneratePreview}
                disabled={loading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-white bg-blue-900 hover:bg-blue-950 dark:bg-blue-700 dark:hover:bg-blue-600 transition disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generando vista previa…
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4" />
                    Previsualizar PDF
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
