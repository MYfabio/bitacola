import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { idCarpetaDrive, motiuRebuigCompteActes, plantillaText } from "../lib/actes/domini";
import { potRedactarActes, potVeureReunio, type Actor } from "../lib/auth/permisos";
import { membresDe } from "../lib/db/actes";
import type { Centre, Usuari } from "../lib/db/tipus";
import { actaADocx } from "../lib/exporta/acta-docx";
import { ErrorGoogle } from "../lib/google/api";
import { cosEsdeveniment, creaEsdeveniment, horaFiPerDefecte, type Esdeveniment } from "../lib/google/calendar";
import type { ClientCalendar, ClientDriveActes } from "../lib/google/compte-actes";
import { cosMultipart, desaDocx } from "../lib/google/drive";
import { ErrorProveidor, type PeticioIa, type ProveidorIa } from "../lib/ia/proveidor";
import { resumeixActa, revisaActa } from "../lib/ia/servei";
import {
  afegeixMembre, anullaConvocatoria, canviaOrdreDia, convoca, desaAlDrive, fitxaReunio, nouOrgan, preparaActa, publica, vistaActes,
  type ActaPreparada, type EntradaActa,
} from "../lib/serveis/actes";
import { actor, bd, creaCentre, creaUsuari, prepararBd, tancarBd } from "./bd";

/**
 * Mòdul d'actes: qui veu i fa què, què arriba a la IA, què queda a Bitàcola i
 * què va al Drive. Cap crida surt a l'exterior: IA i Drive són simulats.
 */

let centre: Centre;
let altre: Centre;
let demo: Centre;
let coord: Usuari;
let cap: Usuari;
let membre: Usuari;
let alumne: Usuari;
let defora: Usuari;
let organId: number;
let reunioId: number;

const qui = (id: number, centreId: number, rols: Actor["usuari"]["rols"]): Actor => ({ usuari: { id, centre_id: centreId, rols }, centre: { id: centreId, es_demo: false } });

/** Drive simulat que apunta el que se li demana. */
function driveFals(o: { potEscriure?: boolean } = {}) {
  const desats: { carpetaId: string; nom: string; mida: number; fitxerId?: string | null }[] = [];
  const subcarpetes: string[] = [];
  const client: ClientDriveActes = {
    async carpeta(id) { return { id, nom: "Matemàtiques", potEscriure: o.potEscriure ?? true }; },
    async subcarpeta(pare, nom) { subcarpetes.push(`${pare}/${nom}`); return "sub-1"; },
    async desa(x) { desats.push({ carpetaId: x.carpetaId, nom: x.nom, mida: x.contingut.length, fitxerId: x.fitxerId }); return { id: "fitxer-1", url: "https://drive.google.com/file/d/fitxer-1/view" }; },
    async baixa() { return new Uint8Array(); },
  };
  return { client, desats, subcarpetes };
}

const generaFals = async (p: ActaPreparada, numero: number | null) => ({
  contingut: Buffer.from(JSON.stringify({ presents: p.dades.presents, text: p.dades.text, numero })),
  nom: `Acta ${numero} · ${p.organ.nom}.docx`,
});

const entradaActa = (canvis: Partial<EntradaActa> = {}): EntradaActa => ({
  ordre_dia: ["Lectura de l'acta anterior", "Calendari de proves"],
  assistencia: [
    { usuari_id: cap.id, estat: "present" },
    { usuari_id: membre.id, estat: "excusat", motiu: "Visita mèdica" },
  ],
  altres_assistents: "",
  secretari_id: cap.id,
  text: "1. Lectura de l'acta anterior\nS'aprova.\n\n2. Calendari de proves\nS'acorda deixar una setmana entre proves.",
  ia_revisio: false,
  resum: { resum_executiu: "S'aprova el calendari de proves.", temes_principals: ["Calendari"], acords: [{ text: "Una setmana entre proves.", tipus: "acord" }], tasques_pendents: [] },
  ia_resum: true,
  ...canvis,
});

