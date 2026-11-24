import type { EstatReunio, Modalitat, ResumActa, RolMembre, TipusOrgan, TipusReunio } from "@/lib/actes/domini";
import type { Db } from "./tipus";

/**
 * Òrgans, membres, reunions i el compte de Drive de les actes. Totes les
 * consultes filtren pel centre. Cap d'aquestes taules no guarda el text de
 * l'acta ni els noms dels assistents (vegeu db/migracions/0004_actes.sql).
 */

export interface Organ {
  id: number;
  centre_id: number;
  nom: string;
  tipus: TipusOrgan;
  drive_carpeta_id: string | null;
}

export interface OrganAmbRecomptes extends Organ {
  membres: number;
  reunions: number;
}

export interface MembreOrgan {
  usuari_id: number;
  nom: string;
  correu: string;
  rol: RolMembre;
}

export interface Membresia {
  organ_id: number;
  rol: RolMembre;
}

export interface Reunio {
  id: number;
  centre_id: number;
  organ_id: number;
  organ_nom: string;
  organ_tipus: TipusOrgan;
  curs: string;
  /** YYYY-MM-DD */
  data: string;
  /** HH:MM */
  hora_inici: string;
  hora_fi: string | null;
  lloc: string;
  modalitat: Modalitat;
  tipus: TipusReunio;
  ordre_dia: string[];
  comentaris: string;
  estat: EstatReunio;
  numero: number | null;
  num_presents: number | null;
  num_excusats: number | null;
  num_absents: number | null;
  resum: ResumActa | null;
  ia_revisio: boolean;
  ia_resum: boolean;
  drive_fitxer_id: string | null;
  drive_url: string | null;
  convocada_per: number | null;
  convocant_nom: string | null;
  convocada_a: string;
  desada_a: string | null;
  publicada_a: string | null;
  /** Esdeveniment de Google Calendar de la convocatòria (al calendari del compte de Bitàcola). */
  calendar_event_id: string | null;
  invitacio_enviada_a: string | null;
}

// ─── Òrgans ──────────────────────────────────────────────────────────────

const COLS_ORGAN = `o.id, o.centre_id, o.nom, o.tipus, o.drive_carpeta_id`;

export async function organsDelCentre(db: Db, centreId: number): Promise<OrganAmbRecomptes[]> {
  const { rows } = await db.query<OrganAmbRecomptes>(
    `SELECT ${COLS_ORGAN},
       (SELECT count(*)::int FROM membres_organ m WHERE m.organ_id = o.id) AS membres,
       (SELECT count(*)::int FROM reunions r WHERE r.organ_id = o.id) AS reunions
     FROM organs o WHERE o.centre_id = $1 ORDER BY o.tipus, o.nom`,
    [centreId],
  );
  return rows;
}

export async function organPerId(db: Db, centreId: number, id: number): Promise<Organ | null> {
  const { rows } = await db.query<Organ>(`SELECT ${COLS_ORGAN} FROM organs o WHERE o.id = $1 AND o.centre_id = $2`, [id, centreId]);
  return rows[0] ?? null;
}

export async function organsPerIds(db: Db, centreId: number, ids: number[]): Promise<Organ[]> {
  if (ids.length === 0) return [];
  const { rows } = await db.query<Organ>(
    `SELECT ${COLS_ORGAN} FROM organs o WHERE o.centre_id = $1 AND o.id = ANY($2::int[]) ORDER BY o.tipus, o.nom`, [centreId, ids]);
  return rows;
}

export async function creaOrgan(db: Db, centreId: number, o: { nom: string; tipus: TipusOrgan; drive_carpeta_id: string | null }): Promise<Organ> {
  const { rows } = await db.query<Organ>(
    `INSERT INTO organs AS o (centre_id, nom, tipus, drive_carpeta_id) VALUES ($1, $2, $3, $4) RETURNING ${COLS_ORGAN}`,
    [centreId, o.nom, o.tipus, o.drive_carpeta_id],
  );
  return rows[0]!;
}

