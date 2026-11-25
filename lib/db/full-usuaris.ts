import type { Rol } from "@/lib/domini";
import { enviarAvis } from "@/lib/avisos";
import type { EstatActual, Pla } from "@/lib/usuaris/pla";
import type { Db } from "./tipus";

/**
 * La fulla d'usuaris del centre: quina és, l'estat que cal per decidir què
 * canvia i l'aplicació dels canvis. Totes les consultes filtren pel centre.
 */

export interface ConfigFull {
  id: string | null;
  nom: string | null;
  sincronitzat_a: string | null;
}

export async function configFullUsuaris(db: Db, centreId: number): Promise<ConfigFull> {
  const { rows } = await db.query<ConfigFull>(
    `SELECT full_usuaris_id AS id, full_usuaris_nom AS nom, full_usuaris_sincronitzat_a AS sincronitzat_a FROM centres WHERE id = $1`, [centreId]);
  return rows[0] ?? { id: null, nom: null, sincronitzat_a: null };
}

export async function desaFullUsuaris(db: Db, centreId: number, f: { id: string; nom: string } | null): Promise<void> {
  await db.query(
    `UPDATE centres SET full_usuaris_id = $2, full_usuaris_nom = $3,
       full_usuaris_sincronitzat_a = CASE WHEN full_usuaris_id IS DISTINCT FROM $2 THEN NULL ELSE full_usuaris_sincronitzat_a END
     WHERE id = $1`,
    [centreId, f?.id ?? null, f?.nom.slice(0, 200) ?? null]);
}

/** Tot el que el pla necessita saber del centre (sense el domini, l'actor ni els correus fixos). */
export async function estatPerPla(
  db: Db, centreId: number, curs: string, correusFulla: string[],
): Promise<Omit<EstatActual, "domini" | "actorId" | "correusFixos">> {
  const [usuaris, ambAlumnes, altres, organs, membres] = await Promise.all([
    db.query<EstatActual["usuaris"][number]>(`SELECT id, correu, nom, rols, actiu FROM usuaris WHERE centre_id = $1 ORDER BY id`, [centreId]),
    db.query<{ id: number }>(
      `SELECT tutor_id AS id FROM treballs WHERE centre_id = $1 AND curs = $2 AND tutor_id IS NOT NULL
       UNION SELECT tutor_id FROM grups WHERE centre_id = $1 AND curs = $2
       UNION SELECT tutor_id FROM grups_tutoria WHERE centre_id = $1 AND curs = $2`, [centreId, curs]),
    db.query<{ correu: string }>(`SELECT correu FROM usuaris WHERE centre_id <> $1 AND correu = ANY($2::text[])`, [centreId, correusFulla]),
    db.query<EstatActual["organs"][number]>(`SELECT id, nom, tipus FROM organs WHERE centre_id = $1`, [centreId]),
    db.query<EstatActual["membres"][number]>(`SELECT organ_id, usuari_id, rol FROM membres_organ WHERE centre_id = $1`, [centreId]),
  ]);
  return {
    usuaris: usuaris.rows,
    ambAlumnes: ambAlumnes.rows.map((r) => r.id),
    altresCentres: altres.rows.map((r) => r.correu),
    organs: organs.rows,
    membres: membres.rows,
  };
}

/** Aplica el pla. Cal cridar-ho dins d'una transacció: o es fa tot o res. */
export async function aplicaPla(db: Db, centreId: number, pla: Pla): Promise<void> {
  const nouUsuari = async (correu: string, nom: string, rols: Rol[]) => {
    // Si mentrestant ha entrat (i s'ha creat com a alumne), se li posen els rols de la fulla.
    await db.query(
      `INSERT INTO usuaris AS u (centre_id, correu, nom, rols) VALUES ($1, $2, $3, $4)
       ON CONFLICT (correu) DO UPDATE SET rols = EXCLUDED.rols, nom = CASE WHEN u.nom = '' THEN EXCLUDED.nom ELSE u.nom END
       WHERE u.centre_id = EXCLUDED.centre_id`,
      [centreId, correu, nom, rols]);
  };
  for (const a of pla.altes) await nouUsuari(a.correu, a.nom, a.rols);
  for (const a of pla.alumnesNous) {
    await db.query(`INSERT INTO usuaris (centre_id, correu, nom, rols) VALUES ($1, $2, $3, '{alumne}') ON CONFLICT (correu) DO NOTHING`, [centreId, a.correu, a.nom]);
  }
  for (const c of pla.canvisRols) {
    await db.query(`UPDATE usuaris SET rols = $3 WHERE id = $1 AND centre_id = $2`, [c.usuari_id, centreId, c.despres]);
  }
  for (const r of pla.reactivacions) {
    await db.query(`UPDATE usuaris SET actiu = TRUE, rols = $3 WHERE id = $1 AND centre_id = $2`, [r.usuari_id, centreId, r.rols]);
  }
  for (const b of pla.baixes) {
    await db.query(`UPDATE usuaris SET actiu = FALSE WHERE id = $1 AND centre_id = $2`, [b.usuari_id, centreId]);
  }
  // Importació de la fulla: un sol avís per tipus, amb el recompte (mai noms ni correus).
  const { rows: centreAvis } = await db.query<{ domini_google: string | null }>(`SELECT domini_google FROM centres WHERE id = $1`, [centreId]);
  const domini = centreAvis[0]?.domini_google?.toLowerCase() || null;
  const altes = pla.altes.length + pla.alumnesNous.length;
  if (altes) void enviarAvis({ tipus: "alta.validada", centre: domini, datos: { persones: altes } });
  if (pla.canvisRols.length) void enviarAvis({ tipus: "rol.canvi", centre: domini, datos: { persones: pla.canvisRols.length } });
  if (pla.baixes.length) void enviarAvis({ tipus: "baixa", centre: domini, datos: { persones: pla.baixes.length } });

  for (const nom of pla.departamentsNous) {
    await db.query(`INSERT INTO organs (centre_id, nom, tipus) VALUES ($1, $2, 'departament') ON CONFLICT (centre_id, nom) DO NOTHING`, [centreId, nom.slice(0, 120)]);
  }
  const membres = [...pla.membresNous, ...pla.membresCanvi];
  if (membres.length > 0) {
    const organs = new Map((await db.query<{ id: number; nom: string }>(`SELECT id, nom FROM organs WHERE centre_id = $1`, [centreId])).rows
      .map((o) => [o.nom.toLowerCase(), o.id]));
    const ids = new Map((await db.query<{ id: number; correu: string }>(
      `SELECT id, correu FROM usuaris WHERE centre_id = $1 AND correu = ANY($2::text[])`, [centreId, membres.map((m) => m.correu)])).rows
      .map((u) => [u.correu, u.id]));
    for (const m of membres) {
      const organId = organs.get(m.departament.toLowerCase());
      const usuariId = ids.get(m.correu);
      if (!organId || !usuariId) continue;
      await db.query(
        `INSERT INTO membres_organ (organ_id, centre_id, usuari_id, rol) VALUES ($1, $2, $3, $4)
         ON CONFLICT (organ_id, usuari_id) DO UPDATE SET rol = EXCLUDED.rol`,
        [organId, centreId, usuariId, m.cap ? "cap" : "membre"]);
    }
  }
  for (const m of pla.membresFora) {
    await db.query(`DELETE FROM membres_organ WHERE organ_id = $1 AND centre_id = $2 AND usuari_id = $3`, [m.organ_id, centreId, m.usuari_id]);
  }
  await db.query(`UPDATE centres SET full_usuaris_sincronitzat_a = now() WHERE id = $1`, [centreId]);
}
