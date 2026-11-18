/**
 * Quin proveïdor d'IA fa servir aquesta instal·lació. Sense dependències dels
 * SDK: també ho llegeix la pàgina de privacitat.
 *
 *   IA_PROVIDER=vertex     Google Cloud Vertex AI amb compte de servei, en una regió de la UE.
 *   IA_PROVIDER=anthropic  API d'Anthropic amb ANTHROPIC_API_KEY.
 *   IA_PROVIDER=demo       Proveïdor de demostració: no surt res del servidor.
 *
 * Sense IA_PROVIDER (només en local; en producció és obligatòria): Anthropic si
 * hi ha clau i, si no, la demo.
 */
export type NomProveidor = "anthropic" | "vertex" | "demo";

export const MODEL_PER_DEFECTE: Record<NomProveidor, string> = {
  anthropic: "claude-haiku-5-5",
  // gemini-2.5-flash es va retirar el 20-10-2026. Es pot canviar amb AI_MODEL_PETIT.
  vertex: "gemini-3.5-flash",
  demo: "demo",
};

export const REGIO_VERTEX_PER_DEFECTE = "europe-west1";

/** Una regió de Vertex dins la UE: `eu` (multiregió) o `europe-…`. Mai `global`. */
export function esRegioUe(regio: string): boolean {
  return regio === "eu" || /^europe-[a-z]+\d+$/.test(regio);
}

type Entorn = Record<string, string | undefined>;

// Llegit en cada crida, no en carregar el mòdul (no es fixa en compilar).
export function proveidorConfigurat(env: Entorn = process.env): NomProveidor {
  const v = env.IA_PROVIDER?.trim();
  if (v === "anthropic" || v === "vertex" || v === "demo") return v;
  return env.ANTHROPIC_API_KEY?.trim() ? "anthropic" : "demo";
}

export function regioVertex(env: Entorn = process.env): string {
  return env.GOOGLE_CLOUD_LOCATION?.trim() || REGIO_VERTEX_PER_DEFECTE;
}
