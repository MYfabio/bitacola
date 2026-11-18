import type { Db } from "./tipus";

/**
 * Registre d'accions sensibles (veure una fitxa, exportar, signar, connectar
 * Google). Només identificadors: ni noms, ni correus, ni contingut.
 */
export async function registrarAccio(db: Db, centreId: number, usuariId: number | null, accio: string, objecte = ""): Promise<void> {
  await db.query(`INSERT INTO registre_accions (centre_id, usuari_id, accio, objecte) VALUES ($1, $2, $3, $4)`,
    [centreId, usuariId, accio, objecte.slice(0, 120)]);
}

export async function teAcceptacio(db: Db, usuariId: number, versio: string): Promise<boolean> {
  const { rows } = await db.query(`SELECT 1 FROM acceptacions WHERE usuari_id = $1 AND versio_text = $2`, [usuariId, versio]);
  return rows.length > 0;
}

export async function desarAcceptacio(db: Db, usuariId: number, versio: string): Promise<void> {
  await db.query(`INSERT INTO acceptacions (usuari_id, versio_text) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [usuariId, versio]);
}
