import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { pool, transaccio } from "@/lib/db/client";
import { cursosPerEsborrar, esborrarCurs, type EsborratCurs } from "@/lib/db/esborrat";
import { registrarAccio } from "@/lib/db/registre";
import { avuiIso } from "@/lib/i18n";

function autoritzat(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 24) return false;
  const rebut = Buffer.from(req.headers.get("authorization") ?? "");
  const esperat = Buffer.from(`Bearer ${secret}`);
  return rebut.length === esperat.length && timingSafeEqual(rebut, esperat);
}

/**
 * Esborrat automàtic: per a cada centre, els cursos on ja ha passat el
 * termini (tancament del curs + mesos fixats pel centre). La crida una tasca
 * programada amb `Authorization: Bearer CRON_SECRET`. Amb `?prova=1` només
 * diu què s'esborraria. La resposta i els registres només porten recomptes.
 */
export async function POST(req: Request) {
  if (!autoritzat(req)) return new NextResponse(null, { status: 404 });
  const prova = new URL(req.url).searchParams.get("prova") === "1";
  const cursos = await cursosPerEsborrar(pool(), avuiIso());
  const resultat: EsborratCurs[] = [];
  for (const c of cursos) {
    // Cada curs en una transacció: o s'esborra tot o res.
    const r = await transaccio(async (tx) => {
      const comptes = await esborrarCurs(tx, c.centre_id, c.curs, prova);
      if (!prova) await registrarAccio(tx, c.centre_id, null, "esborrat_automatic", `curs:${c.curs}`);
      return comptes;
    });
    resultat.push(r);
  }
  console.log(`esborrat${prova ? " (prova)" : ""}: ${resultat.length} cursos`);
  return NextResponse.json({ prova, cursos: resultat });
}
