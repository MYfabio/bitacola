import Link from "next/link";
import { notFound } from "next/navigation";
import { AnellCobertura } from "@/components/AnellCobertura";
import { Avisos } from "@/components/Avisos";
import { Icona } from "@/components/Icona";
import { PanellInforme } from "@/components/PanellInforme";
import { teScopeCalendar, teScopeCorreu } from "@/lib/auth/google";
import { ErrorPermis } from "@/lib/auth/permisos";
import { requerirRol } from "@/lib/auth/sessio";
import { compteDriveDe, scopesCompteDrive } from "@/lib/db/actes";
import { pool } from "@/lib/db/client";
import type { Resposta } from "@/lib/db/informes";
import { carpetaTutoria } from "@/lib/db/tutoria";
import { avuiIso, creaT, formatData, type T } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";
import { DIES_MARGE } from "@/lib/informes/domini";
import { contextInforme, detallPeticio, type ContextInforme } from "@/lib/serveis/informes";
import { anullaAccio, creaPeticioAccio, recordaAccio, triaGrupQuadrantAccio } from "./accions";

export const generateMetadata = titolPagina("infeq.titol");

function Detall({ r, t }: { r: Resposta; t: T }) {
  if (r.estat === "pendent") return <span className="estat estat--ambre">{t("infeq.estat.pendent")}</span>;
  if (r.estat === "no_el_tinc") return <span className="estat">{t("infeq.estat.no_el_tinc")}</span>;
  const linies = [
    r.treball ? `${t("infeq.treball")}: ${t(`infeq.treball.${r.treball}`)}` : null,
    r.deures ? `${t("infeq.deures")}: ${t(`infeq.deures.${r.deures}`)}` : null,
    r.assoliment ? `${t("infeq.notes")}: ${t(`infeq.assoliment.${r.assoliment}`)}` : null,
  ].filter((x): x is string => x !== null);
  return (
    <div className="pila pila--estreta">
      {linies.length ? <span className="petit">{linies.join(" · ")}</span> : null}
      {r.observacions.length ? (
        <span className="fila" style={{ gap: "0.25rem" }}>{r.observacions.map((o) => <span key={o} className="etiqueta">{t(`infeq.obs.${o}`)}</span>)}</span>
      ) : null}
      {r.nota ? <span className="petit" style={{ fontStyle: "italic", whiteSpace: "pre-wrap" }}>«{r.nota}»</span> : null}
    </div>
  );
}

/**
 * Informe de l'equip docent d'un alumne: preparar l'entrevista amb la família
 * (demanar-lo als docents) o, si ja s'ha demanat, veure com va i desar-lo.
 */
