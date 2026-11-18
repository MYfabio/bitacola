import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { urlLloc } from "@/config/lloc";
import { GALETA_SESSIO } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { tancarSessio } from "@/lib/db/sessions";

/** Tanca la sessió (POST des d'un formulari, perquè un enllaç extern no la pugui tancar). */
export async function POST() {
  const jar = await cookies();
  await tancarSessio(pool(), jar.get(GALETA_SESSIO)?.value);
  const res = NextResponse.redirect(`${urlLloc()}/`, { status: 303 });
  res.cookies.set(GALETA_SESSIO, "", { path: "/", maxAge: 0 });
  return res;
}
