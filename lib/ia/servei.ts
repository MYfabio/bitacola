import "server-only";
import { avisarFallada } from "./fallades";
import type { z } from "zod";
import { esDataReal, RE_DATA, RE_HORA, TIPUS_ACORD, type ResumActa } from "@/lib/actes/domini";
import type { Db } from "@/lib/db/tipus";
import { fasesDe, type Fase, type TipusTreball } from "@/lib/domini";
import { avuiIso } from "@/lib/i18n";
import { empremta } from "@/lib/xifrat";
import { anonimitza, restaura } from "./anonimitzador";
import { aProposta, esquemaA1, esquemaInformeFamilia, esquemaResumActa, esquemaRevisioActa, type PropostaSessio } from "./esquemes";
import { promptA1, promptActa, promptInforme, promptTutoria, type PromptAgent } from "./prompts";
import { MODEL_PER_DEFECTE, type NomProveidor } from "./config";
import { ErrorProveidor, triaProveidor, type ProveidorIa, type RespostaIa } from "./proveidor";

/**
 * Únic punt per on passen les crides a la IA (skill ia-amb-quota):
 *  1. A0 anonimitza abans de res; si falla, no surt cap crida.
 *  2. Cupo diari per usuari i per centre, a la base de dades.
 *  3. El text va dins de <document>, sense < ni >.
 *  4. La sortida es valida amb l'esquema; un reintent; després, revisió manual.
 *  5. De cada crida es desa versió del prompt, model, tokens i hora. Mai el contingut.
 * Si la IA falla es diu: no hi ha cap text de reserva silenciós.
 */

export class ErrorIa extends Error {
  constructor(public codi: "cupo_usuari" | "cupo_centre" | "massa_llarg" | "buit" | "temps" | "servei" | "format" | "rebutjada") {
    super(codi);
  }
}

// Llegides en cada crida, no en carregar el mòdul (no es fixen en compilar).
const config = (proveidor: NomProveidor) => ({
  model: process.env.AI_MODEL_PETIT?.trim() || MODEL_PER_DEFECTE[proveidor],
  maxUsuariDia: Number(process.env.AI_MAX_PETICIONS_USUARI_DIA) || 20,
  maxTokensCentreDia: Number(process.env.AI_MAX_TOKENS_CENTRE_DIA) || 400000,
  timeoutMs: Number(process.env.AI_TIMEOUT_MS) || 30000,
});

/** Un resum de sessió no arriba mai a aquesta mida; si la supera es rebutja, no es retalla en silenci. */
export const MAX_CARACTERS_RESUM = 12000;

const INICI_DIA = `date_trunc('day', now() AT TIME ZONE 'Europe/Madrid') AT TIME ZONE 'Europe/Madrid'`;

export async function peticionsAvui(db: Db, usuariId: number): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM analisis WHERE usuari_id = $1 AND creat_a >= ${INICI_DIA}`, [usuariId]);
  return rows[0]?.n ?? 0;
}

async function tokensCentreAvui(db: Db, centreId: number): Promise<number> {
  const { rows } = await db.query<{ tokens_usats: number }>(
    `SELECT tokens_usats FROM quota_ia WHERE centre_id = $1 AND data = (now() AT TIME ZONE 'Europe/Madrid')::date`, [centreId]);
  return rows[0]?.tokens_usats ?? 0;
}

async function desaTraca(
  db: Db, d: { centreId: number; usuariId: number; treballId: number | null; agent: string; versio: string; model: string; entradaHash: string; estat: "ok" | "error" | "revisio_manual"; entrada: number; sortida: number },
): Promise<void> {
  await db.query(
    `INSERT INTO analisis (centre_id, usuari_id, treball_id, agent, versio_prompt, model, entrada_hash, tokens_entrada, tokens_sortida, estat)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [d.centreId, d.usuariId, d.treballId, d.agent, d.versio, d.model, d.entradaHash, d.entrada, d.sortida, d.estat],
  );
  if (d.entrada + d.sortida > 0) {
    await db.query(
      `INSERT INTO quota_ia (centre_id, data, tokens_usats) VALUES ($1, (now() AT TIME ZONE 'Europe/Madrid')::date, $2)
       ON CONFLICT (centre_id, data) DO UPDATE SET tokens_usats = quota_ia.tokens_usats + EXCLUDED.tokens_usats`,
      [d.centreId, d.entrada + d.sortida],
    );
  }
}

