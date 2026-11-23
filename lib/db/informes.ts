import type { Assoliment, Deures, EstatPeticio, EstatResposta, Observacio, Treball } from "@/lib/informes/domini";
import type { DocentConegut, FilaQuadrant } from "@/lib/informes/quadrant";
import type { Db } from "./tipus";

/**
 * Informes de l'equip docent: el quadrant (qui fa cada matèria a cada grup),
 * les peticions del tutor i les respostes dels docents. Totes les consultes
 * filtren pel centre.
 */

// ─── Quadrant ────────────────────────────────────────────────────────────

export interface ConfigQuadrant {
  id: string | null;
  nom: string | null;
  llegit_a: string | null;
}

export async function configQuadrant(db: Db, centreId: number): Promise<ConfigQuadrant> {
  const { rows } = await db.query<ConfigQuadrant>(
    `SELECT quadrant_id AS id, quadrant_nom AS nom, quadrant_llegit_a AS llegit_a FROM centres WHERE id = $1`, [centreId]);
  return rows[0] ?? { id: null, nom: null, llegit_a: null };
}

export async function desaConfigQuadrant(db: Db, centreId: number, q: { id: string; nom: string } | null): Promise<void> {
  await db.query(`UPDATE centres SET quadrant_id = $2, quadrant_nom = $3, quadrant_llegit_a = NULL WHERE id = $1`, [centreId, q?.id ?? null, q?.nom ?? null]);
}

/** El professorat actiu del centre: amb qui s'aparellen els noms del quadrant. */
export async function professoratActiu(db: Db, centreId: number): Promise<DocentConegut[]> {
  const { rows } = await db.query<DocentConegut>(
    `SELECT id, nom, correu FROM usuaris
     WHERE centre_id = $1 AND actiu AND rols && ARRAY['docent', 'tutor', 'coordinacio']::text[]
     ORDER BY NULLIF(nom, '') NULLS LAST, correu`, [centreId]);
  return rows;
}

export async function aliesQuadrant(db: Db, centreId: number): Promise<Map<string, number>> {
  const { rows } = await db.query<{ clau_nom: string; usuari_id: number }>(`SELECT clau_nom, usuari_id FROM alies_quadrant WHERE centre_id = $1`, [centreId]);
  return new Map(rows.map((r) => [r.clau_nom, r.usuari_id]));
}

/** Substitueix l'equip docent del curs pel que diu el quadrant (`db` ha de ser una transacció). */
export async function substitueixEquips(db: Db, centreId: number, curs: string, files: (FilaQuadrant & { docent_id: number | null })[]): Promise<void> {
  await db.query(`DELETE FROM equips_docents WHERE centre_id = $1 AND curs = $2`, [centreId, curs]);
  if (files.length === 0) return;
  await db.query(
    `INSERT INTO equips_docents (centre_id, curs, grup, materia, nom_quadrant, clau_nom, docent_id, optativa, ordre)
     SELECT $1, $2, f.grup, f.materia, f.nom, f.clau, f.docent_id, f.optativa, f.ordre
     FROM jsonb_to_recordset($3::jsonb) AS f(grup text, materia text, nom text, clau text, docent_id int, optativa boolean, ordre int)
     ON CONFLICT (centre_id, curs, grup, materia, clau_nom) DO NOTHING`,
    [centreId, curs, JSON.stringify(files)],
  );
  await db.query(`UPDATE centres SET quadrant_llegit_a = now() WHERE id = $1`, [centreId]);
}

