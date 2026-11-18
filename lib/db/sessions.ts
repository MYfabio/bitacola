import { createHash, randomBytes } from "node:crypto";
import type { Db, Usuari } from "./tipus";

/** Sessió curta: l'alumnat fa servir ordinadors compartits d'aula. */
export const DURADA_SESSIO_HORES = 12;

function hash(id: string): string {
  return createHash("sha256").update(id).digest("hex");
}

/** Crea una sessió i retorna l'identificador que va a la galeta (a la base de dades només hi ha el hash). */
export async function crearSessio(db: Db, usuariId: number): Promise<{ id: string; expira: Date }> {
  const id = randomBytes(32).toString("base64url");
  const expira = new Date(Date.now() + DURADA_SESSIO_HORES * 3600 * 1000);
  await db.query(`INSERT INTO sessions (id_hash, usuari_id, expira_a) VALUES ($1, $2, $3)`, [hash(id), usuariId, expira]);
  return { id, expira };
}

/** Sessió vàlida → usuari. Es revalida `actiu` i els rols a cada petició: un canvi de rol es nota sense tornar a entrar. */
export async function usuariDeSessio(db: Db, id: string | undefined): Promise<Usuari | null> {
  if (!id) return null;
  const { rows } = await db.query<Usuari>(
    `SELECT u.id, u.centre_id, u.correu, u.nom, u.rols, u.idioma, u.actiu
     FROM sessions s JOIN usuaris u ON u.id = s.usuari_id
     WHERE s.id_hash = $1 AND s.expira_a > now() AND u.actiu = TRUE`,
    [hash(id)],
  );
  return rows[0] ?? null;
}

export async function tancarSessio(db: Db, id: string | undefined): Promise<void> {
  if (!id) return;
  await db.query(`DELETE FROM sessions WHERE id_hash = $1`, [hash(id)]);
}

export async function netejarSessionsCaducades(db: Db): Promise<void> {
  await db.query(`DELETE FROM sessions WHERE expira_a < now()`);
}