export async function editaOrgan(db: Db, centreId: number, id: number, o: { nom: string; tipus: TipusOrgan; drive_carpeta_id: string | null }): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE organs SET nom = $3, tipus = $4, drive_carpeta_id = $5 WHERE id = $1 AND centre_id = $2`,
    [id, centreId, o.nom, o.tipus, o.drive_carpeta_id],
  );
  return (rowCount ?? 0) > 0;
}

/** Només si no té cap reunió: l'arxiu d'actes no s'esborra des d'aquí. */
export async function esborraOrganSenseReunions(db: Db, centreId: number, id: number): Promise<boolean> {
  const { rowCount } = await db.query(
    `DELETE FROM organs o WHERE o.id = $1 AND o.centre_id = $2 AND NOT EXISTS (SELECT 1 FROM reunions r WHERE r.organ_id = o.id)`,
    [id, centreId],
  );
  return (rowCount ?? 0) > 0;
}

export async function nomOrganOcupat(db: Db, centreId: number, nom: string, excepte: number | null): Promise<boolean> {
  const { rows } = await db.query(
    `SELECT 1 FROM organs WHERE centre_id = $1 AND lower(nom) = lower($2) AND ($3::int IS NULL OR id <> $3)`, [centreId, nom, excepte]);
  return rows.length > 0;
}

// ─── Membres ─────────────────────────────────────────────────────────────

export async function membresDe(db: Db, centreId: number, organId: number): Promise<MembreOrgan[]> {
  const { rows } = await db.query<MembreOrgan>(
    `SELECT m.usuari_id, u.nom, u.correu, m.rol FROM membres_organ m JOIN usuaris u ON u.id = m.usuari_id
     WHERE m.organ_id = $1 AND m.centre_id = $2 AND u.centre_id = $2
     ORDER BY (m.rol = 'cap') DESC, NULLIF(u.nom, '') NULLS LAST, u.correu`,
    [organId, centreId],
  );
  return rows;
}

export async function desaMembre(db: Db, centreId: number, organId: number, usuariId: number, rol: RolMembre): Promise<void> {
  await db.query(
    `INSERT INTO membres_organ (organ_id, centre_id, usuari_id, rol) VALUES ($1, $2, $3, $4)
     ON CONFLICT (organ_id, usuari_id) DO UPDATE SET rol = EXCLUDED.rol`,
    [organId, centreId, usuariId, rol],
  );
}

export async function treuMembre(db: Db, centreId: number, organId: number, usuariId: number): Promise<boolean> {
  const { rowCount } = await db.query(`DELETE FROM membres_organ WHERE organ_id = $1 AND centre_id = $2 AND usuari_id = $3`, [organId, centreId, usuariId]);
  return (rowCount ?? 0) > 0;
}

/** De quins òrgans forma part una persona i amb quin rol. */
export async function membresiesDe(db: Db, centreId: number, usuariId: number): Promise<Membresia[]> {
  const { rows } = await db.query<Membresia>(
    `SELECT organ_id, rol FROM membres_organ WHERE centre_id = $1 AND usuari_id = $2`, [centreId, usuariId]);
  return rows;
}

/** Noms de les persones del centre que Bitàcola coneix (per a l'anonimitzador abans de la IA). */
export async function nomsDelCentre(db: Db, centreId: number): Promise<string[]> {
  const { rows } = await db.query<{ nom: string }>(
    `SELECT DISTINCT nom FROM usuaris WHERE centre_id = $1 AND nom <> '' AND nom ~ '\\s'`, [centreId]);
  return rows.map((r) => r.nom);
}

// ─── Reunions ────────────────────────────────────────────────────────────

const COLS_REUNIO = `r.id, r.centre_id, r.organ_id, o.nom AS organ_nom, o.tipus AS organ_tipus, r.curs,
  to_char(r.data, 'YYYY-MM-DD') AS data, to_char(r.hora_inici, 'HH24:MI') AS hora_inici, to_char(r.hora_fi, 'HH24:MI') AS hora_fi,
  r.lloc, r.modalitat, r.tipus, r.ordre_dia, r.comentaris, r.estat, r.numero, r.num_presents, r.num_excusats, r.num_absents,
  r.resum, r.ia_revisio, r.ia_resum, r.drive_fitxer_id, r.drive_url, r.convocada_per, NULLIF(u.nom, '') AS convocant_nom,
  r.convocada_a, r.desada_a, r.publicada_a, r.calendar_event_id, r.invitacio_enviada_a`;

const FROM_REUNIO = `FROM reunions r JOIN organs o ON o.id = r.organ_id LEFT JOIN usuaris u ON u.id = r.convocada_per`;

export async function reunioPerId(db: Db, centreId: number, id: number): Promise<Reunio | null> {
  const { rows } = await db.query<Reunio>(`SELECT ${COLS_REUNIO} ${FROM_REUNIO} WHERE r.id = $1 AND r.centre_id = $2`, [id, centreId]);
  return rows[0] ?? null;
}

/**
 * Reunions d'uns òrgans (o de tots, amb `organs = null`). Qui veu cada estat ho
 * decideix el servei; aquí només es filtra.
 */
export async function reunionsDe(
  db: Db, centreId: number, f: { organs: number[] | null; curs?: string | null; des?: string | null; fins?: string | null; limit?: number },
): Promise<Reunio[]> {
  const { rows } = await db.query<Reunio>(
    `SELECT ${COLS_REUNIO} ${FROM_REUNIO}
     WHERE r.centre_id = $1 AND ($2::int[] IS NULL OR r.organ_id = ANY($2::int[])) AND ($3::text IS NULL OR r.curs = $3)
       AND ($4::date IS NULL OR r.data >= $4::date) AND ($5::date IS NULL OR r.data <= $5::date)
     ORDER BY r.data DESC, r.hora_inici DESC, r.id DESC LIMIT $6`,
    [centreId, f.organs, f.curs ?? null, f.des ?? null, f.fins ?? null, f.limit ?? 500],
  );
  return rows;
}

export interface NovaReunio {
  organ_id: number;
  curs: string;
  data: string;
  hora_inici: string;
  hora_fi: string | null;
  lloc: string;
  modalitat: Modalitat;
  tipus: TipusReunio;
  ordre_dia: string[];
  comentaris: string;
}

export async function creaReunio(db: Db, centreId: number, usuariId: number, r: NovaReunio): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO reunions (centre_id, organ_id, curs, data, hora_inici, hora_fi, lloc, modalitat, tipus, ordre_dia, comentaris, convocada_per)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12) RETURNING id`,
    [centreId, r.organ_id, r.curs, r.data, r.hora_inici, r.hora_fi, r.lloc, r.modalitat, r.tipus, JSON.stringify(r.ordre_dia), r.comentaris, usuariId],
  );
  return rows[0]!.id;
}

