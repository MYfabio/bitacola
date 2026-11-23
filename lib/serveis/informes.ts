/**
 * Informes de l'equip docent per preparar una entrevista amb la família.
 *
 *  - La coordinació (o l'admin) enllaça el quadrant del centre: Bitàcola en treu
 *    quin docent fa cada matèria a cada grup i resol una vegada els noms que no
 *    reconeix.
 *  - El tutor demana a l'equip docent d'un alumne com li va abans d'una entrevista.
 *  - Cada docent respon amb opcions tancades i, si vol, una nota curta.
 *  - El tutor ho veu tot junt, en pot demanar una proposta de resum a la IA i ho
 *    desa en un Word a la carpeta de tutoria de l'alumne. En desar-lo, les notes
 *    lliures s'esborren de Bitàcola.
 *
 * Cada funció comprova els permisos abans de tocar res. Sense dependències de
 * Next: es prova amb la base de dades de tests i un Drive simulat.
 */
import { z } from "zod";
import { esDataReal, RE_DATA, RE_HORA } from "@/lib/actes/domini";
import { esDelProfessorat, exigeix, exigeixEscriptura, potGestionarUsuaris, potPortarGrupTutoria, teRol } from "@/lib/auth/permisos";
import {
  aliesQuadrant, configQuadrant, creaPeticio, desaConfigQuadrant, desaResposta, equipDelGrup, grupQuadrantDe, grupsDelQuadrant,
  nomsSenseDocent, peticioObertaDe, peticioPerId, peticionsDelDocent, peticionsDesadesDe, professoratActiu, resolAlies,
  respostesDe, respostesDelDocent, resumGrupsQuadrant, resumPeticionsDelGrup, substitueixEquips, tancaPeticio, vinculaGrupQuadrant,
  type ConfigQuadrant, type FilaEquip, type NomSenseDocent, type Peticio, type PeticioDelDocent, type Resposta, type ResumGrupQuadrant, type ResumPeticio,
} from "@/lib/db/informes";
import { registrarAccio } from "@/lib/db/registre";
import { alumneEsDelGrup, carpetaTutoria, documentDe, grupTutoriaPerId, type GrupTutoria } from "@/lib/db/tutoria";
import { usuariPerId } from "@/lib/db/usuaris";
import type { Db } from "@/lib/db/tipus";
import { ErrorGoogle } from "@/lib/google/api";
import type { ClientDriveActes, ClientFull } from "@/lib/google/compte-actes";
import type { T } from "@/lib/i18n";
import { ASSOLIMENT, DEURES, LIMITS_INFORME, OBSERVACIONS, TREBALL } from "@/lib/informes/domini";
import { aparellaNom, llegeixQuadrant, suggereixGrup, type DocentConegut, type Quadrant } from "@/lib/informes/quadrant";
import { nomCarpetaAlumne } from "@/lib/tutoria/domini";
import { idFullDeEnllac } from "@/lib/usuaris/full";
import type { ActorComplet } from "./alumne";
import { ErrorValidacio } from "./alumne";
import { esFormatFull } from "./usuaris";

const camps = (e: z.ZodError) => Array.from(new Set(e.issues.map((i) => String(i.path[0]))));

// ─── Quadrant (coordinació o admin) ──────────────────────────────────────

export interface EstatQuadrant {
  config: ConfigQuadrant;
  grups: ResumGrupQuadrant[];
  senseDocent: NomSenseDocent[];
  /** Per triar qui és cada nom que no s'ha reconegut. */
  professorat: DocentConegut[];
}

export async function estatQuadrant(db: Db, a: ActorComplet): Promise<EstatQuadrant> {
  exigeix(potGestionarUsuaris(a));
  const [config, grups, senseDocent, professorat] = await Promise.all([
    configQuadrant(db, a.centre.id), resumGrupsQuadrant(db, a.centre.id, a.centre.curs_actiu),
    nomsSenseDocent(db, a.centre.id, a.centre.curs_actiu), professoratActiu(db, a.centre.id),
  ]);
  return { config, grups, senseDocent, professorat };
}

