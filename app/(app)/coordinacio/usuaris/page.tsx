import Link from "next/link";
import type { ReactNode } from "react";
import { Avisos } from "@/components/Avisos";
import { PestanyesSeccio } from "@/components/PestanyesSeccio";
import { Icona } from "@/components/Icona";
import { requerirRol } from "@/lib/auth/sessio";
import { compteDriveDe } from "@/lib/db/actes";
import { pool } from "@/lib/db/client";
import { configFullUsuaris } from "@/lib/db/full-usuaris";
import type { Rol } from "@/lib/domini";
import { clientFullUsuaris } from "@/lib/google/compte-actes";
import { creaT, formatData, type T } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";
import { codiAvisFull, llegeixFullDelCentre, revisaFull, type Revisio } from "@/lib/serveis/usuaris";
import { urlFull } from "@/lib/usuaris/full";
import type { Persona } from "@/lib/usuaris/pla";
import { aplicaFullAccio, desenllacaFullAccio, enllacaFullAccio } from "./accions";

export const generateMetadata = titolPagina("usuaris.titol");

const rols = (t: T, r: Rol[]) => r.map((x) => t(`rol.${x}`)).join(" · ");

function QuiEs({ p }: { p: Persona }) {
  return (
    <>
      <span style={{ fontWeight: 500 }}>{p.nom || p.correu}</span>
      {p.nom ? <><br /><span className="suau petit">{p.correu}</span></> : null}
    </>
  );
}

/** Un grup de canvis, plegat: la primera vegada hi pot haver tot el claustre. */
function Grup({ titol, n, obert = false, ajuda, children }: { titol: string; n: number; obert?: boolean; ajuda?: string; children: ReactNode }) {
  if (n === 0) return null;
  return (
    <details className="ajuda__pregunta" open={obert}>
      <summary>{titol}<Icona nom="keyboard_arrow_down" mida="petita" /></summary>
      {ajuda ? <p className="suau">{ajuda}</p> : null}
      <div className="taula-embolcall">
        <table className="taula"><tbody>{children}</tbody></table>
      </div>
    </details>
  );
}

