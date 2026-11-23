/**
 * Vocabulari de l'acció tutorial (plantilla FML_02). Sense dependències de
 * servidor. Els textos visibles són als diccionaris (tutoria.*).
 */

export const ETAPES = ["eso", "batxillerat", "fp", "altre"] as const;
export type Etapa = (typeof ETAPES)[number];

export const CANALS = ["entrevista", "trucada"] as const;
export type Canal = (typeof CANALS)[number];

/** Camps oficials de la FML_02. */
export const INTERLOCUTORS = ["alumne", "pare", "mare", "tutor_empresa", "altres"] as const;
export type Interlocutor = (typeof INTERLOCUTORS)[number];

export const MOTIUS = ["seguiment", "dificultats", "comportament", "absentisme", "nese", "orientacio", "familia", "fct", "avaluacio", "altres"] as const;
export type Motiu = (typeof MOTIUS)[number];

export const ACORDS = ["reforc", "seguiment", "nese", "orientacio", "familia_actua", "centre_actua", "empresa_seguiment", "mediacio", "proper_trimestre", "cap_accio"] as const;
export type Acord = (typeof ACORDS)[number];

export const LIMITS_TUTORIA = {
  /** Informació rellevant de l'entrevista (només va al document del Drive). */
  informacio: 6000,
  acordsLliures: 1500,
} as const;

/**
 * Protecció del professorat: les dades de la coordinació s'agreguen per etapa i
 * no es mostren si l'etapa té menys grups que aquest mínim (no s'ha de poder
 * deduir la feina d'un tutor concret).
 */
export const MINIM_GRUPS_AGREGAT = 3;

export function esEtapa(v: unknown): v is Etapa {
  return typeof v === "string" && (ETAPES as readonly string[]).includes(v);
}

/** Carpeta de l'alumne dins la carpeta de tutoria: el nom i l'usuari del correu (per no confondre dos homònims). */
export function nomCarpetaAlumne(nom: string, correu: string): string {
  const usuari = correu.slice(0, correu.indexOf("@"));
  const net = (nom || usuari).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return `${net} (${usuari})`;
}
