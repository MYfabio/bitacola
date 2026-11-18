import { NextResponse } from "next/server";
import { getSessio } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { canviarIdioma } from "@/lib/db/usuaris";
import { esIdioma, GALETA_IDIOMA } from "@/lib/i18n";

/** Desa la preferència d'idioma: a la galeta i, si hi ha sessió d'un centre real, a l'usuari. */
export async function POST(req: Request) {
  const cos = (await req.json().catch(() => ({}))) as { idioma?: unknown };
  if (!esIdioma(cos.idioma)) return NextResponse.json({ ok: false }, { status: 400 });
  const sessio = await getSessio();
  // A la demo no s'escriu res: l'idioma viu només a la galeta del visitant.
  if (sessio && !sessio.centre.es_demo) await canviarIdioma(pool(), sessio.usuari.id, cos.idioma);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(GALETA_IDIOMA, cos.idioma, { path: "/", maxAge: 31536000, sameSite: "lax" });
  return res;
}
