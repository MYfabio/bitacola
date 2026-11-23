import "server-only";
import { NextResponse } from "next/server";
import { urlLloc } from "@/config/lloc";
import { desaCompteDrive } from "@/lib/db/actes";
import { pool } from "@/lib/db/client";
import { registrarAccio } from "@/lib/db/registre";
import { motiuRebuigCompteActes } from "@/lib/actes/domini";
import { normalitzaCorreu } from "@/lib/domini";
import { xifrar } from "@/lib/xifrat";
import { bescanviarCodi, correuDelToken, redirectUri, revocarToken, teScopeActes } from "./google";
import { esborrarEstat, type EstatOAuth } from "./oauth-galeta";
import type { Sessio } from "./sessio";

function tornar(codi?: string) {
  const res = NextResponse.redirect(`${urlLloc()}/actes/organs${codi ? `?error=${codi}` : "?ok=drive_connectat"}#drive`);
  esborrarEstat(res);
  return res;
}

/** Tornada del consentiment del compte de Bitàcola. Només es desa el refresh token, xifrat. */
export async function completaConnexioActes(sessio: Sessio | null, estat: EstatOAuth, code: string | null): Promise<NextResponse> {
  if (!sessio || !sessio.usuari.rols.includes("coordinacio") || sessio.centre.es_demo) return NextResponse.redirect(`${urlLloc()}/entra`);
  if (estat.uid !== sessio.usuari.id) return tornar("estat");
  if (!code) return tornar("permisos");
  try {
    const tokens = await bescanviarCodi(code, estat.verifier, redirectUri("/api/google/callback"));
    if (!teScopeActes(tokens.scope) || !tokens.refresh_token) {
      if (tokens.refresh_token) await revocarToken(tokens.refresh_token);
      return tornar("permisos");
    }
    const correu = await correuDelToken(tokens.access_token);
    const motiu = correu
      ? motiuRebuigCompteActes(correu, { domini: sessio.centre.domini_google, correuSessio: sessio.usuari.correu, esperat: process.env.ACTES_COMPTE_DRIVE?.trim() || undefined })
      : "compte_domini";
    if (!correu || motiu) {
      await revocarToken(tokens.refresh_token);
      return tornar(motiu ?? "compte_domini");
    }
    await desaCompteDrive(pool(), sessio.centre.id, sessio.usuari.id, {
      correu_google: normalitzaCorreu(correu), refresh_token_xifrat: xifrar(tokens.refresh_token), scopes: (tokens.scope ?? "").slice(0, 2000),
    });
    await registrarAccio(pool(), sessio.centre.id, sessio.usuari.id, "connecta_drive_actes");
    return tornar();
  } catch (e) {
    console.error("Compte de Drive de les actes:", e instanceof Error ? e.message : "error");
    return tornar("google");
  }
}
