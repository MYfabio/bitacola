import Link from "next/link";
import { Avisos } from "@/components/Avisos";
import { EstatBuit } from "@/components/EstatBuit";
import { Icona } from "@/components/Icona";
import { LlistaSessions } from "@/components/LlistaSessions";
import { TreballObert } from "@/components/TreballObert";
import { requerirAlumne } from "@/lib/auth/alumne";
import { pool } from "@/lib/db/client";
import { sessionsDelTreball } from "@/lib/db/registre-ia";
import { creaT } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";

export const generateMetadata = titolPagina("alumne.registre.titol");

export default async function Registre({ searchParams }: { searchParams: Promise<{ ok?: string; avis?: string }> }) {
  const { sessio, treballs, treball } = await requerirAlumne();
  const t = creaT(sessio.idioma);
  const params = await searchParams;
  const sessions = treball ? await sessionsDelTreball(pool(), treball.id) : [];
  return (
    <div className="contingut">
      <Avisos params={params} t={t} />
      <div className="pila pila--estreta">
        <h1>{t("alumne.registre.titol")}</h1>
        <p className="suau gran">{t("alumne.registre.intro")}</p>
      </div>
      {treball ? <TreballObert treball={treball} treballs={treballs} t={t} /> : null}
      {!treball ? (
        <div className="targeta"><EstatBuit dibuix="quadern" titol={t("alumne.treball.sense.titol")}><p>{t("alumne.treball.sense.text")}</p></EstatBuit></div>
      ) : sessions.length === 0 ? (
        <div className="targeta">
          <EstatBuit dibuix="quadern" titol={t("alumne.registre.buit.titol")}>
            <p>{t("alumne.registre.buit.text")}</p>
            <Link href="/alumne/registre/nova" className="boto boto--ple"><Icona nom="add" />{t("alumne.registre.nova")}</Link>
          </EstatBuit>
        </div>
      ) : (
        <section className="targeta targeta--plana">
          <LlistaSessions sessions={sessions} idioma={sessio.idioma} t={t} />
        </section>
      )}
      {treball && sessions.length > 0 ? (
        <Link href="/alumne/registre/nova" className="fab"><Icona nom="add" />{t("alumne.registre.nova")}</Link>
      ) : null}
    </div>
  );
}