beforeAll(async () => {
  await prepararBd();
  centre = await creaCentre("Institut Actes", "actes.invalid");
  altre = await creaCentre("Un altre institut", "altre-actes.invalid");
  demo = await creaCentre("Demo actes", "demo-actes.invalid", true);
  coord = await creaUsuari(centre, "Coordinadora Actes", ["coordinacio"]);
  cap = await creaUsuari(centre, "Anna Vidal Puig", ["docent"]);
  membre = await creaUsuari(centre, "Pere Mas Soler", ["tutor"]);
  alumne = await creaUsuari(centre, "Laia Alumna Roca", ["alumne"]);
  defora = await creaUsuari(centre, "Marc Bosch Riba", ["docent"]);
});

afterAll(tancarBd);

describe("regles d'accés (pures)", () => {
  const organ = { id: 7, centre_id: 1 };
  it("només la coordinació o el cap redacten actes", () => {
    expect(potRedactarActes(qui(1, 1, ["coordinacio"]), organ, [])).toBe(true);
    expect(potRedactarActes(qui(2, 1, ["docent"]), organ, [{ organ_id: 7, rol: "cap" }])).toBe(true);
    expect(potRedactarActes(qui(3, 1, ["docent"]), organ, [{ organ_id: 7, rol: "membre" }])).toBe(false);
    expect(potRedactarActes(qui(2, 1, ["docent"]), organ, [{ organ_id: 8, rol: "cap" }])).toBe(false);
    // Un alumne mai, encara que algú l'hagi afegit a un òrgan per error.
    expect(potRedactarActes(qui(4, 1, ["alumne"]), organ, [{ organ_id: 7, rol: "cap" }])).toBe(false);
    expect(potRedactarActes(qui(1, 2, ["coordinacio"]), organ, [])).toBe(false);
  });

  it("els membres veuen convocatòries i actes publicades; les desades, només el cap i la coordinació", () => {
    const r = (estat: string) => ({ organ_id: 7, centre_id: 1, estat });
    const m = [{ organ_id: 7, rol: "membre" as const }];
    expect(potVeureReunio(qui(3, 1, ["docent"]), r("convocada"), m)).toBe(true);
    expect(potVeureReunio(qui(3, 1, ["docent"]), r("publicada"), m)).toBe(true);
    expect(potVeureReunio(qui(3, 1, ["docent"]), r("desada"), m)).toBe(false);
    expect(potVeureReunio(qui(2, 1, ["docent"]), r("desada"), [{ organ_id: 7, rol: "cap" }])).toBe(true);
    expect(potVeureReunio(qui(1, 1, ["coordinacio"]), r("desada"), [])).toBe(true);
    expect(potVeureReunio(qui(5, 1, ["docent"]), r("publicada"), [])).toBe(false);
    expect(potVeureReunio(qui(4, 1, ["alumne"]), r("publicada"), m)).toBe(false);
  });

  it("reconeix l'enllaç d'una carpeta de Drive", () => {
    expect(idCarpetaDrive("https://drive.google.com/drive/folders/1AbC_def-GHIjkl?usp=sharing")).toBe("1AbC_def-GHIjkl");
    expect(idCarpetaDrive("https://drive.google.com/open?id=1AbC_def-GHIjkl")).toBe("1AbC_def-GHIjkl");
    expect(idCarpetaDrive("1AbC_def-GHIjkl")).toBe("1AbC_def-GHIjkl");
    expect(idCarpetaDrive("no és cap carpeta")).toBeNull();
  });

  it("el compte de Drive de les actes no pot ser el de qui el connecta ni d'un altre domini", () => {
    const o = { domini: "actes.invalid", correuSessio: "coord@actes.invalid" };
    expect(motiuRebuigCompteActes("bitacola@actes.invalid", o)).toBeNull();
    expect(motiuRebuigCompteActes("Coord@Actes.invalid", o)).toBe("compte_personal");
    expect(motiuRebuigCompteActes("bitacola@gmail.com", o)).toBe("compte_domini");
    expect(motiuRebuigCompteActes("altre@actes.invalid", { ...o, esperat: "bitacola@actes.invalid" })).toBe("compte_esperat");
  });

  it("la plantilla de l'acta té un apartat per punt", () => {
    expect(plantillaText(["Un", "Dos"])).toBe("1. Un\n\n\n2. Dos\n\n");
  });
});

