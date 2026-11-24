/**
 * Com s'entén el que algú escriu al cercador. Mòdul pur (tests/cerca.test.ts):
 * sense accents ni majúscules, totes les paraules han de sortir, i una data
 * escrita («12/11/2026», «12/11», «2026-11-12») es llegeix com a data.
 */

export const LIMITS_CERCA = { consulta: 120, paraules: 8 } as const;

/** Minúscules, sense accents ni signes; la ela geminada es llegeix «ll». */
export function normalitza(text: string): string {
  return text
    .normalize("NFD").replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/l[·.]l/g, "ll")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export interface DiaCercat {
  /** null si s'ha escrit sense any («12/11»): val qualsevol any. */
  any: number | null;
  mes: number;
  dia: number;
}

export interface Consulta {
  /** Paraules ja normalitzades. Han de sortir totes. */
  paraules: string[];
  dia: DiaCercat | null;
}

const RE_ISO = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/;
const RE_DIA = /\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?\b/;

function diaValid(dia: number, mes: number): boolean {
  return mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31;
}

export function interpretaConsulta(text: string): Consulta {
  let resta = text.slice(0, LIMITS_CERCA.consulta);
  let dia: DiaCercat | null = null;
  const iso = RE_ISO.exec(resta);
  if (iso && diaValid(Number(iso[3]), Number(iso[2]))) {
    dia = { any: Number(iso[1]), mes: Number(iso[2]), dia: Number(iso[3]) };
    resta = resta.replace(iso[0], " ");
  } else {
    const m = RE_DIA.exec(resta);
    if (m && diaValid(Number(m[1]), Number(m[2]))) {
      const any = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : null;
      dia = { any, mes: Number(m[2]), dia: Number(m[1]) };
      resta = resta.replace(m[0], " ");
    }
  }
  const paraules = Array.from(new Set(normalitza(resta).split(" ").filter((p) => p.length >= 2))).slice(0, LIMITS_CERCA.paraules);
  return { paraules, dia };
}

export function consultaBuida(c: Consulta): boolean {
  return c.paraules.length === 0 && c.dia === null;
}

/** Totes les paraules surten al text (que es normalitza aquí). Sense paraules, sempre és cert. */
export function conteTotes(text: string, paraules: readonly string[]): boolean {
  if (paraules.length === 0) return true;
  const net = normalitza(text);
  return paraules.every((p) => net.includes(p));
}

/** `data` en format YYYY-MM-DD. */
export function esDelDia(data: string, d: DiaCercat | null): boolean {
  if (!d) return true;
  const [any, mes, dia] = data.split("-").map(Number);
  return mes === d.mes && dia === d.dia && (d.any === null || any === d.any);
}

/** `data`, `des` i `fins` en format YYYY-MM-DD; els extrems hi entren. */
export function dinsDelPeriode(data: string, des: string | null, fins: string | null): boolean {
  return (!des || data >= des) && (!fins || data <= fins);
}

/**
 * El primer text que conté alguna de les paraules, retallat: és el que es mostra
 * a la llista per saber per què ha sortit un resultat.
 */
export function fragment(textos: readonly string[], paraules: readonly string[], max = 220): string | null {
  if (paraules.length === 0) return null;
  for (const text of textos) {
    const net = normalitza(text);
    if (paraules.some((p) => net.includes(p))) return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
  }
  return null;
}
