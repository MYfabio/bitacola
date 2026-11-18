import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { VERSIO_BENVINGUDA } from "@/config/lloc";
import { pool } from "@/lib/db/client";
import { teAcceptacio } from "@/lib/db/registre";
import type { TreballAmbGrup } from "@/lib/db/treballs";
import { treballsPropis } from "@/lib/serveis/alumne";
import { requerirRol, type Sessio } from "./sessio";

/**
 * Galeta amb el treball que l'alumne té obert quan en té més d'un (el TR i un
 * projecte, per exemple). Només és una preferència de vista: cada formulari
 * envia el seu treball i el servidor comprova que és de l'alumne.
 */
export const GALETA_TREBALL = "bitacola_treball";

/**
 * Sessió d'alumne amb la benvinguda acceptada. La primera vegada (i cada cop
 * que canvia el text) passa per /alumne/benvinguda: abans de res ha de saber
 * quina carpeta llegeix Bitàcola i qui ho veu. A la demo no es demana: no s'hi pot escriure.
 *
 * Retorna tots els treballs del curs i el que té obert (el triat, si és seu;
 * si no, el primer).
 */
export async function requerirAlumne(): Promise<{ sessio: Sessio; treballs: TreballAmbGrup[]; treball: TreballAmbGrup | null }> {
  const sessio = await requerirRol("alumne");
  if (!sessio.centre.es_demo && !(await teAcceptacio(pool(), sessio.usuari.id, VERSIO_BENVINGUDA))) redirect("/alumne/benvinguda");
  const treballs = await treballsPropis(pool(), sessio);
  const triat = Number((await cookies()).get(GALETA_TREBALL)?.value);
  return { sessio, treballs, treball: treballs.find((t) => t.id === triat) ?? treballs[0] ?? null };
}

/** Nom amb què l'alumne reconeix cada treball: el seu títol o, si no en té, el de la tasca. */
export function nomDelTreball(t: Pick<TreballAmbGrup, "titol" | "grup_nom">, perDefecte: string): string {
  return t.titol || t.grup_nom || perDefecte;
}
