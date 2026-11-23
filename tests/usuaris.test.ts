import ExcelJS from "exceljs";
import JSZip from "jszip";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { potGestionarUsuaris, type Actor } from "../lib/auth/permisos";
import { camiInicial } from "../lib/auth/sessio";
import { configFullUsuaris } from "../lib/db/full-usuaris";
import type { Centre, Usuari } from "../lib/db/tipus";
import { ErrorGoogle } from "../lib/google/api";
import type { ClientFull } from "../lib/google/compte-actes";
import { MIME_FULL_GOOGLE } from "../lib/google/drive";
import { canviaRolsDocent } from "../lib/serveis/docent";
import { aplicaFull, codiAvisFull, enllacaFull, llegeixFullDelCentre, revisaFull } from "../lib/serveis/usuaris";
import { ErrorFull, esSi, idFullDeEnllac, llegeixFull, type FullUsuaris } from "../lib/usuaris/full";
import { planifica, type EstatActual } from "../lib/usuaris/pla";
import { actor, bd, creaCentre, creaTreball, creaUsuari, prepararBd, tancarBd } from "./bd";

/**
 * Gestió d'usuaris des de la fulla del centre: què es llegeix, què canviaria i
 * què s'aplica. Res no surt a l'exterior: el Drive és simulat.
 */

const ID_FULL = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";

type FilaProf = (string | boolean | ExcelJS.CellHyperlinkValue | null)[];

/** Un Excel com el que exporta Google: capçaleres a la fila 1 (o després d'un títol). */
async function excel(o: { professorat?: FilaProf[]; alumnat?: string[][]; titol?: boolean; capcaleres?: string[]; senseProfessorat?: boolean } = {}): Promise<Uint8Array> {
  const llibre = new ExcelJS.Workbook();
  if (!o.senseProfessorat) {
    const p = llibre.addWorksheet("Professorat");
    if (o.titol) p.addRow(["Usuaris de Bitàcola"]);
    p.addRow(o.capcaleres ?? ["Correu", "Nom", "Departament", "Tutor/a", "Grup de tutoria", "Cap de departament", "Coordinació", "Direcció", "Admin Bitàcola", "Càrrec"]);
    for (const f of o.professorat ?? []) p.addRow(f);
  }
  if (o.alumnat) {
    const a = llibre.addWorksheet("Alumnat");
    a.addRow(["Correu", "Nom", "Grup"]);
    for (const f of o.alumnat) a.addRow(f);
  }
  llibre.addWorksheet("Com funciona").addRow(["Res a llegir aquí"]);
  return new Uint8Array(await llibre.xlsx.writeBuffer());
}

function driveFals(bytes: () => Promise<Uint8Array>, o: { mime?: string; error?: ErrorGoogle } = {}) {
  const demanats: string[] = [];
  const client: ClientFull = {
    async metadades(id) {
      demanats.push(`metadades:${id}`);
      if (o.error) throw o.error;
      return { id, nom: "Usuaris Bitàcola 2026-27", mime: o.mime ?? MIME_FULL_GOOGLE };
    },
    async baixa(id, mime) { demanats.push(`baixa:${id}:${mime}`); return bytes(); },
  };
  return { client, demanats };
}

