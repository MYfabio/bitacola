import Link from "next/link";
import { redirect } from "next/navigation";
import { PaginaPublica } from "@/components/CapcaleraPublica";
import { Icona, type NomIcona } from "@/components/Icona";
import { camiInicial, demoActiva, getSessio, idiomaPublic } from "@/lib/auth/sessio";
import { creaT, type Clau } from "@/lib/i18n";

const PASSOS: { titol: Clau; text: Clau }[] = [
  { titol: "landing.pas1.titol", text: "landing.pas1.text" },
  { titol: "landing.pas2.titol", text: "landing.pas2.text" },
  { titol: "landing.pas3.titol", text: "landing.pas3.text" },
  { titol: "landing.pas4.titol", text: "landing.pas4.text" },
];

/** El que Bitàcola fa per al professorat, a més del registre de l'alumnat. */
const PROFESSORAT: { clau: "actes" | "tutoria" | "informes" | "centre" | "google" | "privacitat"; icona: NomIcona }[] = [
  { clau: "actes", icona: "history_edu" },
  { clau: "tutoria", icona: "chat" },
  { clau: "informes", icona: "fact_check" },
  { clau: "centre", icona: "monitoring" },
  { clau: "google", icona: "folder" },
  { clau: "privacitat", icona: "shield_person" },
];

/** Portada: què resol, per a qui és i el botó d'accés a dalt. Qui ja té sessió va directe a la seva pantalla. */
export default async function Portada() {
  const sessio = await getSessio();
  if (sessio) redirect(camiInicial(sessio.usuari.rols));
  const t = creaT(await idiomaPublic());
  return (
    <PaginaPublica t={t}>
      <section className="heroi">
        <div className="heroi__text">
          <p className="avantitol">{t("landing.kicker")}</p>
          <h1 className="heroi__titol">
            {t("landing.heroi.abans")} <em>{t("landing.heroi.destacat")}</em>.
          </h1>
          <p className="gran suau">{t("landing.heroi.text")}</p>
          <div className="fila">
            <Link href="/entra" className="boto boto--ple">{t("landing.entra")}</Link>
            {demoActiva() ? <Link href="/demo" className="boto boto--tonal">{t("landing.demo")}</Link> : null}
          </div>
          <p className="suau petit">{t("landing.heroi.garantia")} {t("landing.workspace")}</p>
        </div>
        <picture>
          <source media="(max-width: 760px)" srcSet="/marca/benvinguda-640.webp" />
          <img src="/marca/benvinguda-1200.webp" alt={t("landing.imatge")} width={1200} height={722} />
        </picture>
      </section>

      <section className="pila" aria-labelledby="com-funciona">
        <h2 id="com-funciona">{t("landing.com.titol")}</h2>
        <ol className="recorregut">
          {PASSOS.map((p, i) => (
            <li key={p.titol}>
              <span className="recorregut__num">{String(i + 1).padStart(2, "0")}</span>
              <h3>{t(p.titol)}</h3>
              <p className="suau">{t(p.text)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="pila" aria-labelledby="per-al-professorat">
        <div className="pila pila--estreta">
          <p className="avantitol">{t("landing.prof.avantitol")}</p>
          <h2 id="per-al-professorat">{t("landing.prof.titol")}</h2>
          <p className="gran suau">{t("landing.prof.text")}</p>
        </div>
        <div className="graella graella--2">
          {PROFESSORAT.map((p) => (
            <div key={p.clau} className="targeta pila">
              <span className="medalla"><Icona nom={p.icona} /></span>
              <h3>{t(`landing.prof.${p.clau}.titol`)}</h3>
              <p className="suau">{t(`landing.prof.${p.clau}.text`)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="graella graella--2">
        <div className="targeta pila">
          <h2>{t("landing.problema.titol")}</h2>
          <p className="gran">{t("landing.problema.text")}</p>
        </div>
        <div className="targeta pila">
          <h2>{t("landing.etapa.titol")}</h2>
          <p className="gran">{t("landing.etapa.text")}</p>
        </div>
      </section>

      <section className="targeta targeta--seguent pila">
        <h2>{t("landing.comenca.titol")}</h2>
        <p className="gran">{t("landing.comenca.text")}</p>
      </section>

      <section className="targeta pila">
        <h2>{t("landing.limits.titol")}</h2>
        <ul className="pila pila--estreta" style={{ margin: 0, paddingLeft: 20 }}>
          <li>{t("landing.limits.detector")}</li>
          <li>{t("landing.limits.notes")}</li>
          <li>{t("landing.limits.declarar")}</li>
          <li>{t("landing.limits.sessio")}</li>
        </ul>
      </section>

      <section className="tancament">
        <h2>{t("landing.final.titol")}</h2>
        <p className="gran suau">{t("landing.final.text")}</p>
      </section>
    </PaginaPublica>
  );
}
