import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ErrorPermis } from "../lib/auth/permisos";
import { conteTotes, esDelDia, fragment, interpretaConsulta, normalitza } from "../lib/cerca/text";
import { creaOrgan, creaReunio, desaActa, desaMembre, publicaActa } from "../lib/db/actes";
import type { Centre, Usuari } from "../lib/db/tipus";
import { assegurarGrupTutoria, creaEntrevista, substitueixAlumnes } from "../lib/db/tutoria";
import { cerca, filtreAGaleta, filtreDeGaleta, llegeixFiltre, type FiltreCerca } from "../lib/serveis/cerca";
import { actor, bd, creaCentre, creaUsuari, prepararBd, tancarBd } from "./bd";

/**
 * Cercador: ningú no troba res que no pugui veure ja a les seves pantalles.
 * L'alumnat, només el seu tutor d'aquest curs; les actes, només els membres de
 * l'òrgan (i les no publicades, només qui les redacta i la coordinació).
 */

let centre: Centre;
let altre: Centre;
let coord: Usuari;
let capMates: Usuari;
let membreMates: Usuari;
let docentLlengua: Usuari;
let tutora: Usuari;
let altreTutor: Usuari;
let alumna: Usuari;
let alumne2: Usuari;
let publicadaId: number;
let desadaId: number;

const filtre = (q: string, canvis: Partial<FiltreCerca> = {}): FiltreCerca => ({ q, tipus: "tot", des: null, fins: null, ...canvis });

async function reunio(organId: number, usuariId: number, data: string, ordre: string[]): Promise<number> {
  return creaReunio(bd, centre.id, usuariId, {
    organ_id: organId, curs: centre.curs_actiu, data, hora_inici: "15:30", hora_fi: "16:30", lloc: "Sala de professors", modalitat: "presencial", tipus: "ordinaria",
    ordre_dia: ordre, comentaris: "",
  });
}

async function ambActa(id: number, acord: string): Promise<void> {
  await desaActa(bd, centre.id, id, {
    ordre_dia: ["Calendari de proves"], num_presents: 5, num_excusats: 1, num_absents: 0,
    resum: { resum_executiu: "Es revisa el calendari del trimestre.", temes_principals: ["Calendari"], acords: [{ text: acord, tipus: "acord" }], tasques_pendents: [] },
    ia_revisio: false, ia_resum: false, drive_fitxer_id: `fitxer-${id}`, drive_url: `https://drive.google.com/file/d/fitxer-${id}/view`,
  });
}

beforeAll(async () => {
  await prepararBd();
  centre = await creaCentre("Institut Cerca", "cerca.invalid");
  altre = await creaCentre("Un altre institut", "altre-cerca.invalid");
  coord = await creaUsuari(centre, "Coordinadora Cerca", ["coordinacio"]);
  capMates = await creaUsuari(centre, "Cap Matematiques", ["docent"]);
  membreMates = await creaUsuari(centre, "Membre Matematiques", ["docent"]);
  docentLlengua = await creaUsuari(centre, "Docent Llengua", ["docent"]);
  tutora = await creaUsuari(centre, "Tutora Primer", ["tutor"]);
  altreTutor = await creaUsuari(centre, "Tutor Segon", ["tutor"]);
  alumna = await creaUsuari(centre, "Núria Garriga Pons", ["alumne"]);
  alumne2 = await creaUsuari(centre, "Pol Ferrater Bosch", ["alumne"]);

  const mates = await creaOrgan(bd, centre.id, { nom: "Matemàtiques", tipus: "departament", drive_carpeta_id: null });
  const llengua = await creaOrgan(bd, centre.id, { nom: "Llengua Catalana", tipus: "departament", drive_carpeta_id: null });
  await desaMembre(bd, centre.id, mates.id, capMates.id, "cap");
  await desaMembre(bd, centre.id, mates.id, membreMates.id, "membre");
  await desaMembre(bd, centre.id, llengua.id, docentLlengua.id, "membre");

  publicadaId = await reunio(mates.id, capMates.id, "2026-11-12", ["Calendari de proves"]);
  await ambActa(publicadaId, "S'aprova l'excursió al museu de la ciència.");
  await publicaActa(bd, centre.id, publicadaId);
  desadaId = await reunio(mates.id, capMates.id, "2026-11-19", ["Olimpíada matemàtica"]);
  await ambActa(desadaId, "Es proposa participar a l'olimpíada.");
  await reunio(mates.id, capMates.id, "2026-12-03", ["Preparació de l'avaluació"]);

  const grup = await assegurarGrupTutoria(bd, centre.id, { tutor_id: tutora.id, nom: "1r ESO A", curs: centre.curs_actiu, etapa: "eso", classroom_curs_id: "c-1" });
  await substitueixAlumnes(bd, centre.id, grup.id, [alumna.id]);
  const grup2 = await assegurarGrupTutoria(bd, centre.id, { tutor_id: altreTutor.id, nom: "2n ESO B", curs: centre.curs_actiu, etapa: "eso", classroom_curs_id: "c-2" });
  await substitueixAlumnes(bd, centre.id, grup2.id, [alumne2.id]);
  await creaEntrevista(bd, centre.id, {
    grup_id: grup.id, alumne_id: alumna.id, tutor_id: tutora.id, curs: centre.curs_actiu, etapa: "eso", data: "2026-11-20", canal: "entrevista",
    interlocutors: ["mare"], motius: ["seguiment"], acords: ["seguiment"], acords_lliures: false, ia_redaccio: false,
  });
});

