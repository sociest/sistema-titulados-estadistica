"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HelpCircle, Info } from "lucide-react";

interface InfoTooltipProps {
  content: React.ReactNode;
  title?: string;
  icon?: "info" | "help";
  align?: "left" | "center" | "right";
  side?: "top" | "bottom";
  className?: string;
  label?: string;
}

/**
 * Botón auxiliar accesible (`i` o `?`) con popover al pasar el cursor, enfocar
 * con teclado o tocar en dispositivos móviles. Se oculta automáticamente al imprimir (`no-print`).
 */
export default function InfoTooltip({
  content,
  title,
  icon = "info",
  align = "center",
  side = "top",
  className = "",
  label,
}: InfoTooltipProps) {
  const [abierto, setAbierto] = useState(false);
  const [fijado, setFijado] = useState(false);
  const [tooltipPos, setTooltipPos] = useState({ top: 0, left: 0, above: false });
  const contenedorRef = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();

  const updateTooltipPosition = () => {
    if (!contenedorRef.current) return;
    const rect = contenedorRef.current.getBoundingClientRect();
    const tooltipWidth = Math.min(288, window.innerWidth - 32);
    const gap = 8;

    const above = side === "top" && rect.top >= 120;
    const top = above ? rect.top - gap : rect.bottom + gap;
    let left =
      align === "left"
        ? rect.left
        : align === "right"
          ? rect.right - tooltipWidth
          : rect.left + rect.width / 2 - tooltipWidth / 2;

    left = Math.max(16, Math.min(left, window.innerWidth - tooltipWidth - 16));

    setTooltipPos({ top, left, above });
  };

  useEffect(() => {
    if (!abierto) return;
    updateTooltipPosition();
    window.addEventListener("scroll", updateTooltipPosition, true);
    window.addEventListener("resize", updateTooltipPosition);
    return () => {
      window.removeEventListener("scroll", updateTooltipPosition, true);
      window.removeEventListener("resize", updateTooltipPosition);
    };
  }, [abierto, side, align]);

  useEffect(() => {
    if (!abierto) return;
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAbierto(false);
        setFijado(false);
      }
    };
    const alClickFuera = (e: MouseEvent | TouchEvent) => {
      if (contenedorRef.current && !contenedorRef.current.contains(e.target as Node)) {
        setAbierto(false);
        setFijado(false);
      }
    };
    document.addEventListener("keydown", alTecla);
    document.addEventListener("mousedown", alClickFuera);
    document.addEventListener("touchstart", alClickFuera);
    return () => {
      document.removeEventListener("keydown", alTecla);
      document.removeEventListener("mousedown", alClickFuera);
      document.removeEventListener("touchstart", alClickFuera);
    };
  }, [abierto]);

  const Icono = icon === "help" ? HelpCircle : Info;

  return (
    <span
      ref={contenedorRef}
      className={`no-print relative inline-flex items-center align-middle ${className}`}
      onMouseEnter={() => setAbierto(true)}
      onMouseLeave={() => {
        if (!fijado) setAbierto(false);
      }}
    >
      <button
        type="button"
        aria-label={label || title || "Información adicional"}
        aria-expanded={abierto}
        aria-describedby={abierto ? tooltipId : undefined}
        onFocus={() => setAbierto(true)}
        onBlur={() => {
          if (!fijado) setAbierto(false);
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setFijado((prev) => {
            const next = !prev;
            setAbierto(next);
            return next;
          });
        }}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-slate-300/90 bg-slate-100/90 text-slate-600 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-blue-400 dark:hover:bg-slate-700 dark:hover:text-blue-300"
      >
        <Icono className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {abierto &&
        typeof document !== "undefined" &&
        createPortal(
          <span
            id={tooltipId}
            role="tooltip"
            className={`fixed z-[100] w-64 sm:w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-normal normal-case tracking-normal leading-relaxed text-slate-700 shadow-xl shadow-slate-900/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:shadow-black/40 ${
              tooltipPos.above ? "-translate-y-full" : ""
            }`}
            style={{ top: tooltipPos.top, left: tooltipPos.left }}
          >
            {title && (
              <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-blue-900 dark:text-blue-300">
                {title}
              </span>
            )}
            <span className="block">{content}</span>
          </span>,
          document.body
        )}
    </span>
  );
}
