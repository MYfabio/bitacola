import { pool } from "@/lib/db/client";
import { construirDominis, hiHaActivitat, horesTancades, type Domini, type FilaActius, type FilaIA } from "./activitat-xifres";

/**
 * Informe d'activitat cap a aulaia.cat (docs/informe-activitat.md d'aulaia-cat):
 * cada hora, quanta gent ha fet alguna cosa a Bitàcola i quants tokens d'IA
 * s'han gastat, per domini Google del centre. Les xifres surten d'entrades,
 * registre d'accions i anàlisis de la IA. Només recomptes: cap nom ni correu.
 * Sense AULAIA_ACTIVITAT_CLAU no fa res.
 */
const URL_INFORME = process.env.AULAIA_ACTIVITAT_URL || "https://www.aulaia.cat/api/activitat";
const HORA_MS = 3_600_000;

/** Les 0:00 de Catalunya del dia de `inici`. */
export function iniciDia(inici: Date): Date {
  const local = new Date(inici.toLocaleString("en-US", { timeZone: "Europe/Madrid" }));
  const desfasament = local.getTime() - inici.getTime();
  local.setHours(0, 0, 0, 0);
  return new Date(local.getTime() - desfasament);
}

export const CONSULTA_ACTIUS = `
  WITH accions AS (
    SELECT usuari_id AS qui, creat_a AS quan FROM sessions WHERE creat_a >= $2 AND creat_a < $3
    UNION ALL SELECT usuari_id, data FROM registre_accions WHERE usuari_id IS NOT NULL AND data >= $2 AND data < $3
    UNION ALL SELECT usuari_id, creat_a FROM analisis WHERE usuari_id IS NOT NULL AND creat_a >= $2 AND creat_a < $3
  )
  SELECT c.domini_google AS domini,
         (count(DISTINCT a.qui) FILTER (WHERE a.quan >= $1))::int AS hora,
         count(DISTINCT a.qui)::int AS dia
  FROM accions a JOIN usuaris u ON u.id = a.qui JOIN centres c ON c.id = u.centre_id
  GROUP BY 1`;

export const CONSULTA_TOKENS = `
  SELECT c.domini_google AS domini, a.model, sum(a.tokens_entrada)::bigint AS entrada, sum(a.tokens_sortida)::bigint AS sortida
  FROM analisis a JOIN centres c ON c.id = a.centre_id
  WHERE a.creat_a >= $1 AND a.creat_a < $2 AND a.model <> 'demo'
  GROUP BY 1, 2`;

type Consulta = (sql: string, params: unknown[]) => Promise<{ rows: unknown[] }>;
const domini = (d: string | null) => (d && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d.toLowerCase()) ? d.toLowerCase() : "altres");

export async function xifresDeLHora(consulta: Consulta, inici: Date): Promise<Domini[]> {
  const fi = new Date(inici.getTime() + HORA_MS);
  const actius = (await consulta(CONSULTA_ACTIUS, [inici, iniciDia(inici), fi])).rows as { domini: string | null; hora: number; dia: number }[];
  const tokens = (await consulta(CONSULTA_TOKENS, [inici, fi])).rows as { domini: string | null; model: string; entrada: string; sortida: string }[];
  const perDomini = new Map<string, FilaActius>();
  for (const r of actius) {
    const d = domini(r.domini);
    const f = perDomini.get(d) ?? { domini: d, actiusHora: 0, actiusDia: 0 };
    f.actiusHora += Number(r.hora);
    f.actiusDia += Number(r.dia);
    perDomini.set(d, f);
  }
  const ia: FilaIA[] = tokens.map((t) => ({ domini: domini(t.domini), model: t.model, entrada: Number(t.entrada), sortida: Number(t.sortida) }));
  return construirDominis([...perDomini.values()], ia);
}

/** `inici`: inici d'una hora ja tancada. No llança mai. */
export async function enviarInformeActivitat(inici: Date): Promise<string> {
  const clau = process.env.AULAIA_ACTIVITAT_CLAU;
  if (!clau) return "sense-clau";
  try {
    const dominis = await xifresDeLHora((sql, params) => pool().query(sql, params), inici);
    if (!hiHaActivitat(dominis)) return "sense-activitat";
    const r = await fetch(URL_INFORME, {
      method: "POST",
      headers: { Authorization: `Bearer ${clau}`, "Content-Type": "application/json" },
      body: JSON.stringify({ versio: 1, app: "bitacola", hora: inici.toISOString(), dominis }),
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) console.warn("Informe d'activitat rebutjat:", r.status);
    return r.ok ? "enviat" : "rebutjat";
  } catch (e) {
    console.warn("Informe d'activitat no enviat:", e instanceof Error ? e.name : "error");
    return "error";
  }
}

let engegat = false;

/** Cada 10 minuts mira les 3 darreres hores tancades. Reenviar una hora la substitueix. */
export function iniciarInformeActivitat() {
  if (engegat || !process.env.AULAIA_ACTIVITAT_CLAU) return;
  engegat = true;
  const fetes = new Set<number>();
  const tic = async () => {
    for (const hora of horesTancades(new Date(), 3)) {
      if (fetes.has(hora.getTime())) continue;
      if ((await enviarInformeActivitat(hora)) !== "error") fetes.add(hora.getTime());
    }
    for (const t of fetes) if (Date.now() - t > 6 * HORA_MS) fetes.delete(t);
  };
  setTimeout(() => void tic(), 60_000).unref?.();
  setInterval(() => void tic(), 10 * 60_000).unref?.();
}
