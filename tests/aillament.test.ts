import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ErrorPermis } from "../lib/auth/permisos";
import { filesPanell } from "../lib/db/panell";
import { sessionsDelTreball } from "../lib/db/registre-ia";
import { treballPerId } from "../lib/db/treballs";
import type { Centre, Treball, Usuari } from "../lib/db/tipus";
import { canviaFase, creaSegell, desaDeclaracio, desaSessio, ErrorValidacio, treballPropi, treballsPropis } from "../lib/serveis/alumne";
import { afegeixDocent, canviaRolsDocent, desaConfiguracio, estatDelCurs, fitxaDelTreball, panellDelTutor } from "../lib/serveis/docent";
import { actor, bd, creaCentre, creaTreball, creaUsuari, prepararBd, sessioDeProva, tancarBd } from "./bd";

/**
 * Aïllament entre centres i permisos per rol, contra una base de dades real.
 * Dos centres amb la mateixa forma; ningú d'un no ha de poder llegir ni
 * escriure res de l'altre, ni per identificador.
 */
let a: { centre: Centre; coord: Usuari; tutor: Usuari; altreTutor: Usuari; alumne: Usuari; company: Usuari; treball: Treball; treballCompany: Treball };
let b: { centre: Centre; coord: Usuari; tutor: Usuari; alumne: Usuari; treball: Treball };
let demo: { centre: Centre; coord: Usuari; tutor: Usuari; alumne: Usuari; treball: Treball };

beforeAll(async () => {
  await prepararBd();
  const ca = await creaCentre("Institut A", "a.invalid");
  const [coordA, tutorA, altreTutorA, alumneA, companyA] = await Promise.all([
    creaUsuari(ca, "Coord A", ["coordinacio"]), creaUsuari(ca, "Tutor A", ["tutor"]), creaUsuari(ca, "Altre Tutor A", ["tutor"]),
    creaUsuari(ca, "Alumne A", ["alumne"]), creaUsuari(ca, "Company A", ["alumne"]),
  ]);
  a = { centre: ca, coord: coordA!, tutor: tutorA!, altreTutor: altreTutorA!, alumne: alumneA!, company: companyA!, treball: await creaTreball(ca, alumneA!, tutorA!), treballCompany: await creaTreball(ca, companyA!, altreTutorA!) };

  const cb = await creaCentre("Institut B", "b.invalid");
  const [coordB, tutorB, alumneB] = await Promise.all([creaUsuari(cb, "Coord B", ["coordinacio"]), creaUsuari(cb, "Tutor B", ["tutor"]), creaUsuari(cb, "Alumne B", ["alumne"])]);
  b = { centre: cb, coord: coordB!, tutor: tutorB!, alumne: alumneB!, treball: await creaTreball(cb, alumneB!, tutorB!) };

  const cd = await creaCentre("Institut Demo", "demo.invalid", true);
  const [coordD, tutorD, alumneD] = await Promise.all([creaUsuari(cd, "Coord Demo", ["coordinacio"]), creaUsuari(cd, "Tutor Demo", ["tutor"]), creaUsuari(cd, "Alumne Demo", ["alumne"])]);
  demo = { centre: cd, coord: coordD!, tutor: tutorD!, alumne: alumneD!, treball: await creaTreball(cd, alumneD!, tutorD!) };
});

afterAll(tancarBd);

