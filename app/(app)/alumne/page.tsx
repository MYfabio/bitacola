import Link from "next/link";
import { Avisos } from "@/components/Avisos";
import { EstatBuit } from "@/components/EstatBuit";
import { XipEstat } from "@/components/Etiquetes";
import { Icona } from "@/components/Icona";
import { Passos } from "@/components/Passos";
import { TriaTreball } from "@/components/TreballObert";
import { requerirAlumne } from "@/lib/auth/alumne";
import { pool } from "@/lib/db/client";
import { fasesDe } from "@/lib/domini";
import { creaT, diesFins, formatData } from "@/lib/i18n";
import { fitxaDelTreball } from "@/lib/serveis/docent";
import { canviaFaseAccio, canviaTitolAccio, triaTreballAccio } from "./accions";
import { titolPagina } from "@/lib/i18n/servidor";

export const generateMetadata = titolPagina("alumne.treball.titol");

export default async function ElMeuTreball({ searchParams }: { searchParams: Promise<{ ok?: string; avis?: string }> }) {
  const { sessio, treballs, treball } = await requerirAlumne();
  const t = creaT(sessio.idioma);
  const params = await searchParams;

  if (!treball) {
    return (
      <div className="contingut contingut--estret">
        <h1>{t("alumne.treball.titol")}</h1>
        <div className="targeta">
          <EstatBuit dibuix="quadern" titol={t("alumne.treball.sense.titol")}><p>{t("alumne.treball.sense.text")}</p></EstatBuit>
        </div>
      </div>
    );
  }

  const fitxa = await fitxaDelTreball(pool(), sessio, treball.id);
  const sessions = fitxa?.sessions ?? [];
  const fitxers = fitxa?.fitxers ?? [];
  const lliurament = fitxa?.lliurament ?? null;
  // Al TR manen les dates de la coordinació; als altres treballs, la data de la tasca de Classroom.
  const esTr = treball.tipus === "tr";
  const dataLliurament = esTr ? sessio.centre.data_lliurament : treball.grup_data_lliurament;
  const dataInici = esTr ? sessio.centre.data_inici : null;
  const dies = dataLliurament ? diesFins(dataLliurament) : null;

  return (
    <div className="contingut">
      <Avisos params={params} t={t} />
      <div className="fila fila--entre">
        <div className="pila pila--estreta">
          <h1>{t("alumne.treball.titol")}</h1>
          <p className="suau">{t(`treball_tipus.${treball.tipus}`)}{treball.grup_nom ? ` · ${treball.grup_nom}` : ""}</p>
        </div>
        <XipEstat estat={treball.estat} t={t} />
      </div>

      <TriaTreball treball={treball} treballs={treballs} t={t} accio={triaTreballAccio} />

      <section className="targeta pila">
        <form action={canviaTitolAccio} className="fila" style={{ alignItems: "flex-end" }}>
          <input type="hidden" name="treball_id" value={treball.id} />
          <div className="camp creix" style={{ minWidth: 220 }}>
            <label htmlFor="titol">{t("alumne.treball.camp_titol")}</label>
            <input id="titol" name="titol" className="entrada" defaultValue={treball.titol} maxLength={200} placeholder={t("alumne.treball.titol_buit")} />
          </div>
          <button type="submit" className="boto boto--contorn">{t("comu.desa")}</button>
        </form>
        <div className="fila">
          <span className="fila fila--dalt" style={{ gap: 8, flexWrap: "nowrap" }}><Icona nom="person" /><span>{t("alumne.treball.tutor")}: <strong>{fitxa?.tutor?.nom ?? "—"}</strong></span></span>
          {dataLliurament && dies !== null ? (
            <span className="fila fila--dalt" style={{ gap: 8, flexWrap: "nowrap" }}>
              <Icona nom="event" />
              <span>
                {dies > 1 ? t("alumne.treball.falten", { dies }) : dies === 1 ? t("alumne.treball.falta_un") : dies === 0 ? t("alumne.treball.avui") : t("alumne.treball.passat")}
                {" "}<span className="suau">({formatData(sessio.idioma, dataLliurament, { dateStyle: "long" })})</span>
                {dataInici ? (
                  <span className="suau petit" style={{ display: "block" }}>
                    {t("alumne.treball.periode", { inici: formatData(sessio.idioma, dataInici, { dateStyle: "long" }), final: formatData(sessio.idioma, dataLliurament, { dateStyle: "long" }) })}
                  </span>
                ) : null}
              </span>
            </span>
          ) : null}
        </div>
      </section>

      <section className="targeta pila">
        <h2>{t("alumne.treball.fase")}</h2>
        <Passos fase={treball.fase} tipus={treball.tipus} t={t} />
        <form action={canviaFaseAccio} className="fila" style={{ alignItems: "flex-end" }}>
          <input type="hidden" name="treball_id" value={treball.id} />
          <div className="camp" style={{ minWidth: 220 }}>
            <label htmlFor="fase">{t("alumne.treball.canvia_fase")}</label>
            <select id="fase" name="fase" className="entrada" defaultValue={treball.fase}>
              {fasesDe(treball.tipus).map((f) => <option key={f} value={f}>{t(`fase.${f}`)}</option>)}
            </select>
          </div>
          <button type="submit" className="boto boto--contorn">{t("comu.desa")}</button>
        </form>
      </section>

      <div className="graella graella--2">
        <Link href="/alumne/registre" className="targeta targeta--enllac">
          <span className="medalla"><Icona nom="edit_note" /></span>
          <span className="creix">
            <strong className="gran" style={{ display: "block", fontWeight: 500 }}>{t("nav.registre")}</strong>
            <span className="suau">
              {sessions.length === 0 ? t("alumne.treball.registre_buit") : sessions.length === 1 ? t("alumne.treball.registre_un") : t("alumne.treball.registre_n", { n: sessions.length })}
            </span>
          </span>
          <Icona nom="chevron_right" />
        </Link>
        <Link href="/alumne/lliurament" className="targeta targeta--enllac">
          <span className={`medalla${lliurament ? " medalla--verd" : ""}`}><Icona nom={lliurament ? "task_alt" : "upload_file"} /></span>
          <span className="creix">
            <strong className="gran" style={{ display: "block", fontWeight: 500 }}>{t("nav.lliurament")}</strong>
            <span className="suau">
              {lliurament
                ? t("alumne.lliurament.congelat", { data: formatData(sessio.idioma, lliurament.congelat_a, { dateStyle: "long" }) })
                : fitxers.length === 0 ? t("alumne.treball.fitxers_buit") : fitxers.length === 1 ? t("alumne.treball.fitxers_un") : t("alumne.treball.fitxers_n", { n: fitxers.length })}
            </span>
          </span>
          <Icona nom="chevron_right" />
        </Link>
      </div>

      <p className="avis avis--verd"><Icona nom="verified_user" /><span>{t("alumne.benvinguda.declarar")} <Link href="/alumne/benvinguda">{t("alumne.treball.com_funciona")}</Link></span></p>
    </div>
  );
}