/** La coordinació diu qui és un nom del quadrant: es recorda i s'aplica a l'equip del curs. */
export async function resolAlies(db: Db, centreId: number, curs: string, clauNom: string, usuariId: number): Promise<number> {
  await db.query(
    `INSERT INTO alies_quadrant (centre_id, clau_nom, usuari_id) VALUES ($1, $2, $3)
     ON CONFLICT (centre_id, clau_nom) DO UPDATE SET usuari_id = EXCLUDED.usuari_id`, [centreId, clauNom, usuariId]);
  const { rowCount } = await db.query(
    `UPDATE equips_docents SET docent_id = $4 WHERE centre_id = $1 AND curs = $2 AND clau_nom = $3`, [centreId, curs, clauNom, usuariId]);
  return rowCount ?? 0;
}

export interface ResumGrupQuadrant {
  grup: string;
  materies: number;
  docents: number;
  sense_docent: number;
}

export async function resumGrupsQuadrant(db: Db, centreId: number, curs: string): Promise<ResumGrupQuadrant[]> {
  const { rows } = await db.query<ResumGrupQuadrant>(
    `SELECT grup, count(DISTINCT materia)::int AS materies, count(DISTINCT docent_id)::int AS docents,
       count(*) FILTER (WHERE docent_id IS NULL)::int AS sense_docent
     FROM equips_docents WHERE centre_id = $1 AND curs = $2 GROUP BY grup ORDER BY min(ordre)`, [centreId, curs]);
  return rows;
}

export interface NomSenseDocent {
  nom: string;
  clau_nom: string;
  files: number;
  grups: string[];
  materies: string[];
}

export async function nomsSenseDocent(db: Db, centreId: number, curs: string): Promise<NomSenseDocent[]> {
  const { rows } = await db.query<NomSenseDocent>(
    `SELECT min(nom_quadrant) AS nom, clau_nom, count(*)::int AS files,
       array_agg(DISTINCT grup) AS grups, array_agg(DISTINCT materia) AS materies
     FROM equips_docents WHERE centre_id = $1 AND curs = $2 AND docent_id IS NULL
     GROUP BY clau_nom ORDER BY min(nom_quadrant)`, [centreId, curs]);
  return rows;
}

export async function grupsDelQuadrant(db: Db, centreId: number, curs: string): Promise<string[]> {
  const { rows } = await db.query<{ grup: string }>(
    `SELECT grup FROM equips_docents WHERE centre_id = $1 AND curs = $2 GROUP BY grup ORDER BY min(ordre)`, [centreId, curs]);
  return rows.map((r) => r.grup);
}

export interface FilaEquip {
  id: number;
  materia: string;
  nom_quadrant: string;
  optativa: boolean;
  docent_id: number | null;
  docent_nom: string | null;
  docent_correu: string | null;
}

export async function equipDelGrup(db: Db, centreId: number, curs: string, grup: string): Promise<FilaEquip[]> {
  const { rows } = await db.query<FilaEquip>(
    `SELECT e.id, e.materia, e.nom_quadrant, e.optativa, e.docent_id, u.nom AS docent_nom, u.correu AS docent_correu
     FROM equips_docents e LEFT JOIN usuaris u ON u.id = e.docent_id AND u.centre_id = e.centre_id AND u.actiu
     WHERE e.centre_id = $1 AND e.curs = $2 AND e.grup = $3 ORDER BY e.ordre`, [centreId, curs, grup]);
  return rows;
}

export async function vinculaGrupQuadrant(db: Db, centreId: number, grupId: number, grupQuadrant: string | null): Promise<void> {
  await db.query(`UPDATE grups_tutoria SET grup_quadrant = $3 WHERE id = $1 AND centre_id = $2`, [grupId, centreId, grupQuadrant]);
}

export async function grupQuadrantDe(db: Db, centreId: number, grupId: number): Promise<string | null> {
  const { rows } = await db.query<{ grup_quadrant: string | null }>(`SELECT grup_quadrant FROM grups_tutoria WHERE id = $1 AND centre_id = $2`, [grupId, centreId]);
  return rows[0]?.grup_quadrant ?? null;
}

// ─── Peticions ───────────────────────────────────────────────────────────

