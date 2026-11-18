import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/roboto-flex/wght.css";
import { LLOC, urlLloc } from "@/config/lloc";
import { idiomaActual } from "@/lib/auth/sessio";
import { creaT } from "@/lib/i18n";
import { ProveidorIdioma } from "@/lib/i18n/client";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = creaT(await idiomaActual());
  return {
    metadataBase: new URL(urlLloc()),
    title: { default: `${LLOC.nom} · ${t("landing.lema")}`, template: `%s · ${LLOC.nom}` },
    description: t("landing.descripcio"),
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1e1f20" },
  ],
};

/**
 * Arrel: idioma al <html> i tipografia. Roboto Flex se serveix des del mateix
 * domini (paquet @fontsource): el navegador de l'alumnat no demana res a Google.
 */
export default async function LayoutArrel({ children }: { children: ReactNode }) {
  const idioma = await idiomaActual();
  const t = creaT(idioma);
  return (
    <html lang={idioma}>
      <body>
        <a href="#contingut" className="saltar">{t("comu.salta")}</a>
        <ProveidorIdioma idioma={idioma}>{children}</ProveidorIdioma>
      </body>
    </html>
  );
}
