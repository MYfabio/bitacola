import { NextResponse } from "next/server";
import { urlLloc } from "@/config/lloc";
import { crearPkce, googleConfigurat, redirectUri, SCOPES_ENTRADA, urlAutoritzacio } from "@/lib/auth/google";
import { posarEstat } from "@/lib/auth/oauth-galeta";
import { esPeticioSegura } from "@/lib/auth/sessio";
import { aleatori } from "@/lib/xifrat";

/** Inici de sessió: cap a Google amb PKCE i un `state` signat en una galeta. */
export async function GET(req: Request) {
  if (!googleConfigurat()) return NextResponse.redirect(`${urlLloc()}/entra?error=configuracio`);
  const { verifier, challenge } = crearPkce();
  const state = aleatori(16);
  const res = NextResponse.redirect(urlAutoritzacio({ scopes: SCOPES_ENTRADA, redirect: redirectUri("/api/auth/google/callback"), state, challenge }));
  posarEstat(res, { tipus: "entrada", state, verifier }, esPeticioSegura(req));
  return res;
}