/** L'ordre del dia es pot retocar fins que l'acta es publica. */
export async function desaOrdreDia(db: Db, centreId: number, id: number, punts: string[]): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE reunions SET ordre_dia = $3::jsonb WHERE id = $1 AND centre_id = $2 AND estat <> 'publicada'`,
    [id, centreId, JSON.stringify(punts)],
  );
  return (rowCount ?? 0) > 0;
}

export async function desaInvitacio(db: Db, centreId: number, id: number, eventId: string): Promise<void> {
  await db.query(`UPDATE reunions SET calendar_event_id = $3, invitacio_enviada_a = now() WHERE id = $1 AND centre_id = $2`, [id, centreId, eventId]);
}

/** Correus dels membres de l'òrgan, per convidar-los. No es desen enlloc més. */
export async function correusMembres(db: Db, centreId: number, organId: number): Promise<string[]> {
  const { rows } = await db.query<{ correu: string }>(
    `SELECT u.correu FROM membres_organ m JOIN usuaris u ON u.id = m.usuari_id WHERE m.organ_id = $1 AND m.centre_id = $2 AND u.centre_id = $2 AND u.actiu`,
    [organId, centreId],
  );
  return rows.map((r) => r.correu);
}

/** Només una convocatòria sense acta es pot anul·lar. */
export async function esborraConvocatoria(db: Db, centreId: number, id: number): Promise<boolean> {
  const { rowCount } = await db.query(`DELETE FROM reunions WHERE id = $1 AND centre_id = $2 AND estat = 'convocada' AND drive_fitxer_id IS NULL`, [id, centreId]);
  return (rowCount ?? 0) > 0;
}

/** Número d'acta: el següent de l'òrgan dins del curs. Si ja en tenia, es manté. */
export async function assignaNumero(db: Db, centreId: number, id: number): Promise<number> {
  const { rows } = await db.query<{ numero: number }>(
    `UPDATE reunions r SET numero = COALESCE(r.numero, (SELECT COALESCE(max(r2.numero), 0) + 1 FROM reunions r2 WHERE r2.organ_id = r.organ_id AND r2.curs = r.curs))
     WHERE r.id = $1 AND r.centre_id = $2 RETURNING r.numero`,
    [id, centreId],
  );
  return rows[0]!.numero;
}

export interface ActaDesada {
  ordre_dia: string[];
  num_presents: number;
  num_excusats: number;
  num_absents: number;
  resum: ResumActa | null;
  ia_revisio: boolean;
  ia_resum: boolean;
  drive_fitxer_id: string;
  drive_url: string;
}

export async function desaActa(db: Db, centreId: number, id: number, a: ActaDesada): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE reunions SET estat = 'desada', ordre_dia = $3::jsonb, num_presents = $4, num_excusats = $5, num_absents = $6, resum = $7::jsonb,
       ia_revisio = $8, ia_resum = $9, drive_fitxer_id = $10, drive_url = $11, desada_a = now()
     WHERE id = $1 AND centre_id = $2 AND estat <> 'publicada'`,
    [id, centreId, JSON.stringify(a.ordre_dia), a.num_presents, a.num_excusats, a.num_absents, a.resum === null ? null : JSON.stringify(a.resum),
      a.ia_revisio, a.ia_resum, a.drive_fitxer_id, a.drive_url],
  );
  return (rowCount ?? 0) > 0;
}

