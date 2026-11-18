"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { desaSessioAccio, estructuraResumAccio } from "@/app/(app)/alumne/accions";
import { DECISIONS, fasesDe, NIVELLS, nivellMaxim1, USOS, type Decisio, type Fase, type Nivell, type TipusTreball, type Us } from "@/lib/domini";
import type { Clau } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import { Icona } from "./Icona";

const EINES = ["Gemini", "ChatGPT", "Claude", "Copilot", "NotebookLM", "Perplexity", "DeepL"];

interface Camps {
  data: string;
  eina: string;
  fase: Fase;
  us: Us[];
  nivell: Nivell | null;
  preguntes: string;
  decisio: Decisio | null;
  nota: string;
}

/**
 * Nova sessió amb la IA, en dos passos:
 *  1. L'alumne enganxa el resum que li ha fet la IA (o tria omplir-ho a mà).
 *  2. A1 proposa l'estructura i ell la REVISA, la corregeix i la desa: la signa ell.
 */
export function FormulariSessio({ treballId, tipus, faseActual, avui, esDemo }: { treballId: number; tipus: TipusTreball; faseActual: Fase; avui: string; esDemo: boolean }) {
  const t = useT();
  // El prompt de resum i les fases són els del tipus de treball (TR o un altre).
  const promptResum = t(tipus === "tr" ? "prompt.resum" : "prompt.resum_altre");
  const router = useRouter();
  const [pas, setPas] = useState<"resum" | "revisa">("resum");
  const [resum, setResum] = useState("");
  const [copiat, setCopiat] = useState(false);
  const [error, setError] = useState<Clau | null>(null);
  const [segell, setSegell] = useState<string | undefined>(undefined);
  const [proposat, setProposat] = useState(false);
  const [iaDemo, setIaDemo] = useState(false);
  const [dadesPersonals, setDadesPersonals] = useState(false);
  const [falten, setFalten] = useState<string[]>([]);
  const [camps, setCamps] = useState<Camps>({ data: avui, eina: "", fase: faseActual, us: [], nivell: null, preguntes: "", decisio: null, nota: "" });
  const [estructurant, iniciaEstructura] = useTransition();
  const [desant, iniciaDesa] = useTransition();

  /** En canviar de pas es torna a dalt: el segon pas comença amb l'avís de revisar. */
  function canviaPas(nou: "resum" | "revisa") {
    setPas(nou);
    window.scrollTo({ top: 0 });
  }

  const posa = <K extends keyof Camps>(clau: K, valor: Camps[K]) => setCamps((c) => ({ ...c, [clau]: valor }));

  async function copia() {
    try {
      await navigator.clipboard.writeText(promptResum);
      setCopiat(true);
      setTimeout(() => setCopiat(false), 4000);
    } catch {
      setError("alumne.registre.copia_error");
    }
  }

  function estructura() {
    setError(null);
    iniciaEstructura(async () => {
      const r = await estructuraResumAccio(treballId, resum);
      if (!r.ok) {
        setError(`ia.error.${r.error}`);
        return;
      }
      const p = r.proposta;
      setCamps((c) => ({
        data: p.data ?? avui, eina: p.eina ?? "", fase: p.fase ?? faseActual, us: p.us, nivell: p.nivell,
        preguntes: p.preguntes.join("\n"), decisio: p.decisio_alumne, nota: c.nota,
      }));
      setSegell(r.segell);
      setProposat(true);
      setIaDemo(r.demo);
      setDadesPersonals(p.dades_personals);
      setFalten([]);
      canviaPas("revisa");
    });
  }

  function aMa() {
    setError(null);
    setSegell(undefined);
    setProposat(false);
    setDadesPersonals(false);
    canviaPas("revisa");
  }

  function desa() {
    const buits: string[] = [];
    if (!camps.eina.trim()) buits.push("eina");
    if (camps.us.length === 0) buits.push("us");
    if (camps.nivell === null) buits.push("nivell");
    if (camps.decisio === null) buits.push("decisio_alumne");
    setFalten(buits);
    if (buits.length > 0) {
      setError("alumne.registre.falten");
      return;
    }
    setError(null);
    iniciaDesa(async () => {
      const r = await desaSessioAccio(treballId, {
        data: camps.data, eina: camps.eina, fase: camps.fase, us: camps.us, nivell: camps.nivell as number,
        preguntes: camps.preguntes.split("\n").map((p) => p.trim()).filter(Boolean),
        decisio_alumne: camps.decisio as Decisio, nota_propia: camps.nota, resum_original: proposat ? resum : "", segell,
      });
      if (r.ok) {
        router.push("/alumne/registre?ok=desada");
        return;
      }
      if (r.error === "validacio") setFalten(r.camps ?? []);
      setError(r.error === "demo" ? "avis.demo" : r.error === "validacio" ? "alumne.registre.falten" : "avis.permis");
    });
  }

  const falta = (camp: string) => falten.includes(camp);
  const nivellAlt = camps.nivell !== null && camps.nivell > 1 && nivellMaxim1(tipus, camps.fase);

  if (pas === "resum") {
    return (
      <div className="pila pila--ampla">
        <section className="targeta pila">
          <h2>{t("alumne.registre.pas1.titol")}</h2>
          <p className="suau">{t("alumne.registre.pas1.text")}</p>
          <details>
            <summary className="boto boto--text" style={{ display: "inline-flex" }}>{t("alumne.registre.veu_prompt")}</summary>
            <pre className="cita" style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", marginTop: 12 }}>{promptResum}</pre>
          </details>
          <div className="fila">
            <button type="button" className="boto boto--tonal" onClick={copia}>
              <Icona nom={copiat ? "check" : "content_copy"} />{copiat ? t("alumne.registre.copiat") : t("alumne.registre.copia")}
            </button>
            <span className="suau petit" role="status">{copiat ? t("alumne.registre.copiat_ajuda") : ""}</span>
          </div>
        </section>

        <section className="targeta pila">
          <h2>{t("alumne.registre.pas2.titol")}</h2>
          <div className="camp">
            <label htmlFor="resum">{t("alumne.registre.resum")}</label>
            <textarea id="resum" className="entrada" rows={10} value={resum} onChange={(e) => setResum(e.target.value)} maxLength={12000} aria-describedby="resum-ajuda" />
            <p id="resum-ajuda" className="camp__ajuda">{t("alumne.registre.resum_ajuda")}</p>
          </div>
          {error ? <p className="avis avis--ambre" role="alert"><Icona nom="info" /><span>{t(error)}</span></p> : null}
          <div className="accions">
            <button type="button" className="boto" onClick={aMa}>{t("alumne.registre.a_ma")}</button>
            <button type="button" className="boto boto--ple" onClick={estructura} disabled={estructurant || resum.trim().length < 20}>
              <Icona nom="wand_stars" />{estructurant ? t("alumne.registre.estructurant") : t("alumne.registre.estructura")}
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <form className="pila pila--ampla" onSubmit={(e) => { e.preventDefault(); desa(); }} noValidate>
      {proposat ? (
        <p className="avis"><Icona nom="fact_check" /><span><strong>{t("alumne.registre.revisa")}</strong> {iaDemo ? t("alumne.registre.ia_demo") : t("alumne.registre.ia_proposta")}</span></p>
      ) : null}
      {dadesPersonals ? <p className="avis avis--ambre"><Icona nom="shield_person" /><span>{t("alumne.registre.dades_personals")}</span></p> : null}

      <section className="targeta pila">
        <div className="graella">
          <div className="camp">
            <label htmlFor="data">{t("sessio.data")}</label>
            <input id="data" type="date" className="entrada" value={camps.data} max={avui} onChange={(e) => posa("data", e.target.value)} required />
          </div>
          <div className="camp">
            <label htmlFor="eina">{t("sessio.eina")}</label>
            <input id="eina" className="entrada" list="eines" value={camps.eina} onChange={(e) => posa("eina", e.target.value)} maxLength={80} aria-invalid={falta("eina") || undefined} required />
            <datalist id="eines">{EINES.map((e) => <option key={e} value={e} />)}</datalist>
          </div>
          <div className="camp">
            <label htmlFor="fase-sessio">{t("sessio.fase")}</label>
            <select id="fase-sessio" className="entrada" value={camps.fase} onChange={(e) => posa("fase", e.target.value as Fase)}>
              {fasesDe(tipus).map((f) => <option key={f} value={f}>{t(`fase.${f}`)}</option>)}
            </select>
          </div>
        </div>

        <fieldset className="camp">
          <legend>{t("sessio.us")}{falta("us") ? <span className="suau"> · {t("alumne.registre.tria")}</span> : null}</legend>
          <div className="xips">
            {USOS.map((u) => (
              <label key={u} className="xip">
                <input type="checkbox" checked={camps.us.includes(u)} onChange={(e) => posa("us", e.target.checked ? [...camps.us, u] : camps.us.filter((x) => x !== u))} />
                <Icona nom="check" />{t(`us.${u}`)}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="camp">
          <legend>{t("sessio.nivell")}{falta("nivell") ? <span className="suau"> · {t("alumne.registre.tria")}</span> : null}</legend>
          <div className="opcions">
            {NIVELLS.map((n) => (
              <label key={n} className="opcio">
                <input type="radio" name="nivell" checked={camps.nivell === n} onChange={() => posa("nivell", n)} />
                <span><strong>{t("sessio.nivell_curt", { n })} · {t(`nivell.${n}`)}</strong><br /><span className="petit">{t(`nivell.ajuda.${n}`)}</span></span>
              </label>
            ))}
          </div>
          {nivellAlt ? <p className="avis avis--ambre" style={{ marginTop: 8 }}><Icona nom="lightbulb" /><span>{t("alumne.registre.nivell_alt")}</span></p> : null}
        </fieldset>

        <div className="camp">
          <label htmlFor="preguntes">{t("sessio.preguntes")}</label>
          <textarea id="preguntes" className="entrada" rows={4} value={camps.preguntes} onChange={(e) => posa("preguntes", e.target.value)} aria-describedby="preguntes-ajuda" />
          <p id="preguntes-ajuda" className="camp__ajuda">{t("sessio.preguntes_ajuda")}</p>
        </div>

        <fieldset className="camp">
          <legend>{t("sessio.decisio_pregunta")}{falta("decisio_alumne") ? <span className="suau"> · {t("alumne.registre.tria")}</span> : null}</legend>
          <div className="xips">
            {DECISIONS.map((d) => (
              <label key={d} className="xip">
                <input type="radio" name="decisio" checked={camps.decisio === d} onChange={() => posa("decisio", d)} />
                <Icona nom="check" />{t(`decisio.${d}`)}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="camp">
          <label htmlFor="nota">{t("sessio.nota")}</label>
          <textarea id="nota" className="entrada" rows={3} value={camps.nota} onChange={(e) => posa("nota", e.target.value)} maxLength={1000} aria-describedby="nota-ajuda" />
          <p id="nota-ajuda" className="camp__ajuda">{t("sessio.nota_ajuda")}</p>
        </div>
      </section>

      {error ? <p className="avis avis--ambre" role="alert"><Icona nom="info" /><span>{t(error)}</span></p> : null}
      {esDemo ? <p className="suau petit">{t("demo.no_desa")}</p> : null}
      <div className="accions">
        <button type="button" className="boto" onClick={() => canviaPas("resum")}><Icona nom="arrow_back" />{t("comu.enrere")}</button>
        <button type="submit" className="boto boto--ple" disabled={desant}>{desant ? t("comu.desant") : t("alumne.registre.desa")}</button>
      </div>
    </form>
  );
}