describe("òrgans i convocatòries", () => {
  it("la coordinació crea l'òrgan i hi afegeix persones; qui no era professorat passa a docent", async () => {
    const a = actor(coord, centre);
    organId = (await nouOrgan(bd, a, { nom: "Matemàtiques", tipus: "departament", carpeta: "https://drive.google.com/drive/folders/1CarpetaMates_01" })).id;
    await afegeixMembre(bd, a, organId, cap.correu, "cap");
    await afegeixMembre(bd, a, organId, membre.correu, "membre");
    await afegeixMembre(bd, a, organId, "nou.docent@actes.invalid", "membre");
    const membres = await membresDe(bd, centre.id, organId);
    expect(membres.map((m) => m.rol)).toEqual(["cap", "membre", "membre"]);
    const { rows } = await bd.query<{ rols: string[] }>(`SELECT rols FROM usuaris WHERE correu = 'nou.docent@actes.invalid'`);
    expect(rows[0]!.rols).toEqual(["docent"]);
    // Un tutor que hi entra no rep cap rol nou.
    expect((await bd.query<{ rols: string[] }>(`SELECT rols FROM usuaris WHERE id = $1`, [membre.id])).rows[0]!.rols).toEqual(["tutor"]);
  });

  it("ningú més configura òrgans, i no s'hi poden posar correus d'un altre domini", async () => {
    await expect(nouOrgan(bd, actor(cap, centre), { nom: "Física", tipus: "departament" })).rejects.toMatchObject({ codi: "permis" });
    await expect(afegeixMembre(bd, actor(coord, centre), organId, "algu@gmail.com", "membre")).rejects.toMatchObject({ camps: ["correu"] });
    await expect(nouOrgan(bd, actor(coord, centre), { nom: "matemàtiques", tipus: "departament" })).rejects.toMatchObject({ camps: ["nom_ocupat"] });
  });

  it("el cap convoca; un membre no", async () => {
    const dades = { organ_id: organId, data: "2026-11-24", hora_inici: "13:30", hora_fi: "15:00", lloc: "Sala de reunions", modalitat: "presencial", tipus: "ordinaria", ordre_dia: ["Lectura de l'acta anterior", "", "Calendari de proves"] };
    reunioId = (await convoca(bd, actor(cap, centre), dades)).id;
    await expect(convoca(bd, actor(membre, centre), dades)).rejects.toMatchObject({ codi: "permis" });
    await expect(convoca(bd, actor(cap, centre), { ...dades, hora_fi: "12:00" })).rejects.toMatchObject({ camps: ["hora_fi"] });
    const f = await fitxaReunio(bd, actor(membre, centre), reunioId);
    expect(f?.reunio).toMatchObject({ estat: "convocada", ordre_dia: ["Lectura de l'acta anterior", "Calendari de proves"], hora_inici: "13:30", data: "2026-11-24" });
    expect(f?.potRedactar).toBe(false);
  });

  it("qui no és de l'òrgan, l'alumnat i un altre centre no veuen la reunió", async () => {
    expect(await fitxaReunio(bd, actor(defora, centre), reunioId)).toBeNull();
    expect(await fitxaReunio(bd, actor(alumne, centre), reunioId)).toBeNull();
    const deFora = await creaUsuari(altre, "Coordinació Altra", ["coordinacio"]);
    expect(await fitxaReunio(bd, actor(deFora, altre), reunioId)).toBeNull();
    expect((await vistaActes(bd, actor(deFora, altre))).reunions).toEqual([]);
    expect((await vistaActes(bd, actor(defora, centre))).reunions).toEqual([]);
    await expect(vistaActes(bd, actor(alumne, centre))).rejects.toMatchObject({ codi: "permis" });
  });

  it("el cap pot afegir punts d'última hora", async () => {
    expect(await canviaOrdreDia(bd, actor(cap, centre), reunioId, ["Lectura de l'acta anterior", "Calendari de proves", "Precs i preguntes"])).toHaveLength(3);
    await expect(canviaOrdreDia(bd, actor(membre, centre), reunioId, ["Res"])).rejects.toMatchObject({ codi: "permis" });
  });
});

