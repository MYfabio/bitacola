/** Entorn dels tests: claus aleatòries (mai les reals) i res de claus ni configuració de proveïdors. */
import { randomBytes } from "node:crypto";

process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.SESSION_SECRET = randomBytes(48).toString("base64");
for (const v of ["ANTHROPIC_API_KEY", "IA_PROVIDER", "AI_MODEL_PETIT", "GOOGLE_CLOUD_PROJECT", "GOOGLE_CLOUD_LOCATION", "GOOGLE_APPLICATION_CREDENTIALS", "GOOGLE_CREDENTIALS_JSON", "COORDINACIO_EMAILS"]) {
  delete process.env[v];
}
