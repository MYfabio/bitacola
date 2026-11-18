// Dona d'alta un centre real i la seva primera persona de coordinació.
//
//   npm run centre:crea -- --nom "Institut …" --domini institut.cat --coordinacio nom@institut.cat [--curs 2026-2027]
//
// El domini és el del Google Workspace del centre: només hi podran entrar
// comptes d'aquest domini. La resta de la configuració (data de lliurament,
// idioma, tutors) la fa la coordinació des de l'app.
import pg from "pg";
import { opcioSsl } from "../db/ssl.mjs";

try { process.loadEnvFile(".env.local"); } catch { /* al servidor les variables ja hi són */ }

const args = Object.fromEntries(process.argv.slice(2).join(" ").split(/\s*--/).filter(Boolean).map((a) => {
  const i = a.indexOf(" ");
  return i < 0 ? [a, ""] : [a.slice(0, i), a.slice(i + 1).trim().replace(/^"|"$/g, "")];
}));

const nom = args.nom?.trim();
const domini = args.domini?.trim().toLowerCase();
const coordinacio = args.coordinacio?.trim().toLowerCase();
const ara = new Date();
const any = ara.getMonth() >= 7 ? ara.getFullYear() : ara.getFullYear() - 1;
const curs = args.curs?.trim() || `${any}-${any + 1}`;

if (!nom || !domini || !coordinacio) {
  console.error('ús: npm run centre:crea -- --nom "Institut …" --domini institut.cat --coordinacio nom@institut.cat [--curs 2026-2027]');
  process.exit(1);
}
if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domini) || /gmail\.com$|googlemail\.com$/.test(domini)) { console.error("El domini ha de ser el del Google Workspace del centre."); process.exit(1); }
if (!coordinacio.endsWith(`@${domini}`)) { console.error("El correu de coordinació ha de ser del mateix domini."); process.exit(1); }
if (!/^\d{4}-\d{4}$/.test(curs)) { console.error("El curs ha de tenir el format 2026-2027."); process.exit(1); }

const url = process.env.DATABASE_URL;
if (!url) { console.error("Falta DATABASE_URL"); process.exit(1); }

const client = new pg.Client({ connectionString: url, ssl: opcioSsl(url) });
await client.connect();
try {
  await client.query("BEGIN");
  const centre = await client.query(
    `INSERT INTO centres (nom, domini_google, curs_actiu) VALUES ($1, $2, $3)
     ON CONFLICT (domini_google) DO UPDATE SET nom = EXCLUDED.nom RETURNING id`,
    [nom, domini, curs],
  );
  await client.query(
    `INSERT INTO usuaris (centre_id, correu, rols) VALUES ($1, $2, '{coordinacio}')
     ON CONFLICT (correu) DO UPDATE SET rols = (SELECT array_agg(DISTINCT r) FROM unnest(usuaris.rols || '{coordinacio}'::text[]) AS r)
     WHERE usuaris.centre_id = $1`,
    [centre.rows[0].id, coordinacio],
  );
  await client.query("COMMIT");
  // Sense el correu al registre: només el que cal per saber que ha anat bé.
  console.log(`Centre «${nom}» (${domini}) a punt per al curs ${curs}. La coordinació ja pot entrar amb el seu compte del centre.`);
} catch (e) {
  await client.query("ROLLBACK").catch(() => undefined);
  console.error("No s'ha pogut crear el centre:", e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
