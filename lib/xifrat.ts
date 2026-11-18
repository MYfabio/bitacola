import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Xifratge simètric (AES-256-GCM) per als tokens de Google i les còpies dels
 * lliuraments, i signatura HMAC per a les galetes efímeres d'OAuth. Les claus
 * venen de l'entorn i es llegeixen en cada crida.
 */
function clau(): Buffer {
  const b64 = process.env.TOKEN_ENCRYPTION_KEY;
  if (!b64) throw new Error("Falta TOKEN_ENCRYPTION_KEY");
  const k = Buffer.from(b64, "base64");
  if (k.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY ha de ser 32 bytes en base64 (openssl rand -base64 32)");
  return k;
}

export function xifrar(text: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", clau(), iv);
  const dades = Buffer.concat([c.update(text, "utf8"), c.final()]);
  const tag = c.getAuthTag();
  return `v1.${iv.toString("base64url")}.${dades.toString("base64url")}.${tag.toString("base64url")}`;
}

export function desxifrar(blob: string): string {
  const [v, iv, dades, tag] = blob.split(".");
  if (v !== "v1" || !iv || dades === undefined || !tag) throw new Error("BLOB_INVALID");
  const d = createDecipheriv("aes-256-gcm", clau(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(dades, "base64url")), d.final()]).toString("utf8");
}

/** Empremta SHA-256 en hexadecimal: prova que un text no ha canviat. */
export function empremta(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("Falta SESSION_SECRET (mínim 16 caràcters)");
  return s;
}

/** Signa un objecte JSON per posar-lo en una galeta: payload.base64url + "." + hmac. */
export function signar(obj: unknown): string {
  const payload = Buffer.from(JSON.stringify(obj)).toString("base64url");
  const mac = createHmac("sha256", secret()).update(payload).digest("base64url");
  return `${payload}.${mac}`;
}

export function verificar<T = unknown>(valor: string | undefined): T | null {
  if (!valor) return null;
  const punt = valor.lastIndexOf(".");
  if (punt < 1) return null;
  const payload = valor.slice(0, punt);
  const mac = valor.slice(punt + 1);
  const esperat = createHmac("sha256", secret()).update(payload).digest("base64url");
  const a = Buffer.from(mac);
  const b = Buffer.from(esperat);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function aleatori(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}
