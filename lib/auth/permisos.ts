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

/**
 * Configura el centre i gestiona qui hi entra i amb quin rol: la coordinació
 * o l'admin. L'admin no veu els treballs (això és potGestionarCentre).
 */
export function potGestionarUsuaris(a: Actor): boolean {
  return mateixCentre(a, a.centre.id) && (teRol(a, "coordinacio") || teRol(a, "admin"));
}

// ─── Actes ───────────────────────────────────────────────────────────────
//  - només el professorat (docent, tutor o coordinació) hi entra; l'alumnat mai;
//  - la coordinació configura els òrgans i veu i redacta totes les actes del centre;
//  - el cap d'un òrgan convoca i redacta les seves actes;
//  - els membres veuen les convocatòries i les actes publicades del seu òrgan.

interface MembresiaMinima {
  organ_id: number;
  rol: "cap" | "membre";
}

export function esDelProfessorat(a: Actor): boolean {
  return teRol(a, "docent") || teRol(a, "tutor") || teRol(a, "coordinacio");
}

export function potGestionarOrgans(a: Actor): boolean {
  return mateixCentre(a, a.centre.id) && teRol(a, "coordinacio");
}

/** Convoca i redacta les actes d'aquest òrgan: la coordinació o el cap. */
export function potRedactarActes(a: Actor, organ: { id: number; centre_id: number }, m: MembresiaMinima[]): boolean {
  if (!mateixCentre(a, organ.centre_id) || !esDelProfessorat(a)) return false;
  return teRol(a, "coordinacio") || m.some((x) => x.organ_id === organ.id && x.rol === "cap");
}

/** Una acta desada però no publicada només la veuen qui la redacta i la coordinació. */
export function potVeureReunio(a: Actor, r: { organ_id: number; centre_id: number; estat: string }, m: MembresiaMinima[]): boolean {
  if (!mateixCentre(a, r.centre_id) || !esDelProfessorat(a)) return false;
  if (teRol(a, "coordinacio")) return true;
  const membre = m.find((x) => x.organ_id === r.organ_id);
  if (!membre) return false;
  return membre.rol === "cap" || r.estat === "convocada" || r.estat === "publicada";
}

// ─── Acció tutorial ──────────────────────────────────────────────────────
//  - les entrevistes d'un alumne només les veu i les registra el tutor del seu grup;
//  - la coordinació només en veu dades agregades per etapa (mai per tutor ni per alumne);
//  - l'alumnat no hi entra mai.

/** El tutor del grup de tutoria, i ningú més. */
export function potPortarGrupTutoria(a: Actor, g: { centre_id: number; tutor_id: number }): boolean {
  return mateixCentre(a, g.centre_id) && teRol(a, "tutor") && g.tutor_id === a.usuari.id;
}

/** Qualsevol escriptura passa per aquí: la demo és de només lectura. */
export function exigeixEscriptura(a: Actor): void {
  if (a.centre.es_demo) throw new ErrorPermis("demo");
}

export function exigeix(condicio: boolean): asserts condicio {
  if (!condicio) throw new ErrorPermis("permis");
}
