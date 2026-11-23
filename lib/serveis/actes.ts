/**
 * El mòdul d'actes: òrgans, convocatòries i actes. Cada funció comprova els
 * permisos abans de tocar res (lib/auth/permisos.ts). Sense dependències de
 * Next: es prova amb la base de dades de tests i un Drive simulat.
 *
 * Què es desa a Bitàcola: la convocatòria, els recomptes d'assistència, el
 * resum validat sense noms i l'enllaç al Drive. El text de l'acta i els noms
 * dels assistents només van al document del Drive del centre.
 */
import { z } from "zod";
import {
  esDataReal, ESTATS_ASSISTENCIA, idCarpetaDrive, LIMITS, RE_HORA, MODALITATS, ROLS_MEMBRE, TIPUS_ACORD, TIPUS_ORGAN, TIPUS_REUNIO,
  type ResumActa, type RolMembre,
} from "@/lib/actes/domini";
import { ErrorPermis, esDelProfessorat, exigeix, exigeixEscriptura, potGestionarOrgans, potRedactarActes, potVeureReunio } from "@/lib/auth/permisos";
import {
  assignaNumero, correusMembres, creaOrgan, creaReunio, desaActa, desaInvitacio, desaMembre, desaOrdreDia, editaOrgan, esborraConvocatoria, esborraOrganSenseReunions,
  membresDe, membresiesDe, nomOrganOcupat, nomsDelCentre, organPerId, organsDelCentre, organsPerIds, publicaActa, reunioPerId, reunionsDe, treuMembre,
  type MembreOrgan, type Membresia, type Organ, type OrganAmbRecomptes, type Reunio,
} from "@/lib/db/actes";
import { registrarAccio } from "@/lib/db/registre";
import { assegurarUsuari, usuariPerCorreu } from "@/lib/db/usuaris";
import type { Db } from "@/lib/db/tipus";
import { dominiDe, esProfessorat, normalitzaCorreu } from "@/lib/domini";
import { anonimitza } from "@/lib/ia/anonimitzador";
import type { ClientCalendar, ClientDriveActes } from "@/lib/google/compte-actes";
import { horaFiPerDefecte } from "@/lib/google/calendar";
import { ErrorGoogle } from "@/lib/google/api";
import type { ActorComplet } from "./alumne";
import { ErrorValidacio } from "./alumne";

/** Res del mòdul d'actes és per a l'alumnat. */
function exigeixProfessorat(a: ActorComplet): void {
  exigeix(esDelProfessorat(a));
}

// ─── Òrgans (coordinació) ────────────────────────────────────────────────

const EsquemaOrgan = z.object({
  nom: z.string().trim().min(1).max(120),
  tipus: z.enum(TIPUS_ORGAN),
  carpeta: z.string().trim().max(500).optional().default(""),
});

function llegeixOrgan(entrada: unknown): { nom: string; tipus: (typeof TIPUS_ORGAN)[number]; drive_carpeta_id: string | null } {
  const r = EsquemaOrgan.safeParse(entrada);
  if (!r.success) throw new ErrorValidacio(Array.from(new Set(r.error.issues.map((i) => String(i.path[0])))));
  const carpeta = r.data.carpeta ? idCarpetaDrive(r.data.carpeta) : null;
  if (r.data.carpeta && !carpeta) throw new ErrorValidacio(["carpeta"]);
  return { nom: r.data.nom, tipus: r.data.tipus, drive_carpeta_id: carpeta };
}

export async function llistaOrgans(db: Db, a: ActorComplet): Promise<OrganAmbRecomptes[]> {
  exigeix(potGestionarOrgans(a));
  return organsDelCentre(db, a.centre.id);
}

export async function nouOrgan(db: Db, a: ActorComplet, entrada: unknown): Promise<Organ> {
  exigeix(potGestionarOrgans(a));
  exigeixEscriptura(a);
  const o = llegeixOrgan(entrada);
  if (await nomOrganOcupat(db, a.centre.id, o.nom, null)) throw new ErrorValidacio(["nom_ocupat"]);
  const organ = await creaOrgan(db, a.centre.id, o);
  await registrarAccio(db, a.centre.id, a.usuari.id, "crea_organ", `organ:${organ.id}`);
  return organ;
}

