import { NextResponse } from "next/server";
import { urlLloc } from "@/config/lloc";
import { camiInicial, demoActiva, esPeticioSegura, GALETA_SESSIO } from "@/lib/auth/sessio";
import { centreDemo } from "@/lib/db/centres";
import { pool } from "@/lib/db/client";
import { crearSessio } from "@/lib/db/sessions";
import type { Usuari } from "@/lib/db/tipus";
import { esRol } from "@/lib/domini";

/**
 * Entrada a la demo pública: obre una sessió com una persona FICTÍCIA del
 * centre de demostració, amb el rol triat. Aquell centre és de només lectura
 * (lib/auth/permisos.ts) i no envia cap correu. Amb DEMO_ENABLED absent no existeix.
 */
export async function POST(req: Request) {
  if (!demoActiva()) return new NextResponse(null, { status: 404 });
  const rol = (await req.formData()).get("rol");
  if (!esRol(rol)) return NextResponse.redirect(`${urlLloc()}/demo`, { status: 303 });
  const db = pool();
  const centre = await centreDemo(db);
  if (!centre) return NextResponse.redirect(`${urlLloc()}/demo?error=buida`, { status: 303 });
  // La primera persona del rol: l'alumna i el tutor amb més dades de la demo.
  const { rows } = await db.query<Usuari>(
    `SELECT id, centre_id, correu, nom, rols, idioma, actiu FROM usuaris WHERE centre_id = $1 AND $2 = ANY(rols) AND actiu = TRUE ORDER BY id LIMIT 1`,
    [centre.id, rol],
  );
  const usuari = rows[0];
  if (!usuari) return NextResponse.redirect(`${urlLloc()}/demo?error=buida`, { status: 303 });
  const { id, expira } = await crearSessio(db, usuari.id);
  const res = NextResponse.redirect(`${urlLloc()}${camiInicial(usuari.rols)}`, { status: 303 });
  res.cookies.set(GALETA_SESSIO, id, { httpOnly: true, secure: esPeticioSegura(req), sameSite: "lax", path: "/", expires: expira });
  return res;
}
