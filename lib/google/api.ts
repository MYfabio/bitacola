/**
 * Client mínim, de NOMÉS LECTURA, de les API de Classroom i Drive. No importa
 * res de servidor: rep el token i el `fetch` per paràmetre, així la recollida
 * es pot provar amb respostes simulades (tests/recollida.test.ts).
 */
export type Fetch = typeof fetch;

const CLASSROOM = "https://classroom.googleapis.com/v1";
const DRIVE = "https://www.googleapis.com/drive/v3";

export class ErrorGoogle extends Error {
  constructor(public codi: "invalid_grant" | "permis" | "no_trobat" | "servei", public estat = 0) {
    super(`GOOGLE_${codi.toUpperCase()}`);
  }
}

async function peticio(f: Fetch, token: string, url: string, params: Record<string, string> = {}): Promise<Response> {
  const u = new URL(url);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  // El token va sempre a la capçalera, mai a la URL.
  const res = await f(u, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) throw new ErrorGoogle("invalid_grant", 401);
  if (res.status === 403) throw new ErrorGoogle("permis", 403);
  if (res.status === 404) throw new ErrorGoogle("no_trobat", 404);
  if (!res.ok) throw new ErrorGoogle("servei", res.status);
  return res;
}

async function json<T>(f: Fetch, token: string, url: string, params: Record<string, string> = {}): Promise<T> {
  return (await (await peticio(f, token, url, params)).json()) as T;
}

/** Recorre totes les pàgines d'una llista (un curs pot tenir més de 100 alumnes). */
async function paginat<T>(f: Fetch, token: string, url: string, params: Record<string, string>, clau: string): Promise<T[]> {
  const out: T[] = [];
  let pageToken = "";
  do {
    const j = await json<Record<string, unknown>>(f, token, url, { ...params, pageSize: "100", ...(pageToken ? { pageToken } : {}) });
    out.push(...((j[clau] as T[] | undefined) ?? []));
    pageToken = typeof j.nextPageToken === "string" ? j.nextPageToken : "";
  } while (pageToken);
  return out;
}

// ─── Classroom ───────────────────────────────────────────────────────────

export interface CursClassroom {
  id: string;
  name: string;
  section?: string;
}

export interface TascaClassroom {
  id: string;
  title: string;
  workType?: string;
  state?: string;
  /** Data i hora de lliurament, en UTC (Classroom les dona per separat). */
  dueDate?: { year?: number; month?: number; day?: number };
  dueTime?: { hours?: number; minutes?: number };
}

/**
 * Data de lliurament de la tasca al calendari del centre (YYYY-MM-DD). Classroom
 * la dona en UTC: una tasca per a les 00:30 del dia 15 arriba com el 14 a les 23:30.
 */
