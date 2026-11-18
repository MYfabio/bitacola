// Aplica en ordre els fitxers de db/migracions/*.sql que encara no consten a
// la taula `migracions`. Idempotent: el contenidor l'executa cada cop que arrenca.
// És JavaScript pla (no TS) perquè s'executa abans que hi hagi res compilat.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { opcioSsl } from "./ssl.mjs";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "migracions");

export async function migrar(connectionString = process.env.DATABASE_URL, { silenci = false } = {}) {
  if (!connectionString) throw new Error("Falta DATABASE_URL");
  const client = new pg.Client({ connectionString, ssl: opcioSsl(connectionString) });
  await client.connect();
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS migracions (
      nom TEXT PRIMARY KEY,
      aplicada_a TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
    // Un sol procés migra alhora (hi pot haver dues rèpliques arrencant).
    await client.query("SELECT pg_advisory_lock(8317)");
    const fetes = new Set((await client.query("SELECT nom FROM migracions")).rows.map((r) => r.nom));
    const fitxers = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
    for (const f of fitxers) {
      if (fetes.has(f)) continue;
      const sql = await readFile(path.join(dir, f), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO migracions (nom) VALUES ($1)", [f]);
        await client.query("COMMIT");
        if (!silenci) console.log(`migració aplicada: ${f}`);
      } catch (e) {
        await client.query("ROLLBACK");
        throw new Error(`Error a la migració ${f}: ${e.message}`);
      }
    }
    await client.query("SELECT pg_advisory_unlock(8317)");
  } finally {
    await client.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  // En local, les variables venen de .env.local (Next no hi és per carregar-les).
  try { process.loadEnvFile(".env.local"); } catch { /* al servidor les variables ja hi són */ }
  migrar().then(() => { console.log("migracions al dia"); }).catch((e) => { console.error(e.message); process.exit(1); });
}
