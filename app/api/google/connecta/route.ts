import { NextResponse } from "next/server";
import { urlLloc } from "@/config/lloc";
import { crearPkce, googleConfigurat, redirectUri, SCOPES_PETICIO_RECOLLIDA, urlAutoritzacio } from "@/lib/auth/google";
import { posarEstat } from "@/lib/auth/oauth-galeta";
import { esPeticioSegura, getSessio } from "@/lib/auth/sessio";
import { aleatori } from "@/lib/xifrat";

/** Connexió del tutor amb Classroom i Drive: segon consentiment, només de lectura. */
export async function GET(req: Request) {
  const sessio = await getSessio();
  if (!sessio || !sessio.usuari.rols.includes("tutor")) return NextResponse.redirect(`${urlLloc()}/entra`);
  if (sessio.centre.es_demo) return NextResponse.redirect(`${urlLloc()}/tutor/connexio?error=demo`);
  if (!googleConfigurat()) return NextResponse.redirect(`${urlLloc()}/tutor/connexio?error=configuracio`);
  const { verifier, challenge } = crearPkce();
  const state = aleatori(16);
  const res = NextResponse.redirect(urlAutoritzacio({
    scopes: SCOPES_PETICIO_RECOLLIDA, redirect: redirectUri("/api/google/callback"), state, challenge, offline: true, loginHint: sessio.usuari.correu,
  }));
  posarEstat(res, { tipus: "recollida", state, verifier, uid: sessio.usuari.id }, esPeticioSegura(req));
  return res;
}
