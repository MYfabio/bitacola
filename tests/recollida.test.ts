import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { darrerLliurament, fitxersDelTreball, textXifratDelLliurament } from "../lib/db/lliuraments";
import { filesPanell } from "../lib/db/panell";
import { assegurarGrup, grupPerId, treballsDelGrup } from "../lib/db/treballs";
import type { Centre, Grup, Usuari } from "../lib/db/tipus";
import type { LliuramentClassroom, MetaFitxer } from "../lib/google/api";
import { recullGrup, type ClientRecollida } from "../lib/google/recollida";
import { ErrorPermis } from "../lib/auth/permisos";
import { desaSessio, ErrorValidacio } from "../lib/serveis/alumne";
import { esborraGrup } from "../lib/serveis/docent";
import { desxifrar, empremta } from "../lib/xifrat";
import { actor, bd, creaCentre, creaUsuari, prepararBd, sessioDeProva, tancarBd } from "./bd";

/**
 * Recollida des de Classroom i Drive amb respostes simulades (sense xarxa).
 * Comprova la llista de classe, els fitxers, i sobretot la congelació: la
 * còpia conserva el text, l'empremta i l'hora del lliurament.
 */
const DOC = "application/vnd.google-apps.document";
const TEXT_TR = "Introducció\n\nAquest treball estudia el consum d'aigua a tres escoles del barri durant un trimestre.\n";

let centre: Centre;
let tutor: Usuari;
let grup: Grup;

/** Un Google de mentida: dos alumnes del centre i un convidat de fora. */
function googleSimulat(estatLaia: string, textTr = TEXT_TR): ClientRecollida {
  const fitxers: Record<string, MetaFitxer> = {
    tr1: { id: "tr1", name: "Laia - Treball de recerca", mimeType: DOC, modifiedTime: "2026-11-14T17:00:00Z" },
    reg1: { id: "reg1", name: "Laia - Registre d'ús de la IA", mimeType: DOC, modifiedTime: "2026-11-13T17:00:00Z" },
    pres1: { id: "pres1", name: "Laia - Presentació", mimeType: "application/vnd.google-apps.presentation", modifiedTime: "2026-11-10T17:00:00Z" },
    foto: { id: "foto", name: "enquesta.png", mimeType: "image/png", modifiedTime: "2026-11-01T10:00:00Z" },
  };
  const textos: Record<string, string> = { tr1: textTr, reg1: "Registre curt.", pres1: "Títol de la defensa" };
  const lliuraments: LliuramentClassroom[] = [
    {
      id: "sub-laia", userId: "g-laia", state: estatLaia, updateTime: "2026-11-15T09:30:00Z",
      assignmentSubmission: { attachments: [{ driveFile: { id: "tr1" } }, { driveFile: { id: "reg1" } }, { driveFile: { id: "pres1" } }, { driveFile: { id: "foto" } }, { driveFile: { id: "esborrat" } }] },
      submissionHistory: estatLaia === "TURNED_IN" ? [{ stateHistory: { state: "CREATED", stateTimestamp: "2026-09-20T08:00:00Z" } }, { stateHistory: { state: "TURNED_IN", stateTimestamp: "2026-11-15T09:30:00Z" } }] : [],
    },
    { id: "sub-pau", userId: "g-pau", state: "CREATED", assignmentSubmission: { attachments: [] } },
  ];
  return {
    tasca: async () => ({ id: "tasca-1", title: "Treball de recerca", dueDate: { year: 2027, month: 1, day: 20 } }),
    alumnes: async () => [
      { userId: "g-laia", nom: "Laia Martí Roca", correu: "laia@recollida.invalid" },
      { userId: "g-pau", nom: "Pau Vidal Serra", correu: "pau@recollida.invalid" },
      { userId: "g-fora", nom: "Convidat de fora", correu: "algu@gmail.com" },
    ],
    lliuraments: async () => lliuraments,
    fitxer: async (id) => fitxers[id] ?? null,
    text: async (id) => textos[id] ?? null,
    darreraRevisio: async (id) => (id === "tr1" ? { id: "rev-9", modifiedTime: "2026-11-14T17:00:00Z" } : null),
  };
}

beforeAll(async () => {
  await prepararBd();
  centre = await creaCentre("Institut Recollida", "recollida.invalid");
  tutor = await creaUsuari(centre, "Tutor Recollida", ["tutor"]);
  grup = await assegurarGrup(bd, centre.id, { tutorId: tutor.id, nom: "TR 2n Batx", curs: centre.curs_actiu, tipus: "tr", classroomCursId: "curs-1", classroomTascaId: "tasca-1" });
});

afterAll(tancarBd);

