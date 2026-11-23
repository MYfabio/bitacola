import { z } from "zod";
import { esRegioUe, REGIO_VERTEX_PER_DEFECTE } from "@/lib/ia/config";
import { ErrorCredencials, llegeixCredencials } from "@/lib/ia/credencials";

/**
 * Validació de les variables d'entorn en arrencar (instrumentation.ts). En
 * producció l'app no arrenca amb un valor d'exemple, un secret curt o un accés
 * de desenvolupament obert. En local només avisa.
 */
const noExemple = (v: string) => !/canvia-aixo|el-teu-client-id/i.test(v);

const EsquemaProduccio = z.object({
  DATABASE_URL: z.string().startsWith("postgres").refine(noExemple),
  SITE_URL: z.string().startsWith("https://"),
  SESSION_SECRET: z.string().min(32).refine(noExemple),
  TOKEN_ENCRYPTION_KEY: z.string().refine((v) => Buffer.from(v, "base64").length === 32, "ha de ser 32 bytes en base64"),
  GOOGLE_CLIENT_ID: z.string().endsWith(".apps.googleusercontent.com").refine(noExemple),
  GOOGLE_CLIENT_SECRET: z.string().min(10).refine(noExemple),
  CRON_SECRET: z.string().min(24).refine(noExemple),
  // L'accés de desenvolupament no pot arribar mai a producció.
  DEV_LOGIN: z.enum(["", "0"]).optional(),
  ALLOW_DEMO_SEED: z.enum(["", "0"]).optional(),
  // En producció el proveïdor d'IA es tria explícitament: res de demo per oblit.
  IA_PROVIDER: z.enum(["vertex", "anthropic", "demo"]),
  GOOGLE_CLOUD_PROJECT: z.string().optional(),
  GOOGLE_CLOUD_LOCATION: z.string().optional(),
  GOOGLE_APPLICATION_CREDENTIALS: z.string().optional(),
  GOOGLE_CREDENTIALS_JSON: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
}).superRefine((env, ctx) => {
  const falta = (camp: string, message: string) => ctx.addIssue({ code: "custom", path: [camp], message });
  if (env.IA_PROVIDER === "vertex") {
    if (!env.GOOGLE_CLOUD_PROJECT?.trim() || !noExemple(env.GOOGLE_CLOUD_PROJECT) || /id-del-projecte/.test(env.GOOGLE_CLOUD_PROJECT)) {
      falta("GOOGLE_CLOUD_PROJECT", "cal l'identificador del projecte de Google Cloud");
    }
    // Les dades de menors no surten de la UE: mai `global` ni regions de fora.
    if (!esRegioUe(env.GOOGLE_CLOUD_LOCATION?.trim() || REGIO_VERTEX_PER_DEFECTE)) {
      falta("GOOGLE_CLOUD_LOCATION", "ha de ser una regió de la UE (europe-… o eu)");
    }
    // El compte de servei: el contingut del JSON en una variable (Railway) o la ruta del fitxer (servidor del centre).
    if (env.GOOGLE_CREDENTIALS_JSON?.trim()) {
      try {
        llegeixCredencials(env.GOOGLE_CREDENTIALS_JSON);
      } catch (e) {
        const motiu = e instanceof ErrorCredencials ? e.motiu : "format";
        falta("GOOGLE_CREDENTIALS_JSON", motiu === "tipus" ? "ha de ser d'un compte de servei (type: service_account)"
          : motiu === "incompletes" ? "hi falten client_email o private_key" : "no és un JSON vàlid (ni en base64)");
      }
    } else if (!env.GOOGLE_APPLICATION_CREDENTIALS?.trim()) {
      falta("GOOGLE_CREDENTIALS_JSON", "cal el JSON del compte de servei (o la ruta del fitxer a GOOGLE_APPLICATION_CREDENTIALS)");
    }
  }
  if (env.IA_PROVIDER === "anthropic" && (env.ANTHROPIC_API_KEY?.trim().length ?? 0) < 20) {
    falta("ANTHROPIC_API_KEY", "cal la clau de l'API d'Anthropic");
  }
});

export function validaEntorn(env: NodeJS.ProcessEnv = process.env): { ok: boolean; errors: string[] } {
  const r = EsquemaProduccio.safeParse(env);
  if (r.success) return { ok: true, errors: [] };
  // Només noms de variables i el motiu: mai el valor.
  return { ok: false, errors: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) };
}

export function comprovaEntornEnArrencar(): void {
  const { ok, errors } = validaEntorn();
  if (ok) return;
  if (process.env.NODE_ENV === "production") {
    throw new Error(`Variables d'entorn no vàlides:\n- ${errors.join("\n- ")}`);
  }
  console.warn(`[entorn] En producció aquestes variables impedirien arrencar:\n- ${errors.join("\n- ")}`);
}