/** Desa quin és el quadrant, després de comprovar que el compte de Bitàcola el veu i que és una fulla de càlcul. */
export async function enllacaQuadrant(db: Db, a: ActorComplet, enllac: string, client: ClientFull): Promise<void> {
  exigeix(potGestionarUsuaris(a));
  exigeixEscriptura(a);
  const id = idFullDeEnllac(enllac);
  if (!id) throw new ErrorValidacio(["enllac"]);
  const info = await client.metadades(id);
  if (!esFormatFull(info.mime)) throw new ErrorValidacio(["format"]);
  await desaConfigQuadrant(db, a.centre.id, { id, nom: info.nom });
  await registrarAccio(db, a.centre.id, a.usuari.id, "enllaca_quadrant");
}

export async function desenllacaQuadrant(db: Db, a: ActorComplet): Promise<void> {
  exigeix(potGestionarUsuaris(a));
  exigeixEscriptura(a);
  await desaConfigQuadrant(db, a.centre.id, null);
  await registrarAccio(db, a.centre.id, a.usuari.id, "desenllaca_quadrant");
}

/** Llegeix el quadrant enllaçat del Drive del centre (fora de cap transacció: és una crida a Google). */
export async function llegeixQuadrantDelCentre(db: Db, a: ActorComplet, client: ClientFull): Promise<Quadrant> {
  exigeix(potGestionarUsuaris(a));
  const cfg = await configQuadrant(db, a.centre.id);
  if (!cfg.id) throw new ErrorValidacio(["sense_quadrant"]);
  const info = await client.metadades(cfg.id);
  if (!esFormatFull(info.mime)) throw new ErrorValidacio(["format"]);
  const q = await llegeixQuadrant(await client.baixa(cfg.id, info.mime));
  if (q.files.length === 0) throw new ErrorValidacio(["quadrant_buit"]);
  return q;
}

/**
 * Desa l'equip docent del curs actiu tal com diu el quadrant. Cada nom
 * s'aparella amb el professorat de Bitàcola (o amb el que la coordinació ja va
 * dir). `db` ha de ser una transacció.
 */
export async function desaQuadrant(db: Db, a: ActorComplet, q: Quadrant): Promise<{ grups: number; files: number; senseDocent: number }> {
  exigeix(potGestionarUsuaris(a));
  exigeixEscriptura(a);
  const [professorat, alies] = await Promise.all([professoratActiu(db, a.centre.id), aliesQuadrant(db, a.centre.id)]);
  const actius = new Set(professorat.map((p) => p.id));
  const memoria = new Map<string, number | null>();
  const files = q.files.map((f) => {
    if (!memoria.has(f.clau)) {
      const recordat = alies.get(f.clau);
      memoria.set(f.clau, recordat !== undefined && actius.has(recordat) ? recordat : aparellaNom(f.nom, professorat));
    }
    return { ...f, docent_id: memoria.get(f.clau) ?? null };
  });
  await substitueixEquips(db, a.centre.id, a.centre.curs_actiu, files);
  await registrarAccio(db, a.centre.id, a.usuari.id, "llegeix_quadrant", `files:${files.length}`);
  return { grups: q.grups.length, files: files.length, senseDocent: new Set(files.filter((f) => f.docent_id === null).map((f) => f.clau)).size };
}

/** La coordinació diu qui és un nom del quadrant que Bitàcola no ha reconegut. */
export async function resolNomQuadrant(db: Db, a: ActorComplet, clauNom: string, usuariId: number): Promise<number> {
  exigeix(potGestionarUsuaris(a));
  exigeixEscriptura(a);
  if (!/^[a-z0-9]{1,80}$/.test(clauNom)) throw new ErrorValidacio(["nom"]);
  const professorat = await professoratActiu(db, a.centre.id);
  if (!professorat.some((p) => p.id === usuariId)) throw new ErrorValidacio(["docent"]);
  const n = await resolAlies(db, a.centre.id, a.centre.curs_actiu, clauNom, usuariId);
  await registrarAccio(db, a.centre.id, a.usuari.id, "resol_nom_quadrant", `usuari:${usuariId}`);
  return n;
}

