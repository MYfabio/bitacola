/** Tipus de la capa de dades. Sense dependències de servidor. */
import type { QueryResultRow } from "pg";
import type { Idioma } from "@/config/lloc";
import type { ContingutDeclaracio, Decisio, EstatTreball, Fase, Nivell, Rol, TipusFitxer, TipusTreball, Us } from "@/lib/domini";

/**
 * Interfície mínima d'accés a dades que comparteixen el pool, un client dins
 * d'una transacció i el pool de proves. Tots els repositoris reben un `Db`
 * com a primer argument.
 */
export interface Db {
  query<R extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<{ rows: R[]; rowCount: number | null }>;
}

export interface Centre {
  id: number;
  nom: string;
  domini_google: string;
  curs_actiu: string;
  data_inici: string | null;
  data_lliurament: string | null;
  rubrica_versio: string;
  escala_versio: string;
  termini_esborrat_mesos: number;
  llindar_salt_paraules: number;
  llindar_salt_minuts: number;
  idioma_defecte: Idioma;
  es_demo: boolean;
}

export interface Usuari {
  id: number;
  centre_id: number;
  correu: string;
  nom: string;
  rols: Rol[];
  idioma: Idioma | null;
  actiu: boolean;
}

export interface Grup {
  id: number;
  centre_id: number;
  tutor_id: number;
  nom: string;
  curs: string;
  tipus: TipusTreball;
  /** Data de lliurament de la tasca a Classroom (YYYY-MM-DD). Als TR mana la de la coordinació. */
  data_lliurament: string | null;
  classroom_curs_id: string | null;
  classroom_tasca_id: string | null;
  darrera_recollida: string | null;
  error_recollida: string | null;
}

export interface Treball {
  id: number;
  centre_id: number;
  alumne_id: number;
  tutor_id: number | null;
  grup_id: number | null;
  tipus: TipusTreball;
  titol: string;
  curs: string;
  fase: Fase;
  estat: EstatTreball;
  classroom_lliurament_id: string | null;
  creat_a: string;
}

export interface SessioIa {
  id: number;
  treball_id: number;
  data: string;
  eina: string;
  fase: Fase;
  us: Us[];
  nivell: Nivell;
  preguntes: string[];
  decisio_alumne: Decisio;
  nota_propia: string;
  origen: "resum" | "manual";
  dades_personals: boolean;
  avisos: string[];
  creat_a: string;
}

export interface NovaSessioIa {
  data: string;
  eina: string;
  fase: Fase;
  us: Us[];
  nivell: Nivell;
  preguntes: string[];
  decisio_alumne: Decisio;
  nota_propia: string;
  resum_original: string;
  origen: "resum" | "manual";
  dades_personals: boolean;
  avisos: string[];
}

export interface FitxerTreball {
  id: number;
  treball_id: number;
  drive_id: string;
  nom: string;
  tipus: TipusFitxer;
  mime: string;
  modificat_a: string | null;
  paraules: number | null;
}

export interface Declaracio {
  treball_id: number;
  contingut: ContingutDeclaracio;
  sense_dades_tercers: boolean;
  nom_signatura: string | null;
  signada_a: string | null;
  actualitzada_a: string;
}

/** Lliurament congelat, sense el text (que només es desxifra quan cal). */
export interface LliuramentResum {
  id: number;
  treball_id: number;
  lliurat_a: string;
  congelat_a: string;
  hash_tr: string | null;
  paraules_tr: number | null;
  hash_dossier: string;
  fitxers: { drive_id: string; nom: string; tipus: TipusFitxer; hash: string | null; paraules: number | null }[];
}
