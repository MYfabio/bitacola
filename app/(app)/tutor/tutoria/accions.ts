"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorPermis } from "@/lib/auth/permisos";
import { requerirRol, type Sessio } from "@/lib/auth/sessio";
import { compteDriveDe, nomsDelCentre } from "@/lib/db/actes";
import { pool } from "@/lib/db/client";
import { afegeixBlocFml02, fml02Bloc, fml02Nou, nomFitxerFml02, type BlocFml02 } from "@/lib/exporta/fml02-docx";
import { ErrorGoogle } from "@/lib/google/api";
import { clientDriveActes } from "@/lib/google/compte-actes";
import { alumnesDelCurs } from "@/lib/google/servei";
import { avuiIso } from "@/lib/i18n";
import { ErrorIa, redactaTutoria } from "@/lib/ia/servei";
import { ErrorValidacio } from "@/lib/serveis/alumne";
import {
  actualitzaGrupTutoria, desaEntrevista, esborraGrupTutoria, importaGrupTutoria, nomsPerIaTutoria, preparaEntrevista,
  type EntradaEntrevista, type EntrevistaPreparada, type GeneradorsFml02,
} from "@/lib/serveis/tutoria";

const CAMI = "/tutor/tutoria";

function text(fd: FormData, clau: string): string {
  const v = fd.get(clau);
  return typeof v === "string" ? v.trim() : "";
}

function codiAvis(e: unknown): string | null {
  if (e instanceof ErrorPermis) return e.codi;
  if (e instanceof ErrorValidacio) return e.camps.includes("entrevistes") ? "grup_amb_entrevistes" : "validacio";
  if (e instanceof ErrorGoogle) return e.codi === "invalid_grant" ? "invalid_grant" : e.codi === "permis" ? "google_permis" : "google";
  return null;
}

// ─── Grups de tutoria ────────────────────────────────────────────────────

export async function importaGrupTutoriaAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("tutor");
  let r: Awaited<ReturnType<typeof importaGrupTutoria>>;
  try {
    r = await importaGrupTutoria(pool(), sessio, { curs_classroom: text(fd, "curs"), nom: text(fd, "nom"), etapa: text(fd, "etapa") },
      (cursId) => alumnesDelCurs(pool(), sessio.centre.id, sessio.usuari.id, cursId));
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`${CAMI}?avis=${c}`);
    throw e;
  }
  revalidatePath(CAMI);
  redirect(`${CAMI}?ok=grup_tutoria&alumnes=${r.alumnes}&fora=${r.foraDeDomini}#grup-${r.grup.id}`);
}

export async function actualitzaGrupTutoriaAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("tutor");
  const id = Number(text(fd, "grup_id"));
  let r: Awaited<ReturnType<typeof actualitzaGrupTutoria>>;
  try {
    r = await actualitzaGrupTutoria(pool(), sessio, id, (cursId) => alumnesDelCurs(pool(), sessio.centre.id, sessio.usuari.id, cursId));
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`${CAMI}?avis=${c}#grup-${id}`);
    throw e;
  }
  revalidatePath(CAMI);
  redirect(`${CAMI}?ok=grup_tutoria_llegit&alumnes=${r.alumnes}&fora=${r.foraDeDomini}#grup-${id}`);
}

export async function esborraGrupTutoriaAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("tutor");
  try {
    await esborraGrupTutoria(pool(), sessio, Number(text(fd, "grup_id")));
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`${CAMI}?avis=${c}`);
    throw e;
  }
  revalidatePath(CAMI);
  redirect(`${CAMI}?ok=grup_esborrat`);
}

// ─── Entrevista ──────────────────────────────────────────────────────────

export type ErrorEntrevista = "permis" | "demo" | "validacio" | ErrorIa["codi"] | "drive_caducat" | "drive_carpeta" | "drive_error" | "drive_sense_compte";
export type ResultatEntrevista<T> = ({ ok: true } & T) | { ok: false; error: ErrorEntrevista; camps?: string[] };

function error(e: unknown): { ok: false; error: ErrorEntrevista; camps?: string[] } {
  if (e instanceof ErrorPermis) return { ok: false, error: e.codi };
  if (e instanceof ErrorValidacio) return { ok: false, error: "validacio", camps: e.camps };
  if (e instanceof ErrorIa) return { ok: false, error: e.codi };
  if (e instanceof ErrorGoogle) return { ok: false, error: e.codi === "invalid_grant" ? "drive_caducat" : e.codi === "permis" || e.codi === "no_trobat" ? "drive_carpeta" : "drive_error" };
  throw e;
}

export async function redactaEntrevistaAccio(grupId: number, alumneId: number, notes: string): Promise<ResultatEntrevista<{ text: string; demo: boolean }>> {
  const sessio = await requerirRol("tutor");
  const db = pool();
  try {
    const noms = await nomsPerIaTutoria(db, sessio, grupId, alumneId, () => nomsDelCentre(db, sessio.centre.id));
    const r = await redactaTutoria(db, { centreId: sessio.centre.id, esDemo: sessio.centre.es_demo, usuariId: sessio.usuari.id, noms }, notes);
    return { ok: true, text: r.text, demo: r.proveidor === "demo" };
  } catch (e) {
    return error(e);
  }
}

/** El Word, amb les etiquetes en l'idioma del centre. */
function generadors(sessio: Sessio): GeneradorsFml02 {
  const idioma = sessio.centre.idioma_defecte;
  const bloc = (p: EntrevistaPreparada): BlocFml02 => ({
    idioma, data: p.dades.data, canal: p.dades.canal, interlocutors: p.dades.interlocutors, motius: p.dades.motius, informacio: p.dades.informacio,
    acords: p.dades.acords, acordsLliures: p.dades.acords_lliures, grup: p.grup.nom, tutor: p.tutor, iaRedaccio: p.dades.ia_redaccio,
  });
  return {
    nou: (p) => fml02Nou({ idioma, centre: sessio.centre.nom, alumne: p.alumne.nom }, bloc(p)),
    afegeix: async (existent, p) => afegeixBlocFml02(existent, await fml02Bloc(bloc(p))),
    nomFitxer: (p) => nomFitxerFml02(idioma, p.alumne.nom),
  };
}

export async function desaEntrevistaAccio(entrada: EntradaEntrevista): Promise<ResultatEntrevista<{ url: string; nou: boolean }>> {
  const sessio = await requerirRol("tutor");
  const db = pool();
  if (!sessio.centre.es_demo && (await compteDriveDe(db, sessio.centre.id))?.estat !== "activa") return { ok: false, error: "drive_sense_compte" };
  try {
    const r = await desaEntrevista(db, sessio, entrada, avuiIso(), { drive: () => clientDriveActes(db, sessio.centre.id), fml02: generadors(sessio) });
    revalidatePath(CAMI);
    return { ok: true, ...r };
  } catch (e) {
    return error(e);
  }
}

/** Només aquesta entrevista en un Word, per descarregar-la (també a la demo o sense Drive). No es desa res. */
export async function baixaEntrevistaAccio(entrada: EntradaEntrevista): Promise<ResultatEntrevista<{ base64: string; nom: string }>> {
  const sessio = await requerirRol("tutor");
  try {
    const p = await preparaEntrevista(pool(), sessio, entrada, avuiIso());
    const g = generadors(sessio);
    return { ok: true, base64: (await g.nou(p)).toString("base64"), nom: g.nomFitxer(p) };
  } catch (e) {
    return error(e);
  }
}
