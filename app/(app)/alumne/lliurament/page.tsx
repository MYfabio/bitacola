import { Avisos } from "@/components/Avisos";
import { EstatBuit } from "@/components/EstatBuit";
import { Icona } from "@/components/Icona";
import { TaulaFitxers } from "@/components/TaulaFitxers";
import { TreballObert } from "@/components/TreballObert";
import { requerirAlumne } from "@/lib/auth/alumne";
import { pool } from "@/lib/db/client";
import { CAMPS_DECLARACIO } from "@/lib/domini";
import { creaT, formatData, formatDataHora } from "@/lib/i18n";
import { fitxaDelTreball } from "@/lib/serveis/docent";
import { desaDeclaracioAccio } from "../accions";
import { titolPagina } from "@/lib/i18n/servidor";

export const generateMetadata = titolPagina("alumne.lliurament.titol");

export default async function Lliurament({ searchParams }: { searchParams: Promise<{ ok?: string; avis?: string }> }) {
  const { sessio, treballs, treball } = await requerirAlumne();
  const t = creaT(sessio.idioma);
  const params = await searchParams;
  const fitxa = treball ? await fitxaDelTreball(pool(), sessio, treball.id) : null;

  if (!treball || !fitxa) {
    return (
      <div className="contingut contingut--estret">
        <h1>{t("alumne.lliurament.titol")}</h1>
        <div className="targeta"><EstatBuit dibuix="carpeta" titol={t("alumne.treball.sense.titol")}><p>{t("alumne.treball.sense.text")}</p></EstatBuit></div>
      </div>
    );
  }

  const { fitxers, lliurament, declaracio } = fitxa;
  const signada = Boolean(declaracio?.signada_a);
  return (
    <div className="contingut">
      <Avisos params={params} t={t} />
      <div className="pila pila--estreta">
        <h1>{t("alumne.lliurament.titol")}</h1>
        <p className="suau gran">{t("alumne.lliurament.intro")}</p>
      </div>
      <TreballObert treball={treball} treballs={treballs} t={t} />

      {lliurament ? (
        <div className="avis avis--verd">
          <Icona nom="task_alt" />
          <div className="pila pila--estreta">
            <p className="gran">{t("alumne.lliurament.congelat", { data: formatDataHora(sessio.idioma, lliurament.congelat_a) })}</p>
            <p className="petit">{t("alumne.lliurament.congelat_ajuda")}</p>
            {lliurament.hash_tr ? <p className="mono">{t("lliurament.empremta_tr")}: {lliurament.hash_tr}</p> : null}
          </div>
        </div>
      ) : (
        <p className="avis"><Icona nom="info" /><span>{t("alumne.lliurament.com")}</span></p>
      )}

      <section className="targeta targeta--plana">
        <div className="targeta__capcalera">
          <h2>{t("alumne.lliurament.trobat")}</h2>
          <span className="suau petit">{t("alumne.lliurament.lectura")}</span>
        </div>
        {fitxers.length === 0
          ? <EstatBuit dibuix="carpeta" titol={t("alumne.lliurament.buit.titol")}><p>{t("alumne.lliurament.buit.text")}</p></EstatBuit>
          : <TaulaFitxers fitxers={fitxers} idioma={sessio.idioma} t={t} />}
      </section>

      <section className="targeta pila" id="declaracio">
        <div className="fila fila--entre">
          <h2>{t("declaracio.titol")}</h2>
          {signada
            ? <span className="estat estat--verd">{t("declaracio.signada")}</span>
            : <span className="estat estat--blau">{t("declaracio.esborrany")}</span>}
        </div>
        <p className="suau">{signada ? t("declaracio.signada_text", { nom: declaracio?.nom_signatura ?? "", data: formatData(sessio.idioma, declaracio!.signada_a!, { dateStyle: "long" }) }) : t("declaracio.intro")}</p>

        <form action={desaDeclaracioAccio} className="pila">
          <input type="hidden" name="treball_id" value={treball.id} />
          {CAMPS_DECLARACIO.map((c, i) => (
            <div key={c} className="camp">
              <label htmlFor={c}>{i + 1}. {t(`declaracio.${c}`)}</label>
              <textarea id={c} name={c} className="entrada" rows={3} maxLength={4000} defaultValue={declaracio?.contingut[c] ?? ""} readOnly={signada} aria-describedby={`${c}-ajuda`} />
              <p id={`${c}-ajuda`} className="camp__ajuda">{t(`declaracio.${c}.ajuda`)}</p>
            </div>
          ))}
          <label className="casella">
            <input type="checkbox" name="sense_dades_tercers" defaultChecked={declaracio?.sense_dades_tercers ?? false} disabled={signada} />
            <span>{t("declaracio.sense_dades_tercers")}</span>
          </label>

          {signada ? null : (
            <>
              <div className="targeta pila" style={{ background: "var(--fons)" }}>
                <h3>{t("declaracio.signatura")}</h3>
                <label className="casella">
                  <input type="checkbox" name="signo" />
                  <span>{t("declaracio.signo")}</span>
                </label>
                <div className="camp">
                  <label htmlFor="nom_signatura">{t("declaracio.nom")}</label>
                  <input id="nom_signatura" name="nom_signatura" className="entrada" maxLength={120} defaultValue={sessio.usuari.nom} autoComplete="name" />
                </div>
                <p className="camp__ajuda">{t("declaracio.signatura_ajuda")}</p>
              </div>
              <div className="accions">
                <button type="submit" name="accio" value="desar" className="boto boto--contorn">{t("declaracio.desa")}</button>
                <button type="submit" name="accio" value="signar" className="boto boto--ple">{t("declaracio.signa")}</button>
              </div>
            </>
          )}
        </form>
      </section>
    </div>
  );
}