describe("aïllament entre centres", () => {
  it("un identificador d'un altre centre no retorna res", async () => {
    expect(await treballPerId(bd, a.centre.id, b.treball.id)).toBeNull();
    expect(await fitxaDelTreball(bd, actor(a.coord, a.centre), b.treball.id)).toBeNull();
    expect(await fitxaDelTreball(bd, actor(a.tutor, a.centre), b.treball.id)).toBeNull();
    expect(await fitxaDelTreball(bd, actor(a.alumne, a.centre), b.treball.id)).toBeNull();
  });

  it("el panell i l'estat del curs només porten treballs del propi centre", async () => {
    const panell = await filesPanell(bd, a.centre.id, a.centre.curs_actiu);
    expect(panell.map((f) => f.treball_id).sort()).toEqual([a.treball.id, a.treballCompany.id].sort());
    const estat = await estatDelCurs(bd, actor(b.coord, b.centre));
    expect(estat.files.map((f) => f.treball_id)).toEqual([b.treball.id]);
  });

  it("ningú no escriu en un treball d'un altre centre", async () => {
    await expect(desaSessio(bd, actor(a.alumne, a.centre), b.treball.id, sessioDeProva())).rejects.toBeInstanceOf(ErrorPermis);
    await expect(canviaFase(bd, actor(a.coord, a.centre), b.treball.id, "analisi")).rejects.toBeInstanceOf(ErrorPermis);
    expect(await sessionsDelTreball(bd, b.treball.id)).toHaveLength(0);
  });

  it("la coordinació no gestiona docents d'un altre centre", async () => {
    await expect(canviaRolsDocent(bd, actor(a.coord, a.centre), b.tutor.id, { tutor: false, coordinacio: true })).rejects.toBeInstanceOf(ErrorPermis);
    await expect(afegeixDocent(bd, actor(a.coord, a.centre), b.tutor.correu, "tutor")).rejects.toBeInstanceOf(ErrorValidacio);
    await expect(afegeixDocent(bd, actor(a.coord, a.centre), "algu@gmail.com", "tutor")).rejects.toBeInstanceOf(ErrorValidacio);
  });
});

describe("permisos dins del centre", () => {
  it("l'alumne veu el seu treball i no el d'un company", async () => {
    expect((await treballPropi(bd, actor(a.alumne, a.centre)))?.id).toBe(a.treball.id);
    expect(await fitxaDelTreball(bd, actor(a.alumne, a.centre), a.treball.id)).not.toBeNull();
    expect(await fitxaDelTreball(bd, actor(a.alumne, a.centre), a.treballCompany.id)).toBeNull();
    await expect(desaSessio(bd, actor(a.alumne, a.centre), a.treballCompany.id, sessioDeProva())).rejects.toBeInstanceOf(ErrorPermis);
  });

  it("el tutor veu els seus alumnes, no els d'un altre tutor, i no escriu al registre", async () => {
    expect((await panellDelTutor(bd, actor(a.tutor, a.centre))).map((f) => f.treball_id)).toEqual([a.treball.id]);
    expect(await fitxaDelTreball(bd, actor(a.tutor, a.centre), a.treballCompany.id)).toBeNull();
    await expect(desaSessio(bd, actor(a.tutor, a.centre), a.treball.id, sessioDeProva())).rejects.toBeInstanceOf(ErrorPermis);
  });

  it("un alumne o un tutor no entren a la part de coordinació", async () => {
    await expect(estatDelCurs(bd, actor(a.tutor, a.centre))).rejects.toBeInstanceOf(ErrorPermis);
    await expect(desaConfiguracio(bd, actor(a.alumne, a.centre), {})).rejects.toBeInstanceOf(ErrorPermis);
    await expect(panellDelTutor(bd, actor(a.alumne, a.centre))).rejects.toBeInstanceOf(ErrorPermis);
  });

  it("la coordinació fixa l'inici i el final del TR, i l'inici ha de ser abans", async () => {
    const qui = actor(a.coord, a.centre);
    const base = { curs_actiu: "2026-2027", idioma_defecte: "ca", termini_esborrat_mesos: 12, llindar_salt_paraules: 1000, llindar_salt_minuts: 15 };
    await expect(desaConfiguracio(bd, qui, { ...base, data_inici: "2027-03-01", data_lliurament: "2027-01-15" })).rejects.toBeInstanceOf(ErrorValidacio);
    await desaConfiguracio(bd, qui, { ...base, data_inici: "2026-09-20", data_lliurament: "2027-01-15" });
    const { rows } = await bd.query<{ inici: string; final: string }>(
      `SELECT to_char(data_inici, 'YYYY-MM-DD') AS inici, to_char(data_lliurament, 'YYYY-MM-DD') AS final FROM centres WHERE id = $1`, [a.centre.id]);
    expect(rows[0]).toEqual({ inici: "2026-09-20", final: "2027-01-15" });
  });

  it("queda registrat qui consulta la fitxa d'un alumne, sense noms ni contingut", async () => {
    await fitxaDelTreball(bd, actor(a.tutor, a.centre), a.treball.id, { registra: true });
    const { rows } = await bd.query<{ accio: string; objecte: string }>(`SELECT accio, objecte FROM registre_accions WHERE usuari_id = $1`, [a.tutor.id]);
    expect(rows).toEqual([{ accio: "veu_fitxa", objecte: `treball:${a.treball.id}` }]);
  });
});

