"use client";
import { canviaIdioma, useIdioma, useT } from "@/lib/i18n/client";
import { Icona } from "./Icona";

/** Canvia entre català i castellà. El text del botó diu l'idioma al qual es passa, en aquell idioma. */
export function SelectorIdioma() {
  const idioma = useIdioma();
  const t = useT();
  const altre = idioma === "ca" ? "es" : "ca";
  return (
    <button type="button" className="boto" onClick={() => canviaIdioma(altre)} lang={altre} title={t("comu.canvia_idioma")}>
      <Icona nom="translate" />
      <span className="boto__etiqueta">{altre === "es" ? "Castellano" : "Català"}</span>
    </button>
  );
}
