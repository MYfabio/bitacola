import "server-only";
import { createHash } from "node:crypto";
import { urlLloc } from "@/config/lloc";
import { aleatori } from "@/lib/xifrat";

/**
 * Client OAuth 2.0 / OpenID Connect de Google, compartit per l'inici de
 * sessió (openid email profile) i la connexió del tutor amb Classroom i Drive
 * (només lectura). Authorization code + PKCE.
 *
 * Bitàcola s'instal·la com a app INTERNA del Google Workspace del centre
 * (README, apartat «Google»): per això els permisos de Drive no necessiten la
 * verificació externa de Google.
 */
export const SCOPES_ENTRADA = ["openid", "email", "profile"];

/**
 * Tot de només lectura. `drive.readonly` és el mínim que funciona: cal
 * exportar el text dels documents que l'alumne té a la tasca, i `drive.file`
 * només veu fitxers creats o oberts amb la mateixa app.
 */
export const SCOPES_RECOLLIDA = [
  "https://www.googleapis.com/auth/classroom.courses.readonly",
  "https://www.googleapis.com/auth/classroom.rosters.readonly",
  "https://www.googleapis.com/auth/classroom.profile.emails",
  "https://www.googleapis.com/auth/classroom.coursework.students.readonly",
  "https://www.googleapis.com/auth/drive.readonly",
];

/**
 * El que es demana a Google en connectar: els permisos de dades i, a més,
 * `openid email` per poder comprovar que el compte que consent és el de la
 * sessió oberta (sense aquests dos, el punt userinfo respon 401).
 */
export const SCOPES_PETICIO_RECOLLIDA = ["openid", "email", ...SCOPES_RECOLLIDA];

/**
 * Compte propi de Bitàcola per a les actes (p. ex. bitacola@domini-del-centre).
 * Demana Drive sencer perquè ha d'escriure a carpetes que no ha creat ell, però
 * aquest compte només veu les carpetes que el centre li comparteix. No és mai
 * el compte d'una persona: el callback ho comprova.
 */
export const SCOPE_DRIVE_ACTES = "https://www.googleapis.com/auth/drive";
/** Convocatòries: crear els esdeveniments al calendari del compte de Bitàcola i convidar-hi els membres. */
export const SCOPE_CALENDAR_ACTES = "https://www.googleapis.com/auth/calendar.events";
/** Avisos per correu (peticions d'informe a l'equip docent). Només enviar: no llegeix cap correu. */
export const SCOPE_CORREU_ACTES = "https://www.googleapis.com/auth/gmail.send";
export const SCOPES_PETICIO_ACTES = ["openid", "email", SCOPE_DRIVE_ACTES, SCOPE_CALENDAR_ACTES, SCOPE_CORREU_ACTES];

/** Calendar és opcional: si l'administrador no l'ha autoritzat, Drive funciona igualment. */
export function teScopeCalendar(concedits: string | null | undefined): boolean {
  return (concedits ?? "").split(/\s+/).includes(SCOPE_CALENDAR_ACTES);
}

/** El correu també és opcional: sense, els docents veuen les peticions a Bitàcola. */
export function teScopeCorreu(concedits: string | null | undefined): boolean {
  return (concedits ?? "").split(/\s+/).includes(SCOPE_CORREU_ACTES);
}

export function teScopeActes(concedits: string | undefined): boolean {
  return (concedits ?? "").split(/\s+/).includes(SCOPE_DRIVE_ACTES);
}

/**
 * Google retorna alguns permisos amb el nom antic, que és equivalent. Per
 * exemple, en demanar `classroom.coursework.students.readonly` concedeix
 * `classroom.student-submissions.students.readonly`.
 */
const ALIES: Record<string, string[]> = {
  "https://www.googleapis.com/auth/classroom.coursework.students.readonly": [
    "https://www.googleapis.com/auth/classroom.student-submissions.students.readonly",
  ],
};

/** Permisos de dades que Google no ha concedit (llista buida = tot correcte). */
export function scopesQueFalten(concedits: string | undefined): string[] {
  const donats = new Set((concedits ?? "").split(/\s+/).filter(Boolean));
  return SCOPES_RECOLLIDA.filter((s) => !donats.has(s) && !(ALIES[s] ?? []).some((a) => donats.has(a)));
}

