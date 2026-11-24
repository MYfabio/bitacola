import { cookies } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { BotoMenu } from "@/components/BotoMenu";
import { Icona } from "@/components/Icona";
import { Marca } from "@/components/Marca";
import { Navegacio, type ElementNav } from "@/components/Navegacio";
import { SelectorIdioma } from "@/components/SelectorIdioma";
import { camiInicial, requerirSessio } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { pendentsDelDocent } from "@/lib/db/informes";
import { esProfessorat } from "@/lib/domini";
import { GALETA_MENU, pestanyesDe } from "@/lib/menu";
import { creaT } from "@/lib/i18n";
import { cercaAccio } from "./cerca/accions";

export const metadata = { robots: { index: false, follow: false } };

/** Tot el que hi ha aquí dins exigeix sessió. La navegació depèn dels rols de la persona. */
export default async function LayoutApp({ children }: { children: ReactNode }) {
  const sessio = await requerirSessio();
  const t = creaT(sessio.idioma);
  const { rols } = sessio.usuari;

  // Menú curt: el que és de cada rol, el que és de tot el centre i, al final, la
  // configuració. Les pantalles de Coordinació i de Configuració es trien amb
  // pestanyes a dins (vegeu `PestanyesSeccio`), no amb una entrada cadascuna.
  const elements: ElementNav[] = [];
  if (rols.includes("alumne")) {
    elements.push(
      { href: "/alumne", etiqueta: t("nav.treball"), icona: "home" },
      { href: "/alumne/registre", etiqueta: t("nav.registre"), icona: "edit_note" },
      { href: "/alumne/lliurament", etiqueta: t("nav.lliurament"), icona: "upload_file" },
    );
  }
  if (rols.includes("tutor")) {
    elements.push(
      { href: "/tutor", etiqueta: t("nav.panell"), icona: "group", separador: elements.length > 0 },
      { href: "/tutor/tutoria", etiqueta: t("nav.tutoria"), icona: "chat" },
      { href: "/tutor/connexio", etiqueta: t("nav.connexio"), icona: "link" },
    );
  }
  const iniciCentre = elements.length;
  if (rols.includes("coordinacio")) {
    elements.push({ href: "/coordinacio", etiqueta: t("rol.coordinacio"), icona: "monitoring" });
  }
  // Actes de reunió i informes per a les entrevistes: tot el professorat (mai l'alumnat).
  if (esProfessorat(rols)) {
    const pendents = await pendentsDelDocent(pool(), sessio.centre.id, sessio.usuari.id);
    elements.push(
      { href: "/actes", etiqueta: t("nav.actes"), icona: "history_edu" },
      { href: "/informes", etiqueta: pendents > 0 ? t("nav.informes_n", { n: pendents }) : t("nav.informes"), icona: "fact_check" },
    );
  }
  if (iniciCentre > 0 && elements.length > iniciCentre) elements[iniciCentre]!.separador = true;
  // La configuració (centre, usuaris, equips docents i òrgans), sempre al final.
  const config = pestanyesDe("configuracio", rols);
  if (config.length > 0) {
    elements.push({
      href: config[0]!.href, etiqueta: t("nav.grup_config"), icona: "settings",
      separador: elements.length > 0, tambe: config.slice(1).map((p) => p.href),
    });
  }

  const nom = sessio.usuari.nom || sessio.usuari.correu;
  // El menú lateral amagat (preferència de l'ordinador, en una galeta).
  const menuAmagat = (await cookies()).get(GALETA_MENU)?.value === "amagat";
  // L'ajuda s'obre directament a la part del rol principal.
  const ajudaDe = rols.includes("tutor") ? "tutor" : rols.includes("coordinacio") || rols.includes("admin") ? "coordinacio" : rols.includes("docent") ? "actes" : "alumne";
  return (
    <>
      <header className="barra barra--app">
        <BotoMenu amagatInicial={menuAmagat} />
        <Marca href={camiInicial(rols)} />
        <span className="barra__centre">{sessio.centre.nom}</span>
        {/* Cercador del professorat: només troba el que cadascú ja pot veure (lib/serveis/cerca.ts). */}
        {esProfessorat(rols) ? (
          <form action={cercaAccio} role="search" className="barra__cerca">
            <Icona nom="search" />
            <input type="search" name="q" placeholder={t("cerca.barra")} aria-label={t("cerca.titol")} maxLength={120} autoComplete="off" />
          </form>
        ) : null}
        <span className="barra__espai" />
        {esProfessorat(rols) ? <Link href="/cerca" className="boto boto--icona barra__cerca-mobil" aria-label={t("cerca.titol")} title={t("cerca.titol")}><Icona nom="search" /></Link> : null}
        {sessio.centre.es_demo ? <Link href="/demo" className="etiqueta etiqueta--demo" title={t("demo.canvia_rol")}>{t("demo.etiqueta")}</Link> : null}
        <Link href={`/ajuda#${ajudaDe}`} className="boto boto--icona barra__ajuda" aria-label={t("nav.ajuda")} title={t("nav.ajuda")}><Icona nom="help" /></Link>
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
      <div id="carcassa" className={`carcassa${menuAmagat ? " carcassa--sense-menu" : ""}`}>
        <Navegacio elements={elements} etiqueta={t("nav.etiqueta")} />
        <main id="contingut" className="principal">{children}</main>
      </div>
    </>
  );
}