export interface Peticio {
  id: number;
  centre_id: number;
  grup_id: number;
  alumne_id: number;
  tutor_id: number | null;
  curs: string;
  data_entrevista: string;
  hora_entrevista: string | null;
  data_limit: string;
  estat: EstatPeticio;
  ia_resum: boolean;
  drive_url: string | null;
  calendar_event_id: string | null;
  /** El termini a l'agenda dels docents (recordatori de dia sencer del compte de Bitàcola). */
  calendar_termini_id: string | null;
  avisos_enviats_a: string | null;
  desada_a: string | null;
  creat_a: string;
}

const COLS_PETICIO = `p.id, p.centre_id, p.grup_id, p.alumne_id, p.tutor_id, p.curs, to_char(p.data_entrevista, 'YYYY-MM-DD') AS data_entrevista,
  p.hora_entrevista, to_char(p.data_limit, 'YYYY-MM-DD') AS data_limit, p.estat, p.ia_resum, p.drive_url, p.calendar_event_id,
  p.calendar_termini_id, p.avisos_enviats_a, p.desada_a, p.creat_a`;

export async function creaPeticio(
  db: Db, centreId: number,
  p: { grup_id: number; alumne_id: number; tutor_id: number; curs: string; data_entrevista: string; hora_entrevista: string | null; data_limit: string },
  respostes: { materia: string; docent_id: number }[],
): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO peticions_informe (centre_id, grup_id, alumne_id, tutor_id, curs, data_entrevista, hora_entrevista, data_limit)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [centreId, p.grup_id, p.alumne_id, p.tutor_id, p.curs, p.data_entrevista, p.hora_entrevista, p.data_limit],
  );
  const id = rows[0]!.id;
  await db.query(
    `INSERT INTO respostes_informe (peticio_id, centre_id, materia, docent_id, ordre)
     SELECT $1, $2, r.materia, r.docent_id, r.ordre FROM jsonb_to_recordset($3::jsonb) AS r(materia text, docent_id int, ordre int)
     ON CONFLICT (peticio_id, materia, docent_id) DO NOTHING`,
    [id, centreId, JSON.stringify(respostes.map((r, i) => ({ ...r, ordre: i })))],
  );
  return id;
}

export async function peticioPerId(db: Db, centreId: number, id: number): Promise<Peticio | null> {
  const { rows } = await db.query<Peticio>(`SELECT ${COLS_PETICIO} FROM peticions_informe p WHERE p.id = $1 AND p.centre_id = $2`, [id, centreId]);
  return rows[0] ?? null;
}

export async function peticioObertaDe(db: Db, centreId: number, alumneId: number): Promise<Peticio | null> {
  const { rows } = await db.query<Peticio>(
    `SELECT ${COLS_PETICIO} FROM peticions_informe p WHERE p.alumne_id = $1 AND p.centre_id = $2 AND p.estat = 'oberta'`, [alumneId, centreId]);
  return rows[0] ?? null;
}

export async function peticionsDesadesDe(db: Db, centreId: number, alumneId: number, curs: string): Promise<Peticio[]> {
  const { rows } = await db.query<Peticio>(
    `SELECT ${COLS_PETICIO} FROM peticions_informe p
     WHERE p.alumne_id = $1 AND p.centre_id = $2 AND p.curs = $3 AND p.estat = 'desada' ORDER BY p.desada_a DESC LIMIT 10`,
    [alumneId, centreId, curs]);
  return rows;
}

export async function marcaAvisos(db: Db, centreId: number, id: number, o: { calendar_event_id?: string | null; calendar_termini_id?: string | null; avisos?: boolean }): Promise<void> {
  if (o.calendar_event_id !== undefined) {
    await db.query(`UPDATE peticions_informe SET calendar_event_id = $3 WHERE id = $1 AND centre_id = $2`, [id, centreId, o.calendar_event_id]);
  }
  if (o.calendar_termini_id !== undefined) {
    await db.query(`UPDATE peticions_informe SET calendar_termini_id = $3 WHERE id = $1 AND centre_id = $2`, [id, centreId, o.calendar_termini_id]);
  }
  if (o.avisos) await db.query(`UPDATE peticions_informe SET avisos_enviats_a = now() WHERE id = $1 AND centre_id = $2`, [id, centreId]);
}