export function googleConfigurat(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

function credencials() {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  if (!id || !secret) throw new Error("Falten GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET");
  return { id, secret };
}

export type CamiRetorn = "/api/auth/google/callback" | "/api/google/callback";

export function redirectUri(cami: CamiRetorn): string {
  return `${urlLloc()}${cami}`;
}

export function crearPkce(): { verifier: string; challenge: string } {
  const verifier = aleatori(48);
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export interface OpcionsAutoritzacio {
  scopes: string[];
  redirect: string;
  state: string;
  challenge: string;
  /** Connexió de recollida: refresh token i consentiment explícit. */
  offline?: boolean;
  /** Mostra sempre el selector de comptes (per triar el compte de Bitàcola i no el propi). */
  triaCompte?: boolean;
  loginHint?: string;
}

export function urlAutoritzacio(o: OpcionsAutoritzacio): string {
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.searchParams.set("client_id", credencials().id);
  u.searchParams.set("redirect_uri", o.redirect);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", o.scopes.join(" "));
  u.searchParams.set("state", o.state);
  u.searchParams.set("code_challenge", o.challenge);
  u.searchParams.set("code_challenge_method", "S256");
  if (o.offline) {
    u.searchParams.set("access_type", "offline");
    u.searchParams.set("prompt", o.triaCompte ? "select_account consent" : "consent");
  } else {
    u.searchParams.set("prompt", "select_account");
  }
  if (o.loginHint) u.searchParams.set("login_hint", o.loginHint);
  return u.toString();
}

export interface TokensGoogle {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  scope?: string;
  expires_in?: number;
}

export async function bescanviarCodi(code: string, verifier: string, redirect: string): Promise<TokensGoogle> {
  const { id, secret } = credencials();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: redirect, grant_type: "authorization_code", code_verifier: verifier }),
  });
  if (!res.ok) throw new Error(`GOOGLE_TOKEN_${res.status}`);
  return (await res.json()) as TokensGoogle;
}

export async function refrescarAccessToken(refreshToken: string): Promise<{ access_token: string; expires_in: number }> {
  const { id, secret } = credencials();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ refresh_token: refreshToken, client_id: id, client_secret: secret, grant_type: "refresh_token" }),
  });
  if (res.status === 400 || res.status === 401) throw new Error("GOOGLE_INVALID_GRANT");
  if (!res.ok) throw new Error(`GOOGLE_TOKEN_${res.status}`);
  return (await res.json()) as { access_token: string; expires_in: number };
}

export async function revocarToken(token: string): Promise<void> {
  // Si Google ja l'havia revocat respon 400: per a nosaltres és el mateix resultat.
  await fetch("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
  }).catch(() => undefined);
}

export interface IdentitatGoogle {
  sub: string;
  email: string;
  email_verified: boolean;
  name: string;
  hd?: string;
}

/**
 * El id_token arriba directament del punt de token de Google per TLS, i en
 * aquest cas Google documenta que no cal verificar-ne la signatura. Sí que
 * comprovem audiència, emissor i caducitat.
 */
export function llegirIdToken(idToken: string): IdentitatGoogle {
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new Error("ID_TOKEN_INVALID");
  const payload = JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8")) as Record<string, unknown>;
  const { id } = credencials();
  if (payload.aud !== id) throw new Error("ID_TOKEN_AUD");
  if (payload.iss !== "https://accounts.google.com" && payload.iss !== "accounts.google.com") throw new Error("ID_TOKEN_ISS");
  if (typeof payload.exp !== "number" || payload.exp * 1000 < Date.now()) throw new Error("ID_TOKEN_EXP");
  if (typeof payload.email !== "string" || typeof payload.sub !== "string") throw new Error("ID_TOKEN_EMAIL");
  return {
    sub: payload.sub,
    email: payload.email,
    email_verified: payload.email_verified === true,
    name: typeof payload.name === "string" ? payload.name : "",
    hd: typeof payload.hd === "string" ? payload.hd : undefined,
  };
}

/** Correu del compte amb què s'ha autoritzat (ha de ser el mateix de la sessió oberta). */
export async function correuDelToken(accessToken: string): Promise<string | null> {
  const res = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) return null;
  const j = (await res.json()) as { email?: string };
  return j.email ?? null;
}
