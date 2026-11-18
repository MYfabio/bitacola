import { NextResponse } from "next/server";
import { urlLloc } from "@/config/lloc";
import { accesDevActiu, camiInicial, esPeticioSegura, GALETA_SESSIO } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { crearSessio } from "@/lib/db/sessions";
import type { Usuari } from "@/lib/db/tipus";

/**
 * Accés de desenvolupament sense contrasenya. Només existeix fora de producció
 * i amb DEV_LOGIN=1; en qualsevol altre cas respon 404, com si no hi fos. Mai
 * dona accés al centre de demostració (aquell té la seva porta: /api/demo).
 */
export async function POST(req: Request) {
  if (!accesDevActiu()) return new NextResponse(null, { status: 404 });
  const fd = await req.formData();
  const usuariId = Number(fd.get("usuari_id"));
  const { rows } = await pool().query<Usuari>(
    `SELECT u.id, u.centre_id, u.correu, u.nom, u.rols, u.idioma, u.actiu FROM usuaris u JOIN centres c ON c.id = u.centre_id
     WHERE u.id = $1 AND u.actiu = TRUE AND c.es_demo = FALSE`,
    [usuariId],
  );
  const usuari = rows[0];
  if (!usuari) return NextResponse.redirect(`${urlLloc()}/entra?error=google`, { status: 303 });
  const { id, expira } = await crearSessio(pool(), usuari.id);
  const res = NextResponse.redirect(`${urlLloc()}${camiInicial(usuari.rols)}`, { status: 303 });
  res.cookies.set(GALETA_SESSIO, id, { httpOnly: true, secure: esPeticioSegura(req), sameSite: "lax", path: "/", expires: expira });
  return res;
}
