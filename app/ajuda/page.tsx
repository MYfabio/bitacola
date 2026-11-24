import Link from "next/link";
import { PaginaPublica } from "@/components/CapcaleraPublica";
import { Icona, type NomIcona } from "@/components/Icona";
import { camiInicial, getSessio, idiomaActual } from "@/lib/auth/sessio";
import type { Rol } from "@/lib/domini";
import { creaT, type Clau } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";

export const generateMetadata = titolPagina("ajuda.titol");

interface Seccio {
  id: "coordinacio" | "tutor" | "tutoria" | "alumne" | "actes" | "informes" | "cerca" | "google";
  icona: NomIcona;
  titol: Clau;
  intro: Clau;
  passos: Clau[];
  rol?: Rol;
}

const SECCIONS: Seccio[] = [
  {
    id: "coordinacio", icona: "monitoring", titol: "ajuda.coordinacio.titol", intro: "ajuda.coordinacio.intro", rol: "coordinacio",
    passos: [
      "ajuda.coordinacio.1", "ajuda.coordinacio.2", "ajuda.coordinacio.usuaris", "ajuda.coordinacio.organs", "ajuda.coordinacio.equips",
      "ajuda.coordinacio.4", "ajuda.coordinacio.5", "ajuda.coordinacio.tutoria", "ajuda.coordinacio.6", "ajuda.coordinacio.7",
    ],
  },
  {
    id: "tutor", icona: "group", titol: "ajuda.tutor.titol", intro: "ajuda.tutor.intro", rol: "tutor",
    passos: ["ajuda.tutor.1", "ajuda.tutor.2", "ajuda.tutor.3", "ajuda.tutor.4", "ajuda.tutor.5", "ajuda.tutor.6", "ajuda.tutor.7"],
  },
  {
    id: "tutoria", icona: "chat", titol: "ajuda.tutoria.titol", intro: "ajuda.tutoria.intro", rol: "tutor",
    passos: ["ajuda.tutoria.1", "ajuda.tutoria.2", "ajuda.tutoria.3", "ajuda.tutoria.4", "ajuda.tutoria.5", "ajuda.tutoria.6"],
  },
  {
    id: "alumne", icona: "school", titol: "ajuda.alumne.titol", intro: "ajuda.alumne.intro", rol: "alumne",
    passos: ["ajuda.alumne.1", "ajuda.alumne.2", "ajuda.alumne.3", "ajuda.alumne.4", "ajuda.alumne.5", "ajuda.alumne.6", "ajuda.alumne.7"],
  },
  {
    id: "actes", icona: "history_edu", titol: "ajuda.actes.titol", intro: "ajuda.actes.intro", rol: "docent",
    passos: ["ajuda.actes.1", "ajuda.actes.2", "ajuda.actes.3", "ajuda.actes.4", "ajuda.actes.5", "ajuda.actes.6"],
  },
  {
    id: "informes", icona: "fact_check", titol: "ajuda.informes.titol", intro: "ajuda.informes.intro", rol: "docent",
    passos: ["ajuda.informes.1", "ajuda.informes.2", "ajuda.informes.3"],
  },
  {
    id: "cerca", icona: "search", titol: "ajuda.cerca.titol", intro: "ajuda.cerca.intro",
    passos: ["ajuda.cerca.1", "ajuda.cerca.2", "ajuda.cerca.3", "ajuda.cerca.4", "ajuda.cerca.5"],
  },
  {
    id: "google", icona: "shield_person", titol: "ajuda.google.titol", intro: "ajuda.google.intro",
    passos: ["ajuda.google.1", "ajuda.google.2", "ajuda.google.3", "ajuda.google.4", "ajuda.google.5"],
  },
];

const CARPETA: Clau[] = ["ajuda.tutor.carpeta.tr", "ajuda.tutor.carpeta.registre", "ajuda.tutor.carpeta.presentacio", "ajuda.tutor.carpeta.converses"];
const PREGUNTES = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/**
 * Ajuda pública: com es posa en marxa Bitàcola i què fa cada rol. La pot
 * llegir tothom (també l'administrador del Workspace, que no hi té compte).
 * Qui té sessió veu marcada la seva part i un botó per tornar.
 */
