/**
 * Acció tutorial (FML_02): grups de tutoria, registre d'entrevistes i dades
 * agregades. Cada funció comprova els permisos abans de tocar res. Sense
 * dependències de Next: es prova amb la base de dades de tests i un Drive simulat.
 *
 * Què es desa a Bitàcola: de cada entrevista, la data, el canal, amb qui, i els
 * motius i acords marcats. El text (informació rellevant i acords lliures) va
 * només al document FML_02 de l'alumne, al Drive del centre.
 */
import { z } from "zod";
import { idCarpetaDrive } from "@/lib/actes/domini";
import { exigeix, exigeixEscriptura, potGestionarCentre, potPortarGrupTutoria, teRol } from "@/lib/auth/permisos";
import { registrarAccio } from "@/lib/db/registre";
import {
  alumneEsDelGrup, alumnesDelGrup, assegurarGrupTutoria, carpetaTutoria, creaEntrevista, desaCarpetaTutoria, desaDocument, distribucioPerEtapa, documentDe,
  entrevistesDe, esborraGrupTutoriaBuit, grupsTutoriaDe, grupTutoriaPerId, recomptesPerEtapa, substitueixAlumnes,
  type AlumneTutoria, type Entrevista, type GrupTutoria, type RecompteEtapa,
} from "@/lib/db/tutoria";
import { assegurarUsuari, usuariPerId } from "@/lib/db/usuaris";
import type { Db } from "@/lib/db/tipus";
import { dominiDe } from "@/lib/domini";
import type { AlumneClassroom } from "@/lib/google/api";
import type { ClientDriveActes } from "@/lib/google/compte-actes";
import { ErrorGoogle } from "@/lib/google/api";
import { ACORDS, CANALS, ETAPES, INTERLOCUTORS, LIMITS_TUTORIA, MINIM_GRUPS_AGREGAT, MOTIUS, nomCarpetaAlumne, type Etapa } from "@/lib/tutoria/domini";
import type { ActorComplet } from "./alumne";
import { ErrorValidacio } from "./alumne";

function exigeixTutor(a: ActorComplet): void {
  exigeix(teRol(a, "tutor"));
}

async function grupPropi(db: Db, a: ActorComplet, grupId: number): Promise<GrupTutoria> {
  exigeixTutor(a);
  const g = await grupTutoriaPerId(db, a.centre.id, grupId);
  exigeix(g !== null && potPortarGrupTutoria(a, g));
  return g;
}

// ─── Grups ───────────────────────────────────────────────────────────────

export interface PanellGrup {
  grup: GrupTutoria;
  alumnes: AlumneTutoria[];
  /** Alumnes amb almenys una entrevista aquest curs. */
  ambEntrevista: number;
  entrevistes: number;
}

/** Els grups de tutoria del tutor (curs actiu), amb l'alumnat i les xifres pròpies. */
export async function panellTutoria(db: Db, a: ActorComplet): Promise<PanellGrup[]> {
  exigeixTutor(a);
  const grups = await grupsTutoriaDe(db, a.centre.id, a.usuari.id, a.centre.curs_actiu);
  return Promise.all(grups.map(async (grup) => {
    const alumnes = await alumnesDelGrup(db, a.centre.id, grup.id, a.centre.curs_actiu);
    return { grup, alumnes, ambEntrevista: alumnes.filter((x) => x.entrevistes > 0).length, entrevistes: alumnes.reduce((n, x) => n + x.entrevistes, 0) };
  }));
}

const EsquemaImporta = z.object({
  curs_classroom: z.string().trim().min(1).max(100),
  nom: z.string().trim().min(1).max(200),
  etapa: z.enum(ETAPES),
});

/**
 * Importa (o torna a llegir) un grup de tutoria des d'un curs de Classroom.
 * Només comptes del domini del centre; els altres es compten i no entren.
 */