/** Qui fa la crida i on es comptabilitza. */
interface ContextCrida {
  centreId: number;
  esDemo: boolean;
  usuariId: number;
  /** Només per als tests. */
  proveidor?: ProveidorIa;
}

interface Crida<E extends z.ZodType> {
  prompt: PromptAgent;
  esquema: E;
  /** Ja anonimitzat. */
  document: string;
  tipusDocument: string;
  treballId: number | null;
  fases?: readonly Fase[];
  maxTokens?: number;
  timeoutMs?: number;
}

/** Cupo, crida, validació amb un reintent i traça sense contingut. Comú a tots els agents. */
async function cridaAgent<E extends z.ZodType>(db: Db, ctx: ContextCrida, o: Crida<E>): Promise<{ sortida: z.infer<E>; proveidor: NomProveidor }> {
  const proveidor = ctx.proveidor ?? triaProveidor(ctx.esDemo);
  const c = config(proveidor.nom);
  // A la demo no s'escriu res: ni cupo ni traça.
  const desa = !ctx.esDemo;
  if (desa) {
    if ((await peticionsAvui(db, ctx.usuariId)) >= c.maxUsuariDia) throw new ErrorIa("cupo_usuari");
    if ((await tokensCentreAvui(db, ctx.centreId)) >= c.maxTokensCentreDia) throw new ErrorIa("cupo_centre");
  }
  // Sense < ni >: el material no pot tancar l'etiqueta <document>.
  const document = o.document.replace(/[<>]/g, " ");
  const base = {
    centreId: ctx.centreId, usuariId: ctx.usuariId, treballId: o.treballId, agent: o.prompt.agent, versio: o.prompt.versio,
    model: proveidor.nom === "demo" ? "demo" : c.model, entradaHash: empremta(document),
  };

  let entrada = 0;
  let sortida = 0;
  // Un intent i un reintent si la sortida no compleix l'esquema.
  for (let intent = 0; intent < 2; intent++) {
    let r: RespostaIa;
    try {
      r = await proveidor.genera({
        agent: o.prompt.agent, model: c.model, sistema: o.prompt.sistema, document, esquema: o.esquema, fases: o.fases,
        timeoutMs: o.timeoutMs ?? c.timeoutMs, maxTokens: o.maxTokens, tipusDocument: o.tipusDocument,
      });
    } catch (e) {
      if (desa) await desaTraca(db, { ...base, estat: "error", entrada, sortida });
      const codi = e instanceof ErrorProveidor ? e.codi : "servei";
      if (desa && codi !== "rebutjada") avisarFallada(codi as "temps" | "servei", { proveidor: proveidor.nom, model: c.model, agent: o.prompt.agent });
      throw new ErrorIa(codi);
    }
    entrada += r.tokensEntrada;
    sortida += r.tokensSortida;
    // A la traça hi va el model que ha respost de debò.
    if (r.model) base.model = r.model;
    const valid = o.esquema.safeParse(r.sortida);
    if (valid.success) {
      if (desa) await desaTraca(db, { ...base, estat: "ok", entrada, sortida });
      return { sortida: valid.data as z.infer<E>, proveidor: proveidor.nom };
    }
  }
  if (desa) await desaTraca(db, { ...base, estat: "revisio_manual", entrada, sortida });
  if (desa) avisarFallada("format", { proveidor: proveidor.nom, model: c.model, agent: o.prompt.agent });
  throw new ErrorIa("format");
}

// ─── A1: registre de sessions de l'alumne ───────────────────────────────

export interface ContextA1 extends ContextCrida {
  treballId: number;
  /** Tipus de treball: decideix les fases que A1 pot proposar. */
  tipus: TipusTreball;
  /** Noms de les persones properes al treball, per a l'anonimitzador. */
  noms: string[];
}

/**
 * A1: estructura el resum d'una sessió. Retorna una PROPOSTA; qui la revisa,
 * la corregeix i la signa és l'alumne.
 */
