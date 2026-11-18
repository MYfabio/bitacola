import { types } from "pg";

/**
 * Les dates amb hora (timestamptz) surten de la base de dades com a text ISO
 * i no com a objectes Date: així es poden passar tal qual a components client
 * i comparar-les sense sorpreses de fus horari.
 *
 * Postgres les envia com «2026-11-16 15:43:00.123456+01». La conversió no
 * depèn de l'analitzador anterior, així que registrar-la dues vegades (les
 * recàrregues de Next en desenvolupament) no fa res.
 */
const TIMESTAMPTZ = 1184;
const FORMAT = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}(?:\.\d+)?)([+-]\d{2})(?::?(\d{2}))?$/;

export function timestamptzAIso(v: string): string {
  const m = FORMAT.exec(v);
  return new Date(m ? `${m[1]}T${m[2]}${m[3]}:${m[4] ?? "00"}` : v).toISOString();
}

types.setTypeParser(TIMESTAMPTZ, timestamptzAIso);
