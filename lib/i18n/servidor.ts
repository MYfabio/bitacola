import "server-only";
import { idiomaActual } from "@/lib/auth/sessio";
import type { Metadata } from "next";
import { creaT, type Clau, type Idioma, type T } from "./index";

/** Idioma i traductor de la petició actual, per a pàgines i accions de servidor. */
export async function i18n(): Promise<{ idioma: Idioma; t: T }> {
  const idioma = await idiomaActual();
  return { idioma, t: creaT(idioma) };
}

/** Títol de la pestanya en l'idioma de qui mira la pàgina: `export const generateMetadata = titolPagina("clau")`. */
export function titolPagina(clau: Clau, extra: Metadata = {}): () => Promise<Metadata> {
  return async () => ({ title: (await i18n()).t(clau), ...extra });
}
