import JSZip from "jszip";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { potPortarGrupTutoria, type Actor } from "../lib/auth/permisos";
import { esborrarCurs } from "../lib/db/esborrat";
import type { Centre, Usuari } from "../lib/db/tipus";
import { afegeixBlocFml02, fml02Bloc, fml02Nou, type BlocFml02 } from "../lib/exporta/fml02-docx";
import { ErrorGoogle } from "../lib/google/api";
import type { ClientDriveActes } from "../lib/google/compte-actes";
import type { PeticioIa, ProveidorIa } from "../lib/ia/proveidor";
import { redactaTutoria } from "../lib/ia/servei";
import {
  agregatTutoria, canviaCarpetaTutoria, contextAlumne, desaEntrevista, importaGrupTutoria, panellTutoria, preparaEntrevista,
  type EntradaEntrevista, type EntrevistaPreparada,
} from "../lib/serveis/tutoria";
import { nomCarpetaAlumne } from "../lib/tutoria/domini";
import { actor, bd, creaCentre, creaUsuari, prepararBd, tancarBd } from "./bd";

/**
 * Acció tutorial: només el tutor del grup veu i registra; a Bitàcola no queda
 * cap text de l'entrevista; el document FML_02 és acumulatiu; la coordinació
 * només veu xifres per etapa i a partir d'un mínim de grups.
 */

const AVUI = "2026-11-22";
let centre: Centre;
let demo: Centre;
let tutora: Usuari;
let altreTutor: Usuari;
let coord: Usuari;
let grupId: number;
let alumneId: number;

const qui = (id: number, centreId: number, rols: Actor["usuari"]["rols"]): Actor => ({ usuari: { id, centre_id: centreId, rols }, centre: { id: centreId, es_demo: false } });

const llistaClassroom = (domini: string) => async () => [
  { userId: "1", nom: "Laia Martí Roca", correu: `laia.marti@${domini}` },
  { userId: "2", nom: "Pol Serra Vidal", correu: `pol.serra@${domini}` },
  { userId: "3", nom: "Convidat Extern", correu: "algu@gmail.com" },
];

