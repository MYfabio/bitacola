import Link from "next/link";
import { Avisos } from "@/components/Avisos";
import { PestanyesSeccio } from "@/components/PestanyesSeccio";
import { Icona } from "@/components/Icona";
import { TIPUS_ORGAN, urlCarpetaDrive } from "@/lib/actes/domini";
import { googleConfigurat, teScopeCalendar, teScopeCorreu } from "@/lib/auth/google";
import { requerirRol } from "@/lib/auth/sessio";
import { compteDriveDe, membresDe, scopesCompteDrive } from "@/lib/db/actes";
import { pool } from "@/lib/db/client";
import { creaT, formatData } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";
import { carpetaTutoria } from "@/lib/db/tutoria";
import { llistaOrgans } from "@/lib/serveis/actes";
import { desaCarpetaTutoriaAccio } from "../../coordinacio/tutoria/accions";
import {
  afegeixMembreAccio, canviaRolMembreAccio, desaOrganAccio, desconnectaDriveAccio, esborraOrganAccio, nouOrganAccio, treuMembreAccio,
} from "../accions";

export const generateMetadata = titolPagina("organs.titol");

/**
 * Coordinació: els òrgans que fan actes (departaments, equips docents…), qui
 * en forma part i on es desen les actes, i el compte de Bitàcola al Drive.
 */
