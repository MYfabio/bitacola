import Link from "next/link";
import { notFound } from "next/navigation";
import { Avisos } from "@/components/Avisos";
import { Icona } from "@/components/Icona";
import { numeroActa } from "@/lib/actes/domini";
import { requerirRol } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { creaT, formatData, formatDataHora } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";
import { fitxaReunio } from "@/lib/serveis/actes";
import { anullaAccio, publicaFormAccio } from "../accions";

export const generateMetadata = titolPagina("actes.fitxa.titol");

const COLOR = { convocada: "estat--blau", desada: "estat--ambre", publicada: "estat--verd" } as const;

/** Una reunió: la convocatòria i, quan n'hi ha, el resum de l'acta i l'enllaç al Drive. */
export default async function FitxaReunio({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; avis?: string }> }) {
  const sessio = await requerirRol("docent", "tutor", "coordinacio");
  const t = creaT(sessio.idioma);
  const { id } = await params;
  const avisos = await searchParams;
  const fitxa = Number(id) > 0 ? await fitxaReunio(pool(), sessio, Number(id)) : null;
  if (!fitxa) notFound();
  const { reunio: r, potRedactar } = fitxa;
  const escriu = potRedactar && !sessio.centre.es_demo;
  const resum = r.resum;

  return (
    <div className="contingut contingut--estret">
      <Avisos params={avisos} t={t} />
      <div className="pila pila--estreta">
        <Link href="/actes" className="boto boto--text" style={{ alignSelf: "flex-start" }}><Icona nom="arrow_back" />{t("actes.titol")}</Link>
        <div className="fila fila--entre">
          <h1>{r.organ_nom}</h1>
          <span className={`estat ${COLOR[r.estat]}`}>{t(`actes.estat.${r.estat}`)}</span>
        </div>
        <p className="suau gran">
          {formatData(sessio.idioma, r.data, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {r.hora_inici}{r.hora_fi ? `–${r.hora_fi}` : ""}
          {r.numero !== null ? ` · ${t("actes.num", { num: numeroActa(r.numero), curs: r.curs })}` : ""}
        </p>
      </div>

      {potRedactar ? (
        <section className={`targeta pila${r.estat !== "publicada" ? " targeta--seguent" : ""}`}>
          {r.estat === "convocada" ? (
            <>
              <h2>{t("actes.fitxa.redacta.titol")}</h2>
              <p className="suau">{t("actes.fitxa.redacta.text")}</p>
              <div className="accions">
                <Link href={`/actes/${r.id}/acta`} className="boto boto--ple"><Icona nom="edit_note" />{t("actes.fitxa.redacta.boto")}</Link>
              </div>
            </>
          ) : r.estat === "desada" ? (
            <>
              <h2>{t("actes.fitxa.publica.titol")}</h2>
              <p className="suau">{t("actes.fitxa.publica.text")}</p>
              <div className="accions">
                {r.drive_url ? <a href={r.drive_url} target="_blank" rel="noopener noreferrer" className="boto boto--contorn"><Icona nom="open_in_new" />{t("actes.obre_drive")}</a> : null}
                {escriu ? (
                  <form action={publicaFormAccio}>
                    <input type="hidden" name="reunio_id" value={r.id} />
                    <button type="submit" className="boto boto--ple"><Icona nom="task_alt" />{t("actes.publica")}</button>
                  </form>
                ) : null}
              </div>
            </>
          ) : (
            <p className="suau">{t("actes.fitxa.publicada", { data: r.publicada_a ? formatDataHora(sessio.idioma, r.publicada_a) : "" })}</p>
          )}
          {sessio.centre.es_demo && r.estat !== "publicada" ? <p className="suau petit">{t("demo.no_desa")}</p> : null}
        </section>
      ) : null}

      {r.estat !== "convocada" ? (
        <section className="targeta pila">
          <div className="fila fila--entre">
            <h2>{t("actes.fitxa.resum")}</h2>
            {/* L'acta completa (amb noms) només per a qui la redacta; la resta en veu el resum. */}
            {potRedactar && r.drive_url ? <a href={r.drive_url} target="_blank" rel="noopener noreferrer" className="boto boto--tonal"><Icona nom="open_in_new" />{t("actes.obre_drive")}</a> : null}
          </div>
          {r.num_presents !== null ? (
            <p className="suau">{t("actes.fitxa.assistencia", { presents: r.num_presents, excusats: r.num_excusats ?? 0, absents: r.num_absents ?? 0 })}</p>
          ) : null}
          {resum ? (
            <>
              {resum.resum_executiu ? <p className="gran">{resum.resum_executiu}</p> : null}
              {resum.temes_principals.length > 0 ? (
                <div className="pila pila--estreta">
                  <h3>{t("acta.temes")}</h3>
                  <ul style={{ margin: 0, paddingLeft: 20 }}>{resum.temes_principals.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
              ) : null}
              {resum.acords.length > 0 ? (
                <div className="pila pila--estreta">
                  <h3>{t("acta.acords")}</h3>
                  <ol style={{ margin: 0, paddingLeft: 20 }} className="pila pila--estreta">
                    {resum.acords.map((a, i) => <li key={i}><span className={`etiqueta etiqueta--acord-${a.tipus}`}>{t(`acta.acord.${a.tipus}`)}</span> {a.text}</li>)}
                  </ol>
                </div>
              ) : null}
              {resum.tasques_pendents.length > 0 ? (
                <div className="pila pila--estreta">
                  <h3>{t("acta.tasques")}</h3>
                  <ul style={{ margin: 0, paddingLeft: 20 }}>{resum.tasques_pendents.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
              ) : null}
              {resum.propera_reunio ? (
                <div className="fila fila--entre propera-reunio">
                  <p><Icona nom="event" mida="petita" /> {t("actes.fitxa.propera", { data: formatData(sessio.idioma, resum.propera_reunio.data, { weekday: "long", day: "numeric", month: "long" }), hora: resum.propera_reunio.hora ?? "" })}</p>
                  {escriu ? (
                    <Link href={`/actes/convoca?organ=${r.organ_id}&data=${resum.propera_reunio.data}${resum.propera_reunio.hora ? `&hora=${resum.propera_reunio.hora}` : ""}`} className="boto boto--tonal">
                      <Icona nom="add" />{t("actes.fitxa.convoca_propera")}
                    </Link>
                  ) : null}
                </div>
              ) : null}
              {r.ia_resum ? <p className="suau petit"><Icona nom="wand_stars" mida="petita" /> {t("actes.fitxa.ia_resum")}</p> : null}
            </>
          ) : <p className="suau">{t("actes.fitxa.sense_resum")}</p>}
          {r.drive_url ? <p className="suau petit">{t(potRedactar ? "actes.fitxa.drive_permis" : "actes.fitxa.nomes_resum")}</p> : null}
        </section>
      ) : null}

      <section className="targeta pila">
        <h2>{t("actes.fitxa.convocatoria")}</h2>
        <dl className="dades-reunio">
          <dt>{t("acta.lloc")}</dt><dd>{r.lloc || "—"}</dd>
          <dt>{t("actes.convoca.modalitat")}</dt><dd>{t(`acta.modalitat.${r.modalitat}`)}</dd>
          <dt>{t("actes.convoca.tipus")}</dt><dd>{t(`acta.tipus.${r.tipus}`)}</dd>
          {r.convocant_nom ? <><dt>{t("actes.fitxa.convoca")}</dt><dd>{r.convocant_nom}</dd></> : null}
        </dl>
        <h3>{t("acta.ordre_dia")}</h3>
        <ol style={{ margin: 0, paddingLeft: 20 }} className="pila pila--estreta">
          {r.ordre_dia.map((p, i) => <li key={i}>{p}</li>)}
        </ol>
        {r.comentaris ? <p className="cita">{r.comentaris}</p> : null}
        {r.invitacio_enviada_a ? (
          <p className="suau petit"><Icona nom="calendar_today" mida="petita" /> {t("actes.fitxa.invitacio", { data: formatDataHora(sessio.idioma, r.invitacio_enviada_a) })}</p>
        ) : null}
        {escriu && r.estat === "convocada" ? (
          <details className="grup__esborra">
            <summary><Icona nom="delete" mida="petita" />{t("actes.fitxa.anulla")}</summary>
            <div className="pila pila--estreta">
              <p className="suau">{t("actes.fitxa.anulla.text")}</p>
              <form action={anullaAccio}>
                <input type="hidden" name="reunio_id" value={r.id} />
                <button type="submit" className="boto boto--contorn">{t("actes.fitxa.anulla.confirma")}</button>
              </form>
            </div>
          </details>
        ) : null}
      </section>
    </div>
  );
}