export default async function Ajuda() {
  const sessio = await getSessio();
  const t = creaT(await idiomaActual());
  const rols = sessio?.usuari.rols ?? [];
  const torna = sessio ? <Link href={camiInicial(rols)} className="boto boto--ple"><Icona nom="arrow_back" />{t("ajuda.torna")}</Link> : undefined;

  return (
    <PaginaPublica t={t} accio={torna}>
      <div className="ajuda">
        <nav className="ajuda__index" aria-label={t("ajuda.index")}>
          <p className="suau petit">{t("ajuda.index")}</p>
          <a href="#ordre">{t("ajuda.ordre.titol")}</a>
          {SECCIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} aria-current={s.rol && rols.includes(s.rol) ? "true" : undefined}>{t(s.titol)}</a>
          ))}
          <a href="#preguntes">{t("ajuda.preguntes.titol")}</a>
        </nav>

        <div className="ajuda__cos">
          <div className="pila pila--estreta">
            <h1>{t("ajuda.titol")}</h1>
            <p className="gran suau">{t("ajuda.intro")}</p>
          </div>

          <section id="ordre" className="targeta pila">
            <h2>{t("ajuda.ordre.titol")}</h2>
            <ol className="ajuda__passos">
              {(["ajuda.ordre.1", "ajuda.ordre.2", "ajuda.ordre.3", "ajuda.ordre.4", "ajuda.ordre.5"] as const).map((c) => <li key={c}>{t(c)}</li>)}
            </ol>
          </section>

          {SECCIONS.map((s) => (
            <section key={s.id} id={s.id} className="targeta pila">
              <div className="fila">
                <span className="medalla"><Icona nom={s.icona} /></span>
                <h2 className="creix">{t(s.titol)}</h2>
                {s.rol && rols.includes(s.rol) ? <span className="estat estat--blau">{t("ajuda.la_teva")}</span> : null}
              </div>
              <p className="gran">{t(s.intro)}</p>
              <ol className="ajuda__passos">
                {s.passos.map((c) => <li key={c}>{t(c)}</li>)}
              </ol>
              {s.id === "tutor" ? <p className="avis"><Icona nom="info" /><span>{t("ajuda.tutor.tipus")}</span></p> : null}
              {s.id === "actes" ? (
                <div className="ajuda__requadre pila pila--estreta">
                  <h3>{t("ajuda.actes.drive.titol")}</h3>
                  <ol>
                    {(["ajuda.actes.drive.1", "ajuda.actes.drive.2", "ajuda.actes.drive.3", "ajuda.actes.drive.4"] as const).map((c) => <li key={c}>{t(c)}</li>)}
                  </ol>
                  <p>{t("ajuda.actes.dades")}</p>
                </div>
              ) : null}
              {s.id === "tutor" ? (
                <div className="ajuda__requadre pila pila--estreta">
                  <h3>{t("ajuda.tutor.carpeta.titol")}</h3>
                  <p>{t("ajuda.tutor.carpeta.text")}</p>
                  <ul>
                    {CARPETA.map((c) => <li key={c}>{t(c)}</li>)}
                  </ul>
                  <p>{t("ajuda.tutor.carpeta.lliurat")}</p>
                </div>
              ) : null}
            </section>
          ))}

          <section id="preguntes" className="targeta pila">
            <h2>{t("ajuda.preguntes.titol")}</h2>
            {PREGUNTES.map((n) => (
              <details key={n} className="ajuda__pregunta">
                <summary>{t(`ajuda.p${n}.q`)}<Icona nom="keyboard_arrow_down" mida="petita" /></summary>
                <p className="suau">{t(`ajuda.p${n}.a`)}</p>
              </details>
            ))}
          </section>
        </div>
      </div>
    </PaginaPublica>
  );
}
