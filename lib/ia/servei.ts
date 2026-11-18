import "server-only";
import type { Db } from "@/lib/db/tipus";
import { fasesDe, type TipusTreball } from "@/lib/domini";
import { avuiIso } from "@/lib/i18n";
import { empremta } from "@/lib/xifrat";
import { anonimitza, restaura } from "./anonimitzador";
import { aProposta, esquemaA1, type PropostaSessio } from "./esquemes";
import { promptA1 } from "./prompts";
import { MODEL_PER_DEFECTE, type NomProveidor } from "./config";
import { ErrorProveidor, triaProveidor, type ProveidorIa, type RespostaIa } from "./proveidor";

/**
 * Únic punt per on passen les crides a la IA (skill ia-amb-quota):
 *  1. A0 anonimitza abans de res; si falla, no surt cap crida.
 *  2. Cupo diari per usuari i per centre, a la base de dades.
 *  3. El text de l'alumne va dins de <document>, sense < ni >.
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
  db: Db, d: { centreId: number; usuariId: number; treballId: number; agent: string; versio: string; model: string; entradaHash: string; estat: "ok" | "error" | "revisio_manual"; entrada: number; sortida: number },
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

export interface ContextA1 {
  centreId: number;
  esDemo: boolean;
  usuariId: number;
  treballId: number;
  /** Tipus de treball: decideix les fases que A1 pot proposar. */
  tipus: TipusTreball;
  /** Noms de les persones properes al treball, per a l'anonimitzador. */
  noms: string[];
  /** Només per als tests. */
  proveidor?: ProveidorIa;
}

/**
 * A1: estructura el resum d'una sessió. Retorna una PROPOSTA; qui la revisa,
 * la corregeix i la signa és l'alumne.
 */
export async function normalitzaSessio(db: Db, ctx: ContextA1, resum: string): Promise<{ proposta: PropostaSessio; proveidor: NomProveidor }> {
  const text = resum.trim();
  if (text.length < 20) throw new ErrorIa("buit");
  if (text.length > MAX_CARACTERS_RESUM) throw new ErrorIa("massa_llarg");

  const proveidor = ctx.proveidor ?? triaProveidor(ctx.esDemo);
  const c = config(proveidor.nom);
  // A la demo no s'escriu res: ni cupo ni traça.
  const desa = !ctx.esDemo;
  if (desa) {
    if ((await peticionsAvui(db, ctx.usuariId)) >= c.maxUsuariDia) throw new ErrorIa("cupo_usuari");
    if ((await tokensCentreAvui(db, ctx.centreId)) >= c.maxTokensCentreDia) throw new ErrorIa("cupo_centre");
  }

  // A0 sempre primer. Si llança, no s'envia res a la IA.
  const anonim = anonimitza(text, ctx.noms);
  // Sense < ni >: el material de l'alumne no pot tancar l'etiqueta <document>.
  const document = anonim.text.replace(/[<>]/g, " ");
  const prompt = promptA1(ctx.tipus);
  const esquema = esquemaA1(ctx.tipus);
  const base = { centreId: ctx.centreId, usuariId: ctx.usuariId, treballId: ctx.treballId, agent: prompt.agent, versio: prompt.versio, model: proveidor.nom === "demo" ? "demo" : c.model, entradaHash: empremta(document) };

  let entrada = 0;
  let sortida = 0;
  // Un intent i un reintent si la sortida no compleix l'esquema.
  for (let intent = 0; intent < 2; intent++) {
    let r: RespostaIa;
    try {
      r = await proveidor.genera({ agent: prompt.agent, model: c.model, sistema: prompt.sistema, document, esquema, fases: fasesDe(ctx.tipus), timeoutMs: c.timeoutMs });
    } catch (e) {
      if (desa) await desaTraca(db, { ...base, estat: "error", entrada, sortida });
      throw new ErrorIa(e instanceof ErrorProveidor ? e.codi : "servei");
    }
    entrada += r.tokensEntrada;
    sortida += r.tokensSortida;
    // A la traça hi va el model que ha respost de debò.
    if (r.model) base.model = r.model;
    const valid = esquema.safeParse(r.sortida);
    if (valid.success) {
      if (desa) await desaTraca(db, { ...base, estat: "ok", entrada, sortida });
      const proposta = aProposta(valid.data, avuiIso());
      // L'alumne veu els seus noms tal com els va escriure, no els marcadors.
      proposta.preguntes = proposta.preguntes.map((p) => restaura(p, anonim.taula));
      if (proposta.eina) proposta.eina = restaura(proposta.eina, anonim.taula);
      if (anonim.taula.length > 0) proposta.dades_personals = true;
      return { proposta, proveidor: proveidor.nom };
    }
  }
  if (desa) await desaTraca(db, { ...base, estat: "revisio_manual", entrada, sortida });
  throw new ErrorIa("format");
}