export async function normalitzaSessio(db: Db, ctx: ContextA1, resum: string): Promise<{ proposta: PropostaSessio; proveidor: NomProveidor }> {
  const text = resum.trim();
  if (text.length < 20) throw new ErrorIa("buit");
  if (text.length > MAX_CARACTERS_RESUM) throw new ErrorIa("massa_llarg");

  // A0 sempre primer. Si llança, no s'envia res a la IA.
  const anonim = anonimitza(text, ctx.noms);
  const { sortida, proveidor } = await cridaAgent(db, ctx, {
    prompt: promptA1(ctx.tipus), esquema: esquemaA1(ctx.tipus), document: anonim.text, tipusDocument: "sessio",
    treballId: ctx.treballId, fases: fasesDe(ctx.tipus),
  });
  const proposta = aProposta(sortida, avuiIso());
  // L'alumne veu els seus noms tal com els va escriure, no els marcadors.
  proposta.preguntes = proposta.preguntes.map((p) => restaura(p, anonim.taula));
  if (proposta.eina) proposta.eina = restaura(proposta.eina, anonim.taula);
  if (anonim.taula.length > 0) proposta.dades_personals = true;
  return { proposta, proveidor };
}

// ─── Actes de reunió ─────────────────────────────────────────────────────

export interface ContextActa extends ContextCrida {
  /** Noms de les persones del centre que Bitàcola coneix: no surten cap a la IA. */
  noms: string[];
}

/** Una acta normal té 3.000–9.000 caràcters; per sobre d'aquest límit es demana fer-ho per parts. */
export const MAX_CARACTERS_ACTA_IA = 20000;

function textPerIa(text: string): string {
  const net = text.replace(/\r\n/g, "\n").trim();
  if (net.length < 40) throw new ErrorIa("buit");
  if (net.length > MAX_CARACTERS_ACTA_IA) throw new ErrorIa("massa_llarg");
  return net;
}

/**
 * Revisió de redacció d'una acta. Retorna una PROPOSTA de text: qui redacta
 * l'acta la compara amb el seu i decideix. El text no es desa enlloc.
 */
export async function revisaActa(db: Db, ctx: ContextActa, text: string): Promise<{ text: string; proveidor: NomProveidor }> {
  const net = textPerIa(text);
  const anonim = anonimitza(net, ctx.noms);
  const { sortida, proveidor } = await cridaAgent(db, ctx, {
    prompt: promptActa("revisio"), esquema: esquemaRevisioActa, document: anonim.text, tipusDocument: "acta", treballId: null,
    // La proposta és tan llarga com l'acta: es dona marge de sortida i de temps.
    maxTokens: Math.min(12000, Math.ceil(anonim.text.length / 2.5) + 1000), timeoutMs: 120000,
  });
  const proposta = restaura(sortida.text.replace(/\r\n/g, "\n").trim(), anonim.taula);
  if (proposta.length < 20) throw new ErrorIa("format");
  return { text: proposta, proveidor };
}

/** Treu qualsevol marcador de l'anonimitzador que la IA hagi deixat al resum: a l'arxiu no hi va cap nom. */
function senseMarcadors(s: string): string {
  return s.replace(/\[PERSONA_\d+\]/g, "una persona").replace(/\[(CORREU|TELEFON|DOCUMENT)_\d+\]/g, "").replace(/[ \t]{2,}/g, " ").trim();
}

const llista = (xs: string[], max: number) => xs.map(senseMarcadors).filter(Boolean).slice(0, max).map((x) => x.slice(0, 400));

/**
 * Resum d'acords per a l'arxiu, sense noms. També és una PROPOSTA: qui
 * redacta l'acta el revisa i el corregeix abans de desar-lo.
 */
