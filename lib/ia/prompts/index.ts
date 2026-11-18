import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fasesDe, type TipusTreball } from "@/lib/domini";

/**
 * Prompts de sistema dels agents, versionats pel nom del fitxer. Canviar un
 * prompt vol dir crear un fitxer nou, mai editar-ne un de publicat: la versió
 * queda desada a cada crida (taula `analisis`).
 *
 * Les v1 són les de la guia tècnica (secció 5), pensades només per al TR. Les
 * v2 (17-11-2026) les generalitzen a qualsevol treball llarg: el tipus de
 * treball i les seves fases entren pels marcadors {{TIPUS}} i {{FASES}}.
 */
const DIR = path.join(process.cwd(), "lib", "ia", "prompts");
const memoria = new Map<string, string>();

function llegeix(fitxer: string): string {
  let text = memoria.get(fitxer);
  if (text === undefined) {
    text = readFileSync(path.join(DIR, fitxer), "utf8").replace(/\r\n/g, "\n").trim();
    memoria.set(fitxer, text);
  }
  return text;
}

export const VERSIO_COMU = "comu.v2";

export interface PromptAgent {
  agent: string;
  /** Versió que es desa a la traça: bloc comú + prompt de l'agent. */
  versio: string;
  sistema: string;
}

const NOM_TIPUS: Record<TipusTreball, string> = {
  tr: "treball de recerca de batxillerat",
  altre: "treball llarg d'aula (projecte, memòria, assaig o similar)",
};

export function promptA1(tipus: TipusTreball): PromptAgent {
  const a1 = llegeix("a1.v2.txt").replace("{{TIPUS}}", NOM_TIPUS[tipus]).replace("{{FASES}}", fasesDe(tipus).join(", "));
  return { agent: "A1", versio: `${VERSIO_COMU}+a1.v2`, sistema: `${llegeix("comu.v2.txt")}\n\n${a1}` };
}
