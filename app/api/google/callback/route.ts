import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { urlLloc } from "@/config/lloc";
import { completaConnexioActes } from "@/lib/auth/compte-actes";
import { bescanviarCodi, correuDelToken, redirectUri, revocarToken, scopesQueFalten } from "@/lib/auth/google";
import { esborrarEstat, GALETA_OAUTH, llegirEstat } from "@/lib/auth/oauth-galeta";
import { getSessio } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { desarConnexio } from "@/lib/db/connexions";
import { registrarAccio } from "@/lib/db/registre";
import { xifrar } from "@/lib/xifrat";

function tornar(codi?: string) {
  const res = NextResponse.redirect(`${urlLloc()}/tutor/connexio${codi ? `?error=${codi}` : "?ok=connectat"}`);
  // La galeta s'esborra abans de validar res més: un sol ús.
  esborrarEstat(res);
  return res;
}

/**
 * Tornada del consentiment de Classroom i Drive. S'exigeix que Google hagi
 * concedit tots els permisos demanats i que el compte que consent sigui el
 * mateix de la sessió oberta; si no, es revoca. Només es desa el refresh
 * token, xifrat.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const sessio = await getSessio();
  const jar = await cookies();
  // El mateix punt de retorn serveix per connectar el compte de Drive de les actes (coordinació).
  const estatActes = llegirEstat(jar.get(GALETA_OAUTH)?.value, "actes", url.searchParams.get("state"));
  if (estatActes) return completaConnexioActes(sessio, estatActes, url.searchParams.get("code"));
  if (!sessio || !sessio.usuari.rols.includes("tutor") || sessio.centre.es_demo) return NextResponse.redirect(`${urlLloc()}/entra`);
  const estat = llegirEstat(jar.get(GALETA_OAUTH)?.value, "recollida", url.searchParams.get("state"));
  if (!estat || estat.uid !== sessio.usuari.id) return tornar("estat");
  const code = url.searchParams.get("code");
  if (!code) return tornar("permisos");

  try {
    const tokens = await bescanviarCodi(code, estat.verifier, redirectUri("/api/google/callback"));
    const falten = scopesQueFalten(tokens.scope);
    if (falten.length > 0 || !tokens.refresh_token) {
      // Només els noms dels permisos (no són dades personals), per saber què ha fallat.
      console.warn("Connexió Google: falten permisos:", falten.map((s) => s.split("/").pop()).join(", ") || "refresh_token");
      if (tokens.refresh_token) await revocarToken(tokens.refresh_token);
      return tornar("permisos");
    }
    const correu = await correuDelToken(tokens.access_token);
    if (!correu || correu.toLowerCase() !== sessio.usuari.correu) {
      await revocarToken(tokens.refresh_token);
      return tornar("compte");
    }
    await desarConnexio(pool(), sessio.centre.id, sessio.usuari.id, {
      correu_google: correu.toLowerCase(), refresh_token_xifrat: xifrar(tokens.refresh_token), scopes: (tokens.scope ?? "").slice(0, 2000),
    });
    await registrarAccio(pool(), sessio.centre.id, sessio.usuari.id, "connecta_google");
    return tornar();
  } catch (e) {
    console.error("Connexió Google:", e instanceof Error ? e.message : "error");
    return tornar("google");
  }
}
