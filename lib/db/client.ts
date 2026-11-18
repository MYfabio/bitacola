import "server-only";
import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { opcioSsl } from "@/db/ssl.mjs";
import "./tipus-pg";

/**
 * Connexió a Postgres. El pool es reutilitza entre recàrregues de Next en
 * desenvolupament. Totes les consultes són parametritzades.
 */
type GlobalAmbPool = typeof globalThis & { __bitacolaPool?: Pool };

function crearPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Falta DATABASE_URL");
  return new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ssl: opcioSsl(connectionString),
  });
}

export function pool(): Pool {
  const g = globalThis as GlobalAmbPool;
  if (!g.__bitacolaPool) g.__bitacolaPool = crearPool();
  return g.__bitacolaPool;
}

export async function query<R extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<R[]> {
  const res = await pool().query<R>(text, params);
  return res.rows;
}

/** Executa `fn` dins d'una transacció; fa ROLLBACK si llança. */
export async function transaccio<T>(fn: (db: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}
