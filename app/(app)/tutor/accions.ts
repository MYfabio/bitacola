"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorPermis } from "@/lib/auth/permisos";
import { requerirRol } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { esTipusTreball } from "@/lib/domini";
import { ErrorGoogle } from "@/lib/google/api";
import type { ResumRecollida } from "@/lib/google/recollida";
import { actualitzaGrup, desconnecta, importaGrup } from "@/lib/serveis/recollida";
import { ErrorValidacio } from "@/lib/serveis/alumne";
import { esborraGrup } from "@/lib/serveis/docent";

function text(fd: FormData, clau: string): string {
  const v = fd.get(clau);
  return typeof v === "string" ? v.trim() : "";
}

/** Codi d'avís per a la pantalla: mai el missatge intern de l'error. */
function codi(e: unknown): string | null {
  if (e instanceof ErrorPermis) return e.codi;
  if (e instanceof ErrorGoogle) return e.codi === "permis" ? "google_permis" : e.codi;
  return null;
}

export async function importaGrupAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("tutor");
  const cursId = text(fd, "curs");
  const tascaId = text(fd, "tasca");
  const nom = text(fd, "nom");
  const tipus = text(fd, "tipus");
  if (!cursId || !tascaId || !nom || !esTipusTreball(tipus)) {
    redirect(`/tutor/connexio?avis=validacio${cursId ? `&curs=${encodeURIComponent(cursId)}` : ""}`);
  }
  let resum: ResumRecollida;
  try {
    resum = await importaGrup(pool(), sessio, { cursId, tascaId, nom, tipus });
  } catch (e) {
    const c = codi(e);
    if (c) redirect(`/tutor/connexio?avis=${c}`);
    throw e;
  }
  revalidatePath("/tutor", "layout");
  redirect(`/tutor?${resumAParams("importat", resum)}`);
}

/** Recomptes de la lectura per al missatge de confirmació (només números). */
function resumAParams(ok: string, r: ResumRecollida): string {
  return new URLSearchParams({ ok, alumnes: String(r.alumnes), fora: String(r.foraDeDomini), fitxers: String(r.fitxers), congelats: String(r.congelats) }).toString();
}

export async function actualitzaGrupAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("tutor");
  const tornar = text(fd, "tornar") === "connexio" ? "/tutor/connexio" : "/tutor";
  let resum: ResumRecollida;
  try {
    resum = await actualitzaGrup(pool(), sessio, Number(text(fd, "grup_id")));
  } catch (e) {
    const c = codi(e);
    if (c) redirect(`${tornar}?avis=${c}`);
    throw e;
  }
  revalidatePath("/tutor", "layout");
  redirect(`${tornar}?${resumAParams("actualitzat", resum)}`);
}

export async function esborraGrupAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("tutor");
  try {
    await esborraGrup(pool(), sessio, Number(text(fd, "grup_id")));
  } catch (e) {
    if (e instanceof ErrorValidacio) redirect("/tutor/connexio?avis=grup_amb_dades");
    const c = codi(e);
    if (c) redirect(`/tutor/connexio?avis=${c}`);
    throw e;
  }
  revalidatePath("/tutor", "layout");
  redirect("/tutor/connexio?ok=grup_esborrat");
}

export async function desconnectaAccio(): Promise<void> {
  const sessio = await requerirRol("tutor");
  try {
    await desconnecta(pool(), sessio);
  } catch (e) {
    const c = codi(e);
    if (c) redirect(`/tutor/connexio?avis=${c}`);
    throw e;
  }
  revalidatePath("/tutor", "layout");
  redirect("/tutor/connexio?ok=desconnectat");
}