describe("registre de sessions", () => {
  it("l'alumne desa una sessió vàlida i no una de futura o incompleta", async () => {
    const s = await desaSessio(bd, actor(a.alumne, a.centre), a.treball.id, sessioDeProva());
    expect(s).toMatchObject({ eina: "Gemini", nivell: 2, origen: "manual", avisos: [] });
    await expect(desaSessio(bd, actor(a.alumne, a.centre), a.treball.id, sessioDeProva({ data: "2999-01-01" }))).rejects.toBeInstanceOf(ErrorValidacio);
    await expect(desaSessio(bd, actor(a.alumne, a.centre), a.treball.id, sessioDeProva({ us: [] }))).rejects.toBeInstanceOf(ErrorValidacio);
    await expect(desaSessio(bd, actor(a.alumne, a.centre), a.treball.id, sessioDeProva({ nivell: 4 }))).rejects.toBeInstanceOf(ErrorValidacio);
  });

  it("els avisos d'A1 surten del segell del servidor: editar el formulari no els treu", async () => {
    const resum = "Resum de la sessió amb un text adreçat a la IA.";
    const segell = creaSegell(resum, ["El resum conté text adreçat a la IA."], true);
    const amb = await desaSessio(bd, actor(a.alumne, a.centre), a.treball.id, sessioDeProva({ resum_original: resum, segell }));
    expect(amb).toMatchObject({ origen: "resum", dades_personals: true, avisos: ["El resum conté text adreçat a la IA."] });
    // Un segell d'un altre resum no val: la sessió es desa com a manual.
    const altre = await desaSessio(bd, actor(a.alumne, a.centre), a.treball.id, sessioDeProva({ resum_original: "Un altre resum diferent.", segell }));
    expect(altre).toMatchObject({ origen: "manual", avisos: [] });
  });

  it("una sessió desada no es pot modificar", async () => {
    await expect(bd.query(`UPDATE sessions_ia SET nivell = 0 WHERE treball_id = $1`, [a.treball.id])).rejects.toThrow(/no es pot modificar/);
  });

  it("la declaració signada queda tancada", async () => {
    const qui = actor(a.alumne, a.centre);
    const complet = { eines: "Gemini", usos: "Nivell 1", propi: "Tot", verificacio: "Dues fonts", prompts: "«Què és…?»", reflexio: "He après" };
    await expect(desaDeclaracio(bd, qui, a.treball.id, { contingut: { eines: "Gemini" }, sense_dades_tercers: false, signar: true, nom_signatura: "Alumne A" })).rejects.toBeInstanceOf(ErrorValidacio);
    expect(await desaDeclaracio(bd, qui, a.treball.id, { contingut: { eines: "Gemini" }, sense_dades_tercers: false, signar: false, nom_signatura: "" })).toBe("desada");
    expect(await desaDeclaracio(bd, qui, a.treball.id, { contingut: complet, sense_dades_tercers: true, signar: true, nom_signatura: "Alumne A" })).toBe("signada");
    await expect(desaDeclaracio(bd, qui, a.treball.id, { contingut: { ...complet, eines: "Una altra" }, sense_dades_tercers: true, signar: false, nom_signatura: "" })).rejects.toBeInstanceOf(ErrorPermis);
  });
});