// ─── Tutor ───────────────────────────────────────────────────────────────

async function grupPropi(db: Db, a: ActorComplet, grupId: number): Promise<GrupTutoria> {
  exigeix(teRol(a, "tutor"));
  const g = await grupTutoriaPerId(db, a.centre.id, grupId);
  exigeix(g !== null && potPortarGrupTutoria(a, g));
  return g;
}

async function alumneDelGrup(db: Db, a: ActorComplet, grup: GrupTutoria, alumneId: number): Promise<{ id: number; nom: string; correu: string }> {
  exigeix(await alumneEsDelGrup(db, a.centre.id, grup.id, alumneId));
  const u = await usuariPerId(db, a.centre.id, alumneId);
  exigeix(u !== null);
  return { id: u.id, nom: u.nom || u.correu, correu: u.correu };
}

export interface ContextInforme {
  grup: GrupTutoria;
  alumne: { id: number; nom: string; correu: string };
  /** El grup del quadrant que el tutor ha dit que és el seu (o null). */
  grupQuadrant: string | null;
  grupsQuadrant: string[];
  suggeriment: string | null;
  equip: FilaEquip[];
  professorat: DocentConegut[];
  oberta: DetallPeticio | null;
  desades: Peticio[];
}

export interface DetallPeticio {
  peticio: Peticio;
  respostes: Resposta[];
}

/** Tot el que el tutor necessita per preparar l'entrevista d'un alumne (o veure com va la petició). */
export async function contextInforme(db: Db, a: ActorComplet, grupId: number, alumneId: number): Promise<ContextInforme> {
  const grup = await grupPropi(db, a, grupId);
  const alumne = await alumneDelGrup(db, a, grup, alumneId);
  const [grupQuadrant, grupsQuadrant, oberta, desades, professorat] = await Promise.all([
    grupQuadrantDe(db, a.centre.id, grup.id), grupsDelQuadrant(db, a.centre.id, a.centre.curs_actiu),
    peticioObertaDe(db, a.centre.id, alumne.id), peticionsDesadesDe(db, a.centre.id, alumne.id, a.centre.curs_actiu), professoratActiu(db, a.centre.id),
  ]);
  const vigent = grupQuadrant && grupsQuadrant.includes(grupQuadrant) ? grupQuadrant : null;
  const equip = vigent ? await equipDelGrup(db, a.centre.id, a.centre.curs_actiu, vigent) : [];
  if (!a.centre.es_demo && oberta) await registrarAccio(db, a.centre.id, a.usuari.id, "veu_informe", `usuari:${alumne.id}`);
  return {
    grup, alumne, grupQuadrant: vigent, grupsQuadrant, suggeriment: vigent ? null : suggereixGrup(grup.nom, grupsQuadrant), equip, professorat,
    oberta: oberta ? { peticio: oberta, respostes: await respostesDe(db, a.centre.id, oberta.id) } : null, desades,
  };
}

/** Com va la darrera petició de cada alumne del grup (per a la taula del panell de tutoria). */
export async function resumInformesDelGrup(db: Db, a: ActorComplet, grupId: number): Promise<Map<number, ResumPeticio>> {
  const grup = await grupPropi(db, a, grupId);
  return new Map((await resumPeticionsDelGrup(db, a.centre.id, grup.id, a.centre.curs_actiu)).map((r) => [r.alumne_id, r]));
}

/** El tutor diu quin grup del quadrant és el seu grup de tutoria (buit per treure'l). */
export async function triaGrupQuadrant(db: Db, a: ActorComplet, grupId: number, grupQuadrant: string): Promise<void> {
  exigeixEscriptura(a);
  const grup = await grupPropi(db, a, grupId);
  const valor = grupQuadrant.trim();
  if (valor && !(await grupsDelQuadrant(db, a.centre.id, a.centre.curs_actiu)).includes(valor)) throw new ErrorValidacio(["grup_quadrant"]);
  await vinculaGrupQuadrant(db, a.centre.id, grup.id, valor || null);
}