export async function importaGrupTutoria(
  db: Db, a: ActorComplet, entrada: unknown, llegeixAlumnes: (cursId: string) => Promise<AlumneClassroom[]>,
): Promise<{ grup: GrupTutoria; alumnes: number; foraDeDomini: number }> {
  exigeixTutor(a);
  exigeixEscriptura(a);
  const r = EsquemaImporta.safeParse(entrada);
  if (!r.success) throw new ErrorValidacio(Array.from(new Set(r.error.issues.map((i) => String(i.path[0])))));
  const grup = await assegurarGrupTutoria(db, a.centre.id, { tutor_id: a.usuari.id, nom: r.data.nom, curs: a.centre.curs_actiu, etapa: r.data.etapa, classroom_curs_id: r.data.curs_classroom });
  const res = await llegeixGrup(db, a, grup, llegeixAlumnes);
  await registrarAccio(db, a.centre.id, a.usuari.id, "importa_grup_tutoria", `grup_tutoria:${grup.id}`);
  return { grup, ...res };
}

export async function actualitzaGrupTutoria(db: Db, a: ActorComplet, grupId: number, llegeixAlumnes: (cursId: string) => Promise<AlumneClassroom[]>): Promise<{ alumnes: number; foraDeDomini: number }> {
  exigeixEscriptura(a);
  const grup = await grupPropi(db, a, grupId);
  return llegeixGrup(db, a, grup, llegeixAlumnes);
}

async function llegeixGrup(db: Db, a: ActorComplet, grup: GrupTutoria, llegeixAlumnes: (cursId: string) => Promise<AlumneClassroom[]>) {
  if (!grup.classroom_curs_id) throw new ErrorValidacio(["curs_classroom"]);
  const llista = await llegeixAlumnes(grup.classroom_curs_id);
  const ids: number[] = [];
  let foraDeDomini = 0;
  for (const x of llista) {
    if (!x.correu || dominiDe(x.correu) !== a.centre.domini_google) { foraDeDomini += 1; continue; }
    ids.push((await assegurarUsuari(db, a.centre.id, { correu: x.correu, nom: x.nom })).id);
  }
  await substitueixAlumnes(db, a.centre.id, grup.id, ids);
  return { alumnes: ids.length, foraDeDomini };
}

export async function esborraGrupTutoria(db: Db, a: ActorComplet, grupId: number): Promise<void> {
  exigeixEscriptura(a);
  await grupPropi(db, a, grupId);
  if (!(await esborraGrupTutoriaBuit(db, a.centre.id, grupId, a.usuari.id))) throw new ErrorValidacio(["entrevistes"]);
  await registrarAccio(db, a.centre.id, a.usuari.id, "esborra_grup_tutoria", `grup_tutoria:${grupId}`);
}

// ─── Entrevistes ─────────────────────────────────────────────────────────

export interface ContextAlumne {
  grup: GrupTutoria;
  alumne: { id: number; nom: string; correu: string };
  /** Entrevistes anteriors (també d'altres cursos), només metadades. */
  anteriors: Entrevista[];
  driveUrl: string | null;
}

/** El que el tutor veu abans d'una entrevista: les anteriors i l'enllaç al document. Queda registrat. */
export async function contextAlumne(db: Db, a: ActorComplet, grupId: number, alumneId: number): Promise<ContextAlumne> {
  const grup = await grupPropi(db, a, grupId);
  exigeix(await alumneEsDelGrup(db, a.centre.id, grup.id, alumneId));
  const u = await usuariPerId(db, a.centre.id, alumneId);
  exigeix(u !== null);
  const [anteriors, document] = await Promise.all([entrevistesDe(db, a.centre.id, alumneId), documentDe(db, a.centre.id, alumneId)]);
  if (!a.centre.es_demo) await registrarAccio(db, a.centre.id, a.usuari.id, "veu_tutoria", `usuari:${alumneId}`);
  return { grup, alumne: { id: u.id, nom: u.nom || u.correu, correu: u.correu }, anteriors, driveUrl: document?.drive_url ?? null };
}

/** Noms per a l'anonimitzador: l'alumne i les persones del centre que Bitàcola coneix. */
export async function nomsPerIaTutoria(db: Db, a: ActorComplet, grupId: number, alumneId: number, nomsCentre: () => Promise<string[]>): Promise<string[]> {
  const grup = await grupPropi(db, a, grupId);
  exigeix(await alumneEsDelGrup(db, a.centre.id, grup.id, alumneId));
  return nomsCentre();
}

