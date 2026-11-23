/**
 * Avisos per correu amb el compte propi de Bitàcola (Gmail API, només enviar).
 * Com la resta de lib/google, rep el token i el `fetch` per paràmetre: es prova
 * sense xarxa. Els correus no porten mai el nom de cap alumne.
 */
import { ErrorGoogle, type Fetch } from "./api";

const ENVIA = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

/** Una adreça sola, sense espais ni salts de línia (res de capçaleres injectades). */
export function esAdrecaValida(correu: string): boolean {
  return /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(correu);
}

/** Assumpte en UTF-8 segons l'RFC 2047 (si no és ASCII pla). */
export function codificaAssumpte(text: string): string {
  const net = text.replace(/[\r\n]+/g, " ").trim();
  return /^[\x20-\x7e]*$/.test(net) ? net : `=?UTF-8?B?${Buffer.from(net, "utf8").toString("base64")}?=`;
}

/** El missatge sencer (capçaleres i cos en base64), codificat com demana l'API: base64url. */
export function missatgeCru(o: { a: string; assumpte: string; text: string }): string {
  if (!esAdrecaValida(o.a)) throw new ErrorGoogle("servei", 400);
  const cos = Buffer.from(o.text.replace(/\r?\n/g, "\r\n"), "utf8").toString("base64").replace(/(.{76})/g, "$1\r\n");
  const mime = [
    `To: ${o.a}`,
    `Subject: ${codificaAssumpte(o.assumpte)}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    cos,
  ].join("\r\n");
  return Buffer.from(mime, "utf8").toString("base64url");
}

export async function enviaCorreu(f: Fetch, token: string, o: { a: string; assumpte: string; text: string }): Promise<void> {
  const res = await f(ENVIA, {
    method: "POST",
    // El token va sempre a la capçalera, mai a la URL.
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: missatgeCru(o) }),
  });
  if (res.status === 401) throw new ErrorGoogle("invalid_grant", 401);
  if (res.status === 403) throw new ErrorGoogle("permis", 403);
  if (!res.ok) throw new ErrorGoogle("servei", res.status);
}
