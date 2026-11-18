/**
 * Identitat de l'app. L'únic lloc on hi ha el nom, el domini i els contactes:
 * la resta del codi ho llegeix d'aquí.
 */
export const LLOC = {
  nom: "Bitàcola",
  domini: "bitacola.aulaia.cat",
  correuContacte: "hola@aulaia.cat",
  paraigua: { nom: "aulaia.cat", url: "https://www.aulaia.cat" },
  alta: "https://www.aulaia.cat/alta?app=bitacola",
} as const;

/** URL pública sense barra final. Es llegeix en cada crida, no en compilar. */
export function urlLloc(): string {
  return (process.env.SITE_URL ?? "http://localhost:3311").replace(/\/$/, "");
}

export type Idioma = "ca" | "es";
export const IDIOMES: readonly Idioma[] = ["ca", "es"] as const;
export const IDIOMA_DEFECTE: Idioma = "ca";

/** Versió del text de benvinguda. Si canvia el que s'explica a l'alumne, es puja i es torna a demanar. */
// v2 (17-11-2026): Bitàcola serveix per a qualsevol treball; la coordinació només veu els TR.
export const VERSIO_BENVINGUDA = "2026-11.v2";
