import type { Acord, Canal, Etapa, Interlocutor, Motiu } from "@/lib/tutoria/domini";
import type { Db } from "./tipus";

/**
 * Acció tutorial: grups, alumnat, documents FML_02 i entrevistes. Totes les
 * consultes filtren pel centre. Cap taula no guarda el text de les entrevistes.
 */

export interface GrupTutoria {
  id: number;
  centre_id: number;
  tutor_id: number;
  nom: string;
  curs: string;
  etapa: Etapa;
  classroom_curs_id: string | null;
  darrera_lectura: string | null;
}

export interface AlumneTutoria {
  alumne_id: number;
  nom: string;
  correu: string;
  /** Entrevistes d'aquest curs. */
  entrevistes: number;
  darrera: string | null;
  darrers_acords: Acord[];
  drive_url: string | null;
}

export interface Entrevista {
  id: number;
  alumne_id: number;
  grup_id: number | null;
  tutor_id: number | null;
  curs: string;
  etapa: Etapa;
  data: string;
  canal: Canal;
  interlocutors: Interlocutor[];
  motius: Motiu[];
  acords: Acord[];
  acords_lliures: boolean;
  ia_redaccio: boolean;
}

export interface DocumentTutoria {
  alumne_id: number;
  drive_carpeta_id: string;
  drive_fitxer_id: string;
  drive_url: string;
}

const COLS_GRUP = `id, centre_id, tutor_id, nom, curs, etapa, classroom_curs_id, darrera_lectura`;

// ─── Carpeta de tutoria del centre ───────────────────────────────────────

export async function carpetaTutoria(db: Db, centreId: number): Promise<string | null> {
  const { rows } = await db.query<{ drive_tutoria_carpeta_id: string | null }>(`SELECT drive_tutoria_carpeta_id FROM centres WHERE id = $1`, [centreId]);
  return rows[0]?.drive_tutoria_carpeta_id ?? null;
}

export async function desaCarpetaTutoria(db: Db, centreId: number, carpeta: string | null): Promise<void> {
  await db.query(`UPDATE centres SET drive_tutoria_carpeta_id = $2 WHERE id = $1`, [centreId, carpeta]);
}

// ─── Grups ───────────────────────────────────────────────────────────────

export async function grupsTutoriaDe(db: Db, centreId: number, tutorId: number, curs: string): Promise<GrupTutoria[]> {
  const { rows } = await db.query<GrupTutoria>(
    `SELECT ${COLS_GRUP} FROM grups_tutoria WHERE centre_id = $1 AND tutor_id = $2 AND curs = $3 ORDER BY nom`, [centreId, tutorId, curs]);
  return rows;
}

export async function grupTutoriaPerId(db: Db, centreId: number, id: number): Promise<GrupTutoria | null> {
  const { rows } = await db.query<GrupTutoria>(`SELECT ${COLS_GRUP} FROM grups_tutoria WHERE id = $1 AND centre_id = $2`, [id, centreId]);
  return rows[0] ?? null;
}

export async function assegurarGrupTutoria(
  db: Db, centreId: number, g: { tutor_id: number; nom: string; curs: string; etapa: Etapa; classroom_curs_id: string },
): Promise<GrupTutoria> {
  const { rows } = await db.query<GrupTutoria>(
    `INSERT INTO grups_tutoria (centre_id, tutor_id, nom, curs, etapa, classroom_curs_id) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (centre_id, tutor_id, classroom_curs_id, curs) DO UPDATE SET nom = EXCLUDED.nom, etapa = EXCLUDED.etapa
     RETURNING ${COLS_GRUP}`,
    [centreId, g.tutor_id, g.nom, g.curs, g.etapa, g.classroom_curs_id],
  );
  return rows[0]!;
}

/** Deixa la llista del grup igual que la de Classroom (afegeix i treu; mai esborra usuaris ni entrevistes). */
export async function substitueixAlumnes(db: Db, centreId: number, grupId: number, alumnes: number[]): Promise<void> {
  await db.query(`DELETE FROM alumnes_tutoria WHERE grup_id = $1 AND centre_id = $2 AND NOT (alumne_id = ANY($3::int[]))`, [grupId, centreId, alumnes]);
  await db.query(
    `INSERT INTO alumnes_tutoria (grup_id, centre_id, alumne_id) SELECT $1, $2, unnest($3::int[]) ON CONFLICT DO NOTHING`, [grupId, centreId, alumnes]);
  await db.query(`UPDATE grups_tutoria SET darrera_lectura = now() WHERE id = $1 AND centre_id = $2`, [grupId, centreId]);
}