describe("lectura de la fulla", () => {
  it("reconeix l'enllaç de la fulla i l'identificador sol", () => {
    expect(idFullDeEnllac(`https://docs.google.com/spreadsheets/d/${ID_FULL}/edit#gid=0`)).toBe(ID_FULL);
    expect(idFullDeEnllac(`https://drive.google.com/file/d/${ID_FULL}/view?usp=sharing`)).toBe(ID_FULL);
    expect(idFullDeEnllac(`https://drive.google.com/open?id=${ID_FULL}`)).toBe(ID_FULL);
    expect(idFullDeEnllac(`  ${ID_FULL} `)).toBe(ID_FULL);
    expect(idFullDeEnllac("https://example.com/no")).toBeNull();
    expect(idFullDeEnllac("")).toBeNull();
  });

  it("«Sí» es pot escriure de moltes maneres, i una casella marcada també val", () => {
    for (const v of ["Sí", "si", " SI ", "x", "X", "yes", "1", true, 1, "✓"]) expect(esSi(v), String(v)).toBe(true);
    for (const v of ["", "No", "no", "0", false, 0, null, undefined, "potser"]) expect(esSi(v), String(v)).toBe(false);
  });

  it("llegeix el professorat i l'alumnat, amb enllaços, títols i capçaleres en castellà", async () => {
    const full = await llegeixFull(await excel({
      titol: true,
      capcaleres: ["Correo", "Nombre", "Departamento", "Tutor", "Grupo", "Jefe de departamento", "Coordinación", "Dirección", "Admin"],
      professorat: [
        [{ text: "ANNA@centre.cat", hyperlink: "mailto:anna@centre.cat" }, "Anna Puig", "Matemàtiques", "Sí", "2ESOA", "x", null, null, null],
        ["dir@centre.cat", "Directora", "Tecnologia", null, null, null, null, true, "Sí"],
        [null, "Sense Correu", "Idiomes", null, null, "Sí", null, null, null],
        [null, null, null, null, null, null, null, null, null],
      ],
      alumnat: [["laia@centre.cat", "Laia", "1BT-A"], ["", "", ""]],
    }));
    expect(full.professorat).toEqual([
      { fila: 3, correu: "anna@centre.cat", nom: "Anna Puig", departament: "Matemàtiques", tutor: true, cap: true, coordinacio: false, direccio: false, admin: false },
      { fila: 4, correu: "dir@centre.cat", nom: "Directora", departament: "Tecnologia", tutor: false, cap: false, coordinacio: false, direccio: true, admin: true },
      { fila: 5, correu: "", nom: "Sense Correu", departament: "Idiomes", tutor: false, cap: true, coordinacio: false, direccio: false, admin: false },
    ]);
    expect(full.alumnat).toEqual([{ fila: 2, correu: "laia@centre.cat", nom: "Laia", grup: "1BT-A" }]);
  });

  it("llegeix l'Excel encara que porti comentaris desats d'una manera que la llibreria no entén", async () => {
    const zip = await JSZip.loadAsync(await excel({ professorat: [["anna@centre.cat", "Anna", null, null, null, null, null, null, null]] }));
    // Com ho desa openpyxl: rutes absolutes cap al comentari i el dibuix.
    zip.file("xl/worksheets/_rels/sheet1.xml.rels", `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
      + `<Relationship Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="/xl/comments/comment1.xml" Id="comments"/>`
      + `<Relationship Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/vmlDrawing" Target="/xl/drawings/commentsDrawing1.vml" Id="anysvml"/></Relationships>`);
    zip.file("xl/comments/comment1.xml", `<?xml version="1.0"?><comments xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><authors><author>X</author></authors><commentList/></comments>`);
    const bytes = await zip.generateAsync({ type: "uint8array" });
    expect((await llegeixFull(bytes)).professorat.map((f) => f.correu)).toEqual(["anna@centre.cat"]);
  });

  it("sense pestanya de professorat, sense columnes o amb un fitxer que no és Excel, ho diu", async () => {
    await expect(llegeixFull(await excel({ senseProfessorat: true }))).rejects.toMatchObject({ codi: "sense_professorat" });
    await expect(llegeixFull(await excel({ capcaleres: ["Nom", "Departament"] }))).rejects.toMatchObject({ codi: "sense_columnes" });
    await expect(llegeixFull(new TextEncoder().encode("no sóc un excel"))).rejects.toBeInstanceOf(ErrorFull);
    expect(codiAvisFull(new ErrorFull("sense_columnes"))).toBe("full_sense_columnes");
  });
});

describe("què canviaria (pla)", () => {
  const prof = (correu: string, o: Partial<FullUsuaris["professorat"][number]> = {}) => ({
    fila: 2, correu, nom: correu.split("@")[0]!, departament: "", tutor: false, cap: false, coordinacio: false, direccio: false, admin: false, ...o,
  });
  const estat = (o: Partial<EstatActual> = {}): EstatActual => ({
    domini: "centre.cat", actorId: 1, usuaris: [], ambAlumnes: [], correusFixos: [], altresCentres: [], organs: [], membres: [], ...o,
  });

  it("dona d'alta el professorat nou amb els rols marcats; la direcció entra com a coordinació", () => {
    const pla = planifica({ professorat: [prof("a@centre.cat", { tutor: true }), prof("d@centre.cat", { direccio: true, admin: true })], alumnat: [] }, estat());
    expect(pla.altes).toEqual([
      { correu: "a@centre.cat", nom: "a", rols: ["docent", "tutor"] },
      { correu: "d@centre.cat", nom: "d", rols: ["docent", "coordinacio", "admin"] },
    ]);
  });

  it("filtra correus buits, d'un altre domini, d'un altre centre i repetits", () => {
    const pla = planifica({
      professorat: [prof(""), prof("x@gmail.com"), prof("y@centre.cat"), prof("z@centre.cat"), prof("z@centre.cat"), prof("malament")],
      alumnat: [],
    }, estat({ altresCentres: ["y@centre.cat"] }));
    expect(pla.altes.map((a) => a.correu)).toEqual(["z@centre.cat"]);
    expect(pla.avisos.map((a) => a.motiu)).toEqual(["sense_correu", "fora_domini", "altre_centre", "repetit", "correu_invalid"]);
  });

  it("canvia rols, dona de baixa qui ja no hi és i torna a activar qui hi torna", () => {
    const pla = planifica({ professorat: [prof("canvi@centre.cat", { coordinacio: true }), prof("torna@centre.cat")], alumnat: [] }, estat({
      usuaris: [
        { id: 1, correu: "jo@centre.cat", nom: "Jo", rols: ["docent", "coordinacio"], actiu: true },
        { id: 2, correu: "canvi@centre.cat", nom: "Canvi", rols: ["alumne", "tutor"], actiu: true },
        { id: 3, correu: "torna@centre.cat", nom: "Torna", rols: ["docent"], actiu: false },
        { id: 4, correu: "marxa@centre.cat", nom: "Marxa", rols: ["docent", "tutor"], actiu: true },
        { id: 5, correu: "alumna@centre.cat", nom: "Alumna", rols: ["alumne"], actiu: true },
      ],
    }));
    expect(pla.canvisRols).toEqual([{ usuari_id: 2, correu: "canvi@centre.cat", nom: "canvi", abans: ["alumne", "tutor"], despres: ["docent", "coordinacio"] }]);
    expect(pla.reactivacions).toEqual([{ usuari_id: 3, correu: "torna@centre.cat", nom: "torna", rols: ["docent"] }]);
    // Ni qui aplica la fulla ni l'alumnat es donen de baixa.
    expect(pla.baixes.map((b) => b.usuari_id)).toEqual([4]);
    expect(pla.avisos).toEqual([{ full: "professorat", fila: 0, correu: "jo@centre.cat", nom: "Jo", motiu: "tu_mateix" }]);
  });

  it("qui aplica la fulla no es treu la gestió; el tutor amb alumnes no perd el rol; els correus fixos no es toquen", () => {
    const pla = planifica({ professorat: [prof("jo@centre.cat"), prof("tutor@centre.cat")], alumnat: [] }, estat({
      usuaris: [
        { id: 1, correu: "jo@centre.cat", nom: "Jo", rols: ["docent", "coordinacio"], actiu: true },
        { id: 2, correu: "tutor@centre.cat", nom: "Tutor", rols: ["tutor"], actiu: true },
        { id: 3, correu: "servidor@centre.cat", nom: "Servidor", rols: ["coordinacio"], actiu: true },
      ],
      ambAlumnes: [2],
      correusFixos: ["servidor@centre.cat"],
    }));
    expect(pla.canvisRols).toEqual([{ usuari_id: 2, correu: "tutor@centre.cat", nom: "tutor", abans: ["tutor"], despres: ["docent", "tutor"] }]);
    expect(pla.baixes).toEqual([]);
    expect(pla.avisos.map((a) => [a.correu, a.motiu])).toEqual([["jo@centre.cat", "tu_mateix"], ["tutor@centre.cat", "conserva_tutor"]]);
  });

  it("els departaments són òrgans d'actes: es creen, i els membres i el cap són els de la fulla", () => {
    const pla = planifica({
      professorat: [
        prof("cap@centre.cat", { departament: "Matemàtiques", cap: true }),
        prof("nou@centre.cat", { departament: "matemàtiques" }),
        prof("fis@centre.cat", { departament: "Física  i Química" }),
      ],
      alumnat: [],
    }, estat({
      usuaris: [
        { id: 2, correu: "cap@centre.cat", nom: "Cap", rols: ["docent"], actiu: true },
        { id: 3, correu: "vell@centre.cat", nom: "Vell", rols: ["docent"], actiu: true },
      ],
      organs: [{ id: 10, nom: "Matemàtiques", tipus: "departament" }, { id: 11, nom: "Claustre", tipus: "altre" }],
      membres: [{ organ_id: 10, usuari_id: 2, rol: "membre" }, { organ_id: 10, usuari_id: 3, rol: "cap" }, { organ_id: 11, usuari_id: 3, rol: "membre" }],
    }));
    expect(pla.departamentsNous).toEqual(["Física i Química"]);
    expect(pla.membresNous).toEqual([
      { departament: "Matemàtiques", correu: "nou@centre.cat", nom: "nou", cap: false },
      { departament: "Física i Química", correu: "fis@centre.cat", nom: "fis", cap: false },
    ]);
    expect(pla.membresCanvi).toEqual([{ departament: "Matemàtiques", correu: "cap@centre.cat", nom: "cap", cap: true }]);
    // Surt de Matemàtiques; el Claustre (que no és a la fulla) no es toca.
    expect(pla.membresFora).toEqual([{ departament: "Matemàtiques", correu: "vell@centre.cat", nom: "Vell", cap: true, usuari_id: 3, organ_id: 10 }]);
  });

  it("l'alumnat només s'afegeix, i qui surt al professorat compta com a professorat", () => {
    const pla = planifica({
      professorat: [prof("profe@centre.cat")],
      alumnat: [
        { fila: 2, correu: "nova@centre.cat", nom: "Nova", grup: "1A" },
        { fila: 3, correu: "ja@centre.cat", nom: "Ja", grup: "1A" },
        { fila: 4, correu: "profe@centre.cat", nom: "Profe", grup: "" },
      ],
    }, estat({ usuaris: [{ id: 2, correu: "ja@centre.cat", nom: "Ja", rols: ["alumne"], actiu: true }, { id: 3, correu: "fora@centre.cat", nom: "Fora", rols: ["alumne"], actiu: true }] }));
    expect(pla.alumnesNous).toEqual([{ correu: "nova@centre.cat", nom: "Nova" }]);
    expect(pla.baixes).toEqual([]);
    expect(pla.avisos.map((a) => [a.full, a.motiu])).toEqual([["alumnat", "tambe_professorat"]]);
  });
});

describe("fulla del centre a la base de dades", () => {
  let centre: Centre;
  let demo: Centre;
  let coord: Usuari;
  let admin: Usuari;
  let tutor: Usuari;
  let marxa: Usuari;
  let alumne: Usuari;

  beforeAll(async () => {
    await prepararBd();
    centre = await creaCentre("Escola", "escola.cat");
    demo = await creaCentre("Demo", "demo.cat", true);
    coord = await creaUsuari(centre, "Coord", ["docent", "coordinacio"]);
    admin = await creaUsuari(centre, "Admin", ["docent", "admin"]);
    tutor = await creaUsuari(centre, "Tutor", ["tutor"]);
    marxa = await creaUsuari(centre, "Marxa", ["docent"]);
    alumne = await creaUsuari(centre, "Alumne", ["alumne"]);
    await creaTreball(centre, alumne, tutor);
  });
  afterAll(tancarBd);

  const qui = (u: Usuari, rols: Actor["usuari"]["rols"] = u.rols): Actor => ({ usuari: { id: u.id, centre_id: u.centre_id, rols }, centre: { id: centre.id, es_demo: false } });

  it("gestionen els usuaris la coordinació i l'admin, i l'admin entra directament a «Usuaris»", () => {
    expect(potGestionarUsuaris(qui(coord))).toBe(true);
    expect(potGestionarUsuaris(qui(admin))).toBe(true);
    expect(potGestionarUsuaris(qui(tutor))).toBe(false);
    expect(potGestionarUsuaris(qui(alumne))).toBe(false);
    expect(camiInicial(["admin"])).toBe("/coordinacio/usuaris");
    expect(camiInicial(["docent", "admin"])).toBe("/actes");
  });

  it("enllaçar comprova l'enllaç, que el compte de Bitàcola veu el fitxer i que és una fulla de càlcul", async () => {
    const bo = driveFals(() => excel());
    await expect(enllacaFull(bd, actor(coord, centre), "no és un enllaç", bo.client)).rejects.toMatchObject({ camps: ["enllac"] });
    await expect(enllacaFull(bd, actor(coord, centre), ID_FULL, driveFals(() => excel(), { mime: "application/pdf" }).client)).rejects.toMatchObject({ camps: ["format"] });
    const sensePermis = driveFals(() => excel(), { error: new ErrorGoogle("permis", 403) });
    const e = await enllacaFull(bd, actor(coord, centre), ID_FULL, sensePermis.client).catch((x: unknown) => x);
    expect(codiAvisFull(e)).toBe("full_sense_acces");
    await expect(enllacaFull(bd, actor(tutor, centre), ID_FULL, bo.client)).rejects.toMatchObject({ codi: "permis" });
    await expect(enllacaFull(bd, actor(await creaUsuari(demo, "Coord Demo", ["coordinacio"]), demo), ID_FULL, bo.client)).rejects.toMatchObject({ codi: "demo" });

    await enllacaFull(bd, actor(admin, centre), `https://docs.google.com/spreadsheets/d/${ID_FULL}/edit`, bo.client);
    expect(await configFullUsuaris(bd, centre.id)).toMatchObject({ id: ID_FULL, nom: "Usuaris Bitàcola 2026-27", sincronitzat_a: null });
  });

  it("revisar no toca res; aplicar fa els canvis revisats, i només aquests", async () => {
    const bytes = () => excel({
      professorat: [
        [coord.correu, "Coord", "Matemàtiques", null, null, "Sí", "Sí", null, null],
        [admin.correu, "Admin", null, null, null, null, null, null, "Sí"],
        [tutor.correu, "Tutor", "Matemàtiques", null, null, null, null, null, null],
        ["nova@escola.cat", "Nova Docent", "Idiomes", "Sí", "1ESOA", "Sí", null, null, null],
        ["dir@escola.cat", "Directora", null, null, null, null, null, "Sí", null],
        ["algu@gmail.com", "De Fora", null, null, null, null, null, null, null],
      ],
      alumnat: [["alumna.nova@escola.cat", "Alumna Nova", "1BT-A"]],
    });
    const { client } = driveFals(bytes);
    const full = await llegeixFullDelCentre(bd, actor(coord, centre), client);
    const r = await revisaFull(bd, actor(coord, centre), full);

    expect(r.pla.altes).toEqual([
      { correu: "nova@escola.cat", nom: "Nova Docent", rols: ["docent", "tutor"] },
      { correu: "dir@escola.cat", nom: "Directora", rols: ["docent", "coordinacio"] },
    ]);
    // El tutor té un TR aquest curs: conserva el rol encara que la fulla no el marqui.
    expect(r.pla.canvisRols).toEqual([{ usuari_id: tutor.id, correu: tutor.correu, nom: "Tutor", abans: ["tutor"], despres: ["docent", "tutor"] }]);
    expect(r.pla.baixes.map((b) => b.usuari_id)).toEqual([marxa.id]);
    expect(r.pla.departamentsNous).toEqual(["Matemàtiques", "Idiomes"]);
    expect(r.pla.alumnesNous).toEqual([{ correu: "alumna.nova@escola.cat", nom: "Alumna Nova" }]);
    expect(r.pla.avisos.map((a) => a.motiu)).toEqual(["conserva_tutor", "fora_domini"]);
    expect((await bd.query(`SELECT count(*)::int AS n FROM usuaris WHERE correu = 'nova@escola.cat'`)).rows[0].n).toBe(0);

    // Una empremta d'una altra revisió no s'aplica.
    await expect(aplicaFull(bd, actor(coord, centre), full, "una-altra")).rejects.toMatchObject({ camps: ["canviat"] });
    // L'alumnat i el professorat sense gestió no poden aplicar res.
    await expect(aplicaFull(bd, actor(tutor, centre), full, r.empremta)).rejects.toMatchObject({ codi: "permis" });

    await aplicaFull(bd, actor(coord, centre), full, r.empremta);
    const usuaris = new Map((await bd.query<{ correu: string; rols: string[]; actiu: boolean; nom: string }>(
      `SELECT correu, rols, actiu, nom FROM usuaris WHERE centre_id = $1`, [centre.id])).rows.map((u) => [u.correu, u]));
    expect(usuaris.get("nova@escola.cat")).toMatchObject({ rols: ["docent", "tutor"], actiu: true, nom: "Nova Docent" });
    expect(usuaris.get("dir@escola.cat")).toMatchObject({ rols: ["docent", "coordinacio"], actiu: true });
    expect(usuaris.get(tutor.correu)).toMatchObject({ rols: ["docent", "tutor"] });
    expect(usuaris.get(marxa.correu)).toMatchObject({ actiu: false, rols: ["docent"] });
    expect(usuaris.get("alumna.nova@escola.cat")).toMatchObject({ rols: ["alumne"] });
    expect(usuaris.has("algu@gmail.com")).toBe(false);

    const membres = (await bd.query<{ organ: string; correu: string; rol: string }>(
      `SELECT o.nom AS organ, u.correu, m.rol FROM membres_organ m JOIN organs o ON o.id = m.organ_id JOIN usuaris u ON u.id = m.usuari_id
       WHERE m.centre_id = $1 ORDER BY o.nom, u.correu`, [centre.id])).rows;
    expect(membres).toEqual([
      { organ: "Idiomes", correu: "nova@escola.cat", rol: "cap" },
      { organ: "Matemàtiques", correu: coord.correu, rol: "cap" },
      { organ: "Matemàtiques", correu: tutor.correu, rol: "membre" },
    ]);
    expect((await configFullUsuaris(bd, centre.id)).sincronitzat_a).not.toBeNull();

    // Tornar a revisar la mateixa fulla: tot al dia.
    const altra = await revisaFull(bd, actor(coord, centre), full);
    expect(altra.canvis).toBe(0);
  });

  it("canviar els rols a mà manté l'admin", async () => {
    await canviaRolsDocent(bd, actor(coord, centre), admin.id, { docent: true, tutor: true, coordinacio: false });
    const { rows } = await bd.query<{ rols: string[] }>(`SELECT rols FROM usuaris WHERE id = $1`, [admin.id]);
    expect(rows[0]!.rols.sort()).toEqual(["admin", "docent", "tutor"]);
    // L'admin es pot canviar els seus rols sense ser de la coordinació: no es queda sense gestió.
    await canviaRolsDocent(bd, actor({ ...admin, rols: ["docent", "admin"] }, centre), admin.id, { docent: true, tutor: false, coordinacio: false });
  });
});