/** Tanca la petició (desada o anul·lada) i esborra les notes lliures: a Bitàcola no en queda cap text. */
export async function tancaPeticio(db: Db, centreId: number, id: number, o: { estat: "desada" | "anullada"; drive_url?: string; ia_resum?: boolean }): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE peticions_informe SET estat = $3, drive_url = COALESCE($4, drive_url), ia_resum = COALESCE($5, ia_resum),
       desada_a = CASE WHEN $3 = 'desada' THEN now() ELSE desada_a END
     WHERE id = $1 AND centre_id = $2 AND estat = 'oberta'`,
    [id, centreId, o.estat, o.drive_url ?? null, o.ia_resum ?? null],
  );
  await db.query(`UPDATE respostes_informe SET nota = NULL WHERE peticio_id = $1 AND centre_id = $2`, [id, centreId]);
  return (rowCount ?? 0) > 0;
}

export interface ResumPeticio {
  alumne_id: number;
  peticio_id: number;
  estat: EstatPeticio;
  data_limit: string;
  data_entrevista: string;
  respostes: number;
  total: number;
  drive_url: string | null;
}

/** La darrera petició de cada alumne del grup (curs actiu): per a la fila del panell. */
export async function resumPeticionsDelGrup(db: Db, centreId: number, grupId: number, curs: string): Promise<ResumPeticio[]> {
  const { rows } = await db.query<ResumPeticio>(
    `SELECT DISTINCT ON (p.alumne_id) p.alumne_id, p.id AS peticio_id, p.estat, to_char(p.data_limit, 'YYYY-MM-DD') AS data_limit,
       to_char(p.data_entrevista, 'YYYY-MM-DD') AS data_entrevista, p.drive_url,
       (SELECT count(*)::int FROM respostes_informe r WHERE r.peticio_id = p.id AND r.estat <> 'pendent') AS respostes,
       (SELECT count(*)::int FROM respostes_informe r WHERE r.peticio_id = p.id) AS total
     FROM peticions_informe p
     WHERE p.grup_id = $1 AND p.centre_id = $2 AND p.curs = $3 AND p.estat <> 'anullada'
     ORDER BY p.alumne_id, p.creat_a DESC`,
    [grupId, centreId, curs]);
  return rows;
}

// ─── Respostes ───────────────────────────────────────────────────────────

export interface Resposta {
  id: number;
  peticio_id: number;
  materia: string;
  docent_id: number;
  docent_nom: string;
  docent_correu: string;
  estat: EstatResposta;
  treball: Treball | null;
  deures: Deures | null;
  assoliment: Assoliment | null;
  observacions: Observacio[];
  nota: string | null;
  respost_a: string | null;
}

const COLS_RESPOSTA = `r.id, r.peticio_id, r.materia, r.docent_id, u.nom AS docent_nom, u.correu AS docent_correu, r.estat, r.treball, r.deures,
  r.assoliment, r.observacions, r.nota, r.respost_a`;

export async function respostesDe(db: Db, centreId: number, peticioId: number): Promise<Resposta[]> {
  const { rows } = await db.query<Resposta>(
    `SELECT ${COLS_RESPOSTA} FROM respostes_informe r JOIN usuaris u ON u.id = r.docent_id
     WHERE r.peticio_id = $1 AND r.centre_id = $2 ORDER BY r.ordre, r.id`, [peticioId, centreId]);
  return rows;
}

export async function respostesDelDocent(db: Db, centreId: number, peticioId: number, docentId: number): Promise<Resposta[]> {
  const { rows } = await db.query<Resposta>(
    `SELECT ${COLS_RESPOSTA} FROM respostes_informe r JOIN usuaris u ON u.id = r.docent_id
     WHERE r.peticio_id = $1 AND r.centre_id = $2 AND r.docent_id = $3 ORDER BY r.ordre, r.id`, [peticioId, centreId, docentId]);
  return rows;
}

export async function desaResposta(
  db: Db, centreId: number, docentId: number,
  r: { id: number; estat: "resposta" | "no_el_tinc"; treball: Treball | null; deures: Deures | null; assoliment: Assoliment | null; observacions: Observacio[]; nota: string | null },
): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE respostes_informe x SET estat = $4, treball = $5, deures = $6, assoliment = $7, observacions = $8, nota = $9, respost_a = now()
     FROM peticions_informe p
     WHERE x.id = $1 AND x.centre_id = $2 AND x.docent_id = $3 AND p.id = x.peticio_id AND p.estat = 'oberta'`,
    [r.id, centreId, docentId, r.estat, r.treball, r.deures, r.assoliment, r.observacions, r.nota],
  );
  return (rowCount ?? 0) > 0;
}

