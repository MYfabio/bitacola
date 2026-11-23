import type { Rol } from "@/lib/domini";
import type { Clau } from "@/lib/i18n";

/** Galeta de la preferència «menú lateral amagat» (la llegeix el servidor i l'escriu el navegador). */
export const GALETA_MENU = "bitacola_menu";

export type Seccio = "coordinacio" | "configuracio";

interface Pestanya {
  href: string;
  clau: Clau;
  /** Rols que la veuen (algun d'ells). */
  rols: Rol[];
}

/**
 * Pantalles que comparteixen UNA sola entrada del menú lateral i es trien amb
 * pestanyes a dins. Així el menú no creix cada vegada que hi ha una pantalla nova.
 */
const SECCIONS: Record<Seccio, Pestanya[]> = {
  coordinacio: [
    { href: "/coordinacio", clau: "nav.curs", rols: ["coordinacio"] },
    { href: "/coordinacio/tutoria", clau: "nav.accio_tutorial", rols: ["coordinacio"] },
  ],
  configuracio: [
    { href: "/coordinacio/configuracio", clau: "nav.centre", rols: ["coordinacio", "admin"] },
    { href: "/coordinacio/usuaris", clau: "nav.usuaris", rols: ["coordinacio", "admin"] },
    { href: "/coordinacio/equips", clau: "nav.equips", rols: ["coordinacio", "admin"] },
    { href: "/actes/organs", clau: "nav.organs", rols: ["coordinacio"] },
  ],
};

/** Les pestanyes d'una secció que pot veure algú amb aquests rols, en ordre. */
export function pestanyesDe(seccio: Seccio, rols: readonly Rol[]): { href: string; clau: Clau }[] {
  return SECCIONS[seccio].filter((p) => p.rols.some((r) => rols.includes(r))).map(({ href, clau }) => ({ href, clau }));
}
