"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { baixaWordAccio, desaDriveAccio, desaOrdreDiaAccio, publicaAccio, resumeixActaAccio, revisaActaAccio, type ErrorAssistent } from "@/app/(app)/actes/accions";
import { ESTATS_ASSISTENCIA, LIMITS, numeroActa, plantillaText, TIPUS_ACORD, type EstatAssistencia, type ResumActa, type TipusAcord } from "@/lib/actes/domini";
import type { Clau } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import { Icona } from "./Icona";

const PASSOS = ["ordre", "assistencia", "acta", "revisio", "resum", "desa"] as const;

interface Membre {
  id: number;
  nom: string;
  cap: boolean;
}

interface ResumForm {
  resum_executiu: string;
  temes: string;
  acords: { text: string; tipus: TipusAcord }[];
  tasques: string;
  /** Propera reunió, si l'acta la diu (YYYY-MM-DD i HH:MM; buit si no). */
  propera_data?: string;
  propera_hora?: string;
}

interface Estat {
  pas: number;
  punts: string[];
  assistencia: Record<number, { estat: EstatAssistencia; motiu: string }>;
  altres: string;
  secretari: number | null;
  text: string;
  iaRevisio: boolean;
  resum: ResumForm | null;
  iaResum: boolean;
  desada: { url: string; numero: number | null } | null;
}

const resumBuit = (): ResumForm => ({ resum_executiu: "", temes: "", acords: [], tasques: "", propera_data: "", propera_hora: "" });
const linies = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const paragrafs = (s: string) => s.replace(/\r\n/g, "\n").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

function aResum(r: ResumForm | null): ResumActa | null {
  if (!r) return null;
  const resum: ResumActa = {
    resum_executiu: r.resum_executiu.trim(),
    temes_principals: linies(r.temes),
    acords: r.acords.map((a) => ({ text: a.text.trim(), tipus: a.tipus })).filter((a) => a.text),
    tasques_pendents: linies(r.tasques),
    propera_reunio: r.propera_data ? { data: r.propera_data, hora: r.propera_hora || null } : null,
  };
  const buit = !resum.resum_executiu && !resum.temes_principals.length && !resum.acords.length && !resum.tasques_pendents.length && !resum.propera_reunio;
  return buit ? null : resum;
}

/** Missatge per a cada error que pot tornar el servidor. */
function clauError(error: ErrorAssistent, camps: string[] = []): Clau {
  if (error === "validacio") {
    if (camps.includes("resum_noms")) return "acta.error.resum_noms";
    if (camps.includes("propera") || camps.includes("resum")) return "acta.error.propera";
    if (camps.includes("text")) return "acta.error.text";
    if (camps.includes("carpeta")) return "acta.drive.sense_carpeta";
    if (camps.includes("estat")) return "acta.error.estat";
    return "avis.validacio";
  }
  if (error === "permis") return "avis.permis";
  if (error === "demo") return "avis.demo";
  if (error === "drive_caducat" || error === "drive_carpeta" || error === "drive_error" || error === "drive_sense_compte") {
    return ({ drive_caducat: "acta.drive.caducat", drive_carpeta: "acta.drive.carpeta", drive_error: "acta.drive.error", drive_sense_compte: "acta.drive.sense_compte" } as const)[error];
  }
  return `acta.ia.${error}`;
}

/**
 * L'acta en sis passos: ordre del dia, assistència, redacció, revisió amb IA,
 * resum i desar al Drive. Mentre s'escriu, tot es queda en aquesta pestanya
 * del navegador (sessionStorage): Bitàcola no desa el text de l'acta, que
 * només va al document del Drive.
 */
interface Props {
  reunioId: number;
  ordreDia: string[];
  membres: Membre[];
  jaDesada: { url: string; numero: number | null } | null;
  drive: "ok" | "sense_compte" | "sense_carpeta" | "demo";
  esDemo: boolean;
}

const senseSubscripcio = () => () => undefined;

/** El servidor no veu el que hi ha a la pestanya: l'assistent es pinta només al navegador. */
export function AssistentActa(props: Props) {
  const client = useSyncExternalStore(senseSubscripcio, () => true, () => false);
  return client ? <Assistent {...props} /> : null;
}

