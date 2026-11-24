import Link from "next/link";
import { redirect } from "next/navigation";
import { AnimaDibuixos } from "@/components/AnimaDibuixos";
import { PaginaPublica } from "@/components/CapcaleraPublica";
import { DibuixPortada, type NomDibuix } from "@/components/DibuixPortada";
import { Icona, type NomIcona } from "@/components/Icona";
import { camiInicial, demoActiva, getSessio, idiomaPublic } from "@/lib/auth/sessio";
import { creaT } from "@/lib/i18n";

/** Què fa Bitàcola, en quatre idees: un dibuix i una frase curta cadascuna. */
const IDEES: { clau: NomDibuix; color: "blau" | "verd" | "lila" | "ambre" }[] = [
  { clau: "ia", color: "blau" },
  { clau: "actes", color: "verd" },
  { clau: "tutoria", color: "lila" },
  { clau: "cerca", color: "ambre" },
];

const QUI: { clau: "alumnat" | "tutors" | "caps" | "direccio"; icona: NomIcona }[] = [
  { clau: "alumnat", icona: "school" },
  { clau: "tutors", icona: "group" },
  { clau: "caps", icona: "history_edu" },
  { clau: "direccio", icona: "monitoring" },
];

const CONFIA: { clau: "persona" | "detector" | "dades"; icona: NomIcona }[] = [
  { clau: "persona", icona: "person" },
  { clau: "detector", icona: "visibility" },
  { clau: "dades", icona: "shield_person" },
];

/** El detall, plegat al final per a qui el vulgui llegir. */
const REGLES = ["transparencia", "criteris", "persones", "dades", "limits", "centre"] as const;
const NO_FA = ["detector", "notes", "declarar", "sessio"] as const;

/**
 * Portada: poques idees, un dibuix per idea i frases curtes. Què és Bitàcola
 * (governar l'ús de la IA al centre i treure burocràcia al professorat), per a
 * qui és i la porta de la demo. El detall queda plegat al final i a l'ajuda.
 * Qui ja té sessió va directe a la seva pantalla.
 */
export default async function Portada() {
  const sessio = await getSessio();
  if (sessio) redirect(camiInicial(sessio.usuari.rols));
  const t = creaT(await idiomaPublic());
  const demo = demoActiva();
  return (
    <PaginaPublica t={t} ambDemo={demo}>
      <div className="portada">
        <section className="heroi">
          <div className="heroi__text">
            <h1 className="heroi__titol">
              {t("landing.heroi.abans")} <em>{t("landing.heroi.destacat")}</em>.
            </h1>
            <p className="gran suau">{t("landing.heroi.text")}</p>
            <div className="fila">
              <Link href="/entra" className="boto boto--ple">{t("landing.entra")}</Link>
              {demo ? <Link href="/demo" className="boto boto--tonal">{t("landing.demo")}</Link> : null}
            </div>
          </div>
          <picture>
            <source media="(max-width: 760px)" srcSet="/marca/benvinguda-640.webp" />
            <img src="/marca/benvinguda-1200.webp" alt={t("landing.imatge")} width={1200} height={722} />
          </picture>
        </section>

        <section className="portada__bloc" aria-labelledby="idees">
          <AnimaDibuixos />
          <h2 id="idees" className="portada__h2">{t("landing.idees.titol")}</h2>
          <div className="idees">
            {IDEES.map((i) => (
              <article key={i.clau} className="idea">
                <div className={`idea__dibuix idea__dibuix--${i.color}`}><DibuixPortada nom={i.clau} /></div>
                <h3>{t(`landing.idea.${i.clau}.titol`)}</h3>
                <p className="suau">{t(`landing.idea.${i.clau}.text`)}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="portada__bloc" aria-labelledby="qui">
          <h2 id="qui" className="portada__h2">{t("landing.qui.titol")}</h2>
          <ul className="qui">
            {QUI.map((q) => (
              <li key={q.clau}>
                <span className="medalla" aria-hidden="true"><Icona nom={q.icona} /></span>
                <div>
                  <strong>{t(`landing.qui.${q.clau}.titol`)}</strong>
                  <span className="suau">{t(`landing.qui.${q.clau}.text`)}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <ul className="confia">
          {CONFIA.map((c) => <li key={c.clau}><Icona nom={c.icona} />{t(`landing.confia.${c.clau}`)}</li>)}
        </ul>

        {demo ? (
          <section className="portada__demo" aria-labelledby="porta-demo">
            <div>
              <h2 id="porta-demo">{t("landing.demo.titol")}</h2>
              <p className="gran suau">{t("landing.demo.text")}</p>
            </div>
            <Link href="/demo" className="boto boto--ple"><Icona nom="explore" />{t("landing.demo")}</Link>
          </section>
        ) : null}

        <div className="portada__mes">
          <details>
            <summary>{t("landing.mes.titol")}<Icona nom="keyboard_arrow_down" mida="petita" /></summary>
            <dl>
              {REGLES.map((r) => (
                <div key={r}>
                  <dt>{t(`landing.gov.${r}.titol`)}</dt>
                  <dd className="suau">{t(`landing.gov.${r}.text`)}</dd>
                </div>
              ))}
              <div>
                <dt>{t("landing.limits.titol")}</dt>
                {NO_FA.map((n) => <dd key={n} className="suau">{t(`landing.limits.${n}`)}</dd>)}
              </div>
            </dl>
          </details>
          <Link href="/ajuda">{t("landing.mes.ajuda")}</Link>
        </div>
      </div>
    </PaginaPublica>
  );
}
