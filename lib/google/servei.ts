import "server-only";
import { refrescarAccessToken } from "@/lib/auth/google";
import { marcarCaducada, marcarUs, tokenXifratDe } from "@/lib/db/connexions";
import { marcarRecollida } from "@/lib/db/treballs";
import type { Db, Grup } from "@/lib/db/tipus";
import { desxifrar } from "@/lib/xifrat";
import { darreraRevisio, ErrorGoogle, llegirTasca, llistarAlumnes, llistarCursos, llistarLliuraments, llistarTasques, metadadesFitxer, textFitxer, type AlumneClassroom, type CursClassroom, type TascaClassroom } from "./api";
import { recullGrup, type ClientRecollida, type ResumRecollida } from "./recollida";

/** Access token nou a partir del refresh token xifrat del tutor. No es desa mai. */
async function accessTokenDe(db: Db, centreId: number, usuariId: number): Promise<string> {
  const xifrat = await tokenXifratDe(db, centreId, usuariId);
  if (!xifrat) throw new ErrorGoogle("invalid_grant");
  try {
    const { access_token } = await refrescarAccessToken(desxifrar(xifrat));
    await marcarUs(db, centreId, usuariId);
    return access_token;
  } catch (e) {
    // Google ha revocat o caducat el permís: es demana reconnectar, sense error 500.
    if (e instanceof Error && e.message === "GOOGLE_INVALID_GRANT") {
      await marcarCaducada(db, centreId, usuariId);
      throw new ErrorGoogle("invalid_grant");
    }
    throw e;
  }
}

export async function cursosDelTutor(db: Db, centreId: number, usuariId: number): Promise<CursClassroom[]> {
  return llistarCursos(fetch, await accessTokenDe(db, centreId, usuariId));
}

export async function tasquesDelCurs(db: Db, centreId: number, usuariId: number, cursId: string): Promise<TascaClassroom[]> {
  return llistarTasques(fetch, await accessTokenDe(db, centreId, usuariId), cursId);
}

/** Llista de classe d'un curs de Classroom (grups de tutoria), amb el token de lectura del tutor. */
export async function alumnesDelCurs(db: Db, centreId: number, usuariId: number, cursId: string): Promise<AlumneClassroom[]> {
  return llistarAlumnes(fetch, await accessTokenDe(db, centreId, usuariId), cursId);
}

/** Client de recollida amb les API reals de Google (només lectura). */
function clientReal(token: string): ClientRecollida {
  return {
    tasca: (cursId, tascaId) => llegirTasca(fetch, token, cursId, tascaId),
    alumnes: (cursId) => llistarAlumnes(fetch, token, cursId),
    lliuraments: (cursId, tascaId) => llistarLliuraments(fetch, token, cursId, tascaId),
    fitxer: (id) => metadadesFitxer(fetch, token, id),
    text: (id, mime) => textFitxer(fetch, token, id, mime),
    darreraRevisio: (id) => darreraRevisio(fetch, token, id),
  };
}

/** Recull un grup amb el token del seu tutor i deixa constància de l'error si falla. */
export async function recullGrupAmbToken(db: Db, grup: Grup, dominiCentre: string): Promise<ResumRecollida> {
  try {
    const token = await accessTokenDe(db, grup.centre_id, grup.tutor_id);
    return await recullGrup(db, grup, dominiCentre, clientReal(token));
  } catch (e) {
    const codi = e instanceof ErrorGoogle ? e.codi : "servei";
    if (e instanceof ErrorGoogle && e.codi === "invalid_grant") await marcarCaducada(db, grup.centre_id, grup.tutor_id);
    await marcarRecollida(db, grup.id, codi);
    if (e instanceof ErrorGoogle) throw e;
    // Qualsevol altre error (configuració, xarxa) arriba a la pantalla com un avís, no com un error 500.
    console.error("Recollida:", e instanceof Error ? e.message : "error");    throw new ErrorGoogle("servei");
  }
}