/** Recupera el que s'havia escrit en aquesta pestanya: si es recarrega la pàgina, no es perd. */
function estatDesat(clau: string, inicial: Estat, membres: Membre[]): Estat {
  try {
    const desat = sessionStorage.getItem(clau);
    if (!desat) return inicial;
    const d = JSON.parse(desat) as Estat;
    // Una persona que ja no és de l'òrgan no surt a la llista; una de nova, sí.
    const assistencia = Object.fromEntries(membres.map((m) => [m.id, d.assistencia?.[m.id] ?? { estat: "present" as EstatAssistencia, motiu: "" }]));
    return { ...inicial, ...d, assistencia, desada: d.desada ?? inicial.desada };
  } catch {
    // Sense sessionStorage (navegació privada estricta) es treballa igualment, només en memòria.
    return inicial;
  }
}

function Assistent({ reunioId, ordreDia, membres, jaDesada, drive, esDemo }: Props) {
  const t = useT();
  const router = useRouter();
  const clau = `bitacola:acta:${reunioId}`;
  const inicial = (): Estat => ({
    pas: jaDesada ? 5 : 0,
    punts: ordreDia.length ? ordreDia : [""],
    assistencia: Object.fromEntries(membres.map((m) => [m.id, { estat: "present" as EstatAssistencia, motiu: "" }])),
    altres: "", secretari: null, text: "", iaRevisio: false, resum: null, iaResum: false, desada: jaDesada,
  });
  const [e, setE] = useState<Estat>(() => estatDesat(clau, inicial(), membres));
  const [error, setError] = useState<Clau | null>(null);
  const [proposta, setProposta] = useState<string | null>(null);
  const [iaDemo, setIaDemo] = useState(false);
  const [resumIa, setResumIa] = useState(false);
  const [enCurs, inicia] = useTransition();

  useEffect(() => {
    try {
      sessionStorage.setItem(clau, JSON.stringify(e));
    } catch {
      // Si no hi cap, es continua treballant en memòria.
    }
  }, [clau, e]);

  const posa = (canvis: Partial<Estat>) => setE((x) => ({ ...x, ...canvis }));
  function anaA(pas: number) {
    setError(null);
    setE((x) => ({ ...x, pas, text: pas === 2 && !x.text.trim() ? plantillaText(x.punts.filter((p) => p.trim())) : x.text }));
    window.scrollTo({ top: 0 });
  }

  const presents = membres.filter((m) => e.assistencia[m.id]?.estat === "present");
  const entrada = () => ({
    ordre_dia: e.punts,
    assistencia: membres.map((m) => ({ usuari_id: m.id, estat: e.assistencia[m.id]?.estat ?? "present", motiu: e.assistencia[m.id]?.estat === "excusat" ? e.assistencia[m.id]!.motiu : "" })),
    altres_assistents: e.altres,
    secretari_id: e.secretari !== null && presents.some((m) => m.id === e.secretari) ? e.secretari : null,
    text: e.text,
    ia_revisio: e.iaRevisio,
    resum: aResum(e.resum),
    ia_resum: e.iaResum,
  });

  // ─── Accions ──────────────────────────────────────────────────────────
  function desaOrdre() {
    const punts = e.punts.map((p) => p.trim()).filter(Boolean);
    if (punts.length === 0) {
      setError("acta.error.ordre_buit");
      return;
    }
    if (esDemo) {
      posa({ punts });
      anaA(1);
      return;
    }
    inicia(async () => {
      const r = await desaOrdreDiaAccio(reunioId, punts);
      if (!r.ok) {
        setError(clauError(r.error, r.camps));
        return;
      }
      posa({ punts: r.punts });
      anaA(1);
    });
  }

  function demanaRevisio() {
    setError(null);
    inicia(async () => {
      const r = await revisaActaAccio(reunioId, e.text);
      if (!r.ok) {
        setError(clauError(r.error, r.camps));
        return;
      }
      setProposta(r.text);
      setIaDemo(r.demo);
    });
  }

  function decideix(accepta: boolean) {
    if (accepta && proposta) posa({ text: proposta, iaRevisio: true });
    setProposta(null);
    anaA(4);
  }

  function demanaResum() {
    setError(null);
    inicia(async () => {
      const r = await resumeixActaAccio(reunioId, e.text);
      if (!r.ok) {
        setError(clauError(r.error, r.camps));
        return;
      }
      posa({
        resum: {
          resum_executiu: r.resum.resum_executiu, temes: r.resum.temes_principals.join("\n"), acords: r.resum.acords, tasques: r.resum.tasques_pendents.join("\n"),
          propera_data: r.resum.propera_reunio?.data ?? "", propera_hora: r.resum.propera_reunio?.hora ?? "",
        },
        iaResum: true,
      });
      setResumIa(true);
      setIaDemo(r.demo);
    });
  }

  const posaResum = (canvis: Partial<ResumForm>) => setE((x) => ({ ...x, resum: { ...(x.resum ?? resumBuit()), ...canvis } }));

  function desaDrive() {
    setError(null);
    inicia(async () => {
      const r = await desaDriveAccio(reunioId, entrada());
      if (!r.ok) {
        setError(clauError(r.error, r.camps));
        return;
      }
      posa({ desada: { url: r.url, numero: r.numero } });
    });
  }

  function baixaWord() {
    setError(null);
    inicia(async () => {
      const r = await baixaWordAccio(reunioId, entrada());
      if (!r.ok) {
        setError(clauError(r.error, r.camps));
        return;
      }
      const bytes = Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = r.nom;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    });
  }

  function publica() {
    setError(null);
    inicia(async () => {
      const r = await publicaAccio(reunioId);
      if (!r.ok) {
        setError(clauError(r.error, r.camps));
        return;
      }
      try {
        sessionStorage.removeItem(clau);
      } catch {
        // res
      }
      router.push(`/actes/${reunioId}?ok=publicada`);
    });
  }

  // ─── Pintat ───────────────────────────────────────────────────────────
  const avisError = error ? <p className="avis avis--ambre" role="alert"><Icona nom="info" /><span>{t(error)}</span></p> : null;
  const enrere = (pas: number) => <button type="button" className="boto" onClick={() => anaA(pas)} disabled={enCurs}><Icona nom="arrow_back" />{t("comu.enrere")}</button>;

  return (
    <div className="pila pila--ampla">
      <ol className="passos" aria-label={t("acta.passos")}>
        {PASSOS.map((p, i) => (
          <li key={p} className={`pas${i < e.pas ? " pas--fet" : i === e.pas ? " pas--actual" : ""}`} aria-current={i === e.pas ? "step" : undefined}>
            <span className="pas__punt">{i < e.pas ? <Icona nom="check" mida="petita" /> : i + 1}</span>
            <span>{t(`acta.pas.${p}`)}</span>
          </li>
        ))}
      </ol>

      {e.pas === 0 ? (
        <section className="targeta pila">
          <h2>{t("acta.ordre_dia")}</h2>
          <p className="suau">{t("acta.ordre.text")}</p>
          <ol className="pila pila--estreta llista-punts">
            {e.punts.map((p, i) => (
              <li key={i} className="fila">
                <span className="suau" aria-hidden="true">{i + 1}.</span>
                <input className="entrada creix" value={p} maxLength={LIMITS.punt} aria-label={t("acta.ordre.punt", { n: i + 1 })}
                  onChange={(ev) => posa({ punts: e.punts.map((x, j) => (j === i ? ev.target.value : x)) })} />
                <button type="button" className="boto boto--icona" aria-label={t("acta.ordre.puja")} disabled={i === 0}
                  onClick={() => { const n = [...e.punts]; [n[i - 1], n[i]] = [n[i]!, n[i - 1]!]; posa({ punts: n }); }}><Icona nom="arrow_upward" /></button>
                <button type="button" className="boto boto--icona" aria-label={t("acta.ordre.baixa")} disabled={i === e.punts.length - 1}
                  onClick={() => { const n = [...e.punts]; [n[i + 1], n[i]] = [n[i]!, n[i + 1]!]; posa({ punts: n }); }}><Icona nom="arrow_downward" /></button>
                <button type="button" className="boto boto--icona" aria-label={t("acta.ordre.treu")} disabled={e.punts.length === 1}
                  onClick={() => posa({ punts: e.punts.filter((_, j) => j !== i) })}><Icona nom="delete" /></button>
              </li>
            ))}
          </ol>
          {e.punts.length < LIMITS.punts ? (
            <button type="button" className="boto boto--text" style={{ alignSelf: "flex-start" }} onClick={() => posa({ punts: [...e.punts, ""] })}><Icona nom="add" />{t("acta.ordre.afegeix")}</button>
          ) : null}
          {avisError}
          <div className="accions">
            <button type="button" className="boto boto--ple" onClick={desaOrdre} disabled={enCurs}>{enCurs ? t("comu.desant") : t("acta.continua")}<Icona nom="arrow_forward" /></button>
          </div>
        </section>
      ) : null}

      {e.pas === 1 ? (
        <section className="targeta pila">
          <h2>{t("acta.pas.assistencia")}</h2>
          <p className="suau">{t("acta.assistencia.text")}</p>
          {membres.length === 0 ? <p className="avis avis--ambre"><Icona nom="info" /><span>{t("acta.assistencia.sense_membres")}</span></p> : (
            <div className="pila pila--estreta">
              {membres.map((m) => {
                const a = e.assistencia[m.id] ?? { estat: "present" as EstatAssistencia, motiu: "" };
                return (
                  <fieldset key={m.id} className="fila fila--entre fila-assistencia">
                    <legend className="nomes-lector">{m.nom}</legend>
                    <span className="creix" style={{ minWidth: 160 }}>{m.nom}{m.cap ? <span className="suau petit"> · {t("actes.rol.cap")}</span> : null}</span>
                    <div className="xips">
                      {ESTATS_ASSISTENCIA.map((s) => (
                        <label key={s} className="xip">
                          <input type="radio" name={`assistencia-${m.id}`} checked={a.estat === s}
                            onChange={() => posa({ assistencia: { ...e.assistencia, [m.id]: { ...a, estat: s } } })} />
                          <Icona nom="check" />{t(`acta.assistencia.${s}`)}
                        </label>
                      ))}
                    </div>
                    {a.estat === "excusat" ? (
                      <input className="entrada" style={{ flexBasis: "100%" }} value={a.motiu} maxLength={LIMITS.motiu} placeholder={t("acta.assistencia.motiu")} aria-label={t("acta.assistencia.motiu_de", { nom: m.nom })}
                        onChange={(ev) => posa({ assistencia: { ...e.assistencia, [m.id]: { ...a, motiu: ev.target.value } } })} />
                    ) : null}
                  </fieldset>
                );
              })}
            </div>
          )}
          <div className="graella">
            <div className="camp">
              <label htmlFor="secretari">{t("acta.secretari")}</label>
              <select id="secretari" className="entrada" value={e.secretari ?? ""} onChange={(ev) => posa({ secretari: ev.target.value ? Number(ev.target.value) : null })}>
                <option value="">{t("acta.secretari.cap")}</option>
                {presents.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
              </select>
            </div>
            <div className="camp">
              <label htmlFor="altres">{t("acta.altres")}</label>
              <input id="altres" className="entrada" value={e.altres} maxLength={LIMITS.altres} onChange={(ev) => posa({ altres: ev.target.value })} aria-describedby="altres-ajuda" />
              <p id="altres-ajuda" className="camp__ajuda">{t("acta.altres.ajuda")}</p>
            </div>
          </div>
          <p className="suau petit">{t("acta.assistencia.recompte", { presents: presents.length, excusats: membres.filter((m) => e.assistencia[m.id]?.estat === "excusat").length, absents: membres.filter((m) => e.assistencia[m.id]?.estat === "absent").length })}</p>
          <div className="accions">
            {enrere(0)}
            <button type="button" className="boto boto--ple" onClick={() => anaA(2)}>{t("acta.continua")}<Icona nom="arrow_forward" /></button>
          </div>
        </section>
      ) : null}

      {e.pas === 2 ? (
        <section className="targeta pila">
          <h2>{t("acta.pas.acta")}</h2>
          <p className="suau">{t("acta.redacta.text")}</p>
          <div className="camp">
            <label htmlFor="text-acta">{t("acta.redacta.camp")}</label>
            <textarea id="text-acta" className="entrada entrada--acta" rows={22} value={e.text} maxLength={LIMITS.text}
              onChange={(ev) => posa({ text: ev.target.value })} aria-describedby="text-ajuda" />
            <p id="text-ajuda" className="camp__ajuda">{t("acta.redacta.ajuda", { n: e.text.length, max: LIMITS.text })}</p>
          </div>
          <p className="avis"><Icona nom="lock" /><span>{t("acta.redacta.privacitat")}</span></p>
          <div className="accions">
            {enrere(1)}
            <button type="button" className="boto boto--ple" onClick={() => { if (!e.text.trim()) { setError("acta.error.text"); return; } anaA(3); }}>{t("acta.continua")}<Icona nom="arrow_forward" /></button>
          </div>
          {avisError}
        </section>
      ) : null}

      {e.pas === 3 ? (
        <section className="targeta pila">
          <h2>{t("acta.pas.revisio")}</h2>
          {proposta === null ? (
            <>
              <p className="suau">{t("acta.revisio.text")}</p>
              <p className="avis"><Icona nom="shield_person" /><span>{t("acta.ia.privacitat")}</span></p>
              {e.iaRevisio ? <p className="avis avis--verd"><Icona nom="check_circle" /><span>{t("acta.revisio.ja_feta")}</span></p> : null}
              {avisError}
              <div className="accions">
                {enrere(2)}
                <button type="button" className="boto" onClick={() => anaA(4)} disabled={enCurs}>{t("acta.revisio.salta")}</button>
                <button type="button" className="boto boto--ple" onClick={demanaRevisio} disabled={enCurs || e.text.trim().length < 40}>
                  <Icona nom="wand_stars" />{enCurs ? t("acta.revisio.treballant") : t("acta.revisio.boto")}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="avis"><Icona nom="fact_check" /><span><strong>{t("acta.revisio.decideix")}</strong> {iaDemo ? t("acta.ia.demo") : t("acta.revisio.proposta")}</span></p>
              <Comparacio original={e.text} proposta={proposta} t={t} />
              <div className="accions">
                <button type="button" className="boto" onClick={() => decideix(false)}>{t("acta.revisio.mante")}</button>
                <button type="button" className="boto boto--ple" onClick={() => decideix(true)}><Icona nom="check" />{t("acta.revisio.accepta")}</button>
              </div>
            </>
          )}
        </section>
      ) : null}

      {e.pas === 4 ? (
        <section className="targeta pila">
          <h2>{t("acta.pas.resum")}</h2>
          <p className="suau">{t("acta.resum.text")}</p>
          {e.resum === null ? (
            <>
              <p className="avis"><Icona nom="shield_person" /><span>{t("acta.ia.privacitat")}</span></p>
              {avisError}
              <div className="accions">
                {enrere(3)}
                <button type="button" className="boto" onClick={() => posa({ resum: resumBuit(), iaResum: false })} disabled={enCurs}><Icona nom="edit" />{t("acta.resum.a_ma")}</button>
                <button type="button" className="boto boto--ple" onClick={demanaResum} disabled={enCurs || e.text.trim().length < 40}>
                  <Icona nom="wand_stars" />{enCurs ? t("acta.resum.treballant") : t("acta.resum.boto")}
                </button>
              </div>
            </>
          ) : (
            <>
              {resumIa && e.iaResum ? <p className="avis"><Icona nom="fact_check" /><span><strong>{t("acta.resum.revisa")}</strong> {iaDemo ? t("acta.ia.demo") : t("acta.resum.proposta")}</span></p> : null}
              <p className="avis avis--ambre"><Icona nom="shield_person" /><span>{t("acta.resum.sense_noms")}</span></p>
              <div className="camp">
                <label htmlFor="resum-executiu">{t("acta.resum.executiu")}</label>
                <textarea id="resum-executiu" className="entrada" rows={3} maxLength={LIMITS.resum} value={e.resum.resum_executiu} onChange={(ev) => posaResum({ resum_executiu: ev.target.value })} />
              </div>
              <div className="camp">
                <label htmlFor="resum-temes">{t("acta.temes")}</label>
                <textarea id="resum-temes" className="entrada" rows={4} value={e.resum.temes} onChange={(ev) => posaResum({ temes: ev.target.value })} aria-describedby="temes-ajuda" />
                <p id="temes-ajuda" className="camp__ajuda">{t("acta.resum.un_per_linia")}</p>
              </div>
              <fieldset className="camp">
                <legend>{t("acta.acords")}</legend>
                <div className="pila pila--estreta">
                  {e.resum.acords.map((a, i) => (
                    <div key={i} className="fila">
                      <input className="entrada creix" value={a.text} maxLength={LIMITS.element} aria-label={t("acta.resum.acord_n", { n: i + 1 })}
                        onChange={(ev) => posaResum({ acords: e.resum!.acords.map((x, j) => (j === i ? { ...x, text: ev.target.value } : x)) })} />
                      <select className="entrada" value={a.tipus} aria-label={t("acta.doc.tipus")}
                        onChange={(ev) => posaResum({ acords: e.resum!.acords.map((x, j) => (j === i ? { ...x, tipus: ev.target.value as TipusAcord } : x)) })}>
                        {TIPUS_ACORD.map((x) => <option key={x} value={x}>{t(`acta.acord.${x}`)}</option>)}
                      </select>
                      <button type="button" className="boto boto--icona" aria-label={t("acta.resum.treu_acord")} onClick={() => posaResum({ acords: e.resum!.acords.filter((_, j) => j !== i) })}><Icona nom="delete" /></button>
                    </div>
                  ))}
                  {e.resum.acords.length < LIMITS.acords ? (
                    <button type="button" className="boto boto--text" style={{ alignSelf: "flex-start" }} onClick={() => posaResum({ acords: [...e.resum!.acords, { text: "", tipus: "acord" }] })}><Icona nom="add" />{t("acta.resum.afegeix_acord")}</button>
                  ) : null}
                </div>
              </fieldset>
              <div className="camp">
                <label htmlFor="resum-tasques">{t("acta.tasques")}</label>
                <textarea id="resum-tasques" className="entrada" rows={3} value={e.resum.tasques} onChange={(ev) => posaResum({ tasques: ev.target.value })} aria-describedby="tasques-ajuda" />
                <p id="tasques-ajuda" className="camp__ajuda">{t("acta.resum.un_per_linia")}</p>
              </div>
              <fieldset className="camp">
                <legend>{t("acta.resum.propera")}</legend>
                <div className="fila">
                  <input type="date" className="entrada" value={e.resum.propera_data ?? ""} aria-label={t("acta.data")} onChange={(ev) => posaResum({ propera_data: ev.target.value })} />
                  <input type="time" className="entrada" value={e.resum.propera_hora ?? ""} aria-label={t("acta.hora")} onChange={(ev) => posaResum({ propera_hora: ev.target.value })} />
                </div>
                <p className="camp__ajuda">{t("acta.resum.propera.ajuda")}</p>
              </fieldset>
              {avisError}
              <div className="accions">
                {enrere(3)}
                <button type="button" className="boto" onClick={() => { posa({ resum: null, iaResum: false }); setResumIa(false); }}>{t("acta.resum.descarta")}</button>
                <button type="button" className="boto boto--ple" onClick={() => anaA(5)}>{t("acta.continua")}<Icona nom="arrow_forward" /></button>
              </div>
            </>
          )}
        </section>
      ) : null}

      {e.pas === 5 ? (
        <section className="targeta pila">
          <h2>{t("acta.pas.desa")}</h2>
          {e.text.trim() ? (
            <ul className="pila pila--estreta" style={{ margin: 0, paddingLeft: 20 }}>
              <li>{t("acta.desa.punts", { n: e.punts.filter((p) => p.trim()).length })}</li>
              <li>{t("acta.desa.assistents", { n: presents.length, total: membres.length })}</li>
              <li>{e.iaRevisio ? t("acta.desa.revisio_si") : t("acta.desa.revisio_no")}</li>
              <li>{aResum(e.resum) ? t("acta.desa.resum_si", { n: aResum(e.resum)!.acords.length }) : t("acta.desa.resum_no")}</li>
            </ul>
          ) : <p className="suau">{t("acta.desa.ja_al_drive")}</p>}

          {e.desada ? (
            <div className="pila">
              <p className="avis avis--verd"><Icona nom="check_circle" /><span>{e.desada.numero !== null ? t("acta.desa.fet_num", { num: numeroActa(e.desada.numero) }) : t("acta.desa.fet")}</span></p>
              <p className="suau">{t("acta.desa.ara_publica")}</p>
              {avisError}
              <div className="accions">
                {e.desada.url ? <a href={e.desada.url} target="_blank" rel="noopener noreferrer" className="boto boto--contorn"><Icona nom="open_in_new" />{t("actes.obre_drive")}</a> : null}
                {e.text.trim() ? <button type="button" className="boto" onClick={desaDrive} disabled={enCurs || drive !== "ok"}><Icona nom="sync" />{t("acta.desa.torna")}</button> : null}
                <button type="button" className="boto boto--ple" onClick={publica} disabled={enCurs || esDemo}><Icona nom="task_alt" />{enCurs ? t("comu.desant") : t("actes.publica")}</button>
              </div>
            </div>
          ) : (
            <>
              {drive === "sense_compte" ? <p className="avis avis--ambre"><Icona nom="info" /><span>{t("acta.drive.sense_compte")}</span></p> : null}
              {drive === "sense_carpeta" ? <p className="avis avis--ambre"><Icona nom="info" /><span>{t("acta.drive.sense_carpeta")}</span></p> : null}
              {drive === "demo" ? <p className="avis"><Icona nom="info" /><span>{t("acta.drive.demo")}</span></p> : null}
              {avisError}
              {error === "acta.error.resum_noms" ? <button type="button" className="boto boto--text" style={{ alignSelf: "flex-start" }} onClick={() => anaA(4)}><Icona nom="edit" />{t("acta.resum.torna")}</button> : null}
              <div className="accions">
                {enrere(4)}
                <button type="button" className="boto boto--contorn" onClick={baixaWord} disabled={enCurs}><Icona nom="download" />{t("acta.desa.word")}</button>
                <button type="button" className="boto boto--ple" onClick={desaDrive} disabled={enCurs || drive !== "ok"}><Icona nom="upload_file" />{enCurs ? t("comu.desant") : t("acta.desa.drive")}</button>
              </div>
            </>
          )}
          <p className="suau petit"><Icona nom="lock" mida="petita" /> {t("acta.desa.privacitat")}</p>
        </section>
      ) : null}
    </div>
  );
}

/** Original i proposta, paràgraf a paràgraf; es marquen els paràgrafs que canvien. */
function Comparacio({ original, proposta, t }: { original: string; proposta: string; t: ReturnType<typeof useT> }) {
  const a = paragrafs(original);
  const b = paragrafs(proposta);
  const n = Math.max(a.length, b.length);
  const canvis = Array.from({ length: n }, (_, i) => a[i] !== b[i]).filter(Boolean).length;
  return (
    <div className="pila pila--estreta">
      <p className="suau petit">{t("acta.revisio.canvis", { n: canvis, total: n })}</p>
      <div className="comparacio">
        <div className="comparacio__columna">
          <h3>{t("acta.revisio.original")}</h3>
          {a.map((p, i) => <p key={i} className={a[i] !== b[i] ? "comparacio__canvi" : undefined}>{p}</p>)}
        </div>
        <div className="comparacio__columna">
          <h3>{t("acta.revisio.millorada")}</h3>
          {b.map((p, i) => <p key={i} className={a[i] !== b[i] ? "comparacio__canvi comparacio__canvi--nou" : undefined}>{p}</p>)}
        </div>
      </div>
    </div>
  );
}
