import type { Db } from "./tipus";

export interface ConnexioGoogle {
  usuari_id: number;
  correu_google: string;
  estat: "activa" | "caducada";
  connectada_a: string;
  darrer_us: string | null;
}

/** Estat de la connexió del tutor amb Classroom i Drive (sense el token). */
export async function connexioDe(db: Db, centreId: number, usuariId: number): Promise<ConnexioGoogle | null> {
  const { rows } = await db.query<ConnexioGoogle>(
    `SELECT usuari_id, correu_google, estat, connectada_a, darrer_us FROM connexions_google WHERE usuari_id = $1 AND centre_id = $2`,
    [usuariId, centreId],
  );
  return rows[0] ?? null;
}

export async function tokenXifratDe(db: Db, centreId: number, usuariId: number): Promise<string | null> {
  const { rows } = await db.query<{ refresh_token_xifrat: string }>(
    `SELECT refresh_token_xifrat FROM connexions_google WHERE usuari_id = $1 AND centre_id = $2 AND estat = 'activa'`,
    [usuariId, centreId],
  );
  return rows[0]?.refresh_token_xifrat ?? null;
}

export async function desarConnexio(
  db: Db, centreId: number, usuariId: number, c: { correu_google: string; refresh_token_xifrat: string; scopes: string },
): Promise<void> {
  await db.query(
    `INSERT INTO connexions_google (usuari_id, centre_id, correu_google, refresh_token_xifrat, scopes)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (usuari_id) DO UPDATE
       SET correu_google = EXCLUDED.correu_google, refresh_token_xifrat = EXCLUDED.refresh_token_xifrat,
           scopes = EXCLUDED.scopes, estat = 'activa', connectada_a = now()`,
    [usuariId, centreId, c.correu_google, c.refresh_token_xifrat, c.scopes],
  );
}

export async function marcarCaducada(db: Db, centreId: number, usuariId: number): Promise<void> {
  await db.query(`UPDATE connexions_google SET estat = 'caducada' WHERE usuari_id = $1 AND centre_id = $2`, [usuariId, centreId]);
}

export async function marcarUs(db: Db, centreId: number, usuariId: number): Promise<void> {
  await db.query(`UPDATE connexions_google SET darrer_us = now() WHERE usuari_id = $1 AND centre_id = $2`, [usuariId, centreId]);
}

export async function esborrarConnexio(db: Db, centreId: number, usuariId: number): Promise<void> {
  await db.query(`DELETE FROM connexions_google WHERE usuari_id = $1 AND centre_id = $2`, [usuariId, centreId]);
}
