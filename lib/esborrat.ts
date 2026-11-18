/**
 * Regla d'esborrat automàtic (mòdul pur, amb tests).
 *
 * Un curs «2026-2027» es considera tancat el 31 d'agost del 2027. Els
 * documents i les anàlisis d'aquell curs s'esborren quan han passat els mesos
 * que ha fixat el centre (`termini_esborrat_mesos`, 12 per defecte).
 */

/** Data de tancament d'un curs (YYYY-MM-DD) o null si el curs no té el format 2026-2027. */
export function dataFiCurs(curs: string): string | null {
  const m = /^(\d{4})-(\d{4})$/.exec(curs);
  if (!m || Number(m[2]) !== Number(m[1]) + 1) return null;
  return `${m[2]}-08-31`;
}

/** Primer dia en què ja es pot esborrar el curs: el tancament més el termini, en mesos. */
export function dataEsborrat(curs: string, mesos: number): string | null {
  const fi = dataFiCurs(curs);
  if (!fi || !Number.isInteger(mesos) || mesos < 1) return null;
  const [any, mes] = fi.split("-").map(Number) as [number, number];
  const total = mes - 1 + mesos;
  const anyFinal = any + Math.floor(total / 12);
  const mesFinal = (total % 12) + 1;
  // Últim dia d'aquell mes (el 31 d'agost més 6 mesos és el 28 o 29 de febrer).
  const ultim = new Date(Date.UTC(anyFinal, mesFinal, 0)).getUTCDate();
  return `${anyFinal}-${String(mesFinal).padStart(2, "0")}-${String(Math.min(31, ultim)).padStart(2, "0")}`;
}

/** Ja ha arribat el dia d'esborrar aquest curs? */
export function calEsborrar(curs: string, mesos: number, avui: string): boolean {
  const data = dataEsborrat(curs, mesos);
  return data !== null && avui >= data;
}
