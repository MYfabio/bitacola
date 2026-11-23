"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { respondreAccio, type ErrorResposta } from "@/app/(app)/informes/accions";
import type { Clau } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import {
  ASSOLIMENT, DEURES, LIMITS_INFORME, OBSERVACIONS_FORTES, OBSERVACIONS_MILLORA, TREBALL,
  type Assoliment, type Deures, type EstatResposta, type Observacio, type Treball,
} from "@/lib/informes/domini";
import { Icona } from "./Icona";

interface RespostaForm {
  id: number;
  materia: string;
  estat: EstatResposta;
  treball: Treball | null;
  deures: Deures | null;
  assoliment: Assoliment | null;
  observacions: Observacio[];
  nota: string;
}

const ERRORS: Record<ErrorResposta, Clau> = {
  permis: "avis.permis",
  demo: "avis.demo",
  validacio: "avis.validacio",
  buida: "informes.error.buida",
  tancada: "informes.tancada",
};

/**
 * El qüestionari del docent per a una petició d'informe: per a cada matèria seva,
 * opcions per marcar (treball, deures, notes i frases ja escrites) i, si vol,
 * una nota curta. Si no té l'alumne, ho diu amb un botó.
 */
export function FormulariInforme({ peticioId, respostes, esDemo }: { peticioId: number; respostes: RespostaForm[]; esDemo: boolean }) {
  const t = useT();
  const router = useRouter();
  const [estat, setEstat] = useState(() => respostes.map((r) => ({ ...r, noElTinc: r.estat === "no_el_tinc" })));
  const [error, setError] = useState<Clau | null>(null);
  const [enCurs, inicia] = useTransition();

  const canvia = (i: number, canvis: Partial<(typeof estat)[number]>) => setEstat((xs) => xs.map((x, j) => (j === i ? { ...x, ...canvis } : x)));
  const commuta = (llista: Observacio[], o: Observacio) => (llista.includes(o) ? llista.filter((x) => x !== o) : [...llista, o]);

  function envia() {
    setError(null);
    const buida = estat.some((r) => !r.noElTinc && !r.treball && !r.deures && !r.assoliment && r.observacions.length === 0 && !r.nota.trim());
    if (buida) { setError("informes.error.buida"); return; }
    inicia(async () => {
      const r = await respondreAccio({
        peticio_id: peticioId,
        respostes: estat.map((x) => ({
          id: x.id, no_el_tinc: x.noElTinc, treball: x.treball, deures: x.deures, assoliment: x.assoliment, observacions: x.observacions, nota: x.nota,
        })),
      });
      if (!r.ok) { setError(ERRORS[r.error]); return; }
      router.push("/informes?ok=informe_respost");
    });
  }

  return (
    <form className="pila pila--ampla" onSubmit={(e) => { e.preventDefault(); envia(); }} noValidate>
      {estat.map((r, i) => (
        <section key={r.id} className="targeta pila">
          <div className="fila fila--entre">
            <h2>{r.materia}</h2>
            <button type="button" className="boto boto--text" onClick={() => canvia(i, { noElTinc: !r.noElTinc })} aria-pressed={r.noElTinc}>
              <Icona nom={r.noElTinc ? "arrow_back" : "close"} mida="petita" />{r.noElTinc ? t("informes.desfes") : t("informes.no_el_tinc")}
            </button>
          </div>
          {r.noElTinc ? <p className="avis"><Icona nom="info" /><span>{t("informes.no_el_tinc.text")}</span></p> : (
            <>
              <fieldset className="camp">
                <legend>{t("infeq.treball")}</legend>
                <div className="xips">
                  {TREBALL.map((v) => (
                    <label key={v} className="xip"><input type="radio" name={`treball-${r.id}`} checked={r.treball === v} onChange={() => canvia(i, { treball: v })} /><Icona nom="check" />{t(`infeq.treball.${v}`)}</label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="camp">
                <legend>{t("infeq.deures")}</legend>
                <div className="xips">
                  {DEURES.map((v) => (
                    <label key={v} className="xip"><input type="radio" name={`deures-${r.id}`} checked={r.deures === v} onChange={() => canvia(i, { deures: v })} /><Icona nom="check" />{t(`infeq.deures.${v}`)}</label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="camp">
                <legend>{t("infeq.notes")}</legend>
                <div className="xips">
                  {ASSOLIMENT.map((v) => (
                    <label key={v} className="xip"><input type="radio" name={`assoliment-${r.id}`} checked={r.assoliment === v} onChange={() => canvia(i, { assoliment: v })} /><Icona nom="check" />{t(`infeq.assoliment.${v}`)}</label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="camp">
                <legend>{t("informes.va_be")}</legend>
                <div className="xips">
                  {OBSERVACIONS_FORTES.map((o) => (
                    <label key={o} className="xip"><input type="checkbox" checked={r.observacions.includes(o)} onChange={() => canvia(i, { observacions: commuta(r.observacions, o) })} /><Icona nom="check" />{t(`infeq.obs.${o}`)}</label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="camp">
                <legend>{t("informes.a_millorar")}</legend>
                <div className="xips">
                  {OBSERVACIONS_MILLORA.map((o) => (
                    <label key={o} className="xip"><input type="checkbox" checked={r.observacions.includes(o)} onChange={() => canvia(i, { observacions: commuta(r.observacions, o) })} /><Icona nom="check" />{t(`infeq.obs.${o}`)}</label>
                  ))}
                </div>
              </fieldset>
              <div className="camp">
                <label htmlFor={`nota-${r.id}`}>{t("informes.nota")}</label>
                <textarea id={`nota-${r.id}`} className="entrada" rows={2} maxLength={LIMITS_INFORME.nota} value={r.nota}
                  onChange={(e) => canvia(i, { nota: e.target.value })} aria-describedby={`nota-ajuda-${r.id}`} />
                <p id={`nota-ajuda-${r.id}`} className="camp__ajuda">{t("informes.nota.ajuda", { n: LIMITS_INFORME.nota - r.nota.length })}</p>
              </div>
            </>
          )}
        </section>
      ))}
      {error ? <p className="avis avis--ambre" role="alert"><Icona nom="info" /><span>{t(error)}</span></p> : null}
      <div className="accions">
        <button type="submit" className="boto boto--ple" disabled={enCurs || esDemo}><Icona nom="check_circle" />{enCurs ? t("comu.desant") : t("informes.envia")}</button>
      </div>
      <p className="suau petit"><Icona nom="lock" mida="petita" /> {t("informes.privacitat_form")}</p>
    </form>
  );
}
