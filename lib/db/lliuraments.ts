import type { ContingutDeclaracio, TipusFitxer } from "@/lib/domini";
import type { Db, Declaracio, FitxerTreball, LliuramentResum } from "./tipus";

// ─── Fitxers trobats a la carpeta ────────────────────────────────────────

export async function fitxersDelTreball(db: Db, treballId: number): Promise<FitxerTreball[]> {
  const { rows } = await db.query<FitxerTreball>(
    `SELECT id, treball_id, drive_id, nom, tipus, mime, modificat_a, paraules FROM fitxers_treball
     WHERE treball_id = $1
     ORDER BY array_position(ARRAY['tr', 'presentacio', 'full', 'registre', 'converses', 'altre'], tipus), nom`,
    [treballId],
  );
  return rows;
}

export async function desarFitxer(
  db: Db, treballId: number, f: { drive_id: string; nom: string; tipus: TipusFitxer; mime: string; modificat_a: string | null; paraules: number | null },
): Promise<void> {
  await db.query(
    `INSERT INTO fitxers_treball (treball_id, drive_id, nom, tipus, mime, modificat_a, paraules)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (treball_id, drive_id) DO UPDATE
       SET nom = EXCLUDED.nom, tipus = EXCLUDED.tipus, mime = EXCLUDED.mime, modificat_a = EXCLUDED.modificat_a,
           paraules = EXCLUDED.paraules, vist_a = now()`,
    [treballId, f.drive_id, f.nom.slice(0, 300), f.tipus, f.mime, f.modificat_a, f.paraules],
  );
}

/** Treu de la llista els fitxers que ja no són a la carpeta. */
export async function esborrarFitxersAbsents(db: Db, treballId: number, driveIdsPresents: string[]): Promise<void> {
  await db.query(`DELETE FROM fitxers_treball WHERE treball_id = $1 AND NOT (drive_id = ANY($2::text[]))`, [treballId, driveIdsPresents]);
}

// ─── Versions del document ───────────────────────────────────────────────

export async function desarVersio(
  db: Db, treballId: number, v: { fitxer_id: string; revisio_id: string; data: string; paraules: number },
): Promise<void> {
  // Paraules afegides respecte de la versió anterior que coneixem del mateix fitxer.
  await db.query(
    `INSERT INTO versions_document (treball_id, fitxer_id, revisio_id, data, paraules, paraules_afegides)
     VALUES ($1, $2, $3, $4, $5,
       GREATEST(0, $5 - COALESCE((SELECT paraules FROM versions_document
                                   WHERE treball_id = $1 AND fitxer_id = $2 AND data < $4 ORDER BY data DESC LIMIT 1), 0)))
     ON CONFLICT (treball_id, fitxer_id, revisio_id) DO NOTHING`,
    [treballId, v.fitxer_id, v.revisio_id, v.data, v.paraules],
  );
}

// ─── Declaració final ────────────────────────────────────────────────────

export async function declaracioDelTreball(db: Db, treballId: number): Promise<Declaracio | null> {
  const { rows } = await db.query<Declaracio>(
    `SELECT treball_id, contingut, sense_dades_tercers, nom_signatura, signada_a, actualitzada_a FROM declaracions WHERE treball_id = $1`,
    [treballId],
  );
  return rows[0] ?? null;
}

/** Desa l'esborrany o la signa. Un cop signada no es pot tornar a escriure. */
export async function desarDeclaracio(
  db: Db, treballId: number, d: { contingut: ContingutDeclaracio; sense_dades_tercers: boolean; nom_signatura: string | null },
): Promise<"desada" | "signada" | "ja_signada"> {
  const signa = Boolean(d.nom_signatura);
  const { rowCount } = await db.query(
    `INSERT INTO declaracions (treball_id, contingut, sense_dades_tercers, nom_signatura, signada_a)
     VALUES ($1, $2::jsonb, $3, $4, CASE WHEN $5 THEN now() ELSE NULL END)
     ON CONFLICT (treball_id) DO UPDATE
       SET contingut = EXCLUDED.contingut, sense_dades_tercers = EXCLUDED.sense_dades_tercers,
           nom_signatura = EXCLUDED.nom_signatura, signada_a = EXCLUDED.signada_a, actualitzada_a = now()
       WHERE declaracions.signada_a IS NULL`,
    [treballId, JSON.stringify(d.contingut), d.sense_dades_tercers, d.nom_signatura, signa],
  );
  if (!rowCount) return "ja_signada";
  return signa ? "signada" : "desada";
}

// ─── Lliuraments congelats ───────────────────────────────────────────────

const COLS_LLIURAMENT = `id, treball_id, lliurat_a, congelat_a, hash_tr, paraules_tr, hash_dossier, fitxers`;

export async function darrerLliurament(db: Db, treballId: number): Promise<LliuramentResum | null> {
  const { rows } = await db.query<LliuramentResum>(
    `SELECT ${COLS_LLIURAMENT} FROM lliuraments WHERE treball_id = $1 ORDER BY lliurat_a DESC LIMIT 1`, [treballId]);
  return rows[0] ?? null;
}

export async function existeixLliurament(db: Db, treballId: number, lliuratA: string): Promise<boolean> {
  const { rows } = await db.query(`SELECT 1 FROM lliuraments WHERE treball_id = $1 AND lliurat_a = $2`, [treballId, lliuratA]);
  return rows.length > 0;
}

export async function crearLliurament(
  db: Db, treballId: number,
  l: {
    lliurat_a: string; text_tr_xifrat: string | null; hash_tr: string | null; paraules_tr: number | null;
    dossier_xifrat: string; hash_dossier: string; fitxers: LliuramentResum["fitxers"];
  },
): Promise<LliuramentResum | null> {
  const { rows } = await db.query<LliuramentResum>(
    `INSERT INTO lliuraments (treball_id, lliurat_a, text_tr_xifrat, hash_tr, paraules_tr, dossier_xifrat, hash_dossier, fitxers)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
     ON CONFLICT (treball_id, lliurat_a) DO NOTHING
     RETURNING ${COLS_LLIURAMENT}`,
    [treballId, l.lliurat_a, l.text_tr_xifrat, l.hash_tr, l.paraules_tr, l.dossier_xifrat, l.hash_dossier, JSON.stringify(l.fitxers)],
  );
  return rows[0] ?? null;
}

/** Text xifrat del TR congelat (per comprovar-ne l'empremta). */
export async function textXifratDelLliurament(db: Db, lliuramentId: number): Promise<{ text_tr_xifrat: string | null; dossier_xifrat: string } | null> {
  const { rows } = await db.query<{ text_tr_xifrat: string | null; dossier_xifrat: string }>(
    `SELECT text_tr_xifrat, dossier_xifrat FROM lliuraments WHERE id = $1`, [lliuramentId]);
  return rows[0] ?? null;
}