export async function publicaActa(db: Db, centreId: number, id: number): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE reunions SET estat = 'publicada', publicada_a = now() WHERE id = $1 AND centre_id = $2 AND estat = 'desada' AND drive_url IS NOT NULL`,
    [id, centreId],
  );
  return (rowCount ?? 0) > 0;
}

// ─── Compte de Drive de Bitàcola ─────────────────────────────────────────

export interface CompteDriveActes {
  correu_google: string;
  estat: "activa" | "caducada";
  connectat_a: string;
  darrer_us: string | null;
}

export async function compteDriveDe(db: Db, centreId: number): Promise<CompteDriveActes | null> {
  const { rows } = await db.query<CompteDriveActes>(
    `SELECT correu_google, estat, connectat_a, darrer_us FROM compte_drive_actes WHERE centre_id = $1`, [centreId]);
  return rows[0] ?? null;
}

/** Permisos que Google va concedir en connectar el compte (per saber si hi ha Calendar). */
export async function scopesCompteDrive(db: Db, centreId: number): Promise<string | null> {
  const { rows } = await db.query<{ scopes: string }>(`SELECT scopes FROM compte_drive_actes WHERE centre_id = $1 AND estat = 'activa'`, [centreId]);
  return rows[0]?.scopes ?? null;
}

export async function tokenCompteDrive(db: Db, centreId: number): Promise<string | null> {
  const { rows } = await db.query<{ refresh_token_xifrat: string }>(
    `SELECT refresh_token_xifrat FROM compte_drive_actes WHERE centre_id = $1 AND estat = 'activa'`, [centreId]);
  return rows[0]?.refresh_token_xifrat ?? null;
}

export async function desaCompteDrive(db: Db, centreId: number, usuariId: number, c: { correu_google: string; refresh_token_xifrat: string; scopes: string }): Promise<void> {
  await db.query(
    `INSERT INTO compte_drive_actes (centre_id, correu_google, refresh_token_xifrat, scopes, connectat_per)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (centre_id) DO UPDATE
       SET correu_google = EXCLUDED.correu_google, refresh_token_xifrat = EXCLUDED.refresh_token_xifrat, scopes = EXCLUDED.scopes,
           connectat_per = EXCLUDED.connectat_per, estat = 'activa', connectat_a = now()`,
    [centreId, c.correu_google, c.refresh_token_xifrat, c.scopes, usuariId],
  );
}

export async function marcaCompteDrive(db: Db, centreId: number, que: "caducat" | "us"): Promise<void> {
  await db.query(
    que === "caducat"
      ? `UPDATE compte_drive_actes SET estat = 'caducada' WHERE centre_id = $1`
      : `UPDATE compte_drive_actes SET darrer_us = now() WHERE centre_id = $1`,
    [centreId],
  );
}

export async function esborraCompteDrive(db: Db, centreId: number): Promise<string | null> {
  const { rows } = await db.query<{ refresh_token_xifrat: string }>(
    `DELETE FROM compte_drive_actes WHERE centre_id = $1 RETURNING refresh_token_xifrat`, [centreId]);
  return rows[0]?.refresh_token_xifrat ?? null;
}
