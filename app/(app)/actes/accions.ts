"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ResumActa, RolMembre } from "@/lib/actes/domini";
import { revocarToken } from "@/lib/auth/google";
import { ErrorPermis } from "@/lib/auth/permisos";
import { requerirRol } from "@/lib/auth/sessio";
import { compteDriveDe, esborraCompteDrive, organPerId } from "@/lib/db/actes";
import { pool } from "@/lib/db/client";
import { registrarAccio } from "@/lib/db/registre";
import { actaADocx, nomFitxerActa } from "@/lib/exporta/acta-docx";
import { urlLloc } from "@/config/lloc";
import { ErrorGoogle } from "@/lib/google/api";
import { clientCalendarActes, clientDriveActes } from "@/lib/google/compte-actes";
import { creaT } from "@/lib/i18n";
import { ErrorIa, resumeixActa, revisaActa } from "@/lib/ia/servei";
import {
  afegeixMembre, anullaConvocatoria, canviaOrdreDia, canviaRolMembre, convoca, dadesPerIa, desaAlDrive, desaOrgan, esborraOrgan, nomsPerIa, nouOrgan,
  preparaActa, publica, treuMembreDe, type ActaPreparada, type DepsCalendar, type EntradaActa,
} from "@/lib/serveis/actes";
import { ErrorValidacio } from "@/lib/serveis/alumne";
import { desxifrar } from "@/lib/xifrat";
import type { Sessio } from "@/lib/auth/sessio";

const ORGANS = "/actes/organs";

const requerirProfessorat = () => requerirRol("docent", "tutor", "coordinacio");

function text(fd: FormData, clau: string): string {
  const v = fd.get(clau);
  return typeof v === "string" ? v.trim() : "";
}

function enter(fd: FormData, clau: string): number {
  const n = Number(text(fd, clau));
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/** Codi d'avís per a la URL a partir d'un error conegut (els altres continuen sent errors). */
function codiAvis(e: unknown): string | null {
  if (e instanceof ErrorPermis) return e.codi;
  if (e instanceof ErrorValidacio) {
    for (const c of ["correu", "nom_ocupat", "carpeta", "reunions", "data", "hora_fi", "ordre_dia", "estat"]) {
      if (e.camps.includes(c)) return c === "data" || c === "hora_fi" ? "hora" : c === "estat" ? "estat_reunio" : c;
    }
    return "validacio";
  }
  if (e instanceof ErrorGoogle) return e.codi === "invalid_grant" ? "drive_caducat" : e.codi === "permis" || e.codi === "no_trobat" ? "drive_carpeta" : "drive_error";
  return null;
}

// ─── Òrgans i compte de Drive (coordinació) ─────────────────────────────

/** Si el compte de Bitàcola ja està connectat, comprova que veu la carpeta i hi pot escriure. */
async function comprovaCarpeta(sessio: Sessio, organId: number): Promise<boolean> {
  const db = pool();
  const organ = await organPerId(db, sessio.centre.id, organId);
  if (!organ?.drive_carpeta_id || (await compteDriveDe(db, sessio.centre.id))?.estat !== "activa") return true;
  try {
    return (await (await clientDriveActes(db, sessio.centre.id)).carpeta(organ.drive_carpeta_id)).potEscriure;
  } catch {
    return false;
  }
}

function dadesOrgan(fd: FormData) {
  return { nom: text(fd, "nom"), tipus: text(fd, "tipus"), carpeta: text(fd, "carpeta") };
}

export async function nouOrganAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("coordinacio");
  let id: number;
  try {
    id = (await nouOrgan(pool(), sessio, dadesOrgan(fd))).id;
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`${ORGANS}?avis=${c}#nou`);
    throw e;
  }
  const accessible = await comprovaCarpeta(sessio, id);
  revalidatePath(ORGANS);
  redirect(`${ORGANS}?${accessible ? "ok=organ" : "avis=carpeta_sense_acces"}&obert=${id}#organ-${id}`);
}

export async function desaOrganAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("coordinacio");
  const id = enter(fd, "organ_id");
  try {
    await desaOrgan(pool(), sessio, id, dadesOrgan(fd));
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`${ORGANS}?avis=${c}&obert=${id}#organ-${id}`);
    throw e;
  }
  const accessible = await comprovaCarpeta(sessio, id);
  revalidatePath(ORGANS);
  redirect(`${ORGANS}?${accessible ? "ok=organ" : "avis=carpeta_sense_acces"}&obert=${id}#organ-${id}`);
}

export async function esborraOrganAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("coordinacio");
  const id = enter(fd, "organ_id");
  try {
    await esborraOrgan(pool(), sessio, id);
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`${ORGANS}?avis=${c}&obert=${id}#organ-${id}`);
    throw e;
  }
  revalidatePath(ORGANS);
  redirect(`${ORGANS}?ok=organ_esborrat`);
}

export async function afegeixMembreAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("coordinacio");
  const id = enter(fd, "organ_id");
  try {
    await afegeixMembre(pool(), sessio, id, text(fd, "correu"), (text(fd, "rol") === "cap" ? "cap" : "membre") as RolMembre);
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`${ORGANS}?avis=${c}&obert=${id}#organ-${id}`);
    throw e;
  }
  revalidatePath(ORGANS);
  redirect(`${ORGANS}?ok=membre&obert=${id}#organ-${id}`);
}

