/**
 * El que poden fer el tutor i la coordinació. Cada funció comprova els
 * permisos abans de tocar res. Sense dependències de Next.
 */
import { z } from "zod";
import { IDIOMES } from "@/config/lloc";
import { exigeix, exigeixEscriptura, potGestionarCentre, potGestionarUsuaris, potVeureTreball, teRol } from "@/lib/auth/permisos";
import { editarCentre } from "@/lib/db/centres";
import { darrerLliurament, declaracioDelTreball, fitxersDelTreball } from "@/lib/db/lliuraments";
import { filesPanell, senseActivitat, type FilaPanell } from "@/lib/db/panell";
import { sessionsDelTreball } from "@/lib/db/registre-ia";
import { registrarAccio } from "@/lib/db/registre";
import { esborrarGrupBuit, grupPerId, treballPerId, treballsAmbDades } from "@/lib/db/treballs";
import { assegurarUsuari, canviarRols, usuariPerCorreu, usuariPerId } from "@/lib/db/usuaris";
import type { Db, Declaracio, FitxerTreball, Grup, LliuramentResum, SessioIa, Treball, Usuari } from "@/lib/db/tipus";
import { dominiDe, normalitzaCorreu, type Rol } from "@/lib/domini";
import type { ActorComplet } from "./alumne";
import { ErrorValidacio } from "./alumne";

// ─── Tutor ───────────────────────────────────────────────────────────────

/** Panell del tutor: els treballs dels seus grups (TR i altres) del curs actiu. */
export async function panellDelTutor(db: Db, a: ActorComplet): Promise<FilaPanell[]> {
  exigeix(teRol(a, "tutor"));
  return filesPanell(db, a.centre.id, a.centre.curs_actiu, { tutorId: a.usuari.id });
}

export interface Fitxa {
  treball: Treball;
  /** El grup (la tasca de Classroom) del treball, si encara existeix. */
  grup: Grup | null;
  alumne: Usuari;
  tutor: Usuari | null;
  sessions: SessioIa[];
  fitxers: FitxerTreball[];
  lliurament: LliuramentResum | null;
  declaracio: Declaracio | null;
}

/** Tot el que es veu d'un treball. La fa servir l'alumne (el seu), el tutor (els seus) i la coordinació. */
export async function fitxaDelTreball(db: Db, a: ActorComplet, treballId: number, opcions: { registra?: boolean } = {}): Promise<Fitxa | null> {
  const treball = await treballPerId(db, a.centre.id, treballId);
  if (!treball || !potVeureTreball(a, treball)) return null;
  const [grup, alumne, tutor, sessions, fitxers, lliurament, declaracio] = await Promise.all([
    treball.grup_id ? grupPerId(db, a.centre.id, treball.grup_id) : Promise.resolve(null),
    usuariPerId(db, a.centre.id, treball.alumne_id),
    treball.tutor_id ? usuariPerId(db, a.centre.id, treball.tutor_id) : Promise.resolve(null),
    sessionsDelTreball(db, treball.id),
    fitxersDelTreball(db, treball.id),
    darrerLliurament(db, treball.id),
    declaracioDelTreball(db, treball.id),
  ]);
  if (!alumne) return null;
  // Queda constància de qui consulta la fitxa d'un alumne (a la demo no s'escriu res).
  if (opcions.registra && !a.centre.es_demo && treball.alumne_id !== a.usuari.id) {
    await registrarAccio(db, a.centre.id, a.usuari.id, "veu_fitxa", `treball:${treball.id}`);
  }
  return { treball, grup, alumne, tutor, sessions, fitxers, lliurament, declaracio };
}

/**
 * Esborra un grup importat per error. Només el seu tutor, mai a la demo, i
 * només si cap alumne del grup hi ha deixat res (sessions, declaració o
 * lliurament): el registre de l'alumnat no s'esborra des d'aquí. A Classroom
 * no es toca res.
 */
export async function esborraGrup(db: Db, a: ActorComplet, grupId: number): Promise<{ treballs: number }> {
  exigeix(teRol(a, "tutor"));
  exigeixEscriptura(a);
  const grup = await grupPerId(db, a.centre.id, grupId);
  exigeix(grup !== null && grup.tutor_id === a.usuari.id);
  if ((await treballsAmbDades(db, a.centre.id, grup.id)) > 0) throw new ErrorValidacio(["dades"]);
  const r = await esborrarGrupBuit(db, a.centre.id, grup.id, a.usuari.id);
  exigeix(r.esborrat);
  await registrarAccio(db, a.centre.id, a.usuari.id, "esborra_grup", `grup:${grup.id}`);
  return { treballs: r.treballs };
}

// ─── Coordinació ─────────────────────────────────────────────────────────

export interface ResumTutor {
  tutor_id: number | null;
  tutor_nom: string | null;
  treballs: number;
  en_curs: number;
  lliurats: number;
  sense_activitat: number;
  sense_registre: number;
}

export interface EstatCurs {
  files: FilaPanell[];
  tutors: ResumTutor[];
  totals: { treballs: number; lliurats: number; pendents: number; sense_activitat: number; sense_registre: number };
}

