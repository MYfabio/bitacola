"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { urlLloc } from "@/config/lloc";
import { ErrorPermis } from "@/lib/auth/permisos";
import { requerirRol, type Sessio } from "@/lib/auth/sessio";
import { compteDriveDe, nomsDelCentre } from "@/lib/db/actes";
import { pool } from "@/lib/db/client";
import { marcaAvisos, peticioPerId } from "@/lib/db/informes";
import { informeDocx } from "@/lib/exporta/informe-equip-docx";
import { ErrorGoogle } from "@/lib/google/api";
import { horaFiPerDefecte } from "@/lib/google/calendar";
import { clientCalendarActes, clientCorreuActes, clientDriveActes } from "@/lib/google/compte-actes";
import { avuiIso, creaT, formatData } from "@/lib/i18n";
import { ErrorIa, resumeixInformeEquip, type PropostaInforme } from "@/lib/ia/servei";
import { apuntaTerminiDocents, treuTerminiDocents } from "@/lib/informes/agenda";
import { nomFitxerInforme, terminiPerDefecte } from "@/lib/informes/domini";
import { ErrorValidacio } from "@/lib/serveis/alumne";
import {
  anullaPeticio, creaPeticioInforme, desaInforme, materialIaInforme, pendentsDePeticio, preparaInforme, triaGrupQuadrant,
  type GeneradorInforme, type InformePreparat,
} from "@/lib/serveis/informes";

const CAMI = "/tutor/tutoria/informe";

function text(fd: FormData, clau: string): string {
  const v = fd.get(clau);
  return typeof v === "string" ? v.trim() : "";
}

const tornada = (grupId: number, alumneId: number, extra: string) => `${CAMI}?grup=${grupId}&alumne=${alumneId}&${extra}`;

function codiAvis(e: unknown): string | null {
  if (e instanceof ErrorPermis) return e.codi;
  if (e instanceof ErrorValidacio) {
    if (e.camps.includes("oberta")) return "peticio_oberta";
    if (e.camps.includes("equip") || e.camps.includes("afegits")) return "peticio_equip";
    if (e.camps.some((c) => c.startsWith("data") || c.startsWith("hora"))) return "peticio_dates";
    if (e.camps.includes("tancada")) return "peticio_tancada";
    return "validacio";
  }
  if (e instanceof ErrorGoogle) return e.codi === "invalid_grant" ? "drive_caducat" : "drive_error";
  return null;
}

// ─── Avisos (correu i Calendar) ──────────────────────────────────────────

type Docent = { correu: string; materies: string[] };

/**
 * Un correu a cada docent amb l'enllaç per respondre. Sense el nom de l'alumne:
 * només el grup i les matèries. Retorna quants no s'han pogut enviar.
 */
async function enviaAvisos(sessio: Sessio, o: { peticioId: number; grup: string; dataLimit: string; docents: Docent[]; recordatori: boolean }): Promise<"ok" | "sense_correu" | "correu_error"> {
  const db = pool();
  const correu = await clientCorreuActes(db, sessio.centre.id).catch(() => null);
  if (!correu) return "sense_correu";
  const idioma = sessio.centre.idioma_defecte;
  const t = creaT(idioma);
  const tutor = sessio.usuari.nom || sessio.usuari.correu;
  let errors = 0;
  for (const d of o.docents) {
    try {
      await correu.envia({
        a: d.correu,
        assumpte: t(o.recordatori ? "infeq.correu.assumpte_recordatori" : "infeq.correu.assumpte", { grup: o.grup }),
        text: t("infeq.correu.text", {
          tutor, grup: o.grup, materies: d.materies.join(", "), url: `${urlLloc()}/informes/${o.peticioId}`,
          data: formatData(idioma, o.dataLimit, { dateStyle: "full" }),
        }),
      });
    } catch {
      errors += 1;
    }
  }
  if (errors < o.docents.length) await marcaAvisos(db, sessio.centre.id, o.peticioId, { avisos: true });
  return errors === 0 ? "ok" : "correu_error";
}

/** L'entrevista a l'agenda del tutor (amb el compte de Bitàcola; el tutor hi és convidat). Sense el nom de l'alumne. */
async function afegeixCalendar(sessio: Sessio, o: { peticioId: number; grup: string; data: string; hora: string }): Promise<boolean> {
  const db = pool();
  try {
    const calendar = await clientCalendarActes(db, sessio.centre.id);
    if (!calendar) return false;
    const t = creaT(sessio.centre.idioma_defecte);
    const e = await calendar.crea({
      titol: t("infeq.calendar.titol", { grup: o.grup }),
      descripcio: t("infeq.calendar.text", { url: `${urlLloc()}${CAMI}?peticio=${o.peticioId}` }),
      lloc: "", data: o.data, horaInici: o.hora, horaFi: horaFiPerDefecte(o.hora), convidats: [sessio.usuari.correu],
    });
    await marcaAvisos(db, sessio.centre.id, o.peticioId, { calendar_event_id: e.id });
    return true;
  } catch {
    return false;
  }
}

