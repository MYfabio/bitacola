import Link from "next/link";
import { AnellCobertura } from "@/components/AnellCobertura";
import { Avisos } from "@/components/Avisos";
import { EstatBuit } from "@/components/EstatBuit";
import { Icona } from "@/components/Icona";
import { requerirRol } from "@/lib/auth/sessio";
import { compteDriveDe } from "@/lib/db/actes";
import { pool } from "@/lib/db/client";
import { connexioDe } from "@/lib/db/connexions";
import { carpetaTutoria } from "@/lib/db/tutoria";
import { ErrorGoogle, type CursClassroom } from "@/lib/google/api";
import { cursosDelTutor } from "@/lib/google/servei";
import { creaT, formatData } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";
import { resumInformesDelGrup } from "@/lib/serveis/informes";
import { panellTutoria } from "@/lib/serveis/tutoria";
import { ETAPES } from "@/lib/tutoria/domini";
import { actualitzaGrupTutoriaAccio, esborraGrupTutoriaAccio, importaGrupTutoriaAccio } from "./accions";

export const generateMetadata = titolPagina("tutoria.titol");

/**
 * Acció tutorial del tutor: els seus grups de tutoria, qui encara no ha tingut
 * entrevista aquest curs i l'accés a registrar-ne una de nova.
 */