export async function canviaRolMembreAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("coordinacio");
  const id = enter(fd, "organ_id");
  try {
    await canviaRolMembre(pool(), sessio, id, enter(fd, "usuari_id"), text(fd, "rol") === "cap" ? "cap" : "membre");
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`${ORGANS}?avis=${c}&obert=${id}#organ-${id}`);
    throw e;
  }
  revalidatePath(ORGANS);
  redirect(`${ORGANS}?ok=membre&obert=${id}#organ-${id}`);
}

export async function treuMembreAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("coordinacio");
  const id = enter(fd, "organ_id");
  try {
    await treuMembreDe(pool(), sessio, id, enter(fd, "usuari_id"));
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`${ORGANS}?avis=${c}&obert=${id}#organ-${id}`);
    throw e;
  }
  revalidatePath(ORGANS);
  redirect(`${ORGANS}?ok=membre_tret&obert=${id}#organ-${id}`);
}

/** Desconnecta el compte de Bitàcola: es revoca el permís a Google i s'esborra el token. */
export async function desconnectaDriveAccio(): Promise<void> {
  const sessio = await requerirRol("coordinacio");
  if (sessio.centre.es_demo) redirect(`${ORGANS}?avis=demo#drive`);
  const db = pool();
  const xifrat = await esborraCompteDrive(db, sessio.centre.id);
  if (xifrat) {
    try {
      await revocarToken(desxifrar(xifrat));
    } catch {
      // Si no es pot desxifrar, el token ja no serveix: n'hi ha prou amb esborrar-lo.
    }
  }
  await registrarAccio(db, sessio.centre.id, sessio.usuari.id, "desconnecta_drive_actes");
  revalidatePath(ORGANS);
  redirect(`${ORGANS}?ok=drive_desconnectat#drive`);
}

// ─── Convocatòria ────────────────────────────────────────────────────────

/**
 * La invitació de Calendar, amb els textos en l'idioma del centre: títol, ordre
 * del dia, comentaris i l'enllaç a la reunió a Bitàcola. Cap nom de persona.
 */
function depsCalendar(sessio: Sessio): DepsCalendar {
  const t = creaT(sessio.centre.idioma_defecte);
  return {
    calendar: () => clientCalendarActes(pool(), sessio.centre.id),
    text: (r) => ({
      titol: `${r.organ} · ${t(`acta.tipus.${r.tipus}`)}`,
      descripcio: [
        `${t("acta.ordre_dia")}:`,
        ...r.ordre_dia.map((p, i) => `${i + 1}. ${p}`),
        ...(r.comentaris ? ["", r.comentaris] : []),
        "",
        t("calendar.enllac", { url: `${urlLloc()}/actes/${r.id}` }),
      ].join("\n"),
    }),
  };
}

export async function convocaAccio(fd: FormData): Promise<void> {
  const sessio = await requerirProfessorat();
  let r: Awaited<ReturnType<typeof convoca>>;
  try {
    r = await convoca(pool(), sessio, {
      organ_id: text(fd, "organ_id"), data: text(fd, "data"), hora_inici: text(fd, "hora_inici"), hora_fi: text(fd, "hora_fi"),
      lloc: text(fd, "lloc"), modalitat: text(fd, "modalitat"), tipus: text(fd, "tipus"),
      ordre_dia: text(fd, "ordre_dia").split("\n").map((l) => l.replace(/^\s*(\d+[.)]|[-*•])\s*/, "")), comentaris: text(fd, "comentaris"),
    }, { ...depsCalendar(sessio), convida: fd.get("convida") === "on" });
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`/actes/convoca?avis=${c}`);
    throw e;
  }
  revalidatePath("/actes");
  const resultat = r.invitacio === "enviada" ? "ok=convocada_invitacio" : r.invitacio === "error" ? "ok=convocada&avis=invitacio_error" : r.invitacio === "sense_calendar" ? "ok=convocada&avis=sense_calendar" : "ok=convocada";
  redirect(`/actes/${r.id}?${resultat}`);
}

export async function anullaAccio(fd: FormData): Promise<void> {
  const sessio = await requerirProfessorat();
  const id = enter(fd, "reunio_id");
  let r: Awaited<ReturnType<typeof anullaConvocatoria>>;
  try {
    r = await anullaConvocatoria(pool(), sessio, id, depsCalendar(sessio));
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`/actes/${id}?avis=${c}`);
    throw e;
  }
  revalidatePath("/actes");
  redirect(r.invitacio === "anullada" ? "/actes?ok=anullada_invitacio" : r.invitacio === "error" ? "/actes?ok=anullada&avis=anullacio_error" : "/actes?ok=anullada");
}

// ─── Redacció de l'acta (assistent pas a pas) ───────────────────────────

