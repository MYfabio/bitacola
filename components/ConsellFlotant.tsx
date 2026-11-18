"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useT } from "@/lib/i18n/client";
import { Icona } from "./Icona";

const PREFIX = "bitacola.consell.";

/** Ja s'ha tancat: per sempre (localStorage) o en aquesta visita (sessionStorage). */
function jaVist(id: string): boolean {
  try {
    return window.localStorage.getItem(PREFIX + id) === "1" || window.sessionStorage.getItem(PREFIX + id) === "1";
  } catch {
    // Sense emmagatzematge (finestra privada, galetes bloquejades): es mostra cada vegada.
    return false;
  }
}

function desa(id: string, perSempre: boolean): void {
  try {
    (perSempre ? window.localStorage : window.sessionStorage).setItem(PREFIX + id, "1");
  } catch {
    // Res a fer: el consell tornarà a sortir.
  }
}

function escoltaEmmagatzematge(avisa: () => void): () => void {
  window.addEventListener("storage", avisa);
  return () => window.removeEventListener("storage", avisa);
}

/**
 * Consell centrat sobre la pantalla, amb el fons enfosquit perquè es vegi bé.
 * Surt la primera vegada que s'obre la pantalla. «Entès» el tanca per a
 * aquesta visita; amb «No ho tornis a mostrar» marcat ja no surt més en aquest
 * navegador. El botó «Com es fa» de la pàgina el torna a obrir quan es vulgui.
 * El mateix contingut és sempre a /ajuda.
 */
export function ConsellFlotant({ id, titol, passos, ajuda }: { id: string; titol: string; passos: string[]; ajuda?: { href: string; text: string } }) {
  const t = useT();
  const dialeg = useRef<HTMLDialogElement>(null);
  // El servidor no sap què ha vist cada persona: hi pinta el consell tancat i el navegador decideix.
  const vist = useSyncExternalStore(escoltaEmmagatzematge, () => jaVist(id), () => true);
  const [estat, setEstat] = useState<"auto" | "obert" | "tancat">("auto");
  const [noMostrar, setNoMostrar] = useState(false);
  const obert = estat === "obert" || (estat === "auto" && !vist);

  const tanca = useCallback(() => {
    desa(id, noMostrar);
    setEstat("tancat");
  }, [id, noMostrar]);

  // El <dialog> natiu fa de finestra modal: fons enfosquit, focus dins i tecla Escape.
  useEffect(() => {
    const d = dialeg.current;
    if (!d) return;
    if (obert && !d.open) d.showModal();
    if (!obert && d.open) d.close();
  }, [obert]);

  return (
    <>
      <button type="button" className="boto boto--contorn" onClick={() => setEstat("obert")} aria-haspopup="dialog">
        <Icona nom="lightbulb" />{t("consell.com_es_fa")}
      </button>
      <dialog
        ref={dialeg}
        className="consell"
        aria-labelledby={`consell-${id}-titol`}
        onCancel={(e) => { e.preventDefault(); tanca(); }}
        onClick={(e) => { if (e.target === e.currentTarget) tanca(); }}
      >
        <div className="consell__cos">
          <div className="consell__capcalera">
            <span className="consell__icona"><Icona nom="lightbulb" /></span>
            <h2 id={`consell-${id}-titol`} className="creix">{titol}</h2>
            <button type="button" className="boto boto--icona" onClick={tanca} aria-label={t("comu.tanca")}><Icona nom="close" /></button>
          </div>
          <ol className="consell__passos">
            {passos.map((p, i) => <li key={i}>{p}</li>)}
          </ol>
          {ajuda ? <Link href={ajuda.href} className="consell__enllac">{ajuda.text}<Icona nom="arrow_forward" mida="petita" /></Link> : null}
          <div className="consell__peu">
            <label className="casella">
              <input type="checkbox" checked={noMostrar} onChange={(e) => setNoMostrar(e.target.checked)} />
              <span>{t("consell.no_mostrar")}</span>
            </label>
            <button type="button" className="boto boto--ple" onClick={tanca} autoFocus>{t("consell.entes")}</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