const EsquemaPeticio = z.object({
  grup_id: z.number().int().positive(),
  alumne_id: z.number().int().positive(),
  data_entrevista: z.string().regex(RE_DATA),
  hora_entrevista: z.string().optional().default("").transform((s) => s.trim()).refine((s) => s === "" || RE_HORA.test(s)),
  data_limit: z.string().regex(RE_DATA),
  equip: z.array(z.number().int().positive()).max(120),
  afegits: z.array(z.object({ materia: z.string().trim().min(1).max(LIMITS_INFORME.materia), docent_id: z.number().int().positive() })).max(LIMITS_INFORME.afegits),
});
export type EntradaPeticio = z.input<typeof EsquemaPeticio>;

export interface PeticioCreada {
  id: number;
  grup: GrupTutoria;
  alumne: { id: number; nom: string; correu: string };
  dataEntrevista: string;
  horaEntrevista: string | null;
  dataLimit: string;
  /** A qui s'ha demanat: un cop per docent, amb les seves matèries. */
  docents: (DocentConegut & { materies: string[] })[];
}

/** Crea la petició a l'equip docent. Una sola petició oberta per alumne. */
export async function creaPeticioInforme(db: Db, a: ActorComplet, entrada: unknown, avui: string): Promise<PeticioCreada> {
  exigeixEscriptura(a);
  const r = EsquemaPeticio.safeParse(entrada);
  if (!r.success) throw new ErrorValidacio(camps(r.error));
  const d = r.data;
  if (!esDataReal(d.data_entrevista) || d.data_entrevista < avui) throw new ErrorValidacio(["data_entrevista"]);
  if (!esDataReal(d.data_limit) || d.data_limit < avui || d.data_limit > d.data_entrevista) throw new ErrorValidacio(["data_limit"]);
  const grup = await grupPropi(db, a, d.grup_id);
  const alumne = await alumneDelGrup(db, a, grup, d.alumne_id);
  if (await peticioObertaDe(db, a.centre.id, alumne.id)) throw new ErrorValidacio(["oberta"]);

  const professorat = await professoratActiu(db, a.centre.id);
  const perId = new Map(professorat.map((p) => [p.id, p]));
  const files: { materia: string; docent_id: number }[] = [];
  if (d.equip.length > 0) {
    const grupQuadrant = await grupQuadrantDe(db, a.centre.id, grup.id);
    if (!grupQuadrant) throw new ErrorValidacio(["equip"]);
    const equip = new Map((await equipDelGrup(db, a.centre.id, a.centre.curs_actiu, grupQuadrant)).map((e) => [e.id, e]));
    for (const id of d.equip) {
      const e = equip.get(id);
      if (!e || e.docent_id === null || !perId.has(e.docent_id)) throw new ErrorValidacio(["equip"]);
      files.push({ materia: e.materia, docent_id: e.docent_id });
    }
  }
  for (const x of d.afegits) {
    if (!perId.has(x.docent_id)) throw new ErrorValidacio(["afegits"]);
    files.push({ materia: x.materia, docent_id: x.docent_id });
  }
  const uniques = Array.from(new Map(files.map((f) => [`${f.materia.toLowerCase()}|${f.docent_id}`, f])).values());
  if (uniques.length === 0) throw new ErrorValidacio(["equip"]);

  const id = await creaPeticio(db, a.centre.id, {
    grup_id: grup.id, alumne_id: alumne.id, tutor_id: a.usuari.id, curs: a.centre.curs_actiu,
    data_entrevista: d.data_entrevista, hora_entrevista: d.hora_entrevista || null, data_limit: d.data_limit,
  }, uniques);
  await registrarAccio(db, a.centre.id, a.usuari.id, "crea_peticio_informe", `usuari:${alumne.id}`);

  const docents = new Map<number, DocentConegut & { materies: string[] }>();
  for (const f of uniques) {
    const p = perId.get(f.docent_id)!;
    const ja = docents.get(p.id);
    if (ja) ja.materies.push(f.materia);
    else docents.set(p.id, { ...p, materies: [f.materia] });
  }
  return { id, grup, alumne, dataEntrevista: d.data_entrevista, horaEntrevista: d.hora_entrevista || null, dataLimit: d.data_limit, docents: [...docents.values()] };
}

