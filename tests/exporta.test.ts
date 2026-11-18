import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import type { FilaPanell } from "../lib/db/panell";
import type { Centre, SessioIa } from "../lib/db/tipus";
import { llibrePanell } from "../lib/exporta/excel";
import { informeDeFitxa } from "../lib/exporta/informe";
import { informeADocx } from "../lib/exporta/informe-docx";
import { informeAPdf, netejaPerPdf } from "../lib/exporta/informe-pdf";
import { creaT } from "../lib/i18n";
import type { Fitxa } from "../lib/serveis/docent";

const ARA = new Date("2026-11-16T12:00:00Z");
const centre = { id: 1, nom: "Institut de Mostra", domini_google: "mostra.invalid", curs_actiu: "2026-2027", data_inici: "2026-09-15", data_lliurament: "2026-12-20", rubrica_versio: "v1", escala_versio: "propia-0-3.v1", termini_esborrat_mesos: 12, llindar_salt_paraules: 1000, llindar_salt_minuts: 15, idioma_defecte: "ca", es_demo: false } satisfies Centre;

const sessio = (id: number, canvis: Partial<SessioIa> = {}): SessioIa => ({
  id, treball_id: 7, data: "2026-11-10", eina: "Gemini", fase: "redaccio", us: ["revisio", "estructura"], nivell: 2,
  preguntes: ["Revisa l'ortografia d'aquest paràgraf — l'he escrit jo."], decisio_alumne: "barreja",
  nota_propia: "He acceptat l'ortografia; l'estil, no.", origen: "resum", dades_personals: false, avisos: [], creat_a: "2026-11-10T17:20:00.000Z", ...canvis,
});

const fitxa: Fitxa = {
  treball: { id: 7, centre_id: 1, alumne_id: 3, tutor_id: 2, grup_id: 1, tipus: "tr", titol: "El consum d'aigua a les escoles", curs: "2026-2027", fase: "redaccio", estat: "lliurat", classroom_lliurament_id: "x", creat_a: "2026-09-15T08:00:00.000Z" },
  grup: { id: 1, centre_id: 1, tutor_id: 2, nom: "TR 2n Batx A", curs: "2026-2027", tipus: "tr", data_lliurament: null, classroom_curs_id: "c", classroom_tasca_id: "t", darrera_recollida: null, error_recollida: null },
  alumne: { id: 3, centre_id: 1, correu: "laia@mostra.invalid", nom: "Laia Martí Roca", rols: ["alumne"], idioma: null, actiu: true },
  tutor: { id: 2, centre_id: 1, correu: "jordi@mostra.invalid", nom: "Jordi Ferrer Puig", rols: ["tutor"], idioma: null, actiu: true },
  sessions: [sessio(2), sessio(1, { data: "2026-10-02", eina: "=SUM(A1)", fase: "tema", nivell: 1, us: ["idees"], decisio_alumne: "modificat", preguntes: ["Quins temes puc triar? 🙂"] })],
  fitxers: [{ id: 1, treball_id: 7, drive_id: "tr", nom: "Laia Martí Roca - Treball de recerca", tipus: "tr", mime: "application/vnd.google-apps.document", modificat_a: "2026-11-14T17:00:00.000Z", paraules: 6200 }],
  lliurament: { id: 1, treball_id: 7, lliurat_a: "2026-11-15T09:30:00.000Z", congelat_a: "2026-11-15T22:00:00.000Z", hash_tr: "a".repeat(64), paraules_tr: 6200, hash_dossier: "b".repeat(64), fitxers: [] },
  declaracio: { treball_id: 7, contingut: { eines: "Gemini", usos: "Nivell 2 a la redacció", propi: "Hipòtesi i conclusions", verificacio: "Dues fonts", prompts: "«Revisa…»", reflexio: "He après a contrastar" }, sense_dades_tercers: true, nom_signatura: "Laia Martí Roca", signada_a: "2026-11-15T08:00:00.000Z", actualitzada_a: "2026-11-15T08:00:00.000Z" },
};

const fila: FilaPanell = {
  treball_id: 7, alumne_id: 3, alumne_nom: "Laia Martí Roca", tutor_id: 2, tutor_nom: "Jordi Ferrer Puig", grup_id: 1, grup_nom: "TR 2n Batx A: Humanitats/Socials [matí]", tipus: "tr",
  titol: "El consum d'aigua a les escoles", fase: "redaccio", estat: "lliurat", darrera_activitat: "2026-11-14T17:00:00.000Z", paraules: 6200, paraules_fa_7_dies: 5300,
  sessions: 2, sessions_setmana: 1, nivell_maxim: 2, darrera_sessio: "2026-11-10T17:20:00.000Z", lliurat_a: "2026-11-15T09:30:00.000Z", declaracio_signada_a: "2026-11-15T08:00:00.000Z",
};

