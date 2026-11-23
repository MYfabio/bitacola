"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { baixaInformeAccio, desaInformeAccio, proposaResumAccio, type ErrorInforme } from "@/app/(app)/tutor/tutoria/informe/accions";
import type { Clau } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import { LIMITS_INFORME } from "@/lib/informes/domini";
import { Icona } from "./Icona";

function clauError(e: ErrorInforme): Clau {
  if (e === "permis") return "avis.permis";
  if (e === "demo") return "avis.demo";
  if (e === "validacio") return "avis.validacio";
  if (e === "sense_respostes") return "infeq.error.sense_respostes";
  if (e === "tancada") return "avis.peticio_tancada";
  if (e === "sense_carpeta") return "entrevista.drive.sense_carpeta";
  if (e === "drive_caducat") return "acta.drive.caducat";
  if (e === "drive_carpeta") return "entrevista.drive.carpeta";
  if (e === "drive_error") return "acta.drive.error";
  if (e === "drive_sense_compte") return "entrevista.drive.sense_compte";
  return `acta.ia.${e}`;
}

/**
 * Resum per a l'entrevista: el tutor el pot demanar a la IA (proposta), el
 * corregeix i desa l'informe al Drive de l'alumne o el baixa en Word.
 */
export function PanellInforme({ peticioId, haRespostes, drive, esDemo, grupId }: {
  peticioId: number;
  haRespostes: boolean;
  drive: "ok" | "sense_compte" | "sense_carpeta" | "demo";
  esDemo: boolean;
  grupId: number;
}) {
  const t = useT();
  const [puntsForts, setPuntsForts] = useState("");
  const [aMillorar, setAMillorar] = useState("");
  const [propostes, setPropostes] = useState("");
  const [iaResum, setIaResum] = useState(false);
  const [iaDemo, setIaDemo] = useState(false);
  const [error, setError] = useState<Clau | null>(null);
  const [desat, setDesat] = useState<string | null>(null);
  const [enCurs, inicia] = useTransition();

  const resum = () => ({ punts_forts: puntsForts, a_millorar: aMillorar, propostes, ia_resum: iaResum });
  const llista = (xs: string[]) => xs.map((x) => `- ${x}`).join("\n");

  function proposa() {
    setError(null);
    inicia(async () => {
      const r = await proposaResumAccio(peticioId);
      if (!r.ok) { setError(clauError(r.error)); return; }
      setPuntsForts(llista(r.proposta.punts_forts));
      setAMillorar(llista(r.proposta.a_millorar));
      setPropostes(llista(r.proposta.propostes));
      setIaResum(true);
      setIaDemo(r.demo);
    });
  }

  function desa() {
    setError(null);
    inicia(async () => {
      const r = await desaInformeAccio(peticioId, resum());
      if (!r.ok) { setError(clauError(r.error)); return; }
      setDesat(r.url);
      window.scrollTo({ top: 0 });
    });
  }

  function baixa() {
    setError(null);
    inicia(async () => {
      const r = await baixaInformeAccio(peticioId, resum());
      if (!r.ok) { setError(clauError(r.error)); return; }
      const bytes = Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = r.nom;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    });
  }

  if (desat) {
    return (
      <section className="targeta pila">
        <p className="avis avis--verd"><Icona nom="check_circle" /><span>{t("infeq.desat")}</span></p>
        <div className="accions">
          <a href={desat} target="_blank" rel="noopener noreferrer" className="boto boto--contorn"><Icona nom="open_in_new" />{t("infeq.obre")}</a>
          <Link href={`/tutor/tutoria#grup-${grupId}`} className="boto boto--ple">{t("infeq.torna")}</Link>
        </div>
      </section>
    );
  }

  const camp = (id: string, etiqueta: Clau, valor: string, canvia: (v: string) => void) => (
    <div className="camp">
      <label htmlFor={id}>{t(etiqueta)}</label>
      <textarea id={id} className="entrada" rows={4} maxLength={LIMITS_INFORME.resum} value={valor} onChange={(e) => canvia(e.target.value)} />
    </div>
  );

  return (
    <section className="targeta pila">
      <h2>{t("infeq.resum.titol")}</h2>
      <p className="suau">{t("infeq.resum.text")}</p>
      <div className="fila">
        <button type="button" className="boto boto--tonal" onClick={proposa} disabled={enCurs || !haRespostes}>
          <Icona nom="wand_stars" />{enCurs ? t("acta.revisio.treballant") : t("infeq.resum.ia")}
        </button>
        {!haRespostes ? <span className="suau petit">{t("infeq.error.sense_respostes")}</span> : null}
      </div>
      {iaResum ? <p className="avis"><Icona nom="fact_check" /><span><strong>{t("infeq.resum.decideix")}</strong> {iaDemo ? t("acta.ia.demo") : t("infeq.resum.ia_feta")}</span></p> : null}
      {camp("punts_forts", "infeq.resum.punts_forts", puntsForts, setPuntsForts)}
      {camp("a_millorar", "infeq.resum.a_millorar", aMillorar, setAMillorar)}
      {camp("propostes", "infeq.resum.propostes", propostes, setPropostes)}
      <p className="avis"><Icona nom="shield_person" /><span>{t("infeq.resum.privacitat")}</span></p>

      {drive === "sense_compte" ? <p className="avis avis--ambre"><Icona nom="info" /><span>{t("entrevista.drive.sense_compte")}</span></p> : null}
      {drive === "sense_carpeta" ? <p className="avis avis--ambre"><Icona nom="info" /><span>{t("entrevista.drive.sense_carpeta")}</span></p> : null}
      {error ? <p className="avis avis--ambre" role="alert"><Icona nom="info" /><span>{t(error)}</span></p> : null}
      <p className="camp__ajuda">{t("infeq.desa.ajuda")}</p>
      <div className="accions">
        <button type="button" className="boto boto--contorn" onClick={baixa} disabled={enCurs}><Icona nom="download" />{t("acta.desa.word")}</button>
        <button type="button" className="boto boto--ple" onClick={desa} disabled={enCurs || drive !== "ok" || esDemo}><Icona nom="upload_file" />{enCurs ? t("comu.desant") : t("infeq.desa")}</button>
      </div>
    </section>
  );
}
