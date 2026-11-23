/**
 * Convocatòries a Google Calendar amb el compte propi de Bitàcola: l'esdeveniment
 * és al seu calendari i els membres de l'òrgan hi són convidats. Google envia
 * el correu d'invitació i el posa a l'agenda de cadascú. Com a lib/google/api.ts,
 * rep el token i el `fetch` per paràmetre: es prova sense xarxa.
 */
import { ErrorGoogle, type Fetch } from "./api";

const CALENDAR = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
export const ZONA_CENTRE = "Europe/Madrid";

export interface Esdeveniment {
  titol: string;
  descripcio: string;
  lloc: string;
  /** YYYY-MM-DD i HH:MM, a l'hora del centre. */
  data: string;
  horaInici: string;
  horaFi: string;
  convidats: string[];
}

/** Si no es diu l'hora d'acabar, la reunió dura una hora. */
export function horaFiPerDefecte(horaInici: string): string {
  const [h, m] = horaInici.split(":").map(Number) as [number, number];
  const total = Math.min(h * 60 + m + 60, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Cos de l'esdeveniment per a l'API de Calendar. Només correus, sense noms: Google ja els coneix. */
export function cosEsdeveniment(e: Esdeveniment): Record<string, unknown> {
  return {
    summary: e.titol,
    description: e.descripcio,
    location: e.lloc || undefined,
    start: { dateTime: `${e.data}T${e.horaInici}:00`, timeZone: ZONA_CENTRE },
    end: { dateTime: `${e.data}T${e.horaFi}:00`, timeZone: ZONA_CENTRE },
    attendees: Array.from(new Set(e.convidats.map((c) => c.trim().toLowerCase()).filter(Boolean))).map((email) => ({ email })),
    guestsCanModify: false,
    reminders: { useDefault: true },
  };
}

const convidatsApi = (correus: string[]) => Array.from(new Set(correus.map((c) => c.trim().toLowerCase()).filter(Boolean))).map((email) => ({ email }));

/** L'endemà d'una data (YYYY-MM-DD): a Calendar, un dia sencer acaba l'endemà. */
export function diaSeguent(data: string): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Un recordatori de dia sencer (p. ex. el termini per respondre un informe). */
export interface RecordatoriDia {
  titol: string;
  descripcio: string;
  data: string;
  convidats: string[];
}

export function cosDiaSencer(e: RecordatoriDia): Record<string, unknown> {
  return {
    summary: e.titol,
    description: e.descripcio,
    start: { date: e.data },
    end: { date: diaSeguent(e.data) },
    attendees: convidatsApi(e.convidats),
    guestsCanModify: false,
    guestsCanInviteOthers: false,
    // Que no ocupi l'agenda: es veu, però no marca la persona com a ocupada.
    transparency: "transparent",
    reminders: { useDefault: true },
  };
}

async function envia(f: Fetch, token: string, url: string, method: string, cos?: unknown): Promise<Record<string, unknown> | null> {
  const res = await f(url, {
    method,
    // El token va sempre a la capçalera, mai a la URL.
    headers: { Authorization: `Bearer ${token}`, ...(cos ? { "Content-Type": "application/json" } : {}) },
    body: cos ? JSON.stringify(cos) : undefined,
  });
  if (res.status === 401) throw new ErrorGoogle("invalid_grant", 401);
  if (res.status === 403) throw new ErrorGoogle("permis", 403);
  if (res.status === 404 || res.status === 410) throw new ErrorGoogle("no_trobat", res.status);
  if (!res.ok) throw new ErrorGoogle("servei", res.status);
  return res.status === 204 ? null : ((await res.json()) as Record<string, unknown>);
}

/** Crea l'esdeveniment i n'envia la invitació a tots els convidats. */
export async function creaEsdeveniment(f: Fetch, token: string, e: Esdeveniment): Promise<{ id: string; url: string | null }> {
  const j = await envia(f, token, `${CALENDAR}?sendUpdates=all`, "POST", cosEsdeveniment(e));
  const id = String(j?.id ?? "");
  if (!id) throw new ErrorGoogle("servei");
  return { id, url: typeof j?.htmlLink === "string" ? j.htmlLink : null };
}

/**
 * Actualitza l'esdeveniment. Amb `avisa`, Google torna a enviar el correu als
 * convidats (canvi de data o d'hora); sense, només canvia el que es veu a l'agenda
 * (un punt nou a l'ordre del dia no ha d'omplir la safata de ningú).
 */
export async function actualitzaEsdeveniment(f: Fetch, token: string, id: string, canvis: Partial<Esdeveniment>, avisa: boolean): Promise<void> {
  const cos: Record<string, unknown> = {};
  if (canvis.descripcio !== undefined) cos.description = canvis.descripcio;
  if (canvis.titol !== undefined) cos.summary = canvis.titol;
  // Canviar els convidats: qui en surt deixa de tenir-lo a l'agenda.
  if (canvis.convidats !== undefined) cos.attendees = convidatsApi(canvis.convidats);
  await envia(f, token, `${CALENDAR}/${encodeURIComponent(id)}?sendUpdates=${avisa ? "all" : "none"}`, "PATCH", cos);
}

/**
 * Crea un recordatori de dia sencer. Amb `avisa`, Google envia la invitació per
 * correu; sense, només apareix a l'agenda dels convidats del centre.
 */
export async function creaRecordatoriDia(f: Fetch, token: string, e: RecordatoriDia, avisa: boolean): Promise<{ id: string }> {
  const j = await envia(f, token, `${CALENDAR}?sendUpdates=${avisa ? "all" : "none"}`, "POST", cosDiaSencer(e));
  const id = String(j?.id ?? "");
  if (!id) throw new ErrorGoogle("servei");
  return { id };
}

/** Anul·la l'esdeveniment (per defecte, avisant els convidats). Si ja no hi era, no passa res. */
export async function cancelaEsdeveniment(f: Fetch, token: string, id: string, avisa = true): Promise<void> {
  try {
    await envia(f, token, `${CALENDAR}/${encodeURIComponent(id)}?sendUpdates=${avisa ? "all" : "none"}`, "DELETE");
  } catch (e) {
    if (e instanceof ErrorGoogle && e.codi === "no_trobat") return;
    throw e;
  }
}
