import Link from "next/link";
import { Avisos } from "@/components/Avisos";
import { EstatBuit } from "@/components/EstatBuit";
import { Icona } from "@/components/Icona";
import { TargetaReunio } from "@/components/TargetaReunio";
import { requerirRol } from "@/lib/auth/sessio";
import { potGestionarOrgans } from "@/lib/auth/permisos";
import { pool } from "@/lib/db/client";
import { avuiIso, creaT } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";
import { vistaActes } from "@/lib/serveis/actes";

export const generateMetadata = titolPagina("actes.titol");

/**
 * Arxiu d'actes: les properes reunions, les que esperen l'acta i les actes
 * publicades. Cadascú veu les dels seus òrgans; la coordinació, totes.
 */
export default async function Actes({ searchParams }: { searchParams: Promise<{ ok?: string; avis?: string; organ?: string; curs?: string }> }) {
  const sessio = await requerirRol("docent", "tutor", "coordinacio");
  const t = creaT(sessio.idioma);
  const params = await searchParams;
  const organ = Number(params.organ) > 0 ? Number(params.organ) : null;
  const tots = params.curs === "tots";
  const vista = await vistaActes(pool(), sessio, { organ, curs: tots ? null : sessio.centre.curs_actiu });
  const coordinacio = potGestionarOrgans(sessio);
  const avui = avuiIso();

  const properes = vista.reunions.filter((r) => r.estat === "convocada" && r.data >= avui).reverse();
  const pendents = vista.reunions.filter((r) => (r.estat === "convocada" && r.data < avui) || r.estat === "desada");
  const publicades = vista.reunions.filter((r) => r.estat === "publicada");

  return (
    <div className="contingut">
      <Avisos params={params} t={t} />
      <div className="fila fila--entre">
        <div className="pila pila--estreta">
          <h1>{t("actes.titol")}</h1>
          <p className="suau gran">{t("actes.intro")}</p>
        </div>
        {vista.organsRedaccio.length > 0 && !sessio.centre.es_demo ? (
          <Link href="/actes/convoca" className="boto boto--ple"><Icona nom="add" />{t("actes.convoca")}</Link>
        ) : null}
      </div>

      {vista.organs.length === 0 ? (
        <EstatBuit dibuix="grup" titol={t(coordinacio ? "actes.buit.coordinacio" : "actes.buit.docent")}>
          <p className="suau">{t(coordinacio ? "actes.buit.coordinacio.text" : "actes.buit.docent.text")}</p>
          {coordinacio ? <Link href="/actes/organs" className="boto boto--tonal"><Icona nom="inventory_2" />{t("actes.buit.coordinacio.boto")}</Link> : null}
        </EstatBuit>
      ) : (
        <>
          <form method="get" className="fila" style={{ alignItems: "flex-end" }}>
            <div className="camp">
              <label htmlFor="organ">{t("actes.filtre.organ")}</label>
              <select id="organ" name="organ" className="entrada" defaultValue={organ ?? ""}>
                <option value="">{t("actes.filtre.tots")}</option>
                {vista.organs.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
              </select>
            </div>
            <div className="camp">
              <label htmlFor="curs">{t("actes.filtre.curs")}</label>
              <select id="curs" name="curs" className="entrada" defaultValue={tots ? "tots" : ""}>
                <option value="">{sessio.centre.curs_actiu}</option>
                <option value="tots">{t("actes.filtre.tots_cursos")}</option>
              </select>
            </div>
            <button type="submit" className="boto boto--contorn">{t("actes.filtre.aplica")}</button>
          </form>

          {pendents.length > 0 ? (
            <section className="pila pila--estreta" aria-labelledby="pendents">
              <h2 id="pendents">{t("actes.pendents")}</h2>
              {pendents.map((r) => <TargetaReunio key={r.id} r={r} t={t} idioma={sessio.idioma} />)}
            </section>
          ) : null}

          <section className="pila pila--estreta" aria-labelledby="properes">
            <h2 id="properes">{t("actes.properes")}</h2>
            {properes.length === 0 ? <p className="suau">{t("actes.properes.cap")}</p> : properes.map((r) => <TargetaReunio key={r.id} r={r} t={t} idioma={sessio.idioma} />)}
          </section>

          <section className="pila pila--estreta" aria-labelledby="arxiu">
            <h2 id="arxiu">{t("actes.arxiu")}</h2>
            {publicades.length === 0 ? <p className="suau">{t("actes.arxiu.cap")}</p> : publicades.map((r) => <TargetaReunio key={r.id} r={r} t={t} idioma={sessio.idioma} />)}
          </section>
        </>
      )}
    </div>
  );
}