const PROHIBIT = /%\s*(fet|hecho)\s+(amb|con)\s+(la\s+)?IA|probabilitat d'IA|probabilidad de IA|copiat|copiado|frau|fraude|plagi/i;
const textDe = (informe: ReturnType<typeof informeDeFitxa>) => JSON.stringify(informe);

describe("informe de l'alumne", () => {
  for (const idioma of ["ca", "es"] as const) {
    it(`recull el treball, el registre, el lliurament i la declaració (${idioma})`, () => {
      const informe = informeDeFitxa(fitxa, centre, idioma, creaT(idioma), ARA);
      const text = textDe(informe);
      expect(informe.subtitol).toBe("Laia Martí Roca · El consum d'aigua a les escoles");
      expect(informe.nomFitxer).toBe("informe-laia-marti-roca");
      expect(text).toContain("a".repeat(64));
      expect(text).toContain("He acceptat l'ortografia; l'estil, no.");
      expect(text).toContain("Hipòtesi i conclusions");
      expect(text).toContain(idioma === "ca" ? "Signada per Laia Martí Roca" : "Firmada por Laia Martí Roca");
      expect(text).not.toMatch(PROHIBIT);
    });
  }

  it("diu clarament que no inclou cap anàlisi feta amb IA", () => {
    expect(informeDeFitxa(fitxa, centre, "ca", creaT("ca"), ARA).peu).toContain("no inclou cap anàlisi feta amb IA");
    expect(informeDeFitxa(fitxa, centre, "es", creaT("es"), ARA).peu).toContain("no incluye ningún análisis hecho con IA");
  });

  it("es pinta en PDF i en Word", async () => {
    const informe = informeDeFitxa(fitxa, centre, "ca", creaT("ca"), ARA);
    const pdf = await informeAPdf(informe);
    const docx = await informeADocx(informe);
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(3000);
    expect(docx.subarray(0, 2).toString("latin1")).toBe("PK");
    // Per mirar-los a mà: BITACOLA_SORTIDA_TESTS=<carpeta> npm test
    const sortida = process.env.BITACOLA_SORTIDA_TESTS;
    if (sortida) {
      mkdirSync(sortida, { recursive: true });
      writeFileSync(path.join(sortida, "informe-de-mostra.pdf"), pdf);
      writeFileSync(path.join(sortida, "informe-de-mostra.docx"), docx);
    }
  });

  it("el PDF conserva el català i treu el que la tipografia no pot pintar", () => {
    expect(netejaPerPdf("Col·legi «l'Àngel» — 100 % català: ñ, ç, ü")).toBe("Col·legi «l'Àngel» — 100 % català: ñ, ç, ü");
    expect(netejaPerPdf("Hola 🙂 → adeu")).toBe("Hola  -> adeu");
  });
});

describe("Excel del panell", () => {
  it("un full per grup i un de sessions, amb fets i sense cap percentatge d'IA", async () => {
    const t = creaT("ca");
    const dades = await llibrePanell({ grups: [{ nom: fila.grup_nom!, files: [fila] }], sessions: fitxa.sessions.map((s) => ({ ...s, alumne_nom: "Laia Martí Roca" })), ambTutor: true }, t, ARA);
    const llibre = new ExcelJS.Workbook();
    await llibre.xlsx.load(dades as unknown as ArrayBuffer);
    expect(llibre.worksheets.map((f) => f.name)).toEqual(["TR 2n Batx A Humanitats Socials", "Sessions", "Com es llegeix"]);
    expect(String(llibre.worksheets[2]!.getRow(8).getCell(2).value)).toContain("0 Sense IA · 1 Idees i comprensió");

    const panell = llibre.worksheets[0]!;
    const capcalera = (panell.getRow(1).values as string[]).filter(Boolean);
    expect(capcalera).toContain("Paraules aquesta setmana");
    expect(capcalera).toContain("Declaració signada");
    const valors = panell.getRow(2).values as unknown[];
    expect(valors).toContain("Laia Martí Roca");
    expect(valors).toContain(6200);
    expect(valors).toContain(900);

    let tot = "";
    for (const full of llibre.worksheets) full.eachRow((r) => r.eachCell((c) => { tot += ` ${String(c.value)}`; }));
    expect(tot).not.toMatch(PROHIBIT);
    expect(tot).not.toMatch(/%/);
    // Un text que comença per «=» es desa com a text, no com a fórmula.
    const cela = llibre.worksheets[1]!.getRow(3).getCell(3);
    expect(cela.type).toBe(ExcelJS.ValueType.String);
    expect(cela.value).toBe("=SUM(A1)");
  });
});
