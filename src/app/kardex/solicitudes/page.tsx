"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownToLine,
  Check,
  ExternalLink,
  FileText,
  RefreshCw,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import KardexNav from "@/components/KardexNav";
import InfoTooltip from "@/components/InfoTooltip";

interface Documento {
  id: number;
  nombreOriginal: string;
  tipoMime: string;
  tamanoBytes: number;
}

interface Solicitud {
  id: number;
  ci: string;
  apPaterno: string;
  apMaterno: string;
  nombre: string;
  nombreSolicitante: string;
  fechaSolicitud: string;
  documentos: Documento[];
}

const ANIO_MIN = 1950;

export default function SolicitudesKardexPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [version, setVersion] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [ocupada, setOcupada] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  // Modal de rechazo
  const [modalRechazo, setModalRechazo] = useState<Solicitud | null>(null);
  const [motivoRechazo, setMotivoRechazo] = useState("");

  // Modal de aceptación (75% visor / 25% año de titulación)
  const [modalAceptar, setModalAceptar] = useState<Solicitud | null>(null);
  const [anioTitulacion, setAnioTitulacion] = useState("");
  const [docIndex, setDocIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [arrastrando, setArrastrando] = useState(false);
  const origenArrastre = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  const anioMax = new Date().getFullYear() + 1;

  useEffect(() => {
    if (!authLoading && (!user || (user.rol !== "KARDEX" && user.rol !== "admin"))) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (authLoading || !user || (user.rol !== "KARDEX" && user.rol !== "admin")) return;
    let activa = true;
    setCargando(true);
    fetch("/api/kardex/solicitudes", { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || "No se pudieron cargar las solicitudes");
        return body as Solicitud[];
      })
      .then((rows) => {
        if (activa) {
          setSolicitudes(rows);
          setError("");
        }
      })
      .catch((e: Error) => {
        if (activa) setError(e.message);
      })
      .finally(() => {
        if (activa) setCargando(false);
      });
    return () => {
      activa = false;
    };
  }, [version, authLoading, user]);

  function abrirModalRechazo(solicitud: Solicitud) {
    setError("");
    setMensaje("");
    setMotivoRechazo("");
    setModalRechazo(solicitud);
  }

  function cerrarModalRechazo() {
    if (ocupada !== null) return;
    setModalRechazo(null);
    setMotivoRechazo("");
  }

  function abrirModalAceptar(solicitud: Solicitud) {
    setError("");
    setMensaje("");
    setAnioTitulacion("");
    setDocIndex(0);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setModalAceptar(solicitud);
  }

  function cerrarModalAceptar() {
    if (ocupada !== null) return;
    setModalAceptar(null);
    setAnioTitulacion("");
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function cambiarDoc(idx: number) {
    setDocIndex(idx);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function ajustarZoom(delta: number) {
    setZoom((z) => Math.min(4, Math.max(0.5, Number((z + delta).toFixed(2)))));
  }

  function restablecerVista() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  async function confirmarRechazo() {
    if (!modalRechazo) return;
    const detalle = motivoRechazo.trim();
    if (!detalle) {
      setError("Escribe el motivo antes de rechazar la solicitud.");
      return;
    }
    if (!window.confirm(`¿Estás seguro de rechazar la solicitud de ${modalRechazo.nombreSolicitante}?`)) return;

    setOcupada(modalRechazo.id);
    setError("");
    setMensaje("");
    try {
      const res = await fetch("/api/kardex/solicitudes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: modalRechazo.id, estado: "RECHAZADO", detalle }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "No se pudo registrar el rechazo");
      setMensaje("Solicitud rechazada.");
      setModalRechazo(null);
      setMotivoRechazo("");
      setVersion((value) => value + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo registrar el rechazo");
    } finally {
      setOcupada(null);
    }
  }

  const anioNum = /^\d{4}$/.test(anioTitulacion.trim()) ? Number(anioTitulacion.trim()) : NaN;
  const anioValido = !Number.isNaN(anioNum) && anioNum >= ANIO_MIN && anioNum <= anioMax;

  async function confirmarAceptar() {
    if (!modalAceptar) return;
    if (!anioValido) {
      setError(`Ingresa un año de titulación válido entre ${ANIO_MIN} y ${anioMax}.`);
      return;
    }
    if (
      !window.confirm(
        `¿Estás seguro de aceptar la solicitud de ${modalAceptar.nombreSolicitante} con año de titulación ${anioNum}?`
      )
    ) {
      return;
    }

    setOcupada(modalAceptar.id);
    setError("");
    setMensaje("");
    try {
      const res = await fetch("/api/kardex/solicitudes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: modalAceptar.id,
          estado: "ACEPTADO",
          anioTitulacion: anioNum,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "No se pudo aceptar la solicitud");
      setMensaje(`Solicitud aceptada (Año de titulación: ${anioNum}).`);
      setModalAceptar(null);
      setAnioTitulacion("");
      setVersion((value) => value + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo aceptar la solicitud");
    } finally {
      setOcupada(null);
    }
  }

  if (authLoading) {
    return <div className="p-8 text-sm text-slate-500 dark:text-slate-400">Verificando sesión…</div>;
  }
  if (!user || (user.rol !== "KARDEX" && user.rol !== "admin")) return null;

  const docActual = modalAceptar?.documentos[docIndex] ?? null;
  const urlDocActual =
    modalAceptar && docActual ? `/api/solicitudes/${modalAceptar.id}/documentos/${docActual.id}` : "";
  const esImagenActual = docActual ? docActual.tipoMime.startsWith("image/") : false;
  const esPdfActual = docActual
    ? docActual.tipoMime === "application/pdf" || docActual.nombreOriginal.toLowerCase().endsWith(".pdf")
    : false;

  return (
    <div className="min-h-[calc(100vh-76px)] px-4 py-8 text-slate-900 dark:bg-transparent dark:text-slate-100 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <KardexNav activa="solicitudes" />

        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div>
            <p className="text-sm font-semibold text-teal-700 dark:text-teal-300">KARDEX · PANEL OPERATIVO</p>
            <h1 className="mt-1 text-3xl font-black flex items-center gap-2.5">
              Solicitudes pendientes
              <InfoTooltip
                side="bottom"
                title="Flujo de validación"
                content="Al aprobar una solicitud con su respaldo documental y año de titulación, el egresado pasa automáticamente a estado Titulado. Si rechazas, debes indicar el motivo para notificar al estudiante."
              />
            </h1>
            <p className="mt-1.5 text-sm font-normal text-slate-600 dark:text-slate-300">
              Validación de respaldos y promoción a titulado.
            </p>
          </div>
          <button
            onClick={() => setVersion((value) => value + 1)}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-4 w-4" /> Actualizar
          </button>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
          >
            {error}
          </p>
        )}
        {mensaje && (
          <p
            role="status"
            className="mt-5 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
          >
            {mensaje}
          </p>
        )}
        {cargando ? (
          <p className="py-12 text-center text-base text-slate-500 dark:text-slate-400">Cargando solicitudes...</p>
        ) : null}
        {!cargando && !error && solicitudes.length === 0 ? (
          <p className="py-16 text-center text-base text-slate-500 dark:text-slate-400">
            No hay solicitudes pendientes.
          </p>
        ) : null}

        <div className="mt-6 space-y-4">
          {solicitudes.map((solicitud) => (
            <article
              key={solicitud.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">{solicitud.nombreSolicitante}</h2>
                  <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs font-normal text-slate-600 dark:text-slate-300">
                    <dt className="font-semibold">Apellido paterno</dt>
                    <dd>{solicitud.apPaterno || "—"}</dd>
                    <dt className="font-semibold">Apellido materno</dt>
                    <dd>{solicitud.apMaterno || "—"}</dd>
                    <dt className="font-semibold">Nombre(s)</dt>
                    <dd>{solicitud.nombre || "—"}</dd>
                  </dl>
                  <p className="mt-1 text-sm font-normal text-slate-600 dark:text-slate-300">
                    CI {solicitud.ci} · Solicitud #{solicitud.id}
                  </p>
                  <p className="mt-1 text-sm font-normal text-slate-500 dark:text-slate-400">
                    {new Date(solicitud.fechaSolicitud).toLocaleString("es-BO")}
                  </p>
                </div>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                  PENDIENTE
                </span>
              </div>

              <div className="mt-5">
                <h3 className="text-sm font-semibold">Documentos adjuntos</h3>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {solicitud.documentos.map((documento) => {
                    const esImagen = documento.tipoMime.startsWith("image/");
                    const urlDoc = `/api/solicitudes/${solicitud.id}/documentos/${documento.id}`;

                    return (
                      <div
                        key={documento.id}
                        className="flex flex-col border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-800/60"
                      >
                        {esImagen && (
                          <div className="relative h-32 w-full bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden group">
                            <img
                              src={urlDoc}
                              alt={documento.nombreOriginal}
                              className="h-full w-full object-contain p-1 group-hover:scale-105 transition-transform"
                              loading="lazy"
                            />
                            <a
                              href={urlDoc}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-semibold gap-1.5 transition-opacity"
                            >
                              Ver tamaño completo
                            </a>
                          </div>
                        )}
                        <div className="p-3 flex-1 flex flex-col justify-between">
                          <p
                            className="text-xs font-medium truncate text-slate-800 dark:text-slate-200"
                            title={documento.nombreOriginal}
                          >
                            {documento.nombreOriginal}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {(documento.tamanoBytes / 1024 / 1024).toFixed(2)} MB
                          </p>
                          <div className="mt-2.5 flex items-center gap-2">
                            <a
                              href={urlDoc}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 inline-flex min-h-11 items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-600"
                            >
                              Ver
                            </a>
                            <a
                              href={urlDoc}
                              download={documento.nombreOriginal}
                              className="flex-1 inline-flex min-h-11 items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-teal-700 text-white hover:bg-teal-800 text-xs font-medium"
                            >
                              <ArrowDownToLine className="h-3.5 w-3.5" /> Descargar
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  disabled={ocupada === solicitud.id}
                  onClick={() => abrirModalRechazo(solicitud)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-red-300 px-4 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:opacity-45 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/60"
                >
                  <X className="h-4 w-4" /> Rechazar
                </button>
                <button
                  disabled={ocupada === solicitud.id}
                  onClick={() => abrirModalAceptar(solicitud)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <Check className="h-4 w-4" /> Aceptar
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Modal de Rechazo */}
      {modalRechazo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-rechazo"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="titulo-modal-rechazo" className="text-lg font-bold text-slate-900 dark:text-white">
                  Rechazar solicitud
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {modalRechazo.nombreSolicitante} · CI {modalRechazo.ci}
                </p>
              </div>
              <button
                type="button"
                onClick={cerrarModalRechazo}
                disabled={ocupada !== null}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <label
              htmlFor="motivo-rechazo-modal"
              className="mt-4 block text-sm font-semibold text-slate-800 dark:text-slate-200"
            >
              Motivo de rechazo <span className="text-red-600">*</span>
            </label>
            <textarea
              id="motivo-rechazo-modal"
              value={motivoRechazo}
              onChange={(e) => setMotivoRechazo(e.target.value)}
              rows={4}
              maxLength={4000}
              placeholder="Describe el motivo del rechazo para notificar al egresado..."
              autoFocus
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-red-900/40"
            />

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={cerrarModalRechazo}
                disabled={ocupada !== null}
                className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void confirmarRechazo()}
                disabled={ocupada !== null || !motivoRechazo.trim()}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-45"
              >
                <X className="h-4 w-4" />
                {ocupada === modalRechazo.id ? "Rechazando..." : "Rechazar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Aceptación: 75% vista previa con desplazamiento y zoom / 25% año de titulación */}
      {modalAceptar && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-5 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-aceptar"
        >
          <div className="flex h-[90vh] w-[96vw] max-w-7xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900 lg:flex-row">
            {/* Panel izquierdo 75%: Vista previa de foto / PDF con zoom y desplazamiento */}
            <div className="flex h-[58%] w-full flex-col border-b border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950 lg:h-full lg:w-[75%] lg:border-b-0 lg:border-r">
              {/* Barra superior del visor */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  {modalAceptar.documentos.length > 1 ? (
                    modalAceptar.documentos.map((doc, idx) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => cambiarDoc(idx)}
                        className={`max-w-[180px] truncate rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                          idx === docIndex
                            ? "bg-teal-700 text-white"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                        }`}
                        title={doc.nombreOriginal}
                      >
                        {idx + 1}. {doc.nombreOriginal}
                      </button>
                    ))
                  ) : (
                    <span className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {docActual ? docActual.nombreOriginal : "Sin documentos adjuntos"}
                    </span>
                  )}
                </div>

                {docActual && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => ajustarZoom(-0.25)}
                      disabled={zoom <= 0.5}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      title="Alejar"
                      aria-label="Alejar el documento"
                    >
                      <ZoomOut className="h-4 w-4" />
                    </button>
                    <span className="w-12 text-center text-xs font-bold tabular-nums text-slate-700 dark:text-slate-200">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => ajustarZoom(0.25)}
                      disabled={zoom >= 4}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      title="Acercar"
                      aria-label="Acercar el documento"
                    >
                      <ZoomIn className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={restablecerVista}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      title="Restablecer zoom y posición"
                      aria-label="Restablecer el zoom y la posición del documento"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                    <a
                      href={urlDocActual}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      title="Abrir en nueva pestaña"
                      aria-label="Abrir el documento en una nueva pestaña"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </div>
                )}
              </div>

              {/* Área de visualización */}
              <div className="relative flex-1 overflow-auto">
                {!docActual ? (
                  <div className="flex h-full items-center justify-center text-sm text-slate-500">
                    Esta solicitud no tiene documentos adjuntos.
                  </div>
                ) : esImagenActual ? (
                  <div
                    className={`flex h-full w-full items-center justify-center overflow-hidden select-none ${
                      arrastrando ? "cursor-grabbing" : "cursor-grab"
                    }`}
                    onWheel={(e) => {
                      e.preventDefault();
                      ajustarZoom(e.deltaY < 0 ? 0.15 : -0.15);
                    }}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setArrastrando(true);
                      origenArrastre.current = {
                        x: e.clientX,
                        y: e.clientY,
                        panX: pan.x,
                        panY: pan.y,
                      };
                    }}
                    onMouseMove={(e) => {
                      if (!arrastrando) return;
                      setPan({
                        x: origenArrastre.current.panX + (e.clientX - origenArrastre.current.x),
                        y: origenArrastre.current.panY + (e.clientY - origenArrastre.current.y),
                      });
                    }}
                    onMouseUp={() => setArrastrando(false)}
                    onMouseLeave={() => setArrastrando(false)}
                  >
                    <img
                      src={urlDocActual}
                      alt={docActual.nombreOriginal}
                      draggable={false}
                      style={{
                        transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                        transformOrigin: "center center",
                      }}
                      className="max-h-full max-w-full object-contain transition-transform duration-75"
                    />
                  </div>
                ) : esPdfActual ? (
                  <div className="h-full w-full overflow-auto">
                    <div
                      style={{
                        width: `${Math.max(100, zoom * 100)}%`,
                        height: `${Math.max(100, zoom * 100)}%`,
                      }}
                    >
                      <iframe
                        src={urlDocActual}
                        title={docActual.nombreOriginal}
                        className="h-full w-full border-0"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-slate-600 dark:text-slate-300">
                    <FileText className="h-12 w-12 text-slate-400" />
                    <p className="text-sm font-medium">{docActual.nombreOriginal}</p>
                    <a
                      href={urlDocActual}
                      download={docActual.nombreOriginal}
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                    >
                      <ArrowDownToLine className="h-4 w-4" /> Descargar archivo
                    </a>
                  </div>
                )}
              </div>
            </div>

            {/* Panel derecho 25%: Año de titulación + Cancelar / Aceptar */}
            <div className="flex h-[42%] w-full flex-col justify-between bg-white p-5 dark:bg-slate-900 lg:h-full lg:w-[25%] lg:p-6">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 id="titulo-modal-aceptar" className="text-lg font-bold text-slate-900 dark:text-white">
                      Aceptar solicitud
                    </h2>
                    <p className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-200">
                      {modalAceptar.nombreSolicitante}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      CI {modalAceptar.ci} · Solicitud #{modalAceptar.id}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={cerrarModalAceptar}
                    disabled={ocupada !== null}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    aria-label="Cerrar"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="mt-6">
                  <label
                    htmlFor="anio-titulacion-input"
                    className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                  >
                    Año de titulación <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="anio-titulacion-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={anioTitulacion}
                    onChange={(e) => setAnioTitulacion(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    placeholder={`Ej. ${new Date().getFullYear()}`}
                    autoFocus
                    className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base font-semibold tracking-wider text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-emerald-900/40"
                  />
                  {anioTitulacion.length > 0 && !anioValido && (
                    <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                      Ingresa un año válido entre {ANIO_MIN} y {anioMax}.
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => void confirmarAceptar()}
                  disabled={ocupada !== null || !anioValido}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-45"
                >
                  <Check className="h-4 w-4" />
                  {ocupada === modalAceptar.id ? "Aceptando..." : "Aceptar"}
                </button>
                <button
                  type="button"
                  onClick={cerrarModalAceptar}
                  disabled={ocupada !== null}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
