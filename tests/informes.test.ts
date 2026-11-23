import ExcelJS from "exceljs";
import JSZip from "jszip";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { esborrarCurs } from "../lib/db/esborrat";
import { correusPendents } from "../lib/db/informes";
import type { Centre, Usuari } from "../lib/db/tipus";
import { informeDocx } from "../lib/exporta/informe-equip-docx";
import { ErrorGoogle } from "../lib/google/api";
import { actualitzaEsdeveniment, cosDiaSencer, creaRecordatoriDia, diaSeguent } from "../lib/google/calendar";
import type { ClientDriveActes } from "../lib/google/compte-actes";
import { codificaAssumpte, esAdrecaValida, missatgeCru } from "../lib/google/gmail";
import { creaT } from "../lib/i18n";
import { credencialsDeLEntorn, ErrorCredencials, llegeixCredencials } from "../lib/ia/credencials";
import type { PeticioIa, ProveidorIa } from "../lib/ia/proveidor";
import { resumeixInformeEquip } from "../lib/ia/servei";
import { clauText, terminiPerDefecte } from "../lib/informes/domini";
import { aparellaNom, llegeixQuadrant, netejaMateria, partsDocents, suggereixGrup } from "../lib/informes/quadrant";
import {
  anullaPeticio, contextInforme, creaPeticioInforme, desaInforme, desaQuadrant, detallPeticio, estatQuadrant, formulariDocent,
  materialIaInforme, peticionsPendents, resolNomQuadrant, respon, triaGrupQuadrant, type EntradaPeticio, type InformePreparat,
} from "../lib/serveis/informes";
import { importaGrupTutoria } from "../lib/serveis/tutoria";
import { actor, bd, creaCentre, creaUsuari, prepararBd, tancarBd } from "./bd";

/**
 * Informes de l'equip docent: el quadrant es llegeix tal com el fa el centre;
 * només el tutor del grup demana i veu l'informe; cada docent només respon el
 * seu; a la IA no hi arriben noms; en desar al Drive, les notes s'esborren de Bitàcola.
 */

const AVUI = "2026-11-23";
const t = creaT("ca");

let centre: Centre;
let coord: Usuari;
let tutora: Usuari;
let altreTutor: Usuari;
let garriga: Usuari;
let pons: Usuari;
let bosch: Usuari;
let vilaAltra: Usuari;
let rovirosa: Usuari;
let foraEquip: Usuari;
let grupId: number;
let alumneId: number;
let peticioId: number;

/** Un quadrant com el del centre: dos grups per pestanya, «MATÈRIA … PROF. … H». */
async function quadrantDeProva(): Promise<Uint8Array> {
  const llibre = new ExcelJS.Workbook();
  const full = llibre.addWorksheet("1ESO");
  full.getCell("B1").value = "QUADRANT ESO";
  full.getCell("B2").value = "1ESOA";
  full.getCell("G2").value = "1ESOB";
  const files: (string | number | null)[][] = [
    ["MATÈRIA", null, "PROF.", "H", null, "MATÈRIA", null, "PROF.", "H"],
    ["Català", null, "M.Garriga", 3, null, "Català", null, "M.Garriga", 3],
    ["Tecnologia", null, "C.Pons", 1, null, "Tecnologia", null, "C.Pons", 1],
    ["Tecnologia - pràctica", null, "C.Pons", 1, null, "Tecnologia - pràctica", null, "C.Pons", 1],
    ["Anglès", null, "P.Rov./M.Bosch", 3, null, "Química/Dibuix Tècnic", null, "C.Pons/M.Garriga", 2],
    ["Tutoria", null, "M.Garriga", 1, null, "Tutoria", null, "C.Pons", 1],
    ["Optatives", null, null, null, null, null, null, null, null],
    ["Francès", null, "X.Desconegut", 2, null, null, null, null, null],
    ["Total hores", null, null, 28, null, null, null, null, null],
  ];
  files.forEach((f, i) => f.forEach((v, j) => { if (v !== null) full.getRow(3 + i).getCell(2 + j).value = v; }));
  const tutories = llibre.addWorksheet("TUTORIES");
  tutories.getCell("A1").value = "MATÈRIA";
  tutories.getCell("B1").value = "PROF.";
  return new Uint8Array(await llibre.xlsx.writeBuffer());
}

