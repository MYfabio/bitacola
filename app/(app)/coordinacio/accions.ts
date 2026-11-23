"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorPermis } from "@/lib/auth/permisos";
import { requerirRol } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { ErrorValidacio } from "@/lib/serveis/alumne";
import { afegeixDocent, canviaRolsDocent, desaConfiguracio } from "@/lib/serveis/docent";

const CAMI = "/coordinacio/configuracio";

function text(fd: FormData, clau: string): string {
  const v = fd.get(clau);
  return typeof v === "string" ? v.trim() : "";
}

function avis(e: unknown): string | null {
  if (e instanceof ErrorPermis) return e.codi;
  if (e instanceof ErrorValidacio) {
    if (e.camps.includes("correu")) return "correu";
    if (e.camps.includes("coordinacio")) return "coordinacio";
    if (e.camps.includes("data_inici")) return "dates";
    return "validacio";
  }
  return null;
}

/** La configuració del centre i els rols: coordinació o admin. */
const requerirGestio = () => requerirRol("coordinacio", "admin");

export async function desaConfiguracioAccio(fd: FormData): Promise<void> {
  const sessio = await requerirGestio();
  try {
    await desaConfiguracio(pool(), sessio, {
      curs_actiu: text(fd, "curs_actiu"),
      data_inici: text(fd, "data_inici"),
      data_lliurament: text(fd, "data_lliurament"),
      idioma_defecte: text(fd, "idioma_defecte"),
      termini_esborrat_mesos: text(fd, "termini_esborrat_mesos"),
      llindar_salt_paraules: text(fd, "llindar_salt_paraules"),
      llindar_salt_minuts: text(fd, "llindar_salt_minuts"),
    });
  } catch (e) {
    const c = avis(e);
    if (c) redirect(`${CAMI}?avis=${c}`);
    throw e;
  }
  revalidatePath("/", "layout");
  redirect(`${CAMI}?ok=configuracio`);
}

export async function canviaRolsAccio(fd: FormData): Promise<void> {
  const sessio = await requerirGestio();
  try {
    await canviaRolsDocent(pool(), sessio, Number(text(fd, "usuari_id")), { docent: fd.get("docent") === "on", tutor: fd.get("tutor") === "on", coordinacio: fd.get("coordinacio") === "on" });
  } catch (e) {
    const c = avis(e);
    if (c) redirect(`${CAMI}?avis=${c}#docents`);
    throw e;
  }
  revalidatePath(CAMI);
  redirect(`${CAMI}?ok=rols#docents`);
}

export async function afegeixDocentAccio(fd: FormData): Promise<void> {
  const sessio = await requerirGestio();
  try {
    await afegeixDocent(pool(), sessio, text(fd, "correu"), text(fd, "rol") === "coordinacio" ? "coordinacio" : text(fd, "rol") === "docent" ? "docent" : "tutor");
  } catch (e) {
    const c = avis(e);
    if (c) redirect(`${CAMI}?avis=${c}#docents`);
    throw e;
  }
  revalidatePath(CAMI);
  redirect(`${CAMI}?ok=docent#docents`);
}
