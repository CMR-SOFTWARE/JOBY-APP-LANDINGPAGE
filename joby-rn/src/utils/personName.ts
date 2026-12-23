const CONNECTORS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e']);

/** Prolija un nombre cargado a mano: "del valle , Elio" pasa a "Del Valle, Elio". Respeta las mayúsculas ya escritas. */
export function tidyName(value?: string | null): string {
  return (value ?? '')
    .replace(/\s+/g, ' ')
    .replace(/\s+,/g, ',')
    .trim()
    .split(' ')
    .map((word, i) => (i > 0 && CONNECTORS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ');
}
