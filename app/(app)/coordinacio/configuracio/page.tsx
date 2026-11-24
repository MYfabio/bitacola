import Link from "next/link";
import { Avisos } from "@/components/Avisos";
import { PestanyesSeccio } from "@/components/PestanyesSeccio";
import { ConsellFlotant } from "@/components/ConsellFlotant";
import { Icona } from "@/components/Icona";
import { requerirRol } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { docentsDelCentre } from "@/lib/db/usuaris";
import { dataEsborrat, dataFiCurs } from "@/lib/esborrat";
import { creaT, formatData, NOMS_IDIOMA } from "@/lib/i18n";
import { afegeixDocentAccio, canviaRolsAccio, desaConfiguracioAccio } from "../accions";
import { titolPagina } from "@/lib/i18n/servidor";

export const generateMetadata = titolPagina("config.titol");

export default async function Configuracio({ searchParams }: { searchParams: Promise<{ ok?: string; avis?: string }> }) {
  const sessio = await requerirRol("coordinacio", "admin");
  const t = creaT(sessio.idioma);
  const params = await searchParams;
  const c = sessio.centre;
  const docents = await docentsDelCentre(pool(), c.id);
  return (
    <div className="contingut contingut--estret">
      <PestanyesSeccio seccio="configuracio" actual="/coordinacio/configuracio" rols={sessio.usuari.rols} t={t} />
      <Avisos params={params} t={t} />
      <div className="pila pila--estreta">
        <div className="fila fila--entre">
          <h1>{t("config.titol")}</h1>
          <ConsellFlotant
            id="configuracio"
            titol={t("consell.config.titol")}
            passos={[t("ajuda.coordinacio.2"), t("ajuda.coordinacio.usuaris"), t("ajuda.coordinacio.4")]}
            ajuda={{ href: "/ajuda#coordinacio", text: t("consell.mes_ajuda") }}
          />
        </div>
        <p className="suau gran">{c.nom} · {c.domini_google}</p>
      </div>

      <form action={desaConfiguracioAccio} className="targeta pila">
        <h2>{t("config.curs.titol")}</h2>
        <p className="suau">{t("config.dates.ajuda")}</p>
        <div className="graella">
          <div className="camp">
            <label htmlFor="curs_actiu">{t("config.curs_actiu")}</label>
            <input id="curs_actiu" name="curs_actiu" className="entrada" defaultValue={c.curs_actiu} pattern="\d{4}-\d{4}" required aria-describedby="curs-ajuda" />
            <p id="curs-ajuda" className="camp__ajuda">{t("config.curs_actiu.ajuda")}</p>
          </div>
          <div className="camp">
            <label htmlFor="data_inici">{t("config.data_inici")}</label>
            <input id="data_inici" name="data_inici" type="date" className="entrada" defaultValue={c.data_inici ?? ""} aria-describedby="inici-ajuda" />
            <p id="inici-ajuda" className="camp__ajuda">{t("config.data_inici.ajuda")}</p>
          </div>
          <div className="camp">
            <label htmlFor="data_lliurament">{t("config.data_lliurament")}</label>
            <input id="data_lliurament" name="data_lliurament" type="date" className="entrada" defaultValue={c.data_lliurament ?? ""} aria-describedby="lliurament-ajuda" />
            <p id="lliurament-ajuda" className="camp__ajuda">{t("config.data_lliurament.ajuda")}</p>
          </div>
          <div className="camp">
            <label htmlFor="idioma_defecte">{t("config.idioma")}</label>
            <select id="idioma_defecte" name="idioma_defecte" className="entrada" defaultValue={c.idioma_defecte}>
              <option value="ca">{NOMS_IDIOMA.ca}</option>
              <option value="es">{NOMS_IDIOMA.es}</option>
            </select>
          </div>
        </div>

        <h2>{t("config.criteris.titol")}</h2>
        <div className="graella">
          <div className="camp">
            <label htmlFor="rubrica">{t("config.rubrica")}</label>
            <input id="rubrica" className="entrada" value={c.rubrica_versio} readOnly aria-describedby="rubrica-ajuda" />
            <p id="rubrica-ajuda" className="camp__ajuda">{t("config.rubrica.ajuda")}</p>
          </div>
          <div className="camp">
            <label htmlFor="escala">{t("config.escala")}</label>
            <input id="escala" className="entrada" value={t("config.escala.valor")} readOnly aria-describedby="escala-ajuda" />
            <p id="escala-ajuda" className="camp__ajuda">{t("config.escala.ajuda")}</p>
          </div>
        </div>
        <div className="graella">
          <div className="camp">
            <label htmlFor="llindar_salt_paraules">{t("config.salt_paraules")}</label>
            <input id="llindar_salt_paraules" name="llindar_salt_paraules" type="number" min={100} max={20000} step={50} className="entrada" defaultValue={c.llindar_salt_paraules} required />
          </div>
          <div className="camp">
            <label htmlFor="llindar_salt_minuts">{t("config.salt_minuts")}</label>
            <input id="llindar_salt_minuts" name="llindar_salt_minuts" type="number" min={1} max={240} className="entrada" defaultValue={c.llindar_salt_minuts} required />
          </div>
        </div>
        <p className="camp__ajuda">{t("config.salt.ajuda")}</p>

        <h2>{t("config.dades.titol")}</h2>
        <div className="camp" style={{ maxWidth: 320 }}>
          <label htmlFor="termini_esborrat_mesos">{t("config.esborrat")}</label>
          <input id="termini_esborrat_mesos" name="termini_esborrat_mesos" type="number" min={1} max={60} className="entrada" defaultValue={c.termini_esborrat_mesos} required aria-describedby="esborrat-ajuda" />
          <p id="esborrat-ajuda" className="camp__ajuda">{t("config.esborrat.ajuda")}</p>
          {dataEsborrat(c.curs_actiu, c.termini_esborrat_mesos) ? (
            <p className="camp__ajuda">
              {t("config.esborrat.data", {
                curs: c.curs_actiu,
                tancament: formatData(sessio.idioma, dataFiCurs(c.curs_actiu)!, { dateStyle: "long" }),
                data: formatData(sessio.idioma, dataEsborrat(c.curs_actiu, c.termini_esborrat_mesos)!, { dateStyle: "long" }),
              })}
            </p>
          ) : null}
        </div>
        <div className="accions"><button type="submit" className="boto boto--ple">{t("comu.desa")}</button></div>
      </form>

      <section className="targeta pila" id="docents">
        <h2>{t("config.docents.titol")}</h2>
        <p className="suau">{t("config.docents.text")}</p>
        <p className="avis"><Icona nom="table_chart" /><span><Link href="/coordinacio/usuaris">{t("config.docents.full")}</Link></span></p>
        {docents.map((d) => (
          <form key={d.id} action={canviaRolsAccio} className="fila fila--entre" style={{ borderTop: "1px solid var(--contorn)", paddingTop: 12 }}>
            <input type="hidden" name="usuari_id" value={d.id} />
            <div className="creix" style={{ minWidth: 180 }}>
              <p style={{ fontWeight: 500 }}>{d.nom || d.correu}</p>
              <p className="suau petit">{d.correu}</p>
            </div>
            <label className="casella"><input type="checkbox" name="docent" defaultChecked={d.rols.includes("docent")} /><span>{t("rol.docent")}</span></label>
            <label className="casella"><input type="checkbox" name="tutor" defaultChecked={d.rols.includes("tutor")} /><span>{t("rol.tutor")}</span></label>
            <label className="casella"><input type="checkbox" name="coordinacio" defaultChecked={d.rols.includes("coordinacio")} /><span>{t("rol.coordinacio")}</span></label>
            {d.rols.includes("admin") ? <span className="etiqueta">{t("rol.admin")}</span> : null}
            <button type="submit" className="boto boto--contorn" aria-label={t("config.docents.desa_de", { nom: d.nom || d.correu })}>{t("comu.desa")}</button>
          </form>
        ))}

        <form action={afegeixDocentAccio} className="fila" style={{ alignItems: "flex-end", borderTop: "1px solid var(--contorn)", paddingTop: 16 }}>
          <div className="camp creix" style={{ minWidth: 220 }}>
            <label htmlFor="correu">{t("config.docents.correu")}</label>
            <input id="correu" name="correu" type="email" className="entrada" placeholder={`nom@${c.domini_google}`} required aria-describedby="correu-ajuda" />
            <p id="correu-ajuda" className="camp__ajuda">{t("config.docents.correu.ajuda", { domini: c.domini_google })}</p>
          </div>
          <div className="camp">
            <label htmlFor="rol">{t("config.docents.rol")}</label>
            <select id="rol" name="rol" className="entrada" defaultValue="tutor">
              <option value="tutor">{t("rol.tutor")}</option>
              <option value="docent">{t("rol.docent")}</option>
              <option value="coordinacio">{t("rol.coordinacio")}</option>
            </select>
          </div>
          <button type="submit" className="boto boto--tonal"><Icona nom="add" />{t("config.docents.afegeix")}</button>
        </form>
      </section>
    </div>
  );
}