// ─── Formularis (amb redirecció) ─────────────────────────────────────────

export async function triaGrupQuadrantAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("tutor");
  const grupId = Number(text(fd, "grup_id"));
  const alumneId = Number(text(fd, "alumne_id"));
  try {
    await triaGrupQuadrant(pool(), sessio, grupId, text(fd, "grup_quadrant"));
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(tornada(grupId, alumneId, `avis=${c}`));
    throw e;
  }
  revalidatePath(CAMI);
  redirect(tornada(grupId, alumneId, "ok=grup_quadrant"));
}

export async function creaPeticioAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("tutor");
  const grupId = Number(text(fd, "grup_id"));
  const alumneId = Number(text(fd, "alumne_id"));
  const avui = avuiIso();
  const dataEntrevista = text(fd, "data_entrevista");
  // Afegits a mà: parelles matèria + docent (les files buides no compten).
  const afegits = [0, 1, 2].map((i) => ({ materia: text(fd, `materia_${i}`), docent_id: Number(text(fd, `docent_${i}`)) }))
    .filter((x) => x.materia && x.docent_id > 0);
  let p: Awaited<ReturnType<typeof creaPeticioInforme>>;
  try {
    p = await creaPeticioInforme(pool(), sessio, {
      grup_id: grupId, alumne_id: alumneId, data_entrevista: dataEntrevista, hora_entrevista: text(fd, "hora_entrevista"),
      data_limit: text(fd, "data_limit") || terminiPerDefecte(dataEntrevista, avui),
      equip: fd.getAll("equip").map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0), afegits,
    }, avui);
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(tornada(grupId, alumneId, `avis=${c}`));
    throw e;
  }
  let avis = "";
  let correuEnviat = false;
  if (text(fd, "avisa") === "on") {
    const r = await enviaAvisos(sessio, { peticioId: p.id, grup: p.grup.nom, dataLimit: p.dataLimit, docents: p.docents, recordatori: false });
    if (r !== "ok") avis = `&avis=${r}`;
    correuEnviat = r === "ok";
  }
  // El termini a l'agenda dels docents. Si Bitàcola no els ha pogut escriure, la invitació de Google fa d'avís.
  if (text(fd, "agenda_docents") === "on") {
    const fet = await apuntaTerminiDocents(pool(), sessio.centre, { peticioId: p.id, grup: p.grup.nom, dataLimit: p.dataLimit, correus: p.docents.map((d) => d.correu), avisa: !correuEnviat });
    if (!fet && !avis) avis = "&avis=sense_calendar";
  }
  if (text(fd, "calendar") === "on" && p.horaEntrevista) {
    if (!(await afegeixCalendar(sessio, { peticioId: p.id, grup: p.grup.nom, data: p.dataEntrevista, hora: p.horaEntrevista })) && !avis) avis = "&avis=sense_calendar";
  }
  revalidatePath(CAMI);
  revalidatePath("/tutor/tutoria");
  redirect(tornada(grupId, alumneId, `ok=${text(fd, "avisa") === "on" && !avis ? "peticio_avisada" : "peticio_creada"}${avis}`));
}

export async function recordaAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("tutor");
  const peticioId = Number(text(fd, "peticio_id"));
  let r: Awaited<ReturnType<typeof pendentsDePeticio>>;
  try {
    r = await pendentsDePeticio(pool(), sessio, peticioId);
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`${CAMI}?peticio=${peticioId}&avis=${c}`);
    throw e;
  }
  const res = r.docents.length === 0 ? "ok" : await enviaAvisos(sessio, { peticioId, grup: r.grup.nom, dataLimit: r.peticio.data_limit, docents: r.docents, recordatori: true });
  redirect(tornada(r.grup.id, r.peticio.alumne_id, res === "ok" ? "ok=recordatori" : `avis=${res}`));
}

export async function anullaAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("tutor");
  const peticioId = Number(text(fd, "peticio_id"));
  let p: Awaited<ReturnType<typeof anullaPeticio>>;
  try {
    p = await anullaPeticio(pool(), sessio, peticioId);
  } catch (e) {
    const c = codiAvis(e);
    if (c) redirect(`${CAMI}?peticio=${peticioId}&avis=${c}`);
    throw e;
  }
  if (p.calendar_event_id) {
    try {
      await (await clientCalendarActes(pool(), sessio.centre.id))?.cancela(p.calendar_event_id);
    } catch { /* l'entrevista es pot treure de l'agenda a mà */ }
  }
  await treuTerminiDocents(pool(), sessio.centre.id, p);
  revalidatePath("/tutor/tutoria");
  redirect(tornada(p.grup_id, p.alumne_id, "ok=peticio_anullada"));
}

