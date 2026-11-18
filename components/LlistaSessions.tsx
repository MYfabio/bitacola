import type { SessioIa } from "@/lib/db/tipus";
import { formatData, type Idioma, type T } from "@/lib/i18n";
import { Icona } from "./Icona";

/**
 * Cronologia del registre d'ús de la IA. La veuen l'alumne (el seu) i el
 * tutor. Els avisos d'A1 només surten a la vista del docent.
 */
export function LlistaSessions({ sessions, idioma, t, vistaDocent = false }: { sessions: SessioIa[]; idioma: Idioma; t: T; vistaDocent?: boolean }) {
  return (
    <div>
      {sessions.map((s) => (
        <article key={s.id} className="sessio">
          <div className="sessio__data">
            <time dateTime={s.data}>{formatData(idioma, s.data)}</time>
          </div>
          <div className="sessio__cos">
            <div className="fila">
              <h3>{s.eina} · {t(`fase.${s.fase}`)}</h3>
              <span className="etiqueta">{t("sessio.nivell_curt", { n: s.nivell })} · {t(`nivell.${s.nivell}`)}</span>
            </div>
            <div className="fila" style={{ gap: 6 }}>
              {s.us.map((u) => <span key={u} className="etiqueta">{t(`us.${u}`)}</span>)}
              <span className="suau petit">{t("sessio.decisio")}: {t(`decisio.${s.decisio_alumne}`)}</span>
            </div>
            {s.preguntes.length > 0 ? (
              <div className="pila pila--estreta">
                {s.preguntes.map((p, i) => <blockquote key={i} className="cita">{p}</blockquote>)}
              </div>
            ) : null}
            {s.nota_propia ? <p>{s.nota_propia}</p> : null}
            {vistaDocent && s.avisos.length > 0 ? (
              <p className="avis avis--ambre"><Icona nom="info" /><span>{t("sessio.avis_docent")}</span></p>
            ) : null}
            <p className="suau petit">{t("sessio.registrada", { data: formatData(idioma, s.creat_a, { dateStyle: "medium", timeStyle: "short" }) })}</p>
          </div>
        </article>
      ))}
    </div>
  );
}
