import Link from "next/link";
import { AnellCobertura } from "@/components/AnellCobertura";
import { Avisos } from "@/components/Avisos";
import { PestanyesSeccio } from "@/components/PestanyesSeccio";
import { Icona } from "@/components/Icona";
import { urlCarpetaDrive } from "@/lib/actes/domini";
import { requerirRol } from "@/lib/auth/sessio";
import { compteDriveDe } from "@/lib/db/actes";
import { pool } from "@/lib/db/client";
import { carpetaTutoria } from "@/lib/db/tutoria";
import { creaT, type T } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";
import { agregatTutoria } from "@/lib/serveis/tutoria";
import { CANALS, INTERLOCUTORS, MINIM_GRUPS_AGREGAT, MOTIUS } from "@/lib/tutoria/domini";

export const generateMetadata = titolPagina("tutoria.coord.titol");

/** Barres horitzontals senzilles: valor i proporció respecte del total de l'etapa. */
function Barres({ valors, total, etiqueta, t }: { valors: [string, number][]; total: number; etiqueta: (v: string) => string; t: T }) {
  const amb = valors.filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  if (amb.length === 0) return <p className="suau petit">{t("tutoria.coord.sense_dades")}</p>;
  return (
    <ul className="barres">
      {amb.map(([v, n]) => (
        <li key={v}>
          <span className="barres__etiqueta">{etiqueta(v)}</span>
          <span className="barres__pista" aria-hidden="true"><span className="barres__valor" style={{ width: `${total ? Math.round((n / total) * 100) : 0}%` }} /></span>
          <span className="barres__n">{n}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Coordinació: la carpeta de tutoria al Drive i la cobertura de l'acció
 * tutorial per etapa. Mai per tutor ni per alumne (protecció del professorat).
 */
export default async function TutoriaCoordinacio({ searchParams }: { searchParams: Promise<{ ok?: string; avis?: string }> }) {
  const sessio = await requerirRol("coordinacio");
  const t = creaT(sessio.idioma);
  const params = await searchParams;
  const db = pool();
  const [etapes, carpeta, compte] = await Promise.all([agregatTutoria(db, sessio), carpetaTutoria(db, sessio.centre.id), compteDriveDe(db, sessio.centre.id)]);

  return (
    <div className="contingut">
      <PestanyesSeccio seccio="coordinacio" actual="/coordinacio/tutoria" rols={sessio.usuari.rols} t={t} />
      <Avisos params={params} t={t} />
      <div className="pila pila--estreta">
        <h1>{t("tutoria.coord.titol")}</h1>
        <p className="suau gran">{t("tutoria.coord.intro", { curs: sessio.centre.curs_actiu })}</p>
      </div>

      {/* Tot el centre: només si totes les etapes es poden mostrar (si no, restant es deduiria la que s'amaga). */}
      {etapes.length > 0 && etapes.every((e) => e.visible) ? (() => {
        const alumnes = etapes.reduce((n, e) => n + e.alumnes, 0);
        const amb = etapes.reduce((n, e) => n + e.alumnes_amb_entrevista, 0);
        return (
          <section className="targeta pila">
            <h2>{t("tutoria.coord.centre")}</h2>
            <div className="resum-cobertura">
              <div>
                <AnellCobertura part={amb} total={alumnes} mida={136} etiqueta={t("tutoria.anell", { part: amb, total: alumnes })} />
                <span className="suau petit resum-cobertura__peu">{t("tutoria.kpi.cobertura")}</span>
              </div>
              <div className="xifres-tutoria">
                <div><span className="xifra">{etapes.reduce((n, e) => n + e.grups, 0)}</span><span className="suau petit">{t("tutoria.kpi.grups")}</span></div>
                <div><span className="xifra">{alumnes}</span><span className="suau petit">{t("tutoria.kpi.alumnes")}</span></div>
                <div><span className={`xifra${alumnes - amb > 0 ? " xifra--avis" : ""}`}>{alumnes - amb}</span><span className="suau petit">{t("tutoria.kpi.sense")}</span></div>
                <div><span className="xifra">{etapes.reduce((n, e) => n + e.entrevistes, 0)}</span><span className="suau petit">{t("tutoria.kpi.entrevistes")}</span></div>
              </div>
            </div>
          </section>
        );
      })() : null}

      <section className="pila">
        {etapes.length === 0 ? <p className="suau">{t("tutoria.coord.cap")}</p> : etapes.map((e) => (
          <article key={e.etapa} className="targeta pila">
            <div className="fila fila--entre">
              <h2>{t(`tutoria.etapa.${e.etapa}`)}</h2>
              <span className="suau petit">{t("tutoria.coord.grups", { n: e.grups })}</span>
            </div>
            {!e.visible ? (
              <p className="avis"><Icona nom="lock" /><span>{t("tutoria.coord.massa_pocs", { n: MINIM_GRUPS_AGREGAT })}</span></p>
            ) : (
              <>
                <div className="resum-cobertura">
                  <div>
                    <AnellCobertura part={e.alumnes_amb_entrevista} total={e.alumnes} etiqueta={t("tutoria.anell", { part: e.alumnes_amb_entrevista, total: e.alumnes })} />
                    <span className="suau petit resum-cobertura__peu">{t("tutoria.kpi.cobertura")}</span>
                  </div>
                  <div className="xifres-tutoria">
                    <div><span className="xifra">{e.alumnes_amb_entrevista} / {e.alumnes}</span><span className="suau petit">{t("tutoria.kpi.amb")}</span></div>
                    <div><span className="xifra">{e.entrevistes}</span><span className="suau petit">{t("tutoria.kpi.entrevistes")}</span></div>
                  </div>
                </div>
                <div className="graella">
                  <div className="pila pila--estreta">
                    <h3>{t("fml02.canal")}</h3>
                    <Barres valors={CANALS.map((c) => [c, e.distribucio.canal[c] ?? 0])} total={e.entrevistes} etiqueta={(v) => t(`tutoria.canal.${v as (typeof CANALS)[number]}`)} t={t} />
                  </div>
                  <div className="pila pila--estreta">
                    <h3>{t("fml02.interlocutor")}</h3>
                    <Barres valors={INTERLOCUTORS.map((i) => [i, e.distribucio.interlocutor[i] ?? 0])} total={e.entrevistes} etiqueta={(v) => t(`tutoria.interlocutor.${v as (typeof INTERLOCUTORS)[number]}`)} t={t} />
                  </div>
                  <div className="pila pila--estreta">
                    <h3>{t("fml02.motius")}</h3>
                    <Barres valors={MOTIUS.map((m) => [m, e.distribucio.motiu[m] ?? 0])} total={e.entrevistes} etiqueta={(v) => t(`tutoria.motiu.${v as (typeof MOTIUS)[number]}`)} t={t} />
                  </div>
                </div>
              </>
            )}
          </article>
        ))}
        <p className="suau petit"><Icona nom="verified_user" mida="petita" /> {t("tutoria.coord.proteccio", { n: MINIM_GRUPS_AGREGAT })}</p>
      </section>

      {/* La carpeta es configura amb la resta del Drive, a «Òrgans i Drive». */}
      <section className="targeta pila" id="carpeta">
        <h2>{t("tutoria.coord.carpeta.titol")}</h2>
        {carpeta && compte?.estat === "activa"
          ? <p className="avis avis--verd"><Icona nom="folder" /><span>{t("tutoria.coord.carpeta.feta")}</span></p>
          : <p className="avis avis--ambre"><Icona nom="info" /><span>{t("tutoria.coord.carpeta.falta")}</span></p>}
        <div className="accions">
          {carpeta ? <a href={urlCarpetaDrive(carpeta)} target="_blank" rel="noopener noreferrer" className="boto boto--text"><Icona nom="folder" />{t("organs.obre_carpeta")}</a> : null}
          <Link href="/actes/organs#tutoria" className="boto boto--ple"><Icona nom="settings" />{t("tutoria.coord.carpeta.configura")}</Link>
        </div>
      </section>
    </div>
  );
}