function driveFals() {
  const fitxers = new Map<string, Uint8Array>();
  const crides: string[] = [];
  let n = 0;
  const client: ClientDriveActes = {
    async carpeta(id) { crides.push(`carpeta:${id}`); return { id, nom: "Tutoria", potEscriure: true }; },
    async subcarpeta(pare, nom) { crides.push(`subcarpeta:${pare}/${nom}`); return "carpeta-alumne"; },
    async desa(x) {
      const id = `fitxer-${++n}`;
      crides.push(`desa:${x.carpetaId}:${x.nom}`);
      fitxers.set(id, x.contingut);
      return { id, url: `https://drive.google.com/file/d/${id}/view` };
    },
    async baixa(id) {
      const f = fitxers.get(id);
      if (!f) throw new ErrorGoogle("no_trobat", 404);
      return f;
    },
  };
  return { client, fitxers, crides };
}

async function textDocx(buf: Uint8Array): Promise<string> {
  const xml = await (await JSZip.loadAsync(buf)).file("word/document.xml")!.async("string");
  return xml.replace(/<[^>]+>/g, " ").replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");
}

const generador = {
  docx: (p: InformePreparat) => informeDocx({
    idioma: "ca", centre: "Institut Informes", alumne: p.alumne.nom, grup: p.grup.nom, tutor: p.tutor, curs: p.peticio.curs, dataEntrevista: p.peticio.data_entrevista,
    respostes: p.respostes.map((r) => ({ materia: r.materia, docent: r.docent_nom, estat: r.estat, treball: r.treball, deures: r.deures, assoliment: r.assoliment, observacions: r.observacions, nota: r.nota })),
    resum: p.resum, iaResum: p.resum.ia_resum,
  }),
  nomFitxer: (p: InformePreparat) => `Informe · ${p.alumne.nom}.docx`,
};

beforeAll(async () => {
  await prepararBd();
  centre = await creaCentre("Institut Informes", "informes.invalid");
  coord = await creaUsuari(centre, "Coordinacio Informes", ["coordinacio"]);
  tutora = await creaUsuari(centre, "Rosa Tutora Pla", ["tutor"]);
  altreTutor = await creaUsuari(centre, "Altre Tutor Riba", ["tutor"]);
  garriga = await creaUsuari(centre, "Marta Garriga Puig", ["docent"]);
  pons = await creaUsuari(centre, "Carles Pons Vidal", ["docent", "tutor"]);
  bosch = await creaUsuari(centre, "Montse Bosch Roca", ["docent"]);
  vilaAltra = await creaUsuari(centre, "Mireia Bosch Sants", ["docent"]);
  rovirosa = await creaUsuari(centre, "Paola Rovirosa Ruiz", ["docent"]);
  foraEquip = await creaUsuari(centre, "Jordi Fora Equip", ["docent"]);
  await bd.query(`UPDATE centres SET drive_tutoria_carpeta_id = 'arrel-tutoria' WHERE id = $1`, [centre.id]);
  const r = await importaGrupTutoria(bd, actor(tutora, centre), { curs_classroom: "curs-1", nom: "1r ESO A", etapa: "eso" }, async () => [
    { userId: "1", nom: "Laia Martí Roca", correu: "laia.marti@informes.invalid" },
  ]);
  grupId = r.grup.id;
  alumneId = (await bd.query<{ alumne_id: number }>(`SELECT alumne_id FROM alumnes_tutoria WHERE grup_id = $1`, [grupId])).rows[0]!.alumne_id;
});

afterAll(tancarBd);

