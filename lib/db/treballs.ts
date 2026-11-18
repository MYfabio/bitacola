import { faseInicial, type Fase, type TipusTreball } from "@/lib/domini";
import type { Db, Grup, Treball } from "./tipus";

const COLS = `id, centre_id, alumne_id, tutor_id, grup_id, tipus, titol, curs, fase, estat, classroom_lliurament_id, creat_a`;
const COLS_GRUP = `id, centre_id, tutor_id, nom, curs, tipus, to_char(data_lliurament, 'YYYY-MM-DD') AS data_lliurament,
  classroom_curs_id, classroom_tasca_id, darrera_recollida, error_recollida`;
const COLS_GRUP_G = `g.id, g.centre_id, g.tutor_id, g.nom, g.curs, g.tipus, to_char(g.data_lliurament, 'YYYY-MM-DD') AS data_lliurament,
  g.classroom_curs_id, g.classroom_tasca_id, g.darrera_recollida, g.error_recollida`;

/** Tot es filtra sempre per centre: un identificador d'un altre centre no retorna res. */
export async function treballPerId(db: Db, centreId: number, id: number): Promise<Treball | null> {
  const { rows } = await db.query<Treball>(`SELECT ${COLS} FROM treballs WHERE id = $1 AND centre_id = $2`, [id, centreId]);
  return rows[0] ?? null;
}

/** Un treball de l'alumne amb el nom del grup (la tasca de Classroom) i la seva data de lliurament. */
export type TreballAmbGrup = Treball & { grup_nom: string | null; grup_data_lliurament: string | null };

/**
 * Treballs de l'alumne en un curs, del més recent al més antic. Abans n'hi
 * havia un per curs (el TR); ara n'hi ha un per tasca importada.
 */
export async function treballsDeAlumne(db: Db, centreId: number, alumneId: number, curs: string): Promise<TreballAmbGrup[]> {
  const { rows } = await db.query<TreballAmbGrup>(
    `SELECT ${COLS.split(", ").map((c) => `t.${c}`).join(", ")}, g.nom AS grup_nom, to_char(g.data_lliurament, 'YYYY-MM-DD') AS grup_data_lliurament
     FROM treballs t LEFT JOIN grups g ON g.id = t.grup_id
     WHERE t.centre_id = $1 AND t.alumne_id = $2 AND t.curs = $3
     ORDER BY t.tipus = 'tr' DESC, t.creat_a DESC, t.id DESC`,
    [centreId, alumneId, curs]);
  return rows;
}

/**
 * Crea o actualitza el treball d'un alumne d'un grup. El TR és un per alumne i
 * curs: si l'alumne canvia de grup de TR, el treball el segueix (amb el seu
 * registre). Qualsevol altre treball és un per alumne i tasca.
 */
export async function assegurarTreball(
  db: Db, centreId: number, d: { alumneId: number; tutorId: number; grupId: number; tipus: TipusTreball; curs: string; classroomLliuramentId?: string | null },
): Promise<Treball> {
  const conflicte = d.tipus === "tr" ? `(alumne_id, curs) WHERE tipus = 'tr'` : `(alumne_id, grup_id)`;
  const { rows } = await db.query<Treball>(
    `INSERT INTO treballs (centre_id, alumne_id, tutor_id, grup_id, tipus, curs, fase, classroom_lliurament_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT ${conflicte} DO UPDATE
       SET tutor_id = EXCLUDED.tutor_id, grup_id = EXCLUDED.grup_id,
           classroom_lliurament_id = COALESCE(EXCLUDED.classroom_lliurament_id, treballs.classroom_lliurament_id)
     RETURNING ${COLS}`,
    [centreId, d.alumneId, d.tutorId, d.grupId, d.tipus, d.curs, faseInicial(d.tipus), d.classroomLliuramentId ?? null],
  );
  return rows[0]!;
}

export async function canviarFase(db: Db, centreId: number, treballId: number, fase: Fase): Promise<void> {
  await db.query(`UPDATE treballs SET fase = $3 WHERE id = $1 AND centre_id = $2`, [treballId, centreId, fase]);
}

export async function canviarTitol(db: Db, centreId: number, treballId: number, titol: string): Promise<void> {
  await db.query(`UPDATE treballs SET titol = $3 WHERE id = $1 AND centre_id = $2`, [treballId, centreId, titol.slice(0, 200)]);
}

export async function canviarEstat(db: Db, centreId: number, treballId: number, estat: Treball["estat"]): Promise<void> {
  await db.query(`UPDATE treballs SET estat = $3 WHERE id = $1 AND centre_id = $2`, [treballId, centreId, estat]);
}

export async function treballsDelGrup(db: Db, centreId: number, grupId: number): Promise<Treball[]> {
  const { rows } = await db.query<Treball>(`SELECT ${COLS} FROM treballs WHERE centre_id = $1 AND grup_id = $2`, [centreId, grupId]);
  return rows;
}

// ─── Grups ───────────────────────────────────────────────────────────────

export async function grupPerId(db: Db, centreId: number, id: number): Promise<Grup | null> {
  const { rows } = await db.query<Grup>(`SELECT ${COLS_GRUP} FROM grups WHERE id = $1 AND centre_id = $2`, [id, centreId]);
  return rows[0] ?? null;
}

