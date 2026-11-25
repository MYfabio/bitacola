import { createHmac } from "node:crypto";

/**
 * Avís a n8n quan la IA falla (contracte comú d'aulaia.cat, tipus «error» amb
 * { on: "ia" }). Si es repeteix, aulaia.cat envia un correu. Mai hi va el
 * document, cap nom ni el missatge de l'error: només el motiu, l'agent i el
 * model. Mai llança ni fa esperar: si n8n no respon en 3 segons o falten
 * N8N_WEBHOOK_URL / AULAIA_WEBHOOK_SECRET, no passa res.
 * Que la IA rebutgi un contingut no és una fallada: no s'avisa.
 */
export type MotiuFallada = "cupo-dia" | "cupo-minut" | "model" | "temps" | "buida" | "format" | "servei";

const darrer = new Map<string, number>();

export function calAvisar(clau: string, ara = Date.now()): boolean {
  if (ara - (darrer.get(clau) ?? 0) < 60_000) return false;
  darrer.set(clau, ara);
  return true;
}

export async function enviarAvisIA(motiu: MotiuFallada, dades: { proveidor: string; model: string | null; agent: string }): Promise<boolean> {
  const url = process.env.N8N_WEBHOOK_URL;
  const secret = process.env.AULAIA_WEBHOOK_SECRET;
  if (!url || !secret) return false;
  const cos = JSON.stringify({
    app: "bitacola",
    tipus: "error",
    centre: null,
    datos: { on: "ia", motiu, proveidor: dades.proveidor, model: dades.model, agent: dades.agent },
    data: new Date().toISOString(),
  });
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Aulaia-Signature": createHmac("sha256", secret).update(cos).digest("hex") },
      body: cos,
      signal: AbortSignal.timeout(3000),
    });
    return r.ok;
  } catch {
    return false;
  }
}

/** Un avís per proveïdor, motiu i minut, en segon pla. */
export function avisarFallada(motiu: MotiuFallada, dades: { proveidor: string; model: string | null; agent: string }): void {
  if (!calAvisar(`${dades.proveidor}:${motiu}`)) return;
  void enviarAvisIA(motiu, dades).catch(() => false);
}
