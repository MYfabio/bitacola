import { ICONES, type NomIcona } from "./icones";

export type { NomIcona };

/** Icona de Material Symbols (Rounded) com a SVG propi: decorativa per defecte. */
export function Icona({ nom, mida, titol }: { nom: NomIcona; mida?: "petita" | "gran"; titol?: string }) {
  return (
    <svg
      className={`icona${mida ? ` icona--${mida}` : ""}`}
      viewBox="0 -960 960 960"
      aria-hidden={titol ? undefined : true}
      role={titol ? "img" : undefined}
      aria-label={titol}
      focusable="false"
    >
      <path d={ICONES[nom]} />
    </svg>
  );
}