describe("recollida", () => {
  it("importa la llista de classe del domini del centre i deixa fora els convidats", async () => {
    const resum = await recullGrup(bd, grup, centre.domini_google, googleSimulat("CREATED"));
    expect(resum).toMatchObject({ alumnes: 2, foraDeDomini: 1, congelats: 0 });
    const treballs = await treballsDelGrup(bd, centre.id, grup.id);
    expect(treballs).toHaveLength(2);
    expect(treballs.every((t) => t.tutor_id === tutor.id && t.estat === "en_curs")).toBe(true);
    const { rows } = await bd.query(`SELECT 1 FROM usuaris WHERE correu = 'algu@gmail.com'`);
    expect(rows).toHaveLength(0);
    expect((await grupPerId(bd, centre.id, grup.id))?.darrera_recollida).not.toBeNull();
  });

  it("desa els fitxers trobats, classificats, amb les paraules del treball", async () => {
    const [laia] = (await filesPanell(bd, centre.id, centre.curs_actiu)).filter((f) => f.alumne_nom.startsWith("Laia"));
    const fitxers = await fitxersDelTreball(bd, laia!.treball_id);
    expect(fitxers.map((f) => [f.drive_id, f.tipus])).toEqual([["tr1", "tr"], ["pres1", "presentacio"], ["reg1", "registre"], ["foto", "altre"]]);
    expect(laia).toMatchObject({ paraules: 15, darrera_activitat: "2026-11-14T17:00:00.000Z", lliurat_a: null });
  });

  it("quan Classroom diu «Lliurat», congela una còpia amb text, empremta i hora", async () => {
    const [laiaAbans] = (await filesPanell(bd, centre.id, centre.curs_actiu)).filter((f) => f.alumne_nom.startsWith("Laia"));
    const alumne = { id: laiaAbans!.alumne_id, centre_id: centre.id, correu: "laia@recollida.invalid", nom: "Laia Martí Roca", rols: ["alumne" as const], idioma: null, actiu: true };
    await desaSessio(bd, actor(alumne, centre), laiaAbans!.treball_id, sessioDeProva());

    const resum = await recullGrup(bd, grup, centre.domini_google, googleSimulat("TURNED_IN"));
    expect(resum.congelats).toBe(1);

    const lliurament = await darrerLliurament(bd, laiaAbans!.treball_id);
    const text = TEXT_TR.trim();
    expect(lliurament).toMatchObject({ lliurat_a: "2026-11-15T09:30:00.000Z", hash_tr: empremta(text), paraules_tr: 15 });
    expect(lliurament!.fitxers).toHaveLength(4);

    const xifrat = await textXifratDelLliurament(bd, lliurament!.id);
    expect(xifrat!.text_tr_xifrat).not.toContain("consum d'aigua");
    expect(desxifrar(xifrat!.text_tr_xifrat!)).toBe(text);
    // El dossier congelat porta el registre de sessions d'aquell moment.
    const dossier = desxifrar(xifrat!.dossier_xifrat);
    expect(empremta(dossier)).toBe(lliurament!.hash_dossier);
    expect(JSON.parse(dossier).sessions).toHaveLength(1);

    const [laia] = (await filesPanell(bd, centre.id, centre.curs_actiu)).filter((f) => f.alumne_nom.startsWith("Laia"));
    expect(laia).toMatchObject({ estat: "lliurat", lliurat_a: "2026-11-15T09:30:00.000Z" });
  });

  it("tornar a recollir no duplica la còpia ni la canvia, encara que el document canviï després", async () => {
    const [laia] = (await filesPanell(bd, centre.id, centre.curs_actiu)).filter((f) => f.alumne_nom.startsWith("Laia"));
    const abans = await darrerLliurament(bd, laia!.treball_id);
    const resum = await recullGrup(bd, grup, centre.domini_google, googleSimulat("TURNED_IN", `${TEXT_TR}\nUn paràgraf afegit després de lliurar.`));
    expect(resum.congelats).toBe(0);
    const { rows } = await bd.query(`SELECT 1 FROM lliuraments WHERE treball_id = $1`, [laia!.treball_id]);
    expect(rows).toHaveLength(1);
    expect(await darrerLliurament(bd, laia!.treball_id)).toEqual(abans);
  });

  it("un grup amb registres de l'alumnat no es pot esborrar; un de buit, sí", async () => {
    const qui = { usuari: tutor, centre };
    await expect(esborraGrup(bd, qui, grup.id)).rejects.toBeInstanceOf(ErrorValidacio);
    expect(await grupPerId(bd, centre.id, grup.id)).not.toBeNull();

    // Un altre tutor no pot esborrar el grup d'un company, ni buit.
    const altre = await creaUsuari(centre, "Altre Tutor", ["tutor"]);
    const buit = await assegurarGrup(bd, centre.id, { tutorId: tutor.id, nom: "Per error", curs: centre.curs_actiu, tipus: "tr", classroomCursId: "curs-2", classroomTascaId: "tasca-2" });
    // Com el grup de la prova real: Classroom no hi té cap alumne del centre.
    const resum = await recullGrup(bd, buit, centre.domini_google, { ...googleSimulat("CREATED"), alumnes: async () => [], lliuraments: async () => [] });
    expect(resum.alumnes).toBe(0);
    await expect(esborraGrup(bd, { usuari: altre, centre }, buit.id)).rejects.toBeInstanceOf(ErrorPermis);

    // El tutor sí. El grup de la Laia, amb el seu registre, no es toca.
    await esborraGrup(bd, qui, buit.id);
    expect(await grupPerId(bd, centre.id, buit.id)).toBeNull();
    expect(await grupPerId(bd, centre.id, grup.id)).not.toBeNull();
    expect(await treballsDelGrup(bd, centre.id, grup.id)).toHaveLength(2);
    const { rows: sessions } = await bd.query(`SELECT 1 FROM sessions_ia`);
    expect(sessions).toHaveLength(1);
  });

  it("desa la data de lliurament de la tasca", async () => {
    expect((await grupPerId(bd, centre.id, grup.id))?.data_lliurament).toBe("2027-01-20");
  });

  it("un altre treball de la mateixa alumna és un treball nou; el TR no es mou", async () => {
    const projecte = await assegurarGrup(bd, centre.id, { tutorId: tutor.id, nom: "Història · Projecte", curs: centre.curs_actiu, tipus: "altre", classroomCursId: "curs-3", classroomTascaId: "tasca-3" });
    const sense = { ...googleSimulat("CREATED"), tasca: async () => null, lliuraments: async () => [] };
    await recullGrup(bd, projecte, centre.domini_google, sense);
    const nous = await treballsDelGrup(bd, centre.id, projecte.id);
    expect(nous.map((t) => [t.tipus, t.fase])).toEqual([["altre", "planificacio"], ["altre", "planificacio"]]);
    // La Laia té ara dos treballs: el TR (amb el seu registre) continua al grup del TR.
    const [laiaTr] = (await filesPanell(bd, centre.id, centre.curs_actiu, { tipus: "tr" })).filter((f) => f.alumne_nom.startsWith("Laia"));
    expect(laiaTr!.grup_id).toBe(grup.id);
    const deLaia = (await filesPanell(bd, centre.id, centre.curs_actiu)).filter((f) => f.alumne_nom.startsWith("Laia"));
    expect(deLaia.map((f) => f.tipus).sort()).toEqual(["altre", "tr"]);
    // Tornar a llegir el projecte no en duplica cap.
    await recullGrup(bd, projecte, centre.domini_google, sense);
    expect(await treballsDelGrup(bd, centre.id, projecte.id)).toHaveLength(2);
    expect((await grupPerId(bd, centre.id, projecte.id))?.data_lliurament).toBeNull();
  });

  it("el TR continua sent un per alumne i curs: si canvia de grup de TR, el treball el segueix", async () => {
    const altreTr = await assegurarGrup(bd, centre.id, { tutorId: tutor.id, nom: "TR 2n Batx B", curs: centre.curs_actiu, tipus: "tr", classroomCursId: "curs-4", classroomTascaId: "tasca-4" });
    const [abans] = (await filesPanell(bd, centre.id, centre.curs_actiu, { tipus: "tr" })).filter((f) => f.alumne_nom.startsWith("Laia"));
    await recullGrup(bd, altreTr, centre.domini_google, { ...googleSimulat("CREATED"), lliuraments: async () => [] });
    const trs = (await filesPanell(bd, centre.id, centre.curs_actiu, { tipus: "tr" })).filter((f) => f.alumne_nom.startsWith("Laia"));
    expect(trs).toHaveLength(1);
    expect(trs[0]).toMatchObject({ treball_id: abans!.treball_id, grup_id: altreTr.id, sessions: 1 });
    // Torna al grup original per a la resta de proves.
    await recullGrup(bd, grup, centre.domini_google, googleSimulat("TURNED_IN"));
  });

  it("si l'alumne retira l'entrega torna a «en curs» i la còpia es conserva", async () => {
    await recullGrup(bd, grup, centre.domini_google, googleSimulat("RECLAIMED_BY_STUDENT"));
    const [laia] = (await filesPanell(bd, centre.id, centre.curs_actiu, { tipus: "tr" })).filter((f) => f.alumne_nom.startsWith("Laia"));
    expect(laia!.estat).toBe("en_curs");
    expect(await darrerLliurament(bd, laia!.treball_id)).not.toBeNull();
  });
});