export default async function Tutoria({ searchParams }: { searchParams: Promise<{ ok?: string; avis?: string; error?: string; alumnes?: string; fora?: string }> }) {
  const sessio = await requerirRol("tutor");
  const t = creaT(sessio.idioma);
  const params = await searchParams;
  const db = pool();
  const esDemo = sessio.centre.es_demo;
  const [grups, connexio, compte, carpeta] = await Promise.all([
    panellTutoria(db, sessio), connexioDe(db, sessio.centre.id, sessio.usuari.id), compteDriveDe(db, sessio.centre.id), carpetaTutoria(db, sessio.centre.id),
  ]);
  const activa = connexio?.estat === "activa";
  let cursos: CursClassroom[] = [];
  let errorGoogle: string | null = null;
  if (activa && !esDemo) {
    try {
      cursos = await cursosDelTutor(db, sessio.centre.id, sessio.usuari.id);
    } catch (e) {
      errorGoogle = e instanceof ErrorGoogle ? e.codi : "servei";
    }
  }
  const driveLlest = compte?.estat === "activa" && Boolean(carpeta);
  // La darrera petició d'informe de cada alumne, per grup.
  const informes = new Map(await Promise.all(grups.map(async (g) => [g.grup.id, await resumInformesDelGrup(db, sessio, g.grup.id)] as const)));

  return (
    <div className="contingut">
      <Avisos params={{ ...params, avis: params.avis ?? errorGoogle ?? undefined }} t={t} />
      <div className="pila pila--estreta">
        <h1>{t("tutoria.titol")}</h1>
        <p className="suau gran">{t("tutoria.intro")}</p>
      </div>
      {!esDemo && !driveLlest ? (
        <p className="avis avis--ambre"><Icona nom="info" /><span>
          {t("tutoria.sense_drive")}
          {sessio.usuari.rols.includes("coordinacio") ? <> <Link href="/actes/organs#tutoria">{t("tutoria.coord.carpeta.configura")}</Link></> : null}
        </span></p>
      ) : null}

      {grups.length === 0 ? (
        <EstatBuit dibuix="grup" titol={t("tutoria.buit")}>
          <p className="suau">{t("tutoria.buit.text")}</p>
        </EstatBuit>
      ) : grups.map(({ grup, alumnes, ambEntrevista, entrevistes }) => (
        <section key={grup.id} id={`grup-${grup.id}`} className="targeta pila">
          <div className="fila fila--entre">
            <div>
              <h2>{grup.nom} <span className="etiqueta">{t(`tutoria.etapa.${grup.etapa}`)}</span></h2>
              <p className="suau petit">{grup.darrera_lectura ? t("tutoria.llegit", { data: formatData(sessio.idioma, grup.darrera_lectura, { dateStyle: "medium" }) }) : null}</p>
            </div>
            {!esDemo ? (
              <form action={actualitzaGrupTutoriaAccio}>
                <input type="hidden" name="grup_id" value={grup.id} />
                <button type="submit" className="boto boto--contorn"><Icona nom="sync" />{t("tutoria.actualitza")}</button>
              </form>
            ) : null}
          </div>
          <div className="resum-cobertura">
            <div>
              <AnellCobertura part={ambEntrevista} total={alumnes.length} etiqueta={t("tutoria.anell", { part: ambEntrevista, total: alumnes.length })} />
              <span className="suau petit resum-cobertura__peu">{t("tutoria.kpi.cobertura")}</span>
            </div>
            <div className="xifres-tutoria">
              <div><span className="xifra">{alumnes.length}</span><span className="suau petit">{t("tutoria.kpi.alumnes")}</span></div>
              <div><span className="xifra">{ambEntrevista}</span><span className="suau petit">{t("tutoria.kpi.amb")}</span></div>
              <div><span className={`xifra${alumnes.length - ambEntrevista > 0 ? " xifra--avis" : ""}`}>{alumnes.length - ambEntrevista}</span><span className="suau petit">{t("tutoria.kpi.sense")}</span></div>
              <div><span className="xifra">{entrevistes}</span><span className="suau petit">{t("tutoria.kpi.entrevistes")}</span></div>
            </div>
          </div>
          <div className="taula-embolcall">
            <table className="taula">
              <thead>
                <tr><th>{t("tutoria.col.alumne")}</th><th>{t("tutoria.col.entrevistes")}</th><th>{t("tutoria.col.darrera")}</th><th>{t("tutoria.col.acords")}</th><th>{t("tutoria.col.informe")}</th><th><span className="nomes-lector">{t("tutoria.col.accions")}</span></th></tr>
              </thead>
              <tbody>
                {alumnes.map((a) => (
                  <tr key={a.alumne_id}>
                    <td>{a.nom || a.correu}</td>
                    <td>{a.entrevistes > 0 ? a.entrevistes : <span className="estat estat--ambre">{t("tutoria.cap")}</span>}</td>
                    <td>{a.darrera ? formatData(sessio.idioma, a.darrera) : "—"}</td>
                    <td className="petit">{a.darrers_acords.length ? a.darrers_acords.map((x) => t(`tutoria.acord.${x}`)).join(" · ") : "—"}</td>
                    <td>
                      {(() => {
                        const inf = informes.get(grup.id)?.get(a.alumne_id);
                        const enllac = `/tutor/tutoria/informe?grup=${grup.id}&alumne=${a.alumne_id}`;
                        if (inf?.estat === "oberta") {
                          return <Link href={enllac} className={`estat ${inf.respostes === inf.total ? "estat--verd" : "estat--ambre"}`} title={t("tutoria.informe.obert")}>{t("tutoria.informe.respostes", { n: inf.respostes, total: inf.total })}</Link>;
                        }
                        if (inf?.estat === "desada" && inf.drive_url) {
                          return <a href={inf.drive_url} target="_blank" rel="noopener noreferrer" className="estat estat--verd">{t("tutoria.informe.desat", { data: formatData(sessio.idioma, inf.data_entrevista, { day: "numeric", month: "short" }) })}</a>;
                        }
                        return <span className="suau">—</span>;
                      })()}
                    </td>
                    <td>
                      <div className="fila" style={{ justifyContent: "flex-end", flexWrap: "nowrap" }}>
                        <Link href={`/tutor/tutoria/informe?grup=${grup.id}&alumne=${a.alumne_id}`} className="boto boto--icona" aria-label={t("tutoria.informe.prepara", { nom: a.nom || a.correu })} title={t("tutoria.informe.prepara", { nom: a.nom || a.correu })}><Icona nom="fact_check" /></Link>
                        {a.drive_url ? <a href={a.drive_url} target="_blank" rel="noopener noreferrer" className="boto boto--icona" aria-label={t("tutoria.obre_document", { nom: a.nom })} title={t("tutoria.obre_document", { nom: a.nom })}><Icona nom="description" /></a> : null}
                        <Link href={`/tutor/tutoria/entrevista?grup=${grup.id}&alumne=${a.alumne_id}`} className="boto boto--tonal"><Icona nom="add" />{t("tutoria.nova")}</Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!esDemo && entrevistes === 0 ? (
            <details className="grup__esborra">
              <summary><Icona nom="delete" mida="petita" />{t("tutoria.esborra")}</summary>
              <div className="pila pila--estreta">
                <p className="suau">{t("tutoria.esborra.text")}</p>
                <form action={esborraGrupTutoriaAccio}>
                  <input type="hidden" name="grup_id" value={grup.id} />
                  <button type="submit" className="boto boto--contorn">{t("tutoria.esborra.confirma", { nom: grup.nom })}</button>
                </form>
              </div>
            </details>
          ) : null}
        </section>
      ))}

      {esDemo ? null : !activa ? (
        <section className="targeta pila">
          <h2>{t("tutoria.importa.titol")}</h2>
          <p className="suau">{t("tutoria.importa.sense_connexio")}</p>
          <div className="accions"><Link href="/tutor/connexio" className="boto boto--ple"><Icona nom="link" />{t("tutoria.importa.connecta")}</Link></div>
        </section>
      ) : !errorGoogle ? (
        <form action={importaGrupTutoriaAccio} className={`targeta pila${grups.length === 0 ? " targeta--seguent" : ""}`}>
          <h2>{t("tutoria.importa.titol")}</h2>
          <p className="suau">{t("tutoria.importa.text")}</p>
          {cursos.length === 0 ? <p className="avis avis--ambre"><Icona nom="info" /><span>{t("connexio.tria.cap_curs")}</span></p> : (
            <>
              <div className="graella">
                <div className="camp">
                  <label htmlFor="curs">{t("connexio.tria.curs")}</label>
                  <select id="curs" name="curs" className="entrada" required defaultValue="">
                    <option value="" disabled>{t("connexio.tria.selecciona")}</option>
                    {cursos.map((c) => <option key={c.id} value={c.id}>{c.name}{c.section ? ` · ${c.section}` : ""}</option>)}
                  </select>
                </div>
                <div className="camp">
                  <label htmlFor="etapa">{t("tutoria.etapa")}</label>
                  <select id="etapa" name="etapa" className="entrada" required defaultValue="">
                    <option value="" disabled>{t("connexio.tria.selecciona")}</option>
                    {ETAPES.map((e) => <option key={e} value={e}>{t(`tutoria.etapa.${e}`)}</option>)}
                  </select>
                </div>
              </div>
              <div className="camp">
                <label htmlFor="nom">{t("tutoria.importa.nom")}</label>
                <input id="nom" name="nom" className="entrada" maxLength={200} required placeholder={t("tutoria.importa.nom_exemple")} />
              </div>
              <div className="accions"><button type="submit" className="boto boto--ple"><Icona nom="group" />{t("tutoria.importa.boto")}</button></div>
            </>
          )}
        </form>
      ) : null}
      <p className="suau petit"><Icona nom="lock" mida="petita" /> {t("tutoria.privacitat")}</p>
    </div>
  );
}
