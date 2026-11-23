/**
 * Escriptura al Drive del centre per a les actes, amb el compte propi de
 * Bitàcola. Aquest compte només veu les carpetes que el centre li comparteix
 * (a una unitat compartida, com a «Col·laborador»: pot crear i editar, però no
 * esborrar ni moure). Com a lib/google/api.ts, no importa res de servidor:
 * rep el token i el `fetch` per paràmetre, així es prova sense xarxa.
 */
import { ErrorGoogle, type Fetch } from "./api";

const DRIVE = "https://www.googleapis.com/drive/v3";
const PUJADA = "https://www.googleapis.com/upload/drive/v3";
export const MIME_CARPETA = "application/vnd.google-apps.folder";
export const MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

async function envia(f: Fetch, token: string, url: string, init: { method?: string; body?: BodyInit; tipus?: string } = {}): Promise<Record<string, unknown>> {
  const res = await f(url, {
    method: init.method ?? "GET",
    // El token va sempre a la capçalera, mai a la URL.
    headers: { Authorization: `Bearer ${token}`, ...(init.tipus ? { "Content-Type": init.tipus } : {}) },
    body: init.body,
  });
  if (res.status === 401) throw new ErrorGoogle("invalid_grant", 401);
  if (res.status === 403) throw new ErrorGoogle("permis", 403);
  if (res.status === 404) throw new ErrorGoogle("no_trobat", 404);
  if (!res.ok) throw new ErrorGoogle("servei", res.status);
  return (await res.json()) as Record<string, unknown>;
}

function url(base: string, params: Record<string, string>): string {
  const u = new URL(base);
  // Les carpetes de les actes solen ser en una unitat compartida.
  u.searchParams.set("supportsAllDrives", "true");
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
}

export interface InfoCarpeta {
  id: string;
  nom: string;
  /** El compte de Bitàcola hi pot crear fitxers. */
  potEscriure: boolean;
}

/** Comprova que el compte de Bitàcola veu la carpeta i hi pot escriure. */
export async function llegeixCarpeta(f: Fetch, token: string, id: string): Promise<InfoCarpeta> {
  const j = await envia(f, token, url(`${DRIVE}/files/${encodeURIComponent(id)}`, { fields: "id,name,mimeType,trashed,capabilities(canAddChildren)" }));
  if (j.mimeType !== MIME_CARPETA || j.trashed === true) throw new ErrorGoogle("no_trobat", 404);
  const cap = (j.capabilities ?? {}) as { canAddChildren?: boolean };
  return { id: String(j.id), nom: String(j.name ?? ""), potEscriure: cap.canAddChildren === true };
}