describe("l'acta", () => {
  it("els noms surten de la base de dades i el resum no pot portar noms", async () => {
    const p = await preparaActa(bd, actor(cap, centre), reunioId, entradaActa());
    expect(p.dades.presents).toEqual(["Anna Vidal Puig"]);
    expect(p.dades.excusats).toEqual([{ nom: "Pere Mas Soler", motiu: "Visita mèdica" }]);
    expect(p.dades.secretari).toBe("Anna Vidal Puig");
    const ambNom = entradaActa({ resum: { resum_executiu: "Pere Mas Soler presentarà el calendari.", temes_principals: [], acords: [], tasques_pendents: [] } });
    await expect(preparaActa(bd, actor(cap, centre), reunioId, ambNom)).rejects.toMatchObject({ camps: ["resum_noms"] });
    // Algú que no és de l'òrgan no pot aparèixer a l'assistència.
    const intrus = entradaActa({ assistencia: [{ usuari_id: defora.id, estat: "present" }] });
    await expect(preparaActa(bd, actor(cap, centre), reunioId, intrus)).rejects.toMatchObject({ camps: ["assistencia"] });
    // El secretari ha de ser present.
    await expect(preparaActa(bd, actor(cap, centre), reunioId, entradaActa({ secretari_id: membre.id }))).rejects.toMatchObject({ camps: ["secretari"] });
  });

  it("si la carpeta no admet escriptura, no es desa res", async () => {
    const d = driveFals({ potEscriure: false });
    await expect(desaAlDrive(bd, actor(cap, centre), reunioId, entradaActa(), { drive: async () => d.client, genera: generaFals, nomSubcarpeta: (c) => `Actes ${c}` }))
      .rejects.toMatchObject({ codi: "permis" });
    expect(d.desats).toHaveLength(0);
  });

  it("es desa al Drive amb número d'acta i a Bitàcola només hi queden recomptes, resum i enllaç", async () => {
    const d = driveFals();
    const r = await desaAlDrive(bd, actor(cap, centre), reunioId, entradaActa(), { drive: async () => d.client, genera: generaFals, nomSubcarpeta: (c) => `Actes ${c}` });
    expect(r).toEqual({ url: "https://drive.google.com/file/d/fitxer-1/view", numero: 1 });
    expect(d.subcarpetes).toEqual(["1CarpetaMates_01/Actes 2026-2027"]);
    expect(d.desats[0]).toMatchObject({ carpetaId: "sub-1", nom: "Acta 1 · Matemàtiques.docx", fitxerId: null });
    const { rows } = await bd.query(`SELECT * FROM reunions WHERE id = $1`, [reunioId]);
    const fila = rows[0] as Record<string, unknown>;
    expect(fila).toMatchObject({ estat: "desada", numero: 1, num_presents: 1, num_excusats: 1, num_absents: 0, ia_resum: true, drive_fitxer_id: "fitxer-1" });
    // Ni el text de l'acta ni cap nom d'assistent no queden a la base de dades.
    const tot = JSON.stringify(fila);
    expect(tot).not.toContain("S'acorda deixar");
    expect(tot).not.toMatch(/Anna|Vidal|Pere|Mas Soler|Visita mèdica/);
    // Tornar a desar substitueix el mateix document i manté el número.
    await desaAlDrive(bd, actor(cap, centre), reunioId, entradaActa(), { drive: async () => d.client, genera: generaFals, nomSubcarpeta: (c) => `Actes ${c}` });
    expect(d.desats[1]).toMatchObject({ fitxerId: "fitxer-1", nom: "Acta 1 · Matemàtiques.docx" });
  });

  it("abans de publicar-la, els membres no la veuen; després, sí", async () => {
    expect(await fitxaReunio(bd, actor(membre, centre), reunioId)).toBeNull();
    await expect(publica(bd, actor(membre, centre), reunioId)).rejects.toMatchObject({ codi: "permis" });
    await publica(bd, actor(cap, centre), reunioId);
    const f = await fitxaReunio(bd, actor(membre, centre), reunioId);
    expect(f?.reunio).toMatchObject({ estat: "publicada", drive_url: "https://drive.google.com/file/d/fitxer-1/view" });
    expect(f?.reunio.resum?.acords).toEqual([{ text: "Una setmana entre proves.", tipus: "acord" }]);
    // Publicada, ja no es pot tornar a desar ni anul·lar.
    const d = driveFals();
    await expect(desaAlDrive(bd, actor(cap, centre), reunioId, entradaActa(), { drive: async () => d.client, genera: generaFals, nomSubcarpeta: (c) => c }))
      .rejects.toMatchObject({ camps: ["estat"] });
    await expect(anullaConvocatoria(bd, actor(cap, centre), reunioId)).rejects.toMatchObject({ camps: ["estat"] });
  });

  it("la segona acta de l'òrgan i del curs és la número 2", async () => {
    const { id } = await convoca(bd, actor(coord, centre), { organ_id: organId, data: "2026-12-01", hora_inici: "13:30", modalitat: "presencial", tipus: "ordinaria", ordre_dia: ["Únic punt"] });
    const d = driveFals();
    const r = await desaAlDrive(bd, actor(coord, centre), id, entradaActa({ ordre_dia: ["Únic punt"] }), { drive: async () => d.client, genera: generaFals, nomSubcarpeta: (c) => c });
    expect(r.numero).toBe(2);
  });

  it("a la demo no es convoca ni es desa res", async () => {
    const cd = await creaUsuari(demo, "Coordinació Demo", ["coordinacio"]);
    await expect(nouOrgan(bd, actor(cd, demo), { nom: "Demo", tipus: "departament" })).rejects.toMatchObject({ codi: "demo" });
  });
});