export function dataLliuramentTasca(t: Pick<TascaClassroom, "dueDate" | "dueTime">, zona = "Europe/Madrid"): string | null {
  const d = t.dueDate;
  if (!d?.year || !d.month || !d.day) return null;
  // Sense hora, la data és la que es veu a Classroom.
  if (!t.dueTime) return `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
  const utc = new Date(Date.UTC(d.year, d.month - 1, d.day, t.dueTime.hours ?? 0, t.dueTime.minutes ?? 0));
  return new Intl.DateTimeFormat("en-CA", { timeZone: zona }).format(utc);
}

export interface AlumneClassroom {
  userId: string;
  nom: string;
  correu: string | null;
}

export interface AdjuntClassroom {
  driveFile?: { id: string; title?: string };
}

export interface LliuramentClassroom {
  id: string;
  userId: string;
  /** NEW | CREATED | TURNED_IN | RETURNED | RECLAIMED_BY_STUDENT */
  state: string;
  updateTime?: string;
  assignmentSubmission?: { attachments?: AdjuntClassroom[] };
  submissionHistory?: { stateHistory?: { state?: string; stateTimestamp?: string } }[];
}

export function llistarCursos(f: Fetch, token: string): Promise<CursClassroom[]> {
  return paginat<CursClassroom>(f, token, `${CLASSROOM}/courses`, { teacherId: "me", courseStates: "ACTIVE" }, "courses");
}

export function llistarTasques(f: Fetch, token: string, cursId: string): Promise<TascaClassroom[]> {
  return paginat<TascaClassroom>(f, token, `${CLASSROOM}/courses/${encodeURIComponent(cursId)}/courseWork`, { orderBy: "updateTime desc" }, "courseWork");
}

/** Una sola tasca, per llegir-ne la data de lliurament a cada recollida. null si ja no existeix. */
export async function llegirTasca(f: Fetch, token: string, cursId: string, tascaId: string): Promise<TascaClassroom | null> {
  try {
    return await json<TascaClassroom>(f, token, `${CLASSROOM}/courses/${encodeURIComponent(cursId)}/courseWork/${encodeURIComponent(tascaId)}`);
  } catch (e) {
    if (e instanceof ErrorGoogle && e.codi === "no_trobat") return null;
    throw e;
  }
}

interface Membre {
  userId: string;
  profile?: { id?: string; name?: { fullName?: string }; emailAddress?: string };
}

export async function llistarAlumnes(f: Fetch, token: string, cursId: string): Promise<AlumneClassroom[]> {
  const membres = await paginat<Membre>(f, token, `${CLASSROOM}/courses/${encodeURIComponent(cursId)}/students`, {}, "students");
  return membres.map((m) => ({ userId: m.profile?.id ?? m.userId, nom: m.profile?.name?.fullName ?? "", correu: m.profile?.emailAddress?.toLowerCase() ?? null }));
}

export function llistarLliuraments(f: Fetch, token: string, cursId: string, tascaId: string): Promise<LliuramentClassroom[]> {
  return paginat<LliuramentClassroom>(
    f, token, `${CLASSROOM}/courses/${encodeURIComponent(cursId)}/courseWork/${encodeURIComponent(tascaId)}/studentSubmissions`, {}, "studentSubmissions");
}

/** Moment en què l'alumne ha marcat «Lliurat» per darrera vegada. */
export function momentLliurat(l: LliuramentClassroom): string | null {
  if (l.state !== "TURNED_IN") return null;
  const moments = (l.submissionHistory ?? [])
    .map((h) => h.stateHistory)
    .filter((s): s is { state: string; stateTimestamp: string } => s?.state === "TURNED_IN" && typeof s.stateTimestamp === "string")
    .map((s) => s.stateTimestamp)
    .sort();
  return moments.at(-1) ?? l.updateTime ?? null;
}

// ─── Drive ───────────────────────────────────────────────────────────────

export interface MetaFitxer {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
}

export async function metadadesFitxer(f: Fetch, token: string, id: string): Promise<MetaFitxer | null> {
  try {
    return await json<MetaFitxer>(f, token, `${DRIVE}/files/${encodeURIComponent(id)}`, { fields: "id,name,mimeType,modifiedTime", supportsAllDrives: "true" });
  } catch (e) {
    // Un fitxer esborrat o al qual el tutor ja no té accés no atura la recollida.
    if (e instanceof ErrorGoogle && (e.codi === "no_trobat" || e.codi === "permis")) return null;
    throw e;
  }
}

/** Text pla d'un document o presentació de Google (exportació) o d'un fitxer de text. */
export async function textFitxer(f: Fetch, token: string, id: string, mime: string): Promise<string | null> {
  try {
    const esGoogle = mime.startsWith("application/vnd.google-apps.");
    const res = esGoogle
      ? await peticio(f, token, `${DRIVE}/files/${encodeURIComponent(id)}/export`, { mimeType: "text/plain" })
      : await peticio(f, token, `${DRIVE}/files/${encodeURIComponent(id)}`, { alt: "media", supportsAllDrives: "true" });
    return await res.text();
  } catch (e) {
    if (e instanceof ErrorGoogle && e.codi !== "invalid_grant") return null;
    throw e;
  }
}

/** Darrera revisió coneguda d'un fitxer (identificador i hora). */
export async function darreraRevisio(f: Fetch, token: string, id: string): Promise<{ id: string; modifiedTime: string } | null> {
  try {
    let darrera: { id: string; modifiedTime: string } | null = null;
    let pageToken = "";
    do {
      const j = await json<{ revisions?: { id: string; modifiedTime: string }[]; nextPageToken?: string }>(
        f, token, `${DRIVE}/files/${encodeURIComponent(id)}/revisions`,
        { fields: "nextPageToken,revisions(id,modifiedTime)", pageSize: "1000", ...(pageToken ? { pageToken } : {}) });
      darrera = j.revisions?.at(-1) ?? darrera;
      pageToken = j.nextPageToken ?? "";
    } while (pageToken);
    return darrera;
  } catch (e) {
    if (e instanceof ErrorGoogle && e.codi !== "invalid_grant") return null;
    throw e;
  }
}
