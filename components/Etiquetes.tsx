import type { EstatTreball, TipusFitxer } from "@/lib/domini";
import type { T } from "@/lib/i18n";
import { Icona, type NomIcona } from "./Icona";

const COLOR_ESTAT: Record<EstatTreball, string> = {
  en_curs: "estat--blau", lliurat: "estat--verd", en_revisio: "estat--ambre", revisat: "estat--verd", tancat: "",
};

export function XipEstat({ estat, t }: { estat: EstatTreball; t: T }) {
  return <span className={`estat ${COLOR_ESTAT[estat]}`}>{t(`estat.${estat}`)}</span>;
}

const ICONA_TIPUS: Record<TipusFitxer, NomIcona> = {
  tr: "description", presentacio: "slideshow", full: "table_chart", registre: "edit_note", converses: "chat", altre: "draft",
};

/** Icona genèrica del tipus de fitxer (pròpia: no és la icona de cap producte de Google). */
export function IconaTipus({ tipus }: { tipus: TipusFitxer }) {
  return <span className={`tipus--${tipus}`} style={{ display: "grid" }}><Icona nom={ICONA_TIPUS[tipus]} /></span>;
}
