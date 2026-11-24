import { cookies } from "next/headers";
import Link from "next/link";
import { Icona } from "@/components/Icona";
import { TargetaReunio } from "@/components/TargetaReunio";
import { requerirRol } from "@/lib/auth/sessio";
import { LIMITS_CERCA } from "@/lib/cerca/text";
import { pool } from "@/lib/db/client";
import { avuiIso, creaT, formatData } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";
import { cerca, filtreDeGaleta, GALETA_CERCA, TIPUS_CERCA } from "@/lib/serveis/cerca";
import { cercaAccio, netejaCercaAccio } from "./accions";

export const generateMetadata = titolPagina("cerca.titol");

/**
 * Cercador del professorat: una sola caixa per trobar el propi alumnat de
 * tutoria, les actes dels propis òrgans i els informes demanats. No ensenya res
 * que la persona no pugui veure ja a les seves pantalles (vegeu el servei).
 */
export default async function Cerca() {
  const sessio = await requerirRol("docent", "tutor", "coordinacio");
  const t = creaT(sessio.idioma);
  // El que es busca no va a l'adreça (hi sortiria el nom de l'alumne): ve de la galeta que desa `cercaAccio`.
  const filtre = filtreDeGaleta((await cookies()).get(GALETA_CERCA)?.value);
  const r = await cerca(pool(), sessio, filtre);
  const total = r.alumnes.length + r.entrevistes.length + r.actes.length + r.informes.length;
  const avui = avuiIso();
  const tipus = TIPUS_CERCA.filter((x) => x !== "alumnes" || r.esTutor);
  const ambOpcions = filtre.tipus !== "tot" || filtre.des !== null || filtre.fins !== null;

  return (
    <div className="contingut contingut--estret">
      <h1>{t("cerca.titol")}</h1>

      {/* Una sola caixa; on buscar i les dates queden plegats a «Més opcions». */}
      <form action={cercaAccio} role="search" className="pila pila--estreta">
        <label className="cerca__camp">
          <Icona nom="search" />
          <input name="q" type="search" defaultValue={filtre.q} maxLength={LIMITS_CERCA.consulta} placeholder={t("cerca.exemple")} aria-label={t("cerca.camp")} autoFocus={r.buida} autoComplete="off" />
        </label>
        <details className="cerca__mes" open={ambOpcions}>
          <summary><Icona nom="keyboard_arrow_down" mida="petita" />{t("cerca.mes")}</summary>
          <div className="cerca__opcions">
            <label>
              <span>{t("cerca.tipus")}</span>
              <select name="tipus" className="entrada" defaultValue={tipus.includes(filtre.tipus) ? filtre.tipus : "tot"}>
                {tipus.map((x) => <option key={x} value={x}>{t(`cerca.tipus.${x}`)}</option>)}
              </select>
            </label>
            <label>
              <span>{t("cerca.des")}</span>
              <input name="des" type="date" className="entrada" defaultValue={filtre.des ?? ""} />
            </label>
            <label>
              <span>{t("cerca.fins")}</span>
              <input name="fins" type="date" className="entrada" defaultValue={filtre.fins ?? ""} />
            </label>
            <button type="submit" className="boto boto--tonal">{t("cerca.boto")}</button>
            {r.buida ? null : <button type="submit" formAction={netejaCercaAccio} className="boto boto--text">{t("cerca.neteja")}</button>}
          </div>
        </details>
      </form>

      {r.buida ? (
        <div className="pila pila--estreta">
          <p className="suau">{t(r.esTutor ? "cerca.intro.tutor" : "cerca.intro.docent")}</p>
          <p className="suau petit"><Icona nom="shield_person" mida="petita" /> {t("cerca.privacitat")}</p>
        </div>
      ) : total === 0 ? (
        <div className="pila pila--estreta">
          <p style={{ fontWeight: 500 }}>{t("cerca.res.titol")}</p>
          <p className="suau">{t(r.esTutor ? "cerca.res.text.tutor" : "cerca.res.text.docent")}</p>
        </div>
      ) : (
        <>
          {r.retallat ? <p className="avis avis--ambre" role="status">{t("cerca.retallat")}</p> : null}

          {r.alumnes.length > 0 ? (
            <section className="pila pila--estreta" aria-labelledby="cerca-alumnes">
              <h2 id="cerca-alumnes">{t("cerca.alumnes", { n: r.alumnes.length })}</h2>
              {r.alumnes.map((a) => (
                <article key={a.alumne_id} className="targeta fila fila--entre">
                  <div className="fila" style={{ flexWrap: "nowrap", minWidth: 0 }}>
                    <span className="medalla" aria-hidden="true"><Icona nom="person" /></span>
                    <div style={{ minWidth: 0 }}>
                      <p style={{ fontWeight: 500 }}>{a.nom}</p>
                      <p className="suau petit">
                        {a.grup_nom} · {a.entrevistes > 0 ? t("cerca.alumne.entrevistes", { n: a.entrevistes }) : t("cerca.alumne.cap")}
                        {a.darrera ? ` · ${t("cerca.alumne.darrera", { data: formatData(sessio.idioma, a.darrera) })}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="fila" style={{ flexWrap: "nowrap" }}>
                    <Link href={`/tutor/tutoria/informe?grup=${a.grup_id}&alumne=${a.alumne_id}`} className="boto boto--icona" aria-label={t("tutoria.informe.prepara", { nom: a.nom })} title={t("tutoria.informe.prepara", { nom: a.nom })}><Icona nom="fact_check" /></Link>
                    {a.drive_url ? <a href={a.drive_url} target="_blank" rel="noopener noreferrer" className="boto boto--icona" aria-label={t("tutoria.obre_document", { nom: a.nom })} title={t("tutoria.obre_document", { nom: a.nom })}><Icona nom="description" /></a> : null}
                    <Link href={`/tutor/tutoria/entrevista?grup=${a.grup_id}&alumne=${a.alumne_id}`} className="boto boto--tonal"><Icona nom="add" />{t("tutoria.nova")}</Link>
                  </div>
                </article>
              ))}
            </section>
          ) : null}

          {r.entrevistes.length > 0 ? (
            <section className="pila pila--estreta" aria-labelledby="cerca-entrevistes">
              <h2 id="cerca-entrevistes">{t("cerca.entrevistes", { n: r.entrevistes.length })}</h2>
              <ul className="targeta cerca__llista">
                {r.entrevistes.map((e) => (
                  <li key={e.id}>
                    <Link href={`/tutor/tutoria/entrevista?grup=${e.grup_id}&alumne=${e.alumne_id}`} className="cerca__fila">
                      <Icona nom="chat" mida="petita" />
                      <span className="creix">{e.alumne_nom}</span>
                      <span className="suau petit">{t(`tutoria.canal.${e.canal}`)} · {formatData(sessio.idioma, e.data, { day: "numeric", month: "long", year: "numeric" })}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {r.actes.length > 0 ? (
            <section className="pila pila--estreta" aria-labelledby="cerca-actes">
              <h2 id="cerca-actes">{t("cerca.actes", { n: r.actes.length })}</h2>
              {r.actes.map((x) => <TargetaReunio key={x.reunio.id} r={x.reunio} t={t} idioma={sessio.idioma} fragment={x.fragment} />)}
            </section>
          ) : null}

          {r.informes.length > 0 ? (
            <section className="pila pila--estreta" aria-labelledby="cerca-informes">
              <h2 id="cerca-informes">{t("cerca.informes", { n: r.informes.length })}</h2>
              {r.informes.map((p) => (
                <Link key={p.peticio_id} href={`/informes/${p.peticio_id}`} className="targeta targeta--enllac">
                  <span className="medalla" aria-hidden="true"><Icona nom="fact_check" /></span>
                  <div className="creix pila pila--estreta" style={{ minWidth: 0 }}>
                    <p style={{ fontWeight: 500 }}>{p.alumne_nom || p.alumne_correu}</p>
                    <p className="suau petit">{p.grup_nom}{p.tutor_nom ? ` · ${t("informes.tutor", { nom: p.tutor_nom })}` : ""}</p>
                    <p className="petit">{t("informes.materies", { materies: p.materies.join(" · ") })}</p>
                  </div>
                  <span className={`estat ${p.pendents > 0 && p.data_limit < avui ? "estat--ambre" : ""}`}>{t("informes.termini", { data: formatData(sessio.idioma, p.data_limit, { day: "numeric", month: "short" }) })}</span>
                </Link>
              ))}
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
