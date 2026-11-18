import Link from "next/link";
import { Avisos } from "@/components/Avisos";
import { ConsellFlotant } from "@/components/ConsellFlotant";
import { EstatBuit } from "@/components/EstatBuit";
import { Icona } from "@/components/Icona";
import { TaulaPanell } from "@/components/TaulaPanell";
import { requerirRol } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import type { FilaPanell } from "@/lib/db/panell";
import type { Grup } from "@/lib/db/tipus";
import { grupsDelTutor } from "@/lib/db/treballs";
import { creaT, fa, formatData } from "@/lib/i18n";
import { aFilaVista } from "@/lib/panell-vista";
import { panellDelTutor } from "@/lib/serveis/docent";
import { actualitzaGrupAccio } from "./accions";
import { titolPagina } from "@/lib/i18n/servidor";

export const generateMetadata = titolPagina("panell.titol");

/**
 * Panell del tutor: una taula per grup (cada grup és una tasca de Classroom,
 * del TR o d'un altre treball). Un alumne pot sortir a més d'un grup.
 */
export default async function Panell({ searchParams }: { searchParams: Promise<{ ok?: string; avis?: string; alumnes?: string; fora?: string; fitxers?: string; congelats?: string }> }) {
  const sessio = await requerirRol("tutor");
  const t = creaT(sessio.idioma);
  const params = await searchParams;
  const db = pool();
  const [files, grups] = await Promise.all([panellDelTutor(db, sessio), grupsDelTutor(db, sessio.centre.id, sessio.usuari.id, sessio.centre.curs_actiu)]);

  if (grups.length === 0 && files.length === 0) {
    return (
      <div className="contingut contingut--estret">
        <Avisos params={params} t={t} />
        <h1>{t("panell.titol")}</h1>
        <div className="targeta">
          <EstatBuit dibuix="grup" titol={t("panell.buit.titol")}>
            <p>{t("panell.buit.text")}</p>
            <div className="fila" style={{ justifyContent: "center" }}>
              <Link href="/tutor/connexio" className="boto boto--ple"><Icona nom="link" />{t("panell.buit.boto")}</Link>
              <Link href="/ajuda#tutor" className="boto boto--contorn"><Icona nom="help" />{t("panell.buit.ajuda")}</Link>
            </div>
          </EstatBuit>
        </div>
      </div>
    );
  }

  const ara = new Date();
  const perGrup = new Map<number | null, FilaPanell[]>();
  for (const f of files) perGrup.set(f.grup_id, [...(perGrup.get(f.grup_id) ?? []), f]);
  // Treballs seus fora dels seus grups (un grup que ja no existeix o d'un altre tutor): no es perden.
  const idsGrups = new Set(grups.map((g) => g.id));
  const senseGrup = files.filter((f) => f.grup_id === null || !idsGrups.has(f.grup_id));

  /** Data de lliurament del grup: al TR, la de la coordinació; als altres, la de la tasca. */
  const dataDe = (g: Grup) => (g.tipus === "tr" ? sessio.centre.data_lliurament : g.data_lliurament);

  return (
    <div className="contingut">
      <Avisos params={params} t={t} />
      <div className="fila fila--entre">
        <div className="pila pila--estreta">
          <h1>{t("panell.titol")}</h1>
          <p className="suau">{t("panell.curs", { curs: sessio.centre.curs_actiu, n: files.length })}</p>
        </div>
        <div className="fila">
          <ConsellFlotant
            id="panell"
            titol={t("consell.panell.titol")}
            passos={[t("ajuda.tutor.5"), t("ajuda.tutor.6")]}
            ajuda={{ href: "/ajuda#tutor", text: t("consell.mes_ajuda") }}
          />
          {files.length > 0 ? <a href="/tutor/exporta" className="boto boto--tonal"><Icona nom="download" />{t("panell.exporta")}</a> : null}
        </div>
      </div>

      {grups.map((g) => {
        const filesGrup = perGrup.get(g.id) ?? [];
        const data = dataDe(g);
        return (
          <section key={g.id} className="targeta targeta--plana grup-panell" aria-labelledby={`grup-${g.id}`}>
            <div className="grup-panell__capcalera">
              <div className="pila pila--estreta">
                <h2 id={`grup-${g.id}`} className="fila" style={{ gap: 8 }}>
                  {g.nom} <span className={`etiqueta etiqueta--${g.tipus}`}>{t(`treball_tipus.${g.tipus}`)}</span>
                </h2>
                <p className="suau petit">
                  {t("panell.grup.treballs", { n: filesGrup.length })}
                  {data ? ` · ${t("panell.grup.lliurament", { data: formatData(sessio.idioma, data, { dateStyle: "long" }) })}` : ""}
                  {" · "}
                  {g.error_recollida ? t("panell.recollida_error") : g.darrera_recollida ? t("panell.recollida", { quan: fa(sessio.idioma, g.darrera_recollida, ara) }) : t("panell.recollida_mai")}
                </p>
              </div>
              <form action={actualitzaGrupAccio}>
                <input type="hidden" name="grup_id" value={g.id} />
                <button type="submit" className="boto boto--contorn"><Icona nom="sync" />{t("panell.actualitza")}</button>
              </form>
            </div>
            {filesGrup.length === 0 ? (
              // El grup s'ha llegit però Classroom no hi té cap alumne del centre: es diu què cal mirar.
              <EstatBuit dibuix="grup" titol={t("panell.sense_alumnes.titol")}>
                <p>{t("panell.sense_alumnes.text")}</p>
                <Link href="/ajuda#preguntes" className="boto boto--contorn"><Icona nom="help" />{t("consell.mes_ajuda")}</Link>
              </EstatBuit>
            ) : (
              <TaulaPanell files={filesGrup.map((f) => aFilaVista(f, ara))} basFitxa="/tutor/alumnes" />
            )}
          </section>
        );
      })}

      {senseGrup.length > 0 ? (
        <section className="targeta targeta--plana grup-panell">
          <div className="grup-panell__capcalera"><h2>{t("panell.grup.sense")}</h2></div>
          <TaulaPanell files={senseGrup.map((f) => aFilaVista(f, ara))} basFitxa="/tutor/alumnes" />
        </section>
      ) : null}
      <p className="suau petit">{t("panell.peu")}</p>
    </div>
  );
}
