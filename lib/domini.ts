/**
 * Vocabulari del domini: rols, tipus de treball i fases, usos de la IA i escala de
 * nivells. Sense dependències de servidor: es pot importar des de components
 * i tests. Els textos visibles són als diccionaris (missatges/ca.json, es.json).
 */

/**
 * Rols. «docent» és el professorat que no és tutor de cap treball però forma
 * part d'algun òrgan (departament, equip docent…) i, per tant, fa actes.
 * «admin» gestiona els usuaris i la configuració del centre, però no veu els
 * treballs (la direcció, en canvi, entra amb el rol de coordinació).
 */
export const ROLS = ["alumne", "docent", "tutor", "coordinacio", "admin"] as const;
export type Rol = (typeof ROLS)[number];

/** Professorat: qualsevol rol docent (els actes no els veu mai l'alumnat). */
export const ROLS_PROFESSORAT: readonly Rol[] = ["docent", "tutor", "coordinacio"];
export function esProfessorat(rols: readonly Rol[]): boolean {
  return rols.some((r) => ROLS_PROFESSORAT.includes(r));
}

/**
 * Tipus de treball (un per grup, és a dir, per tasca de Classroom):
 *  - tr: treball de recerca de batxillerat; fases del TR, dates de la coordinació;
 *  - altre: qualsevol altre treball llarg (projecte, memòria, assaig…); fases genèriques.
 */
export const TIPUS_TREBALL = ["tr", "altre"] as const;
export type TipusTreball = (typeof TIPUS_TREBALL)[number];

/** Totes les fases possibles. La base de dades les accepta totes; cada treball, només les del seu tipus. */
export const FASES = [
  "tema", "marc_teoric", "metodologia", "treball_camp", "analisi", "redaccio", "conclusions",
  "planificacio", "cerca", "elaboracio", "revisio", "presentacio",
] as const;
export type Fase = (typeof FASES)[number];

export const FASES_TR = ["tema", "marc_teoric", "metodologia", "treball_camp", "analisi", "redaccio", "conclusions"] as const satisfies readonly Fase[];
/** Fases genèriques per a qualsevol treball llarg. Redacció és comuna amb el TR. */
export const FASES_ALTRE = ["planificacio", "cerca", "elaboracio", "redaccio", "revisio", "presentacio"] as const satisfies readonly Fase[];

export function fasesDe(tipus: TipusTreball): readonly Fase[] {
  return tipus === "tr" ? FASES_TR : FASES_ALTRE;
}
/** Fase amb què neix un treball nou: la primera del seu tipus. */
export function faseInicial(tipus: TipusTreball): Fase {
  return fasesDe(tipus)[0]!;
}
export function esFaseDe(tipus: TipusTreball, v: unknown): v is Fase {
  return typeof v === "string" && (fasesDe(tipus) as readonly string[]).includes(v);
}
export function esTipusTreball(v: unknown): v is TipusTreball {
  return typeof v === "string" && (TIPUS_TREBALL as readonly string[]).includes(v);
}

export const USOS = ["idees", "explicacio", "estructura", "revisio", "traduccio", "codi", "dades"] as const;
export type Us = (typeof USOS)[number];

/** Escala pròpia del centre (propia-0-3.v1). */
export const NIVELLS = [0, 1, 2, 3] as const;
export type Nivell = (typeof NIVELLS)[number];

export const DECISIONS = ["acceptat", "modificat", "descartat", "barreja"] as const;
export type Decisio = (typeof DECISIONS)[number];

export const ESTATS_TREBALL = ["en_curs", "lliurat", "en_revisio", "revisat", "tancat"] as const;
export type EstatTreball = (typeof ESTATS_TREBALL)[number];

export const TIPUS_FITXER = ["tr", "presentacio", "full", "registre", "converses", "altre"] as const;
export type TipusFitxer = (typeof TIPUS_FITXER)[number];

/** Fases del TR que, segons la guia del centre, no poden passar del nivell 1. Als altres treballs no hi ha aquest límit. */
export const FASES_NIVELL_MAXIM_1: readonly Fase[] = ["treball_camp", "conclusions"];

export function nivellMaxim1(tipus: TipusTreball, fase: Fase): boolean {
  return tipus === "tr" && FASES_NIVELL_MAXIM_1.includes(fase);
}

export function esFase(v: unknown): v is Fase {
  return typeof v === "string" && (FASES as readonly string[]).includes(v);
}
export function esUs(v: unknown): v is Us {
  return typeof v === "string" && (USOS as readonly string[]).includes(v);
}
export function esDecisio(v: unknown): v is Decisio {
  return typeof v === "string" && (DECISIONS as readonly string[]).includes(v);
}
export function esRol(v: unknown): v is Rol {
  return typeof v === "string" && (ROLS as readonly string[]).includes(v);
}

/** Camps de la declaració final (plantilla de la guia docent, apartat 5). */
export const CAMPS_DECLARACIO = ["eines", "usos", "propi", "verificacio", "prompts", "reflexio"] as const;
export type CampDeclaracio = (typeof CAMPS_DECLARACIO)[number];
export type ContingutDeclaracio = Partial<Record<CampDeclaracio, string>>;

export function dominiDe(correu: string): string {
  return correu.slice(correu.lastIndexOf("@") + 1).toLowerCase();
}
export function normalitzaCorreu(correu: string): string {
  return correu.trim().toLowerCase();
}