export async function desaOrgan(db: Db, a: ActorComplet, organId: number, entrada: unknown): Promise<void> {
  exigeix(potGestionarOrgans(a));
  exigeixEscriptura(a);
  const o = llegeixOrgan(entrada);
  if (await nomOrganOcupat(db, a.centre.id, o.nom, organId)) throw new ErrorValidacio(["nom_ocupat"]);
  exigeix(await editaOrgan(db, a.centre.id, organId, o));
  await registrarAccio(db, a.centre.id, a.usuari.id, "edita_organ", `organ:${organId}`);
}

export async function esborraOrgan(db: Db, a: ActorComplet, organId: number): Promise<void> {
  exigeix(potGestionarOrgans(a));
  exigeixEscriptura(a);
  if (!(await esborraOrganSenseReunions(db, a.centre.id, organId))) throw new ErrorValidacio(["reunions"]);
  await registrarAccio(db, a.centre.id, a.usuari.id, "esborra_organ", `organ:${organId}`);
}

/**
 * Afegeix una persona del centre a un òrgan pel seu correu (encara que no hagi
 * entrat mai). Si encara no era professorat, rep el rol de docent.
 */
export async function afegeixMembre(db: Db, a: ActorComplet, organId: number, correu: string, rol: RolMembre): Promise<void> {
  exigeix(potGestionarOrgans(a));
  exigeixEscriptura(a);
  exigeix((ROLS_MEMBRE as readonly string[]).includes(rol));
  const organ = await organPerId(db, a.centre.id, organId);
  exigeix(organ !== null);
  const net = normalitzaCorreu(correu);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(net) || dominiDe(net) !== a.centre.domini_google) throw new ErrorValidacio(["correu"]);
  const existent = await usuariPerCorreu(db, net);
  if (existent && existent.centre_id !== a.centre.id) throw new ErrorValidacio(["correu"]);
  const u = await assegurarUsuari(db, a.centre.id, { correu: net, nom: existent?.nom ?? "", rols: existent && esProfessorat(existent.rols) ? [] : ["docent"] });
  await desaMembre(db, a.centre.id, organ.id, u.id, rol);
  await registrarAccio(db, a.centre.id, a.usuari.id, "afegeix_membre", `organ:${organ.id}:usuari:${u.id}`);
}

export async function canviaRolMembre(db: Db, a: ActorComplet, organId: number, usuariId: number, rol: RolMembre): Promise<void> {
  exigeix(potGestionarOrgans(a));
  exigeixEscriptura(a);
  exigeix((ROLS_MEMBRE as readonly string[]).includes(rol));
  const membres = await membresDe(db, a.centre.id, organId);
  exigeix(membres.some((m) => m.usuari_id === usuariId));
  await desaMembre(db, a.centre.id, organId, usuariId, rol);
  await registrarAccio(db, a.centre.id, a.usuari.id, "canvia_membre", `organ:${organId}:usuari:${usuariId}`);
}

export async function treuMembreDe(db: Db, a: ActorComplet, organId: number, usuariId: number): Promise<void> {
  exigeix(potGestionarOrgans(a));
  exigeixEscriptura(a);
  exigeix(await treuMembre(db, a.centre.id, organId, usuariId));
  await registrarAccio(db, a.centre.id, a.usuari.id, "treu_membre", `organ:${organId}:usuari:${usuariId}`);
}

export async function membresDeLOrgan(db: Db, a: ActorComplet, organId: number): Promise<MembreOrgan[]> {
  exigeix(potGestionarOrgans(a));
  return membresDe(db, a.centre.id, organId);
}

// ─── Visibilitat ─────────────────────────────────────────────────────────

export interface VistaActes {
  /** Reunions que aquesta persona pot veure, de la més recent a la més antiga. */
  reunions: Reunio[];
  /** Òrgans dels quals pot veure reunions (per filtrar). */
  organs: Organ[];
  /** Òrgans on pot convocar i redactar actes. */
  organsRedaccio: Organ[];
}

export async function vistaActes(db: Db, a: ActorComplet, filtre: { organ?: number | null; curs?: string | null } = {}): Promise<VistaActes> {
  exigeixProfessorat(a);
  const membresies = await membresiesDe(db, a.centre.id, a.usuari.id);
  const coordinacio = potGestionarOrgans(a);
  const organs = coordinacio ? await organsDelCentre(db, a.centre.id) : await organsPerIds(db, a.centre.id, membresies.map((m) => m.organ_id));
  const visibles = organs.map((o) => o.id);
  const organsFiltre = filtre.organ && visibles.includes(filtre.organ) ? [filtre.organ] : visibles;
  const totes = organsFiltre.length === 0 ? [] : await reunionsDe(db, a.centre.id, { organs: coordinacio && !filtre.organ ? null : organsFiltre, curs: filtre.curs });
  return {
    reunions: totes.filter((r) => potVeureReunio(a, r, membresies)),
    organs: organs.map(({ id, centre_id, nom, tipus, drive_carpeta_id }) => ({ id, centre_id, nom, tipus, drive_carpeta_id })),
    organsRedaccio: organs.filter((o) => potRedactarActes(a, o, membresies)),
  };
}