describe("quadrant (pur)", () => {
  it("aparella els noms abreujats amb el professorat", () => {
    const docents = [
      { id: 1, nom: "Marta Garriga Puig", correu: "" }, { id: 2, nom: "Carles Maria Ferrater", correu: "" }, { id: 3, nom: "Paola Rovirosa Ruiz", correu: "" },
      { id: 4, nom: "Montse Bosch Roca", correu: "" }, { id: 5, nom: "Mireia Bosch Sants", correu: "" }, { id: 6, nom: "Cueto, Sergi del", correu: "" },
    ];
    expect(aparellaNom("M.Garriga", docents)).toBe(1);
    expect(aparellaNom("C.M.Ferrater", docents)).toBe(2);
    expect(aparellaNom("P.Rov.", docents)).toBe(3);
    expect(aparellaNom("S.del Cueto", docents)).toBe(6);
    // Dues persones hi encaixen: ho resol la coordinació.
    expect(aparellaNom("M.Bosch", docents)).toBeNull();
    expect(aparellaNom("X.Desconegut", docents)).toBeNull();
    expect(aparellaNom("Garriga", docents)).toBeNull();
  });

  it("neteja les matèries i separa els docents", () => {
    expect(netejaMateria("Tecnologia - pràctica")).toBe("Tecnologia");
    expect(netejaMateria("Pràctiques Química")).toBe("Química");
    expect(netejaMateria("Religió (anual)")).toBe("Religió");
    expect(partsDocents("P.Rov./M.Bosch/R.Tor.")).toEqual(["P.Rov.", "M.Bosch", "R.Tor."]);
    expect(partsDocents("Total hores")).toEqual([]);
  });

  it("suggereix el grup del quadrant a partir del nom del grup de tutoria", () => {
    expect(suggereixGrup("4t ESO C", ["4ESOA", "4ESOC"])).toBe("4ESOC");
    expect(suggereixGrup("1r d'ESO A", ["1ESOA", "1ESOB"])).toBe("1ESOA");
    expect(suggereixGrup("Grup misteriós", ["1ESOA"])).toBeNull();
  });

  it("el termini per defecte és dos dies abans, mai abans d'avui", () => {
    expect(terminiPerDefecte("2026-11-30", AVUI)).toBe("2026-11-28");
    expect(terminiPerDefecte("2026-11-24", AVUI)).toBe(AVUI);
  });

  it("llegeix el quadrant tal com és: blocs per grup, pràctiques, desdoblaments i optatives", async () => {
    const q = await llegeixQuadrant(await quadrantDeProva());
    expect(q.grups).toEqual(["1ESOA", "1ESOB"]);
    const a = q.files.filter((f) => f.grup === "1ESOA").map((f) => `${f.materia}=${f.nom}${f.optativa ? "*" : ""}`);
    expect(a).toEqual(["Català=M.Garriga", "Tecnologia=C.Pons", "Anglès=P.Rov.", "Anglès=M.Bosch", "Francès=X.Desconegut*"]);
    // «Química/Dibuix Tècnic» amb dos docents: cada matèria amb el seu.
    const b = q.files.filter((f) => f.grup === "1ESOB").map((f) => `${f.materia}=${f.nom}`);
    expect(b).toContain("Química=C.Pons");
    expect(b).toContain("Dibuix Tècnic=M.Garriga");
    expect(q.files.some((f) => /tutoria|total/i.test(f.materia))).toBe(false);
  });
});

describe("termini a l'agenda (pur)", () => {
  it("és un dia sencer que no ocupa l'agenda, amb els docents convidats", () => {
    const cos = cosDiaSencer({ titol: "Termini", descripcio: "Respon aquí", data: "2026-11-30", convidats: ["A@informes.invalid", "a@informes.invalid", "b@informes.invalid"] });
    expect(cos).toMatchObject({ start: { date: "2026-11-30" }, end: { date: "2026-12-01" }, transparency: "transparent", guestsCanModify: false });
    expect(cos.attendees).toEqual([{ email: "a@informes.invalid" }, { email: "b@informes.invalid" }]);
    expect(diaSeguent("2026-12-31")).toBe("2027-01-01");
  });

  it("crea el recordatori sense correus si ja s'ha avisat, i en treu els que han respost", async () => {
    const crides: { url: string; method: string; cos: unknown }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      crides.push({ url, method: String(init.method), cos: init.body ? JSON.parse(String(init.body)) : null });
      return new Response(JSON.stringify({ id: "rec-1" }), { status: 200 });
    }) as unknown as typeof fetch;
    await creaRecordatoriDia(f, "token", { titol: "T", descripcio: "D", data: "2026-11-30", convidats: ["a@informes.invalid"] }, false);
    expect(crides[0]!.url).toContain("sendUpdates=none");
    await actualitzaEsdeveniment(f, "token", "rec-1", { convidats: ["b@informes.invalid"] }, false);
    expect(crides[1]).toMatchObject({ method: "PATCH", cos: { attendees: [{ email: "b@informes.invalid" }] } });
    expect(crides[1]!.url).toContain("sendUpdates=none");
  });
});

