import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { urlLloc } from "@/config/lloc";
import { bescanviarCodi, llegirIdToken, redirectUri } from "@/lib/auth/google";
import { esborrarEstat, GALETA_OAUTH, llegirEstat } from "@/lib/auth/oauth-galeta";
import { camiInicial, esPeticioSegura, GALETA_SESSIO } from "@/lib/auth/sessio";
import { centrePerDomini } from "@/lib/db/centres";
import { pool } from "@/lib/db/client";
import { crearSessio } from "@/lib/db/sessions";
import { assegurarUsuari, registrarAcces } from "@/lib/db/usuaris";
import { dominiDe } from "@/lib/domini";

function error(codi: string) {
  const res = NextResponse.redirect(`${urlLloc()}/entra?error=${codi}`);
  esborrarEstat(res);
  return res;
}

/**
 * Tornada de Google. La regla del domini es comprova AL SERVIDOR, amb tres
 * condicions: correu verificat, el `hd` (domini del Workspace) coincideix amb
 * el del correu, i aquest domini és el d'un centre donat d'alta. Un compte
 * personal de Gmail no entra mai. El centre de demostració tampoc s'obre per
 * aquí.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const estat = llegirEstat(jar.get(GALETA_OAUTH)?.value, "entrada", url.searchParams.get("state"));
  if (!estat) return error("estat");
  const code = url.searchParams.get("code");
  if (!code) return error("google");

  let identitat;
  try {
    const tokens = await bescanviarCodi(code, estat.verifier, redirectUri("/api/auth/google/callback"));
    if (!tokens.id_token) return error("google");
    identitat = llegirIdToken(tokens.id_token);
  } catch (e) {
    console.error("OAuth Google:", e instanceof Error ? e.message : "error");
    return error("google");
  }
  if (!identitat.email_verified) return error("verificat");

  const correu = identitat.email.toLowerCase();
  const domini = dominiDe(correu);
  // Sense `hd` és un compte personal: no és de cap Workspace.
  if (!identitat.hd || identitat.hd.toLowerCase() !== domini) return error("domini");

  const db = pool();
  const centre = await centrePerDomini(db, domini);
  if (!centre || centre.es_demo) return error("domini");

  try {
    const usuari = await assegurarUsuari(db, centre.id, { correu, nom: identitat.name, google_sub: identitat.sub });
    if (!usuari.actiu) return error("inactiu");
    await registrarAcces(db, usuari.id);
    const { id, expira } = await crearSessio(db, usuari.id);
    const res = NextResponse.redirect(`${urlLloc()}${camiInicial(usuari.rols)}`);
    res.cookies.set(GALETA_SESSIO, id, { httpOnly: true, secure: esPeticioSegura(req), sameSite: "lax", path: "/", expires: expira });
    esborrarEstat(res);
    return res;
  } catch (e) {
    console.error("Sessió:", e instanceof Error ? e.message : "error");
    return error("google");
  }
}
