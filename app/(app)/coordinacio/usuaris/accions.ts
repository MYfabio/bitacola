"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requerirRol, type Sessio } from "@/lib/auth/sessio";
import { compteDriveDe } from "@/lib/db/actes";
import { pool, transaccio } from "@/lib/db/client";
import { clientFullUsuaris } from "@/lib/google/compte-actes";
import { aplicaFull, codiAvisFull, desenllacaFull, enllacaFull, llegeixFullDelCentre } from "@/lib/serveis/usuaris";

const CAMI = "/coordinacio/usuaris";

const requerirGestio = () => requerirRol("coordinacio", "admin");

function text(fd: FormData, clau: string): string {
  const v = fd.get(clau);
  return typeof v === "string" ? v.trim() : "";
}

/** La demo no s'escriu, i sense el compte de Google de Bitàcola no es pot llegir cap fulla. */
async function exigeixCompte(sessio: Sessio): Promise<void> {
  if (sessio.centre.es_demo) redirect(`${CAMI}?avis=demo`);
  if ((await compteDriveDe(pool(), sessio.centre.id))?.estat !== "activa") redirect(`${CAMI}?avis=full_sense_compte`);
}

export async function enllacaFullAccio(fd: FormData): Promise<void> {
  const sessio = await requerirGestio();
  await exigeixCompte(sessio);
  try {
    await enllacaFull(pool(), sessio, text(fd, "enllac"), await clientFullUsuaris(pool(), sessio.centre.id));
  } catch (e) {
    const c = codiAvisFull(e);
    if (c) redirect(`${CAMI}?avis=${c}`);
    throw e;
  }
  revalidatePath(CAMI);
  redirect(`${CAMI}?ok=full_enllacada&revisa=1#canvis`);
}

export async function desenllacaFullAccio(): Promise<void> {
  const sessio = await requerirGestio();
  try {
    await desenllacaFull(pool(), sessio);
  } catch (e) {
    const c = codiAvisFull(e);
    if (c) redirect(`${CAMI}?avis=${c}`);
    throw e;
  }
  revalidatePath(CAMI);
  redirect(`${CAMI}?ok=full_desenllacada`);
}

/**
 * Torna a llegir la fulla (fora de la transacció: és una crida a Google) i
 * aplica els canvis si són els mateixos que es van revisar.
 */
export async function aplicaFullAccio(fd: FormData): Promise<void> {
  const sessio = await requerirGestio();
  await exigeixCompte(sessio);
  try {
    const full = await llegeixFullDelCentre(pool(), sessio, await clientFullUsuaris(pool(), sessio.centre.id));
    await transaccio((tx) => aplicaFull(tx, sessio, full, text(fd, "empremta")));
  } catch (e) {
    const c = codiAvisFull(e);
    if (c) redirect(`${CAMI}?avis=${c}${c === "full_canviada" ? "&revisa=1#canvis" : ""}`);
    throw e;
  }
  revalidatePath("/", "layout");
  redirect(`${CAMI}?ok=full_aplicada`);
}
