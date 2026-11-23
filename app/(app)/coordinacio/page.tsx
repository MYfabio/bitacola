import Link from "next/link";
import { Avisos } from "@/components/Avisos";
import { PestanyesSeccio } from "@/components/PestanyesSeccio";
import { EstatBuit } from "@/components/EstatBuit";
import { Icona, type NomIcona } from "@/components/Icona";
import { TaulaPanell } from "@/components/TaulaPanell";
import { requerirRol } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { creaT, diesFins, formatData, type Clau } from "@/lib/i18n";
import { aFilaVista } from "@/lib/panell-vista";
import { estatDelCurs } from "@/lib/serveis/docent";
import { titolPagina } from "@/lib/i18n/servidor";

export const generateMetadata = titolPagina("curs.titol");

export default async function EstatCurs({ searchParams }: { searchParams: Promise<{ ok?: string; avis?: string }> }) {
  const sessio = await requerirRol("coordinacio");
  const t = creaT(sessio.idioma);
  const params = await searchParams;
  const ara = new Date();
  const estat = await estatDelCurs(pool(), sessio, ara);
  const { totals } = estat;
  const data = sessio.centre.data_lliurament;
  const dies = data ? diesFins(data, ara) : null;

  const xifres: { clau: Clau; valor: number; icona: NomIcona; color?: string }[] = [
    { clau: "curs.total", valor: totals.treballs, icona: "description" },
    { clau: "curs.lliurats", valor: totals.lliurats, icona: "task_alt", color: "medalla--verd" },
    { clau: "curs.pendents", valor: totals.pendents, icona: "schedule" },
    { clau: "curs.sense_activitat", valor: totals.sense_activitat, icona: "info", color: "medalla--ambre" },
  ];

  return (
    <div className="contingut">
      <PestanyesSeccio seccio="coordinacio" actual="/coordinacio" rols={sessio.usuari.rols} t={t} />
      <Avisos params={params} t={t} />
      <div className="fila fila--entre">
        <div className="pila pila--estreta">
          <h1>{t("curs.titol")}</h1>
          <p className="suau">
            {t("curs.subtitol", { curs: sessio.centre.curs_actiu })}
            {sessio.centre.data_inici ? ` · ${t("curs.inici", { data: formatData(sessio.idioma, sessio.centre.data_inici, { dateStyle: "long" }) })}` : ""}
            {data && dies !== null ? ` · ${dies >= 0 ? t("curs.lliurament_en", { dies, data: formatData(sessio.idioma, data, { dateStyle: "long" }) }) : t("curs.lliurament_passat", { data: formatData(sessio.idioma, data, { dateStyle: "long" }) })}` : ""}
          </p>
          <p className="suau petit">{t("curs.nomes_tr")}</p>
        </div>
        {totals.treballs > 0 ? <a href="/coordinacio/exporta" className="boto boto--tonal"><Icona nom="download" />{t("panell.exporta")}</a> : null}
      </div>

      {totals.treballs === 0 ? (
        <div className="targeta"><EstatBuit dibuix="grup" titol={t("curs.buit.titol")}>
          <p>{t("curs.buit.text")}</p>
          <div className="fila" style={{ justifyContent: "center" }}>
            <Link href="/coordinacio/configuracio" className="boto boto--ple"><Icona nom="settings" />{t("curs.buit.configura")}</Link>
            <Link href="/ajuda#coordinacio" className="boto boto--contorn"><Icona nom="help" />{t("panell.buit.ajuda")}</Link>
          </div>
        </EstatBuit></div>
      ) : (
        <>
          <div className="graella">
            {xifres.map((x) => (
              <div key={x.clau} className="targeta fila" style={{ flexWrap: "nowrap" }}>
                <span className={`medalla ${x.color ?? ""}`}><Icona nom={x.icona} /></span>
                <div><div className="xifra">{x.valor}</div><div className="suau">{t(x.clau)}</div></div>
              </div>
            ))}
          </div>

          <section className="targeta targeta--plana">
            <div className="targeta__capcalera"><h2>{t("curs.per_tutor")}</h2></div>
            <div className="taula-embolcall">
              <table className="taula taula--fitxes">
                <thead>
                  <tr>
                    <th>{t("panell.col.tutor")}</th>
                    <th className="num">{t("curs.total")}</th>
                    <th className="num">{t("curs.pendents")}</th>
                    <th className="num">{t("curs.lliurats")}</th>
                    <th className="num">{t("curs.sense_activitat")}</th>
                    <th className="num">{t("curs.sense_registre")}</th>
                  </tr>
                </thead>
                <tbody>
                  {estat.tutors.map((x) => (
                    <tr key={x.tutor_id ?? 0}>
                      <td className="principal-cel">{x.tutor_nom ?? t("curs.sense_tutor")}</td>
                      <td className="num" data-etiqueta={t("curs.total")}>{x.treballs}</td>
                      <td className="num" data-etiqueta={t("curs.pendents")}>{x.en_curs}</td>
                      <td className="num" data-etiqueta={t("curs.lliurats")}>{x.lliurats}</td>
                      <td className="num" data-etiqueta={t("curs.sense_activitat")}>{x.sense_activitat}</td>
                      <td className="num" data-etiqueta={t("curs.sense_registre")}>{x.sense_registre}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="suau petit" style={{ padding: "12px 24px" }}>{t("curs.llegenda")}</p>
          </section>

          <section className="targeta targeta--plana">
            <div className="targeta__capcalera"><h2>{t("curs.tots")}</h2></div>
            <TaulaPanell files={estat.files.map((f) => aFilaVista(f, ara))} basFitxa="/coordinacio/treballs" ambTutor />
          </section>
        </>
      )}
    </div>
  );
}
