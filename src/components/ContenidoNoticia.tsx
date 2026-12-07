import React, { Fragment } from "react";

const CLASE_ENLACE =
  "text-blue-700 dark:text-blue-400 underline decoration-blue-700/50 dark:decoration-blue-400/50 underline-offset-2 break-all hover:text-blue-900 dark:hover:text-blue-300 font-medium";

function esUrlSegura(url: string): boolean {
  return /^https?:\/\/\S+$/i.test(url.trim());
}

function normalizarHref(raw: string): string {
  const limpio = raw.trim();
  if (/^https?:\/\//i.test(limpio)) return limpio;
  if (/^www\./i.test(limpio)) return `https://${limpio}`;
  return limpio;
}

/** Separa puntuación final común (.,;:!?)) que no forma parte de la URL. */
function separarPuntuacionFinal(urlCruda: string): { url: string; resto: string } {
  let url = urlCruda;
  let resto = "";
  while (url.length > 0 && /[.,;:!?)]$/.test(url)) {
    const ultimo = url[url.length - 1]!;
    if (ultimo === ")") {
      const abre = (url.match(/\(/g) ?? []).length;
      const cierra = (url.match(/\)/g) ?? []).length;
      if (cierra <= abre) break;
    }
    resto = ultimo + resto;
    url = url.slice(0, -1);
  }
  return { url, resto };
}

/**
 * Renderiza texto en línea soportando:
 *  - Enlaces Markdown: [texto](https://...)
 *  - URLs en texto normal: https://..., http://..., www.... (muestra la URL y la hace clicable)
 *  - Negrita: **texto**
 *  - Cursiva: *texto*
 */
function renderInline(texto: string, prefijoKey: string): React.ReactNode[] {
  const patron =
    /(\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>()]+(?:\([^\s<>()]*\)[^\s<>()]*)*|www\.[^\s<>()]+|\*\*[^*\n]+?\*\*|\*[^*\n]+?\*)/gi;

  const nodos: React.ReactNode[] = [];
  let ultimo = 0;
  let idx = 0;
  let match: RegExpExecArray | null;

  while ((match = patron.exec(texto)) !== null) {
    if (match.index > ultimo) {
      nodos.push(texto.slice(ultimo, match.index));
    }

    const token = match[0];
    const key = `${prefijoKey}-${idx++}`;

    if (token.startsWith("[")) {
      const mLink = /^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/i.exec(token);
      if (mLink && esUrlSegura(mLink[2]!)) {
        nodos.push(
          <a
            key={key}
            href={mLink[2]!}
            target="_blank"
            rel="noopener noreferrer"
            className={CLASE_ENLACE}
          >
            {mLink[1]}
          </a>
        );
      } else {
        nodos.push(token);
      }
    } else if (/^(https?:\/\/|www\.)/i.test(token)) {
      const { url, resto } = separarPuntuacionFinal(token);
      const href = normalizarHref(url);
      if (url && esUrlSegura(href)) {
        nodos.push(
          <Fragment key={key}>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className={CLASE_ENLACE}
            >
              {url}
            </a>
            {resto}
          </Fragment>
        );
      } else {
        nodos.push(token);
      }
    } else if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      nodos.push(
        <strong key={key} className="font-bold text-slate-900 dark:text-white">
          {renderInline(token.slice(2, -2), `${key}-b`)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      nodos.push(
        <em key={key} className="italic">
          {renderInline(token.slice(1, -1), `${key}-i`)}
        </em>
      );
    } else {
      nodos.push(token);
    }

    ultimo = patron.lastIndex;
  }

  if (ultimo < texto.length) {
    nodos.push(texto.slice(ultimo));
  }

  return nodos;
}

/**
 * Convierte el texto enriquecido (Markdown ligero) a texto plano legible para resúmenes
 * y tarjetas públicas, preservando las direcciones URL.
 */
export function textoPlanoNoticia(cuerpo: string): string {
  return cuerpo
    .replace(/\r\n/g, "\n")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi, (_m, texto: string, url: string) =>
      texto.trim() === url.trim() ? url : `${texto} (${url})`
    )
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/^[-*]\s+/gm, "• ")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .trim();
}