/** Drive simulat amb memòria: guarda el que s'hi desa i ho torna en baixar-ho. */
function driveFals() {
  const fitxers = new Map<string, Uint8Array>();
  const crides: string[] = [];
  let n = 0;
  const client: ClientDriveActes = {
    async carpeta(id) { crides.push(`carpeta:${id}`); return { id, nom: "Tutoria", potEscriure: true }; },
    async subcarpeta(pare, nom) { crides.push(`subcarpeta:${pare}/${nom}`); return "carpeta-alumne"; },
    async desa(x) {
      const id = x.fitxerId ?? `fitxer-${++n}`;
      crides.push(`desa:${id}:${x.fitxerId ? "actualitza" : "nou"}`);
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

const bloc = (p: EntrevistaPreparada): BlocFml02 => ({
  idioma: "ca", data: p.dades.data, canal: p.dades.canal, interlocutors: p.dades.interlocutors, motius: p.dades.motius, informacio: p.dades.informacio,
  acords: p.dades.acords, acordsLliures: p.dades.acords_lliures, grup: p.grup.nom, tutor: p.tutor, iaRedaccio: p.dades.ia_redaccio,
});
const fml02 = {
  nou: (p: EntrevistaPreparada) => fml02Nou({ idioma: "ca", centre: "Institut Tutoria", alumne: p.alumne.nom }, bloc(p)),
  afegeix: async (existent: Uint8Array, p: EntrevistaPreparada) => afegeixBlocFml02(existent, await fml02Bloc(bloc(p))),
  nomFitxer: (p: EntrevistaPreparada) => `FML_02 · ${p.alumne.nom}.docx`,
};

const entrevista = (canvis: Partial<EntradaEntrevista> = {}): EntradaEntrevista => ({
  grup_id: grupId, alumne_id: alumneId, data: "2026-11-20", canal: "entrevista", interlocutors: ["mare", "alumne"], motius: ["absentisme"],
  informacio: "La mare explica que la Laia té problemes per llevar-se. Es revisa l'horari.", acords: ["seguiment"], acords_lliures: "Trucar la setmana vinent.", ...canvis,
});

async function textDocx(buf: Uint8Array): Promise<string> {
  const xml = await (await JSZip.loadAsync(buf)).file("word/document.xml")!.async("string");
  return xml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

beforeAll(async () => {
  await prepararBd();
  centre = await creaCentre("Institut Tutoria", "tutoria.invalid");
  demo = await creaCentre("Demo tutoria", "demo-tutoria.invalid", true);
  tutora = await creaUsuari(centre, "Marta Tutora Pons", ["tutor"]);
  altreTutor = await creaUsuari(centre, "Altre Tutor Riba", ["tutor"]);
  coord = await creaUsuari(centre, "Coordinacio Tutoria", ["coordinacio"]);
});

afterAll(tancarBd);

describe("regles d'accés (pures)", () => {
  it("només el tutor del grup el porta", () => {
    const g = { centre_id: 1, tutor_id: 10 };
    expect(potPortarGrupTutoria(qui(10, 1, ["tutor"]), g)).toBe(true);
    expect(potPortarGrupTutoria(qui(11, 1, ["tutor"]), g)).toBe(false);
    expect(potPortarGrupTutoria(qui(12, 1, ["coordinacio"]), g)).toBe(false);
    expect(potPortarGrupTutoria(qui(10, 2, ["tutor"]), g)).toBe(false);
    expect(potPortarGrupTutoria(qui(10, 1, ["alumne"]), g)).toBe(false);
  });

  it("la carpeta de l'alumne porta el nom i l'usuari", () => {
    expect(nomCarpetaAlumne("Laia Martí Roca", "laia.marti@tutoria.invalid")).toBe("Laia Martí Roca (laia.marti)");
  });
});

describe("grups i entrevistes", () => {
  it("importa el grup des de Classroom, només amb comptes del centre", async () => {
    const r = await importaGrupTutoria(bd, actor(tutora, centre), { curs_classroom: "curs-1", nom: "Tutoria 2n ESO B", etapa: "eso" }, llistaClassroom("tutoria.invalid"));
    expect(r).toMatchObject({ alumnes: 2, foraDeDomini: 1 });
    grupId = r.grup.id;
    const [p] = await panellTutoria(bd, actor(tutora, centre));
    expect(p!.alumnes.map((a) => a.nom)).toEqual(["Laia Martí Roca", "Pol Serra Vidal"]);
    alumneId = p!.alumnes[0]!.alumne_id;
    // Tornar a llegir la llista no duplica res.
    await importaGrupTutoria(bd, actor(tutora, centre), { curs_classroom: "curs-1", nom: "Tutoria 2n ESO B", etapa: "eso" }, llistaClassroom("tutoria.invalid"));
    expect((await panellTutoria(bd, actor(tutora, centre)))[0]!.alumnes).toHaveLength(2);
  });

  it("un altre tutor, la coordinació i l'alumnat no veuen ni registren res d'aquest grup", async () => {
    await expect(contextAlumne(bd, actor(altreTutor, centre), grupId, alumneId)).rejects.toMatchObject({ codi: "permis" });
    await expect(contextAlumne(bd, actor(coord, centre), grupId, alumneId)).rejects.toMatchObject({ codi: "permis" });
    const laia = (await bd.query<Usuari>(`SELECT id, centre_id, correu, nom, rols, idioma, actiu FROM usuaris WHERE id = $1`, [alumneId])).rows[0]!;
    await expect(panellTutoria(bd, actor(laia, centre))).rejects.toMatchObject({ codi: "permis" });
    await expect(preparaEntrevista(bd, actor(altreTutor, centre), entrevista(), AVUI)).rejects.toMatchObject({ codi: "permis" });
  });

  it("valida l'entrevista: amb qui, informació i una data que no sigui del futur", async () => {
    await expect(preparaEntrevista(bd, actor(tutora, centre), entrevista({ interlocutors: [] }), AVUI)).rejects.toMatchObject({ camps: ["interlocutors"] });
    await expect(preparaEntrevista(bd, actor(tutora, centre), entrevista({ informacio: "  " }), AVUI)).rejects.toMatchObject({ camps: ["informacio"] });
    await expect(preparaEntrevista(bd, actor(tutora, centre), entrevista({ data: "2026-12-01" }), AVUI)).rejects.toMatchObject({ camps: ["data"] });
  });

  it("sense carpeta de tutoria no es desa res", async () => {
    const d = driveFals();
    await expect(desaEntrevista(bd, actor(tutora, centre), entrevista(), AVUI, { drive: async () => d.client, fml02 })).rejects.toMatchObject({ camps: ["carpeta"] });
    expect(d.crides).toHaveLength(0);
  });

  it("la primera entrevista crea el document; la segona s'hi afegeix al final", async () => {
    await canviaCarpetaTutoria(bd, actor(coord, centre), "https://drive.google.com/drive/folders/1CarpetaTutoria_01");
    const d = driveFals();
    const r1 = await desaEntrevista(bd, actor(tutora, centre), entrevista(), AVUI, { drive: async () => d.client, fml02 });
    expect(r1).toEqual({ url: "https://drive.google.com/file/d/fitxer-1/view", nou: true });
    expect(d.crides).toEqual(["carpeta:1CarpetaTutoria_01", "subcarpeta:1CarpetaTutoria_01/Laia Martí Roca (laia.marti)", "desa:fitxer-1:nou"]);

    const r2 = await desaEntrevista(bd, actor(tutora, centre), entrevista({ data: "2026-11-21", canal: "trucada", interlocutors: ["pare"], informacio: "El pare confirma que ja arriba puntual.", acords: ["cap_accio"], acords_lliures: "" }), AVUI, { drive: async () => d.client, fml02 });
    expect(r2.nou).toBe(false);
    expect(d.crides.at(-1)).toBe("desa:fitxer-1:actualitza");
    const text = await textDocx(d.fitxers.get("fitxer-1")!);
    expect(text).toContain("Laia Martí Roca");
    expect(text).toContain("La mare explica");
    expect(text).toContain("El pare confirma");
    expect(text.indexOf("La mare explica")).toBeLessThan(text.indexOf("El pare confirma"));
    expect(text).toContain("Trucar la setmana vinent.");
  });

  it("a Bitàcola no queda cap text de l'entrevista", async () => {
    const { rows } = await bd.query(`SELECT * FROM entrevistes WHERE alumne_id = $1 ORDER BY data`, [alumneId]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ canal: "entrevista", interlocutors: ["mare", "alumne"], motius: ["absentisme"], acords: ["seguiment"], acords_lliures: true, etapa: "eso" });
    expect(JSON.stringify(rows)).not.toMatch(/llevar-se|Trucar|puntual/);
    const ctx = await contextAlumne(bd, actor(tutora, centre), grupId, alumneId);
    expect(ctx.anteriors.map((e) => e.data)).toEqual(["2026-11-21", "2026-11-20"]);
    expect(ctx.driveUrl).toBe("https://drive.google.com/file/d/fitxer-1/view");
  });

  it("si el document ha desaparegut del Drive, se'n fa un de nou", async () => {
    const d = driveFals();
    const r = await desaEntrevista(bd, actor(tutora, centre), entrevista({ data: "2026-11-22" }), AVUI, { drive: async () => d.client, fml02 });
    expect(r.nou).toBe(true);
    expect(d.crides.at(-1)).toBe("desa:fitxer-1:nou");
  });

  it("a la demo no es desa res", async () => {
    const t = await creaUsuari(demo, "Tutor Demo", ["tutor"]);
    await expect(importaGrupTutoria(bd, actor(t, demo), { curs_classroom: "c", nom: "Demo", etapa: "eso" }, llistaClassroom("demo-tutoria.invalid"))).rejects.toMatchObject({ codi: "demo" });
  });
});

describe("dades de la coordinació", () => {
  it("per etapa i, amb menys de 3 grups, sense xifres", async () => {
    let etapes = await agregatTutoria(bd, actor(coord, centre));
    expect(etapes).toEqual([expect.objectContaining({ etapa: "eso", grups: 1, visible: false, entrevistes: 0 })]);
    // Dos grups més d'ESO (de l'altre tutor): ara sí que es veu.
    for (const n of [2, 3]) {
      await importaGrupTutoria(bd, actor(altreTutor, centre), { curs_classroom: `curs-${n}`, nom: `Tutoria ${n}`, etapa: "eso" }, async () => []);
    }
    etapes = await agregatTutoria(bd, actor(coord, centre));
    expect(etapes[0]).toMatchObject({ etapa: "eso", grups: 3, visible: true, alumnes: 2, alumnes_amb_entrevista: 1, entrevistes: 3 });
    expect(etapes[0]!.distribucio.canal).toEqual({ entrevista: 2, trucada: 1 });
    expect(etapes[0]!.distribucio.motiu).toEqual({ absentisme: 3 });
    await expect(agregatTutoria(bd, actor(tutora, centre))).rejects.toMatchObject({ codi: "permis" });
  });
});

describe("IA i esborrat", () => {
  it("la redacció no envia el nom de l'alumne", async () => {
    const rebut: PeticioIa[] = [];
    const p: ProveidorIa = { nom: "anthropic", async genera(x) { rebut.push(x); return { sortida: { text: "La mare de [PERSONA_1] explica la situació." }, tokensEntrada: 100, tokensSortida: 50 }; } };
    const r = await redactaTutoria(bd, { centreId: centre.id, esDemo: false, usuariId: tutora.id, noms: ["Laia Martí Roca"], proveidor: p }, "la mare de Laia Martí Roca diu que no dorm be i arriba tard");
    expect(rebut[0]!.document).not.toMatch(/Laia|Martí/);
    expect(rebut[0]!.agent).toBe("TUTORIA_REDACCIO");
    expect(r.text).toBe("La mare de Laia Martí Roca explica la situació.");
  });

  it("l'esborrat del curs treu les entrevistes i els grups de tutoria", async () => {
    const prova = await esborrarCurs(bd, centre.id, centre.curs_actiu, true);
    expect(prova).toMatchObject({ entrevistes: 3, grups_tutoria: 3 });
    await esborrarCurs(bd, centre.id, centre.curs_actiu, false);
    expect((await bd.query(`SELECT 1 FROM entrevistes WHERE centre_id = $1`, [centre.id])).rows).toHaveLength(0);
    expect((await bd.query(`SELECT 1 FROM grups_tutoria WHERE centre_id = $1`, [centre.id])).rows).toHaveLength(0);
  });
});
