import "server-only";
import type { NextResponse } from "next/server";
import { signar, verificar } from "@/lib/xifrat";

/** Galeta efímera signada amb l'estat d'un flux OAuth en curs (10 minuts). */
export const GALETA_OAUTH = "bitacola_oauth";

export interface EstatOAuth {
  /** entrada: inici de sessió; recollida: Classroom i Drive del tutor; actes: compte de Drive de Bitàcola. */
  tipus: "entrada" | "recollida" | "actes";
  state: string;
  verifier: string;
  /** Per a la recollida: usuari que ha iniciat el flux. */
  uid?: number;
  exp: number;
}

export function posarEstat(res: NextResponse, estat: Omit<EstatOAuth, "exp">, segura: boolean) {
  res.cookies.set(GALETA_OAUTH, signar({ ...estat, exp: Date.now() + 10 * 60 * 1000 }), {
    httpOnly: true, secure: segura, sameSite: "lax", path: "/api", maxAge: 600,
  });
}

export function llegirEstat(valor: string | undefined, tipus: EstatOAuth["tipus"], state: string | null): EstatOAuth | null {
  const e = verificar<EstatOAuth>(valor);
  if (!e || e.tipus !== tipus || !state || e.state !== state || e.exp < Date.now()) return null;
  return e;
}

export function esborrarEstat(res: NextResponse) {
  res.cookies.set(GALETA_OAUTH, "", { path: "/api", maxAge: 0 });
}