export interface FitxaReunio {
  reunio: Reunio;
  organ: Organ;
  /** Pot convocar, redactar, desar i publicar (sense comptar la demo). */
  potRedactar: boolean;
}

export async function fitxaReunio(db: Db, a: ActorComplet, id: number): Promise<FitxaReunio | null> {
  if (!esDelProfessorat(a)) return null;
  const reunio = await reunioPerId(db, a.centre.id, id);
  if (!reunio) return null;
  const membresies = await membresiesDe(db, a.centre.id, a.usuari.id);
  if (!potVeureReunio(a, reunio, membresies)) return null;
  const organ = await organPerId(db, a.centre.id, reunio.organ_id);
  if (!organ) return null;
  return { reunio, organ, potRedactar: potRedactarActes(a, organ, membresies) };
}

/** Reunió que aquesta persona pot redactar (si no, error de permís). */
async function reunioRedactable(db: Db, a: ActorComplet, id: number): Promise<{ reunio: Reunio; organ: Organ; membresies: Membresia[] }> {
  exigeixProfessorat(a);
  const reunio = await reunioPerId(db, a.centre.id, id);
  exigeix(reunio !== null);
  const organ = await organPerId(db, a.centre.id, reunio.organ_id);
  exigeix(organ !== null);
  const membresies = await membresiesDe(db, a.centre.id, a.usuari.id);
  exigeix(potRedactarActes(a, organ, membresies));
  return { reunio, organ, membresies };
}

// ─── Convocatòria ────────────────────────────────────────────────────────

const Punts = z.array(z.string().trim().max(LIMITS.punt)).transform((xs) => xs.filter(Boolean)).pipe(z.array(z.string()).min(1).max(LIMITS.punts));
const Hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const EsquemaConvocatoria = z.object({
  organ_id: z.coerce.number().int().positive(),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  hora_inici: Hora,
  hora_fi: z.union([Hora, z.literal("")]).optional().default(""),
  lloc: z.string().trim().max(LIMITS.lloc).optional().default(""),
  modalitat: z.enum(MODALITATS),
  tipus: z.enum(TIPUS_REUNIO),
  ordre_dia: Punts,
  comentaris: z.string().trim().max(LIMITS.comentaris).optional().default(""),
});