/** Contingut d'un fitxer (el document FML_02 d'un alumne, per afegir-hi una entrevista). */
export async function baixaFitxer(f: Fetch, token: string, id: string): Promise<Uint8Array> {
  const res = await f(url(`${DRIVE}/files/${encodeURIComponent(id)}`, { alt: "media" }), { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) throw new ErrorGoogle("invalid_grant", 401);
  if (res.status === 403) throw new ErrorGoogle("permis", 403);
  if (res.status === 404) throw new ErrorGoogle("no_trobat", 404);
  if (!res.ok) throw new ErrorGoogle("servei", res.status);
  return new Uint8Array(await res.arrayBuffer());
}

export const MIME_FULL_GOOGLE = "application/vnd.google-apps.spreadsheet";
export const MIME_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export interface InfoFitxer {
  id: string;
  nom: string;
  mime: string;
}

/** Nom i tipus d'un fitxer que el compte de Bitàcola pot veure (la fulla d'usuaris). */
export async function metadadesFitxer(f: Fetch, token: string, id: string): Promise<InfoFitxer> {
  const j = await envia(f, token, url(`${DRIVE}/files/${encodeURIComponent(id)}`, { fields: "id,name,mimeType,trashed" }));
  if (j.trashed === true) throw new ErrorGoogle("no_trobat", 404);
  return { id: String(j.id), nom: String(j.name ?? ""), mime: String(j.mimeType ?? "") };
}

/**
 * La fulla d'usuaris en format Excel: una fulla de Google s'exporta (amb
 * totes les pestanyes); un Excel pujat tal qual es baixa.
 */
export async function baixaFullCalcul(f: Fetch, token: string, id: string, mime: string): Promise<Uint8Array> {
  if (mime === MIME_XLSX) return baixaFitxer(f, token, id);
  if (mime !== MIME_FULL_GOOGLE) throw new ErrorGoogle("no_trobat", 415);
  const u = new URL(`${DRIVE}/files/${encodeURIComponent(id)}/export`);
  u.searchParams.set("mimeType", MIME_XLSX);
  const res = await f(u.toString(), { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) throw new ErrorGoogle("invalid_grant", 401);
  if (res.status === 403) throw new ErrorGoogle("permis", 403);
  if (res.status === 404) throw new ErrorGoogle("no_trobat", 404);
  if (!res.ok) throw new ErrorGoogle("servei", res.status);
  return new Uint8Array(await res.arrayBuffer());
}

/** Text dins d'una consulta de Drive: cometes i barres escapades. */
function literal(s: string): string {
  return `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

/** Subcarpeta amb aquest nom (p. ex. «Actes 2026-2027»). Si no hi és, la crea. */
export async function assegurarSubcarpeta(f: Fetch, token: string, pareId: string, nom: string): Promise<string> {
  const q = `${literal(pareId)} in parents and name = ${literal(nom)} and mimeType = ${literal(MIME_CARPETA)} and trashed = false`;
  const llista = await envia(f, token, url(`${DRIVE}/files`, { q, fields: "files(id)", pageSize: "1", includeItemsFromAllDrives: "true", corpora: "allDrives" }));
  const trobada = (llista.files as { id: string }[] | undefined)?.[0];
  if (trobada) return trobada.id;
  const nova = await envia(f, token, url(`${DRIVE}/files`, { fields: "id" }), {
    method: "POST", tipus: "application/json", body: JSON.stringify({ name: nom, mimeType: MIME_CARPETA, parents: [pareId] }),
  });
  return String(nova.id);
}

/** Cos multipart/related: metadades en JSON i el fitxer. */
export function cosMultipart(metadades: Record<string, unknown>, contingut: Uint8Array, mime: string, limit: string): Uint8Array {
  const cap = `--${limit}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadades)}\r\n--${limit}\r\nContent-Type: ${mime}\r\n\r\n`;
  const peu = `\r\n--${limit}--`;
  const enc = new TextEncoder();
  const a = enc.encode(cap);
  const b = enc.encode(peu);
  const out = new Uint8Array(a.length + contingut.length + b.length);
  out.set(a, 0);
  out.set(contingut, a.length);
  out.set(b, a.length + contingut.length);
  return out;
}

export interface FitxerDesat {
  id: string;
  url: string;
}

/**
 * Desa el Word de l'acta. Si ja s'havia desat (`fitxerId`), en substitueix el
 * contingut: el document i l'enllaç són els mateixos.
 */
export async function desaDocx(
  f: Fetch, token: string, o: { carpetaId: string; nom: string; contingut: Uint8Array; fitxerId?: string | null; limit?: string },
): Promise<FitxerDesat> {
  const limit = o.limit ?? `bitacola-${Math.random().toString(36).slice(2)}`;
  const tipus = `multipart/related; boundary=${limit}`;
  const camps = { uploadType: "multipart", fields: "id,webViewLink" };
  const j = o.fitxerId
    ? await envia(f, token, url(`${PUJADA}/files/${encodeURIComponent(o.fitxerId)}`, camps), {
      method: "PATCH", tipus, body: Buffer.from(cosMultipart({ name: o.nom }, o.contingut, MIME_DOCX, limit)),
    })
    : await envia(f, token, url(`${PUJADA}/files`, camps), {
      method: "POST", tipus, body: Buffer.from(cosMultipart({ name: o.nom, parents: [o.carpetaId], mimeType: MIME_DOCX }, o.contingut, MIME_DOCX, limit)),
    });
  const id = String(j.id ?? "");
  if (!id) throw new ErrorGoogle("servei");
  return { id, url: typeof j.webViewLink === "string" ? j.webViewLink : `https://drive.google.com/file/d/${encodeURIComponent(id)}/view` };
}
