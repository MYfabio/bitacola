import { Avisos } from "@/components/Avisos";
import { ConsellFlotant } from "@/components/ConsellFlotant";
import { Icona } from "@/components/Icona";
import { googleConfigurat } from "@/lib/auth/google";
import { requerirRol } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { connexioDe } from "@/lib/db/connexions";
import { grupsDelTutor } from "@/lib/db/treballs";
import { ErrorGoogle, type CursClassroom, type TascaClassroom } from "@/lib/google/api";
import { cursosDelTutor, tasquesDelCurs } from "@/lib/google/servei";
import { TIPUS_TREBALL } from "@/lib/domini";
import { creaT, fa, formatData, type Clau } from "@/lib/i18n";
import { actualitzaGrupAccio, desconnectaAccio, esborraGrupAccio, importaGrupAccio } from "../accions";
import { titolPagina } from "@/lib/i18n/servidor";

export const generateMetadata = titolPagina("connexio.titol");

const PERMISOS: Clau[] = ["connexio.permis.cursos", "connexio.permis.llistes", "connexio.permis.tasques", "connexio.permis.drive"];

/** Connexió del tutor amb Classroom i Drive (només lectura) i importació de tasques: el TR o qualsevol altre treball llarg. */
export default async function Connexio({ searchParams }: { searchParams: Promise<{ ok?: string; avis?: string; error?: string; curs?: string; alumnes?: string; fora?: string; fitxers?: string; congelats?: string }> }) {
  const sessio = await requerirRol("tutor");
  const t = creaT(sessio.idioma);
  const params = await searchParams;
  const db = pool();
  const esDemo = sessio.centre.es_demo;
  const [connexio, grups] = await Promise.all([
    connexioDe(db, sessio.centre.id, sessio.usuari.id),
    grupsDelTutor(db, sessio.centre.id, sessio.usuari.id, sessio.centre.curs_actiu),
  ]);
  const activa = connexio?.estat === "activa";

  // Cursos i tasques es demanen a Google només amb una connexió real i activa.
  let cursos: CursClassroom[] = [];
  let tasques: TascaClassroom[] = [];
  let errorGoogle: string | null = null;
  if (activa && !esDemo) {
    try {
      cursos = await cursosDelTutor(db, sessio.centre.id, sessio.usuari.id);
      if (params.curs && cursos.some((c) => c.id === params.curs)) tasques = await tasquesDelCurs(db, sessio.centre.id, sessio.usuari.id, params.curs);
    } catch (e) {
      errorGoogle = e instanceof ErrorGoogle ? e.codi : "servei";
    }
  }
  const cursTriat = cursos.find((c) => c.id === params.curs) ?? null;

  return (
    <div className="contingut contingut--estret">
      <Avisos params={{ ...params, avis: params.avis ?? errorGoogle ?? undefined }} t={t} />
      <div className="pila pila--estreta">
        <div className="fila fila--entre">
          <h1>{t("connexio.titol")}</h1>
          <ConsellFlotant
            id="connexio"
            titol={t("connexio.com.titol")}
            passos={[t("connexio.com.1"), t("connexio.com.2"), t("connexio.com.3"), t("connexio.com.4"), t("connexio.menors")]}
            ajuda={{ href: "/ajuda#tutor", text: t("consell.mes_ajuda") }}
          />
        </div>
        <p className="suau gran">{t("connexio.intro")}</p>
      </div>

      <section className="targeta pila">
        <div className="fila fila--entre">
          <h2>{t("connexio.estat")}</h2>
          {activa && !errorGoogle
            ? <span className="estat estat--verd">{t("connexio.activa")}</span>
            : connexio ? <span className="estat estat--ambre">{t("connexio.caducada")}</span> : <span className="estat">{t("connexio.cap")}</span>}
        </div>
        {connexio ? (
          <p className="suau">{t("connexio.compte", { correu: connexio.correu_google, data: formatData(sessio.idioma, connexio.connectada_a, { dateStyle: "long" }) })}</p>
        ) : null}
        <div>
          <p style={{ fontWeight: 500 }}>{t("connexio.permisos")}</p>
          <ul style={{ margin: "8px 0 0", paddingLeft: 20 }} className="pila pila--estreta">
            {PERMISOS.map((p) => <li key={p}>{t(p)}</li>)}
          </ul>
        </div>
        <p className="avis"><Icona nom="lock" /><span>{t("connexio.nomes_lectura")}</span></p>
        {esDemo ? (
          <p className="suau petit">{t("connexio.demo")}</p>
        ) : !googleConfigurat() ? (
          <p className="avis avis--ambre"><Icona nom="info" /><span>{t("avis.google_configuracio")}</span></p>
        ) : (
          <div className="accions">
            {connexio ? <form action={desconnectaAccio}><button type="submit" className="boto">{t("connexio.desconnecta")}</button></form> : null}
            <a href="/api/google/connecta" className={`boto ${activa && !errorGoogle ? "boto--contorn" : "boto--ple"}`}><Icona nom="link" />{connexio ? t("connexio.reconnecta") : t("connexio.connecta")}</a>
          </div>
        )}
      </section>

      {grups.length > 0 ? (
        <section className="targeta pila">
          <h2>{t("connexio.grups")}</h2>
          {grups.map((g) => (
            <div key={g.id} className="grup">
              <div className="fila fila--entre">
                <div>
                  <p style={{ fontWeight: 500 }}>{g.nom} <span className={`etiqueta etiqueta--${g.tipus}`}>{t(`treball_tipus.${g.tipus}`)}</span></p>
                  <p className="suau petit">{g.error_recollida ? t("panell.recollida_error") : g.darrera_recollida ? t("panell.recollida", { quan: fa(sessio.idioma, g.darrera_recollida) }) : t("panell.recollida_mai")}</p>
                </div>
                <form action={actualitzaGrupAccio}>
                  <input type="hidden" name="grup_id" value={g.id} />
                  <input type="hidden" name="tornar" value="connexio" />
                  <button type="submit" className="boto boto--contorn"><Icona nom="sync" />{t("panell.actualitza")}</button>
                </form>
              </div>
              {esDemo ? null : (
                // Dos passos (obrir i confirmar) en lloc d'un diàleg del navegador.
                <details className="grup__esborra">
                  <summary><Icona nom="delete" mida="petita" />{t("connexio.esborra")}</summary>
                  <div className="pila pila--estreta">
                    <p className="suau">{t("connexio.esborra.text")}</p>
                    <form action={esborraGrupAccio}>
                      <input type="hidden" name="grup_id" value={g.id} />
                      <button type="submit" className="boto boto--contorn">{t("connexio.esborra.confirma", { nom: g.nom })}</button>
                    </form>
                  </div>
                </details>
              )}
            </div>
          ))}
        </section>
      ) : null}

      {activa && !esDemo && !errorGoogle ? (
        // Si encara no hi ha cap grup, triar la tasca és el pas següent: la targeta es destaca.
        <section className={`targeta pila${grups.length === 0 ? " targeta--seguent" : ""}`}>
          <h2>{t("connexio.tria.titol")}</h2>
          <p className="suau">{t("connexio.tria.text")}</p>
          {cursos.length === 0 ? <p className="avis avis--ambre"><Icona nom="info" /><span>{t("connexio.tria.cap_curs")}</span></p> : (
            <form method="get" className="fila" style={{ alignItems: "flex-end" }}>
              <div className="camp creix" style={{ minWidth: 220 }}>
                <label htmlFor="curs">{t("connexio.tria.curs")}</label>
                <select id="curs" name="curs" className="entrada" defaultValue={params.curs ?? ""} required>
                  <option value="" disabled>{t("connexio.tria.selecciona")}</option>
                  {cursos.map((c) => <option key={c.id} value={c.id}>{c.name}{c.section ? ` · ${c.section}` : ""}</option>)}
                </select>
              </div>
              <button type="submit" className="boto boto--contorn">{t("connexio.tria.veu_tasques")}</button>
            </form>
          )}
          {cursTriat ? (
            tasques.length === 0 ? <p className="avis avis--ambre"><Icona nom="info" /><span>{t("connexio.tria.cap_tasca")}</span></p> : (
              <form action={importaGrupAccio} className="pila">
                <input type="hidden" name="curs" value={cursTriat.id} />
                <div className="camp">
                  <label htmlFor="tasca">{t("connexio.tria.tasca")}</label>
                  <select id="tasca" name="tasca" className="entrada" required>
                    {tasques.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
                  </select>
                </div>
                <fieldset className="camp">
                  <legend>{t("connexio.tipus.titol")}</legend>
                  {/* Sense valor per defecte: el docent ho ha de triar (canvia fases, dates i qui ho veu). */}
                  <div className="opcions opcions-tipus">
                    {TIPUS_TREBALL.map((tipus) => (
                      <label key={tipus} className="opcio">
                        <input type="radio" name="tipus" value={tipus} required />
                        <span><strong>{t(`connexio.tipus.${tipus}`)}</strong><br /><span className="petit">{t(`connexio.tipus.${tipus}.ajuda`)}</span></span>
                      </label>
                    ))}
                  </div>
                  <p className="camp__ajuda">{t("connexio.tipus.fix")}</p>
                </fieldset>
                <div className="camp">
                  <label htmlFor="nom">{t("connexio.tria.nom")}</label>
                  <input id="nom" name="nom" className="entrada" defaultValue={`${cursTriat.name}${cursTriat.section ? ` · ${cursTriat.section}` : ""}`} maxLength={200} required />
                </div>
                <div className="accions"><button type="submit" className="boto boto--ple">{t("connexio.tria.importa")}</button></div>
              </form>
            )
          ) : null}
        </section>
      ) : null}

    </div>
  );
}
