"use server";
import { revalidatePath } from "next/cache";
import { ErrorPermis } from "@/lib/auth/permisos";
import { requerirSessio } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { actualitzaTerminiDocents } from "@/lib/informes/agenda";
import { ErrorValidacio } from "@/lib/serveis/alumne";
import { respon, type EntradaRespostes } from "@/lib/serveis/informes";

export type ErrorResposta = "permis" | "demo" | "validacio" | "buida" | "tancada";

/** El docent envia (o canvia) les seves respostes. */
export async function respondreAccio(entrada: EntradaRespostes): Promise<{ ok: true } | { ok: false; error: ErrorResposta }> {
  const sessio = await requerirSessio();
  try {
    await respon(pool(), sessio, entrada);
  } catch (e) {
    if (e instanceof ErrorPermis) return { ok: false, error: e.codi };
    if (e instanceof ErrorValidacio) return { ok: false, error: e.camps.includes("buida") ? "buida" : e.camps.includes("tancada") ? "tancada" : "validacio" };
    throw e;
  }
  // Qui ja ha respost surt del recordatori de l'agenda.
  await actualitzaTerminiDocents(pool(), sessio.centre.id, entrada.peticio_id);
  revalidatePath("/informes");
  return { ok: true };
}