/** Només un grup sense cap entrevista: el registre no s'esborra des d'aquí. */
export async function esborraGrupTutoriaBuit(db: Db, centreId: number, grupId: number, tutorId: number): Promise<boolean> {
  const { rowCount } = await db.query(
    `DELETE FROM grups_tutoria g WHERE g.id = $1 AND g.centre_id = $2 AND g.tutor_id = $3 AND NOT EXISTS (SELECT 1 FROM entrevistes e WHERE e.grup_id = g.id)`,
    [grupId, centreId, tutorId],
  );
  return (rowCount ?? 0) > 0;
}

/** L'alumnat del grup, amb el que cal per al panell del tutor. */
export async function alumnesDelGrup(db: Db, centreId: number, grupId: number, curs: string): Promise<AlumneTutoria[]> {
  const { rows } = await db.query<AlumneTutoria>(
    `SELECT u.id AS alumne_id, u.nom, u.correu,
       (SELECT count(*)::int FROM entrevistes e WHERE e.alumne_id = u.id AND e.centre_id = $1 AND e.curs = $3) AS entrevistes,
       (SELECT to_char(max(e.data), 'YYYY-MM-DD') FROM entrevistes e WHERE e.alumne_id = u.id AND e.centre_id = $1 AND e.curs = $3) AS darrera,
       COALESCE((SELECT e.acords FROM entrevistes e WHERE e.alumne_id = u.id AND e.centre_id = $1 ORDER BY e.data DESC, e.id DESC LIMIT 1), '{}') AS darrers_acords,
       d.drive_url
     FROM alumnes_tutoria a JOIN usuaris u ON u.id = a.alumne_id
     LEFT JOIN documents_tutoria d ON d.alumne_id = u.id AND d.centre_id = $1
     WHERE a.grup_id = $2 AND a.centre_id = $1 AND u.centre_id = $1
     ORDER BY NULLIF(u.nom, '') NULLS LAST, u.correu`,
    [centreId, grupId, curs],
  );
  return rows;
}

export async function alumneEsDelGrup(db: Db, centreId: number, grupId: number, alumneId: number): Promise<boolean> {
  const { rows } = await db.query(`SELECT 1 FROM alumnes_tutoria WHERE grup_id = $1 AND alumne_id = $2 AND centre_id = $3`, [grupId, alumneId, centreId]);
  return rows.length > 0;
}

// ─── Documents i entrevistes ─────────────────────────────────────────────

export async function documentDe(db: Db, centreId: number, alumneId: number): Promise<DocumentTutoria | null> {
  const { rows } = await db.query<DocumentTutoria>(
    `SELECT alumne_id, drive_carpeta_id, drive_fitxer_id, drive_url FROM documents_tutoria WHERE alumne_id = $1 AND centre_id = $2`, [alumneId, centreId]);
  return rows[0] ?? null;
}

export async function desaDocument(db: Db, centreId: number, d: DocumentTutoria): Promise<void> {
  await db.query(
    `INSERT INTO documents_tutoria (alumne_id, centre_id, drive_carpeta_id, drive_fitxer_id, drive_url) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (alumne_id) DO UPDATE SET drive_carpeta_id = EXCLUDED.drive_carpeta_id, drive_fitxer_id = EXCLUDED.drive_fitxer_id,
       drive_url = EXCLUDED.drive_url, actualitzat_a = now()`,
    [d.alumne_id, centreId, d.drive_carpeta_id, d.drive_fitxer_id, d.drive_url],
  );
}

const COLS_ENTREVISTA = `id, alumne_id, grup_id, tutor_id, curs, etapa, to_char(data, 'YYYY-MM-DD') AS data, canal, interlocutors, motius, acords, acords_lliures, ia_redaccio`;

export async function entrevistesDe(db: Db, centreId: number, alumneId: number): Promise<Entrevista[]> {
  const { rows } = await db.query<Entrevista>(
    `SELECT ${COLS_ENTREVISTA} FROM entrevistes WHERE alumne_id = $1 AND centre_id = $2 ORDER BY data DESC, id DESC LIMIT 50`, [alumneId, centreId]);
  return rows;
}

export interface EntrevistaAmbAlumne {
  id: number;
  alumne_id: number;
  alumne_nom: string;
  alumne_correu: string;
  data: string;
  canal: Canal;
}

