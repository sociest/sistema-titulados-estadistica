"use client";

import { useRef, useState } from "react";
import {
  Bold,
  Italic,
  Heading2,
  List,
  ListOrdered,
  Quote,
  Link2,
  Eye,
  Pencil,
  Columns2,
  X,
} from "lucide-react";
import ContenidoNoticia from "@/components/ContenidoNoticia";

interface EditorNoticiaProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}

type Modo = "escribir" | "dividido" | "vista_previa";

export default function EditorNoticia({
  value,
  onChange,
  placeholder = "Contenido de la noticia o convocatoria...",
}: EditorNoticiaProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [modo, setModo] = useState<Modo>("dividido");
  const [mostrarEnlace, setMostrarEnlace] = useState(false);
  const [enlaceUrl, setEnlaceUrl] = useState("");
  const [enlaceTexto, setEnlaceTexto] = useState("");

  const aplicarEnvoltorio = (antes: string, despues: string, placeholderTexto: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${antes}${placeholderTexto}${despues}`);
      return;
    }
    const inicio = el.selectionStart ?? value.length;
    const fin = el.selectionEnd ?? value.length;
    const seleccionado = value.slice(inicio, fin) || placeholderTexto;
    const nuevo = value.slice(0, inicio) + antes + seleccionado + despues + value.slice(fin);
    onChange(nuevo);
    requestAnimationFrame(() => {
      el.focus();
      const posInicio = inicio + antes.length;
      el.setSelectionRange(posInicio, posInicio + seleccionado.length);
    });
  };

  const aplicarPrefijoLinea = (prefijo: string, placeholderTexto: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${value && !value.endsWith("\n") ? "\n" : ""}${prefijo}${placeholderTexto}`);
      return;
    }
    const inicio = el.selectionStart ?? value.length;
    const fin = el.selectionEnd ?? value.length;
    const seleccionado = value.slice(inicio, fin);

    if (seleccionado.trim()) {
      const lineasPrefijadas = seleccionado
        .split("\n")
        .map((l, idx) => {
          const p = prefijo === "1. " ? `${idx + 1}. ` : prefijo;
          return l.trim() ? `${p}${l}` : l;
        })
        .join("\n");
      const nuevo = value.slice(0, inicio) + lineasPrefijadas + value.slice(fin);
      onChange(nuevo);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(inicio, inicio + lineasPrefijadas.length);
      });
      return;
    }

    const saltoPrevio = inicio > 0 && value[inicio - 1] !== "\n" ? "\n" : "";
    const insercion = `${saltoPrevio}${prefijo}${placeholderTexto}`;
    const nuevo = value.slice(0, inicio) + insercion + value.slice(fin);
    onChange(nuevo);
    requestAnimationFrame(() => {
      el.focus();
      const posTexto = inicio + saltoPrevio.length + prefijo.length;
      el.setSelectionRange(posTexto, posTexto + placeholderTexto.length);
    });
  };

  const insertarEnlace = () => {
    const urlLimpia = enlaceUrl.trim();
    if (!urlLimpia) return;
    const urlFinal = /^https?:\/\//i.test(urlLimpia) ? urlLimpia : `https://${urlLimpia}`;
    const textoLimpio = enlaceTexto.trim();
    const fragmento = textoLimpio ? `[${textoLimpio}](${urlFinal})` : urlFinal;

    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${value && !/\s$/.test(value) ? " " : ""}${fragmento}`);
    } else {
      const inicio = el.selectionStart ?? value.length;
      const fin = el.selectionEnd ?? value.length;
      const nuevo = value.slice(0, inicio) + fragmento + value.slice(fin);
      onChange(nuevo);
      requestAnimationFrame(() => {
        el.focus();
        const pos = inicio + fragmento.length;
        el.setSelectionRange(pos, pos);
      });
    }
    setEnlaceUrl("");
    setEnlaceTexto("");
    setMostrarEnlace(false);
  };

  const btnTool =
    "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700 transition";
  const btnModo = (activo: boolean) =>
    `inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
      activo
        ? "bg-blue-900 text-white dark:bg-blue-700"
        : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700"
    }`;

  return (
    <div className="mt-1 border border-slate-300 dark:border-slate-600 rounded-xl overflow-hidden bg-white dark:bg-slate-800">
      {/* Barra superior estilo Word */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => aplicarEnvoltorio("**", "**", "texto en negrita")}
            className={btnTool}
            title="Negrita"
            aria-label="Negrita"
            disabled={modo === "vista_previa"}
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => aplicarEnvoltorio("*", "*", "texto en cursiva")}
            className={btnTool}
            title="Cursiva"
            aria-label="Cursiva"
            disabled={modo === "vista_previa"}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => aplicarPrefijoLinea("## ", "Subtítulo")}
            className={btnTool}
            title="Subtítulo"
            aria-label="Subtítulo"
            disabled={modo === "vista_previa"}
          >
            <Heading2 className="w-3.5 h-3.5" />
          </button>
          <span className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-0.5" />
          <button
            type="button"
            onClick={() => aplicarPrefijoLinea("- ", "Elemento de lista")}
            className={btnTool}
            title="Lista con viñetas"
            aria-label="Lista con viñetas"
            disabled={modo === "vista_previa"}
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => aplicarPrefijoLinea("1. ", "Elemento numerado")}
            className={btnTool}
            title="Lista numerada"
            aria-label="Lista numerada"
            disabled={modo === "vista_previa"}
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => aplicarPrefijoLinea("> ", "Texto destacado o cita")}
            className={btnTool}
            title="Cita o nota destacada"
            aria-label="Cita o nota destacada"
            disabled={modo === "vista_previa"}
          >
            <Quote className="w-3.5 h-3.5" />
          </button>
          <span className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-0.5" />
          <button
            type="button"
            onClick={() => setMostrarEnlace((v) => !v)}
            className={`${btnTool} ${mostrarEnlace ? "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-300" : ""}`}
            title="Insertar enlace URL"
            aria-label="Insertar enlace URL"
            disabled={modo === "vista_previa"}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Enlace</span>
          </button>
        </div>

        {/* Selector de modo */}
        <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-lg">
          <button type="button" onClick={() => setModo("escribir")} className={btnModo(modo === "escribir")}>
            <Pencil className="w-3 h-3" /> Escribir
          </button>
          <button type="button" onClick={() => setModo("dividido")} className={btnModo(modo === "dividido")}>
            <Columns2 className="w-3 h-3" /> Dividido
          </button>
          <button type="button" onClick={() => setModo("vista_previa")} className={btnModo(modo === "vista_previa")}>
            <Eye className="w-3 h-3" /> Vista previa
          </button>
        </div>
      </div>

      {/* Panel rápido para insertar enlace */}
      {mostrarEnlace && modo !== "vista_previa" && (
        <div className="px-3 py-2.5 bg-blue-50/80 dark:bg-blue-950/40 border-b border-blue-200 dark:border-blue-900 flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={enlaceUrl}
            onChange={(e) => setEnlaceUrl(e.target.value)}
            placeholder="https://ejemplo.umsa.bo/convocatoria"
            className="flex-1 min-w-[200px] border border-slate-300 dark:border-slate-600 rounded-lg px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <input
            type="text"
            value={enlaceTexto}
            onChange={(e) => setEnlaceTexto(e.target.value)}
            placeholder="Texto opcional (vacío = muestra la URL)"
            className="flex-1 min-w-[180px] border border-slate-300 dark:border-slate-600 rounded-lg px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="button"
            onClick={insertarEnlace}
            disabled={!enlaceUrl.trim()}
            className="px-3 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold disabled:opacity-40"
          >
            Insertar
          </button>
          <button
            type="button"
            onClick={() => setMostrarEnlace(false)}
            className="p-1 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
            aria-label="Cerrar panel de enlace"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Área de edición / previsualización */}
      <div className={modo === "dividido" ? "grid lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-700" : ""}>
        {modo !== "vista_previa" && (
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            rows={9}
            placeholder={placeholder}
            className="w-full px-3.5 py-3 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none resize-y min-h-[220px] font-normal leading-relaxed"
          />
        )}

        {modo !== "escribir" && (
          <div className="px-4 py-3 bg-slate-50/60 dark:bg-slate-900/40 min-h-[220px] max-h-[420px] overflow-y-auto">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">
              Vista previa en la publicación
            </p>
            {value.trim() ? (
              <ContenidoNoticia contenido={value} />
            ) : (
              <p className="text-xs italic text-slate-400">
                Escriba en el editor para previsualizar el formato y los enlaces…
              </p>
            )}
          </div>
        )}
      </div>

      <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap justify-between gap-2">
        <span>Las URLs escritas directamente (https://...) se muestran y enlazan automáticamente.</span>
        <span>{value.length} caracteres</span>
      </div>
    </div>
  );
}
