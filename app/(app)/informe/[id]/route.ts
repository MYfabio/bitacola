import { getSessio } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { registrarAccio } from "@/lib/db/registre";
import { informeDeFitxa } from "@/lib/exporta/informe";
import { informeADocx } from "@/lib/exporta/informe-docx";
import { informeAPdf } from "@/lib/exporta/informe-pdf";
import { descarrega } from "@/lib/exporta/resposta";
import { creaT } from "@/lib/i18n";
import { fitxaDelTreball } from "@/lib/serveis/docent";

/**
 * Informe de l'alumne en PDF o Word, per descarregar i compartir. Només el
 * poden baixar el tutor del treball i la coordinació del centre; queda
 * registrat qui l'exporta. Un treball d'un altre tutor o centre respon 404.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessio = await getSessio();
  const docent = sessio?.usuari.rols.some((r) => r === "tutor" || r === "coordinacio");
  if (!sessio || !docent) return new Response(null, { status: 404 });
  const id = Number((await params).id);
  const db = pool();
  const fitxa = Number.isInteger(id) ? await fitxaDelTreball(db, sessio, id) : null;
  // L'alumne no baixa el seu propi informe: quan inclogui la revisió, només li arribarà el que el tutor hagi signat.
  if (!fitxa || fitxa.treball.alumne_id === sessio.usuari.id) return new Response(null, { status: 404 });

  const format = new URL(req.url).searchParams.get("format") === "docx" ? "docx" : "pdf";
  const informe = informeDeFitxa(fitxa, sessio.centre, sessio.idioma, creaT(sessio.idioma));
  const dades = format === "docx" ? await informeADocx(informe) : await informeAPdf(informe);
  if (!sessio.centre.es_demo) await registrarAccio(db, sessio.centre.id, sessio.usuari.id, `exporta_informe_${format}`, `treball:${id}`);
  return descarrega(dades, informe.nomFitxer, format);
}
