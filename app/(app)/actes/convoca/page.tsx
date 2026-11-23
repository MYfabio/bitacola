import Link from "next/link";
import { redirect } from "next/navigation";
import { Avisos } from "@/components/Avisos";
import { Icona } from "@/components/Icona";
import { esDataReal, MODALITATS, RE_HORA, TIPUS_REUNIO } from "@/lib/actes/domini";
import { teScopeCalendar } from "@/lib/auth/google";
import { scopesCompteDrive } from "@/lib/db/actes";
import { requerirRol } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { avuiIso, creaT } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";
import { vistaActes } from "@/lib/serveis/actes";
import { convocaAccio } from "../accions";

export const generateMetadata = titolPagina("actes.convoca.titol");

/** Fase A: convocar la reunió amb l'ordre del dia. L'acta s'escriu el dia de la reunió. */
export default async function Convoca({ searchParams }: { searchParams: Promise<{ avis?: string; organ?: string; data?: string; hora?: string }> }) {
  const sessio = await requerirRol("docent", "tutor", "coordinacio");
  const t = creaT(sessio.idioma);
  const params = await searchParams;
  const [{ organsRedaccio }, scopes] = await Promise.all([vistaActes(pool(), sessio), scopesCompteDrive(pool(), sessio.centre.id)]);
  const ambCalendar = teScopeCalendar(scopes);
  // «Convoca la propera reunió» des d'una acta: data i hora proposades (es poden canviar).
  const dataProposada = params.data && esDataReal(params.data) ? params.data : avuiIso();
  const horaProposada = params.hora && RE_HORA.test(params.hora) ? params.hora : "";
  if (organsRedaccio.length === 0 || sessio.centre.es_demo) redirect("/actes");
  const demanat = Number(params.organ);
  const triat = organsRedaccio.find((o) => o.id === demanat)?.id ?? (organsRedaccio.length === 1 ? organsRedaccio[0]!.id : "");

  return (
    <div className="contingut contingut--estret">
      <Avisos params={params} t={t} />
      <div className="pila pila--estreta">
        <Link href="/actes" className="boto boto--text" style={{ alignSelf: "flex-start" }}><Icona nom="arrow_back" />{t("actes.titol")}</Link>
        <h1>{t("actes.convoca.titol")}</h1>
        <p className="suau gran">{t("actes.convoca.intro")}</p>
      </div>

      <form action={convocaAccio} className="targeta pila">
        <div className="camp">
          <label htmlFor="organ_id">{t("actes.organ")}</label>
          <select id="organ_id" name="organ_id" className="entrada" defaultValue={triat} required>
            <option value="" disabled>{t("actes.convoca.tria_organ")}</option>
            {organsRedaccio.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
          </select>
        </div>
        <div className="graella">
          <div className="camp">
            <label htmlFor="data">{t("acta.data")}</label>
            <input id="data" name="data" type="date" className="entrada" defaultValue={dataProposada} required />
          </div>
          <div className="camp">
            <label htmlFor="hora_inici">{t("actes.convoca.hora_inici")}</label>
            <input id="hora_inici" name="hora_inici" type="time" className="entrada" defaultValue={horaProposada} required />
          </div>
          <div className="camp">
            <label htmlFor="hora_fi">{t("actes.convoca.hora_fi")}</label>
            <input id="hora_fi" name="hora_fi" type="time" className="entrada" />
          </div>
        </div>
        <div className="graella">
          <div className="camp">
            <label htmlFor="lloc">{t("acta.lloc")}</label>
            <input id="lloc" name="lloc" className="entrada" maxLength={200} placeholder={t("actes.convoca.lloc_exemple")} />
          </div>
          <div className="camp">
            <label htmlFor="modalitat">{t("actes.convoca.modalitat")}</label>
            <select id="modalitat" name="modalitat" className="entrada" defaultValue="presencial">
              {MODALITATS.map((m) => <option key={m} value={m}>{t(`acta.modalitat.${m}`)}</option>)}
            </select>
          </div>
          <div className="camp">
            <label htmlFor="tipus">{t("actes.convoca.tipus")}</label>
            <select id="tipus" name="tipus" className="entrada" defaultValue="ordinaria">
              {TIPUS_REUNIO.map((x) => <option key={x} value={x}>{t(`acta.tipus.${x}`)}</option>)}
            </select>
          </div>
        </div>
        <div className="camp">
          <label htmlFor="ordre_dia">{t("acta.ordre_dia")}</label>
          <textarea id="ordre_dia" name="ordre_dia" className="entrada" rows={7} required defaultValue={t("actes.convoca.ordre_defecte")} aria-describedby="ordre-ajuda" />
          <p id="ordre-ajuda" className="camp__ajuda">{t("actes.convoca.ordre_ajuda")}</p>
        </div>
        <div className="camp">
          <label htmlFor="comentaris">{t("actes.convoca.comentaris")}</label>
          <textarea id="comentaris" name="comentaris" className="entrada" rows={3} maxLength={2000} />
        </div>
        {ambCalendar ? (
          <label className="casella">
            <input type="checkbox" name="convida" defaultChecked />
            <span>{t("actes.convoca.convida")}<br /><span className="suau petit">{t("actes.convoca.convida.ajuda")}</span></span>
          </label>
        ) : <p className="avis"><Icona nom="info" /><span>{t("actes.convoca.sense_calendar")}</span></p>}
        <div className="accions">
          <Link href="/actes" className="boto">{t("comu.cancela")}</Link>
          <button type="submit" className="boto boto--ple"><Icona nom="event" />{t("actes.convoca.boto")}</button>
        </div>
      </form>
    </div>
  );
}