/** La petició, si és d'un grup del tutor. */
async function peticioDelTutor(db: Db, a: ActorComplet, peticioId: number): Promise<{ peticio: Peticio; grup: GrupTutoria }> {
  const peticio = await peticioPerId(db, a.centre.id, peticioId);
  exigeix(peticio !== null);
  const grup = await grupPropi(db, a, peticio.grup_id);
  return { peticio, grup };
}

export async function detallPeticio(db: Db, a: ActorComplet, peticioId: number): Promise<DetallPeticio & { grup: GrupTutoria; alumne: { id: number; nom: string; correu: string } }> {
  const { peticio, grup } = await peticioDelTutor(db, a, peticioId);
  const u = await usuariPerId(db, a.centre.id, peticio.alumne_id);
  exigeix(u !== null);
  return { peticio, grup, alumne: { id: u.id, nom: u.nom || u.correu, correu: u.correu }, respostes: await respostesDe(db, a.centre.id, peticio.id) };
}

/** Els docents que encara no han respost (per recordar-los-ho). */
export async function pendentsDePeticio(db: Db, a: ActorComplet, peticioId: number): Promise<{ peticio: Peticio; grup: GrupTutoria; docents: (DocentConegut & { materies: string[] })[] }> {
  const { peticio, grup } = await peticioDelTutor(db, a, peticioId);
  if (peticio.estat !== "oberta") throw new ErrorValidacio(["tancada"]);
  const docents = new Map<number, DocentConegut & { materies: string[] }>();
  for (const r of await respostesDe(db, a.centre.id, peticio.id)) {
    if (r.estat !== "pendent") continue;
    const ja = docents.get(r.docent_id);
    if (ja) ja.materies.push(r.materia);
    else docents.set(r.docent_id, { id: r.docent_id, nom: r.docent_nom, correu: r.docent_correu, materies: [r.materia] });
  }
  return { peticio, grup, docents: [...docents.values()] };
}

/** Anul·la la petició: els docents ja no la veuen i les notes s'esborren. */
export async function anullaPeticio(db: Db, a: ActorComplet, peticioId: number): Promise<Peticio> {
  exigeixEscriptura(a);
  const { peticio } = await peticioDelTutor(db, a, peticioId);
  if (!(await tancaPeticio(db, a.centre.id, peticio.id, { estat: "anullada" }))) throw new ErrorValidacio(["tancada"]);
  await registrarAccio(db, a.centre.id, a.usuari.id, "anulla_peticio_informe", `usuari:${peticio.alumne_id}`);
  return peticio;
}

/**
 * El material per a la IA: només el que han marcat els docents (amb les
 * etiquetes en text) i les notes. Sense el nom de l'alumne ni dels docents; l'anonimitzador
 * treu igualment qualsevol nom que hi hagi a les notes.
 */
export function documentPerIa(respostes: Resposta[], t: T): string {
  return respostes
    .filter((r) => r.estat === "resposta")
    .map((r) => [
      `${t("infeq.materia")}: ${r.materia}`,
      r.treball ? `${t("infeq.treball")}: ${t(`infeq.treball.${r.treball}`)}` : null,
      r.deures ? `${t("infeq.deures")}: ${t(`infeq.deures.${r.deures}`)}` : null,
      r.assoliment ? `${t("infeq.notes")}: ${t(`infeq.assoliment.${r.assoliment}`)}` : null,
      r.observacions.length ? `${t("infeq.observacions")}: ${r.observacions.map((o) => t(`infeq.obs.${o}`)).join("; ")}` : null,
      r.nota ? `${t("infeq.nota")}: ${r.nota.replace(/\s+/g, " ")}` : null,
    ].filter(Boolean).join(" | "))
    .join("\n");
}

