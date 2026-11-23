/**
 * Credencials del compte de servei de Vertex AI quan no hi ha disc on deixar el
 * fitxer (Railway i altres allotjaments): el contingut del JSON va a la
 * variable GOOGLE_CREDENTIALS_JSON, tal qual o en base64. Al servidor del
 * centre es continua fent servir el fitxer (GOOGLE_APPLICATION_CREDENTIALS).
 *
 * Sense dependències dels SDK: també ho fa servir la validació de l'entorn. El
 * contingut no surt mai en cap missatge d'error ni en cap registre.
 */
export interface CredencialsCompteServei {
  type: "service_account";
  project_id?: string;
  private_key_id?: string;
  private_key: string;
  client_email: string;
  client_id?: string;
  token_uri?: string;
}

export type MotiuCredencials = "format" | "tipus" | "incompletes";

export class ErrorCredencials extends Error {
  constructor(public motiu: MotiuCredencials) {
    super(`CREDENCIALS_${motiu.toUpperCase()}`);
  }
}

/** El JSON tal qual o en base64 (per si l'allotjament espatlla els salts de línia de la clau). */
function aObjecte(valor: string): unknown {
  const net = valor.trim();
  const text = net.startsWith("{") ? net : Buffer.from(net, "base64").toString("utf8");
  try {
    return JSON.parse(text);
  } catch {
    throw new ErrorCredencials("format");
  }
}

export function llegeixCredencials(valor: string): CredencialsCompteServei {
  const j = aObjecte(valor);
  if (!j || typeof j !== "object") throw new ErrorCredencials("format");
  const o = j as Record<string, unknown>;
  // Només un compte de servei: mai les credencials d'una persona.
  if (o.type !== "service_account") throw new ErrorCredencials("tipus");
  const text = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : "");
  if (!text("client_email").includes("@") || !text("private_key").includes("PRIVATE KEY")) throw new ErrorCredencials("incompletes");
  return {
    type: "service_account",
    client_email: text("client_email"),
    // Si algú ha enganxat la clau amb «\n» literals, es tornen salts de línia.
    private_key: text("private_key").replace(/\\n/g, "\n"),
    ...(text("project_id") ? { project_id: text("project_id") } : {}),
    ...(text("private_key_id") ? { private_key_id: text("private_key_id") } : {}),
    ...(text("client_id") ? { client_id: text("client_id") } : {}),
    ...(text("token_uri") ? { token_uri: text("token_uri") } : {}),
  };
}

type Entorn = Record<string, string | undefined>;

/** Les credencials de la variable, o null si no n'hi ha (es fa servir el fitxer). Llança ErrorCredencials si no són vàlides. */
export function credencialsDeLEntorn(env: Entorn = process.env): CredencialsCompteServei | null {
  const valor = env.GOOGLE_CREDENTIALS_JSON?.trim();
  return valor ? llegeixCredencials(valor) : null;
}
