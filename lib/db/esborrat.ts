import { calEsborrar } from "@/lib/esborrat";
import type { Db } from "./tipus";

/** Què s'ha esborrat (o s'esborraria, en mode prova) d'un centre i curs. */
export interface EsborratCurs {
  centre_id: number;
  curs: string;
  treballs: number;
  sessions: number;
  declaracions: number;
  lliuraments: number;
  fitxers: number;
  versions: number;
  analisis: number;
  /** Acció tutorial: entrevistes (metadades) i grups de tutoria del curs. */
  entrevistes: number;
  grups_tutoria: number;
  /** Informes de l'equip docent: peticions (amb les respostes) i l'equip docent del curs. */
  peticions_informe: number;
  equips_docents: number;
}

interface Candidat {
  centre_id: number;
  curs: string;
  termini_esborrat_mesos: number;
}

/** Cursos amb treballs o tutoria on ja ha passat el termini d'esborrat. Mai el centre de demostració. */
export async function cursosPerEsborrar(db: Db, avui: string): Promise<Candidat[]> {
  const { rows } = await db.query<Candidat>(
    `SELECT DISTINCT x.centre_id, x.curs, c.termini_esborrat_mesos
     FROM (SELECT centre_id, curs FROM treballs UNION SELECT centre_id, curs FROM grups_tutoria UNION SELECT centre_id, curs FROM entrevistes
           UNION SELECT centre_id, curs FROM peticions_informe UNION SELECT centre_id, curs FROM equips_docents) x
     JOIN centres c ON c.id = x.centre_id
     WHERE c.es_demo = FALSE
     ORDER BY x.centre_id, x.curs`,
  );
  return rows.filter((r) => calEsborrar(r.curs, r.termini_esborrat_mesos, avui));
}

const COMPTES = `
  (SELECT count(*)::int FROM sessions_ia WHERE treball_id IN (SELECT id FROM t)) AS sessions,
  (SELECT count(*)::int FROM declaracions WHERE treball_id IN (SELECT id FROM t)) AS declaracions,
  (SELECT count(*)::int FROM lliuraments WHERE treball_id IN (SELECT id FROM t)) AS lliuraments,
  (SELECT count(*)::int FROM fitxers_treball WHERE treball_id IN (SELECT id FROM t)) AS fitxers,
  (SELECT count(*)::int FROM versions_document WHERE treball_id IN (SELECT id FROM t)) AS versions,
  (SELECT count(*)::int FROM analisis WHERE treball_id IN (SELECT id FROM t)) AS analisis,
  (SELECT count(*)::int FROM t) AS treballs,
  (SELECT count(*)::int FROM entrevistes WHERE centre_id = $1 AND curs = $2) AS entrevistes,
  (SELECT count(*)::int FROM grups_tutoria WHERE centre_id = $1 AND curs = $2) AS grups_tutoria,
  (SELECT count(*)::int FROM peticions_informe WHERE centre_id = $1 AND curs = $2) AS peticions_informe,
  (SELECT count(*)::int FROM equips_docents WHERE centre_id = $1 AND curs = $2) AS equips_docents`;

/**
 * Esborra els documents i les anàlisis d'un curs: el registre de sessions, la
 * declaració, les còpies dels lliuraments, els fitxers i versions llegits de
 * Drive i la traça de les crides d'IA. Del treball només queda la fila
 * mínima (alumne, tutor, curs) per a la valoració, que segueix la normativa
 * d'avaluació. De l'acció tutorial s'esborren les entrevistes (metadades) i els
 * grups de tutoria del curs; els documents FML_02 són del centre, al seu Drive.
 * Amb `prova`, només compta i no esborra res.
 */
export async function esborrarCurs(db: Db, centreId: number, curs: string, prova: boolean): Promise<EsborratCurs> {
  const t = `WITH t AS (SELECT id FROM treballs WHERE centre_id = $1 AND curs = $2)`;
  const { rows } = await db.query<Omit<EsborratCurs, "centre_id" | "curs">>(`${t} SELECT ${COMPTES}`, [centreId, curs]);
  const comptes = { centre_id: centreId, curs, ...rows[0]! };
  if (prova) return comptes;
  await db.query(
    `${t},
       s AS (DELETE FROM sessions_ia WHERE treball_id IN (SELECT id FROM t) RETURNING 1),
       d AS (DELETE FROM declaracions WHERE treball_id IN (SELECT id FROM t) RETURNING 1),
       l AS (DELETE FROM lliuraments WHERE treball_id IN (SELECT id FROM t) RETURNING 1),
       f AS (DELETE FROM fitxers_treball WHERE treball_id IN (SELECT id FROM t) RETURNING 1),
       v AS (DELETE FROM versions_document WHERE treball_id IN (SELECT id FROM t) RETURNING 1),
       a AS (DELETE FROM analisis WHERE treball_id IN (SELECT id FROM t) RETURNING 1)
     UPDATE treballs SET titol = '', classroom_lliurament_id = NULL WHERE id IN (SELECT id FROM t)`,
    [centreId, curs],
  );
  await db.query(`DELETE FROM entrevistes WHERE centre_id = $1 AND curs = $2`, [centreId, curs]);
  // Les respostes van amb la petició (ON DELETE CASCADE).
  await db.query(`DELETE FROM peticions_informe WHERE centre_id = $1 AND curs = $2`, [centreId, curs]);
  await db.query(`DELETE FROM grups_tutoria WHERE centre_id = $1 AND curs = $2`, [centreId, curs]);
  await db.query(`DELETE FROM equips_docents WHERE centre_id = $1 AND curs = $2`, [centreId, curs]);
  return comptes;
}
