import { ShieldCheck } from "lucide-react";
import InfoTooltip from "@/components/InfoTooltip";

export const AVISO_ESTADISTICO = {
  titulo: "Protección de datos y secreto estadístico",
  resumen: "Uso confidencial con fines académicos y estadísticos (Ley N° 1405).",
  detalle:
    "Conforme al Artículo 5 de la Ley N° 1405 de Estadísticas Oficiales, los datos que ingrese se publican únicamente de forma anonimizada y agregada, nunca de modo individual ni con fines administrativos, tributarios o judiciales. Como titular conserva sus derechos de acceso, corrección, copia y supresión desde su perfil.",
} as const;

export default function AvisoProteccionDatos({ className = "" }: { className?: string }) {
  return (
    <section
      className={`rounded-2xl border border-emerald-200/80 dark:border-emerald-900/70 bg-emerald-50/50 dark:bg-emerald-950/25 px-4 py-3 text-xs ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          <p className="text-emerald-950 dark:text-emerald-200 font-medium truncate sm:whitespace-normal">
            <strong className="font-bold">{AVISO_ESTADISTICO.titulo}:</strong>{" "}
            <span className="text-emerald-900/80 dark:text-emerald-200/80">
              {AVISO_ESTADISTICO.resumen}
            </span>
          </p>
        </div>
        <InfoTooltip
          title="Marco legal y derechos (Ley N° 1405)"
          align="right"
          side="bottom"
          content={AVISO_ESTADISTICO.detalle}
        />
      </div>
    </section>
  );
}
