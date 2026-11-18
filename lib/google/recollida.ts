/**
 * Recollida des de Classroom i Drive, sempre en lectura i amb el token del
 * tutor. L'alumne no puja res: treballa a la carpeta de la tasca i Bitàcola
 * ho recull. Quan Classroom diu «Lliurat», se'n desa una còpia congelada
 * (text extret xifrat + empremta + hora).
 *
 * No importa res de servidor: rep la base de dades i el client de Google per
 * paràmetre (tests/recollida.test.ts la prova amb respostes simulades).
 */
import { crearLliurament, declaracioDelTreball, desarFitxer, desarVersio, esborrarFitxersAbsents, existeixLliurament } from "@/lib/db/lliuraments";
import { sessionsDelTreball } from "@/lib/db/registre-ia";
import { assegurarTreball, canviarEstat, desarDataTasca, marcarRecollida } from "@/lib/db/treballs";
import { assegurarUsuari } from "@/lib/db/usuaris";
import type { Db, Grup, LliuramentResum, Treball } from "@/lib/db/tipus";
import { dominiDe, type TipusFitxer } from "@/lib/domini";
import { classificaFitxer, comptaParaules, esDocumentDeText, esExportableAText, normalitzaText } from "@/lib/text";
import { empremta, xifrar } from "@/lib/xifrat";
import { dataLliuramentTasca, momentLliurat, type AlumneClassroom, type LliuramentClassroom, type MetaFitxer, type TascaClassroom } from "./api";

/** El que la recollida necessita de Google. La implementació real és a servei.ts. */
export interface ClientRecollida {
  /** La tasca, per llegir-ne la data de lliurament. null si ja no existeix. */
  tasca(cursId: string, tascaId: string): Promise<TascaClassroom | null>;
  alumnes(cursId: string): Promise<AlumneClassroom[]>;
  lliuraments(cursId: string, tascaId: string): Promise<LliuramentClassroom[]>;
  fitxer(id: string): Promise<MetaFitxer | null>;
  text(id: string, mime: string): Promise<string | null>;
  darreraRevisio(id: string): Promise<{ id: string; modifiedTime: string } | null>;
}

export interface ResumRecollida {
  alumnes: number;
  fitxers: number;
  congelats: number;
  /** Alumnes del curs amb un correu de fora del domini del centre (no s'importen). */
  foraDeDomini: number;
}

interface FitxerLlegit {
  meta: MetaFitxer;
  tipus: TipusFitxer;
  text: string | null;
  paraules: number | null;
}

/** Llegeix i classifica els adjunts d'un lliurament. Entre els documents de text, el TR és el més llarg. */
async function llegeixFitxers(client: ClientRecollida, l: LliuramentClassroom): Promise<FitxerLlegit[]> {
  const ids = (l.assignmentSubmission?.attachments ?? []).map((a) => a.driveFile?.id).filter((id): id is string => Boolean(id));
  const fitxers: FitxerLlegit[] = [];
  for (const id of Array.from(new Set(ids))) {
    const meta = await client.fitxer(id);
    if (!meta) continue;
    const llegible = esExportableAText(meta.mimeType) || esDocumentDeText(meta.mimeType);
    const cru = llegible ? await client.text(id, meta.mimeType) : null;
    const text = cru === null ? null : normalitzaText(cru);
    fitxers.push({ meta, tipus: classificaFitxer(meta.name, meta.mimeType), text, paraules: text === null ? null : comptaParaules(text) });
  }
  const candidats = fitxers.filter((f) => f.tipus === "tr").sort((a, b) => (b.paraules ?? -1) - (a.paraules ?? -1));
  for (const f of candidats.slice(1)) f.tipus = "altre";
  return fitxers;
}

/** Dossier de transparència en el moment del lliurament: declaració + registre de sessions. */
async function dossierDe(db: Db, treballId: number): Promise<string> {
  const [declaracio, sessions] = await Promise.all([declaracioDelTreball(db, treballId), sessionsDelTreball(db, treballId)]);
  return JSON.stringify({
    declaracio: declaracio ? { contingut: declaracio.contingut, sense_dades_tercers: declaracio.sense_dades_tercers, nom_signatura: declaracio.nom_signatura, signada_a: declaracio.signada_a } : null,
    sessions: sessions.map((s) => ({ data: s.data, eina: s.eina, fase: s.fase, us: s.us, nivell: s.nivell, preguntes: s.preguntes, decisio_alumne: s.decisio_alumne, nota_propia: s.nota_propia, creat_a: s.creat_a })),
  });
}

