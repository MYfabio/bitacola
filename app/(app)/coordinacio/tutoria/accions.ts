"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErrorPermis } from "@/lib/auth/permisos";
import { requerirRol } from "@/lib/auth/sessio";
import { compteDriveDe } from "@/lib/db/actes";
import { pool } from "@/lib/db/client";
import { clientDriveActes } from "@/lib/google/compte-actes";
import { ErrorValidacio } from "@/lib/serveis/alumne";
import { canviaCarpetaTutoria } from "@/lib/serveis/tutoria";

/** El formulari és a «Òrgans i Drive», amb la resta de carpetes. */
const CAMI = "/actes/organs";

/** Desa la carpeta de tutoria i, si el compte de Bitàcola ja està connectat, comprova que hi pot escriure. */
export async function desaCarpetaTutoriaAccio(fd: FormData): Promise<void> {
  const sessio = await requerirRol("coordinacio");
  const valor = typeof fd.get("carpeta") === "string" ? String(fd.get("carpeta")) : "";
  let carpeta: string | null;
  try {
    carpeta = await canviaCarpetaTutoria(pool(), sessio, valor);
  } catch (e) {
    if (e instanceof ErrorPermis) redirect(`${CAMI}?avis=${e.codi}#tutoria`);
    if (e instanceof ErrorValidacio) redirect(`${CAMI}?avis=carpeta#tutoria`);
    throw e;
  }
  let accessible = true;
  if (carpeta && (await compteDriveDe(pool(), sessio.centre.id))?.estat === "activa") {
    try {
      accessible = (await (await clientDriveActes(pool(), sessio.centre.id)).carpeta(carpeta)).potEscriure;
    } catch {
      accessible = false;
    }
  }
  revalidatePath(CAMI);
  redirect(`${CAMI}?${accessible ? "ok=carpeta_tutoria" : "avis=carpeta_sense_acces"}#tutoria`);
}
