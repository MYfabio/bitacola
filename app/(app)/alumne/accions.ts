"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { GALETA_TREBALL } from "@/lib/auth/alumne";
import { ErrorPermis } from "@/lib/auth/permisos";
import { requerirRol } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { nomsPropersAlTreball } from "@/lib/db/usuaris";
import { CAMPS_DECLARACIO, esFase } from "@/lib/domini";
import type { PropostaSessio } from "@/lib/ia/esquemes";
import { ErrorIa, normalitzaSessio } from "@/lib/ia/servei";
import { acceptaBenvinguda, canviaFase, canviaTitol, creaSegell, desaDeclaracio, desaSessio, ErrorValidacio, treballsPropis, type EntradaSessio } from "@/lib/serveis/alumne";

/** Text d'un camp de formulari. */
function text(fd: FormData, clau: string): string {
  const v = fd.get(clau);
  return typeof v === "string" ? v : "";
}

/** Identificador del treball que envia el formulari (els serveis comproven que és de l'alumne). */
function treballDe(fd: FormData): number | null {
  const n = Number(text(fd, "treball_id"));
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Deixa obert el treball amb què l'alumne acaba de treballar, perquè en tornar
 * a la pàgina vegi el mateix. Només una preferència de vista (httpOnly, 180 dies).
 */
async function recordaTreball(id: number): Promise<void> {
  (await cookies()).set(GALETA_TREBALL, String(id), {
    // En producció sempre hi ha https (Railway); en local, http.
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 180 * 86400,
  });
}

const TORNADES = new Set(["/alumne", "/alumne/registre", "/alumne/lliurament"]);

/** Canvia el treball obert (quan l'alumne en té més d'un). Només accepta treballs seus del curs actiu. */
export async function triaTreballAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("alumne");
  const id = treballDe(fd);
  const tornar = TORNADES.has(text(fd, "tornar")) ? text(fd, "tornar") : "/alumne";
  if (id !== null && (await treballsPropis(pool(), sessio)).some((t) => t.id === id)) await recordaTreball(id);
  redirect(tornar);
}

export async function acceptaBenvingudaAccio(): Promise<void> {
  const sessio = await requerirRol("alumne");
  if (!sessio.centre.es_demo) await acceptaBenvinguda(pool(), sessio);
  redirect("/alumne");
}

export async function canviaFaseAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("alumne");
  const id = treballDe(fd);
  const fase = text(fd, "fase");
  if (id === null || !esFase(fase)) redirect("/alumne");
  try {
    await canviaFase(pool(), sessio, id, fase);
  } catch (e) {
    if (e instanceof ErrorPermis) redirect(`/alumne?avis=${e.codi}`);
    if (e instanceof ErrorValidacio) redirect("/alumne?avis=validacio");
    throw e;
  }
  await recordaTreball(id);
  revalidatePath("/alumne");
  redirect("/alumne?ok=fase");
}

export async function canviaTitolAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("alumne");
  const id = treballDe(fd);
  if (id === null) redirect("/alumne");
  try {
    await canviaTitol(pool(), sessio, id, text(fd, "titol"));
  } catch (e) {
    if (e instanceof ErrorPermis) redirect(`/alumne?avis=${e.codi}`);
    throw e;
  }
  await recordaTreball(id);
  revalidatePath("/alumne");
  redirect("/alumne?ok=titol");
}

export type ResultatEstructura =
  | { ok: true; proposta: PropostaSessio; segell: string; demo: boolean }
  | { ok: false; error: ErrorIa["codi"] | "permis" };

/**
 * A1: estructura el resum que l'alumne ha enganxat. Retorna una PROPOSTA que
 * ell revisa i confirma; aquí no es desa cap sessió.
 */
export async function estructuraResumAccio(treballId: number, resum: string): Promise<ResultatEstructura> {
  const sessio = await requerirRol("alumne");
  const db = pool();
  const treball = (await treballsPropis(db, sessio)).find((t) => t.id === treballId);
  if (!treball) return { ok: false, error: "permis" };
  try {
    const noms = await nomsPropersAlTreball(db, sessio.centre.id, treball.id);
    const { proposta, proveidor } = await normalitzaSessio(
      db, { centreId: sessio.centre.id, esDemo: sessio.centre.es_demo, usuariId: sessio.usuari.id, treballId: treball.id, tipus: treball.tipus, noms }, resum);
    return { ok: true, proposta, segell: creaSegell(resum, proposta.avisos, proposta.dades_personals), demo: proveidor === "demo" };
  } catch (e) {
    if (e instanceof ErrorIa) return { ok: false, error: e.codi };
    throw e;
  }
}

export type ResultatDesa = { ok: true } | { ok: false; error: "demo" | "permis" | "validacio"; camps?: string[] };

/** Desa la sessió que l'alumne ha revisat i confirmat. */
export async function desaSessioAccio(treballId: number, entrada: EntradaSessio): Promise<ResultatDesa> {
  const sessio = await requerirRol("alumne");
  try {
    await desaSessio(pool(), sessio, treballId, entrada);
  } catch (e) {
    if (e instanceof ErrorPermis) return { ok: false, error: e.codi };
    if (e instanceof ErrorValidacio) return { ok: false, error: "validacio", camps: e.camps };
    throw e;
  }
  await recordaTreball(treballId);
  revalidatePath("/alumne", "layout");
  return { ok: true };
}

export async function desaDeclaracioAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("alumne");
  const id = treballDe(fd);
  if (id === null) redirect("/alumne/lliurament");
  const signar = text(fd, "accio") === "signar";
  const entrada = {
    contingut: Object.fromEntries(CAMPS_DECLARACIO.map((c) => [c, text(fd, c)])),
    sense_dades_tercers: fd.get("sense_dades_tercers") === "on",
    signar: signar && fd.get("signo") === "on",
    nom_signatura: text(fd, "nom_signatura"),
  };
  let resultat: "desada" | "signada";
  try {
    resultat = await desaDeclaracio(pool(), sessio, id, entrada);
  } catch (e) {
    if (e instanceof ErrorPermis) redirect(`/alumne/lliurament?avis=${e.codi}#declaracio`);
    if (e instanceof ErrorValidacio) {
      // Li falta alguna cosa per signar: el que ha escrit no es perd, queda com a esborrany.
      await desaDeclaracio(pool(), sessio, id, { ...entrada, signar: false }).catch(() => undefined);
      await recordaTreball(id);
      revalidatePath("/alumne/lliurament");
      redirect(`/alumne/lliurament?avis=incompleta#declaracio`);
    }
    throw e;
  }
  await recordaTreball(id);
  revalidatePath("/alumne/lliurament");
  // Si volia signar però no ha marcat la casella, es desa com a esborrany i se li diu.
  redirect(`/alumne/lliurament?ok=${resultat === "signada" ? "signada" : signar ? "falta_signar" : "esborrany"}#declaracio`);
}
