import Link from "next/link";
import { Avisos } from "@/components/Avisos";
import { PestanyesSeccio } from "@/components/PestanyesSeccio";
import { Icona } from "@/components/Icona";
import { requerirRol } from "@/lib/auth/sessio";
import { compteDriveDe } from "@/lib/db/actes";
import { pool } from "@/lib/db/client";
import { creaT, formatData } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";
import { estatQuadrant } from "@/lib/serveis/informes";
import { urlFull } from "@/lib/usuaris/full";
import { desenllacaQuadrantAccio, enllacaQuadrantAccio, llegeixQuadrantAccio, resolNomAccio } from "./accions";

export const generateMetadata = titolPagina("equips.titol");

/**
 * Equips docents: el quadrant del centre (qui fa cada matèria a cada grup). El
 * llegeix el compte de Bitàcola; la coordinació hi resol una vegada els noms
 * abreujats que Bitàcola no reconeix.
 */
export default async function Equips({ searchParams }: { searchParams: Promise<{ ok?: string; avis?: string }> }) {
  const sessio = await requerirRol("coordinacio", "admin");
  const t = creaT(sessio.idioma);
  const params = await searchParams;
  const db = pool();
  const esDemo = sessio.centre.es_demo;
  const esCoordinacio = sessio.usuari.rols.includes("coordinacio");
  const [estat, compte] = await Promise.all([estatQuadrant(db, sessio), compteDriveDe(db, sessio.centre.id)]);
  const compteActiu = compte?.estat === "activa";
  const { config, grups, senseDocent, professorat } = estat;

  return (
    <div className="contingut contingut--estret">
      <PestanyesSeccio seccio="configuracio" actual="/coordinacio/equips" rols={sessio.usuari.rols} t={t} />
      <Avisos params={params} t={t} />
      <div className="pila pila--estreta">
        <h1>{t("equips.titol")}</h1>
        <p className="suau gran">{t("equips.intro")}</p>
      </div>

      <section className="targeta pila">
        <h2>{t("equips.quadrant.titol")}</h2>
        {!compteActiu && !esDemo ? (
          <p className="avis avis--ambre">
            <Icona nom="info" />
            <span>
              {compte ? t("usuaris.full.compte_caducat") : esCoordinacio ? t("usuaris.full.sense_compte") : t("usuaris.full.sense_compte_admin")}
              {esCoordinacio ? <> <Link href="/actes/organs#drive">{t("usuaris.full.connecta")}</Link></> : null}
            </span>
          </p>
        ) : null}
        {compte ? <p className="suau">{t("equips.quadrant.comparteix", { correu: compte.correu_google })}</p> : null}

        {config.id ? (
          <>
            <p><Icona nom="table_chart" /> {t("equips.quadrant.enllacat", { nom: config.nom || config.id })}</p>
            <p className="suau petit">
              {config.llegit_a ? t("equips.quadrant.llegit", { data: formatData(sessio.idioma, config.llegit_a, { dateStyle: "long", timeStyle: "short" }) }) : t("usuaris.full.mai")}
            </p>
            <div className="accions">
              <a href={urlFull(config.id)} target="_blank" rel="noopener noreferrer" className="boto boto--text"><Icona nom="link" />{t("usuaris.full.obre")}</a>
              {!esDemo ? <form action={desenllacaQuadrantAccio}><button type="submit" className="boto boto--text">{t("usuaris.full.desenllaca")}</button></form> : null}
              {compteActiu ? <form action={llegeixQuadrantAccio}><button type="submit" className="boto boto--ple"><Icona nom="sync" />{t("equips.quadrant.torna")}</button></form> : null}
            </div>
          </>
        ) : <p>{t("equips.quadrant.cap")}</p>}

        {esDemo ? null : (
          <details className="ajuda__pregunta" open={!config.id}>
            <summary>{config.id ? t("usuaris.full.canvia") : t("equips.quadrant.enllaca")}<Icona nom="keyboard_arrow_down" mida="petita" /></summary>
            <form action={enllacaQuadrantAccio} className="fila" style={{ alignItems: "flex-end" }}>
              <div className="camp creix" style={{ minWidth: 240 }}>
                <label htmlFor="enllac">{t("equips.quadrant.camp")}</label>
                <input id="enllac" name="enllac" className="entrada" required placeholder="https://docs.google.com/spreadsheets/d/…" aria-describedby="enllac-ajuda" />
                <p id="enllac-ajuda" className="camp__ajuda">{t("equips.quadrant.camp.ajuda")}</p>
              </div>
              <button type="submit" className="boto boto--tonal" disabled={!compteActiu}><Icona nom="link" />{t("equips.quadrant.enllaca")}</button>
            </form>
          </details>
        )}

        <details className="ajuda__pregunta">
          <summary>{t("equips.format.titol")}<Icona nom="keyboard_arrow_down" mida="petita" /></summary>
          <ol className="ajuda__passos">
            {(["equips.format.1", "equips.format.2", "equips.format.3", "equips.format.4"] as const).map((c) => <li key={c}>{t(c)}</li>)}
          </ol>
        </details>
      </section>

      {senseDocent.length > 0 ? (
        <section id="noms" className="targeta pila targeta--seguent">
          <h2>{t("equips.noms.titol", { n: senseDocent.length })}</h2>
          <p className="suau">{t("equips.noms.text")}</p>
          <div className="taula-embolcall">
            <table className="taula">
              <thead><tr><th>{t("equips.noms.nom")}</th><th>{t("equips.noms.on")}</th><th>{t("equips.noms.qui")}</th></tr></thead>
              <tbody>
                {senseDocent.map((n) => (
                  <tr key={n.clau_nom}>
                    <td><strong>{n.nom}</strong></td>
                    <td className="petit suau">{n.materies.slice(0, 4).join(" · ")}<br />{n.grups.slice(0, 6).join(" · ")}</td>
                    <td>
                      {esDemo ? null : (
                        <form action={resolNomAccio} className="fila" style={{ flexWrap: "nowrap" }}>
                          <input type="hidden" name="clau" value={n.clau_nom} />
                          <select name="docent" className="entrada" required defaultValue="" aria-label={t("equips.noms.qui_de", { nom: n.nom })}>
                            <option value="" disabled>{t("equips.noms.tria")}</option>
                            {professorat.map((p) => <option key={p.id} value={p.id}>{p.nom || p.correu}</option>)}
                          </select>
                          <button type="submit" className="boto boto--tonal">{t("comu.desa")}</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="suau petit">{t("equips.noms.recorda")}</p>
        </section>
      ) : null}

      {grups.length > 0 ? (
        <section className="targeta pila">
          <h2>{t("equips.grups.titol", { n: grups.length })}</h2>
          <div className="taula-embolcall">
            <table className="taula">
              <thead><tr><th>{t("equips.grups.grup")}</th><th>{t("equips.grups.materies")}</th><th>{t("equips.grups.docents")}</th><th>{t("equips.grups.sense")}</th></tr></thead>
              <tbody>
                {grups.map((g) => (
                  <tr key={g.grup}>
                    <td>{g.grup}</td>
                    <td>{g.materies}</td>
                    <td>{g.docents}</td>
                    <td>{g.sense_docent > 0 ? <span className="estat estat--ambre">{g.sense_docent}</span> : <span className="estat estat--verd">0</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="suau petit"><Icona nom="lock" mida="petita" /> {t("equips.privacitat")}</p>
        </section>
      ) : null}
    </div>
  );
}
