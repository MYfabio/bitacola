// Comprova que Vertex AI respon amb la configuració del servidor, abans d'obrir
// l'app a l'alumnat. Envia un text inventat (cap dada de ningú).
//
//   docker compose exec app node scripts/prova-vertex.mjs
//
// Llegeix GOOGLE_CLOUD_PROJECT, GOOGLE_CLOUD_LOCATION, AI_MODEL_PETIT i el fitxer
// de GOOGLE_APPLICATION_CREDENTIALS. No mostra cap credencial.
import { existsSync } from "node:fs";
import { GoogleGenAI } from "@google/genai";

try { process.loadEnvFile(".env.local"); } catch { /* al servidor les variables ja hi són */ }

const projecte = process.env.GOOGLE_CLOUD_PROJECT?.trim();
const regio = process.env.GOOGLE_CLOUD_LOCATION?.trim() || "europe-west1";
const model = process.env.AI_MODEL_PETIT?.trim() || "gemini-3.5-flash";
const credencials = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();

const errors = [];
if (process.env.IA_PROVIDER !== "vertex") errors.push("IA_PROVIDER no és «vertex»");
if (!projecte) errors.push("falta GOOGLE_CLOUD_PROJECT");
if (!(regio === "eu" || /^europe-[a-z]+\d+$/.test(regio))) errors.push(`GOOGLE_CLOUD_LOCATION=${regio} no és una regió de la UE`);
if (!credencials) errors.push("falta GOOGLE_APPLICATION_CREDENTIALS");
else if (!existsSync(credencials)) errors.push(`no es troba el fitxer de credencials (${credencials}) o no es pot llegir`);
if (errors.length) { console.error(`Configuració incompleta:\n- ${errors.join("\n- ")}`); process.exit(1); }

console.log(`Projecte: ${projecte}\nRegió: ${regio}\nModel: ${model}`);
const ai = new GoogleGenAI({ vertexai: true, project: projecte, location: regio });
try {
  const r = await ai.models.generateContent({
    model,
    contents: "Respon només amb un objecte JSON {\"ok\": true}.",
    config: {
      responseMimeType: "application/json",
      responseJsonSchema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] },
      maxOutputTokens: 200,
      abortSignal: AbortSignal.timeout(30000),
    },
  });
  console.log(`Resposta: ${r.text}\nTokens: ${r.usageMetadata?.promptTokenCount ?? 0} d'entrada, ${r.usageMetadata?.candidatesTokenCount ?? 0} de sortida`);
  console.log("Vertex AI respon correctament.");
} catch (e) {
  const estat = e && typeof e === "object" && "status" in e ? e.status : null;
  console.error(`Error${estat ? ` ${estat}` : ""}: ${String(e?.message ?? e).slice(0, 400)}`);
  if (estat === 404) {
    console.error("El model no és disponible en aquesta regió o ja s'ha retirat. Proveu un altre model a AI_MODEL_PETIT (p. ex. gemini-3.8-flash) o GOOGLE_CLOUD_LOCATION=eu. Mai «global».");
    try {
      const noms = [];
      for await (const m of await ai.models.list({ config: { queryBase: true, pageSize: 100 } })) {
        const n = m.name?.split("/").pop();
        if (n && /^gemini-.*flash/.test(n)) noms.push(n);
        if (noms.length > 40) break;
      }
      if (noms.length) console.error(`Models Flash que veu aquest projecte: ${noms.join(", ")}`);
    } catch { /* la llista és només una ajuda */ }
  }
  if (estat === 403) console.error("El compte de servei no té el rol «Usuari de Vertex AI» (roles/aiplatform.user) o l'API Vertex AI no està activada al projecte.");
  process.exit(1);
}
