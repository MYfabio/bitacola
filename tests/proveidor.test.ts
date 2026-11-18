import { afterEach, describe, expect, it } from "vitest";
import { esRegioUe, MODEL_PER_DEFECTE, proveidorConfigurat } from "../lib/ia/config";
import { esquemaA1 } from "../lib/ia/esquemes";
import { esquemaPerVertex, triaFlashEstable, triaProveidor } from "../lib/ia/proveidor";

/** Tria del proveïdor i esquema per a Vertex, sense cap crida a l'exterior. */
const VARIABLES = ["IA_PROVIDER", "ANTHROPIC_API_KEY", "GOOGLE_CLOUD_PROJECT", "GOOGLE_CLOUD_LOCATION"] as const;
afterEach(() => { for (const v of VARIABLES) delete process.env[v]; });

describe("tria del proveïdor", () => {
  it("sense IA_PROVIDER: Anthropic si hi ha clau i, si no, la demo", () => {
    expect(proveidorConfigurat({})).toBe("demo");
    expect(proveidorConfigurat({ ANTHROPIC_API_KEY: "sk-ant-x" })).toBe("anthropic");
    expect(proveidorConfigurat({ IA_PROVIDER: "vertex", ANTHROPIC_API_KEY: "sk-ant-x" })).toBe("vertex");
    expect(proveidorConfigurat({ IA_PROVIDER: "demo", ANTHROPIC_API_KEY: "sk-ant-x" })).toBe("demo");
  });

  it("el centre de demostració sempre fa servir la demo", () => {
    process.env.IA_PROVIDER = "vertex";
    process.env.GOOGLE_CLOUD_PROJECT = "projecte-prova";
    expect(triaProveidor(true).nom).toBe("demo");
    expect(triaProveidor(false).nom).toBe("vertex");
  });

  it("si falta la configuració, falla en lloc de fer servir la demo en silenci", async () => {
    process.env.IA_PROVIDER = "vertex";
    const p = triaProveidor(false);
    expect(p.nom).toBe("vertex");
    await expect(p.genera({ agent: "A1", model: "m", sistema: "", document: "", esquema: esquemaA1("tr"), timeoutMs: 1000 })).rejects.toMatchObject({ codi: "servei" });
  });

  it("Vertex només en regions de la UE", async () => {
    expect(esRegioUe("europe-west1")).toBe(true);
    expect(esRegioUe("europe-southwest1")).toBe(true);
    expect(esRegioUe("eu")).toBe(true);
    expect(esRegioUe("global")).toBe(false);
    expect(esRegioUe("us-central1")).toBe(false);
    process.env.IA_PROVIDER = "vertex";
    process.env.GOOGLE_CLOUD_PROJECT = "projecte-prova";
    process.env.GOOGLE_CLOUD_LOCATION = "global";
    await expect(triaProveidor(false).genera({ agent: "A1", model: "m", sistema: "", document: "", esquema: esquemaA1("tr"), timeoutMs: 1000 })).rejects.toMatchObject({ codi: "servei" });
  });

  it("el model per defecte depèn del proveïdor", () => {
    expect(MODEL_PER_DEFECTE.anthropic).toBe("claude-haiku-5-5");
    expect(MODEL_PER_DEFECTE.vertex).toMatch(/^gemini-\d/);
    expect(MODEL_PER_DEFECTE.vertex).not.toBe("gemini-2.5-flash");
  });
});

describe("Vertex", () => {
  it("l'esquema JSON porta les fases del tipus de treball i no porta $schema", () => {
    const tr = esquemaPerVertex(esquemaA1("tr"));
    expect(tr.$schema).toBeUndefined();
    expect(tr.type).toBe("object");
    expect(JSON.stringify(tr)).toContain("marc_teoric");
    const altre = JSON.stringify(esquemaPerVertex(esquemaA1("altre")));
    expect(altre).toContain("planificacio");
    expect(altre).not.toContain("marc_teoric");
  });

  it("si el model ja no hi és, tria el Flash estable més nou", () => {
    const noms = ["gemini-2.5-flash", "gemini-3.5-flash", "gemini-3.8-flash", "gemini-3.8-flash-cyber", "gemini-3.5-flash-lite", "gemini-3.8-pro"];
    expect(triaFlashEstable(noms)).toBe("gemini-3.8-flash");
    expect(triaFlashEstable(noms, "gemini-3.8-flash")).toBe("gemini-3.5-flash");
    expect(triaFlashEstable(["gemini-3.8-pro"])).toBeNull();
  });
});