describe("la IA amb l'acta", () => {
  function espia(respostes: unknown[]): ProveidorIa & { rebut: PeticioIa[] } {
    const rebut: PeticioIa[] = [];
    return {
      nom: "anthropic", rebut,
      async genera(p) {
        rebut.push(p);
        const r = respostes[Math.min(rebut.length - 1, respostes.length - 1)];
        if (r instanceof Error) throw r;
        return { sortida: r, tokensEntrada: 800, tokensSortida: 600 };
      },
    };
  }
  const TEXT = "1. Calendari\nAnna Vidal Puig proposa una setmana de marge. pere.mas@actes.invalid enviarà la proposta. S'acorda per unanimitat.";
  const ctx = (p: ProveidorIa) => ({ centreId: centre.id, esDemo: false, usuariId: cap.id, noms: ["Anna Vidal Puig", "Pere Mas Soler"], proveidor: p });

  it("la revisió no envia noms ni correus i retorna el text amb els noms", async () => {
    const p = espia([{ text: "1. Calendari\n[PERSONA_1] proposa una setmana de marge. [CORREU_1] enviarà la proposta. S'acorda per unanimitat." }]);
    const r = await revisaActa(bd, ctx(p), TEXT);
    expect(p.rebut[0]!.document).not.toMatch(/Anna|Vidal|pere\.mas/);
    expect(p.rebut[0]!.tipusDocument).toBe("acta");
    expect(p.rebut[0]!.agent).toBe("ACTA_REVISIO");
    expect(p.rebut[0]!.maxTokens).toBeGreaterThan(1000);
    expect(r.text).toContain("Anna Vidal Puig proposa");
    expect(r.text).toContain("pere.mas@actes.invalid");
  });

  it("el resum no porta cap nom ni marcador", async () => {
    const p = espia([{ resum_executiu: "[PERSONA_1] proposa el calendari.", temes_principals: ["Calendari"], acords: [{ text: "Una setmana de marge.", tipus: "acord" }], tasques_pendents: ["[CORREU_1] enviarà la proposta."] }]);
    const { resum } = await resumeixActa(bd, ctx(p), TEXT);
    expect(JSON.stringify(resum)).not.toMatch(/PERSONA|CORREU|Anna|pere/);
    expect(resum.resum_executiu).toBe("una persona proposa el calendari.");
  });

  it("si la IA falla es diu, i queda la traça sense contingut", async () => {
    await expect(revisaActa(bd, ctx(espia([new ErrorProveidor("temps")])), TEXT)).rejects.toMatchObject({ codi: "temps" });
    const { rows } = await bd.query<{ agent: string; estat: string; treball_id: number | null; sortida: unknown }>(`SELECT agent, estat, treball_id, sortida FROM analisis ORDER BY id DESC LIMIT 1`);
    expect(rows[0]).toEqual({ agent: "ACTA_REVISIO", estat: "error", treball_id: null, sortida: null });
    await expect(revisaActa(bd, ctx(espia([{ text: "x" }])), "curt")).rejects.toMatchObject({ codi: "buit" });
  });

  it("a la demo la IA de demostració arregla espais sense sortir del servidor", async () => {
    const r = await revisaActa(bd, { centreId: demo.id, esDemo: true, usuariId: cap.id, noms: [] }, "1. calendari\nes  parla del calendari de proves i de les colonies de primavera sense punt final");
    expect(r.proveidor).toBe("demo");
    expect(r.text).toBe("1. Calendari\nEs parla del calendari de proves i de les colonies de primavera sense punt final.");
  });
});

