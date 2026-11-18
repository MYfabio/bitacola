/**
 * Regles d'accés, en un mòdul pur i amb tests (tests/permisos.test.ts).
 * Tres principis:
 *  - res no surt del centre de l'usuari;
 *  - l'alumne només veu els seus treballs; el tutor, els dels seus alumnes; la
 *    coordinació, els treballs de recerca del centre (no els altres treballs d'aula);
 *  - el centre de demostració no s'escriu mai, tingui el rol que tingui.
 */
import type { Rol, TipusTreball } from "@/lib/domini";

export interface Actor {
  usuari: { id: number; centre_id: number; rols: Rol[] };
  centre: { id: number; es_demo: boolean };
}

interface TreballMinim {
  centre_id: number;
  alumne_id: number;
  tutor_id: number | null;
  tipus: TipusTreball;
}

export class ErrorPermis extends Error {
  constructor(public codi: "permis" | "demo" = "permis") {
    super(codi);
  }
}

export function teRol(a: Actor, rol: Rol): boolean {
  return a.usuari.rols.includes(rol);
}

function mateixCentre(a: Actor, centreId: number): boolean {
  return a.usuari.centre_id === a.centre.id && centreId === a.centre.id;
}

export function potVeureTreball(a: Actor, t: TreballMinim): boolean {
  if (!mateixCentre(a, t.centre_id)) return false;
  if (t.alumne_id === a.usuari.id) return true;
  // La coordinació té la visió de conjunt del TR; un projecte o un assaig d'aula és cosa del seu docent.
  if (teRol(a, "coordinacio") && t.tipus === "tr") return true;
  return teRol(a, "tutor") && t.tutor_id === a.usuari.id;
}

/** Només l'alumne escriu al seu treball (registre, fase, declaració). Mai a la demo. */
export function potEscriureAlTreball(a: Actor, t: TreballMinim): boolean {
  return !a.centre.es_demo && mateixCentre(a, t.centre_id) && t.alumne_id === a.usuari.id;
}

/** Veu el panell d'un tutor: ell mateix o la coordinació del centre. */
export function potVeurePanellDe(a: Actor, tutorId: number): boolean {
  return teRol(a, "coordinacio") || (teRol(a, "tutor") && a.usuari.id === tutorId);
}

export function potGestionarCentre(a: Actor, centreId: number): boolean {
  return mateixCentre(a, centreId) && teRol(a, "coordinacio");
}

/** Qualsevol escriptura passa per aquí: la demo és de només lectura. */
export function exigeixEscriptura(a: Actor): void {
  if (a.centre.es_demo) throw new ErrorPermis("demo");
}

export function exigeix(condicio: boolean): asserts condicio {
  if (!condicio) throw new ErrorPermis("permis");
}
