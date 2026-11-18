import type { EstatTreball, Fase, TipusTreball } from "@/lib/domini";
import type { Db } from "./tipus";

/** Una fila del panell: el que el tutor veu de cada alumne sense obrir cap document. */
export interface FilaPanell {
  treball_id: number;
  alumne_id: number;
  alumne_nom: string;
  tutor_id: number | null;
  tutor_nom: string | null;
  grup_id: number | null;
  grup_nom: string | null;
  tipus: TipusTreball;
  titol: string;
  fase: Fase;
  estat: EstatTreball;
  /** Darrera modificació del document principal del treball a Drive. */
  darrera_activitat: string | null;
  paraules: number | null;
  /** Paraules de la darrera versió coneguda de fa 7 dies o més; null si no en tenim referència. */
  paraules_fa_7_dies: number | null;
  sessions: number;
  sessions_setmana: number;
  nivell_maxim: number | null;
  darrera_sessio: string | null;
  lliurat_a: string | null;
  declaracio_signada_a: string | null;
}

/**
 * Panell d'un centre i curs. Amb `tutorId`, només els treballs d'aquell tutor;
 * amb `tipus`, només els d'aquell tipus (la coordinació només veu els TR).
 * El filtre de centre no és opcional: cap consulta no surt del centre.
 */
export async function filesPanell(db: Db, centreId: number, curs: string, filtre: { tutorId?: number; tipus?: TipusTreball } = {}): Promise<FilaPanell[]> {
  const { rows } = await db.query<FilaPanell>(
    `SELECT t.id AS treball_id, a.id AS alumne_id, a.nom AS alumne_nom, t.tutor_id, tu.nom AS tutor_nom,
            t.grup_id, g.nom AS grup_nom, t.tipus, t.titol, t.fase, t.estat,
       (SELECT max(f.modificat_a) FROM fitxers_treball f WHERE f.treball_id = t.id AND f.tipus = 'tr') AS darrera_activitat,
       (SELECT f.paraules FROM fitxers_treball f WHERE f.treball_id = t.id AND f.tipus = 'tr'
          ORDER BY f.modificat_a DESC NULLS LAST LIMIT 1) AS paraules,
       (SELECT v.paraules FROM versions_document v WHERE v.treball_id = t.id AND v.data <= now() - interval '7 days'
          ORDER BY v.data DESC LIMIT 1) AS paraules_fa_7_dies,
       (SELECT count(*)::int FROM sessions_ia s WHERE s.treball_id = t.id) AS sessions,
       (SELECT count(*)::int FROM sessions_ia s WHERE s.treball_id = t.id AND s.data > current_date - 7) AS sessions_setmana,
       (SELECT max(s.nivell)::int FROM sessions_ia s WHERE s.treball_id = t.id) AS nivell_maxim,
       (SELECT max(s.creat_a) FROM sessions_ia s WHERE s.treball_id = t.id) AS darrera_sessio,
       (SELECT l.lliurat_a FROM lliuraments l WHERE l.treball_id = t.id ORDER BY l.lliurat_a DESC LIMIT 1) AS lliurat_a,
       (SELECT d.signada_a FROM declaracions d WHERE d.treball_id = t.id) AS declaracio_signada_a
     FROM treballs t
     JOIN usuaris a ON a.id = t.alumne_id
     LEFT JOIN usuaris tu ON tu.id = t.tutor_id
     LEFT JOIN grups g ON g.id = t.grup_id
     WHERE t.centre_id = $1 AND t.curs = $2 AND ($3::int IS NULL OR t.tutor_id = $3) AND ($4::text IS NULL OR t.tipus = $4)
     ORDER BY a.nom`,
    [centreId, curs, filtre.tutorId ?? null, filtre.tipus ?? null],
  );
  return rows;
}

export const DIES_SENSE_ACTIVITAT = 15;

/** Sense activitat: ni el document ni el registre s'han mogut en 15 dies (i el treball no està lliurat). */
export function senseActivitat(f: Pick<FilaPanell, "darrera_activitat" | "darrera_sessio" | "estat">, ara: Date = new Date()): boolean {
  if (f.estat !== "en_curs") return false;
  const limit = ara.getTime() - DIES_SENSE_ACTIVITAT * 86400000;
  const darrera = Math.max(
    f.darrera_activitat ? new Date(f.darrera_activitat).getTime() : 0,
    f.darrera_sessio ? new Date(f.darrera_sessio).getTime() : 0,
  );
  return darrera < limit;
}

/** Paraules noves aquesta setmana; null si no tenim cap referència de fa 7 dies. */
export function paraulesSetmana(f: Pick<FilaPanell, "paraules" | "paraules_fa_7_dies">): number | null {
  if (f.paraules === null || f.paraules_fa_7_dies === null) return null;
  return f.paraules - f.paraules_fa_7_dies;
}
