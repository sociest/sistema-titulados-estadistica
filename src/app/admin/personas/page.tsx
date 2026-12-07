"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, Search, Plus, Pencil, Trash2, X, Loader2, CheckCircle2,
  AlertTriangle, Users, GraduationCap, BookOpen, Upload, ShieldAlert, RefreshCw,
  FileSpreadsheet, Download, ArrowUpDown, ArrowUp, ArrowDown,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import LoadingOverlay from "@/components/LoadingOverlay";
import ExportModal from "@/components/ExportModal";
import KardexNav from "@/components/KardexNav";
import InfoTooltip from "@/components/InfoTooltip";
import { camposFaltantesPersona, MODALIDADES_OFICIALES, MAX_PALABRAS_NOMBRE } from "@/lib/normalizacion";
import { inicialPersona, nombreCompleto } from "@/lib/nombrePersona";

/**
 * MÓDULO 1 — REGISTRO ADMINISTRATIVO DE TITULADOS Y EGRESADOS.
 *
 * Esta pantalla NO existía. Antes el admin solo podía ver el dashboard y las noticias:
 * no había forma de registrar, editar ni dar de baja a nadie. Los datos entraban
 * únicamente por el script `seed`.
 *
 * Features:
 *  - Listado con búsqueda, filtros por tipo/sector/estado y paginación.
 *  - Alta de titulados y egresados con validación en el servidor (zod).
 *  - Edición completa, incluidos los campos "K" de Kardex (solo admin puede tocarlos).
 *  - Detección de CI duplicada antes de dejar guardar.
 *  - Baja lógica (se conserva el registro para la evidencia de acreditación).
 */

interface Persona {
  id: number;
  tipo: "TITULADO" | "EGRESADO";
  apPaterno: string;
  apMaterno: string;
  nombre: string;
  nombreCompleto?: string;
  cedulaIdentidad: string;
  genero: "MASCULINO" | "FEMENINO" | "PREFIERO_NO_DECIR";
  anioEgreso: number | null;
  anioTitulacion: number | null;
  modalidadTitulacion: string | null;
  areaEspecializacion: string | null;
  planeaTitularse: string | null;
  inicioProcesoTitulacion: string | null;
  motivoNoTitulacion: string | null;
  correoElectronico: string | null;
  telefono: string | null;
  redesSociales: string | null;
  ciudadRegionTrabajo: string | null;
  imagenUrl: string | null;
  estadoLaboral: string | null;
  sectorTrabajo: string | null;
  sectorTrabajoOtro: string | null;
  ocupacionCargo: string | null;
  trabajaEnEstadistica: boolean;
  tiempoEgresoTitulacionMeses: number | null;
  tiempoInsercionLaboralMeses: number | null;
  observaciones: string | null;
  creadoEn: string;
  actualizadoEn: string;
}

interface RespuestaListado {
  filas: Persona[];
  total: number;
  pagina: number;
  paginas: number;
  resumen: { titulados: number; egresados: number; empleados: number; incompletos?: number };
}

type FormState = Record<string, string | boolean>;

/** Lee un campo del formulario como texto, tolerando que sea booleano. */
const txt = (f: FormState, k: string): string => {
  const v = f[k];
  if (typeof v === "boolean") return v ? "true" : "";
  return v ?? "";
};

/** Resultado del chequeo en vivo de disponibilidad de la cédula. */
type EstadoCi = { estado: "idle" | "checking" | "libre" | "ocupada"; texto: string; color: string };

const FORM_VACIO: FormState = {
  tipo: "TITULADO",
  apPaterno: "",
  apMaterno: "",
  nombre: "",
  cedulaIdentidad: "",
  genero: "",
  anioEgreso: "",
  anioTitulacion: "",
  modalidadTitulacion: "",
  areaEspecializacion: "",
  planeaTitularse: "",
  inicioProcesoTitulacion: "",
  motivoNoTitulacion: "",
  correoElectronico: "",
  telefono: "",
  redesSociales: "",
  ciudadRegionTrabajo: "",
  estadoLaboral: "DESEMPLEADO",
  sectorTrabajo: "",
  sectorTrabajoOtro: "",
  ocupacionCargo: "",
  trabajaEnEstadistica: false,
  tiempoEgresoTitulacionMeses: "",
  tiempoInsercionLaboralMeses: "",
  observaciones: "",
};

/** Etiquetas legibles de los campos del formulario para el resumen de cambios. */
const ETIQUETA_CAMPO: Record<string, string> = {
  tipo: "Tipo",
  apPaterno: "Apellido paterno",
  apMaterno: "Apellido materno",
  nombre: "Nombre(s)",
  cedulaIdentidad: "Cédula de identidad",
  genero: "Género",
  anioEgreso: "Año de egreso",
  anioTitulacion: "Año de titulación",
  modalidadTitulacion: "Modalidad de titulación",
  areaEspecializacion: "Área de especialización",
  nivelEstudio: "Nivel de estudio",
  realizoCursoUltimos3Anos: "Realizó curso últimos 3 años",
  ultimoCurso: "Último curso",
  planeaTitularse: "Planea titularse",
  inicioProcesoTitulacion: "Inició proceso de titulación",
  motivoNoTitulacion: "Motivo de no titulación",
  correoElectronico: "Correo electrónico",
  telefono: "Teléfono",
  redesSociales: "Redes sociales",
  ciudadRegionTrabajo: "Ciudad / región de trabajo",
  imagenUrl: "Imagen",
  estadoLaboral: "Estado laboral",
  sectorTrabajo: "Sector de trabajo",
  sectorTrabajoOtro: "Sector de trabajo (otro)",
  ocupacionCargo: "Ocupación / cargo",
  trabajaEnEstadistica: "Trabaja en Estadística",
  tiempoEgresoTitulacionMeses: "T. egreso → titulación (meses)",
  tiempoInsercionLaboralMeses: "T. inserción laboral (meses)",
  observaciones: "Observaciones",
};

type ColumnaOrden = "ci" | "persona" | "tipo" | "anio" | "laboral";
type CriterioOrden = { columna: ColumnaOrden; dir: "asc" | "desc" };

const ETIQUETA_ESTADO: Record<string, string> = {
  EMPLEADO: "Empleado", DESEMPLEADO: "Desempleado", INDEPENDIENTE: "Independiente",
};
const ETIQUETA_SECTOR: Record<string, string> = {
  PUBLICO: "Público", PRIVADO: "Privado", ACADEMICO: "Académico",
  ONG: "ONG", OTRO: "Otro", "": "—",
};

const ETIQUETA_COLUMNA: Record<ColumnaOrden, string> = {
  ci: "C.I.",
  persona: "Persona",
  tipo: "Tipo",
  anio: "Año",
  laboral: "Situación laboral",
};