function dataValida(s: string): boolean {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * Invitacions de Google Calendar: les envia el compte de Bitàcola. Els textos
 * (títol i descripció, en l'idioma del centre) els prepara qui crida.
 */
export interface DepsCalendar {
  calendar: () => Promise<ClientCalendar | null>;
  text: (r: { id: number; organ: string; tipus: (typeof TIPUS_REUNIO)[number]; ordre_dia: string[]; comentaris: string }) => { titol: string; descripcio: string };
}

/** «enviada»: Google ja l'ha enviada; «sense_calendar»: el compte de Bitàcola no té el permís; «error»: Google ha fallat; «no»: no se n'ha demanat. */
export type EstatInvitacio = "enviada" | "sense_calendar" | "error" | "no";

/**
 * Convoca una reunió i, si es demana, envia la invitació de Calendar als
 * membres de l'òrgan des del compte de Bitàcola. Si la invitació falla, la
 * convocatòria queda feta igualment i es diu.
 */
export async function convoca(db: Db, a: ActorComplet, entrada: unknown, deps?: DepsCalendar & { convida: boolean }): Promise<{ id: number; invitacio: EstatInvitacio }> {
  exigeixProfessorat(a);
  exigeixEscriptura(a);
  const r = EsquemaConvocatoria.safeParse(entrada);
  if (!r.success) throw new ErrorValidacio(Array.from(new Set(r.error.issues.map((i) => String(i.path[0])))));
  if (!dataValida(r.data.data)) throw new ErrorValidacio(["data"]);
  if (r.data.hora_fi && r.data.hora_fi <= r.data.hora_inici) throw new ErrorValidacio(["hora_fi"]);
  const organ = await organPerId(db, a.centre.id, r.data.organ_id);
  exigeix(organ !== null);
  exigeix(potRedactarActes(a, organ, await membresiesDe(db, a.centre.id, a.usuari.id)));
  const id = await creaReunio(db, a.centre.id, a.usuari.id, { ...r.data, curs: a.centre.curs_actiu, hora_fi: r.data.hora_fi || null });
  await registrarAccio(db, a.centre.id, a.usuari.id, "convoca_reunio", `reunio:${id}`);
  if (!deps?.convida) return { id, invitacio: "no" };

  let invitacio: EstatInvitacio = "error";
  try {
    const calendar = await deps.calendar();
    if (!calendar) return { id, invitacio: "sense_calendar" };
    // Els membres i qui convoca (la coordinació pot convocar sense ser-ne membre).
    const convidats = Array.from(new Set([...(await correusMembres(db, a.centre.id, organ.id)), a.usuari.correu]));
    const { titol, descripcio } = deps.text({ id, organ: organ.nom, tipus: r.data.tipus, ordre_dia: r.data.ordre_dia, comentaris: r.data.comentaris });
    const e = await calendar.crea({
      titol, descripcio, lloc: r.data.lloc, data: r.data.data, horaInici: r.data.hora_inici, horaFi: r.data.hora_fi || horaFiPerDefecte(r.data.hora_inici), convidats,
    });
    await desaInvitacio(db, a.centre.id, id, e.id);
    await registrarAccio(db, a.centre.id, a.usuari.id, "envia_invitacio", `reunio:${id}`);
    invitacio = "enviada";
  } catch (e) {
    // Només el codi: ni correus ni contingut als registres.
    console.error("Invitació de Calendar:", e instanceof ErrorGoogle ? e.codi : "error");
  }
  return { id, invitacio };
}

/** L'ordre del dia nou també es posa a l'esdeveniment, sense tornar a enviar correus. */
export async function canviaOrdreDia(db: Db, a: ActorComplet, id: number, punts: unknown, deps?: DepsCalendar): Promise<string[]> {
  exigeixEscriptura(a);
  const { reunio } = await reunioRedactable(db, a, id);
  const r = Punts.safeParse(punts);
  if (!r.success) throw new ErrorValidacio(["ordre_dia"]);
  exigeix(reunio.estat !== "publicada" && (await desaOrdreDia(db, a.centre.id, id, r.data)));
  if (deps && reunio.calendar_event_id) {
    try {
      const calendar = await deps.calendar();
      const { descripcio } = deps.text({ id, organ: reunio.organ_nom, tipus: reunio.tipus, ordre_dia: r.data, comentaris: reunio.comentaris });
      await calendar?.actualitza(reunio.calendar_event_id, { descripcio }, false);
    } catch (e) {
      console.error("Actualització de Calendar:", e instanceof ErrorGoogle ? e.codi : "error");
    }
  }
  return r.data;
}

/** Anul·la la convocatòria i, si se'n va enviar la invitació, l'anul·la també al calendari dels convidats. */
export async function anullaConvocatoria(db: Db, a: ActorComplet, id: number, deps?: Pick<DepsCalendar, "calendar">): Promise<{ invitacio: "anullada" | "error" | "no" }> {
  exigeixEscriptura(a);
  const { reunio } = await reunioRedactable(db, a, id);
  if (reunio.estat !== "convocada" || !(await esborraConvocatoria(db, a.centre.id, id))) throw new ErrorValidacio(["estat"]);
  await registrarAccio(db, a.centre.id, a.usuari.id, "anulla_reunio", `reunio:${id}`);
  if (!reunio.calendar_event_id || !deps) return { invitacio: "no" };
  try {
    const calendar = await deps.calendar();
    if (!calendar) return { invitacio: "error" };
    await calendar.cancela(reunio.calendar_event_id);
    return { invitacio: "anullada" };
  } catch (e) {
    console.error("Anul·lació de Calendar:", e instanceof ErrorGoogle ? e.codi : "error");
    return { invitacio: "error" };
  }
}

// ─── Redacció de l'acta ──────────────────────────────────────────────────

/** Les persones de l'òrgan, per passar llista. Només per a qui redacta. */
export async function membresPerPassarLlista(db: Db, a: ActorComplet, id: number): Promise<{ reunio: Reunio; organ: Organ; membres: MembreOrgan[] }> {
  const { reunio, organ } = await reunioRedactable(db, a, id);
  return { reunio, organ, membres: await membresDe(db, a.centre.id, organ.id) };
}

/**
 * Per a la IA: els noms que l'anonimitzador ha de treure i la data de la reunió.
 * Només qui redacta l'acta d'aquesta reunió.
 */
export async function dadesPerIa(db: Db, a: ActorComplet, id: number): Promise<{ noms: string[]; dataReunio: string }> {
  const { reunio } = await reunioRedactable(db, a, id);
  return { noms: await nomsDelCentre(db, a.centre.id), dataReunio: reunio.data };
}

export async function nomsPerIa(db: Db, a: ActorComplet, id: number): Promise<string[]> {
  return (await dadesPerIa(db, a, id)).noms;
}

const Llista = (max: number) => z.array(z.string().trim().max(LIMITS.element)).max(max * 2).transform((xs) => xs.filter(Boolean).slice(0, max));

export const EsquemaResum = z.object({
  resum_executiu: z.string().trim().max(LIMITS.resum),
  temes_principals: Llista(LIMITS.temes),
  acords: z.array(z.object({ text: z.string().trim().max(LIMITS.element), tipus: z.enum(TIPUS_ACORD) })).max(LIMITS.acords * 2)
    .transform((xs) => xs.filter((x) => x.text).slice(0, LIMITS.acords)),
  tasques_pendents: Llista(LIMITS.tasques),
  propera_reunio: z.object({
    data: z.string().refine(esDataReal),
    hora: z.string().regex(RE_HORA).nullable().optional().default(null),
  }).nullable().optional().default(null),
});

const EsquemaActa = z.object({
  ordre_dia: Punts,
  assistencia: z.array(z.object({
    usuari_id: z.number().int().positive(),
    estat: z.enum(ESTATS_ASSISTENCIA),
    motiu: z.string().trim().max(LIMITS.motiu).optional().default(""),
  })).max(500),
  altres_assistents: z.string().trim().max(LIMITS.altres).optional().default(""),
  secretari_id: z.number().int().positive().nullable().optional().default(null),
  text: z.string().max(LIMITS.text).transform((s) => s.replace(/\r\n/g, "\n").trim()).pipe(z.string().min(1)),
  ia_revisio: z.boolean().optional().default(false),
  resum: EsquemaResum.nullable().optional().default(null),
  ia_resum: z.boolean().optional().default(false),
});
export type EntradaActa = z.input<typeof EsquemaActa>;

/**
 * El resum queda a l'arxiu de Bitàcola: no hi pot haver noms, correus ni
 * telèfons. Es comprova amb els noms que Bitàcola coneix (el mateix A0 que
 * protegeix la IA); si n'hi ha, qui redacta l'ha de treure.
 */
function resumSenseDadesPersonals(resum: ResumActa, noms: string[]): boolean {
  const tot = [resum.resum_executiu, ...resum.temes_principals, ...resum.acords.map((x) => x.text), ...resum.tasques_pendents].join("\n");
  return anonimitza(tot, noms).taula.length === 0;
}

export interface ActaPreparada {
  reunio: Reunio;
  organ: Organ;
  dades: {
    ordreDia: string[];
    presents: string[];
    excusats: { nom: string; motiu: string }[];
    absents: string[];
    altres: string;
    text: string;
    resum: ResumActa | null;
    cap: string | null;
    secretari: string | null;
    convocant: string;
    iaRevisio: boolean;
    iaResum: boolean;
  };
}

/**
 * Valida el que envia qui redacta i hi posa els noms de la base de dades (mai
 * els que arriben del navegador). No desa res: el fa servir el Word i el Drive.
 */
export async function preparaActa(db: Db, a: ActorComplet, id: number, entrada: unknown): Promise<ActaPreparada> {
  const { reunio, organ } = await reunioRedactable(db, a, id);
  if (reunio.estat === "publicada") throw new ErrorValidacio(["estat"]);
  const r = EsquemaActa.safeParse(entrada);
  if (!r.success) throw new ErrorValidacio(Array.from(new Set(r.error.issues.map((i) => String(i.path[0])))));
  const e = r.data;
  const membres = await membresDe(db, a.centre.id, organ.id);
  const perId = new Map(membres.map((m) => [m.usuari_id, m]));
  // Cada persona un sol cop i només de l'òrgan.
  const vistos = new Set<number>();
  for (const x of e.assistencia) {
    if (!perId.has(x.usuari_id) || vistos.has(x.usuari_id)) throw new ErrorValidacio(["assistencia"]);
    vistos.add(x.usuari_id);
  }
  const nomDe = (uid: number) => perId.get(uid)!.nom || perId.get(uid)!.correu;
  const presents = e.assistencia.filter((x) => x.estat === "present").map((x) => nomDe(x.usuari_id));
  if (e.secretari_id !== null && !e.assistencia.some((x) => x.usuari_id === e.secretari_id && x.estat === "present")) throw new ErrorValidacio(["secretari"]);
  if (e.resum && !resumSenseDadesPersonals(e.resum, await nomsDelCentre(db, a.centre.id))) throw new ErrorValidacio(["resum_noms"]);
  if (e.resum?.propera_reunio && e.resum.propera_reunio.data <= reunio.data) throw new ErrorValidacio(["propera"]);
  const cap = membres.find((m) => m.rol === "cap");
  return {
    reunio, organ,
    dades: {
      ordreDia: e.ordre_dia,
      presents,
      excusats: e.assistencia.filter((x) => x.estat === "excusat").map((x) => ({ nom: nomDe(x.usuari_id), motiu: x.motiu })),
      absents: e.assistencia.filter((x) => x.estat === "absent").map((x) => nomDe(x.usuari_id)),
      altres: e.altres_assistents,
      text: e.text,
      resum: e.resum,
      cap: cap ? cap.nom || cap.correu : reunio.convocant_nom,
      secretari: e.secretari_id === null ? null : nomDe(e.secretari_id),
      convocant: reunio.convocant_nom ?? (cap ? cap.nom || cap.correu : ""),
      iaRevisio: e.ia_revisio,
      iaResum: e.ia_resum && e.resum !== null,
    },
  };
}

/** Genera el Word a partir de l'acta preparada. Es passa des de fora: el servei no depèn de la llibreria. */
export type GeneraDocx = (p: ActaPreparada, numero: number | null) => Promise<{ contingut: Buffer; nom: string }>;

/**
 * Desa l'acta al Drive del centre (a «<carpeta de l'òrgan>/Actes <curs>») i,
 * a Bitàcola, només els recomptes, el resum sense noms i l'enllaç. Si ja
 * s'havia desat, se substitueix el mateix document.
 */
export async function desaAlDrive(
  db: Db, a: ActorComplet, id: number, entrada: unknown, deps: { drive: () => Promise<ClientDriveActes>; genera: GeneraDocx; nomSubcarpeta: (curs: string) => string },
): Promise<{ url: string; numero: number }> {
  exigeixEscriptura(a);
  const p = await preparaActa(db, a, id, entrada);
  if (!p.organ.drive_carpeta_id) throw new ErrorValidacio(["carpeta"]);
  const drive = await deps.drive();
  const carpeta = await drive.carpeta(p.organ.drive_carpeta_id);
  if (!carpeta.potEscriure) throw new ErrorGoogle("permis", 403);
  const numero = await assignaNumero(db, a.centre.id, id);
  const { contingut, nom } = await deps.genera(p, numero);
  const subcarpeta = await drive.subcarpeta(carpeta.id, deps.nomSubcarpeta(p.reunio.curs));
  const fitxer = await drive.desa({ carpetaId: subcarpeta, nom, contingut, fitxerId: p.reunio.drive_fitxer_id });
  exigeix(await desaActa(db, a.centre.id, id, {
    ordre_dia: p.dades.ordreDia,
    num_presents: p.dades.presents.length, num_excusats: p.dades.excusats.length, num_absents: p.dades.absents.length,
    resum: p.dades.resum, ia_revisio: p.dades.iaRevisio, ia_resum: p.dades.iaResum,
    drive_fitxer_id: fitxer.id, drive_url: fitxer.url,
  }));
  await registrarAccio(db, a.centre.id, a.usuari.id, "desa_acta_drive", `reunio:${id}`);
  return { url: fitxer.url, numero };
}

/** Publicar és una acció a part: fins aleshores l'acta no surt a l'arxiu dels membres. */
export async function publica(db: Db, a: ActorComplet, id: number): Promise<void> {
  exigeixEscriptura(a);
  await reunioRedactable(db, a, id);
  if (!(await publicaActa(db, a.centre.id, id))) throw new ErrorValidacio(["estat"]);
  await registrarAccio(db, a.centre.id, a.usuari.id, "publica_acta", `reunio:${id}`);
}

export { ErrorPermis };
