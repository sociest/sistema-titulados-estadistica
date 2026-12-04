/**
 * Nombre de una persona: tres campos separados.
 *
 * Desde la migración 0015 `personas` guarda `ap_paterno`, `ap_materno` y `nombre`
 * (nombres de pila) por separado. Este módulo es el ÚNICO lugar donde se compone el
 * nombre visible y donde se parte un nombre legado, para que el listado, la búsqueda,
 * la exportación, los PDF, los correos y los portales muestren siempre el mismo texto.
 *
 * Formato visible (el histórico del sistema): apellidos primero, luego nombres.
 *   apPaterno + " " + apMaterno + " " + nombre   (omitiendo partes vacías)
 */

export interface PartesNombre {
  apPaterno?: string | null;
  apMaterno?: string | null;
  nombre?: string | null;
}

/** Limpia una parte: sin espacios al inicio/fin ni espacios dobles. */
export function limpiarParteNombre(valor: unknown): string {
  return String(valor ?? "")
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * Nombre completo para mostrar, buscar y ordenar.
 * Omite las partes vacías y nunca deja espacios dobles.
 */
export function nombreCompleto(p: PartesNombre): string {
  return [p.apPaterno, p.apMaterno, p.nombre]
    .map(limpiarParteNombre)
    .filter((parte) => parte !== "")
    .join(" ");
}

/**
 * Inicial para el círculo del listado: primera letra de la primera parte no vacía
 * (apellido paterno, luego materno, luego nombres).
 */
export function inicialPersona(p: PartesNombre): string {
  for (const parte of [p.apPaterno, p.apMaterno, p.nombre]) {
    const limpia = limpiarParteNombre(parte);
    if (limpia) return limpia.charAt(0).toLocaleUpperCase("es-BO");
  }
  return "?";
}

/** Cuenta las palabras de un texto (0 si está vacío). */
export function contarPalabrasNombre(valor: unknown): number {
  const limpio = limpiarParteNombre(valor);
  return limpio === "" ? 0 : limpio.split(" ").length;
}

export interface NombreDividido {
  apPaterno: string;
  apMaterno: string;
  nombre: string;
}

/**
 * Parte un nombre legado de una sola columna usando el orden real confirmado en la
 * base (migración 0015): NOMBRES + APELLIDO PATERNO + APELLIDO MATERNO.
 *
 *  1 palabra        → apPaterno (queda para revisión)
 *  2 palabras       → nombre, apPaterno
 *  3 palabras       → nombre, apPaterno, apMaterno
 *  4 a 7 palabras   → nombre (2 a 5), apPaterno, apMaterno
 *  más de 7 palabras→ misma regla posicional (el reporte de migración las marca)
 *
 * Se usa en la importación cuando el archivo trae la columna antigua de nombre
 * completo. Devuelve SIEMPRE las tres partes en MAYÚSCULAS.
 */
export function dividirNombreLegado(texto: string): NombreDividido {
  const limpio = limpiarParteNombre(texto).toLocaleUpperCase("es-BO");
  const tokens = limpio === "" ? [] : limpio.split(" ");
  const n = tokens.length;

  if (n === 0) return { apPaterno: "", apMaterno: "", nombre: "" };
  if (n === 1) return { apPaterno: tokens[0]!, apMaterno: "", nombre: "" };
  if (n === 2) {
    return { apPaterno: tokens[1]!, apMaterno: "", nombre: tokens[0]! };
  }
  if (n === 3) {
    return { apPaterno: tokens[1]!, apMaterno: tokens[2]!, nombre: tokens[0]! };
  }
  return {
    apPaterno: tokens[n - 2]!,
    apMaterno: tokens[n - 1]!,
    nombre: tokens.slice(0, n - 2).join(" "),
  };
}
