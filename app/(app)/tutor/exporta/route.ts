import { getSessio } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import type { FilaPanell } from "@/lib/db/panell";
import { sessionsDeTreballs } from "@/lib/db/registre-ia";
import { registrarAccio } from "@/lib/db/registre";
import { llibrePanell } from "@/lib/exporta/excel";
import { descarrega } from "@/lib/exporta/resposta";
import { avuiIso, creaT } from "@/lib/i18n";
import { panellDelTutor } from "@/lib/serveis/docent";

/** Excel del panell del tutor: un full per grup (TR o altre treball) i les sessions que han registrat. */
export async function GET() {
  const sessio = await getSessio();
  if (!sessio || !sessio.usuari.rols.includes("tutor")) return new Response(null, { status: 404 });
  const db = pool();
  const t = creaT(sessio.idioma);
  const files = await panellDelTutor(db, sessio);
  const sessions = await sessionsDeTreballs(db, sessio.centre.id, files.map((f) => f.treball_id));
  const perGrup = new Map<string, FilaPanell[]>();
  for (const f of files) {
    const nom = f.grup_nom ?? t("panell.grup.sense");
    perGrup.set(nom, [...(perGrup.get(nom) ?? []), f]);
  }
  const grups = perGrup.size ? Array.from(perGrup, ([nom, fs]) => ({ nom, files: fs })) : [{ nom: t("panell.titol"), files }];
  const dades = await llibrePanell({ grups, sessions, ambTutor: false }, t);
  if (!sessio.centre.es_demo) await registrarAccio(db, sessio.centre.id, sessio.usuari.id, "exporta_excel", "panell");
  return descarrega(dades, `bitacola-panell-${avuiIso()}`, "xlsx");
}