afterAll(tancarBd);

describe("com s'entén el que s'escriu", () => {
  it("no fa cas d'accents, majúscules ni de la ela geminada", () => {
    expect(normalitza("Núria GARRIGA")).toBe("nuria garriga");
    expect(normalitza("col·legi")).toBe("collegi");
    expect(conteTotes("S'aprova l'excursió al museu", ["excursio", "museu"])).toBe(true);
    expect(conteTotes("S'aprova l'excursió al museu", ["excursio", "teatre"])).toBe(false);
  });

  it("llegeix una data escrita i la treu de les paraules", () => {
    expect(interpretaConsulta("acta 12/11/2026")).toEqual({ paraules: ["acta"], dia: { any: 2026, mes: 11, dia: 12 } });
    expect(interpretaConsulta("2026-11-12").dia).toEqual({ any: 2026, mes: 11, dia: 12 });
    expect(interpretaConsulta("12/11").dia).toEqual({ any: null, mes: 11, dia: 12 });
    expect(interpretaConsulta("45/99").dia).toBeNull();
    expect(esDelDia("2026-11-12", { any: null, mes: 11, dia: 12 })).toBe(true);
    expect(esDelDia("2026-11-13", { any: 2026, mes: 11, dia: 12 })).toBe(false);
  });

  it("ensenya el tros on surt la paraula", () => {
    expect(fragment(["Calendari", "S'aprova l'excursió al museu."], ["excursio"])).toBe("S'aprova l'excursió al museu.");
    expect(fragment(["Calendari"], [])).toBeNull();
  });

  it("descarta el que no és vàlid al formulari", () => {
    expect(llegeixFiltre({ q: "  hola  ", tipus: "secret", des: "2026-02-31", fins: "2026-11-30" })).toEqual({ q: "hola", tipus: "tot", des: null, fins: "2026-11-30" });
    expect(llegeixFiltre({ q: ["a", "b"], tipus: 3 })).toEqual({ q: "", tipus: "tot", des: null, fins: null });
  });

  it("la cerca es recorda en una galeta i una galeta estranya no trenca res", () => {
    const f = filtre("Núria «garriga»", { tipus: "alumnes", des: "2026-11-01" });
    expect(filtreDeGaleta(filtreAGaleta(f))).toEqual(f);
    for (const dolenta of [undefined, "", "no és json", "[1,2]", "null", "{\"q\":5,\"tipus\":\"secret\"}"]) {
      expect(filtreDeGaleta(dolenta)).toEqual(filtre(""));
    }
  });
});