export type ErrorAssistent = "permis" | "demo" | "validacio" | ErrorIa["codi"] | "drive_caducat" | "drive_carpeta" | "drive_error" | "drive_sense_compte";
export type Resultat<T> = ({ ok: true } & T) | { ok: false; error: ErrorAssistent; camps?: string[] };

function error(e: unknown): { ok: false; error: ErrorAssistent; camps?: string[] } {
  if (e instanceof ErrorPermis) return { ok: false, error: e.codi };
  if (e instanceof ErrorValidacio) return { ok: false, error: "validacio", camps: e.camps };
  if (e instanceof ErrorIa) return { ok: false, error: e.codi };
  if (e instanceof ErrorGoogle) return { ok: false, error: e.codi === "invalid_grant" ? "drive_caducat" : e.codi === "permis" || e.codi === "no_trobat" ? "drive_carpeta" : "drive_error" };
  throw e;
}

export async function desaOrdreDiaAccio(reunioId: number, punts: string[]): Promise<Resultat<{ punts: string[] }>> {
  const sessio = await requerirProfessorat();
  try {
    return { ok: true, punts: await canviaOrdreDia(pool(), sessio, reunioId, punts, depsCalendar(sessio)) };
  } catch (e) {
    return error(e);
  }
}

export async function revisaActaAccio(reunioId: number, textActa: string): Promise<Resultat<{ text: string; demo: boolean }>> {
  const sessio = await requerirProfessorat();
  const db = pool();
  try {
    const noms = await nomsPerIa(db, sessio, reunioId);
    const r = await revisaActa(db, { centreId: sessio.centre.id, esDemo: sessio.centre.es_demo, usuariId: sessio.usuari.id, noms }, textActa);
    return { ok: true, text: r.text, demo: r.proveidor === "demo" };
  } catch (e) {
    return error(e);
  }
}

export async function resumeixActaAccio(reunioId: number, textActa: string): Promise<Resultat<{ resum: ResumActa; demo: boolean }>> {
  const sessio = await requerirProfessorat();
  const db = pool();
  try {
    const { noms, dataReunio } = await dadesPerIa(db, sessio, reunioId);
    const r = await resumeixActa(db, { centreId: sessio.centre.id, esDemo: sessio.centre.es_demo, usuariId: sessio.usuari.id, noms }, textActa, dataReunio);
    return { ok: true, resum: r.resum, demo: r.proveidor === "demo" };
  } catch (e) {
    return error(e);
  }
}

/** El Word de l'acta, amb les etiquetes en l'idioma del centre. */
function generaDocx(sessio: Sessio) {
  return async (p: ActaPreparada, numero: number | null) => {
    const r = p.reunio;
    const dades = {
      idioma: sessio.centre.idioma_defecte, centre: sessio.centre.nom, organ: p.organ.nom, tipusOrgan: p.organ.tipus, numero, curs: r.curs,
      data: r.data, horaInici: r.hora_inici, horaFi: r.hora_fi, lloc: r.lloc, modalitat: r.modalitat, tipus: r.tipus, ...p.dades,
    };
    return { contingut: await actaADocx(dades), nom: nomFitxerActa(dades) };
  };
}

export async function desaDriveAccio(reunioId: number, entrada: EntradaActa): Promise<Resultat<{ url: string; numero: number }>> {
  const sessio = await requerirProfessorat();
  const db = pool();
  if (!sessio.centre.es_demo && (await compteDriveDe(db, sessio.centre.id))?.estat !== "activa") return { ok: false, error: "drive_sense_compte" };
  try {
    const t = creaT(sessio.centre.idioma_defecte);
    const r = await desaAlDrive(db, sessio, reunioId, entrada, {
      drive: () => clientDriveActes(db, sessio.centre.id),
      genera: generaDocx(sessio),
      nomSubcarpeta: (curs) => t("acta.doc.subcarpeta", { curs }),
    });
    revalidatePath("/actes", "layout");
    return { ok: true, ...r };
  } catch (e) {
    return error(e);
  }
}

/** El Word per descarregar-lo (també a la demo): no es desa enlloc. */
export async function baixaWordAccio(reunioId: number, entrada: EntradaActa): Promise<Resultat<{ base64: string; nom: string }>> {
  const sessio = await requerirProfessorat();
  try {
    const p = await preparaActa(pool(), sessio, reunioId, entrada);
    const { contingut, nom } = await generaDocx(sessio)(p, p.reunio.numero);
    return { ok: true, base64: contingut.toString("base64"), nom };
  } catch (e) {
    return error(e);
  }
}

export async function publicaAccio(reunioId: number): Promise<Resultat<object>> {
  const sessio = await requerirProfessorat();
  try {
    await publica(pool(), sessio, reunioId);
  } catch (e) {
    return error(e);
  }
  revalidatePath("/actes", "layout");
  return { ok: true };
}

/** Publicar des de la fitxa (quan l'acta ja és al Drive). */
export async function publicaFormAccio(fd: FormData): Promise<void> {
  const id = enter(fd, "reunio_id");
  const r = await publicaAccio(id);
  redirect(r.ok ? `/actes/${id}?ok=publicada` : `/actes/${id}?avis=${r.error === "validacio" ? "estat_reunio" : r.error}`);
}
