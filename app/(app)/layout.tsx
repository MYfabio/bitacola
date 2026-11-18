import Link from "next/link";
import type { ReactNode } from "react";
import { Icona } from "@/components/Icona";
import { Marca } from "@/components/Marca";
import { Navegacio, type ElementNav } from "@/components/Navegacio";
import { SelectorIdioma } from "@/components/SelectorIdioma";
import { camiInicial, requerirSessio } from "@/lib/auth/sessio";
import { creaT } from "@/lib/i18n";

export const metadata = { robots: { index: false, follow: false } };

/** Tot el que hi ha aquí dins exigeix sessió. La navegació depèn dels rols de la persona. */
export default async function LayoutApp({ children }: { children: ReactNode }) {
  const sessio = await requerirSessio();
  const t = creaT(sessio.idioma);
  const { rols } = sessio.usuari;
  const mesDUnRol = rols.length > 1;

  const elements: ElementNav[] = [];
  if (rols.includes("alumne")) {
    elements.push(
      { href: "/alumne", etiqueta: t("nav.treball"), icona: "home", grup: mesDUnRol ? t("rol.alumne") : undefined },
      { href: "/alumne/registre", etiqueta: t("nav.registre"), icona: "edit_note" },
      { href: "/alumne/lliurament", etiqueta: t("nav.lliurament"), icona: "upload_file" },
    );
  }
  if (rols.includes("tutor")) {
    elements.push(
      { href: "/tutor", etiqueta: t("nav.panell"), icona: "group", grup: mesDUnRol ? t("rol.tutor") : undefined },
      { href: "/tutor/connexio", etiqueta: t("nav.connexio"), icona: "link" },
    );
  }
  if (rols.includes("coordinacio")) {
    elements.push(
      { href: "/coordinacio", etiqueta: t("nav.curs"), icona: "monitoring", grup: mesDUnRol ? t("rol.coordinacio") : undefined },
      { href: "/coordinacio/configuracio", etiqueta: t("nav.configuracio"), icona: "settings" },
    );
  }

  const nom = sessio.usuari.nom || sessio.usuari.correu;
  // L'ajuda s'obre directament a la part del rol principal.
  const ajudaDe = rols.includes("tutor") ? "tutor" : rols.includes("coordinacio") ? "coordinacio" : "alumne";
  return (
    <>
      <header className="barra">
        <Marca href={camiInicial(rols)} />
        <span className="barra__centre">{sessio.centre.nom}</span>
        <span className="barra__espai" />
        {sessio.centre.es_demo ? <Link href="/demo" className="etiqueta etiqueta--demo" title={t("demo.canvia_rol")}>{t("demo.etiqueta")}</Link> : null}
        <Link href={`/ajuda#${ajudaDe}`} className="boto boto--icona" aria-label={t("nav.ajuda")} title={t("nav.ajuda")}><Icona nom="help" /></Link>
        <SelectorIdioma />
        <details className="menu">
          <summary aria-label={t("comu.compte")}><span className="avatar" aria-hidden="true">{nom.charAt(0)}</span></summary>
          <div className="menu__panell">
            <div>
              <p style={{ fontWeight: 500 }}>{nom}</p>
              <p className="suau petit">{sessio.usuari.correu}</p>
              <p className="suau petit">{rols.map((r) => t(`rol.${r}`)).join(" · ")}</p>
            </div>
            {sessio.centre.es_demo ? <Link href="/demo" className="boto boto--contorn"><Icona nom="group" />{t("demo.canvia_rol")}</Link> : null}
            <Link href={`/ajuda#${ajudaDe}`} className="boto boto--text"><Icona nom="help" />{t("nav.ajuda")}</Link>
            <Link href="/privacitat" className="boto boto--text"><Icona nom="shield_person" />{t("comu.privacitat")}</Link>
            <form action="/api/auth/sortir" method="post">
              <button type="submit" className="boto boto--contorn" style={{ width: "100%" }}><Icona nom="logout" />{t("comu.surt")}</button>
            </form>
          </div>
        </details>
      </header>
      <div className="carcassa">
        <Navegacio elements={elements} etiqueta={t("nav.etiqueta")} />
        <main id="contingut" className="principal">{children}</main>
      </div>
    </>
  );
}
