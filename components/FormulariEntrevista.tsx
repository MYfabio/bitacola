"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { baixaEntrevistaAccio, desaEntrevistaAccio, redactaEntrevistaAccio, type ErrorEntrevista } from "@/app/(app)/tutor/tutoria/accions";
import type { Clau } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import { ACORDS, CANALS, INTERLOCUTORS, LIMITS_TUTORIA, MOTIUS, type Acord, type Canal, type Interlocutor, type Motiu } from "@/lib/tutoria/domini";
import { Icona } from "./Icona";

function clauError(error: ErrorEntrevista, camps: string[] = []): Clau {
  if (error === "validacio") {
    if (camps.includes("carpeta")) return "entrevista.drive.sense_carpeta";
    if (camps.includes("data")) return "entrevista.error.data";
    if (camps.includes("interlocutors")) return "entrevista.error.interlocutors";
    if (camps.includes("informacio")) return "entrevista.error.informacio";
    return "avis.validacio";
  }
  if (error === "permis") return "avis.permis";
  if (error === "demo") return "avis.demo";
  if (error === "drive_caducat") return "acta.drive.caducat";
  if (error === "drive_carpeta") return "entrevista.drive.carpeta";
  if (error === "drive_error") return "acta.drive.error";
  if (error === "drive_sense_compte") return "entrevista.drive.sense_compte";
  return `acta.ia.${error}`;
}

/**
 * Formulari d'una entrevista (FML_02). El text que s'hi escriu va només al
 * document de l'alumne al Drive; Bitàcola en desa les dades marcades.
 */
