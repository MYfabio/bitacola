import { getSessio } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import type { FilaPanell } from "@/lib/db/panell";
import { sessionsDeTreballs } from "@/lib/db/registre-ia";
import { registrarAccio } from "@/lib/db/registre";
import { llibrePanell } from "@/lib/exporta/excel";
import { descarrega } from "@/lib/exporta/resposta";
import { avuiIso, creaT } from "@/lib/i18n";
import { estatDelCurs } from "@/lib/serveis/docent";

/**
 * Excel de coordinació: un full per grup, amb noms (només la coordinació el
 * pot baixar). El full de dades agregades sense noms arriba amb la fase 4.
 */
export async function GET() {
  const sessio = await getSessio();
  if (!sessio || !sessio.usuari.rols.includes("coordinacio")) return new Response(null, { status: 404 });
  const db = pool();
  const t = creaT(sessio.idioma);
  const { files } = await estatDelCurs(db, sessio);
  const perGrup = new Map<string, FilaPanell[]>();
  for (const f of files) {
    const nom = f.grup_nom ?? t("curs.sense_grup");
    perGrup.set(nom, [...(perGrup.get(nom) ?? []), f]);
  }
  const sessions = await sessionsDeTreballs(db, sessio.centre.id, files.map((f) => f.treball_id));
  const grups = Array.from(perGrup, ([nom, fs]) => ({ nom, files: fs }));
  const dades = await llibrePanell({ grups, sessions, ambTutor: true }, t);
  if (!sessio.centre.es_demo) await registrarAccio(db, sessio.centre.id, sessio.usuari.id, "exporta_excel", "curs");
  return descarrega(dades, `bitacola-curs-${sessio.centre.curs_actiu}-${avuiIso()}`, "xlsx");
}
