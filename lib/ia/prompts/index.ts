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

/**
 * Agents de les actes de reunió (22-11-2026). Tenen el seu bloc comú: el de
 * l'alumnat parla de treballs i d'alumnes, i aquí el material és una acta del professorat.
 */
export const VERSIO_COMU_ACTES = "actes-comu.v1";

export function promptActa(agent: "revisio" | "resum"): PromptAgent {
  // acta-resum.v2 (22-11-2026): també la propera reunió, per convocar-la amb un clic.
  const fitxer = agent === "revisio" ? "acta-revisio.v1" : "acta-resum.v2";
  return {
    agent: agent === "revisio" ? "ACTA_REVISIO" : "ACTA_RESUM",
    versio: `${VERSIO_COMU_ACTES}+${fitxer}`,
    sistema: `${llegeix(`${VERSIO_COMU_ACTES}.txt`)}\n\n${llegeix(`${fitxer}.txt`)}`,
  };
}

/** Redacció de la informació rellevant d'una entrevista de tutoria (22-11-2026). Té les seves pròpies normes. */
export function promptTutoria(): PromptAgent {
  return { agent: "TUTORIA_REDACCIO", versio: "tutoria-redaccio.v1", sistema: llegeix("tutoria-redaccio.v1.txt") };
}

/** Resum de les respostes de l'equip docent per preparar una entrevista amb la família (23-11-2026). */
export function promptInforme(): PromptAgent {
  return { agent: "INFORME_FAMILIA", versio: "informe-familia.v1", sistema: llegeix("informe-familia.v1.txt") };
}

export function promptA1(tipus: TipusTreball): PromptAgent {
  const a1 = llegeix("a1.v2.txt").replace("{{TIPUS}}", NOM_TIPUS[tipus]).replace("{{FASES}}", fasesDe(tipus).join(", "));
  return { agent: "A1", versio: `${VERSIO_COMU}+a1.v2`, sistema: `${llegeix("comu.v2.txt")}\n\n${a1}` };
}