export async function resumeixActa(db: Db, ctx: ContextActa, text: string, dataReunio?: string): Promise<{ resum: ResumActa; proveidor: NomProveidor }> {
  const net = textPerIa(text);
  const anonim = anonimitza(net, ctx.noms);
  // La data de la reunió (no és cap dada personal) ajuda a entendre «el dijous 12» o «d'aquí a dues setmanes».
  const capcalera = dataReunio && RE_DATA.test(dataReunio) ? `Data d'aquesta reunió: ${dataReunio}\n\n` : "";
  const { sortida, proveidor } = await cridaAgent(db, ctx, {
    prompt: promptActa("resum"), esquema: esquemaResumActa, document: capcalera + anonim.text, tipusDocument: "acta", treballId: null,
    maxTokens: 3000, timeoutMs: 60000,
  });
  // La propera reunió només si és una data real i posterior a aquesta: la IA proposa, però no s'inventa el calendari.
  const p = sortida.propera_reunio;
  const propera = p && esDataReal(p.data) && (!dataReunio || p.data > dataReunio) ? { data: p.data, hora: p.hora && RE_HORA.test(p.hora) ? p.hora : null } : null;
  const resum: ResumActa = {
    resum_executiu: senseMarcadors(sortida.resum_executiu).slice(0, 1500),
    temes_principals: llista(sortida.temes_principals, 10),
    acords: sortida.acords
      .map((a) => ({ text: senseMarcadors(a.text).slice(0, 400), tipus: (TIPUS_ACORD as readonly string[]).includes(a.tipus) ? a.tipus : "acord" }))
      .filter((a) => a.text)
      .slice(0, 25),
    tasques_pendents: llista(sortida.tasques_pendents, 20),
    propera_reunio: propera,
  };
  return { resum, proveidor };
}

// ─── Acció tutorial ──────────────────────────────────────────────────────

export const MAX_CARACTERS_TUTORIA_IA = 6000;

/**
 * Proposta de redacció de la informació rellevant d'una entrevista. Abans de
 * sortir, A0 treu el nom de l'alumne i els de les persones del centre, correus,
 * telèfons i documents. El tutor decideix si la fa servir; no es desa enlloc.
 */
export async function redactaTutoria(db: Db, ctx: ContextActa, text: string): Promise<{ text: string; proveidor: NomProveidor }> {
  const net = text.replace(/\r\n/g, "\n").trim();
  if (net.length < 20) throw new ErrorIa("buit");
  if (net.length > MAX_CARACTERS_TUTORIA_IA) throw new ErrorIa("massa_llarg");
  const anonim = anonimitza(net, ctx.noms);
  const { sortida, proveidor } = await cridaAgent(db, ctx, {
    prompt: promptTutoria(), esquema: esquemaRevisioActa, document: anonim.text, tipusDocument: "entrevista", treballId: null,
    maxTokens: Math.min(6000, Math.ceil(anonim.text.length / 2) + 800), timeoutMs: 60000,
  });
  const proposta = restaura(sortida.text.replace(/\r\n/g, "\n").trim(), anonim.taula);
  if (proposta.length < 10) throw new ErrorIa("format");
  return { text: proposta, proveidor };
}

// ─── Informes de l'equip docent ──────────────────────────────────────────

export const MAX_CARACTERS_INFORME_IA = 12000;

export interface PropostaInforme {
  punts_forts: string[];
  a_millorar: string[];
  propostes: string[];
}

/**
 * Proposta de resum de les respostes de l'equip docent per a l'entrevista amb
 * la família. El material ja no porta el nom de l'alumne ni dels docents; A0
 * treu igualment qualsevol nom, correu o telèfon de les notes. És una PROPOSTA:
 * el tutor la revisa i decideix què en fa servir.
 */
export async function resumeixInformeEquip(db: Db, ctx: ContextActa, document: string): Promise<{ proposta: PropostaInforme; proveidor: NomProveidor }> {
  const net = document.replace(/\r\n/g, "\n").trim();
  if (net.length < 10) throw new ErrorIa("buit");
  if (net.length > MAX_CARACTERS_INFORME_IA) throw new ErrorIa("massa_llarg");
  const anonim = anonimitza(net, ctx.noms);
  const { sortida, proveidor } = await cridaAgent(db, ctx, {
    prompt: promptInforme(), esquema: esquemaInformeFamilia, document: anonim.text, tipusDocument: "informe", treballId: null,
    maxTokens: 2000, timeoutMs: 60000,
  });
  const neteja = (xs: string[], max: number) => xs.map((x) => restaura(x.replace(/\s+/g, " ").trim(), anonim.taula).slice(0, 300)).filter(Boolean).slice(0, max);
  return {
    proposta: { punts_forts: neteja(sortida.punts_forts, 5), a_millorar: neteja(sortida.a_millorar, 5), propostes: neteja(sortida.propostes, 4) },
    proveidor,
  };
}