// ─── Resum i Word (des del component del tutor) ──────────────────────────

export type ErrorInforme = "permis" | "demo" | "validacio" | "sense_respostes" | "tancada" | ErrorIa["codi"] | "drive_caducat" | "drive_carpeta" | "drive_error" | "drive_sense_compte" | "sense_carpeta";
export type ResultatInforme<T> = ({ ok: true } & T) | { ok: false; error: ErrorInforme };

function error(e: unknown): { ok: false; error: ErrorInforme } {
  if (e instanceof ErrorPermis) return { ok: false, error: e.codi };
  if (e instanceof ErrorValidacio) {
    if (e.camps.includes("sense_respostes")) return { ok: false, error: "sense_respostes" };
    if (e.camps.includes("tancada")) return { ok: false, error: "tancada" };
    if (e.camps.includes("carpeta")) return { ok: false, error: "sense_carpeta" };
    return { ok: false, error: "validacio" };
  }
  if (e instanceof ErrorIa) return { ok: false, error: e.codi };
  if (e instanceof ErrorGoogle) return { ok: false, error: e.codi === "invalid_grant" ? "drive_caducat" : e.codi === "permis" || e.codi === "no_trobat" ? "drive_carpeta" : "drive_error" };
  throw e;
}

export async function proposaResumAccio(peticioId: number): Promise<ResultatInforme<{ proposta: PropostaInforme; demo: boolean }>> {
  const sessio = await requerirRol("tutor");
  const db = pool();
  try {
    const { document, noms } = await materialIaInforme(db, sessio, peticioId, creaT(sessio.centre.idioma_defecte), () => nomsDelCentre(db, sessio.centre.id));
    const r = await resumeixInformeEquip(db, { centreId: sessio.centre.id, esDemo: sessio.centre.es_demo, usuariId: sessio.usuari.id, noms }, document);
    return { ok: true, proposta: r.proposta, demo: r.proveidor === "demo" };
  } catch (e) {
    return error(e);
  }
}

/** El Word, amb les etiquetes en l'idioma del centre. */
function generador(sessio: Sessio): GeneradorInforme {
  const idioma = sessio.centre.idioma_defecte;
  const t = creaT(idioma);
  return {
    docx: (p: InformePreparat) => informeDocx({
      idioma, centre: sessio.centre.nom, alumne: p.alumne.nom, grup: p.grup.nom, tutor: p.tutor, curs: p.peticio.curs,
      dataEntrevista: p.peticio.data_entrevista,
      respostes: p.respostes.map((r) => ({
        materia: r.materia, docent: r.docent_nom || r.docent_correu, estat: r.estat, treball: r.treball, deures: r.deures,
        assoliment: r.assoliment, observacions: r.observacions, nota: r.nota,
      })),
      resum: p.resum, iaResum: p.resum.ia_resum,
    }),
    nomFitxer: (p: InformePreparat) => nomFitxerInforme(t("infeq.docx.fitxer"), p.alumne.nom, p.peticio.data_entrevista),
  };
}

export async function desaInformeAccio(peticioId: number, resum: unknown): Promise<ResultatInforme<{ url: string }>> {
  const sessio = await requerirRol("tutor");
  const db = pool();
  if (!sessio.centre.es_demo && (await compteDriveDe(db, sessio.centre.id))?.estat !== "activa") return { ok: false, error: "drive_sense_compte" };
  try {
    const r = await desaInforme(db, sessio, peticioId, resum, { drive: () => clientDriveActes(db, sessio.centre.id), informe: generador(sessio) });
    // Petició tancada: el termini surt de l'agenda dels docents que no havien respost.
    const tancada = await peticioPerId(db, sessio.centre.id, peticioId);
    if (tancada) await treuTerminiDocents(db, sessio.centre.id, tancada);
    revalidatePath("/tutor/tutoria");
    return { ok: true, ...r };
  } catch (e) {
    return error(e);
  }
}

/** El mateix Word per descarregar-lo (també a la demo o sense Drive). No tanca la petició. */
export async function baixaInformeAccio(peticioId: number, resum: unknown): Promise<ResultatInforme<{ base64: string; nom: string }>> {
  const sessio = await requerirRol("tutor");
  try {
    const p = await preparaInforme(pool(), sessio, peticioId, resum);
    const g = generador(sessio);
    return { ok: true, base64: (await g.docx(p)).toString("base64"), nom: g.nomFitxer(p) };
  } catch (e) {
    return error(e);
  }
}