async function congela(db: Db, treball: Treball, lliuratA: string, fitxers: FitxerLlegit[]): Promise<boolean> {
  if (await existeixLliurament(db, treball.id, lliuratA)) return false;
  const tr = fitxers.find((f) => f.tipus === "tr") ?? null;
  const dossier = await dossierDe(db, treball.id);
  const resta: LliuramentResum["fitxers"] = fitxers.map((f) => ({
    drive_id: f.meta.id, nom: f.meta.name, tipus: f.tipus, hash: f.text === null ? null : empremta(f.text), paraules: f.paraules,
  }));
  const creat = await crearLliurament(db, treball.id, {
    lliurat_a: lliuratA,
    text_tr_xifrat: tr?.text != null ? xifrar(tr.text) : null,
    hash_tr: tr?.text != null ? empremta(tr.text) : null,
    paraules_tr: tr?.paraules ?? null,
    dossier_xifrat: xifrar(dossier),
    hash_dossier: empremta(dossier),
    fitxers: resta,
  });
  return creat !== null;
}

/**
 * Recull un grup: data de la tasca, llista de classe, fitxers de cada
 * lliurament, paraules del document principal i congelació de les entregues
 * marcades com a «Lliurat».
 */
export async function recullGrup(db: Db, grup: Grup, dominiCentre: string, client: ClientRecollida): Promise<ResumRecollida> {
  if (!grup.classroom_curs_id || !grup.classroom_tasca_id) throw new Error("GRUP_SENSE_TASCA");
  const resum: ResumRecollida = { alumnes: 0, fitxers: 0, congelats: 0, foraDeDomini: 0 };

  const [tasca, alumnes, lliuraments] = await Promise.all([
    client.tasca(grup.classroom_curs_id, grup.classroom_tasca_id),
    client.alumnes(grup.classroom_curs_id),
    client.lliuraments(grup.classroom_curs_id, grup.classroom_tasca_id),
  ]);
  // La data de lliurament de la tasca es desa sempre; als TR mana la que fixa la coordinació.
  await desarDataTasca(db, grup.id, tasca ? dataLliuramentTasca(tasca) : null);
  const lliuramentDe = new Map(lliuraments.map((l) => [l.userId, l]));

  for (const a of alumnes) {
    // Només comptes del domini del centre: un convidat extern no entra a Bitàcola.
    if (!a.correu || dominiDe(a.correu) !== dominiCentre) { resum.foraDeDomini += 1; continue; }
    const l = lliuramentDe.get(a.userId);
    const usuari = await assegurarUsuari(db, grup.centre_id, { correu: a.correu, nom: a.nom });
    const treball = await assegurarTreball(db, grup.centre_id, {
      alumneId: usuari.id, tutorId: grup.tutor_id, grupId: grup.id, tipus: grup.tipus, curs: grup.curs, classroomLliuramentId: l?.id ?? null,
    });
    resum.alumnes += 1;
    if (!l) continue;

    const fitxers = await llegeixFitxers(client, l);
    for (const f of fitxers) {
      await desarFitxer(db, treball.id, {
        drive_id: f.meta.id, nom: f.meta.name, tipus: f.tipus, mime: f.meta.mimeType, modificat_a: f.meta.modifiedTime ?? null, paraules: f.paraules,
      });
      resum.fitxers += 1;
    }
    await esborrarFitxersAbsents(db, treball.id, fitxers.map((f) => f.meta.id));

    const tr = fitxers.find((f) => f.tipus === "tr");
    if (tr && tr.paraules !== null) {
      const revisio = await client.darreraRevisio(tr.meta.id);
      const data = revisio?.modifiedTime ?? tr.meta.modifiedTime;
      if (data) await desarVersio(db, treball.id, { fitxer_id: tr.meta.id, revisio_id: revisio?.id ?? `data:${data}`, data, paraules: tr.paraules });
    }

    const lliuratA = momentLliurat(l);
    if (lliuratA) {
      if (await congela(db, treball, lliuratA, fitxers)) resum.congelats += 1;
      if (treball.estat === "en_curs") await canviarEstat(db, grup.centre_id, treball.id, "lliurat");
    } else if (l.state === "RECLAIMED_BY_STUDENT" && treball.estat === "lliurat") {
      // L'alumne ha retirat l'entrega: torna a estar en curs. La còpia congelada es conserva.
      await canviarEstat(db, grup.centre_id, treball.id, "en_curs");
    }
  }
  await marcarRecollida(db, grup.id, null);
  return resum;
}