const EsquemaEntrevista = z.object({
  grup_id: z.number().int().positive(),
  alumne_id: z.number().int().positive(),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  canal: z.enum(CANALS),
  interlocutors: z.array(z.enum(INTERLOCUTORS)).min(1).max(INTERLOCUTORS.length),
  motius: z.array(z.enum(MOTIUS)).max(MOTIUS.length),
  informacio: z.string().max(LIMITS_TUTORIA.informacio).transform((s) => s.replace(/\r\n/g, "\n").trim()).pipe(z.string().min(1)),
  acords: z.array(z.enum(ACORDS)).max(ACORDS.length),
  acords_lliures: z.string().max(LIMITS_TUTORIA.acordsLliures).optional().default("").transform((s) => s.trim()),
  ia_redaccio: z.boolean().optional().default(false),
});
export type EntradaEntrevista = z.input<typeof EsquemaEntrevista>;

function dataValida(s: string, avui: string): boolean {
  const d = new Date(`${s}T00:00:00Z`);
  // Una entrevista ja s'ha fet: no pot ser del futur.
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && s <= avui;
}

export interface EntrevistaPreparada {
  grup: GrupTutoria;
  alumne: { id: number; nom: string; correu: string };
  tutor: string;
  dades: z.output<typeof EsquemaEntrevista>;
}

/** Valida l'entrevista i hi posa els noms de la base de dades. No desa res. */
export async function preparaEntrevista(db: Db, a: ActorComplet, entrada: unknown, avui: string): Promise<EntrevistaPreparada> {
  const r = EsquemaEntrevista.safeParse(entrada);
  if (!r.success) throw new ErrorValidacio(Array.from(new Set(r.error.issues.map((i) => String(i.path[0])))));
  if (!dataValida(r.data.data, avui)) throw new ErrorValidacio(["data"]);
  const grup = await grupPropi(db, a, r.data.grup_id);
  exigeix(await alumneEsDelGrup(db, a.centre.id, grup.id, r.data.alumne_id));
  const u = await usuariPerId(db, a.centre.id, r.data.alumne_id);
  exigeix(u !== null);
  const dades = { ...r.data, interlocutors: Array.from(new Set(r.data.interlocutors)), motius: Array.from(new Set(r.data.motius)), acords: Array.from(new Set(r.data.acords)) };
  return { grup, alumne: { id: u.id, nom: u.nom || u.correu, correu: u.correu }, tutor: a.usuari.nom || a.usuari.correu, dades };
}

export interface GeneradorsFml02 {
  /** Document nou amb la capçalera i aquesta entrevista. */
  nou(p: EntrevistaPreparada): Promise<Buffer>;
  /** Afegeix l'entrevista a un document que ja existeix. */
  afegeix(existent: Uint8Array, p: EntrevistaPreparada): Promise<Buffer>;
  nomFitxer(p: EntrevistaPreparada): string;
}

/**
 * Afegeix l'entrevista al document FML_02 de l'alumne al Drive (el crea si encara
 * no en té, dins de «<carpeta de tutoria>/<alumne>») i, a Bitàcola, en desa només
 * les metadades. Si el document s'ha perdut del Drive, se'n crea un de nou.
 */