describe("actes: només les dels propis òrgans", () => {
  it("un membre troba l'acord de l'acta publicada del seu departament, amb el tros on surt", async () => {
    const r = await cerca(bd, actor(membreMates, centre), filtre("excursio"));
    expect(r.actes.map((x) => x.reunio.id)).toEqual([publicadaId]);
    expect(r.actes[0]!.fragment).toContain("excursió");
  });

  it("un docent d'un altre departament no la troba", async () => {
    const r = await cerca(bd, actor(docentLlengua, centre), filtre("excursio"));
    expect(r.actes).toEqual([]);
    expect((await cerca(bd, actor(docentLlengua, centre), filtre("matematiques"))).actes).toEqual([]);
  });

  it("l'acta desada i encara no publicada només la troben qui la redacta i la coordinació", async () => {
    expect((await cerca(bd, actor(membreMates, centre), filtre("olimpiada"))).actes).toEqual([]);
    expect((await cerca(bd, actor(capMates, centre), filtre("olimpiada"))).actes.map((x) => x.reunio.id)).toEqual([desadaId]);
    expect((await cerca(bd, actor(coord, centre), filtre("olimpiada"))).actes.map((x) => x.reunio.id)).toEqual([desadaId]);
  });

  it("es pot buscar per dia o per període, sense cap paraula", async () => {
    expect((await cerca(bd, actor(membreMates, centre), filtre("12/11/2026"))).actes.map((x) => x.reunio.id)).toEqual([publicadaId]);
    const desembre = await cerca(bd, actor(membreMates, centre), filtre("", { des: "2026-12-01", fins: "2026-12-31" }));
    expect(desembre.actes.map((x) => x.reunio.data)).toEqual(["2026-12-03"]);
  });

  it("res no surt del centre", async () => {
    const forastera = await creaUsuari(altre, "Coordinadora Forastera", ["coordinacio"]);
    const r = await cerca(bd, actor(forastera, altre), filtre("excursio"));
    expect(r.actes).toEqual([]);
  });
});

describe("alumnat: només el seu tutor d'aquest curs", () => {
  it("la tutora troba la seva alumna sense escriure els accents, i les seves entrevistes", async () => {
    const r = await cerca(bd, actor(tutora, centre), filtre("nuria"));
    expect(r.alumnes.map((x) => x.alumne_id)).toEqual([alumna.id]);
    expect(r.alumnes[0]!.grup_nom).toBe("1r ESO A");
    expect(r.entrevistes.map((e) => [e.alumne_id, e.data, e.canal])).toEqual([[alumna.id, "2026-11-20", "entrevista"]]);
  });

  it("un altre tutor no la troba, ni tampoc les seves entrevistes per data", async () => {
    const r = await cerca(bd, actor(altreTutor, centre), filtre("nuria"));
    expect(r.alumnes).toEqual([]);
    expect(r.entrevistes).toEqual([]);
    expect((await cerca(bd, actor(altreTutor, centre), filtre("20/11/2026"))).entrevistes).toEqual([]);
  });

  it("ni un docent ni la coordinació no troben alumnat", async () => {
    for (const u of [membreMates, coord]) {
      const r = await cerca(bd, actor(u, centre), filtre("garriga"));
      expect(r.esTutor).toBe(false);
      expect(r.alumnes).toEqual([]);
      expect(r.entrevistes).toEqual([]);
    }
  });

  it("la tutora veu les entrevistes d'un dia sense escriure cap nom", async () => {
    const r = await cerca(bd, actor(tutora, centre), filtre("20/11/2026"));
    expect(r.alumnes).toEqual([]);
    expect(r.entrevistes.map((e) => e.alumne_id)).toEqual([alumna.id]);
  });
});

describe("límits", () => {
  it("sense res escrit no es busca", async () => {
    const r = await cerca(bd, actor(coord, centre), filtre("  "));
    expect(r.buida).toBe(true);
    expect(r.actes).toEqual([]);
  });

  it("l'alumnat no hi entra", async () => {
    await expect(cerca(bd, actor(alumna, centre), filtre("excursio"))).rejects.toBeInstanceOf(ErrorPermis);
  });
});