function Canvis({ r, t, esDemo }: { r: Revisio; t: T; esDemo: boolean }) {
  const { pla } = r;
  const membres = pla.membresNous.length + pla.membresCanvi.length + pla.membresFora.length;
  return (
    <section id="canvis" className="targeta pila">
      <h2>{t("usuaris.canvis.titol")}</h2>
      {r.canvis === 0
        ? <p className="avis avis--verd"><Icona nom="check_circle" /><span>{t("usuaris.canvis.cap")}</span></p>
        : <p>{t("usuaris.canvis.n", { n: r.canvis })}</p>}

      <Grup titol={t("usuaris.canvis.baixes", { n: pla.baixes.length })} n={pla.baixes.length} obert ajuda={t("usuaris.canvis.baixes.ajuda")}>
        {pla.baixes.map((b) => <tr key={b.usuari_id}><td><QuiEs p={b} /></td><td>{rols(t, b.rols)}</td></tr>)}
      </Grup>
      <Grup titol={t("usuaris.canvis.rols", { n: pla.canvisRols.length })} n={pla.canvisRols.length} obert={pla.canvisRols.length <= 20}>
        {pla.canvisRols.map((c) => <tr key={c.usuari_id}><td><QuiEs p={c} /></td><td>{rols(t, c.abans)} → <strong>{rols(t, c.despres)}</strong></td></tr>)}
      </Grup>
      <Grup titol={t("usuaris.canvis.altes", { n: pla.altes.length })} n={pla.altes.length} obert={pla.altes.length <= 20}>
        {pla.altes.map((a) => <tr key={a.correu}><td><QuiEs p={a} /></td><td>{rols(t, a.rols)}</td></tr>)}
      </Grup>
      <Grup titol={t("usuaris.canvis.reactivacions", { n: pla.reactivacions.length })} n={pla.reactivacions.length} obert>
        {pla.reactivacions.map((a) => <tr key={a.usuari_id}><td><QuiEs p={a} /></td><td>{rols(t, a.rols)}</td></tr>)}
      </Grup>
      <Grup titol={t("usuaris.canvis.departaments", { n: pla.departamentsNous.length })} n={pla.departamentsNous.length}>
        {pla.departamentsNous.map((d) => <tr key={d}><td>{d}</td></tr>)}
      </Grup>
      <Grup titol={t("usuaris.canvis.membres", { n: membres })} n={membres}>
        {pla.membresNous.map((m) => <tr key={`n-${m.departament}-${m.correu}`}><td><QuiEs p={m} /></td><td>{t(m.cap ? "usuaris.canvis.membre_entra_cap" : "usuaris.canvis.membre_entra", { departament: m.departament })}</td></tr>)}
        {pla.membresCanvi.map((m) => <tr key={`c-${m.departament}-${m.correu}`}><td><QuiEs p={m} /></td><td>{t(m.cap ? "usuaris.canvis.membre_cap" : "usuaris.canvis.membre_deixa_cap", { departament: m.departament })}</td></tr>)}
        {pla.membresFora.map((m) => <tr key={`f-${m.organ_id}-${m.usuari_id}`}><td><QuiEs p={m} /></td><td>{t("usuaris.canvis.membre_surt", { departament: m.departament })}</td></tr>)}
      </Grup>
      <Grup titol={t("usuaris.canvis.alumnes", { n: pla.alumnesNous.length })} n={pla.alumnesNous.length}>
        {pla.alumnesNous.map((a) => <tr key={a.correu}><td><QuiEs p={a} /></td></tr>)}
      </Grup>
      <Grup titol={t("usuaris.canvis.avisos", { n: pla.avisos.length })} n={pla.avisos.length} obert ajuda={t("usuaris.canvis.avisos.ajuda")}>
        {pla.avisos.map((a, i) => (
          <tr key={`${a.full}-${a.fila}-${i}`}>
            <td className="petit suau">{a.fila > 0 ? t("usuaris.canvis.fila", { fila: a.fila }) : ""}</td>
            <td><QuiEs p={a} /></td>
            <td>{t(`usuaris.motiu.${a.motiu}`)}</td>
          </tr>
        ))}
      </Grup>

      {r.canvis > 0 ? (
        esDemo ? <p className="suau petit">{t("usuaris.canvis.demo")}</p> : (
          <form action={aplicaFullAccio} className="pila pila--estreta">
            <input type="hidden" name="empremta" value={r.empremta} />
            <p className="camp__ajuda">{t("usuaris.canvis.aplica.ajuda")}</p>
            <div className="accions"><button type="submit" className="boto boto--ple"><Icona nom="check_circle" />{t("usuaris.canvis.aplica")}</button></div>
          </form>
        )
      ) : null}
    </section>
  );
}