export default async function Organs({ searchParams }: { searchParams: Promise<{ ok?: string; avis?: string; error?: string; obert?: string }> }) {
  const sessio = await requerirRol("coordinacio");
  const t = creaT(sessio.idioma);
  const params = await searchParams;
  const db = pool();
  const esDemo = sessio.centre.es_demo;
  const [organs, compte, scopes, carpetaTut] = await Promise.all([
    llistaOrgans(db, sessio), compteDriveDe(db, sessio.centre.id), scopesCompteDrive(db, sessio.centre.id), carpetaTutoria(db, sessio.centre.id),
  ]);
  const membres = new Map(await Promise.all(organs.map(async (o) => [o.id, await membresDe(db, sessio.centre.id, o.id)] as const)));
  const actiu = compte?.estat === "activa";
  const ambCalendar = teScopeCalendar(scopes);
  const ambCorreu = teScopeCorreu(scopes);

  return (
    <div className="contingut contingut--estret">
      <PestanyesSeccio seccio="configuracio" actual="/actes/organs" rols={sessio.usuari.rols} t={t} />
      <Avisos params={params} t={t} />
      <div className="pila pila--estreta">
        <h1>{t("organs.titol")}</h1>
        <p className="suau gran">{t("organs.intro")}</p>
      </div>

      <section id="drive" className={`targeta pila${!actiu ? " targeta--seguent" : ""}`}>
        <div className="fila fila--entre">
          <h2>{t("organs.drive.titol")}</h2>
          {actiu ? <span className="estat estat--verd">{t("connexio.activa")}</span> : compte ? <span className="estat estat--ambre">{t("connexio.caducada")}</span> : <span className="estat">{t("connexio.cap")}</span>}
        </div>
        <p className="suau">{t("organs.drive.text")}</p>
        {compte ? <p>{t("organs.drive.compte", { correu: compte.correu_google, data: formatData(sessio.idioma, compte.connectat_a, { dateStyle: "long" }) })}</p> : null}
        {actiu ? (
          ambCalendar
            ? <p className="avis avis--verd"><Icona nom="calendar_today" /><span>{t("organs.drive.calendar_si")}</span></p>
            : <p className="avis avis--ambre"><Icona nom="calendar_today" /><span>{t("organs.drive.calendar_no")}</span></p>
        ) : null}
        {actiu ? (
          ambCorreu
            ? <p className="avis avis--verd"><Icona nom="chat" /><span>{t("organs.drive.correu_si")}</span></p>
            : <p className="avis avis--ambre"><Icona nom="chat" /><span>{t("organs.drive.correu_no")}</span></p>
        ) : null}
        <details className="ajuda__pregunta" open={!compte}>
          <summary>{t("organs.drive.com")}<Icona nom="keyboard_arrow_down" mida="petita" /></summary>
          <ol className="ajuda__passos">
            {(["ajuda.actes.drive.1", "ajuda.actes.drive.2", "ajuda.actes.drive.3", "ajuda.actes.drive.4"] as const).map((c) => <li key={c}>{t(c)}</li>)}
          </ol>
        </details>
        <p className="avis"><Icona nom="lock" /><span>{t("organs.drive.seguretat")}</span></p>
        {esDemo ? <p className="suau petit">{t("organs.demo")}</p> : !googleConfigurat() ? (
          <p className="avis avis--ambre"><Icona nom="info" /><span>{t("avis.google_configuracio")}</span></p>
        ) : (
          <div className="accions">
            {compte ? <form action={desconnectaDriveAccio}><button type="submit" className="boto">{t("connexio.desconnecta")}</button></form> : null}
            <a href="/api/google/actes/connecta" className={`boto ${actiu ? "boto--contorn" : "boto--ple"}`}><Icona nom="link" />{compte ? t("organs.drive.reconnecta") : t("organs.drive.connecta")}</a>
          </div>
        )}
      </section>

      <form action={desaCarpetaTutoriaAccio} className="targeta pila" id="tutoria">
        <h2>{t("tutoria.coord.carpeta.titol")}</h2>
        <p className="suau">{t("tutoria.coord.carpeta.text")}</p>
        <div className="camp">
          <label htmlFor="carpeta-tutoria">{t("tutoria.coord.carpeta.camp")}</label>
          <input id="carpeta-tutoria" name="carpeta" className="entrada" defaultValue={carpetaTut ? urlCarpetaDrive(carpetaTut) : ""} placeholder="https://drive.google.com/drive/folders/…" />
        </div>
        <div className="accions">
          {carpetaTut ? <a href={urlCarpetaDrive(carpetaTut)} target="_blank" rel="noopener noreferrer" className="boto boto--text"><Icona nom="folder" />{t("organs.obre_carpeta")}</a> : null}
          <button type="submit" className="boto boto--ple" disabled={esDemo}>{t("comu.desa")}</button>
        </div>
      </form>

      <section className="pila">
        <h2>{t("organs.llista")}</h2>
        {organs.length === 0 ? <p className="suau">{t("organs.cap")}</p> : null}
        {organs.map((o) => {
          const ms = membres.get(o.id) ?? [];
          const caps = ms.filter((m) => m.rol === "cap").map((m) => m.nom || m.correu);
          return (
            <details key={o.id} id={`organ-${o.id}`} className="targeta organ" open={params.obert === String(o.id)}>
              <summary className="fila fila--entre">
                <span className="creix">
                  <strong>{o.nom}</strong> <span className="etiqueta">{t(`organs.tipus.${o.tipus}`)}</span>
                  <br /><span className="suau petit">{caps.length > 0 ? t("organs.resum", { cap: caps.join(", "), membres: o.membres, reunions: o.reunions }) : t("organs.resum_sense_cap", { membres: o.membres, reunions: o.reunions })}</span>
                </span>
                {!o.drive_carpeta_id ? <span className="estat estat--ambre">{t("organs.sense_carpeta")}</span> : null}
                <Icona nom="keyboard_arrow_down" />
              </summary>
              <div className="pila" style={{ marginTop: 16 }}>
                <form action={desaOrganAccio} className="pila">
                  <input type="hidden" name="organ_id" value={o.id} />
                  <div className="graella">
                    <div className="camp">
                      <label htmlFor={`nom-${o.id}`}>{t("organs.nom")}</label>
                      <input id={`nom-${o.id}`} name="nom" className="entrada" defaultValue={o.nom} maxLength={120} required />
                    </div>
                    <div className="camp">
                      <label htmlFor={`tipus-${o.id}`}>{t("organs.tipus")}</label>
                      <select id={`tipus-${o.id}`} name="tipus" className="entrada" defaultValue={o.tipus}>
                        {TIPUS_ORGAN.map((x) => <option key={x} value={x}>{t(`organs.tipus.${x}`)}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="camp">
                    <label htmlFor={`carpeta-${o.id}`}>{t("organs.carpeta")}</label>
                    <input id={`carpeta-${o.id}`} name="carpeta" className="entrada" defaultValue={o.drive_carpeta_id ? urlCarpetaDrive(o.drive_carpeta_id) : ""} placeholder="https://drive.google.com/drive/folders/…" aria-describedby={`carpeta-ajuda-${o.id}`} />
                    <p id={`carpeta-ajuda-${o.id}`} className="camp__ajuda">{t("organs.carpeta.ajuda")}</p>
                  </div>
                  <div className="accions">
                    {o.drive_carpeta_id ? <a href={urlCarpetaDrive(o.drive_carpeta_id)} target="_blank" rel="noopener noreferrer" className="boto boto--text"><Icona nom="folder" />{t("organs.obre_carpeta")}</a> : null}
                    <button type="submit" className="boto boto--contorn" disabled={esDemo}>{t("comu.desa")}</button>
                  </div>
                </form>

                <div className="pila pila--estreta">
                  <h3>{t("organs.membres")}</h3>
                  {ms.length === 0 ? <p className="suau">{t("organs.membres.cap")}</p> : null}
                  {ms.map((m) => (
                    <div key={m.usuari_id} className="fila fila--entre membre">
                      <div className="creix" style={{ minWidth: 180 }}>
                        <p style={{ fontWeight: 500 }}>{m.nom || m.correu}</p>
                        <p className="suau petit">{m.correu}</p>
                      </div>
                      <form action={canviaRolMembreAccio} className="fila">
                        <input type="hidden" name="organ_id" value={o.id} />
                        <input type="hidden" name="usuari_id" value={m.usuari_id} />
                        <input type="hidden" name="rol" value={m.rol === "cap" ? "membre" : "cap"} />
                        <span className={`estat${m.rol === "cap" ? " estat--blau" : ""}`}>{t(`actes.rol.${m.rol}`)}</span>
                        <button type="submit" className="boto boto--text" disabled={esDemo}>{m.rol === "cap" ? t("organs.fes_membre") : t("organs.fes_cap")}</button>
                      </form>
                      <form action={treuMembreAccio}>
                        <input type="hidden" name="organ_id" value={o.id} />
                        <input type="hidden" name="usuari_id" value={m.usuari_id} />
                        <button type="submit" className="boto boto--icona" aria-label={t("organs.treu", { nom: m.nom || m.correu })} title={t("organs.treu", { nom: m.nom || m.correu })} disabled={esDemo}><Icona nom="close" /></button>
                      </form>
                    </div>
                  ))}
                  <form action={afegeixMembreAccio} className="fila" style={{ alignItems: "flex-end", borderTop: "1px solid var(--contorn)", paddingTop: 12 }}>
                    <input type="hidden" name="organ_id" value={o.id} />
                    <div className="camp creix" style={{ minWidth: 220 }}>
                      <label htmlFor={`correu-${o.id}`}>{t("organs.afegeix.correu")}</label>
                      <input id={`correu-${o.id}`} name="correu" type="email" className="entrada" placeholder={`nom@${sessio.centre.domini_google}`} required />
                    </div>
                    <div className="camp">
                      <label htmlFor={`rol-${o.id}`}>{t("organs.afegeix.rol")}</label>
                      <select id={`rol-${o.id}`} name="rol" className="entrada" defaultValue="membre">
                        <option value="membre">{t("actes.rol.membre")}</option>
                        <option value="cap">{t("actes.rol.cap")}</option>
                      </select>
                    </div>
                    <button type="submit" className="boto boto--tonal" disabled={esDemo}><Icona nom="add" />{t("organs.afegeix")}</button>
                  </form>
                  <p className="camp__ajuda">{t("organs.afegeix.ajuda")}</p>
                </div>

                {o.reunions === 0 && !esDemo ? (
                  <details className="grup__esborra">
                    <summary><Icona nom="delete" mida="petita" />{t("organs.esborra")}</summary>
                    <div className="pila pila--estreta">
                      <p className="suau">{t("organs.esborra.text")}</p>
                      <form action={esborraOrganAccio}>
                        <input type="hidden" name="organ_id" value={o.id} />
                        <button type="submit" className="boto boto--contorn">{t("organs.esborra.confirma", { nom: o.nom })}</button>
                      </form>
                    </div>
                  </details>
                ) : null}
              </div>
            </details>
          );
        })}
      </section>

      <form id="nou" action={nouOrganAccio} className="targeta pila">
        <h2>{t("organs.nou")}</h2>
        <div className="graella">
          <div className="camp">
            <label htmlFor="nou-nom">{t("organs.nom")}</label>
            <input id="nou-nom" name="nom" className="entrada" maxLength={120} placeholder={t("organs.nom.exemple")} required />
          </div>
          <div className="camp">
            <label htmlFor="nou-tipus">{t("organs.tipus")}</label>
            <select id="nou-tipus" name="tipus" className="entrada" defaultValue="departament">
              {TIPUS_ORGAN.map((x) => <option key={x} value={x}>{t(`organs.tipus.${x}`)}</option>)}
            </select>
          </div>
        </div>
        <div className="camp">
          <label htmlFor="nou-carpeta">{t("organs.carpeta")}</label>
          <input id="nou-carpeta" name="carpeta" className="entrada" placeholder="https://drive.google.com/drive/folders/…" aria-describedby="nou-carpeta-ajuda" />
          <p id="nou-carpeta-ajuda" className="camp__ajuda">{t("organs.carpeta.ajuda")}</p>
        </div>
        <div className="accions">
          <Link href="/actes" className="boto">{t("actes.titol")}</Link>
          <button type="submit" className="boto boto--ple" disabled={esDemo}><Icona nom="add" />{t("organs.crea")}</button>
        </div>
      </form>
    </div>
  );
}
