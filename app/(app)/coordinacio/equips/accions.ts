"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requerirRol, type Sessio } from "@/lib/auth/sessio";
import { compteDriveDe } from "@/lib/db/actes";
import { pool, transaccio } from "@/lib/db/client";
import { clientFullUsuaris } from "@/lib/google/compte-actes";
import { desaQuadrant, desenllacaQuadrant, enllacaQuadrant, llegeixQuadrantDelCentre, resolNomQuadrant } from "@/lib/serveis/informes";
import { ErrorValidacio } from "@/lib/serveis/alumne";
import { codiAvisFull } from "@/lib/serveis/usuaris";

const CAMI = "/coordinacio/equips";

const requerirGestio = () => requerirRol("coordinacio", "admin");

function text(fd: FormData, clau: string): string {
  const v = fd.get(clau);
  return typeof v === "string" ? v.trim() : "";
}

/** Com la fulla d'usuaris, més els avisos propis del quadrant. */
function codiAvis(e: unknown): string | null {
  if (e instanceof ErrorValidacio) {
    if (e.camps.includes("sense_quadrant")) return "quadrant_sense";
    if (e.camps.includes("quadrant_buit")) return "quadrant_buit";
  }
  return codiAvisFull(e);
}

async function exigeixCompte(sessio: Sessio): Promise<void> {
  if (sessio.centre.es_demo) redirect(`${CAMI}?avis=demo`);
  if ((await compteDriveDe(pool(), sessio.centre.id))?.estat !== "activa") redirect(`${CAMI}?avis=full_sense_compte`);
}

/** Enllaça el quadrant i el llegeix de seguida. */
export async function enllacaQuadrantAccio(fd: FormData): Promise<void> {
  const sessio = await requerirGestio();
  await exigeixCompte(sessio);
  try {
    const client = await clientFullUsuaris(pool(), sessio.centre.id);
    await enllacaQuadrant(pool(), sessio, text(fd, "enllac"), client);
    const q = await llegeixQuadrantDelCentre(pool(), sessio, client);
    await transaccio((tx) => desaQuadrant(tx, sessio, q));
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`${CAMI}?avis=${c}`);
    throw e;
  }
  revalidatePath(CAMI);
  redirect(`${CAMI}?ok=quadrant_enllacat`);
}

export async function llegeixQuadrantAccio(): Promise<void> {
  const sessio = await requerirGestio();
  await exigeixCompte(sessio);
  try {
    const q = await llegeixQuadrantDelCentre(pool(), sessio, await clientFullUsuaris(pool(), sessio.centre.id));
    await transaccio((tx) => desaQuadrant(tx, sessio, q));
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`${CAMI}?avis=${c}`);
    throw e;
  }
  revalidatePath(CAMI);
  redirect(`${CAMI}?ok=quadrant_llegit`);
}

export async function desenllacaQuadrantAccio(): Promise<void> {
  const sessio = await requerirGestio();
  try {
    await desenllacaQuadrant(pool(), sessio);
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`${CAMI}?avis=${c}`);
    throw e;
  }
  revalidatePath(CAMI);
  redirect(`${CAMI}?ok=quadrant_desenllacat`);
}

export async function resolNomAccio(fd: FormData): Promise<void> {
  const sessio = await requerirGestio();
  try {
    await resolNomQuadrant(pool(), sessio, text(fd, "clau"), Number(text(fd, "docent")));
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`${CAMI}?avis=${c}#noms`);
    throw e;
  }
  revalidatePath(CAMI);
  redirect(`${CAMI}?ok=nom_resolt#noms`);
}