export async function grupsDelTutor(db: Db, centreId: number, tutorId: number, curs: string): Promise<Grup[]> {
  const { rows } = await db.query<Grup>(
    `SELECT ${COLS_GRUP} FROM grups WHERE centre_id = $1 AND tutor_id = $2 AND curs = $3 ORDER BY tipus = 'tr' DESC, nom`, [centreId, tutorId, curs]);
  return rows;
}

export async function grupsDelCentre(db: Db, centreId: number, curs: string): Promise<(Grup & { tutor_nom: string })[]> {
  const { rows } = await db.query<Grup & { tutor_nom: string }>(
    `SELECT ${COLS_GRUP_G}, u.nom AS tutor_nom
     FROM grups g JOIN usuaris u ON u.id = g.tutor_id
     WHERE g.centre_id = $1 AND g.curs = $2 ORDER BY g.nom`,
    [centreId, curs],
  );
  return rows;
}

/** Grups amb tasca de Classroom de centres reals: els que recull la tasca nocturna. */
export async function grupsPerRecollir(db: Db): Promise<Grup[]> {
  const { rows } = await db.query<Grup>(
    `SELECT ${COLS_GRUP_G}
     FROM grups g JOIN centres c ON c.id = g.centre_id
     WHERE c.es_demo = FALSE AND g.curs = c.curs_actiu AND g.classroom_curs_id IS NOT NULL AND g.classroom_tasca_id IS NOT NULL`,
  );
  return rows;
}

/**
 * Crea el grup d'una tasca de Classroom. Si la tasca ja estava importada, se'n
 * canvia el nom i el tutor, però no el tipus: els treballs ja creats en depenen.
 */
export async function assegurarGrup(
  db: Db, centreId: number, d: { tutorId: number; nom: string; curs: string; tipus: TipusTreball; classroomCursId: string; classroomTascaId: string },
): Promise<Grup> {
  const { rows } = await db.query<Grup>(
    `INSERT INTO grups (centre_id, tutor_id, nom, curs, tipus, classroom_curs_id, classroom_tasca_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (centre_id, classroom_curs_id, classroom_tasca_id) DO UPDATE SET nom = EXCLUDED.nom, tutor_id = EXCLUDED.tutor_id
     RETURNING ${COLS_GRUP}`,
    [centreId, d.tutorId, d.nom.slice(0, 200), d.curs, d.tipus, d.classroomCursId, d.classroomTascaId],
  );
  return rows[0]!;
}

/** Data de lliurament de la tasca a Classroom (null si no en té). */
export async function desarDataTasca(db: Db, grupId: number, data: string | null): Promise<void> {
  await db.query(`UPDATE grups SET data_lliurament = $2 WHERE id = $1`, [grupId, data]);
}

/** Treballs del grup on l'alumnat ja ha deixat alguna cosa: sessions, declaració o lliurament. */
export async function treballsAmbDades(db: Db, centreId: number, grupId: number): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM treballs t
     WHERE t.centre_id = $1 AND t.grup_id = $2 AND (
       EXISTS (SELECT 1 FROM sessions_ia s WHERE s.treball_id = t.id)
       OR EXISTS (SELECT 1 FROM declaracions d WHERE d.treball_id = t.id)
       OR EXISTS (SELECT 1 FROM lliuraments l WHERE l.treball_id = t.id))`,
    [centreId, grupId],
  );
  return rows[0]?.n ?? 0;
}

/**
 * Esborra un grup i els treballs buits que es van crear en importar-lo, tot en
 * una sola sentència. Els treballs amb dades de l'alumnat no s'esborren mai
 * aquí: si n'hi ha, el grup tampoc s'esborra (cal comprovar-ho abans).
 */
export async function esborrarGrupBuit(db: Db, centreId: number, grupId: number, tutorId: number): Promise<{ esborrat: boolean; treballs: number }> {
  const { rows } = await db.query<{ treballs: number }>(
    `WITH buits AS (
       DELETE FROM treballs t
       WHERE t.centre_id = $1 AND t.grup_id = $2
         AND NOT EXISTS (SELECT 1 FROM sessions_ia s WHERE s.treball_id = t.id)
         AND NOT EXISTS (SELECT 1 FROM declaracions d WHERE d.treball_id = t.id)
         AND NOT EXISTS (SELECT 1 FROM lliuraments l WHERE l.treball_id = t.id)
       RETURNING t.id
     )
     DELETE FROM grups g WHERE g.id = $2 AND g.centre_id = $1 AND g.tutor_id = $3
     RETURNING (SELECT count(*)::int FROM buits) AS treballs`,
    [centreId, grupId, tutorId],
  );
  return rows[0] ? { esborrat: true, treballs: rows[0].treballs } : { esborrat: false, treballs: 0 };
}

export async function marcarRecollida(db: Db, grupId: number, error: string | null): Promise<void> {
  await db.query(
    `UPDATE grups SET darrera_recollida = CASE WHEN $2::text IS NULL THEN now() ELSE darrera_recollida END, error_recollida = $2 WHERE id = $1`,
    [grupId, error],
  );
}
