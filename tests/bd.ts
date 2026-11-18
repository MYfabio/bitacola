/**
 * Base de dades de proves. Mai la de desenvolupament ni la de producció: només
 * TEST_DATABASE_URL. `npm run db:dev:engega` n'aixeca una de local a .pgdev/.
 */
import { Pool } from "pg";
import { migrar } from "../db/migra.mjs";
import "../lib/db/tipus-pg";
import type { ActorComplet } from "../lib/serveis/alumne";
import type { Centre, Treball, Usuari } from "../lib/db/tipus";
import { faseInicial, type Rol, type TipusTreball } from "../lib/domini";

export const URL_PROVES = process.env.TEST_DATABASE_URL ?? "postgresql://bitacola@127.0.0.1:54331/bitacola_test";
if (!/_test\b/.test(URL_PROVES)) throw new Error("TEST_DATABASE_URL ha d'apuntar a una base de dades acabada en _test");

export const bd = new Pool({ connectionString: URL_PROVES, max: 3 });

export async function prepararBd() {
  await migrar(URL_PROVES, { silenci: true });
  await buidar();
}

export async function buidar() {
  await bd.query(`TRUNCATE centres RESTART IDENTITY CASCADE`);
}

export async function tancarBd() {
  await bd.end();
}

const COLS_CENTRE = `id, nom, domini_google, curs_actiu, to_char(data_inici, 'YYYY-MM-DD') AS data_inici, to_char(data_lliurament, 'YYYY-MM-DD') AS data_lliurament, rubrica_versio, escala_versio,
  termini_esborrat_mesos, llindar_salt_paraules, llindar_salt_minuts, idioma_defecte, es_demo`;

export async function creaCentre(nom: string, domini: string, esDemo = false): Promise<Centre> {
  const { rows } = await bd.query<Centre>(
    `INSERT INTO centres (nom, domini_google, curs_actiu, es_demo) VALUES ($1, $2, '2026-2027', $3) RETURNING ${COLS_CENTRE}`, [nom, domini, esDemo]);
  return rows[0]!;
}

export async function creaUsuari(centre: Centre, nom: string, rols: Rol[]): Promise<Usuari> {
  const correu = `${nom.toLowerCase().replace(/[^a-z]+/g, ".")}@${centre.domini_google}`;
  const { rows } = await bd.query<Usuari>(
    `INSERT INTO usuaris (centre_id, correu, nom, rols) VALUES ($1, $2, $3, $4) RETURNING id, centre_id, correu, nom, rols, idioma, actiu`,
    [centre.id, correu, nom, rols]);
  return rows[0]!;
}

/** Treball sense grup (el TR per defecte). Per a un altre treball cal un grup propi: un alumne pot tenir-ne uns quants. */
export async function creaTreball(centre: Centre, alumne: Usuari, tutor: Usuari, tipus: TipusTreball = "tr"): Promise<Treball> {
  const grupId = tipus === "tr" ? null : (await bd.query<{ id: number }>(
    `INSERT INTO grups (centre_id, tutor_id, nom, curs, tipus) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [centre.id, tutor.id, `Projecte de ${alumne.nom}`, centre.curs_actiu, tipus])).rows[0]!.id;
  const { rows } = await bd.query<Treball>(
    `INSERT INTO treballs (centre_id, alumne_id, tutor_id, grup_id, tipus, curs, fase) VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, centre_id, alumne_id, tutor_id, grup_id, tipus, titol, curs, fase, estat, classroom_lliurament_id, creat_a`,
    [centre.id, alumne.id, tutor.id, grupId, tipus, centre.curs_actiu, faseInicial(tipus)]);
  return rows[0]!;
}

export const actor = (usuari: Usuari, centre: Centre): ActorComplet => ({ usuari, centre });

/** Una sessió vàlida per desar. */
export const sessioDeProva = (canvis: Record<string, unknown> = {}) => ({
  data: "2026-11-10", eina: "Gemini", fase: "redaccio", us: ["revisio"], nivell: 2, preguntes: ["Revisa aquest paràgraf."],
  decisio_alumne: "modificat", nota_propia: "He canviat dues frases.", resum_original: "", ...canvis,
});
