import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { ApiError, GoogleGenAI, ThinkingLevel, type GenerateContentResponse } from "@google/genai";
import { z } from "zod";
import type { Fase } from "@/lib/domini";
import { esRegioUe, proveidorConfigurat, regioVertex, type NomProveidor } from "./config";
import { credencialsDeLEntorn, ErrorCredencials, type CredencialsCompteServei } from "./credencials";
import { demoA1, demoInformeFamilia, demoResumActa, demoRevisioActa } from "./demo";

/**
 * Un proveïdor d'IA amb tres implementacions: Google Cloud Vertex AI (compte de
 * servei, regió de la UE), l'API d'Anthropic i la de demostració, que no surt
 * del servidor. Mai l'API de consum de Gemini (AI Studio): les seves condicions
 * no permeten apps adreçades a menors de 18 anys.
 */
export interface PeticioIa {
  agent: string;
  model: string;
  sistema: string;
  /** Ja anonimitzat i sense < ni >; el servei l'embolcalla amb <document>. */
  document: string;
  esquema: z.ZodType;
  /** Fases del tipus de treball. El proveïdor real ja les rep al prompt i a l'esquema; la demo les necessita a part. */
  fases?: readonly Fase[];
  timeoutMs: number;
  /** Límit de tokens de sortida (per defecte 4.000). La revisió d'una acta en necessita més. */
  maxTokens?: number;
  /** Què hi ha dins de <document>: «sessio» (per defecte) o «acta». */
  tipusDocument?: string;
}

export interface RespostaIa {
  /** Sortida sense validar: el servei la passa per l'esquema. null si el model no n'ha donat cap. */
  sortida: unknown;
  tokensEntrada: number;
  tokensSortida: number;
  /** Model que ha respost, si no és el demanat (Vertex en canvia si el demanat ja no hi és). */
  model?: string;
}

export class ErrorProveidor extends Error {
  constructor(public codi: "temps" | "servei" | "rebutjada") {
    super(codi);
  }
}

export interface ProveidorIa {
  nom: NomProveidor;
  genera(p: PeticioIa): Promise<RespostaIa>;
}

const embolcall = (p: PeticioIa) => `<document tipus="${p.tipusDocument ?? "sessio"}">\n${p.document}\n</document>`;
const MAX_TOKENS_PER_DEFECTE = 4000;

export const proveidorAnthropic = (clau: string): ProveidorIa => ({
  nom: "anthropic",
  async genera(p) {
    const client = new Anthropic({ apiKey: clau, timeout: p.timeoutMs, maxRetries: 1 });
    try {
      const r = await client.messages.parse({
        model: p.model,
        max_tokens: p.maxTokens ?? MAX_TOKENS_PER_DEFECTE,
        // Extracció senzilla: poc esforç. La sortida queda lligada a l'esquema.
        output_config: { effort: "low", format: zodOutputFormat(p.esquema) },
        system: p.sistema,
        messages: [{ role: "user", content: embolcall(p) }],
      });
      if (r.stop_reason === "refusal") throw new ErrorProveidor("rebutjada");
      return { sortida: r.parsed_output ?? null, tokensEntrada: r.usage.input_tokens, tokensSortida: r.usage.output_tokens };
    } catch (e) {
      if (e instanceof ErrorProveidor) throw e;
      if (e instanceof Anthropic.APIConnectionTimeoutError) throw new ErrorProveidor("temps");
      // Només l'estat: ni la clau ni el contingut arriben als registres.
      console.error("IA: error del servei", e instanceof Anthropic.APIError ? e.status : "connexio");
      throw new ErrorProveidor("servei");
    }
  },
});

/**
 * L'esquema Zod en JSON Schema per a `responseJsonSchema` de Vertex. Treu
 * `$schema`, que Vertex no admet. Igualment el servei torna a validar la
 * resposta amb Zod: l'esquema de Vertex només guia el model.
 */
export function esquemaPerVertex(esquema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(esquema) as Record<string, unknown>;
  delete json.$schema;
  return json;
}

const MOTIUS_REBUIG = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION", "IMAGE_SAFETY"]);

/** Models estables «gemini-X.Y-flash», del més nou al més antic. */
export function triaFlashEstable(noms: string[], descartat?: string): string | null {
  const versio = (n: string) => Number(n.match(/^gemini-(\d+(?:\.\d+)?)-flash$/)?.[1] ?? 0);
  const estables = noms.filter((n) => /^gemini-\d+(\.\d+)?-flash$/.test(n) && n !== descartat);
  return estables.sort((a, b) => versio(b) - versio(a))[0] ?? null;
}

// Model que substitueix el demanat quan Vertex respon 404 (retirat o no disponible a la regió).
const substituts = new Map<string, string>();

async function modelSubstitut(ai: GoogleGenAI, demanat: string): Promise<string | null> {
  try {
    const noms: string[] = [];
    const pagina = await ai.models.list({ config: { queryBase: true, pageSize: 100 } });
    for await (const m of pagina) {
      if (m.name) noms.push(m.name.split("/").pop()!);
      if (noms.length >= 500) break;
    }
    return triaFlashEstable(noms, demanat);
  } catch {
    return null;
  }
}