describe("Word i Drive", () => {
  it("genera el Word de l'acta", async () => {
    const buf = await actaADocx({
      idioma: "ca", centre: "Institut Actes", organ: "Matemàtiques", tipusOrgan: "departament", numero: 4, curs: "2026-2027", data: "2026-11-24",
      horaInici: "13:30", horaFi: "15:00", lloc: "Sala", modalitat: "presencial", tipus: "ordinaria", convocant: "Anna Vidal Puig",
      presents: ["Anna Vidal Puig"], excusats: [{ nom: "Pere Mas Soler", motiu: "Visita" }], absents: [], altres: "", ordreDia: ["Calendari"],
      text: "Primer paràgraf.\n\nSegon paràgraf.", resum: { resum_executiu: "", temes_principals: [], acords: [{ text: "Acord", tipus: "acord" }], tasques_pendents: ["Tasca"] },
      cap: "Anna Vidal Puig", secretari: null, iaRevisio: true, iaResum: false,
    });
    expect(buf.subarray(0, 2).toString()).toBe("PK");
    expect(buf.length).toBeGreaterThan(3000);
  });

  it("puja el Word amb una petició multipart a la unitat compartida", async () => {
    const peticions: { url: string; method: string; tipus: string; cos: string }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      peticions.push({ url: String(url), method: init.method ?? "GET", tipus: String((init.headers as Record<string, string>)["Content-Type"]), cos: Buffer.from(init.body as Uint8Array).toString("latin1") });
      return new Response(JSON.stringify({ id: "nou-1", webViewLink: "https://drive.google.com/file/d/nou-1/view" }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await desaDocx(f, "token", { carpetaId: "carpeta-1", nom: "Acta 01.docx", contingut: new Uint8Array([1, 2, 3]), limit: "LIMIT" });
    expect(r).toEqual({ id: "nou-1", url: "https://drive.google.com/file/d/nou-1/view" });
    expect(peticions[0]!.url).toContain("uploadType=multipart");
    expect(peticions[0]!.url).toContain("supportsAllDrives=true");
    expect(peticions[0]!.tipus).toBe("multipart/related; boundary=LIMIT");
    expect(peticions[0]!.cos).toContain("\"parents\":[\"carpeta-1\"]");
    expect(peticions[0]!.url).not.toContain("token");
    expect(Buffer.from(cosMultipart({ a: 1 }, new Uint8Array([65]), "x/y", "L")).toString()).toBe("--L\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{\"a\":1}\r\n--L\r\nContent-Type: x/y\r\n\r\nA\r\n--L--");
  });
});

describe("convocatòries a Google Calendar", () => {
  function calendarFals(o: { falla?: boolean } = {}) {
    const creats: Esdeveniment[] = [];
    const actualitzats: { id: string; canvis: Partial<Esdeveniment>; avisa: boolean }[] = [];
    const cancelats: string[] = [];
    const client: ClientCalendar = {
      async crea(e) { if (o.falla) throw new ErrorGoogle("servei", 500); creats.push(e); return { id: "esdeveniment-1", url: null }; },
      async actualitza(id, canvis, avisa) { actualitzats.push({ id, canvis, avisa }); },
      async cancela(id) { cancelats.push(id); },
      async recordatori() { return { id: "recordatori-1" }; },
    };
    return { client, creats, actualitzats, cancelats };
  }
  const text = () => ({ titol: "Matemàtiques · Reunió ordinària", descripcio: "Ordre del dia" });
  const dades = () => ({ organ_id: organId, data: "2026-12-10", hora_inici: "16:00", modalitat: "presencial", tipus: "ordinaria", ordre_dia: ["Avaluació"], lloc: "Aula 2" });

  it("prepara l'esdeveniment a l'hora del centre i sense convidats repetits", () => {
    expect(horaFiPerDefecte("13:30")).toBe("14:30");
    expect(horaFiPerDefecte("23:30")).toBe("23:59");
    const cos = cosEsdeveniment({ titol: "T", descripcio: "D", lloc: "", data: "2026-12-10", horaInici: "16:00", horaFi: "17:00", convidats: ["A@x.invalid", "a@x.invalid", "b@x.invalid"] });
    expect(cos).toMatchObject({ start: { dateTime: "2026-12-10T16:00:00", timeZone: "Europe/Madrid" }, end: { dateTime: "2026-12-10T17:00:00" }, attendees: [{ email: "a@x.invalid" }, { email: "b@x.invalid" }] });
  });

  it("Google rep la petició amb avís als convidats i el token a la capçalera", async () => {
    const peticions: { url: string; auth: string; cos: string }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      peticions.push({ url: String(url), auth: String((init.headers as Record<string, string>).Authorization), cos: String(init.body) });
      return new Response(JSON.stringify({ id: "ev-9", htmlLink: "https://calendar.google.com/x" }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await creaEsdeveniment(f, "token-secret", { titol: "T", descripcio: "D", lloc: "", data: "2026-12-10", horaInici: "16:00", horaFi: "17:00", convidats: ["a@x.invalid"] });
    expect(r).toEqual({ id: "ev-9", url: "https://calendar.google.com/x" });
    expect(peticions[0]!.url).toContain("sendUpdates=all");
    expect(peticions[0]!.url).not.toContain("token-secret");
    expect(peticions[0]!.auth).toBe("Bearer token-secret");
  });

  it("en convocar, convida els membres i qui convoca, i desa l'esdeveniment", async () => {
    const c = calendarFals();
    const r = await convoca(bd, actor(coord, centre), dades(), { calendar: async () => c.client, text, convida: true });
    expect(r.invitacio).toBe("enviada");
    expect(c.creats[0]!.convidats.sort()).toEqual([cap.correu, coord.correu, membre.correu, "nou.docent@actes.invalid"].sort());
    expect(c.creats[0]).toMatchObject({ data: "2026-12-10", horaInici: "16:00", horaFi: "17:00", lloc: "Aula 2" });
    const f = await fitxaReunio(bd, actor(coord, centre), r.id);
    expect(f?.reunio.calendar_event_id).toBe("esdeveniment-1");
    expect(f?.reunio.invitacio_enviada_a).not.toBeNull();

    // Un punt nou a l'ordre del dia s'actualitza sense tornar a enviar correus.
    await canviaOrdreDia(bd, actor(coord, centre), r.id, ["Avaluació", "Precs i preguntes"], { calendar: async () => c.client, text });
    expect(c.actualitzats).toEqual([{ id: "esdeveniment-1", canvis: { descripcio: "Ordre del dia" }, avisa: false }]);

    // Anul·lar-la treu l'esdeveniment del calendari dels convidats.
    expect(await anullaConvocatoria(bd, actor(coord, centre), r.id, { calendar: async () => c.client })).toEqual({ invitacio: "anullada" });
    expect(c.cancelats).toEqual(["esdeveniment-1"]);
  });

  it("si no hi ha permís de Calendar o Google falla, la reunió queda convocada igualment", async () => {
    const sense = await convoca(bd, actor(coord, centre), dades(), { calendar: async () => null, text, convida: true });
    expect(sense.invitacio).toBe("sense_calendar");
    const falla = await convoca(bd, actor(coord, centre), dades(), { calendar: async () => calendarFals({ falla: true }).client, text, convida: true });
    expect(falla.invitacio).toBe("error");
    expect((await fitxaReunio(bd, actor(coord, centre), falla.id))?.reunio).toMatchObject({ estat: "convocada", calendar_event_id: null });
    const no = await convoca(bd, actor(coord, centre), dades(), { calendar: async () => calendarFals().client, text, convida: false });
    expect(no.invitacio).toBe("no");
  });

  it("la IA proposa la propera reunió només si és una data real i posterior", async () => {
    const espia = (propera: unknown): ProveidorIa => ({
      nom: "anthropic",
      async genera() { return { sortida: { resum_executiu: "R", temes_principals: [], acords: [], tasques_pendents: [], propera_reunio: propera }, tokensEntrada: 1, tokensSortida: 1 }; },
    });
    const ctx = (p: ProveidorIa) => ({ centreId: centre.id, esDemo: false, usuariId: cap.id, noms: [], proveidor: p });
    const TEXT = "1. Calendari\nEs parla del calendari i la propera reunió serà el 4 de desembre a les 13:30.";
    expect((await resumeixActa(bd, ctx(espia({ data: "2026-12-04", hora: "13:30" })), TEXT, "2026-11-20")).resum.propera_reunio).toEqual({ data: "2026-12-04", hora: "13:30" });
    expect((await resumeixActa(bd, ctx(espia({ data: "2026-11-01", hora: "13:30" })), TEXT, "2026-11-20")).resum.propera_reunio).toBeNull();
    expect((await resumeixActa(bd, ctx(espia({ data: "2026-02-31", hora: null })), TEXT, "2026-11-20")).resum.propera_reunio).toBeNull();
    expect((await resumeixActa(bd, ctx(espia({ data: "2026-12-04", hora: "tarda" })), TEXT, "2026-11-20")).resum.propera_reunio).toEqual({ data: "2026-12-04", hora: null });
    // La IA de demostració la troba al text.
    const demoR = await resumeixActa(bd, { centreId: demo.id, esDemo: true, usuariId: cap.id, noms: [] }, "1. Calendari\nEs revisa el calendari de proves. La propera reunió serà el 4/12 a les 13:30.", "2026-11-20");
    expect(demoR.resum.propera_reunio).toEqual({ data: "2026-12-04", hora: "13:30" });
  });
});
