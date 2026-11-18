import Link from "next/link";
import { CAMPS_DECLARACIO } from "@/lib/domini";
import { fa, formatData, formatDataHora, formatNombre, type Idioma, type T } from "@/lib/i18n";
import type { Fitxa } from "@/lib/serveis/docent";
import { EstatBuit } from "./EstatBuit";
import { XipEstat } from "./Etiquetes";
import { Icona } from "./Icona";
import { LlistaSessions } from "./LlistaSessions";
import { Passos } from "./Passos";
import { TaulaFitxers } from "./TaulaFitxers";

/**
 * Fitxa de l'alumne per al tutor i la coordinació: el treball, el registre de
 * sessions, els fitxers i el lliurament. Només fets amb data. La corba de
 * creixement, el desglossament i els punts per aclarir arriben amb la revisió
 * assistida (fase 3).
 */
export function FitxaAlumne({ fitxa, idioma, t, tornar }: { fitxa: Fitxa; idioma: Idioma; t: T; tornar: { href: string; text: string } }) {
  const { treball, alumne, sessions, fitxers, lliurament, declaracio } = fitxa;
  const tr = fitxers.find((f) => f.tipus === "tr") ?? null;
  const nivellMaxim = sessions.length ? Math.max(...sessions.map((s) => s.nivell)) : null;
  const signada = Boolean(declaracio?.signada_a);
  return (
    <div className="contingut">
      <Link href={tornar.href} className="fila no-imprimir" style={{ gap: 4 }}><Icona nom="arrow_back" mida="petita" />{tornar.text}</Link>
      <div className="fila fila--entre fila--dalt">
        <div className="pila pila--estreta creix">
          <h1>{alumne.nom}</h1>
          <p className="gran suau">{treball.titol || t("panell.sense_titol")}</p>
          <div className="fila">
            <XipEstat estat={treball.estat} t={t} />
            <span className={`etiqueta etiqueta--${treball.tipus}`}>{t(`treball_tipus.${treball.tipus}`)}</span>
            {fitxa.grup ? <span className="suau">{fitxa.grup.nom}</span> : null}
            {fitxa.tutor ? <span className="suau">{t("alumne.treball.tutor")}: {fitxa.tutor.nom}</span> : null}
          </div>
        </div>
        <div className="fila no-imprimir">
          <a href={`/informe/${treball.id}?format=pdf`} className="boto boto--tonal"><Icona nom="picture_as_pdf" />{t("fitxa.pdf")}</a>
          <a href={`/informe/${treball.id}?format=docx`} className="boto boto--contorn"><Icona nom="article" />{t("fitxa.word")}</a>
        </div>
      </div>

      <section className="targeta pila">
        <h2>{t("alumne.treball.fase")}</h2>
        <Passos fase={treball.fase} tipus={treball.tipus} t={t} />
      </section>

      <div className="graella">
        <div className="targeta pila pila--estreta">
          <span className="suau">{t("fitxa.paraules")}</span>
          <span className="xifra">{tr?.paraules == null ? "—" : formatNombre(idioma, tr.paraules)}</span>
          <span className="suau petit">{tr?.modificat_a ? t("fitxa.darrera_activitat", { quan: fa(idioma, tr.modificat_a) }) : t("panell.sense_document")}</span>
        </div>
        <div className="targeta pila pila--estreta">
          <span className="suau">{t("fitxa.sessions")}</span>
          <span className="xifra">{sessions.length}</span>
          <span className="suau petit">{sessions[0] ? t("fitxa.darrera_sessio", { data: formatData(idioma, sessions[0].data) }) : t("fitxa.sense_sessions")}</span>
        </div>
        <div className="targeta pila pila--estreta">
          <span className="suau">{t("fitxa.nivell_maxim")}</span>
          <span className="xifra">{nivellMaxim ?? "—"}</span>
          <span className="suau petit">{nivellMaxim === null ? t("fitxa.sense_sessions") : t(`nivell.${nivellMaxim as 0 | 1 | 2 | 3}`)}</span>
        </div>
      </div>

      <section className="targeta targeta--plana">
        <div className="targeta__capcalera"><h2>{t("fitxa.cronologia")}</h2></div>
        {sessions.length === 0
          ? <EstatBuit dibuix="quadern" titol={t("fitxa.sense_sessions")}><p>{t("fitxa.sense_sessions_text")}</p></EstatBuit>
          : <LlistaSessions sessions={sessions} idioma={idioma} t={t} vistaDocent />}
      </section>

      <section className="targeta targeta--plana">
        <div className="targeta__capcalera"><h2>{t("fitxa.fitxers")}</h2></div>
        {fitxers.length === 0
          ? <EstatBuit dibuix="carpeta" titol={t("alumne.lliurament.buit.titol")}><p>{t("fitxa.sense_fitxers_text")}</p></EstatBuit>
          : <TaulaFitxers fitxers={fitxers} idioma={idioma} t={t} />}
      </section>

      <section className="targeta pila">
        <div className="fila fila--entre">
          <h2>{t("nav.lliurament")}</h2>
          {lliurament ? <span className="estat estat--verd">{t("estat.lliurat")}</span> : <span className="estat estat--blau">{t("fitxa.no_lliurat")}</span>}
        </div>
        {lliurament ? (
          <dl className="pila pila--estreta" style={{ margin: 0 }}>
            <div><dt className="suau petit">{t("lliurament.lliurat_a")}</dt><dd style={{ margin: 0 }}>{formatDataHora(idioma, lliurament.lliurat_a)}</dd></div>
            <div><dt className="suau petit">{t("lliurament.congelat_a")}</dt><dd style={{ margin: 0 }}>{formatDataHora(idioma, lliurament.congelat_a)}</dd></div>
            {lliurament.hash_tr ? <div><dt className="suau petit">{t("lliurament.empremta_tr")}</dt><dd className="mono" style={{ margin: 0 }}>{lliurament.hash_tr}</dd></div> : null}
            <div><dt className="suau petit">{t("lliurament.empremta_dossier")}</dt><dd className="mono" style={{ margin: 0 }}>{lliurament.hash_dossier}</dd></div>
          </dl>
        ) : <p className="suau">{t("fitxa.no_lliurat_text")}</p>}
      </section>

      <section className="targeta pila">
        <div className="fila fila--entre">
          <h2>{t("declaracio.titol")}</h2>
          {signada ? <span className="estat estat--verd">{t("declaracio.signada")}</span> : <span className="estat estat--blau">{declaracio ? t("declaracio.esborrany") : t("fitxa.sense_declaracio")}</span>}
        </div>
        {declaracio ? (
          <>
            {signada ? <p className="suau">{t("declaracio.signada_text", { nom: declaracio.nom_signatura ?? "", data: formatData(idioma, declaracio.signada_a!, { dateStyle: "long" }) })}</p> : null}
            {CAMPS_DECLARACIO.map((c, i) => (
              <div key={c}>
                <h3>{i + 1}. {t(`declaracio.${c}`)}</h3>
                <p style={{ whiteSpace: "pre-wrap" }}>{declaracio.contingut[c] || <span className="suau">{t("fitxa.sense_resposta")}</span>}</p>
              </div>
            ))}
          </>
        ) : <p className="suau">{t("fitxa.sense_declaracio_text")}</p>}
      </section>
    </div>
  );
}