/**
 * Entrevistes d'uns alumnes concrets, per al cercador: només la data i el canal.
 * Qui pot demanar-les (el tutor del grup) ho decideix el servei.
 */
export async function entrevistesDelsAlumnes(
  db: Db, centreId: number, alumnes: number[], f: { des?: string | null; fins?: string | null; limit: number },
): Promise<EntrevistaAmbAlumne[]> {
  if (alumnes.length === 0) return [];
  const { rows } = await db.query<EntrevistaAmbAlumne>(
    `SELECT e.id, e.alumne_id, u.nom AS alumne_nom, u.correu AS alumne_correu, to_char(e.data, 'YYYY-MM-DD') AS data, e.canal
     FROM entrevistes e JOIN usuaris u ON u.id = e.alumne_id AND u.centre_id = $1
     WHERE e.centre_id = $1 AND e.alumne_id = ANY($2::int[])
       AND ($3::date IS NULL OR e.data >= $3::date) AND ($4::date IS NULL OR e.data <= $4::date)
     ORDER BY e.data DESC, e.id DESC LIMIT $5`,
    [centreId, alumnes, f.des ?? null, f.fins ?? null, f.limit],
  );
  return rows;
}

export async function creaEntrevista(db: Db, centreId: number, e: Omit<Entrevista, "id">): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO entrevistes (centre_id, grup_id, alumne_id, tutor_id, curs, etapa, data, canal, interlocutors, motius, acords, acords_lliures, ia_redaccio)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
    [centreId, e.grup_id, e.alumne_id, e.tutor_id, e.curs, e.etapa, e.data, e.canal, e.interlocutors, e.motius, e.acords, e.acords_lliures, e.ia_redaccio],
  );
  return rows[0]!.id;
}

// ─── Dades agregades (coordinació) ───────────────────────────────────────

export interface RecompteEtapa {
  etapa: Etapa;
  grups: number;
  alumnes: number;
  alumnes_amb_entrevista: number;
  entrevistes: number;
}

/** Per etapa, mai per tutor ni per grup. */
export async function recomptesPerEtapa(db: Db, centreId: number, curs: string): Promise<RecompteEtapa[]> {
  const { rows } = await db.query<RecompteEtapa>(
    `WITH g AS (SELECT id, etapa FROM grups_tutoria WHERE centre_id = $1 AND curs = $2),
          a AS (SELECT DISTINCT g.etapa, at.alumne_id FROM alumnes_tutoria at JOIN g ON g.id = at.grup_id)
     SELECT e.etapa,
       (SELECT count(*)::int FROM g WHERE g.etapa = e.etapa) AS grups,
       (SELECT count(*)::int FROM a WHERE a.etapa = e.etapa) AS alumnes,
       (SELECT count(*)::int FROM a WHERE a.etapa = e.etapa AND EXISTS (
          SELECT 1 FROM entrevistes x WHERE x.alumne_id = a.alumne_id AND x.centre_id = $1 AND x.curs = $2)) AS alumnes_amb_entrevista,
       (SELECT count(*)::int FROM entrevistes x WHERE x.centre_id = $1 AND x.curs = $2 AND x.etapa = e.etapa) AS entrevistes
     FROM unnest(ARRAY['eso', 'batxillerat', 'fp', 'altre']) AS e(etapa)`,
    [centreId, curs],
  );
  return rows;
}

/** Quantes entrevistes hi ha de cada valor (canal, interlocutor, motiu) per etapa. */
export async function distribucioPerEtapa(db: Db, centreId: number, curs: string): Promise<{ etapa: Etapa; dimensio: "canal" | "interlocutor" | "motiu"; valor: string; n: number }[]> {
  const { rows } = await db.query<{ etapa: Etapa; dimensio: "canal" | "interlocutor" | "motiu"; valor: string; n: number }>(
    `SELECT etapa, 'canal' AS dimensio, canal AS valor, count(*)::int AS n FROM entrevistes WHERE centre_id = $1 AND curs = $2 GROUP BY etapa, canal
     UNION ALL
     SELECT etapa, 'interlocutor', i, count(*)::int FROM entrevistes, unnest(interlocutors) AS i WHERE centre_id = $1 AND curs = $2 GROUP BY etapa, i
     UNION ALL
     SELECT etapa, 'motiu', m, count(*)::int FROM entrevistes, unnest(motius) AS m WHERE centre_id = $1 AND curs = $2 GROUP BY etapa, m`,
    [centreId, curs],
  );
  return rows;
}
