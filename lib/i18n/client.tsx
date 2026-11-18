"use client";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { creaT, GALETA_IDIOMA, IDIOMA_DEFECTE, type Idioma, type T } from "./index";

const ContextIdioma = createContext<Idioma>(IDIOMA_DEFECTE);

/** L'idioma inicial ve del servidor: el primer pintat i la hidratació coincideixen. */
export function ProveidorIdioma({ idioma, children }: { idioma: Idioma; children: ReactNode }) {
  return <ContextIdioma.Provider value={idioma}>{children}</ContextIdioma.Provider>;
}

export function useIdioma(): Idioma {
  return useContext(ContextIdioma);
}

export function useT(): T {
  const idioma = useIdioma();
  return useMemo(() => creaT(idioma), [idioma]);
}

/**
 * Canvia l'idioma: galeta (per a qui no té sessió) i, si hi ha sessió, es desa
 * a l'usuari. Després es recarrega perquè el servidor ho torni a pintar tot.
 */
export async function canviaIdioma(idioma: Idioma) {
  document.cookie = `${GALETA_IDIOMA}=${idioma}; path=/; max-age=31536000; SameSite=Lax`;
  try {
    await fetch("/api/idioma", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idioma }) });
  } catch {
    // Sense xarxa ens quedem amb la galeta.
  }
  window.location.reload();
}
