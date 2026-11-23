import { NextResponse } from "next/server";
import { urlLloc } from "@/config/lloc";
import { crearPkce, googleConfigurat, redirectUri, SCOPES_PETICIO_ACTES, urlAutoritzacio } from "@/lib/auth/google";
import { posarEstat } from "@/lib/auth/oauth-galeta";
import { esPeticioSegura, getSessio } from "@/lib/auth/sessio";
import { aleatori } from "@/lib/xifrat";

/**
 * La coordinació connecta el compte de Google propi de Bitàcola (no el seu)
 * per desar les actes al Drive. Torna pel mateix punt de retorn que la
 * connexió del tutor: així no cal registrar cap adreça nova a Google.
 */
export async function GET(req: Request) {
  const sessio = await getSessio();
  if (!sessio || !sessio.usuari.rols.includes("coordinacio")) return NextResponse.redirect(`${urlLloc()}/entra`);
  if (sessio.centre.es_demo) return NextResponse.redirect(`${urlLloc()}/actes/organs?error=demo`);
  if (!googleConfigurat()) return NextResponse.redirect(`${urlLloc()}/actes/organs?error=configuracio`);
  const { verifier, challenge } = crearPkce();
  const state = aleatori(16);
  const compte = process.env.ACTES_COMPTE_DRIVE?.trim();
  const res = NextResponse.redirect(urlAutoritzacio({
    scopes: SCOPES_PETICIO_ACTES, redirect: redirectUri("/api/google/callback"), state, challenge, offline: true, triaCompte: true,
    ...(compte ? { loginHint: compte } : {}),
  }));
  posarEstat(res, { tipus: "actes", state, verifier, uid: sessio.usuari.id }, esPeticioSegura(req));
  return res;
}