export default async function InformeTutor({ searchParams }: { searchParams: Promise<{ grup?: string; alumne?: string; peticio?: string; ok?: string; avis?: string }> }) {
  const sessio = await requerirRol("tutor");
  const t = creaT(sessio.idioma);
  const params = await searchParams;
  const db = pool();
  const esDemo = sessio.centre.es_demo;
  let grupId = Number(params.grup);
  let alumneId = Number(params.alumne);
  let ctx: ContextInforme;
  try {
    // Des de l'agenda s'hi arriba amb la petició.
    if (params.peticio) {
      const d = await detallPeticio(db, sessio, Number(params.peticio));
      grupId = d.grup.id;
      alumneId = d.alumne.id;
    }
    if (!Number.isInteger(grupId) || !Number.isInteger(alumneId)) notFound();
    ctx = await contextInforme(db, sessio, grupId, alumneId);
  } catch (e) {
    if (e instanceof ErrorPermis) notFound();
    throw e;
  }
  const [compte, scopes, carpeta] = await Promise.all([compteDriveDe(db, sessio.centre.id), scopesCompteDrive(db, sessio.centre.id), carpetaTutoria(db, sessio.centre.id)]);
  const ambCorreu = teScopeCorreu(scopes);
  const ambCalendar = teScopeCalendar(scopes);
  const drive = esDemo ? "demo" : compte?.estat !== "activa" ? "sense_compte" : !carpeta ? "sense_carpeta" : "ok";
  const avui = avuiIso();
  const { grup, alumne, oberta } = ctx;
  const data = (d: string) => formatData(sessio.idioma, d, { day: "numeric", month: "short" });

  return (
    <div className="contingut">
      <Avisos params={params} t={t} />
      <Link href={`/tutor/tutoria#grup-${grup.id}`} className="boto boto--text"><Icona nom="arrow_back" />{t("infeq.torna")}</Link>
      <div className="pila pila--estreta">
        <h1>{t("infeq.titol")}</h1>
        <p className="suau gran">{alumne.nom} · {grup.nom}</p>
      </div>

      {oberta ? (() => {
        const total = oberta.respostes.length;
        const fetes = oberta.respostes.filter((r) => r.estat !== "pendent").length;
        const pendents = total - fetes;
        const p = oberta.peticio;
        return (
          <>
            <section className="targeta pila">
              <div className="resum-cobertura">
                <div>
                  <AnellCobertura part={fetes} total={total} etiqueta={t("infeq.anell", { part: fetes, total })} />
                  <span className="suau petit resum-cobertura__peu">{t("infeq.estat.han_respost")}</span>
                </div>
                <div className="xifres-tutoria">
                  <div><span className="xifra">{fetes} / {total}</span><span className="suau petit">{t("infeq.estat.respostes")}</span></div>
                  <div><span className={`xifra${pendents > 0 && p.data_limit < avui ? " xifra--avis" : ""}`}>{data(p.data_limit)}</span><span className="suau petit">{t("infeq.estat.termini")}</span></div>
                  <div><span className="xifra">{data(p.data_entrevista)}{p.hora_entrevista ? ` · ${p.hora_entrevista}` : ""}</span><span className="suau petit">{t("infeq.estat.entrevista")}</span></div>
                </div>
              </div>
              <p className="suau petit">
                {p.avisos_enviats_a ? t("infeq.estat.avisats", { data: formatData(sessio.idioma, p.avisos_enviats_a, { dateStyle: "medium", timeStyle: "short" }) }) : t("infeq.estat.sense_avis")}
              </p>
              <div className="taula-embolcall">
                <table className="taula">
                  <thead><tr><th>{t("infeq.materia")}</th><th>{t("infeq.col.resposta")}</th></tr></thead>
                  <tbody>
                    {oberta.respostes.map((r) => (
                      <tr key={r.id}>
                        <td><strong>{r.materia}</strong><br /><span className="suau petit">{r.docent_nom || r.docent_correu}</span></td>
                        <td><Detall r={r} t={t} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!esDemo ? (
                <div className="accions">
                  {pendents > 0 && ambCorreu ? (
                    <form action={recordaAccio}>
                      <input type="hidden" name="peticio_id" value={p.id} />
                      <button type="submit" className="boto boto--contorn"><Icona nom="chat" />{t("infeq.recorda", { n: pendents })}</button>
                    </form>
                  ) : null}
                </div>
              ) : null}
              {pendents > 0 && !ambCorreu ? <p className="suau petit"><Icona nom="info" mida="petita" /> {t("infeq.sense_correu")}</p> : null}
            </section>

            <PanellInforme peticioId={p.id} haRespostes={oberta.respostes.some((r) => r.estat === "resposta")} drive={drive} esDemo={esDemo} grupId={grup.id} />

            {!esDemo ? (
              <details className="grup__esborra">
                <summary><Icona nom="delete" mida="petita" />{t("infeq.anulla")}</summary>
                <div className="pila pila--estreta">
                  <p className="suau">{t("infeq.anulla.text")}</p>
                  <form action={anullaAccio}>
                    <input type="hidden" name="peticio_id" value={p.id} />
                    <button type="submit" className="boto boto--contorn">{t("infeq.anulla.confirma")}</button>
                  </form>
                </div>
              </details>
            ) : null}
          </>
        );
      })() : (
        <>
          {ctx.grupsQuadrant.length > 0 && !ctx.grupQuadrant && !esDemo ? (
            <form action={triaGrupQuadrantAccio} className="targeta pila targeta--seguent">
              <h2>{t("infeq.grup.titol")}</h2>
              <p className="suau">{t("infeq.grup.text", { grup: grup.nom })}</p>
              <input type="hidden" name="grup_id" value={grup.id} />
              <input type="hidden" name="alumne_id" value={alumne.id} />
              <div className="fila" style={{ alignItems: "flex-end" }}>
                <div className="camp creix" style={{ minWidth: 220 }}>
                  <label htmlFor="grup_quadrant">{t("infeq.grup.camp")}</label>
                  <select id="grup_quadrant" name="grup_quadrant" className="entrada" required defaultValue={ctx.suggeriment ?? ""}>
                    <option value="" disabled>{t("infeq.grup.tria")}</option>
                    {ctx.grupsQuadrant.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
                <button type="submit" className="boto boto--ple">{t("comu.desa")}</button>
              </div>
            </form>
          ) : null}

          <form action={creaPeticioAccio} className="targeta pila">
            <h2>{t("infeq.nova.titol")}</h2>
            <p className="suau">{t("infeq.nova.text")}</p>
            <input type="hidden" name="grup_id" value={grup.id} />
            <input type="hidden" name="alumne_id" value={alumne.id} />
            <div className="graella">
              <div className="camp">
                <label htmlFor="data_entrevista">{t("infeq.nova.data")}</label>
                <input id="data_entrevista" name="data_entrevista" type="date" className="entrada" min={avui} required />
              </div>
              <div className="camp">
                <label htmlFor="hora_entrevista">{t("infeq.nova.hora")}</label>
                <input id="hora_entrevista" name="hora_entrevista" type="time" className="entrada" />
              </div>
              <div className="camp">
                <label htmlFor="data_limit">{t("infeq.nova.termini")}</label>
                <input id="data_limit" name="data_limit" type="date" className="entrada" min={avui} aria-describedby="termini-ajuda" />
                <p id="termini-ajuda" className="camp__ajuda">{t("infeq.nova.termini.ajuda", { n: DIES_MARGE })}</p>
              </div>
            </div>

            <fieldset className="camp">
              <legend>{t("infeq.nova.equip")}</legend>
              {ctx.equip.length > 0 ? (
                <>
                  <p className="camp__ajuda">{t("infeq.nova.equip.ajuda", { grup: ctx.grupQuadrant ?? "" })}</p>
                  <div className="xips">
                    {ctx.equip.map((e) => (
                      <label key={e.id} className="xip" title={e.docent_id ? undefined : t("infeq.nova.sense_docent")}>
                        <input type="checkbox" name="equip" value={e.id} defaultChecked={!e.optativa && e.docent_id !== null} disabled={e.docent_id === null} />
                        <Icona nom="check" />
                        {e.materia} · {e.docent_nom || e.nom_quadrant}{e.optativa ? ` (${t("infeq.nova.optativa")})` : ""}
                      </label>
                    ))}
                  </div>
                  {ctx.equip.some((e) => e.docent_id === null) ? <p className="suau petit"><Icona nom="info" mida="petita" /> {t("infeq.nova.sense_docent")}</p> : null}
                </>
              ) : (
                <p className="avis"><Icona nom="info" /><span>{ctx.grupsQuadrant.length === 0 ? t("infeq.nova.sense_quadrant") : t("infeq.nova.sense_grup")}</span></p>
              )}
            </fieldset>

            <details className="ajuda__pregunta" open={ctx.equip.length === 0}>
              <summary>{t("infeq.nova.afegeix")}<Icona nom="keyboard_arrow_down" mida="petita" /></summary>
              <div className="pila pila--estreta">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="graella">
                    <div className="camp">
                      <label htmlFor={`materia_${i}`}>{t("infeq.materia")}</label>
                      <input id={`materia_${i}`} name={`materia_${i}`} className="entrada" maxLength={120} />
                    </div>
                    <div className="camp">
                      <label htmlFor={`docent_${i}`}>{t("infeq.docent")}</label>
                      <select id={`docent_${i}`} name={`docent_${i}`} className="entrada" defaultValue="">
                        <option value="">—</option>
                        {ctx.professorat.map((p) => <option key={p.id} value={p.id}>{p.nom || p.correu}</option>)}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </details>

            <div className="pila pila--estreta">
              {ambCorreu
                ? <label className="fila"><input type="checkbox" name="avisa" defaultChecked /> {t("infeq.nova.avisa")}</label>
                : <p className="suau petit"><Icona nom="info" mida="petita" /> {t("infeq.sense_correu")}</p>}
              {ambCalendar ? <label className="fila"><input type="checkbox" name="agenda_docents" defaultChecked /> {t("infeq.nova.agenda_docents")}</label> : null}
              {ambCalendar ? <label className="fila"><input type="checkbox" name="calendar" defaultChecked /> {t("infeq.nova.calendar")}</label> : null}
            </div>
            <div className="accions">
              <button type="submit" className="boto boto--ple" disabled={esDemo}><Icona nom="group" />{t("infeq.nova.envia")}</button>
            </div>
            <p className="suau petit"><Icona nom="lock" mida="petita" /> {t("infeq.nova.privacitat")}</p>
          </form>

          {ctx.grupQuadrant && !esDemo ? (
            <details className="ajuda__pregunta">
              <summary>{t("infeq.grup.canvia", { grup: ctx.grupQuadrant })}<Icona nom="keyboard_arrow_down" mida="petita" /></summary>
              <form action={triaGrupQuadrantAccio} className="fila" style={{ alignItems: "flex-end" }}>
                <input type="hidden" name="grup_id" value={grup.id} />
                <input type="hidden" name="alumne_id" value={alumne.id} />
                <div className="camp creix" style={{ minWidth: 220 }}>
                  <label htmlFor="grup_quadrant_2">{t("infeq.grup.camp")}</label>
                  <select id="grup_quadrant_2" name="grup_quadrant" className="entrada" defaultValue={ctx.grupQuadrant}>
                    {ctx.grupsQuadrant.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
                <button type="submit" className="boto boto--tonal">{t("comu.desa")}</button>
              </form>
            </details>
          ) : null}
        </>
      )}

      {ctx.desades.length > 0 ? (
        <section className="targeta pila">
          <h2>{t("infeq.anteriors")}</h2>
          <ul className="pila pila--estreta" style={{ listStyle: "none", padding: 0 }}>
            {ctx.desades.map((d) => (
              <li key={d.id} className="fila fila--entre">
                <span>{t("infeq.anterior", { data: formatData(sessio.idioma, d.data_entrevista, { dateStyle: "long" }) })}</span>
                {d.drive_url ? <a href={d.drive_url} target="_blank" rel="noopener noreferrer" className="boto boto--text"><Icona nom="open_in_new" />{t("infeq.obre")}</a> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