/** Label dinámico de la columna año según el tipo de filtro activo. */
function etiquetaAnio(tipoFiltro: string): string {
  if (tipoFiltro === "TITULADO") return "Año Titulación";
  if (tipoFiltro === "EGRESADO") return "Año Egreso";
  return "Año";
}

export default function AdminPersonasPage() {
  const { user, loading: authLoading } = useAuth();

  const [datos, setDatos] = useState<RespuestaListado | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  // Filtros
  const [q, setQ] = useState("");
  const [tipo, setTipo] = useState("TODOS");
  const [sector, setSector] = useState("TODOS");
  const [estado, setEstado] = useState("TODOS");
  const [soloIncompletos, setSoloIncompletos] = useState(false);
  const [ordenCriterios, setOrdenCriterios] = useState<CriterioOrden[]>([]);

  // Modal y selección múltiple
  const [modal, setModal] = useState<"cerrado" | "nuevo" | "editar" | "borrar">("cerrado");
  const [editando, setEditando] = useState<Persona | null>(null);
  const [form, setForm] = useState<FormState>(FORM_VACIO);
  const [guardando, setGuardando] = useState(false);
  const [seleccionados, setSeleccionados] = useState<number[]>([]);
  const [modoBorrado, setModoBorrado] = useState<"uno" | "masivo">("uno");
  const [motivoBaja, setMotivoBaja] = useState("");
  const [confirmarPersona, setConfirmarPersona] = useState<null | { cambios: { campo: string; antes: string; nuevo: string }[] }>(null);
  const [msg, setMsg] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [avisoAlta, setAvisoAlta] = useState<string | null>(null);
  const [campoError, setCampoError] = useState<Record<string, string[]>>({});
  const [estadoCi, setEstadoCi] = useState<EstadoCi>({ estado: "idle", texto: "", color: "" });
  const [exportModal, setExportModal] = useState<{
    open: boolean;
    formato: "excel" | "csv";
    params: URLSearchParams;
  }>({ open: false, formato: "excel", params: new URLSearchParams() });
  const [exportError, setExportError] = useState<string | null>(null);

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
    const tipoExport = tipo === "TITULADO" ? "TITULADO" : tipo === "EGRESADO" ? "EGRESADO" : "TODOS";
    params.append("tipo", tipoExport);
    if (sector !== "TODOS") params.append("sector", sector);
    setExportError(null);
    setExportModal({ open: true, formato, params });
  };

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

  const manejarClickOrden = (columna: ColumnaOrden) => {
    setOrdenCriterios((prev) => {
      const idx = prev.findIndex((c) => c.columna === columna);
      if (idx === -1) {
        // No está en la lista: agregar al final con asc
        return [...prev, { columna, dir: "asc" }];
      }
      const actual = prev[idx];
      if (actual.dir === "asc") {
        // Cambiar a desc
        return prev.map((c, i) => (i === idx ? { ...c, dir: "desc" } : c));
      }
      // Está en desc: quitar de la lista
      return prev.filter((_, i) => i !== idx);
    });
  };

  const limpiarOrden = () => {
    setOrdenCriterios([]);
  };

  const obtenerPrioridad = (columna: ColumnaOrden): number => {
    const idx = ordenCriterios.findIndex((c) => c.columna === columna);
    return idx === -1 ? 0 : idx + 1;
  };

  const obtenerDireccion = (columna: ColumnaOrden): "asc" | "desc" | null => {
    const c = ordenCriterios.find((c) => c.columna === columna);
    return c?.dir ?? null;
  };

  const abortRef = useRef<AbortController | null>(null);
  const qPrevioRef = useRef(q);

  const cargar = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setCargando(true);
    setError("");
    try {
      const p = new URLSearchParams();
      if (q.trim()) p.set("q", q.trim());
      if (tipo !== "TODOS") p.set("tipo", tipo);
      if (sector !== "TODOS") p.set("sector", sector);
      if (estado !== "TODOS") p.set("estado", estado);
      if (soloIncompletos) p.set("soloIncompletos", "true");
      
      // Parámetro sort multi-criterio: "persona:asc,tipo:desc,anio:asc,anio:asc"
      if (ordenCriterios.length > 0) {
        const sortParam = ordenCriterios.map((c) => `${c.columna}:${c.dir}`).join(",");
        p.set("sort", sortParam);
      }
      
      p.set("page", "1");
      p.set("perPage", "200");

      const res = await fetch(`/api/personas?${p.toString()}`, { signal: controller.signal });
      if (res.status === 401) { setError("Su sesión expiró. Vuelva a iniciar sesión."); setDatos(null); return; }
      const primero = (await res.json()) as RespuestaListado & { error?: string };
      if (!res.ok) throw new Error(primero.error || "Error al cargar");

      const todasLasFilas: Persona[] = [...primero.filas];
      for (let pag = 2; pag <= primero.paginas; pag++) {
        if (controller.signal.aborted) return;
        p.set("page", String(pag));
        const resPag = await fetch(`/api/personas?${p.toString()}`, { signal: controller.signal });
        if (!resPag.ok) break;
        const jsonPag = (await resPag.json()) as RespuestaListado;
        todasLasFilas.push(...jsonPag.filas);
      }

      if (!controller.signal.aborted) {
        setDatos({ ...primero, filas: todasLasFilas });
        setSeleccionados([]);
      }
    } catch (e: unknown) {
      if ((e as { name?: string })?.name === "AbortError") return;
      setError(e instanceof Error ? e.message : "Error al cargar");
    } finally {
      if (!controller.signal.aborted) setCargando(false);
    }
  }, [q, tipo, sector, estado, soloIncompletos, ordenCriterios]);

  // Debounce de 300 ms solo cuando cambia la búsqueda por texto; filtros/página cargan inmediato.
  useEffect(() => {
    const cambioBusqueda = qPrevioRef.current !== q;
    qPrevioRef.current = q;
    const t = setTimeout(() => {
      void cargar();
    }, cambioBusqueda && q ? 300 : 0);
    return () => {
      clearTimeout(t);
      abortRef.current?.abort();
    };
  }, [cargar, q]);

  const set = (k: string, v: string | boolean) => {
    setForm((f) => ({ ...f, [k]: v }));
    setCampoError((e) => {
      if (!e[k]) return e;
      const { [k]: _quitar, ...resto } = e;
      return resto;
    });
  };

  // ── Acciones de modal ──────────────────────────────────────────────────────
  const abrirNuevo = () => {
    setForm(FORM_VACIO);
    setEditando(null);
    setCampoError({});
    setMsg(null);
    setEstadoCi({ estado: "idle", texto: "", color: "" });
    setModal("nuevo");
  };

  /**
   * Chequeo en vivo de disponibilidad de la cédula.
   *
   * El servidor igual rechaza los duplicados con 409 (es la garantía real: esta
   * comprobación es solo ayuda visual y no evita una condición de carrera entre dos
   * altas simultáneas).
   */
  const comprobarCi = useCallback(async (valor: string) => {
    const ci = valor.trim().toUpperCase();
    if (ci.length < 4) {
      setEstadoCi({ estado: "idle", texto: "", color: "" });
      return;
    }
    setEstadoCi({ estado: "checking", texto: "Comprobando…", color: "text-slate-400" });
    try {
      const res = await fetch(`/api/personas?ci=${encodeURIComponent(ci)}&soloActivos=1`);
      if (res.status === 200) {
        const j = await res.json();
        setEstadoCi({
          estado: "ocupada",
          texto: `✗ Ya registrada a nombre de ${j.nombreCompleto ?? "otra persona"}`,
          color: "text-red-600 dark:text-red-400",
        });
      } else {
        setEstadoCi({
          estado: "libre",
          texto: "✓ Cédula disponible",
          color: "text-emerald-600 dark:text-emerald-400",
        });
      }
    } catch {
      setEstadoCi({ estado: "idle", texto: "", color: "" });
    }
  }, []);

  // Al escribir la CI, se comprueba con rebote (no en cada tecla).
  useEffect(() => {
    if (modal !== "nuevo") return;
    const t = setTimeout(() => comprobarCi(txt(form, "cedulaIdentidad")), 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.cedulaIdentidad, modal, comprobarCi]);

  const abrirEditar = (p: Persona) => {
    setForm({
      tipo: p.tipo,
      apPaterno: p.apPaterno ?? "",
      apMaterno: p.apMaterno ?? "",
      nombre: p.nombre ?? "",
      cedulaIdentidad: p.cedulaIdentidad,
      genero: p.genero === "PREFIERO_NO_DECIR" ? "" : p.genero,
      anioEgreso: p.anioEgreso != null ? String(p.anioEgreso) : "",
      anioTitulacion: p.anioTitulacion != null ? String(p.anioTitulacion) : "",
      modalidadTitulacion: p.modalidadTitulacion ?? "",
      areaEspecializacion: p.areaEspecializacion ?? "",
      planeaTitularse: p.planeaTitularse ?? "",
      inicioProcesoTitulacion: p.inicioProcesoTitulacion ?? "",
      motivoNoTitulacion: p.motivoNoTitulacion ?? "",
      correoElectronico: p.correoElectronico ?? "",
      telefono: p.telefono ?? "",
      redesSociales: p.redesSociales ?? "",
      ciudadRegionTrabajo: p.ciudadRegionTrabajo ?? "",
      estadoLaboral: p.estadoLaboral ?? "DESEMPLEADO",
      sectorTrabajo: p.sectorTrabajo ?? "",
      sectorTrabajoOtro: p.sectorTrabajoOtro ?? "",
      ocupacionCargo: p.ocupacionCargo ?? "",
      trabajaEnEstadistica: p.trabajaEnEstadistica,
      tiempoEgresoTitulacionMeses: p.tiempoEgresoTitulacionMeses != null ? String(p.tiempoEgresoTitulacionMeses) : "",
      tiempoInsercionLaboralMeses: p.tiempoInsercionLaboralMeses != null ? String(p.tiempoInsercionLaboralMeses) : "",
      observaciones: p.observaciones ?? "",
    });
    setEditando(p);
    setCampoError({});
    setMsg(null);
    setEstadoCi({ estado: "idle", texto: "", color: "" });
    setModal("editar");
  };

  /** Edición: antes de guardar se muestra el diff y se pide confirmación. */
  const pedirConfirmacion = () => {
    if (!editando) return;
    const base = editando as unknown as Record<string, unknown>;
    const cambios = Object.keys(form)
      .map((k) => ({
        campo: k,
        antes: String(base[k] ?? ""),
        nuevo: String((form as unknown as Record<string, unknown>)[k] ?? ""),
      }))
      .filter((c) => c.antes.trim() !== c.nuevo.trim())
      .map((c) => ({ ...c, campo: ETIQUETA_CAMPO[c.campo] ?? c.campo }));
    if (cambios.length === 0) {
      guardar();
      return;
    }
    setConfirmarPersona({ cambios });
  };

  const guardar = async () => {
    setGuardando(true);
    setMsg(null);
    setCampoError({});
    try {
      const url = modal === "editar" && editando
        ? `/api/personas?ci=${encodeURIComponent(editando.cedulaIdentidad)}`
        : `/api/personas`;

      const res = await fetch(url, {
        method: modal === "editar" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const j = await res.json();

      if (!res.ok) {
        setCampoError(j.campos ?? {});
        setMsg({
          tipo: "error",
          texto: j.codigo === "CI_DUPLICADA" ? j.error : j.error ?? "No se pudo guardar",
        });
        return;
      }

      const eraNuevo = modal === "nuevo";
      setModal("cerrado");
      if (eraNuevo) {
        setAvisoAlta(
          "Titulado/egresado añadido con éxito. Para su primer ingreso al portal debe utilizar su C.I."
        );
      }
      await cargar();
    } catch {
      setMsg({ tipo: "error", texto: "Error de red. Intente nuevamente." });
    } finally {
      setGuardando(false);
    }
  };

  const eliminar = async () => {
    const motivo = motivoBaja.trim();
    if (motivo.length < 3) {
      setMsg({ tipo: "error", texto: "Debe ingresar el motivo de eliminación (mínimo 3 caracteres)." });
      return;
    }

    setGuardando(true);
    setMsg(null);
    try {
      if (modoBorrado === "masivo") {
        if (seleccionados.length === 0) return;
        const res = await fetch("/api/personas", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: seleccionados, motivo }),
        });
        const j = await res.json();
        if (!res.ok) throw new Error(j.error || "No se pudieron eliminar los registros");
        setSeleccionados([]);
        setModal("cerrado");
        setAvisoAlta(
          `Se eliminaron ${j.eliminados ?? seleccionados.length} registro(s). Motivo: "${motivo}".`
        );
        await cargar();
        return;
      }

      if (!editando) return;
      const res = await fetch(
        `/api/personas/${editando.id}?motivo=${encodeURIComponent(motivo)}`,
        { method: "DELETE" }
      );
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "No se pudo eliminar");
      setSeleccionados((prev) => prev.filter((id) => id !== editando.id));
      setModal("cerrado");
      setAvisoAlta(
        `Se eliminó a ${nombreCompleto(editando)} (${editando.cedulaIdentidad}). Motivo: "${motivo}".`
      );
      await cargar();
    } catch (e: any) {
      setMsg({ tipo: "error", texto: e.message });
    } finally {
      setGuardando(false);
    }
  };

  // ── Reglas de la matriz condicional (important.md seccion 1) ───────────────
  const esTitulado = form.tipo === "TITULADO";
  const muestraInicio = !esTitulado && form.planeaTitularse === "SI";
  const muestraMotivo =
    !esTitulado &&
    (form.planeaTitularse === "NO" ||
      form.planeaTitularse === "NO_SABE" ||
      (form.planeaTitularse === "SI" && form.inicioProcesoTitulacion === "NO"));

  const err = (k: string) => campoError[k]?.[0];

  /** El botón Guardar se bloquea si falta un dato obligatorio ya conocido. */
  const sectorOtroIncompleto =
    txt(form, "sectorTrabajo") === "OTRO" && txt(form, "sectorTrabajoOtro").trim() === "";
  const ciOcupada = modal === "nuevo" && estadoCi.estado === "ocupada";
  const faltaCedula = txt(form, "cedulaIdentidad").trim().length < 4;
  const palabrasNombre = txt(form, "nombre").trim() === "" ? 0 : txt(form, "nombre").trim().split(/\s+/).length;
  const nombreConExceso = palabrasNombre > MAX_PALABRAS_NOMBRE;
  const apPaternoConEspacios = txt(form, "apPaterno").trim() !== "" && /\s/.test(txt(form, "apPaterno").trim());
  const apMaternoConEspacios = txt(form, "apMaterno").trim() !== "" && /\s/.test(txt(form, "apMaterno").trim());
  const nombreTodoVacio =
    txt(form, "apPaterno").trim() === "" && txt(form, "apMaterno").trim() === "" && txt(form, "nombre").trim() === "";
  const faltaGenero =
    txt(form, "genero") !== "MASCULINO" && txt(form, "genero") !== "FEMENINO";
  const guardarBloqueado =
    guardando ||
    sectorOtroIncompleto ||
    ciOcupada ||
    faltaCedula ||
    nombreTodoVacio ||
    nombreConExceso ||
    apPaternoConEspacios ||
    apMaternoConEspacios ||
    faltaGenero;

  const idsVisibles = datos?.filas.map((p) => p.id) ?? [];
  const todosSeleccionados =
    idsVisibles.length > 0 && idsVisibles.every((id) => seleccionados.includes(id));

  const toggleUno = (id: number) => {
    setSeleccionados((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleTodos = () => {
    if (todosSeleccionados) {
      setSeleccionados((prev) => prev.filter((id) => !idsVisibles.includes(id)));
    } else {
      setSeleccionados((prev) => Array.from(new Set([...prev, ...idsVisibles])));
    }
  };

  const resumen = datos?.resumen;

  if (authLoading) return <div className="p-8 text-sm text-slate-500 dark:text-slate-400">Verificando sesión…</div>;
  if (!user || (user.rol !== "admin" && user.rol !== "KARDEX")) return null;
  const esKardex = user.rol === "KARDEX";

  return (
    <>
      {confirmarPersona && (
        <div className="fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg p-6 space-y-4">
            <h2 className="font-black text-lg text-slate-900 dark:text-white">¿Está seguro de guardar estos cambios?</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Revise qué cambia antes de confirmar. Quedará registrado en el historial.</p>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl">
              {confirmarPersona.cambios.map((c) => (
                <div key={c.campo} className="p-3 text-sm">
                  <div className="font-bold text-slate-700 dark:text-slate-200">{c.campo}</div>
                  <div className="text-slate-500 dark:text-slate-400 line-through break-words">{c.antes || "(vacío)"}</div>
                  <div className="text-emerald-700 dark:text-emerald-400 font-semibold break-words">→ {c.nuevo || "(vacío)"}</div>
                </div>
              ))}
            </div>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setConfirmarPersona(null)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 font-bold text-sm">No, volver</button>
              <button onClick={() => { setConfirmarPersona(null); guardar(); }} className="px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold text-sm">Sí, guardar</button>
            </div>
          </div>
        </div>
      )}
      <LoadingOverlay visible={guardando} icon={<Loader2 className="w-7 h-7 animate-spin" />} title="Guardando" label="Registro" />

      <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {esKardex && <KardexNav activa="personas" ocultarExportar />}

        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <Link
              href={esKardex ? "/kardex/solicitudes" : "/admin/dashboard"}
              className="inline-flex items-center gap-2 text-sm font-bold px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            >
              <ArrowLeft className="w-4 h-4" /> {esKardex ? "Portal Kardex" : "Dashboard"}
            </Link>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                Registro de Titulados y Egresados
                <InfoTooltip
                  side="bottom"
                  title="Padrón institucional"
                  content="Administre los datos académicos de Kardex y el seguimiento laboral. Los registros con campos faltantes de Kardex se marcan en rojo."
                />
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Padrón institucional y seguimiento laboral
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => handleExport("excel")}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-sm transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
              {tipo === "TODOS" ? "Excel (Todos)" : tipo === "TITULADO" ? "Excel (Titulados)" : "Excel (Egresados)"}
            </button>
            <button
              type="button"
              onClick={() => handleExport("csv")}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-700 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-sm transition"
            >
              <Download className="w-4 h-4" />
              {tipo === "TODOS" ? "CSV (Todos)" : tipo === "TITULADO" ? "CSV (Titulados)" : "CSV (Egresados)"}
            </button>
            <Link
              href="/admin/importar"
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold shadow-sm transition"
            >
              <Upload className="w-4 h-4" /> Importar
            </Link>
            <button
              onClick={abrirNuevo}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white rounded-xl text-xs font-bold shadow-sm transition"
            >
              <Plus className="w-4 w-4" /> Nueva persona
            </button>
          </div>
        </div>

        {avisoAlta && (
          <div className="bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-900 rounded-xl px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {avisoAlta}
            </span>
            <button
              type="button"
              onClick={() => setAvisoAlta(null)}
              className="p-1 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900"
              aria-label="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Resumen */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Titulados", valor: resumen?.titulados ?? 0, icon: GraduationCap, color: "text-blue-900 dark:text-blue-400" },
            { label: "Egresados", valor: resumen?.egresados ?? 0, icon: BookOpen, color: "text-amber-800 dark:text-amber-400" },
            { label: "Total", valor: (resumen?.titulados ?? 0) + (resumen?.egresados ?? 0), icon: Users, color: "text-slate-900 dark:text-white" },
            { label: "Empleados", valor: resumen?.empleados ?? 0, icon: CheckCircle2, color: "text-emerald-700 dark:text-emerald-400" },
          ].map((c) => (
            <div key={c.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">{c.label}</span>
                <c.icon className={`w-4 h-4 ${c.color}`} />
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{c.valor}</p>
            </div>
          ))}
        </div>

        {/* Filtros */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar por nombre o cédula…"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select value={tipo} onChange={(e) => setTipo(e.target.value)}
            className="text-xs px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100">
            <option value="TODOS">Todos los tipos</option>
            <option value="TITULADO">Solo titulados</option>
            <option value="EGRESADO">Solo egresados</option>
          </select>

          <select value={sector} onChange={(e) => setSector(e.target.value)}
            className="text-xs px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100">
            <option value="TODOS">Todos los sectores</option>
            {Object.entries(ETIQUETA_SECTOR).filter(([k]) => k).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>

          <select value={estado} onChange={(e) => setEstado(e.target.value)}
            className="text-xs px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100">
            <option value="TODOS">Todos los estados</option>
            <option value="EMPLEADO">Empleado</option>
            <option value="INDEPENDIENTE">Independiente</option>
            <option value="DESEMPLEADO">Desempleado</option>
          </select>

          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-bold text-red-800 dark:text-red-300 cursor-pointer">
            <input
              type="checkbox"
              checked={soloIncompletos}
              onChange={(e) => setSoloIncompletos(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-red-300 text-red-600 focus:ring-red-500"
            />
            Solo datos incompletos
          </label>

          <button onClick={cargar} title="Recargar" aria-label="Recargar registros"
            className="inline-flex min-h-11 min-w-11 items-center justify-center p-2.5 text-slate-500 dark:text-slate-400 hover:text-blue-900 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 transition">
            <RefreshCw className={`w-4 h-4 ${cargando ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* Aviso compacto solo cuando hay registros incompletos */}
        {(resumen?.incompletos ?? 0) > 0 && (
          <div className="bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 rounded-xl px-4 py-2 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-2 flex-wrap">
            <span className="flex items-center gap-2">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-red-500 shrink-0" />
              <span className="font-semibold">
                {resumen?.incompletos} registro(s) remarcados en rojo requieren completar datos de Kardex.
              </span>
              <InfoTooltip
                align="left"
                content="Se marcan en rojo cuando falta género o, en Titulados, año o modalidad de titulación."
              />
            </span>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-900 rounded-xl px-4 py-3 text-sm text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}

        {/* Selector de tipo: 3 botones segmentados (Todos / Titulados / Egresados) */}
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
          <button
            type="button"
            onClick={() => setTipo("TODOS")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              tipo === "TODOS"
                ? "bg-blue-900 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            Todos
          </button>
          <button
            type="button"
            onClick={() => setTipo("TITULADO")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              tipo === "TITULADO"
                ? "bg-blue-900 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            Titulados
          </button>
          <button
            type="button"
            onClick={() => setTipo("EGRESADO")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              tipo === "EGRESADO"
                ? "bg-amber-600 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            Egresados
          </button>
        </div>

        {seleccionados.length > 0 && (
          <div className="bg-red-50 dark:bg-red-950/70 border border-red-200 dark:border-red-900 rounded-xl px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
            <span className="text-xs font-bold text-red-900 dark:text-red-200">
              {seleccionados.length} registro(s) seleccionado(s)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSeleccionados([])}
                className="px-3 py-1.5 rounded-lg text-xs font-bold border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 hover:bg-red-100 dark:hover:bg-red-900/50 transition"
              >
                Limpiar selección
              </button>
              <button
                type="button"
                onClick={() => {
                  setModoBorrado("masivo");
                  setEditando(null);
                  setMotivoBaja("");
                  setMsg(null);
                  setModal("borrar");
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-black bg-red-700 hover:bg-red-800 text-white shadow-sm transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Eliminar seleccionados ({seleccionados.length})
              </button>
            </div>
          </div>
        )}

        {/* Tabla con desplazamiento vertical (slicer lateral derecho) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="max-h-[62vh] overflow-y-auto overflow-x-auto tabla-scroll-slicer">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800/95 shadow-xs">
                <tr className="text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-700">
                  <th className="py-3 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar todos"
                      title="Seleccionar todos los registros filtrados"
                      checked={todosSeleccionados}
                      onChange={toggleTodos}
                      disabled={idsVisibles.length === 0}
                      className="w-4 h-4 rounded border-slate-300 text-blue-900 focus:ring-blue-600 cursor-pointer"
                    />
                  </th>
                  {(
                    [
                      ["ci", "C.I."],
                      ["persona", "Persona"],
                      ["tipo", "Tipo"],
                      ["anio", etiquetaAnio(tipo)],
                      ["laboral", "Situación laboral"],
                    ] as const
                  ).map(([colKey, colLabel]) => {
                    const prioridad = obtenerPrioridad(colKey as ColumnaOrden);
                    const direccion = obtenerDireccion(colKey as ColumnaOrden);
                    const activa = prioridad > 0;
                    const Icono = !activa ? ArrowUpDown : direccion === "asc" ? ArrowUp : ArrowDown;
                    return (
                      <Fragment key={colKey}>
                        <th
                          className="py-3 px-4"
                          aria-sort={activa ? (direccion === "asc" ? "ascending" : "descending") : "none"}
                        >
                          <button
                            type="button"
                            onClick={() => manejarClickOrden(colKey as ColumnaOrden)}
                            className={`inline-flex items-center gap-1.5 font-bold uppercase tracking-wider transition hover:text-blue-900 dark:hover:text-blue-300 ${
                              activa ? "text-blue-900 dark:text-blue-300" : ""
                            }`}
                            title={`Ordenar por ${colLabel.toLowerCase()}`}
                          >
                            <span>{colLabel}</span>
                            {colKey === "anio" && (
                              <InfoTooltip
                                icon="help"
                                align="left"
                                content="Muestra el año de titulación para Titulados y el año de egreso para Egresados."
                              />
                            )}
                            {activa && (
                              <span className="inline-flex items-center justify-center w-5 h-5 text-[10px] font-black bg-blue-900 dark:bg-blue-300 text-white dark:text-blue-900 rounded-full">
                                {prioridad}
                              </span>
                            )}
                            <Icono className={`w-3.5 h-3.5 ${activa ? "opacity-100" : "opacity-50"}`} />
                          </button>
                        </th>
                        {colKey === "anio" && tipo === "TODOS" && (
                          <th className="py-3 px-4">Tipo Año</th>
                        )}
                      </Fragment>
                    );
                  })}
                  <th className="py-3 px-4">Ubicación</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {cargando && datos === null && (
                  <tr><td colSpan={tipo === "TODOS" ? 9 : 8} className="py-10 text-center text-slate-400">Cargando…</td></tr>
                )}
                {!cargando && datos?.filas.length === 0 && (
                  <tr><td colSpan={tipo === "TODOS" ? 9 : 8} className="py-10 text-center text-slate-400">
                    No hay registros que coincidan con la búsqueda.
                  </td></tr>
                )}
                {datos?.filas.map((p) => {
                  const faltantes = camposFaltantesPersona(p);
                  const incompleto = faltantes.length > 0;
                  return (
                  <tr
                    key={p.id}
                    className={
                      incompleto
                        ? "bg-red-50/90 dark:bg-red-950/40 hover:bg-red-100/75 dark:hover:bg-red-950/60 border-l-4 border-l-red-500 transition"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"
                    }
                  >
                    <td className="py-3 pl-4 pr-2 w-10">
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar a ${nombreCompleto(p)}`}
                        checked={seleccionados.includes(p.id)}
                        onChange={() => toggleUno(p.id)}
                        className="w-4 h-4 rounded border-slate-300 text-blue-900 focus:ring-blue-600 cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 font-mono text-sm">
                      {p.cedulaIdentidad}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <span
                          title="Inicial del apellido paterno"
                          className={`w-8 h-8 rounded-full border text-xs font-black flex items-center justify-center shrink-0 ${
                            incompleto
                              ? "bg-red-100 dark:bg-red-900/60 border-red-300 dark:border-red-700 text-red-800 dark:text-red-200"
                              : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          {inicialPersona(p)}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white truncate max-w-[240px]">{nombreCompleto(p)}</p>
                          <dl className="mt-0.5 grid grid-cols-[auto_1fr] gap-x-1.5 gap-y-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                            <dt className="font-bold uppercase tracking-wide">Paterno</dt>
                            <dd className="truncate">{p.apPaterno || "—"}</dd>
                            <dt className="font-bold uppercase tracking-wide">Materno</dt>
                            <dd className="truncate">{p.apMaterno || "—"}</dd>
                            <dt className="font-bold uppercase tracking-wide">Nombres</dt>
                            <dd className="truncate">{p.nombre || "—"}</dd>
                          </dl>
                          {incompleto && (
                            <p className="mt-0.5 text-[10px] font-bold text-red-700 dark:text-red-300">
                              Falta: {faltantes.join(", ")}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                        p.tipo === "TITULADO"
                          ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                      }`}>{p.tipo === "TITULADO" ? "Titulado" : "Egresado"}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {p.tipo === "TITULADO" ? (
                        <p className="font-medium">{p.anioTitulacion ?? "—"}</p>
                      ) : (
                        <p className="font-medium">{p.anioEgreso ?? "—"}</p>
                      )}
                    </td>
                    {tipo === "TODOS" && (
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        <p className="font-medium">
                          {p.tipo === "TITULADO" ? "Año Titulación" : "Año Egreso"}
                        </p>
                      </td>
                    )}
                    <td className="py-3 px-4">
                      <p className="text-slate-700 dark:text-slate-300">{ETIQUETA_ESTADO[p.estadoLaboral ?? ""] ?? "—"}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {p.sectorTrabajo === "OTRO" && p.sectorTrabajoOtro
                          ? p.sectorTrabajoOtro
                          : ETIQUETA_SECTOR[p.sectorTrabajo ?? ""] ?? "—"}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-[160px] truncate">
                      {p.ciudadRegionTrabajo || "—"}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => abrirEditar(p)} title="Editar" aria-label={`Editar a ${nombreCompleto(p)}`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center p-2 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950 rounded-lg transition">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            setModoBorrado("uno");
                            setEditando(p);
                            setMotivoBaja("");
                            setMsg(null);
                            setModal("borrar");
                          }}
                          title="Eliminar registro"
                          aria-label={`Eliminar el registro de ${nombreCompleto(p)}`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center p-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950 rounded-lg transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {datos && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Mostrando <b>{datos.filas.length}</b> de <b>{datos.total}</b> registros
                {ordenCriterios.length === 0
                  ? " · Orden: Titulados → Egresados (apellido paterno, materno, más antiguo)"
                  : ""}
              </span>
              {ordenCriterios.length > 0 && (
                <button
                  type="button"
                  onClick={limpiarOrden}
                  className="text-blue-800 dark:text-blue-300 font-bold hover:underline"
                >
                  Limpiar orden
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Modal de alta / edición ─────────────────────────────────────────── */}
      {(modal === "nuevo" || modal === "editar") && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-3xl my-8 shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 rounded-t-2xl">
              <div>
                <h2 className="font-black text-base text-slate-900 dark:text-white">
                  {modal === "nuevo" ? "Nueva persona" : "Editar registro"}
                </h2>
              </div>
              <button onClick={() => setModal("cerrado")} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg">
                <X className="w-5 h-5 text-slate-500 dark:text-slate-400" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {msg && (
                <div className={`text-xs px-3 py-2 rounded-lg flex items-start gap-2 ${
                  msg.tipo === "ok"
                    ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900"
                    : "bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900"
                }`}>
                  {msg.tipo === "ok" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                  {msg.texto}
                </div>
              )}

              {/* Tipo y datos Kardex */}
              <section>
                <div className="flex items-center gap-2 mb-3">
                  <h3 className="text-[11px] font-black uppercase tracking-widest text-blue-900 dark:text-blue-400">
                    Datos de Kardex (K)
                  </h3>
                  <InfoTooltip
                    align="left"
                    side="bottom"
                    title="Campos oficiales de Kardex"
                    content="Estos datos académicos son de solo lectura para el titulado/egresado en su portal y solo pueden ser modificados por Administración o Kardex."
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      Tipo *
                      {modal === "editar" && (
                        <InfoTooltip
                          icon="help"
                          align="left"
                          content="Para cambiar un registro de tipo, elimínelo y cree uno nuevo (o apruebe su solicitud de titulación desde Kardex)."
                        />
                      )}
                    </span>
                    <select value={txt(form, "tipo")} onChange={(e) => set("tipo", e.target.value)}
                      disabled={modal === "editar"}
                      className={inp}>
                      <option value="TITULADO">Titulado (obtuvo el título)</option>
                      <option value="EGRESADO">Egresado (pendiente de titularse)</option>
                    </select>
                  </label>

                  <div className="sm:col-span-2 grid sm:grid-cols-3 gap-3">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Apellido paterno
                      <input
                        value={txt(form, "apPaterno")}
                        onChange={(e) => set("apPaterno", e.target.value)}
                        className={inp}
                        placeholder="MENDOZA"
                      />
                      {err("apPaterno") ? (
                        <span className={errMsg}>{err("apPaterno")}</span>
                      ) : apPaternoConEspacios ? (
                        <span className={errMsg}>Debe ser una sola palabra (sin espacios)</span>
                      ) : null}
                    </label>

                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Apellido materno
                      <input
                        value={txt(form, "apMaterno")}
                        onChange={(e) => set("apMaterno", e.target.value)}
                        className={inp}
                        placeholder="RAMOS"
                      />
                      {err("apMaterno") ? (
                        <span className={errMsg}>{err("apMaterno")}</span>
                      ) : apMaternoConEspacios ? (
                        <span className={errMsg}>Debe ser una sola palabra (sin espacios)</span>
                      ) : null}
                    </label>

                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Nombre(s)
                      <input
                        value={txt(form, "nombre")}
                        onChange={(e) => set("nombre", e.target.value)}
                        className={inp}
                        placeholder="CARLOS ALBERTO"
                      />
                      {err("nombre") ? (
                        <span className={errMsg}>{err("nombre")}</span>
                      ) : nombreConExceso ? (
                        <span className={errMsg}>Máximo {MAX_PALABRAS_NOMBRE} palabras</span>
                      ) : null}
                      <span className={`mt-1 block text-[11px] font-bold ${nombreConExceso ? "text-red-600 dark:text-red-400" : "text-slate-500 dark:text-slate-400"}`}>
                        {palabrasNombre} / {MAX_PALABRAS_NOMBRE} palabras
                      </span>
                    </label>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 sm:col-span-3">
                      Cualquiera de los tres campos puede ir vacío, pero no los tres a la vez.
                    </p>
                  </div>

                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      Cédula de identidad * (única)
                      {modal === "editar" && (
                        <InfoTooltip
                          icon="help"
                          align="left"
                          content="La CI es la llave única del registro y permanece bloqueada en edición para preservar la trazabilidad histórica."
                        />
                      )}
                    </span>
                    <input
                      value={txt(form, "cedulaIdentidad")}
                      onChange={(e) => set("cedulaIdentidad", e.target.value)}
                      className={inp}
                      placeholder="1234567"
                      readOnly={modal === "editar"}
                    />
                    {err("cedulaIdentidad") && <span className={errMsg}>{err("cedulaIdentidad")}</span>}
                    {modal === "nuevo" && estadoCi.estado !== "idle" && (
                      <span className={`mt-1 block text-[11px] font-bold ${estadoCi.color}`}>
                        {estadoCi.texto}
                      </span>
                    )}
                  </label>

                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Género *
                    <select value={txt(form, "genero")} onChange={(e) => set("genero", e.target.value)} className={inp}>
                      <option value="">Seleccione…</option>
                      <option value="MASCULINO">Masculino</option>
                      <option value="FEMENINO">Femenino</option>
                    </select>
                    {err("genero") && <span className={errMsg}>{err("genero")}</span>}
                  </label>

                  {esTitulado ? (
                    <>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Año de titulación
                        <input type="number" value={txt(form, "anioTitulacion")} onChange={(e) => set("anioTitulacion", e.target.value)} className={inp} />
                        {err("anioTitulacion") && <span className={errMsg}>{err("anioTitulacion")}</span>}
                      </label>

                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Modalidad de titulación
                        <select value={txt(form, "modalidadTitulacion")} onChange={(e) => set("modalidadTitulacion", e.target.value)} className={inp}>
                          <option value="">Seleccione…</option>
                          {MODALIDADES_OFICIALES.map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                        {err("modalidadTitulacion") && <span className={errMsg}>{err("modalidadTitulacion")}</span>}
                      </label>
                    </>
                  ) : (
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Año de egreso
                      <input type="number" value={txt(form, "anioEgreso")} onChange={(e) => set("anioEgreso", e.target.value)} className={inp} />
                      {err("anioEgreso") && <span className={errMsg}>{err("anioEgreso")}</span>}
                    </label>
                  )}
                </div>
              </section>

              {/* Campos de encuesta (opcionales, solo a solicitud) */}
              <div className="border-t-2 border-dashed border-slate-300 dark:border-slate-700 pt-4 space-y-5">
                <div className="rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5">
                  <p className="text-[11px] font-black uppercase tracking-widest text-slate-700 dark:text-slate-200">
                    {esTitulado
                      ? "CAMPOS DE ENCUESTA — SOLO LLENAR A SOLICITUD DEL TITULADO"
                      : "CAMPOS DE ENCUESTA — SOLO LLENAR A SOLICITUD DEL EGRESADO"}
                  </p>
                </div>

                {esTitulado && (
                  <section>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Área de especialización
                        <input value={txt(form, "areaEspecializacion")} onChange={(e) => set("areaEspecializacion", e.target.value)} className={inp} />
                      </label>

                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          Tiempo egreso → titulación (meses)
                          <InfoTooltip
                            icon="help"
                            content="Meses transcurridos entre la conclusión de estudios (egreso) y la obtención del título."
                          />
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={txt(form, "tiempoEgresoTitulacionMeses")}
                          onChange={(e) => set("tiempoEgresoTitulacionMeses", e.target.value)}
                          placeholder="Ej. 18"
                          className={inp}
                        />
                        {err("tiempoEgresoTitulacionMeses") && <span className={errMsg}>{err("tiempoEgresoTitulacionMeses")}</span>}
                      </label>
                    </div>
                  </section>
                )}

                {/* Matriz condicional de egresados */}
                {!esTitulado && (
                  <section className="bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-xl p-4">
                    <h3 className="text-[11px] font-black uppercase tracking-widest text-amber-800 dark:text-amber-400 mb-3">
                      Situación de titulación
                    </h3>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        ¿Planea titularse?
                        <select value={txt(form, "planeaTitularse")} onChange={(e) => {
                          set("planeaTitularse", e.target.value);
                          // Limpiar los campos que dejan de aplicar
                          if (e.target.value !== "SI") set("inicioProcesoTitulacion", "");
                          if (e.target.value === "SI") set("motivoNoTitulacion", "");
                        }} className={inp}>
                          <option value="">Seleccione…</option>
                          <option value="SI">Sí</option>
                          <option value="NO">No</option>
                          <option value="NO_SABE">No sabe</option>
                        </select>
                        {err("planeaTitularse") && <span className={errMsg}>{err("planeaTitularse")}</span>}
                      </label>

                      {muestraInicio && (
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          ¿Inició proceso de titulación?
                          <select value={txt(form, "inicioProcesoTitulacion")} onChange={(e) => {
                            set("inicioProcesoTitulacion", e.target.value);
                            if (e.target.value === "SI") set("motivoNoTitulacion", "");
                          }} className={inp}>
                            <option value="">Seleccione…</option>
                            <option value="SI">Sí</option>
                            <option value="NO">No</option>
                          </select>
                          {err("inicioProcesoTitulacion") && <span className={errMsg}>{err("inicioProcesoTitulacion")}</span>}
                        </label>
                      )}

                      {muestraMotivo && (
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Motivo de no titulación
                          <select value={txt(form, "motivoNoTitulacion")} onChange={(e) => set("motivoNoTitulacion", e.target.value)} className={inp}>
                            <option value="">Seleccione…</option>
                            {[
                              ["LABORAL", "Laboral"], ["ECONOMICO", "Económico"], ["PERSONAL", "Personal"],
                              ["EN_PROCESO", "En proceso"], ["OTRO", "Otro"],
                            ].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                          </select>
                          {err("motivoNoTitulacion") && <span className={errMsg}>{err("motivoNoTitulacion")}</span>}
                        </label>
                      )}
                    </div>
                  </section>
                )}

                {/* Ficha laboral */}
                <section>
                  <h3 className="text-[11px] font-black uppercase tracking-widest text-emerald-800 dark:text-emerald-400 mb-3">
                    Ficha laboral y contacto
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Estado laboral
                      <select value={txt(form, "estadoLaboral")} onChange={(e) => set("estadoLaboral", e.target.value)} className={inp}>
                        <option value="EMPLEADO">Empleado</option>
                        <option value="DESEMPLEADO">Desempleado</option>
                        <option value="INDEPENDIENTE">Independiente</option>
                      </select>
                    </label>

                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Sector donde trabaja
                      <select value={txt(form, "sectorTrabajo")} onChange={(e) => set("sectorTrabajo", e.target.value)} className={inp}>
                        <option value="">Sin especificar</option>
                        {Object.entries(ETIQUETA_SECTOR).filter(([k]) => k).map(([k, v]) => (
                          <option key={k} value={k}>{v}</option>
                        ))}
                      </select>
                    </label>

                    {form.sectorTrabajo === "OTRO" && (
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 sm:col-span-2">
                        Especifique el sector *
                        <input value={txt(form, "sectorTrabajoOtro")} onChange={(e) => set("sectorTrabajoOtro", e.target.value)} className={inp} placeholder="Ej. Gobierno municipal, consultora…" />
                        {err("sectorTrabajoOtro") && <span className={errMsg}>{err("sectorTrabajoOtro")}</span>}
                      </label>
                    )}

                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Trabaja en el área de Estadística
                      <select value={form.trabajaEnEstadistica ? "SI" : "NO"}
                        onChange={(e) => set("trabajaEnEstadistica", e.target.value === "SI")} className={inp}>
                        <option value="NO">No</option>
                        <option value="SI">Sí</option>
                      </select>
                    </label>

                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Ocupación / cargo
                      <input value={txt(form, "ocupacionCargo")} onChange={(e) => set("ocupacionCargo", e.target.value)} className={inp} />
                    </label>

                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Ciudad / región (o país)
                      <input value={txt(form, "ciudadRegionTrabajo")} onChange={(e) => set("ciudadRegionTrabajo", e.target.value)} className={inp} placeholder="Ej. La Paz, Bolivia" />
                    </label>

                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Correo electrónico
                      <input type="email" value={txt(form, "correoElectronico")} onChange={(e) => set("correoElectronico", e.target.value)} className={inp} />
                      {err("correoElectronico") && <span className={errMsg}>{err("correoElectronico")}</span>}
                    </label>

                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Teléfono
                      <input value={txt(form, "telefono")} onChange={(e) => set("telefono", e.target.value)} className={inp} />
                    </label>

                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Tiempo de inserción laboral (meses)
                      <input type="number" min={0} value={txt(form, "tiempoInsercionLaboralMeses")} onChange={(e) => set("tiempoInsercionLaboralMeses", e.target.value)} className={inp} />
                    </label>

                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 sm:col-span-2">
                      Sugerencias y observaciones sobre la página (opcional)
                      <textarea rows={3} value={txt(form, "observaciones")} onChange={(e) => set("observaciones", e.target.value)} className={inp} />
                    </label>
                  </div>
                </section>
              </div>
            </div>

            {/* Pie */}
            <div className="sticky bottom-0 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-end gap-2 rounded-b-2xl">
              {(sectorOtroIncompleto || ciOcupada || faltaGenero) && (
                <p className="text-[11px] text-red-600 dark:text-red-400 mr-auto">
                  {ciOcupada
                    ? "La cédula ya está registrada."
                    : sectorOtroIncompleto
                      ? "Especifique cuál es el otro sector para poder guardar."
                      : "Debe seleccionar el género (Masculino o Femenino)."}
                </p>
              )}
              <button onClick={() => setModal("cerrado")} className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800">
                Cancelar
              </button>
              <button onClick={modal === "editar" ? pedirConfirmacion : guardar} disabled={guardarBloqueado}
                className="px-5 py-2 rounded-xl text-xs font-black bg-blue-900 hover:bg-blue-800 text-white disabled:opacity-40 disabled:cursor-not-allowed">
                {guardando ? "Guardando…" : modal === "nuevo" ? "Registrar persona" : "Guardar cambios"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal de eliminación (individual o masiva) ───────────────────────── */}
      {modal === "borrar" && (modoBorrado === "masivo" ? seleccionados.length > 0 : Boolean(editando)) && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <h2 className="font-black text-base text-slate-900 dark:text-white">
                {modoBorrado === "masivo"
                  ? `Eliminar ${seleccionados.length} registro(s)`
                  : "Eliminar registro"}
              </h2>
            </div>

            {modoBorrado === "masivo" ? (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                ¿Está seguro de eliminar los <b>{seleccionados.length}</b> registros seleccionados?
              </p>
            ) : (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                ¿Está seguro de eliminar a <b>{nombreCompleto(editando!)}</b> ({editando!.cedulaIdentidad})?
              </p>
            )}

            <div className="mt-3 bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>
                El registro se <b>eliminará definitivamente de la base de datos</b> y la cédula volverá a quedar disponible. El motivo quedará guardado en la auditoría.
              </span>
            </div>

            <label className="block mt-4 text-xs font-bold text-slate-700 dark:text-slate-300">
              Motivo de eliminación *
              <textarea
                rows={3}
                maxLength={500}
                value={motivoBaja}
                onChange={(e) => setMotivoBaja(e.target.value)}
                placeholder="Ej. Error de importación, registro duplicado…"
                className={inp}
              />
              <span className="mt-1 block text-[11px] font-normal text-slate-500 dark:text-slate-400">
                Obligatorio (mínimo 3 caracteres). Se guardará en el historial de auditoría.
              </span>
            </label>

            {msg && <div className="mt-3 text-xs bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 rounded-lg px-3 py-2">{msg.texto}</div>}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModal("cerrado")}
                className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={eliminar}
                disabled={guardando || motivoBaja.trim().length < 3}
                className="px-4 py-2 rounded-xl text-xs font-black bg-red-700 hover:bg-red-800 text-white disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {guardando ? "Procesando…" : "Sí, eliminar"}
              </button>
            </div>
          </div>
        </div>
      )}
      {exportError && (
        <div className="fixed bottom-6 right-6 z-[150] max-w-sm rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950 px-4 py-3 text-sm text-red-900 dark:text-red-200 shadow-lg">
          <b className="block font-bold">No se pudo descargar</b>
          {exportError}
          <button
            type="button"
            onClick={() => setExportError(null)}
            className="mt-2 block text-xs font-bold underline"
          >
            Cerrar
          </button>
        </div>
      )}

      <ExportModal
        isOpen={exportModal.open}
        onClose={() => setExportModal((m) => ({ ...m, open: false }))}
        onConfirm={confirmExport}
        title={
          tipo === "TITULADO"
            ? "titulados"
            : tipo === "EGRESADO"
              ? "egresados"
              : "titulados y egresados"
        }
        formato={exportModal.formato}
        params={exportModal.params}
        aviso="La descarga se realiza mediante un enlace seguro que caduca en 5 minutos y solo puede usarse desde esta sesión."
      />
    </>
  );
}

const inp =
  "mt-1 w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-60";
const errMsg = "block mt-1 text-[11px] font-bold text-red-600 dark:text-red-400";