export async function desaEntrevista(
  db: Db, a: ActorComplet, entrada: unknown, avui: string, deps: { drive: () => Promise<ClientDriveActes>; fml02: GeneradorsFml02 },
): Promise<{ url: string; nou: boolean }> {
  exigeixEscriptura(a);
  const p = await preparaEntrevista(db, a, entrada, avui);
  const arrel = await carpetaTutoria(db, a.centre.id);
  if (!arrel) throw new ErrorValidacio(["carpeta"]);
  const drive = await deps.drive();
  let document = await documentDe(db, a.centre.id, p.alumne.id);
  let existent: Uint8Array | null = null;
  if (document) {
    try {
      existent = await drive.baixa(document.drive_fitxer_id);
    } catch (e) {
      // Algú l'ha esborrat o mogut fora de l'abast del compte: se'n fa un de nou.
      if (!(e instanceof ErrorGoogle && e.codi === "no_trobat")) throw e;
      document = null;
    }
  }
  let fitxer;
  if (document && existent) {
    fitxer = await drive.desa({ carpetaId: document.drive_carpeta_id, nom: deps.fml02.nomFitxer(p), contingut: await deps.fml02.afegeix(existent, p), fitxerId: document.drive_fitxer_id });
  } else {
    const info = await drive.carpeta(arrel);
    if (!info.potEscriure) throw new ErrorGoogle("permis", 403);
    const carpetaAlumne = await drive.subcarpeta(arrel, nomCarpetaAlumne(p.alumne.nom, p.alumne.correu));
    fitxer = await drive.desa({ carpetaId: carpetaAlumne, nom: deps.fml02.nomFitxer(p), contingut: await deps.fml02.nou(p) });
    document = { alumne_id: p.alumne.id, drive_carpeta_id: carpetaAlumne, drive_fitxer_id: fitxer.id, drive_url: fitxer.url };
  }
  await desaDocument(db, a.centre.id, { ...document, drive_fitxer_id: fitxer.id, drive_url: fitxer.url });
  const d = p.dades;
  await creaEntrevista(db, a.centre.id, {
    grup_id: p.grup.id, alumne_id: p.alumne.id, tutor_id: a.usuari.id, curs: a.centre.curs_actiu, etapa: p.grup.etapa, data: d.data, canal: d.canal,
    interlocutors: d.interlocutors, motius: d.motius, acords: d.acords, acords_lliures: d.acords_lliures.length > 0, ia_redaccio: d.ia_redaccio,
  });
  await registrarAccio(db, a.centre.id, a.usuari.id, "desa_entrevista", `usuari:${p.alumne.id}`);
  return { url: fitxer.url, nou: !existent };
}

// ─── Coordinació: dades agregades per etapa ──────────────────────────────

export interface AgregatEtapa extends RecompteEtapa {
  /** false si l'etapa té menys grups del mínim: no se'n mostren xifres. */
  visible: boolean;
  distribucio: { canal: Record<string, number>; interlocutor: Record<string, number>; motiu: Record<string, number> };
}

/**
 * Cobertura i distribucions per etapa, mai per tutor ni per grup. Una etapa amb
 * menys de MINIM_GRUPS_AGREGAT grups no mostra cap xifra (es podria deduir la
 * feina d'un tutor concret).
 */
export async function agregatTutoria(db: Db, a: ActorComplet): Promise<AgregatEtapa[]> {
  exigeix(potGestionarCentre(a, a.centre.id));
  const [recomptes, distribucio] = await Promise.all([recomptesPerEtapa(db, a.centre.id, a.centre.curs_actiu), distribucioPerEtapa(db, a.centre.id, a.centre.curs_actiu)]);
  return recomptes.filter((r) => r.grups > 0).map((r) => {
    const visible = r.grups >= MINIM_GRUPS_AGREGAT;
    const de = (dimensio: "canal" | "interlocutor" | "motiu") =>
      Object.fromEntries(distribucio.filter((x) => x.etapa === r.etapa && x.dimensio === dimensio).map((x) => [x.valor, x.n]));
    return visible
      ? { ...r, visible, distribucio: { canal: de("canal"), interlocutor: de("interlocutor"), motiu: de("motiu") } }
      : { etapa: r.etapa as Etapa, grups: r.grups, alumnes: 0, alumnes_amb_entrevista: 0, entrevistes: 0, visible, distribucio: { canal: {}, interlocutor: {}, motiu: {} } };
  });
}

/** La coordinació indica la carpeta de tutoria del Drive (enllaç o identificador; buit per treure-la). */
export async function canviaCarpetaTutoria(db: Db, a: ActorComplet, valor: string): Promise<string | null> {
  exigeix(potGestionarCentre(a, a.centre.id));
  exigeixEscriptura(a);
  const carpeta = valor.trim() ? idCarpetaDrive(valor) : null;
  if (valor.trim() && !carpeta) throw new ErrorValidacio(["carpeta"]);
  await desaCarpetaTutoria(db, a.centre.id, carpeta);
  await registrarAccio(db, a.centre.id, a.usuari.id, "canvia_carpeta_tutoria");
  return carpeta;
}