/** Comprova que la petició és del tutor i que hi ha respostes, i en prepara el material per a la IA. */
export async function materialIaInforme(db: Db, a: ActorComplet, peticioId: number, t: T, nomsCentre: () => Promise<string[]>): Promise<{ document: string; noms: string[] }> {
  const d = await detallPeticio(db, a, peticioId);
  const document = documentPerIa(d.respostes, t);
  if (!document.trim()) throw new ErrorValidacio(["sense_respostes"]);
  const noms = [d.alumne.nom, ...d.respostes.map((r) => r.docent_nom), ...(await nomsCentre())].filter((n) => n && /\s/.test(n));
  return { document, noms: Array.from(new Set(noms)) };
}

const EsquemaResum = z.object({
  punts_forts: z.string().max(LIMITS_INFORME.resum).optional().default(""),
  a_millorar: z.string().max(LIMITS_INFORME.resum).optional().default(""),
  propostes: z.string().max(LIMITS_INFORME.resum).optional().default(""),
  ia_resum: z.boolean().optional().default(false),
});
export type ResumInforme = z.output<typeof EsquemaResum>;

export interface InformePreparat {
  peticio: Peticio;
  grup: GrupTutoria;
  alumne: { id: number; nom: string; correu: string };
  tutor: string;
  respostes: Resposta[];
  resum: ResumInforme;
}

/** Valida el resum del tutor i reuneix tot el que va al Word. No desa res. */
export async function preparaInforme(db: Db, a: ActorComplet, peticioId: number, entrada: unknown): Promise<InformePreparat> {
  const r = EsquemaResum.safeParse(entrada ?? {});
  if (!r.success) throw new ErrorValidacio(camps(r.error));
  const net = (s: string) => s.replace(/\r\n/g, "\n").trim();
  const d = await detallPeticio(db, a, peticioId);
  return {
    peticio: d.peticio, grup: d.grup, alumne: d.alumne, tutor: a.usuari.nom || a.usuari.correu, respostes: d.respostes,
    resum: { punts_forts: net(r.data.punts_forts), a_millorar: net(r.data.a_millorar), propostes: net(r.data.propostes), ia_resum: r.data.ia_resum },
  };
}

export interface GeneradorInforme {
  docx(p: InformePreparat): Promise<Buffer>;
  nomFitxer(p: InformePreparat): string;
}

/**
 * Desa l'informe en un Word nou a la carpeta de tutoria de l'alumne (la crea si
 * encara no en té) i tanca la petició: les notes lliures s'esborren de Bitàcola.
 */
export async function desaInforme(
  db: Db, a: ActorComplet, peticioId: number, entrada: unknown, deps: { drive: () => Promise<ClientDriveActes>; informe: GeneradorInforme },
): Promise<{ url: string }> {
  exigeixEscriptura(a);
  const p = await preparaInforme(db, a, peticioId, entrada);
  if (p.peticio.estat !== "oberta") throw new ErrorValidacio(["tancada"]);
  const arrel = await carpetaTutoria(db, a.centre.id);
  if (!arrel) throw new ErrorValidacio(["carpeta"]);
  const drive = await deps.drive();
  let carpeta = (await documentDe(db, a.centre.id, p.alumne.id))?.drive_carpeta_id ?? null;
  if (carpeta) {
    // Si la carpeta de l'alumne ja no hi és (o no s'hi pot escriure), se'n fa una de nova.
    try {
      if (!(await drive.carpeta(carpeta)).potEscriure) carpeta = null;
    } catch (e) {
      if (!(e instanceof ErrorGoogle && (e.codi === "no_trobat" || e.codi === "permis"))) throw e;
      carpeta = null;
    }
  }
  if (!carpeta) {
    const info = await drive.carpeta(arrel);
    if (!info.potEscriure) throw new ErrorGoogle("permis", 403);
    carpeta = await drive.subcarpeta(arrel, nomCarpetaAlumne(p.alumne.nom, p.alumne.correu));
  }
  const fitxer = await drive.desa({ carpetaId: carpeta, nom: deps.informe.nomFitxer(p), contingut: await deps.informe.docx(p) });
  await tancaPeticio(db, a.centre.id, p.peticio.id, { estat: "desada", drive_url: fitxer.url, ia_resum: p.resum.ia_resum });
  await registrarAccio(db, a.centre.id, a.usuari.id, "desa_informe", `usuari:${p.alumne.id}`);
  return { url: fitxer.url };
}