function llegeixVertex(r: GenerateContentResponse): RespostaIa {
  const tokensEntrada = r.usageMetadata?.promptTokenCount ?? 0;
  // Els tokens de raonament es facturen com a sortida i compten per al cupo.
  const tokensSortida = (r.usageMetadata?.candidatesTokenCount ?? 0) + (r.usageMetadata?.thoughtsTokenCount ?? 0);
  if (r.promptFeedback?.blockReason) throw new ErrorProveidor("rebutjada");
  const motiu = r.candidates?.[0]?.finishReason;
  if (motiu && MOTIUS_REBUIG.has(motiu)) throw new ErrorProveidor("rebutjada");
  let sortida: unknown = null;
  try {
    sortida = r.text ? JSON.parse(r.text) : null;
  } catch {
    // Resposta tallada (MAX_TOKENS) o no JSON: el servei ho tracta com a format incorrecte i reintenta.
    sortida = null;
  }
  return { sortida, tokensEntrada, tokensSortida };
}

export const proveidorVertex = (c: { projecte: string; regio: string }): ProveidorIa => ({
  nom: "vertex",
  async genera(p) {
    // Credencials: el compte de servei de GOOGLE_CREDENTIALS_JSON (Railway, sense disc) o,
    // si no hi és, el fitxer de GOOGLE_APPLICATION_CREDENTIALS (ADC, al servidor del centre).
    let credencials: CredencialsCompteServei | null;
    try {
      credencials = credencialsDeLEntorn();
    } catch (e) {
      // Només el motiu: el contingut de la variable no arriba mai als registres.
      console.error("IA: GOOGLE_CREDENTIALS_JSON no és vàlida", e instanceof ErrorCredencials ? e.motiu : "");
      throw new ErrorProveidor("servei");
    }
    const ai = new GoogleGenAI({
      vertexai: true, project: c.projecte, location: c.regio,
      ...(credencials ? { googleAuthOptions: { credentials: credencials } } : {}),
      httpOptions: { timeout: p.timeoutMs, retryOptions: { attempts: 2 } },
    });
    let model = substituts.get(p.model) ?? p.model;
    for (let intent = 0; intent < 2; intent++) {
      try {
        const r = await ai.models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ text: embolcall(p) }] }],
          config: {
            systemInstruction: p.sistema,
            temperature: 0.1,
            maxOutputTokens: p.maxTokens ?? MAX_TOKENS_PER_DEFECTE,
            // Extracció senzilla: poc raonament (els models 3.x l'admeten; els antics no).
            ...(/^gemini-([3-9]|\d\d)/.test(model) ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            responseMimeType: "application/json",
            responseJsonSchema: esquemaPerVertex(p.esquema),
            abortSignal: AbortSignal.timeout(p.timeoutMs),
          },
        });
        return { ...llegeixVertex(r), ...(model !== p.model ? { model } : {}) };
      } catch (e) {
        if (e instanceof ErrorProveidor) throw e;
        if (e instanceof ApiError && e.status === 404 && intent === 0) {
          const nou = await modelSubstitut(ai, model);
          if (nou) {
            console.warn(`IA: el model ${model} no és disponible a ${c.regio}; es fa servir ${nou}. Fixeu AI_MODEL_PETIT.`);
            substituts.set(p.model, nou);
            model = nou;
            continue;
          }
        }
        if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) throw new ErrorProveidor("temps");
        // Només l'estat: ni les credencials ni el contingut arriben als registres.
        console.error("IA: error del servei (Vertex)", e instanceof ApiError ? e.status : "connexio");
        throw new ErrorProveidor("servei");
      }
    }
    throw new ErrorProveidor("servei");
  },
});

export const proveidorDemo: ProveidorIa = {
  nom: "demo",
  async genera(p) {
    const sortida = p.agent === "A1" ? demoA1(p.document, p.fases)
      : p.agent === "ACTA_REVISIO" || p.agent === "TUTORIA_REDACCIO" ? demoRevisioActa(p.document)
      : p.agent === "ACTA_RESUM" ? demoResumActa(p.document)
      : p.agent === "INFORME_FAMILIA" ? demoInformeFamilia(p.document)
      : null;
    if (sortida === null) throw new ErrorProveidor("servei");
    return { sortida, tokensEntrada: 0, tokensSortida: 0 };
  },
};

/** Si falta la configuració del proveïdor triat, es diu en cada crida: res de demo silenciosa. */
const senseConfiguracio = (nom: NomProveidor, falta: string): ProveidorIa => ({
  nom,
  async genera() {
    console.error(`IA: IA_PROVIDER=${nom} però falta ${falta}`);
    throw new ErrorProveidor("servei");
  },
});

/** Al centre de demostració sempre la demo; als altres, el de IA_PROVIDER. */
export function triaProveidor(esDemo: boolean): ProveidorIa {
  if (esDemo) return proveidorDemo;
  const nom = proveidorConfigurat();
  if (nom === "vertex") {
    const projecte = process.env.GOOGLE_CLOUD_PROJECT?.trim();
    const regio = regioVertex();
    if (!projecte) return senseConfiguracio("vertex", "GOOGLE_CLOUD_PROJECT");
    // Les dades de menors no surten de la UE, tampoc en local.
    if (!esRegioUe(regio)) return senseConfiguracio("vertex", "una regió de la UE a GOOGLE_CLOUD_LOCATION");
    return proveidorVertex({ projecte, regio });
  }
  if (nom === "anthropic") {
    const clau = process.env.ANTHROPIC_API_KEY?.trim();
    return clau ? proveidorAnthropic(clau) : senseConfiguracio("anthropic", "ANTHROPIC_API_KEY");
  }
  return proveidorDemo;
}
