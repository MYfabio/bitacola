import Link from "next/link";
import { notFound } from "next/navigation";
import { FormulariInforme } from "@/components/FormulariInforme";
import { Icona } from "@/components/Icona";
import { ErrorPermis } from "@/lib/auth/permisos";
import { requerirSessio } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { creaT, formatData } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";
import { ErrorValidacio } from "@/lib/serveis/alumne";
import { formulariDocent, type FormulariDocent } from "@/lib/serveis/informes";

export const generateMetadata = titolPagina("informes.titol");

/** El qüestionari del docent: un minut, amb opcions per marcar. */
export default async function RespondreInforme({ params }: { params: Promise<{ id: string }> }) {
  const sessio = await requerirSessio();
  const t = creaT(sessio.idioma);
  const { id } = await params;
  let f: FormulariDocent;
  try {
    f = await formulariDocent(pool(), sessio, Number(id));
  } catch (e) {
    if (e instanceof ErrorPermis) notFound();
    if (e instanceof ErrorValidacio) {
      return (
        <div className="contingut contingut--estret">
          <p className="avis"><Icona nom="info" /><span>{t("informes.tancada")}</span></p>
          <Link href="/informes" className="boto boto--ple">{t("informes.torna")}</Link>
        </div>
      );
    }
    throw e;
  }
  return (
    <div className="contingut contingut--estret">
      <Link href="/informes" className="boto boto--text"><Icona nom="arrow_back" />{t("informes.torna")}</Link>
      <div className="pila pila--estreta">
        <h1>{f.alumne}</h1>
        <p className="suau gran">{f.grup}{f.tutor ? ` · ${t("informes.tutor", { nom: f.tutor })}` : ""}</p>
        <p className="suau">{t("informes.demana", { data: formatData(sessio.idioma, f.peticio.data_limit, { dateStyle: "full" }) })}</p>
      </div>
      <FormulariInforme
        peticioId={f.peticio.id}
        esDemo={sessio.centre.es_demo}
        respostes={f.respostes.map((r) => ({
          id: r.id, materia: r.materia, estat: r.estat, treball: r.treball, deures: r.deures, assoliment: r.assoliment, observacions: r.observacions, nota: r.nota ?? "",
        }))}
      />
    </div>
  );
}
