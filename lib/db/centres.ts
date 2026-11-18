import type { Idioma } from "@/config/lloc";
import type { Centre, Db } from "./tipus";

const COLS = `id, nom, domini_google, curs_actiu, to_char(data_inici, 'YYYY-MM-DD') AS data_inici, to_char(data_lliurament, 'YYYY-MM-DD') AS data_lliurament,
  rubrica_versio, escala_versio, termini_esborrat_mesos, llindar_salt_paraules, llindar_salt_minuts, idioma_defecte, es_demo`;

export async function centrePerId(db: Db, id: number): Promise<Centre | null> {
  const { rows } = await db.query<Centre>(`SELECT ${COLS} FROM centres WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function centrePerDomini(db: Db, domini: string): Promise<Centre | null> {
  const { rows } = await db.query<Centre>(`SELECT ${COLS} FROM centres WHERE domini_google = $1`, [domini.toLowerCase()]);
  return rows[0] ?? null;
}

export async function centreDemo(db: Db): Promise<Centre | null> {
  const { rows } = await db.query<Centre>(`SELECT ${COLS} FROM centres WHERE es_demo = TRUE ORDER BY id LIMIT 1`);
  return rows[0] ?? null;
}

export interface CanvisCentre {
  curs_actiu: string;
  data_inici: string | null;
  data_lliurament: string | null;
  idioma_defecte: Idioma;
  termini_esborrat_mesos: number;
  llindar_salt_paraules: number;
  llindar_salt_minuts: number;
}

export async function editarCentre(db: Db, centreId: number, c: CanvisCentre): Promise<void> {
  await db.query(
    `UPDATE centres SET curs_actiu = $2, data_lliurament = $3, idioma_defecte = $4, termini_esborrat_mesos = $5,
       llindar_salt_paraules = $6, llindar_salt_minuts = $7, data_inici = $8
     WHERE id = $1`,
    [centreId, c.curs_actiu, c.data_lliurament, c.idioma_defecte, c.termini_esborrat_mesos, c.llindar_salt_paraules, c.llindar_salt_minuts, c.data_inici],
  );
}
