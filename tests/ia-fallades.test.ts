import { afterEach, describe, expect, it, vi } from "vitest";
import { calAvisar, enviarAvisIA } from "@/lib/ia/fallades";

describe("avís de fallada de la IA", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("un avís per proveïdor, motiu i minut", () => {
    expect(calAvisar("anthropic:temps", 1e12)).toBe(true);
    expect(calAvisar("anthropic:temps", 1e12 + 1000)).toBe(false);
    expect(calAvisar("vertex:temps", 1e12 + 1000)).toBe(true);
  });

  it("sense configuració no envia res", async () => {
    vi.stubEnv("N8N_WEBHOOK_URL", "");
    vi.stubEnv("AULAIA_WEBHOOK_SECRET", "");
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await enviarAvisIA("temps", { proveidor: "anthropic", model: "m", agent: "A1" })).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it("envia signat i només amb motiu, proveïdor, model i agent", async () => {
    vi.stubEnv("N8N_WEBHOOK_URL", "https://n8n.example.test/webhook");
    vi.stubEnv("AULAIA_WEBHOOK_SECRET", "secret-de-prova");
    const f = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", f);
    expect(await enviarAvisIA("format", { proveidor: "vertex", model: "gemini-3.5-flash", agent: "A2" })).toBe(true);
    const opcions = f.mock.calls[0]![1] as { body: string; headers: Record<string, string> };
    const cos = JSON.parse(opcions.body);
    expect(cos).toMatchObject({ app: "bitacola", tipus: "error", centre: null, datos: { on: "ia", motiu: "format", proveidor: "vertex", model: "gemini-3.5-flash", agent: "A2" } });
    expect(opcions.headers["X-Aulaia-Signature"]).toMatch(/^[0-9a-f]{64}$/);
  });
});