export interface PeticioDelDocent {
  peticio_id: number;
  alumne_nom: string;
  alumne_correu: string;
  grup_nom: string;
  tutor_nom: string | null;
  data_limit: string;
  data_entrevista: string;
  materies: string[];
  pendents: number;
}

/** Les peticions obertes en què aquest docent ha de respondre (o pot encara canviar el que va dir). */
export async function peticionsDelDocent(db: Db, centreId: number, docentId: number): Promise<PeticioDelDocent[]> {
  const { rows } = await db.query<PeticioDelDocent>(
    `SELECT p.id AS peticio_id, a.nom AS alumne_nom, a.correu AS alumne_correu, g.nom AS grup_nom, t.nom AS tutor_nom,
       to_char(p.data_limit, 'YYYY-MM-DD') AS data_limit, to_char(p.data_entrevista, 'YYYY-MM-DD') AS data_entrevista,
       array_agg(r.materia ORDER BY r.ordre) AS materies,
       count(*) FILTER (WHERE r.estat = 'pendent')::int AS pendents
     FROM respostes_informe r
     JOIN peticions_informe p ON p.id = r.peticio_id AND p.estat = 'oberta'
     JOIN usuaris a ON a.id = p.alumne_id
     JOIN grups_tutoria g ON g.id = p.grup_id
     LEFT JOIN usuaris t ON t.id = p.tutor_id
     WHERE r.docent_id = $2 AND r.centre_id = $1
     GROUP BY p.id, a.nom, a.correu, g.nom, t.nom
     ORDER BY count(*) FILTER (WHERE r.estat = 'pendent') = 0, p.data_limit, p.id`,
    [centreId, docentId]);
  return rows;
}

/** Correus dels docents que encara han de respondre una petició (els convidats del recordatori). */
export async function correusPendents(db: Db, centreId: number, peticioId: number): Promise<string[]> {
  const { rows } = await db.query<{ correu: string }>(
    `SELECT DISTINCT u.correu FROM respostes_informe r JOIN usuaris u ON u.id = r.docent_id
     WHERE r.peticio_id = $1 AND r.centre_id = $2 AND r.estat = 'pendent' ORDER BY u.correu`, [peticioId, centreId]);
  return rows.map((r) => r.correu);
}

export async function pendentsDelDocent(db: Db, centreId: number, docentId: number): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    `SELECT count(DISTINCT r.peticio_id)::int AS n FROM respostes_informe r JOIN peticions_informe p ON p.id = r.peticio_id
     WHERE r.docent_id = $2 AND r.centre_id = $1 AND r.estat = 'pendent' AND p.estat = 'oberta'`, [centreId, docentId]);
  return rows[0]?.n ?? 0;
}
