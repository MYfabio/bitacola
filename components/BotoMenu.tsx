"use client";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { GALETA_MENU } from "@/lib/menu";
import { Icona } from "./Icona";

/**
 * Amaga o mostra el menú lateral a l'ordinador (al mòbil el menú és la barra
 * inferior i sempre hi és). La preferència queda en una galeta perquè el
 * servidor ja pinti la pàgina sense menú i no faci pampallugues.
 */
export function BotoMenu({ amagatInicial }: { amagatInicial: boolean }) {
  const t = useT();
  const [amagat, setAmagat] = useState(amagatInicial);

  function commuta() {
    const nou = !amagat;
    setAmagat(nou);
    document.getElementById("carcassa")?.classList.toggle("carcassa--sense-menu", nou);
    document.cookie = `${GALETA_MENU}=${nou ? "amagat" : ""}; path=/; max-age=${nou ? 31536000 : 0}; SameSite=Lax`;
  }

  const etiqueta = t(amagat ? "nav.mostra" : "nav.amaga");
  return (
    <button type="button" className="boto boto--icona boto-menu" onClick={commuta} aria-label={etiqueta} title={etiqueta} aria-expanded={!amagat} aria-controls="navegacio">
      <Icona nom="menu" />
    </button>
  );
}
