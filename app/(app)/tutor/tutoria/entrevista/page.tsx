import Link from "next/link";
import { notFound } from "next/navigation";
import { FormulariEntrevista } from "@/components/FormulariEntrevista";
import { Icona } from "@/components/Icona";
import { ErrorPermis } from "@/lib/auth/permisos";
import { requerirRol } from "@/lib/auth/sessio";
import { compteDriveDe } from "@/lib/db/actes";
import { pool } from "@/lib/db/client";
import { carpetaTutoria } from "@/lib/db/tutoria";
import { avuiIso, creaT, formatData } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";
import { contextAlumne, type ContextAlumne } from "@/lib/serveis/tutoria";

export const generateMetadata = titolPagina("entrevista.titol");

/** Nova entrevista FML_02: el context de les anteriors i el formulari. Només el tutor del grup. */
export default async function NovaEntrevista({ searchParams }: { searchParams: Promise<{ grup?: string; alumne?: string }> }) {
  const sessio = await requerirRol("tutor");
  const t = creaT(sessio.idioma);
  const p = await searchParams;
  const grupId = Number(p.grup);
  const alumneId = Number(p.alumne);
  if (!(grupId > 0 && alumneId > 0)) notFound();
  let ctx: ContextAlumne;
  try {
    ctx = await contextAlumne(pool(), sessio, grupId, alumneId);
  } catch (e) {
    if (e instanceof ErrorPermis) notFound();
    throw e;
  }
  const [compte, carpeta] = await Promise.all([compteDriveDe(pool(), sessio.centre.id), carpetaTutoria(pool(), sessio.centre.id)]);
  const drive = sessio.centre.es_demo ? "demo" : compte?.estat !== "activa" ? "sense_compte" : !carpeta ? "sense_carpeta" : "ok";
  const darrera = ctx.anteriors[0];

  return (
    <div className="contingut contingut--estret">
      <div className="pila pila--estreta">
        <Link href="/tutor/tutoria" className="boto boto--text" style={{ alignSelf: "flex-start" }}><Icona nom="arrow_back" />{t("tutoria.titol")}</Link>
        <h1>{t("entrevista.titol_de", { nom: ctx.alumne.nom })}</h1>
        <p className="suau gran">{ctx.grup.nom}</p>
      </div>

      <section className="targeta pila">
        <h2>{t("entrevista.context")}</h2>
        {darrera ? (
          <>
            <p>{t("entrevista.anteriors", { n: ctx.anteriors.length, data: formatData(sessio.idioma, darrera.data, { dateStyle: "long" }) })}</p>
            <p className="suau">
              {t(`tutoria.canal.${darrera.canal}`)} · {darrera.interlocutors.map((i) => t(`tutoria.interlocutor.${i}`)).join(", ")}
              {darrera.motius.length ? ` · ${darrera.motius.map((m) => t(`tutoria.motiu.${m}`)).join(", ")}` : ""}
            </p>
            {darrera.acords.length || darrera.acords_lliures ? (
              <div className="pila pila--estreta">
                <h3>{t("entrevista.acords_anteriors")}</h3>
                <ul style={{ margin: 0, paddingLeft: 20 }}>
                  {darrera.acords.map((x) => <li key={x}>{t(`tutoria.acord.${x}`)}</li>)}
                  {darrera.acords_lliures ? <li className="suau">{t("entrevista.acords_al_document")}</li> : null}
                </ul>
              </div>
            ) : null}
          </>
        ) : <p className="suau">{t("entrevista.primera")}</p>}
        {ctx.driveUrl ? <a href={ctx.driveUrl} target="_blank" rel="noopener noreferrer" className="boto boto--tonal" style={{ alignSelf: "flex-start" }}><Icona nom="open_in_new" />{t("entrevista.obre_document")}</a> : null}
      </section>

      <FormulariEntrevista grupId={ctx.grup.id} alumneId={ctx.alumne.id} avui={avuiIso()} drive={drive} esDemo={sessio.centre.es_demo} />
    </div>
  );
}
