import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { centrePerId } from "@/lib/db/centres";
import { pool } from "@/lib/db/client";
import { netejarSessionsCaducades } from "@/lib/db/sessions";
import { grupsPerRecollir } from "@/lib/db/treballs";
import { recullGrupAmbToken } from "@/lib/google/servei";

export const maxDuration = 300;

function autoritzat(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 24) return false;
  const rebut = Buffer.from(req.headers.get("authorization") ?? "");
  const esperat = Buffer.from(`Bearer ${secret}`);
  return rebut.length === esperat.length && timingSafeEqual(rebut, esperat);
}

/**
 * Recollida nocturna: per a cada grup amb tasca de Classroom, llegeix la
 * carpeta de cada alumne i congela els lliuraments nous. La crida una tasca
 * programada amb `Authorization: Bearer CRON_SECRET`. Mai toca la demo.
 * La resposta i els registres només porten recomptes, cap nom.
 */
export async function POST(req: Request) {
  if (!autoritzat(req)) return new NextResponse(null, { status: 404 });
  const db = pool();
  const grups = await grupsPerRecollir(db);
  let ok = 0;
  let errors = 0;
  let congelats = 0;
  for (const g of grups) {
    try {
      const centre = await centrePerId(db, g.centre_id);
      if (!centre) continue;
      const r = await recullGrupAmbToken(db, g, centre.domini_google);
      congelats += r.congelats;
      ok += 1;
    } catch {
      errors += 1;
    }
  }
  await netejarSessionsCaducades(db);
  console.log(`recollida: ${ok} grups, ${errors} amb error, ${congelats} lliuraments congelats`);
  return NextResponse.json({ grups: ok, errors, congelats });
}
