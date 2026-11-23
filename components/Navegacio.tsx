"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import { Icona, type NomIcona } from "./Icona";

export interface ElementNav {
  href: string;
  etiqueta: string;
  icona: NomIcona;
  /** Títol de secció que es pinta abans d'aquest element (quan una persona té més d'un rol). */
  grup?: string;
}

/** Rail lateral a l'ordinador i barra inferior al mòbil. L'element actiu és el de camí més llarg que coincideix. */
export function Navegacio({ elements, etiqueta }: { elements: ElementNav[]; etiqueta: string }) {
  const cami = usePathname();
  const actiu = elements
    .filter((e) => cami === e.href || cami.startsWith(`${e.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav id="navegacio" className="rail" aria-label={etiqueta}>
      {elements.map((e) => (
        <Fragment key={e.href}>
          {e.grup ? <div className="rail__grup">{e.grup}</div> : null}
          <Link href={e.href} className="rail__item" aria-current={e.href === actiu ? "page" : undefined}>
            <span className="rail__pastilla"><Icona nom={e.icona} /></span>
            <span>{e.etiqueta}</span>
          </Link>
        </Fragment>
      ))}
    </nav>
  );
}
