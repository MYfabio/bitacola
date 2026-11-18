/**
 * i18n ca/es sense dependències. Els textos viuen a missatges/ca.json i
 * missatges/es.json amb les mateixes claus (tests/i18n.test.ts ho comprova).
 * Cap text de la interfície s'escriu a mà als components.
 */
import { IDIOMA_DEFECTE, IDIOMES, type Idioma } from "@/config/lloc";
import ca from "@/missatges/ca.json";
import es from "@/missatges/es.json";

export type { Idioma };
export { IDIOMA_DEFECTE, IDIOMES };

export const GALETA_IDIOMA = "bitacola_idioma";
export const NOMS_IDIOMA: Record<Idioma, string> = { ca: "Català", es: "Castellano" };

export type Clau = keyof typeof ca;
export type Params = Record<string, string | number>;
export type T = (clau: Clau, params?: Params) => string;

const DICCIONARIS: Record<Idioma, Record<string, string>> = { ca, es };

export function esIdioma(v: unknown): v is Idioma {
  return v === "ca" || v === "es";
}

export function locale(idioma: Idioma): string {
  return idioma === "es" ? "es-ES" : "ca-ES";
}

function interpola(plantilla: string, params?: Params): string {
  if (!params) return plantilla;
  return plantilla.replace(/\{(\w+)\}/g, (tot, clau: string) => {
    const v = params[clau];
    return v === undefined || v === null ? tot : String(v);
  });
}

export function tradueix(idioma: Idioma, clau: Clau, params?: Params): string {
  const text = DICCIONARIS[idioma][clau] ?? DICCIONARIS.ca[clau] ?? clau;
  return interpola(text, params);
}

export function creaT(idioma: Idioma): T {
  return (clau, params) => tradueix(idioma, clau, params);
}

const FUS = "Europe/Madrid";

export function formatData(idioma: Idioma, iso: string | Date, opcions: Intl.DateTimeFormatOptions = { dateStyle: "medium" }): string {
  // Una data sense hora (YYYY-MM-DD) es pinta tal qual, sense moure-la de fus.
  const nomesData = typeof iso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(iso);
  const d = typeof iso === "string" ? new Date(nomesData ? `${iso}T12:00:00Z` : iso) : iso;
  return new Intl.DateTimeFormat(locale(idioma), { timeZone: nomesData ? "UTC" : FUS, ...opcions }).format(d);
}

export function formatDataHora(idioma: Idioma, iso: string | Date): string {
  return formatData(idioma, iso, { dateStyle: "medium", timeStyle: "short" });
}

export function formatNombre(idioma: Idioma, n: number): string {
  // Sempre amb separador de milers (6.200): en castellà Intl no l'hi posa fins a 10.000.
  return new Intl.NumberFormat(locale(idioma), { useGrouping: "always" }).format(n);
}

/** Temps relatiu curt: «avui», «ahir», «fa 3 dies», «fa 2 setmanes». */
export function fa(idioma: Idioma, iso: string | Date, ara: Date = new Date()): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const dies = Math.floor((ara.getTime() - d.getTime()) / 86400000);
  const rtf = new Intl.RelativeTimeFormat(locale(idioma), { numeric: "auto" });
  if (dies < 14) return rtf.format(-Math.max(0, dies), "day");
  if (dies < 60) return rtf.format(-Math.floor(dies / 7), "week");
  return rtf.format(-Math.floor(dies / 30), "month");
}

/** Dies naturals que falten fins a una data (negatiu si ja ha passat). */
export function diesFins(dataIso: string, ara: Date = new Date()): number {
  const avui = new Date(new Intl.DateTimeFormat("en-CA", { timeZone: FUS }).format(ara) + "T00:00:00Z");
  return Math.round((new Date(`${dataIso}T00:00:00Z`).getTime() - avui.getTime()) / 86400000);
}

/** Data d'avui (YYYY-MM-DD) a l'hora de Catalunya. */
export function avuiIso(ara: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUS }).format(ara);
}
