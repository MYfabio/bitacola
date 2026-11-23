import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { IDIOMA_DEFECTE, type Idioma } from "@/config/lloc";
import { pool } from "@/lib/db/client";
import { centrePerId } from "@/lib/db/centres";
import { usuariDeSessio } from "@/lib/db/sessions";
import type { Centre, Usuari } from "@/lib/db/tipus";
import type { Rol } from "@/lib/domini";
import { esIdioma, GALETA_IDIOMA } from "@/lib/i18n";
import type { Actor } from "./permisos";

export const GALETA_SESSIO = "bitacola_sessio";

export interface Sessio extends Actor {
  usuari: Usuari;
  centre: Centre;
  idioma: Idioma;
}

/** Idioma de qui no té sessió: galeta o català. */
export async function idiomaPublic(): Promise<Idioma> {
  const galeta = (await cookies()).get(GALETA_IDIOMA)?.value;
  return esIdioma(galeta) ? galeta : IDIOMA_DEFECTE;
}

/** Sessió de la petició actual (memoritzada per petició). */
export const getSessio = cache(async (): Promise<Sessio | null> => {
  const jar = await cookies();
  const usuari = await usuariDeSessio(pool(), jar.get(GALETA_SESSIO)?.value);
  if (!usuari) return null;
  const centre = await centrePerId(pool(), usuari.centre_id);
  if (!centre) return null;
  // La demo només existeix si està activada: apagar-la tanca les sessions de demo.
  if (centre.es_demo && !demoActiva()) return null;
  // Idioma: preferència de l'usuari → galeta → idioma del centre.
  const galeta = jar.get(GALETA_IDIOMA)?.value;
  const idioma = usuari.idioma ?? (esIdioma(galeta) ? galeta : centre.idioma_defecte);
  return { usuari, centre, idioma };
});

export async function idiomaActual(): Promise<Idioma> {
  const s = await getSessio();
  return s ? s.idioma : idiomaPublic();
}

export async function requerirSessio(): Promise<Sessio> {
  const s = await getSessio();
  if (!s) redirect("/entra");
  return s;
}

/** Sessió amb un dels rols indicats; si no, cap a la pantalla inicial del seu rol. */
export async function requerirRol(...rols: Rol[]): Promise<Sessio> {
  const s = await requerirSessio();
  if (!rols.some((r) => s.usuari.rols.includes(r))) redirect(camiInicial(s.usuari.rols));
  return s;
}

/** On aterra cada rol en entrar. */
export function camiInicial(rols: Rol[]): string {
  if (rols.includes("tutor")) return "/tutor";
  if (rols.includes("coordinacio")) return "/coordinacio";
  if (rols.includes("docent")) return "/actes";
  if (rols.includes("admin")) return "/coordinacio/usuaris";
  return "/alumne";
}

/** Demo pública: només si la variable diu explícitament que sí. Absent = apagada. */
export function demoActiva(): boolean {
  return process.env.DEMO_ENABLED === "1";
}

/** Accés de desarrollament sense contrasenya: mai en producció i només amb bandera explícita. */
export function accesDevActiu(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.DEV_LOGIN === "1";
}

export function esPeticioSegura(req: Request): boolean {
  return req.headers.get("x-forwarded-proto") === "https" || new URL(req.url).protocol === "https:";
}