// ─── Docent ──────────────────────────────────────────────────────────────

export async function peticionsPendents(db: Db, a: ActorComplet): Promise<PeticioDelDocent[]> {
  exigeix(esDelProfessorat(a));
  return peticionsDelDocent(db, a.centre.id, a.usuari.id);
}

export interface FormulariDocent {
  peticio: Peticio;
  alumne: string;
  grup: string;
  tutor: string;
  respostes: Resposta[];
}

/** El que el docent veu per respondre: l'alumne, el grup, qui ho demana i les seves matèries. */
export async function formulariDocent(db: Db, a: ActorComplet, peticioId: number): Promise<FormulariDocent> {
  exigeix(esDelProfessorat(a));
  const peticio = await peticioPerId(db, a.centre.id, peticioId);
  exigeix(peticio !== null);
  const respostes = await respostesDelDocent(db, a.centre.id, peticio.id, a.usuari.id);
  exigeix(respostes.length > 0);
  if (peticio.estat !== "oberta") throw new ErrorValidacio(["tancada"]);
  const [alumne, grup, tutor] = await Promise.all([
    usuariPerId(db, a.centre.id, peticio.alumne_id), grupTutoriaPerId(db, a.centre.id, peticio.grup_id),
    peticio.tutor_id ? usuariPerId(db, a.centre.id, peticio.tutor_id) : Promise.resolve(null),
  ]);
  return { peticio, alumne: alumne ? alumne.nom || alumne.correu : "", grup: grup?.nom ?? "", tutor: tutor ? tutor.nom || tutor.correu : "", respostes };
}

const EsquemaResposta = z.object({
  id: z.number().int().positive(),
  no_el_tinc: z.boolean().optional().default(false),
  treball: z.enum(TREBALL).nullable().optional().default(null),
  deures: z.enum(DEURES).nullable().optional().default(null),
  assoliment: z.enum(ASSOLIMENT).nullable().optional().default(null),
  observacions: z.array(z.enum(OBSERVACIONS)).max(OBSERVACIONS.length).optional().default([]),
  nota: z.string().max(LIMITS_INFORME.nota).optional().default("").transform((s) => s.replace(/\r\n/g, "\n").trim()),
});
const EsquemaRespostes = z.object({ peticio_id: z.number().int().positive(), respostes: z.array(EsquemaResposta).min(1).max(20) });
export type EntradaRespostes = z.input<typeof EsquemaRespostes>;

/** El docent respon (o canvia la resposta mentre la petició és oberta). */
export async function respon(db: Db, a: ActorComplet, entrada: unknown): Promise<{ desades: number }> {
  exigeixEscriptura(a);
  exigeix(esDelProfessorat(a));
  const r = EsquemaRespostes.safeParse(entrada);
  if (!r.success) throw new ErrorValidacio(camps(r.error));
  const peticio = await peticioPerId(db, a.centre.id, r.data.peticio_id);
  exigeix(peticio !== null);
  if (peticio.estat !== "oberta") throw new ErrorValidacio(["tancada"]);
  const meves = new Set((await respostesDelDocent(db, a.centre.id, peticio.id, a.usuari.id)).map((x) => x.id));
  let desades = 0;
  for (const x of r.data.respostes) {
    exigeix(meves.has(x.id));
    const observacions = Array.from(new Set(x.observacions));
    if (x.no_el_tinc) {
      await desaResposta(db, a.centre.id, a.usuari.id, { id: x.id, estat: "no_el_tinc", treball: null, deures: null, assoliment: null, observacions: [], nota: null });
    } else {
      if (!x.treball && !x.deures && !x.assoliment && observacions.length === 0 && !x.nota) throw new ErrorValidacio(["buida"]);
      await desaResposta(db, a.centre.id, a.usuari.id, {
        id: x.id, estat: "resposta", treball: x.treball, deures: x.deures, assoliment: x.assoliment, observacions, nota: x.nota || null,
      });
    }
    desades += 1;
  }
  await registrarAccio(db, a.centre.id, a.usuari.id, "respon_informe", `peticio:${peticio.id}`);
  return { desades };
}