describe("credencials de Vertex en una variable (pur)", () => {
  const compte = { type: "service_account", project_id: "projecte", client_email: "ia@projecte.iam.gserviceaccount.com", private_key: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n" };

  it("llegeix el JSON tal qual o en base64 i arregla els salts de línia de la clau", () => {
    expect(llegeixCredencials(JSON.stringify(compte))).toMatchObject({ type: "service_account", client_email: compte.client_email, project_id: "projecte" });
    expect(llegeixCredencials(Buffer.from(JSON.stringify(compte)).toString("base64")).private_key).toBe(compte.private_key);
    const literals = JSON.stringify({ ...compte, private_key: "-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n" });
    expect(llegeixCredencials(literals).private_key).toBe(compte.private_key);
    expect(credencialsDeLEntorn({})).toBeNull();
    expect(credencialsDeLEntorn({ GOOGLE_CREDENTIALS_JSON: JSON.stringify(compte) })?.client_email).toBe(compte.client_email);
  });

  it("rebutja el que no és un compte de servei, sense repetir-ne el contingut", () => {
    expect(() => llegeixCredencials("no és json")).toThrow(ErrorCredencials);
    expect(() => llegeixCredencials(JSON.stringify({ ...compte, type: "authorized_user" }))).toThrow(/TIPUS/);
    expect(() => llegeixCredencials(JSON.stringify({ type: "service_account", client_email: "a@b.c" }))).toThrow(/INCOMPLETES/);
    try {
      llegeixCredencials(JSON.stringify({ ...compte, type: "altre", private_key: "SECRET-QUE-NO-HA-DE-SORTIR PRIVATE KEY" }));
    } catch (e) {
      expect(String((e as Error).message)).not.toContain("SECRET");
    }
  });
});

describe("correu (pur)", () => {
  it("no deixa colar capçaleres i codifica l'assumpte", () => {
    expect(esAdrecaValida("docent@informes.invalid")).toBe(true);
    expect(esAdrecaValida("a@b.c\r\nBcc: x@y.z")).toBe(false);
    expect(() => missatgeCru({ a: "a@b.c\nBcc: x@y.z", assumpte: "x", text: "y" })).toThrow();
    expect(codificaAssumpte("Petició d'informe")).toMatch(/^=\?UTF-8\?B\?/);
    const cru = Buffer.from(missatgeCru({ a: "docent@informes.invalid", assumpte: "Hola", text: "Línia 1\nLínia 2" }), "base64url").toString("utf8");
    expect(cru).toContain("To: docent@informes.invalid\r\n");
    expect(cru).toContain('charset="UTF-8"');
  });
});

describe("equip docent des del quadrant", () => {
  it("només la coordinació (o l'admin) el desa; els noms coneguts s'aparellen sols", async () => {
    const q = await llegeixQuadrant(await quadrantDeProva());
    await expect(desaQuadrant(bd, actor(tutora, centre), q)).rejects.toMatchObject({ codi: "permis" });
    const r = await desaQuadrant(bd, actor(coord, centre), q);
    expect(r.grups).toBe(2);
    const estat = await estatQuadrant(bd, actor(coord, centre));
    // M.Bosch (dues Bosch) i X.Desconegut no s'han pogut aparellar.
    expect(estat.senseDocent.map((n) => n.nom).sort()).toEqual(["M.Bosch", "X.Desconegut"]);
  });

  it("la coordinació resol un nom i Bitàcola el recorda en tornar a llegir", async () => {
    await resolNomQuadrant(bd, actor(coord, centre), clauText("M.Bosch"), bosch.id);
    await desaQuadrant(bd, actor(coord, centre), await llegeixQuadrant(await quadrantDeProva()));
    const estat = await estatQuadrant(bd, actor(coord, centre));
    expect(estat.senseDocent.map((n) => n.nom)).toEqual(["X.Desconegut"]);
    await expect(resolNomQuadrant(bd, actor(coord, centre), clauText("X.Desconegut"), 999999)).rejects.toMatchObject({ camps: ["docent"] });
  });
});

describe("petició del tutor", () => {
  const entrada = (canvis: Partial<EntradaPeticio> = {}): EntradaPeticio => ({
    grup_id: grupId, alumne_id: alumneId, data_entrevista: "2026-11-30", hora_entrevista: "17:00", data_limit: "2026-11-27", equip: [], afegits: [], ...canvis,
  });

  it("el tutor tria el grup del quadrant i veu l'equip (optatives desmarcades)", async () => {
    await expect(triaGrupQuadrant(bd, actor(tutora, centre), grupId, "9ESOZ")).rejects.toMatchObject({ camps: ["grup_quadrant"] });
    const abans = await contextInforme(bd, actor(tutora, centre), grupId, alumneId);
    expect(abans.suggeriment).toBe("1ESOA");
    await triaGrupQuadrant(bd, actor(tutora, centre), grupId, "1ESOA");
    const ctx = await contextInforme(bd, actor(tutora, centre), grupId, alumneId);
    expect(ctx.equip.map((e) => e.materia)).toEqual(["Català", "Tecnologia", "Anglès", "Anglès", "Francès"]);
    expect(ctx.equip.find((e) => e.materia === "Francès")).toMatchObject({ optativa: true, docent_id: null });
  });

  it("un altre tutor ni la coordinació no hi entren", async () => {
    await expect(contextInforme(bd, actor(altreTutor, centre), grupId, alumneId)).rejects.toMatchObject({ codi: "permis" });
    await expect(contextInforme(bd, actor(coord, centre), grupId, alumneId)).rejects.toMatchObject({ codi: "permis" });
  });

  it("valida les dates i l'equip", async () => {
    const equip = (await contextInforme(bd, actor(tutora, centre), grupId, alumneId)).equip;
    const ids = equip.filter((e) => e.docent_id !== null).map((e) => e.id);
    await expect(creaPeticioInforme(bd, actor(tutora, centre), entrada({ equip: ids, data_entrevista: "2026-11-01", data_limit: "2026-11-01" }), AVUI)).rejects.toMatchObject({ camps: ["data_entrevista"] });
    await expect(creaPeticioInforme(bd, actor(tutora, centre), entrada({ equip: ids, data_limit: "2026-12-05" }), AVUI)).rejects.toMatchObject({ camps: ["data_limit"] });
    await expect(creaPeticioInforme(bd, actor(tutora, centre), entrada(), AVUI)).rejects.toMatchObject({ camps: ["equip"] });
    const francès = equip.find((e) => e.materia === "Francès")!.id;
    await expect(creaPeticioInforme(bd, actor(tutora, centre), entrada({ equip: [francès] }), AVUI)).rejects.toMatchObject({ camps: ["equip"] });
  });

  it("crea la petició (equip + un docent afegit a mà); una sola oberta per alumne", async () => {
    const equip = (await contextInforme(bd, actor(tutora, centre), grupId, alumneId)).equip;
    const ids = equip.filter((e) => e.docent_id !== null).map((e) => e.id);
    const p = await creaPeticioInforme(bd, actor(tutora, centre), entrada({ equip: ids, afegits: [{ materia: "Música", docent_id: vilaAltra.id }] }), AVUI);
    peticioId = p.id;
    expect(p.docents.map((d) => d.nom).sort()).toEqual(["Carles Pons Vidal", "Marta Garriga Puig", "Mireia Bosch Sants", "Montse Bosch Roca", "Paola Rovirosa Ruiz"]);
    await expect(creaPeticioInforme(bd, actor(tutora, centre), entrada({ equip: ids }), AVUI)).rejects.toMatchObject({ camps: ["oberta"] });
    await expect(detallPeticio(bd, actor(altreTutor, centre), peticioId)).rejects.toMatchObject({ codi: "permis" });
  });
});

describe("respostes dels docents", () => {
  it("cada docent veu només les seves peticions i les seves matèries", async () => {
    const pendents = await peticionsPendents(bd, actor(garriga, centre));
    expect(pendents).toHaveLength(1);
    expect(pendents[0]).toMatchObject({ alumne_nom: "Laia Martí Roca", materies: ["Català"], pendents: 1 });
    expect(await peticionsPendents(bd, actor(foraEquip, centre))).toHaveLength(0);
    await expect(formulariDocent(bd, actor(foraEquip, centre), peticioId)).rejects.toMatchObject({ codi: "permis" });
  });

  it("respon amb opcions i una nota; no pot respondre el que no és seu ni enviar-ho buit", async () => {
    const f = await formulariDocent(bd, actor(garriga, centre), peticioId);
    const id = f.respostes[0]!.id;
    await expect(respon(bd, actor(garriga, centre), { peticio_id: peticioId, respostes: [{ id }] })).rejects.toMatchObject({ camps: ["buida"] });
    const deSalo = (await formulariDocent(bd, actor(pons, centre), peticioId)).respostes[0]!.id;
    await expect(respon(bd, actor(garriga, centre), { peticio_id: peticioId, respostes: [{ id: deSalo, treball: "be" }] })).rejects.toMatchObject({ codi: "permis" });
    await respon(bd, actor(garriga, centre), {
      peticio_id: peticioId,
      respostes: [{ id, treball: "molt_be", deures: "sempre", assoliment: "notable", observacions: ["pregunta_dubtes", "examens"], nota: "Examen 1: 4,85. La Laia Martí Roca s'esforça." }],
    });
    await respon(bd, actor(pons, centre), { peticio_id: peticioId, respostes: [{ id: deSalo, treball: "irregular", observacions: ["material"] }] });
    const deRov = (await formulariDocent(bd, actor(rovirosa, centre), peticioId)).respostes[0]!.id;
    await respon(bd, actor(rovirosa, centre), { peticio_id: peticioId, respostes: [{ id: deRov, no_el_tinc: true, treball: "be" }] });
    const d = await detallPeticio(bd, actor(tutora, centre), peticioId);
    expect(d.respostes.map((r) => `${r.materia}:${r.estat}`)).toEqual(["Català:resposta", "Tecnologia:resposta", "Anglès:no_el_tinc", "Anglès:pendent", "Música:pendent"]);
    expect(d.respostes.find((r) => r.estat === "no_el_tinc")!.treball).toBeNull();
  });

  it("a la IA no hi arriba el nom de l'alumne ni dels docents", async () => {
    const m = await materialIaInforme(bd, actor(tutora, centre), peticioId, t, async () => []);
    expect(m.document).toContain("Treball a classe: Molt bé");
    expect(m.document).not.toContain("Garriga");
    let enviat = "";
    const espia: ProveidorIa = {
      nom: "demo",
      async genera(p: PeticioIa) {
        enviat = p.document;
        return { sortida: { punts_forts: ["Pregunta quan no entén (Català)"], a_millorar: ["Material (Tecnologia)"], propostes: [] }, tokensEntrada: 0, tokensSortida: 0 };
      },
    };
    const r = await resumeixInformeEquip(bd, { centreId: centre.id, esDemo: true, usuariId: tutora.id, noms: m.noms, proveidor: espia }, m.document);
    expect(enviat).not.toMatch(/Laia|Martí/);
    expect(r.proposta.punts_forts).toHaveLength(1);
  });
});

describe("informe al Drive", () => {
  it("es desa a la carpeta de l'alumne, tanca la petició i esborra les notes de Bitàcola", async () => {
    const drive = driveFals();
    const r = await desaInforme(bd, actor(tutora, centre), peticioId,
      { punts_forts: "- Pregunta quan no entén", a_millorar: "", propostes: "- Horari d'estudi", ia_resum: true },
      { drive: async () => drive.client, informe: generador });
    expect(r.url).toContain("fitxer-1");
    expect(drive.crides).toContain("subcarpeta:arrel-tutoria/Laia Martí Roca (laia.marti)");
    const text = await textDocx(drive.fitxers.get("fitxer-1")!);
    expect(text).toContain("Laia Martí Roca");
    expect(text).toContain("Examen 1: 4,85");
    expect(text).toContain("No té aquest alumne");
    expect(text).toContain("Horari d'estudi");
    const { rows } = await bd.query<{ n: number }>(`SELECT count(*)::int AS n FROM respostes_informe WHERE peticio_id = $1 AND nota IS NOT NULL`, [peticioId]);
    expect(rows[0]!.n).toBe(0);
    const p = (await bd.query<{ estat: string; ia_resum: boolean }>(`SELECT estat, ia_resum FROM peticions_informe WHERE id = $1`, [peticioId])).rows[0]!;
    expect(p).toEqual({ estat: "desada", ia_resum: true });
  });

  it("un cop desada, ningú no hi pot respondre ni tornar-la a desar", async () => {
    await expect(formulariDocent(bd, actor(bosch, centre), peticioId)).rejects.toMatchObject({ camps: ["tancada"] });
    expect(await peticionsPendents(bd, actor(bosch, centre))).toHaveLength(0);
    await expect(desaInforme(bd, actor(tutora, centre), peticioId, {}, { drive: async () => driveFals().client, informe: generador })).rejects.toMatchObject({ camps: ["tancada"] });
  });

  it("una petició anul·lada també esborra les notes", async () => {
    const ctx = await contextInforme(bd, actor(tutora, centre), grupId, alumneId);
    expect(ctx.desades).toHaveLength(1);
    const p = await creaPeticioInforme(bd, actor(tutora, centre), {
      grup_id: grupId, alumne_id: alumneId, data_entrevista: "2026-12-10", data_limit: "2026-12-08", equip: [], afegits: [{ materia: "Música", docent_id: vilaAltra.id }],
    }, AVUI);
    const id = (await formulariDocent(bd, actor(vilaAltra, centre), p.id)).respostes[0]!.id;
    await respon(bd, actor(vilaAltra, centre), { peticio_id: p.id, respostes: [{ id, nota: "Text lliure" }] });
    await anullaPeticio(bd, actor(tutora, centre), p.id);
    const { rows } = await bd.query<{ nota: string | null }>(`SELECT nota FROM respostes_informe WHERE peticio_id = $1`, [p.id]);
    expect(rows[0]!.nota).toBeNull();
  });

  it("sap qui encara ha de respondre (els convidats del recordatori)", async () => {
    const p = await creaPeticioInforme(bd, actor(tutora, centre), {
      grup_id: grupId, alumne_id: alumneId, data_entrevista: "2026-12-12", data_limit: "2026-12-10", equip: [],
      afegits: [{ materia: "Música", docent_id: vilaAltra.id }, { materia: "Plàstica", docent_id: garriga.id }],
    }, AVUI);
    expect(await correusPendents(bd, centre.id, p.id)).toEqual([garriga.correu, vilaAltra.correu].sort());
    const id = (await formulariDocent(bd, actor(garriga, centre), p.id)).respostes[0]!.id;
    await respon(bd, actor(garriga, centre), { peticio_id: p.id, respostes: [{ id, treball: "be" }] });
    expect(await correusPendents(bd, centre.id, p.id)).toEqual([vilaAltra.correu]);
    await anullaPeticio(bd, actor(tutora, centre), p.id);
  });

  it("s'esborra amb el termini del curs", async () => {
    const prova = await esborrarCurs(bd, centre.id, centre.curs_actiu, true);
    expect(prova.peticions_informe).toBe(3);
    expect(prova.equips_docents).toBeGreaterThan(0);
    await esborrarCurs(bd, centre.id, centre.curs_actiu, false);
    expect((await bd.query(`SELECT 1 FROM peticions_informe WHERE centre_id = $1`, [centre.id])).rows).toHaveLength(0);
    expect((await bd.query(`SELECT 1 FROM equips_docents WHERE centre_id = $1`, [centre.id])).rows).toHaveLength(0);
  });
});
