import Link from "next/link";
import type { ReactNode } from "react";
import { LLOC } from "@/config/lloc";
import type { T } from "@/lib/i18n";
import { Marca } from "./Marca";
import { SelectorIdioma } from "./SelectorIdioma";

/**
 * Marc de les pàgines públiques: barra amb el botó d'accés a dalt, contingut i peu.
 * Amb `ambDemo` hi surt també la porta de la demo (només si està activada).
 * Amb `accio` es substitueix el botó «Entra» (per exemple, «Torna a Bitàcola» per a qui ja té sessió).
 */
export function PaginaPublica({ t, children, ambAcces = true, ambDemo = false, accio }: { t: T; children: ReactNode; ambAcces?: boolean; ambDemo?: boolean; accio?: ReactNode }) {
  return (
    <div className="public">
      <header className="barra">
        <Marca />
        <span className="barra__espai" />
        <SelectorIdioma />
        {ambDemo ? <Link href="/demo" className="boto boto--tonal barra__demo">{t("demo.etiqueta")}</Link> : null}
        {accio ?? (ambAcces ? <Link href="/entra" className="boto boto--ple">{t("comu.entra")}</Link> : null)}
      </header>
      <main id="contingut" className="public__cos">{children}</main>
      <footer className="peu">
        <Link href="/ajuda">{t("nav.ajuda")}</Link>
        <Link href="/privacitat">{t("comu.privacitat")}</Link>
        <a href={LLOC.paraigua.url}>{LLOC.paraigua.nom}</a>
        <a href={`mailto:${LLOC.correuContacte}`}>{LLOC.correuContacte}</a>
        <span>{t("landing.workspace")}</span>
      </footer>
    </div>
  );
}