export default async function Usuaris({ searchParams }: { searchParams: Promise<{ ok?: string; avis?: string; revisa?: string }> }) {
  const sessio = await requerirRol("coordinacio", "admin");
  const t = creaT(sessio.idioma);
  const params = await searchParams;
  const db = pool();
  const esDemo = sessio.centre.es_demo;
  const esCoordinacio = sessio.usuari.rols.includes("coordinacio");
  const [full, compte] = await Promise.all([configFullUsuaris(db, sessio.centre.id), compteDriveDe(db, sessio.centre.id)]);
  const compteActiu = compte?.estat === "activa";

  // La revisió llegeix la fulla en aquell moment: només quan es demana.
  let revisio: Revisio | null = null;
  let avisLectura: string | null = null;
  if (params.revisa === "1" && full.id && compteActiu) {
    try {
      revisio = await revisaFull(db, sessio, await llegeixFullDelCentre(db, sessio, await clientFullUsuaris(db, sessio.centre.id)));
    } catch (e) {
      // Si Google falla d'una manera inesperada, la pantalla es manté i ho diu (i queda al registre del servidor).
      avisLectura = codiAvisFull(e);
      if (!avisLectura) {
        console.error("[usuaris] no s'ha pogut llegir la fulla", e);
        avisLectura = "drive_error";
      }
    }
  }

  return (
    <div className="contingut contingut--estret">
      <PestanyesSeccio seccio="configuracio" actual="/coordinacio/usuaris" rols={sessio.usuari.rols} t={t} />
      <Avisos params={{ ok: params.ok, avis: avisLectura ?? params.avis }} t={t} />
      <div className="pila pila--estreta">
        <h1>{t("usuaris.titol")}</h1>
        <p className="suau gran">{t("usuaris.intro")}</p>
      </div>

      <section className="targeta pila">
        <h2>{t("usuaris.full.titol")}</h2>
        {!compteActiu && !esDemo ? (
          <p className="avis avis--ambre">
            <Icona nom="info" />
            <span>
              {compte ? t("usuaris.full.compte_caducat") : esCoordinacio ? t("usuaris.full.sense_compte") : t("usuaris.full.sense_compte_admin")}
              {esCoordinacio ? <> <Link href="/actes/organs#drive">{t("usuaris.full.connecta")}</Link></> : null}
            </span>
          </p>
        ) : null}
        {compte ? <p className="suau">{t("usuaris.full.comparteix", { correu: compte.correu_google })}</p> : null}

        {full.id ? (
          <>
            <p><Icona nom="table_chart" /> {t("usuaris.full.enllacada", { nom: full.nom || full.id })}</p>
            <p className="suau petit">
              {full.sincronitzat_a ? t("usuaris.full.sincronitzada", { data: formatData(sessio.idioma, full.sincronitzat_a, { dateStyle: "long", timeStyle: "short" }) }) : t("usuaris.full.mai")}
            </p>
            <div className="accions">
              <a href={urlFull(full.id)} target="_blank" rel="noopener noreferrer" className="boto boto--text"><Icona nom="link" />{t("usuaris.full.obre")}</a>
              {!esDemo ? <form action={desenllacaFullAccio}><button type="submit" className="boto boto--text">{t("usuaris.full.desenllaca")}</button></form> : null}
              {compteActiu ? <Link href="/coordinacio/usuaris?revisa=1#canvis" className="boto boto--ple"><Icona nom="sync" />{t("usuaris.revisa")}</Link> : null}
            </div>
          </>
        ) : <p>{t("usuaris.full.cap")}</p>}

        {esDemo ? null : (
          <details className="ajuda__pregunta" open={!full.id}>
            <summary>{full.id ? t("usuaris.full.canvia") : t("usuaris.full.enllaca")}<Icona nom="keyboard_arrow_down" mida="petita" /></summary>
            <form action={enllacaFullAccio} className="fila" style={{ alignItems: "flex-end" }}>
              <div className="camp creix" style={{ minWidth: 240 }}>
                <label htmlFor="enllac">{t("usuaris.full.camp")}</label>
                <input id="enllac" name="enllac" className="entrada" required placeholder="https://docs.google.com/spreadsheets/d/…" aria-describedby="enllac-ajuda" />
                <p id="enllac-ajuda" className="camp__ajuda">{t("usuaris.full.camp.ajuda")}</p>
              </div>
              <button type="submit" className="boto boto--tonal" disabled={!compteActiu}><Icona nom="link" />{t("usuaris.full.enllaca")}</button>
            </form>
          </details>
        )}

        <details className="ajuda__pregunta">
          <summary>{t("usuaris.format.titol")}<Icona nom="keyboard_arrow_down" mida="petita" /></summary>
          <ol className="ajuda__passos">
            {(["usuaris.format.1", "usuaris.format.2", "usuaris.format.3", "usuaris.format.4"] as const).map((c) => <li key={c}>{t(c)}</li>)}
          </ol>
        </details>
      </section>

      {revisio ? <Canvis r={revisio} t={t} esDemo={esDemo} /> : null}
    </div>
  );
}
