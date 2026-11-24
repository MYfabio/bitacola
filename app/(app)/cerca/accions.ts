"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requerirRol } from "@/lib/auth/sessio";
import { filtreAGaleta, GALETA_CERCA, llegeixFiltre, MINUTS_CERCA } from "@/lib/serveis/cerca";

// En producció sempre hi ha https (Railway); en local, http.
const opcions = (maxAge: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/cerca", maxAge });

function camp(fd: FormData, clau: string): string | undefined {
  const v = fd.get(clau);
  return typeof v === "string" ? v : undefined;
}

/**
 * Desa el que es vol buscar i obre la pàgina de resultats. El text (sovint el
 * nom d'un alumne) no va a l'adreça: queda uns minuts en una galeta que només
 * llegeix el servidor. Què pot trobar cadascú ho decideix el servei.
 */
export async function cercaAccio(fd: FormData): Promise<void> {
  await requerirRol("docent", "tutor", "coordinacio");
  const filtre = llegeixFiltre({ q: camp(fd, "q"), tipus: camp(fd, "tipus"), des: camp(fd, "des"), fins: camp(fd, "fins") });
  (await cookies()).set(GALETA_CERCA, filtreAGaleta(filtre), opcions(MINUTS_CERCA * 60));
  redirect("/cerca");
}

export async function netejaCercaAccio(): Promise<void> {
  await requerirRol("docent", "tutor", "coordinacio");
  (await cookies()).set(GALETA_CERCA, "", opcions(0));
  redirect("/cerca");
}