/**
 * Estat de tots els TR del curs actiu, amb el resum per tutor. Només els TR: els
 * altres treballs d'aula són cosa del seu docent i la coordinació no els veu.
 */
export async function estatDelCurs(db: Db, a: ActorComplet, ara: Date = new Date()): Promise<EstatCurs> {
  exigeix(potGestionarCentre(a, a.centre.id));
  const files = await filesPanell(db, a.centre.id, a.centre.curs_actiu, { tipus: "tr" });
  const perTutor = new Map<number | null, ResumTutor>();
  for (const f of files) {
    let r = perTutor.get(f.tutor_id);
    if (!r) {
      r = { tutor_id: f.tutor_id, tutor_nom: f.tutor_nom, treballs: 0, en_curs: 0, lliurats: 0, sense_activitat: 0, sense_registre: 0 };
      perTutor.set(f.tutor_id, r);
    }
    r.treballs += 1;
    if (f.estat === "en_curs") r.en_curs += 1; else r.lliurats += 1;
    if (senseActivitat(f, ara)) r.sense_activitat += 1;
    if (f.sessions === 0) r.sense_registre += 1;
  }
  const tutors = Array.from(perTutor.values()).sort((x, y) => (x.tutor_nom ?? "").localeCompare(y.tutor_nom ?? ""));
  const suma = (k: keyof Omit<ResumTutor, "tutor_id" | "tutor_nom">) => tutors.reduce((n, t) => n + t[k], 0);
  return {
    files, tutors,
    totals: { treballs: files.length, lliurats: suma("lliurats"), pendents: suma("en_curs"), sense_activitat: suma("sense_activitat"), sense_registre: suma("sense_registre") },
  };
}

const EsquemaConfiguracio = z.object({
  curs_actiu: z.string().trim().regex(/^\d{4}-\d{4}$/),
  data_inici: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal("")]).optional().default(""),
  data_lliurament: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal("")]),
  idioma_defecte: z.enum(IDIOMES as readonly ["ca", "es"]),
  termini_esborrat_mesos: z.coerce.number().int().min(1).max(60),
  llindar_salt_paraules: z.coerce.number().int().min(100).max(20000),
  llindar_salt_minuts: z.coerce.number().int().min(1).max(240),
});

export async function desaConfiguracio(db: Db, a: ActorComplet, entrada: unknown): Promise<void> {
  exigeix(potGestionarUsuaris(a));
  exigeixEscriptura(a);
  const r = EsquemaConfiguracio.safeParse(entrada);
  if (!r.success) throw new ErrorValidacio(Array.from(new Set(r.error.issues.map((i) => String(i.path[0])))));
  // El TR ha de començar abans del lliurament.
  if (r.data.data_inici && r.data.data_lliurament && r.data.data_inici >= r.data.data_lliurament) throw new ErrorValidacio(["data_inici"]);
  await editarCentre(db, a.centre.id, { ...r.data, data_inici: r.data.data_inici || null, data_lliurament: r.data.data_lliurament || null });
  await registrarAccio(db, a.centre.id, a.usuari.id, "desa_configuracio");
}

/** Dona o treu els rols de docent, tutor i coordinació a una persona del centre (l'admin es manté). */
export async function canviaRolsDocent(db: Db, a: ActorComplet, usuariId: number, rols: { docent?: boolean; tutor: boolean; coordinacio: boolean }): Promise<void> {
  exigeix(potGestionarUsuaris(a));
  exigeixEscriptura(a);
  const u = await usuariPerId(db, a.centre.id, usuariId);
  exigeix(u !== null);
  // Ningú no es treu a si mateix la gestió: el centre es podria quedar sense qui el gestioni.
  if (u.id === a.usuari.id && !rols.coordinacio && !u.rols.includes("admin")) throw new ErrorValidacio(["coordinacio"]);
  const nous = new Set<Rol>(u.rols.filter((r) => r === "alumne" || r === "admin"));
  if (rols.docent) nous.add("docent");
  if (rols.tutor) nous.add("tutor");
  if (rols.coordinacio) nous.add("coordinacio");
  if (nous.size === 0) nous.add("alumne");
  await canviarRols(db, a.centre.id, u.id, Array.from(nous));
  await registrarAccio(db, a.centre.id, a.usuari.id, "canvia_rols", `usuari:${u.id}`);
}

/** Afegeix un docent pel seu correu del centre (encara que no hagi entrat mai). */
export async function afegeixDocent(db: Db, a: ActorComplet, correu: string, rol: "docent" | "tutor" | "coordinacio"): Promise<Usuari> {
  exigeix(potGestionarUsuaris(a));
  exigeixEscriptura(a);
  const net = normalitzaCorreu(correu);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(net) || dominiDe(net) !== a.centre.domini_google) throw new ErrorValidacio(["correu"]);
  const existent = await usuariPerCorreu(db, net);
  if (existent && existent.centre_id !== a.centre.id) throw new ErrorValidacio(["correu"]);
  const u = await assegurarUsuari(db, a.centre.id, { correu: net, nom: existent?.nom ?? "", rols: [rol] });
  await registrarAccio(db, a.centre.id, a.usuari.id, "afegeix_docent", `usuari:${u.id}`);
  return u;
}