describe("diversos treballs per alumne", () => {
  let projecte: Treball;

  beforeAll(async () => {
    projecte = await creaTreball(a.centre, a.alumne, a.altreTutor, "altre");
  });

  it("l'alumne té el TR i el projecte, i obre el que tria (el TR si no en tria cap)", async () => {
    const qui = actor(a.alumne, a.centre);
    expect((await treballsPropis(bd, qui)).map((t) => t.tipus)).toEqual(["tr", "altre"]);
    expect((await treballPropi(bd, qui))?.id).toBe(a.treball.id);
    expect((await treballPropi(bd, qui, projecte.id))?.id).toBe(projecte.id);
    // Un identificador que no és seu no obre res d'un altre: torna al seu.
    expect((await treballPropi(bd, qui, a.treballCompany.id))?.id).toBe(a.treball.id);
  });

  it("cada treball només accepta les fases del seu tipus", async () => {
    const qui = actor(a.alumne, a.centre);
    await expect(canviaFase(bd, qui, projecte.id, "marc_teoric")).rejects.toBeInstanceOf(ErrorValidacio);
    await canviaFase(bd, qui, projecte.id, "cerca");
    expect((await treballPerId(bd, a.centre.id, projecte.id))?.fase).toBe("cerca");
    await expect(desaSessio(bd, qui, projecte.id, sessioDeProva({ fase: "treball_camp" }))).rejects.toBeInstanceOf(ErrorValidacio);
    await expect(desaSessio(bd, qui, a.treball.id, sessioDeProva({ fase: "presentacio" }))).rejects.toBeInstanceOf(ErrorValidacio);
    expect(await desaSessio(bd, qui, projecte.id, sessioDeProva({ fase: "redaccio" }))).toMatchObject({ fase: "redaccio" });
  });

  it("la coordinació no veu el projecte; el seu docent sí", async () => {
    expect(await fitxaDelTreball(bd, actor(a.coord, a.centre), projecte.id)).toBeNull();
    expect((await estatDelCurs(bd, actor(a.coord, a.centre))).files.map((f) => f.treball_id)).not.toContain(projecte.id);
    expect(await fitxaDelTreball(bd, actor(a.altreTutor, a.centre), projecte.id)).not.toBeNull();
    expect((await panellDelTutor(bd, actor(a.altreTutor, a.centre))).map((f) => f.treball_id).sort()).toEqual([a.treballCompany.id, projecte.id].sort());
    // El tutor del TR de l'alumne no veu el projecte d'un altre docent.
    expect(await fitxaDelTreball(bd, actor(a.tutor, a.centre), projecte.id)).toBeNull();
  });

  it("el TR és un per alumne i curs: la base de dades no n'accepta un segon", async () => {
    await expect(creaTreball(a.centre, a.alumne, a.tutor, "tr")).rejects.toThrow(/treballs_un_tr_per_curs/);
  });
});

describe("demo de només lectura", () => {
  it("es pot llegir", async () => {
    expect(await fitxaDelTreball(bd, actor(demo.alumne, demo.centre), demo.treball.id)).not.toBeNull();
    expect(await panellDelTutor(bd, actor(demo.tutor, demo.centre))).toHaveLength(1);
  });

  it("cap acció no hi escriu, ni cridant-la directament", async () => {
    const error = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ codi: "demo" });
    await error(desaSessio(bd, actor(demo.alumne, demo.centre), demo.treball.id, sessioDeProva()));
    await error(canviaFase(bd, actor(demo.alumne, demo.centre), demo.treball.id, "analisi"));
    await error(desaDeclaracio(bd, actor(demo.alumne, demo.centre), demo.treball.id, { contingut: {}, sense_dades_tercers: false, signar: false, nom_signatura: "" }));
    await error(desaConfiguracio(bd, actor(demo.coord, demo.centre), { curs_actiu: "2027-2028", data_lliurament: "", idioma_defecte: "es", termini_esborrat_mesos: 1, llindar_salt_paraules: 100, llindar_salt_minuts: 1 }));
    await error(canviaRolsDocent(bd, actor(demo.coord, demo.centre), demo.tutor.id, { tutor: true, coordinacio: true }));
    await error(afegeixDocent(bd, actor(demo.coord, demo.centre), "nou@demo.invalid", "tutor"));
    expect(await sessionsDelTreball(bd, demo.treball.id)).toHaveLength(0);
    // Ni tan sols queda rastre al registre d'accions.
    await fitxaDelTreball(bd, actor(demo.tutor, demo.centre), demo.treball.id, { registra: true });
    const { rows } = await bd.query(`SELECT 1 FROM registre_accions WHERE centre_id = $1`, [demo.centre.id]);
    expect(rows).toHaveLength(0);
  });
});
