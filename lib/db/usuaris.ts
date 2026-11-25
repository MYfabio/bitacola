import type { Idioma } from "@/config/lloc";
import { dominiDe, enviarAvis, rolComu, rolPrincipal } from "@/lib/avisos";
import { normalitzaCorreu, type Rol } from "@/lib/domini";
import type { Db, Usuari } from "./tipus";

const COLS = `id, centre_id, correu, nom, rols, idioma, actiu`;

export async function usuariPerId(db: Db, centreId: number, id: number): Promise<Usuari | null> {
  const { rows } = await db.query<Usuari>(`SELECT ${COLS} FROM usuaris WHERE id = $1 AND centre_id = $2`, [id, centreId]);
  return rows[0] ?? null;
}

export async function usuariPerCorreu(db: Db, correu: string): Promise<Usuari | null> {
  const { rows } = await db.query<Usuari>(`SELECT ${COLS} FROM usuaris WHERE correu = $1`, [normalitzaCorreu(correu)]);
  return rows[0] ?? null;
}

/** Correus que entren directament amb rol de coordinació (variable d'entorn; només puja de rol). */
export function esCorreuCoordinacio(correu: string): boolean {
  const llista = (process.env.COORDINACIO_EMAILS ?? "").split(",").map(normalitzaCorreu).filter(Boolean);
  return llista.includes(normalitzaCorreu(correu));
}

/**
 * Crea l'usuari si no existeix (com a alumne) i n'actualitza el nom. Un correu
 * que ja pertany a un altre centre no es pot moure.
 */
export async function assegurarUsuari(
  db: Db, centreId: number, dades: { correu: string; nom: string; google_sub?: string | null; rols?: Rol[] },
): Promise<Usuari> {
  const correu = normalitzaCorreu(dades.correu);
  const existent = await usuariPerCorreu(db, correu);
  if (existent && existent.centre_id !== centreId) throw new Error("USUARI_ALTRE_CENTRE");
  const rolsExtra: Rol[] = [...(dades.rols ?? []), ...(esCorreuCoordinacio(correu) ? (["coordinacio"] as Rol[]) : [])];
  if (!existent) {
    const rols = rolsExtra.length ? Array.from(new Set(rolsExtra)) : (["alumne"] as Rol[]);
    const { rows } = await db.query<Usuari>(
      `INSERT INTO usuaris (centre_id, correu, nom, rols, google_sub) VALUES ($1, $2, $3, $4, $5) RETURNING ${COLS}`,
      [centreId, correu, dades.nom.trim(), rols, dades.google_sub ?? null],
    );
    // Avís a aulaia.cat: domini del correu i rol comú, mai el correu ni el nom.
    void enviarAvis({ tipus: "alta.validada", centre: dominiDe(correu), datos: { rol: rolComu(rolPrincipal(rols)) } });
    return rows[0]!;
  }
  // Els rols només pugen: importar una llista no rebaixa mai un docent.
  const rols = Array.from(new Set([...existent.rols, ...rolsExtra]));
  const { rows } = await db.query<Usuari>(
    `UPDATE usuaris SET nom = CASE WHEN $2 <> '' THEN $2 ELSE nom END, rols = $3, google_sub = COALESCE($4, google_sub)
     WHERE id = $1 RETURNING ${COLS}`,
    [existent.id, dades.nom.trim(), rols, dades.google_sub ?? null],
  );
  return rows[0]!;
}

export async function registrarAcces(db: Db, usuariId: number): Promise<void> {
  await db.query(`UPDATE usuaris SET darrer_acces = now() WHERE id = $1`, [usuariId]);
}

export async function canviarIdioma(db: Db, usuariId: number, idioma: Idioma): Promise<void> {
  await db.query(`UPDATE usuaris SET idioma = $2 WHERE id = $1`, [usuariId, idioma]);
}

/** Professorat del centre (docents, tutors, coordinació i admin), per a la pantalla de configuració. */
export async function docentsDelCentre(db: Db, centreId: number): Promise<Usuari[]> {
  const { rows } = await db.query<Usuari>(
    `SELECT ${COLS} FROM usuaris WHERE centre_id = $1 AND (rols && ARRAY['docent', 'tutor', 'coordinacio', 'admin']) ORDER BY nom, correu`,
    [centreId],
  );
  return rows;
}

export async function canviarRols(db: Db, centreId: number, usuariId: number, rols: Rol[]): Promise<void> {
  const { rows } = await db.query<{ correu: string; rols: string[] }>(`SELECT correu, rols FROM usuaris WHERE id = $1 AND centre_id = $2`, [usuariId, centreId]);
  await db.query(`UPDATE usuaris SET rols = $3 WHERE id = $1 AND centre_id = $2`, [usuariId, centreId, rols]);
  const abans = rows[0];
  if (abans && rolComu(rolPrincipal(abans.rols)) !== rolComu(rolPrincipal(rols))) {
    void enviarAvis({ tipus: "rol.canvi", centre: dominiDe(abans.correu), datos: { abans: rolComu(rolPrincipal(abans.rols)), ara: rolComu(rolPrincipal(rols)) } });
  }
}

/** Noms de les persones properes a un treball (alumne, tutor i companys de grup), per a l'anonimitzador. */
export async function nomsPropersAlTreball(db: Db, centreId: number, treballId: number): Promise<string[]> {
  const { rows } = await db.query<{ nom: string }>(
    `SELECT DISTINCT u.nom FROM usuaris u
     WHERE u.centre_id = $1 AND u.nom <> '' AND (
       u.id IN (SELECT alumne_id FROM treballs WHERE id = $2 AND centre_id = $1)
       OR u.id IN (SELECT tutor_id FROM treballs WHERE id = $2 AND centre_id = $1)
       OR u.id IN (SELECT t2.alumne_id FROM treballs t1 JOIN treballs t2 ON t2.grup_id = t1.grup_id WHERE t1.id = $2 AND t1.centre_id = $1)
     )`,
    [centreId, treballId],
  );
  return rows.map((r) => r.nom);
}
