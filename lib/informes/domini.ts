/**
 * Informes de l'equip docent per preparar una entrevista amb la família.
 *
 * El tutor demana a cada docent de l'alumne com li va a la seva matèria. El
 * docent respon amb opcions tancades (codis) i, si vol, una nota curta. Les
 * opcions són les del model del centre: treball a classe, deures, notes i
 * observacions. Sense dependències de servidor: ho fan servir els formularis,
 * el Word i els tests.
 */

export const TREBALL = ["molt_be", "be", "irregular", "insuficient"] as const;
export type Treball = (typeof TREBALL)[number];

export const DEURES = ["sempre", "gairebe_sempre", "a_vegades", "mai", "no_en_posa"] as const;
export type Deures = (typeof DEURES)[number];

/** Nivell d'assoliment (ESO) o franja de nota (batxillerat): un sol valor per matèria. */
export const ASSOLIMENT = ["excellent", "notable", "assolit", "no_assolit", "sense_notes"] as const;
export type Assoliment = (typeof ASSOLIMENT)[number];

/** Frases ja escrites: les que van bé i les que cal millorar, per marcar amb un clic. */
export const OBSERVACIONS_FORTES = ["participa", "pregunta_dubtes", "treballador", "bona_actitud", "autonom", "ha_millorat"] as const;
export const OBSERVACIONS_MILLORA = ["es_distreu", "parla", "material", "examens", "lliuraments", "assistencia", "conducta", "reforc"] as const;
export const OBSERVACIONS = [...OBSERVACIONS_FORTES, ...OBSERVACIONS_MILLORA] as const;
export type Observacio = (typeof OBSERVACIONS)[number];

export const ESTATS_RESPOSTA = ["pendent", "resposta", "no_el_tinc"] as const;
export type EstatResposta = (typeof ESTATS_RESPOSTA)[number];

export const ESTATS_PETICIO = ["oberta", "desada", "anullada"] as const;
export type EstatPeticio = (typeof ESTATS_PETICIO)[number];

export const LIMITS_INFORME = {
  /** Nota lliure del docent: curta, com al model en paper. */
  nota: 400,
  /** Cada apartat del resum per a l'entrevista (punts forts, a millorar, propostes). */
  resum: 1500,
  /** Docents afegits a mà en una petició (p. ex. als cicles, sense quadrant). */
  afegits: 6,
  materia: 120,
} as const;

/** Dies entre el termini per respondre i l'entrevista, per defecte. */
export const DIES_MARGE = 2;

/** Termini per defecte: dos dies abans de l'entrevista, però mai abans d'avui. */
export function terminiPerDefecte(dataEntrevista: string, avui: string): string {
  const d = new Date(`${dataEntrevista}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return avui;
  d.setUTCDate(d.getUTCDate() - DIES_MARGE);
  const iso = d.toISOString().slice(0, 10);
  return iso < avui ? avui : iso;
}

/** Text comparable: minúscules, sense accents ni signes (com la fulla d'usuaris). */
export function clauText(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** El nom de fitxer de l'informe al Drive de l'alumne. */
export function nomFitxerInforme(prefix: string, alumne: string, data: string): string {
  return `${prefix} · ${alumne.replace(/[\\/:*?"<>|]+/g, " ").trim()} · ${data}.docx`;
}