export default function ContenidoNoticia({
  contenido,
  className = "",
}: {
  contenido: string;
  className?: string;
}) {
  const lineas = contenido.replace(/\r\n/g, "\n").split("\n");
  const bloques: React.ReactNode[] = [];
  let i = 0;

  while (i < lineas.length) {
    const linea = lineas[i]!;
    const limpia = linea.trim();

    if (limpia === "") {
      i++;
      continue;
    }

    // Subtítulos (## o ###)
    const mHeading = /^(#{1,3})\s+(.+)$/.exec(limpia);
    if (mHeading) {
      const nivel = mHeading[1]!.length;
      const texto = mHeading[2]!;
      if (nivel <= 2) {
        bloques.push(
          <h3
            key={`h-${i}`}
            className="text-lg font-extrabold text-[#0f2d52] dark:text-blue-200 pt-2"
          >
            {renderInline(texto, `h-${i}`)}
          </h3>
        );
      } else {
        bloques.push(
          <h4
            key={`h-${i}`}
            className="text-base font-bold text-slate-800 dark:text-slate-100 pt-1"
          >
            {renderInline(texto, `h-${i}`)}
          </h4>
        );
      }
      i++;
      continue;
    }

    // Cita (> ...)
    if (limpia.startsWith(">")) {
      const citaLineas: string[] = [];
      const inicio = i;
      while (i < lineas.length && lineas[i]!.trim().startsWith(">")) {
        citaLineas.push(lineas[i]!.trim().replace(/^>\s?/, ""));
        i++;
      }
      bloques.push(
        <blockquote
          key={`q-${inicio}`}
          className="border-l-4 border-blue-700 dark:border-blue-400 bg-slate-50 dark:bg-slate-800/60 pl-4 pr-3 py-2.5 rounded-r-xl text-sm italic text-slate-700 dark:text-slate-200 space-y-1"
        >
          {citaLineas.map((cl, idx) => (
            <p key={idx}>{renderInline(cl, `q-${inicio}-${idx}`)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Lista con viñetas (- o *)
    if (/^[-*]\s+/.test(limpia)) {
      const items: string[] = [];
      const inicio = i;
      while (i < lineas.length && /^[-*]\s+/.test(lineas[i]!.trim())) {
        items.push(lineas[i]!.trim().replace(/^[-*]\s+/, ""));
        i++;
      }
      bloques.push(
        <ul
          key={`ul-${inicio}`}
          className="list-disc pl-6 space-y-1.5 text-[15px] leading-relaxed text-slate-600 dark:text-slate-300"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ul-${inicio}-${idx}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Lista numerada (1. ...)
    if (/^\d+\.\s+/.test(limpia)) {
      const items: string[] = [];
      const inicio = i;
      while (i < lineas.length && /^\d+\.\s+/.test(lineas[i]!.trim())) {
        items.push(lineas[i]!.trim().replace(/^\d+\.\s+/, ""));
        i++;
      }
      bloques.push(
        <ol
          key={`ol-${inicio}`}
          className="list-decimal pl-6 space-y-1.5 text-[15px] leading-relaxed text-slate-600 dark:text-slate-300"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ol-${inicio}-${idx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Párrafo normal (agrupa líneas consecutivas no vacías que no inicien otro bloque)
    const parrafoLineas: string[] = [];
    const inicio = i;
    while (i < lineas.length) {
      const actual = lineas[i]!.trim();
      if (
        actual === "" ||
        /^#{1,3}\s+/.test(actual) ||
        actual.startsWith(">") ||
        /^[-*]\s+/.test(actual) ||
        /^\d+\.\s+/.test(actual)
      ) {
        break;
      }
      parrafoLineas.push(actual);
      i++;
    }

    bloques.push(
      <p
        key={`p-${inicio}`}
        className="text-[15px] leading-relaxed text-slate-600 dark:text-slate-300"
      >
        {parrafoLineas.map((pl, idx) => (
          <Fragment key={idx}>
            {idx > 0 && <br />}
            {renderInline(pl, `p-${inicio}-${idx}`)}
          </Fragment>
        ))}
      </p>
    );
  }

  return <div className={`space-y-4 ${className}`}>{bloques}</div>;
}