export function FormulariEntrevista({ grupId, alumneId, avui, drive, esDemo }: {
  grupId: number;
  alumneId: number;
  avui: string;
  drive: "ok" | "sense_compte" | "sense_carpeta" | "demo";
  esDemo: boolean;
}) {
  const t = useT();
  const [data, setData] = useState(avui);
  const [canal, setCanal] = useState<Canal>("entrevista");
  const [interlocutors, setInterlocutors] = useState<Interlocutor[]>([]);
  const [motius, setMotius] = useState<Motiu[]>([]);
  const [informacio, setInformacio] = useState("");
  const [acords, setAcords] = useState<Acord[]>([]);
  const [acordsLliures, setAcordsLliures] = useState("");
  const [iaRedaccio, setIaRedaccio] = useState(false);
  const [proposta, setProposta] = useState<string | null>(null);
  const [iaDemo, setIaDemo] = useState(false);
  const [error, setError] = useState<Clau | null>(null);
  const [desada, setDesada] = useState<{ url: string; nou: boolean } | null>(null);
  const [enCurs, inicia] = useTransition();

  const commuta = <X,>(llista: X[], x: X) => (llista.includes(x) ? llista.filter((y) => y !== x) : [...llista, x]);
  const entrada = () => ({
    grup_id: grupId, alumne_id: alumneId, data, canal, interlocutors, motius, informacio, acords, acords_lliures: acordsLliures, ia_redaccio: iaRedaccio,
  });

  function comprova(): boolean {
    if (interlocutors.length === 0) { setError("entrevista.error.interlocutors"); return false; }
    if (!informacio.trim()) { setError("entrevista.error.informacio"); return false; }
    setError(null);
    return true;
  }

  function redacta() {
    setError(null);
    inicia(async () => {
      const r = await redactaEntrevistaAccio(grupId, alumneId, informacio);
      if (!r.ok) { setError(clauError(r.error, r.camps)); return; }
      setProposta(r.text);
      setIaDemo(r.demo);
    });
  }

  function desa() {
    if (!comprova()) return;
    inicia(async () => {
      const r = await desaEntrevistaAccio(entrada());
      if (!r.ok) { setError(clauError(r.error, r.camps)); return; }
      setDesada({ url: r.url, nou: r.nou });
      window.scrollTo({ top: 0 });
    });
  }

  function baixa() {
    if (!comprova()) return;
    inicia(async () => {
      const r = await baixaEntrevistaAccio(entrada());
      if (!r.ok) { setError(clauError(r.error, r.camps)); return; }
      const bytes = Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = r.nom;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    });
  }

  if (desada) {
    return (
      <section className="targeta pila">
        <p className="avis avis--verd"><Icona nom="check_circle" /><span>{desada.nou ? t("entrevista.desada_nou") : t("entrevista.desada")}</span></p>
        <div className="accions">
          <a href={desada.url} target="_blank" rel="noopener noreferrer" className="boto boto--contorn"><Icona nom="open_in_new" />{t("entrevista.obre_document")}</a>
          <Link href="/tutor/tutoria" className="boto boto--ple">{t("entrevista.torna")}</Link>
        </div>
      </section>
    );
  }

  return (
    <form className="pila pila--ampla" onSubmit={(e) => { e.preventDefault(); desa(); }} noValidate>
      <section className="targeta pila">
        <div className="graella">
          <div className="camp">
            <label htmlFor="data-entrevista">{t("fml02.data")}</label>
            <input id="data-entrevista" type="date" className="entrada" value={data} max={avui} onChange={(e) => setData(e.target.value)} required />
          </div>
        </div>
        <fieldset className="camp">
          <legend>{t("fml02.canal")}</legend>
          <div className="xips">
            {CANALS.map((c) => (
              <label key={c} className="xip"><input type="radio" name="canal" checked={canal === c} onChange={() => setCanal(c)} /><Icona nom="check" />{t(`tutoria.canal.${c}`)}</label>
            ))}
          </div>
        </fieldset>
        <fieldset className="camp">
          <legend>{t("fml02.interlocutor")}</legend>
          <div className="xips">
            {INTERLOCUTORS.map((i) => (
              <label key={i} className="xip"><input type="checkbox" checked={interlocutors.includes(i)} onChange={() => setInterlocutors(commuta(interlocutors, i))} /><Icona nom="check" />{t(`tutoria.interlocutor.${i}`)}</label>
            ))}
          </div>
        </fieldset>
        <fieldset className="camp">
          <legend>{t("fml02.motius")}</legend>
          <div className="xips">
            {MOTIUS.map((m) => (
              <label key={m} className="xip"><input type="checkbox" checked={motius.includes(m)} onChange={() => setMotius(commuta(motius, m))} /><Icona nom="check" />{t(`tutoria.motiu.${m}`)}</label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="targeta pila">
        <div className="camp">
          <label htmlFor="informacio">{t("fml02.informacio")}</label>
          <textarea id="informacio" className="entrada" rows={8} maxLength={LIMITS_TUTORIA.informacio} value={informacio}
            onChange={(e) => setInformacio(e.target.value)} aria-describedby="informacio-ajuda" />
          <p id="informacio-ajuda" className="camp__ajuda">{t("entrevista.informacio.ajuda")}</p>
        </div>
        {proposta === null ? (
          <div className="fila">
            <button type="button" className="boto boto--tonal" onClick={redacta} disabled={enCurs || informacio.trim().length < 20}>
              <Icona nom="wand_stars" />{enCurs ? t("acta.revisio.treballant") : t("entrevista.ia.boto")}
            </button>
            {iaRedaccio ? <span className="suau petit">{t("entrevista.ia.feta")}</span> : null}
          </div>
        ) : (
          <div className="pila pila--estreta">
            <p className="avis"><Icona nom="fact_check" /><span><strong>{t("acta.revisio.decideix")}</strong> {iaDemo ? t("acta.ia.demo") : t("entrevista.ia.proposta")}</span></p>
            <p className="cita" style={{ whiteSpace: "pre-wrap" }}>{proposta}</p>
            <div className="accions">
              <button type="button" className="boto" onClick={() => setProposta(null)}>{t("acta.revisio.mante")}</button>
              <button type="button" className="boto boto--ple" onClick={() => { setInformacio(proposta); setIaRedaccio(true); setProposta(null); }}><Icona nom="check" />{t("acta.revisio.accepta")}</button>
            </div>
          </div>
        )}
        <p className="avis"><Icona nom="shield_person" /><span>{t("entrevista.ia.privacitat")}</span></p>
      </section>

      <section className="targeta pila">
        <fieldset className="camp">
          <legend>{t("fml02.acords")}</legend>
          <div className="xips">
            {ACORDS.map((x) => (
              <label key={x} className="xip"><input type="checkbox" checked={acords.includes(x)} onChange={() => setAcords(commuta(acords, x))} /><Icona nom="check" />{t(`tutoria.acord.${x}`)}</label>
            ))}
          </div>
        </fieldset>
        <div className="camp">
          <label htmlFor="acords-lliures">{t("entrevista.acords_lliures")}</label>
          <textarea id="acords-lliures" className="entrada" rows={3} maxLength={LIMITS_TUTORIA.acordsLliures} value={acordsLliures} onChange={(e) => setAcordsLliures(e.target.value)} />
        </div>
      </section>

      {drive === "sense_compte" ? <p className="avis avis--ambre"><Icona nom="info" /><span>{t("entrevista.drive.sense_compte")}</span></p> : null}
      {drive === "sense_carpeta" ? <p className="avis avis--ambre"><Icona nom="info" /><span>{t("entrevista.drive.sense_carpeta")}</span></p> : null}
      {drive === "demo" ? <p className="avis"><Icona nom="info" /><span>{t("entrevista.drive.demo")}</span></p> : null}
      {error ? <p className="avis avis--ambre" role="alert"><Icona nom="info" /><span>{t(error)}</span></p> : null}
      <div className="accions">
        <Link href="/tutor/tutoria" className="boto">{t("comu.cancela")}</Link>
        <button type="button" className="boto boto--contorn" onClick={baixa} disabled={enCurs}><Icona nom="download" />{t("acta.desa.word")}</button>
        <button type="submit" className="boto boto--ple" disabled={enCurs || drive !== "ok" || esDemo}><Icona nom="upload_file" />{enCurs ? t("comu.desant") : t("entrevista.desa")}</button>
      </div>
      <p className="suau petit"><Icona nom="lock" mida="petita" /> {t("entrevista.privacitat")}</p>
    </form>
  );
}
