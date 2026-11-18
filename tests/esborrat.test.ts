import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cursosPerEsborrar, esborrarCurs } from "../lib/db/esborrat";
import { crearLliurament, desarDeclaracio, desarFitxer, desarVersio } from "../lib/db/lliuraments";
import { crearSessioIa } from "../lib/db/registre-ia";
import type { Centre, Treball, Usuari } from "../lib/db/tipus";
import { calEsborrar, dataEsborrat, dataFiCurs } from "../lib/esborrat";
import { bd, creaCentre, creaUsuari, prepararBd, tancarBd } from "./bd";

describe("regla d'esborrat", () => {
  it("el curs es tanca el 31 d'agost del segon any", () => {
    expect(dataFiCurs("2026-2027")).toBe("2027-08-31");
    expect(dataFiCurs("2026-2028")).toBeNull();
    expect(dataFiCurs("curs actual")).toBeNull();
  });

  it("suma el termini en mesos i ajusta el final de mes", () => {
    expect(dataEsborrat("2026-2027", 12)).toBe("2028-08-31");
    expect(dataEsborrat("2026-2027", 6)).toBe("2028-02-29");
    expect(dataEsborrat("2027-2028", 6)).toBe("2029-02-28");
    expect(dataEsborrat("2026-2027", 1)).toBe("2027-09-30");
    expect(dataEsborrat("2026-2027", 0)).toBeNull();
  });

  it("només s'esborra a partir del dia que toca", () => {
    expect(calEsborrar("2024-2025", 12, "2026-08-30")).toBe(false);
    expect(calEsborrar("2024-2025", 12, "2026-08-31")).toBe(true);
    expect(calEsborrar("2026-2027", 12, "2026-11-16")).toBe(false);
  });
});

let centre: Centre;
let demo: Centre;
let antic: Treball;
let actual: Treball;
let deDemo: Treball;

async function treballAmbDades(c: Centre, alumne: Usuari, tutor: Usuari, curs: string): Promise<Treball> {
  const { rows } = await bd.query<Treball>(
    `INSERT INTO treballs (centre_id, alumne_id, tutor_id, curs, titol, classroom_lliurament_id) VALUES ($1, $2, $3, $4, 'Títol del treball', 'sub-1')
     RETURNING id, centre_id, alumne_id, tutor_id, grup_id, titol, curs, fase, estat, classroom_lliurament_id, creat_a`,
    [c.id, alumne.id, tutor.id, curs]);
  const t = rows[0]!;
  await crearSessioIa(bd, t.id, { data: "2025-01-10", eina: "Gemini", fase: "redaccio", us: ["revisio"], nivell: 2, preguntes: ["Pregunta"], decisio_alumne: "modificat", nota_propia: "Nota", resum_original: "Resum", origen: "manual", dades_personals: false, avisos: [] });
  await desarDeclaracio(bd, t.id, { contingut: { eines: "Gemini" }, sense_dades_tercers: true, nom_signatura: null });
  await desarFitxer(bd, t.id, { drive_id: "d1", nom: "TR", tipus: "tr", mime: "application/vnd.google-apps.document", modificat_a: null, paraules: 100 });
  await desarVersio(bd, t.id, { fitxer_id: "d1", revisio_id: "r1", data: "2025-01-10T10:00:00Z", paraules: 100 });
  await crearLliurament(bd, t.id, { lliurat_a: "2025-05-01T10:00:00Z", text_tr_xifrat: "v1.x.y.z", hash_tr: "h", paraules_tr: 100, dossier_xifrat: "v1.x.y.z", hash_dossier: "h", fitxers: [] });
  await bd.query(`INSERT INTO analisis (centre_id, treball_id, agent, versio_prompt, model, entrada_hash, estat) VALUES ($1, $2, 'A1', 'v1', 'demo', 'h', 'ok')`, [c.id, t.id]);
  return t;
}

const quants = async (taula: string, treballId: number) =>
  (await bd.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${taula} WHERE treball_id = $1`, [treballId])).rows[0]!.n;

beforeAll(async () => {
  await prepararBd();
  centre = await creaCentre("Institut Esborrat", "esborrat.invalid");
  const tutor = await creaUsuari(centre, "Tutor Esborrat", ["tutor"]);
  antic = await treballAmbDades(centre, await creaUsuari(centre, "Alumne Antic", ["alumne"]), tutor, "2024-2025");
  actual = await treballAmbDades(centre, await creaUsuari(centre, "Alumne Actual", ["alumne"]), tutor, "2026-2027");
  demo = await creaCentre("Demo Esborrat", "demo-esborrat.invalid", true);
  deDemo = await treballAmbDades(demo, await creaUsuari(demo, "Alumne Demo", ["alumne"]), await creaUsuari(demo, "Tutor Demo", ["tutor"]), "2024-2025");
});

afterAll(tancarBd);

describe("esborrat automàtic", () => {
  it("troba només els cursos caducats, mai la demo", async () => {
    const cursos = await cursosPerEsborrar(bd, "2026-11-16");
    expect(cursos.map((c) => [c.centre_id, c.curs])).toEqual([[centre.id, "2024-2025"]]);
  });

  it("en mode prova compta però no esborra res", async () => {
    const r = await esborrarCurs(bd, centre.id, "2024-2025", true);
    expect(r).toMatchObject({ treballs: 1, sessions: 1, declaracions: 1, lliuraments: 1, fitxers: 1, versions: 1, analisis: 1 });
    expect(await quants("sessions_ia", antic.id)).toBe(1);
  });

  it("esborra els documents del curs caducat i deixa la fila mínima del treball", async () => {
    await esborrarCurs(bd, centre.id, "2024-2025", false);
    for (const taula of ["sessions_ia", "declaracions", "lliuraments", "fitxers_treball", "versions_document", "analisis"]) {
      expect(await quants(taula, antic.id), taula).toBe(0);
    }
    const { rows } = await bd.query<{ titol: string; classroom_lliurament_id: string | null; alumne_id: number }>(
      `SELECT titol, classroom_lliurament_id, alumne_id FROM treballs WHERE id = $1`, [antic.id]);
    expect(rows[0]).toEqual({ titol: "", classroom_lliurament_id: null, alumne_id: antic.alumne_id });
  });

  it("no toca el curs actual ni la demo", async () => {
    expect(await quants("sessions_ia", actual.id)).toBe(1);
    expect(await quants("lliuraments", actual.id)).toBe(1);
    expect(await quants("sessions_ia", deDemo.id)).toBe(1);
    expect(await cursosPerEsborrar(bd, "2026-11-16")).toHaveLength(1);
  });
});
