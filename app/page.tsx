import Link from "next/link";
import { redirect } from "next/navigation";
import { PaginaPublica } from "@/components/CapcaleraPublica";
import { Icona, type NomIcona } from "@/components/Icona";
import { camiInicial, demoActiva, getSessio, idiomaPublic } from "@/lib/auth/sessio";
import { creaT, type Clau } from "@/lib/i18n";

/** Les dues coses que resol Bitàcola: és el primer que ha de quedar clar. */
const PILARS: { clau: "governanca" | "burocracia"; icona: NomIcona; color?: string }[] = [
  { clau: "governanca", icona: "verified_user" },
  { clau: "burocracia", icona: "task_alt", color: "medalla--verd" },
];

/** Les regles de l'ús de la IA que valen per a tots els mòduls. */
const GOVERNANCA: { clau: "transparencia" | "criteris" | "persones" | "dades" | "limits" | "centre"; icona: NomIcona }[] = [
  { clau: "transparencia", icona: "visibility" },
  { clau: "criteris", icona: "explore" },
  { clau: "persones", icona: "person" },
  { clau: "dades", icona: "shield_person" },
  { clau: "limits", icona: "lock" },
  { clau: "centre", icona: "monitoring" },
];

const PASSOS: { titol: Clau; text: Clau }[] = [
  { titol: "landing.pas1.titol", text: "landing.pas1.text" },
  { titol: "landing.pas2.titol", text: "landing.pas2.text" },
  { titol: "landing.pas3.titol", text: "landing.pas3.text" },
  { titol: "landing.pas4.titol", text: "landing.pas4.text" },
];

/** La feina del professorat que Bitàcola fa més curta. */
const PROFESSORAT: { clau: "actes" | "tutoria" | "informes" | "google"; icona: NomIcona }[] = [
  { clau: "actes", icona: "history_edu" },
  { clau: "tutoria", icona: "chat" },
  { clau: "informes", icona: "fact_check" },
  { clau: "google", icona: "folder" },
];

/**
 * Portada: què és Bitàcola (governar l'ús de la IA al centre i treure
 * burocràcia al professorat), com ho fa i el botó d'accés a dalt. Qui ja té
 * sessió va directe a la seva pantalla.
 */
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

      <section className="pila" aria-labelledby="que-es">
        <div className="pila pila--estreta">
          <p className="avantitol">{t("landing.que.avantitol")}</p>
          <h2 id="que-es" className="portada__titol">{t("landing.que.titol")}</h2>
        </div>
        <div className="graella graella--2">
          {PILARS.map((p) => (
            <div key={p.clau} className="targeta pila">
              <span className={`medalla${p.color ? ` ${p.color}` : ""}`}><Icona nom={p.icona} /></span>
              <h3 className="portada__pilar">{t(`landing.que.${p.clau}.titol`)}</h3>
              <p className="gran suau">{t(`landing.que.${p.clau}.text`)}</p>
              <ul className="portada__punts">
                {(["p1", "p2", "p3"] as const).map((n) => (
                  <li key={n}><Icona nom="check" />{t(`landing.que.${p.clau}.${n}`)}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="pila" aria-labelledby="governanca">
        <div className="pila pila--estreta">
          <p className="avantitol">{t("landing.gov.avantitol")}</p>
          <h2 id="governanca" className="portada__titol">{t("landing.gov.titol")}</h2>
          <p className="gran suau">{t("landing.gov.text")}</p>
        </div>
        <div className="graella graella--2">
          {GOVERNANCA.map((g) => (
            <div key={g.clau} className="targeta pila">
              <span className="medalla"><Icona nom={g.icona} /></span>
              <h3>{t(`landing.gov.${g.clau}.titol`)}</h3>
              <p className="suau">{t(`landing.gov.${g.clau}.text`)}</p>
            </div>
          ))}
        </div>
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

      <section className="pila" aria-labelledby="menys-burocracia">
        <div className="pila pila--estreta">
          <p className="avantitol">{t("landing.prof.avantitol")}</p>
          <h2 id="menys-burocracia" className="portada__titol">{t("landing.prof.titol")}</h2>
          <p className="gran suau">{t("landing.prof.text")}</p>
        </div>
        <div className="graella">
          {PROFESSORAT.map((p) => (
            <div key={p.clau} className="targeta pila">
              <span className="medalla medalla--verd"><Icona nom={p.icona} /></span>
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
