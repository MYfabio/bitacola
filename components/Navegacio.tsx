"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import { Icona, type NomIcona } from "./Icona";

export interface ElementNav {
  href: string;
  etiqueta: string;
  icona: NomIcona;
  /** Una ratlla fina abans d'aquest element: separa el que és d'un rol, del centre i de la configuració. */
  separador?: boolean;
  /** Altres camins que també són d'aquesta entrada (les pantalles que s'hi trien amb pestanyes). */
  tambe?: string[];
}

/** Rail lateral a l'ordinador i barra inferior al mòbil. L'element actiu és el de camí més llarg que coincideix. */
export function Navegacio({ elements, etiqueta }: { elements: ElementNav[]; etiqueta: string }) {
  const cami = usePathname();
  const actiu = elements
    .flatMap((e) => [e.href, ...(e.tambe ?? [])].map((c) => ({ href: e.href, cami: c })))
    .filter((c) => cami === c.cami || cami.startsWith(`${c.cami}/`))
    .sort((a, b) => b.cami.length - a.cami.length)[0]?.href;
  return (
    <nav id="navegacio" className={`rail${elements.length > 5 ? " rail--ple" : ""}`} aria-label={etiqueta}>
      {elements.map((e) => (
        <Fragment key={e.href}>
          {e.separador ? <div className="rail__separador" role="separator" /> : null}
          <Link href={e.href} className="rail__item" title={e.etiqueta} aria-current={e.href === actiu ? "page" : undefined}>
            <span className="rail__pastilla"><Icona nom={e.icona} /></span>
            <span>{e.etiqueta}</span>
          </Link>
        </Fragment>
      ))}
    </nav>
  );
}
