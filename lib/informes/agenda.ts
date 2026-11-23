import "server-only";
import { urlLloc } from "@/config/lloc";
import { correusPendents, marcaAvisos, peticioPerId, type Peticio } from "@/lib/db/informes";
import type { Db } from "@/lib/db/tipus";
import { clientCalendarActes } from "@/lib/google/compte-actes";
import { creaT, type Idioma } from "@/lib/i18n";

/**
 * El termini per respondre una petició d'informe, a l'agenda dels docents: un
 * recordatori de dia sencer al calendari del compte de Bitàcola, amb els
 * docents que encara han de respondre com a convidats. Sense el nom de
 * l'alumne. Qui respon en surt i, quan la petició es tanca, s'esborra.
 *
 * Tot és opcional: si el compte no té el permís de Calendar o Google falla, la
 * petició funciona igual (els docents la veuen a Bitàcola i al correu).
 */

/** Crea el recordatori. Amb `avisa`, Google envia la invitació per correu (si Bitàcola no ha pogut enviar-ne cap). */
export async function apuntaTerminiDocents(
  db: Db, centre: { id: number; idioma_defecte: Idioma }, o: { peticioId: number; grup: string; dataLimit: string; correus: string[]; avisa: boolean },
): Promise<boolean> {
  if (o.correus.length === 0) return false;
  try {
    const calendar = await clientCalendarActes(db, centre.id);
    if (!calendar) return false;
    const t = creaT(centre.idioma_defecte);
    const r = await calendar.recordatori({
      titol: t("infeq.calendar.termini_titol", { grup: o.grup }),
      descripcio: t("infeq.calendar.termini_text", { grup: o.grup, url: `${urlLloc()}/informes/${o.peticioId}` }),
      data: o.dataLimit,
      convidats: o.correus,
    }, o.avisa);
    await marcaAvisos(db, centre.id, o.peticioId, { calendar_termini_id: r.id });
    return true;
  } catch {
    return false;
  }
}

/** Després d'una resposta: al recordatori només hi queden els que encara no han respost (si no en queda cap, s'esborra). */
export async function actualitzaTerminiDocents(db: Db, centreId: number, peticioId: number): Promise<void> {
  try {
    const p = await peticioPerId(db, centreId, peticioId);
    if (!p?.calendar_termini_id) return;
    const calendar = await clientCalendarActes(db, centreId);
    if (!calendar) return;
    const correus = await correusPendents(db, centreId, peticioId);
    if (correus.length === 0) {
      await calendar.cancela(p.calendar_termini_id, false);
      await marcaAvisos(db, centreId, peticioId, { calendar_termini_id: null });
    } else {
      await calendar.actualitza(p.calendar_termini_id, { convidats: correus }, false);
    }
  } catch {
    // L'agenda és una ajuda: si Google falla, la resposta ja està desada.
  }
}

/** Quan la petició es tanca (desada o anul·lada), el recordatori desapareix de l'agenda de tothom, sense correus. */
export async function treuTerminiDocents(db: Db, centreId: number, p: Pick<Peticio, "id" | "calendar_termini_id">): Promise<void> {
  if (!p.calendar_termini_id) return;
  try {
    await (await clientCalendarActes(db, centreId))?.cancela(p.calendar_termini_id, false);
    await marcaAvisos(db, centreId, p.id, { calendar_termini_id: null });
  } catch {
    // Si no es pot esborrar, només queda un recordatori a l'agenda.
  }
}
