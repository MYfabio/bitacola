import type { Db, NovaSessioIa, SessioIa } from "./tipus";

const COLS = `id, treball_id, to_char(data, 'YYYY-MM-DD') AS data, eina, fase, us, nivell, preguntes, decisio_alumne,
  nota_propia, origen, dades_personals, avisos, creat_a`;

/** Registre d'ús de la IA d'un treball, de més recent a més antic. */
export async function sessionsDelTreball(db: Db, treballId: number): Promise<SessioIa[]> {
  const { rows } = await db.query<SessioIa>(
    `SELECT ${COLS} FROM sessions_ia WHERE treball_id = $1 ORDER BY data DESC, creat_a DESC`, [treballId]);
  return rows;
}

/** Sessions de tots els treballs indicats (per a l'Excel), amb el nom de l'alumne. Sempre dins del centre. */
export async function sessionsDeTreballs(db: Db, centreId: number, treballIds: number[]): Promise<(SessioIa & { alumne_nom: string })[]> {
  if (treballIds.length === 0) return [];
  const { rows } = await db.query<SessioIa & { alumne_nom: string }>(
    `SELECT s.id, s.treball_id, to_char(s.data, 'YYYY-MM-DD') AS data, s.eina, s.fase, s.us, s.nivell, s.preguntes, s.decisio_alumne,
            s.nota_propia, s.origen, s.dades_personals, s.avisos, s.creat_a, a.nom AS alumne_nom
     FROM sessions_ia s JOIN treballs t ON t.id = s.treball_id JOIN usuaris a ON a.id = t.alumne_id
     WHERE t.centre_id = $1 AND s.treball_id = ANY($2::int[])
     ORDER BY a.nom, s.data, s.creat_a`,
    [centreId, treballIds],
  );
  return rows;
}

export async function crearSessioIa(db: Db, treballId: number, s: NovaSessioIa): Promise<SessioIa> {
  const { rows } = await db.query<SessioIa>(
    `INSERT INTO sessions_ia (treball_id, data, eina, fase, us, nivell, preguntes, decisio_alumne, nota_propia, resum_original, origen, dades_personals, avisos)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12, $13::jsonb)
     RETURNING ${COLS}`,
    [treballId, s.data, s.eina, s.fase, s.us, s.nivell, JSON.stringify(s.preguntes), s.decisio_alumne, s.nota_propia,
      s.resum_original, s.origen, s.dades_personals, JSON.stringify(s.avisos)],
  );
  return rows[0]!;
}
