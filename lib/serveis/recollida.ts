import "server-only";
import { revocarToken } from "@/lib/auth/google";
import { exigeix, exigeixEscriptura, teRol } from "@/lib/auth/permisos";
import { esborrarConnexio, tokenXifratDe } from "@/lib/db/connexions";
import { registrarAccio } from "@/lib/db/registre";
import { assegurarGrup, grupPerId } from "@/lib/db/treballs";
import type { Db } from "@/lib/db/tipus";
import type { TipusTreball } from "@/lib/domini";
import type { ResumRecollida } from "@/lib/google/recollida";
import { recullGrupAmbToken } from "@/lib/google/servei";
import { desxifrar } from "@/lib/xifrat";
import type { ActorComplet } from "./alumne";

/**
 * El tutor tria el curs, la tasca i el tipus de treball (TR o un altre): es crea
 * el grup i es fa la primera recollida. El tipus ja no es pot canviar després.
 */
export async function importaGrup(db: Db, a: ActorComplet, d: { cursId: string; tascaId: string; nom: string; tipus: TipusTreball }): Promise<ResumRecollida> {
  exigeix(teRol(a, "tutor"));
  exigeixEscriptura(a);
  const grup = await assegurarGrup(db, a.centre.id, {
    tutorId: a.usuari.id, nom: d.nom, curs: a.centre.curs_actiu, tipus: d.tipus, classroomCursId: d.cursId, classroomTascaId: d.tascaId,
  });
  await registrarAccio(db, a.centre.id, a.usuari.id, "importa_grup", `grup:${grup.id}`);
  return recullGrupAmbToken(db, grup, a.centre.domini_google);
}

/** «Actualitza ara»: torna a llegir les carpetes del grup sense esperar la nit. */
export async function actualitzaGrup(db: Db, a: ActorComplet, grupId: number): Promise<ResumRecollida> {
  exigeix(teRol(a, "tutor"));
  exigeixEscriptura(a);
  const grup = await grupPerId(db, a.centre.id, grupId);
  exigeix(grup !== null && grup.tutor_id === a.usuari.id);
  return recullGrupAmbToken(db, grup, a.centre.domini_google);
}

/** Desconnecta: revoca el permís a Google i esborra el token. */
export async function desconnecta(db: Db, a: ActorComplet): Promise<void> {
  exigeix(teRol(a, "tutor"));
  exigeixEscriptura(a);
  const xifrat = await tokenXifratDe(db, a.centre.id, a.usuari.id);
  if (xifrat) await revocarToken(desxifrar(xifrat));
  await esborrarConnexio(db, a.centre.id, a.usuari.id);
  await registrarAccio(db, a.centre.id, a.usuari.id, "desconnecta_google");
}
