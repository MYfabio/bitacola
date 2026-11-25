"use client";
import { useEffect, useRef, useState } from "react";
import { Icona, type NomIcona } from "./Icona";

/**
 * Flux interactiu de la portada: es tria un procés i es veu, pas a pas, qui hi
 * intervé (una persona, la IA o un sistema) i quines dades viatgen. Com un
 * flux d'automatització: nodes units per un fil i un botó per executar-lo.
 *
 * Els textos venen ja traduïts de la pàgina. S'executa sol un cop quan entra a
 * la pantalla (si la persona no ha demanat menys moviment) i qualsevol clic
 * l'atura.
 */

export type TipusPas = "p" | "ia" | "g";

export interface PasFlux {
  tipus: TipusPas;
  icona: NomIcona;
  etiqueta: string;
  que: string;
  dades: string;
}

export interface Flux {
  nom: string;
  passos: PasFlux[];
}

export interface TextosFlux {
  tria: string;
  executa: string;
  para: string;
  /** Amb els marcadors {n} i {total}. */
  pas: string;
  tipus: Record<TipusPas, string>;
  llegenda: Record<TipusPas, string>;
}

const RITME_MS = 1700;
const TIPUS: TipusPas[] = ["p", "ia", "g"];

export function FluxPortada({ fluxos, textos }: { fluxos: Flux[]; textos: TextosFlux }) {
  const [quin, setQuin] = useState(0);
  const [pas, setPas] = useState(0);
  const [corre, setCorre] = useState(false);
  /** El pas del qual surt el punt que viatja pel fil (només mentre s'executa). */
  const [viatja, setViatja] = useState<number | null>(null);
  const arrel = useRef<HTMLDivElement>(null);
  const passos = fluxos[quin]!.passos;
  const actual = passos[pas]!;

  // Mentre s'executa, avança un pas cada cert temps i s'atura a l'últim.
  useEffect(() => {
    if (!corre) return;
    const id = setTimeout(() => {
      const seguent = pas + 1;
      setViatja(pas);
      setPas(seguent);
      if (seguent >= passos.length - 1) setCorre(false);
    }, RITME_MS);
    return () => clearTimeout(id);
  }, [corre, pas, passos.length]);

  // La primera vegada que es veu, s'executa sol.
  useEffect(() => {
    const el = arrel.current;
    if (!el || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observador = new IntersectionObserver((entrades) => {
      if (!entrades.some((e) => e.isIntersecting)) return;
      observador.disconnect();
      setCorre(true);
    }, { threshold: 0.6 });
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  function vesA(i: number) {
    setCorre(false);
    setViatja(null);
    setPas(i);
  }

  function tria(i: number) {
    setQuin(i);
    vesA(0);
  }

  function executa() {
    if (corre) {
      setCorre(false);
      return;
    }
    setViatja(null);
    setPas(0);
    setCorre(true);
  }

  return (
    <div className="flux" ref={arrel}>
      <div className="flux__barra">
        <div className="flux__tria" role="group" aria-label={textos.tria}>
          {fluxos.map((f, i) => (
            <button key={f.nom} type="button" className="flux__pindola" aria-pressed={i === quin} onClick={() => tria(i)}>{f.nom}</button>
          ))}
        </div>
        <button type="button" className="boto boto--tonal" onClick={executa}>
          <Icona nom={corre ? "stop" : "play_arrow"} />{corre ? textos.para : textos.executa}
        </button>
      </div>

      <ol className="flux__fila">
        {passos.map((p, i) => (
          <li key={`${quin}-${i}`} className={`flux__pas flux__pas--${p.tipus}${i === pas ? " es-actiu" : ""}${i < pas ? " es-fet" : ""}${viatja === i ? " hi-viatja" : ""}`}>
            <button type="button" onClick={() => vesA(i)} aria-current={i === pas ? "step" : undefined}>
              <span className="flux__node"><Icona nom={p.icona} /></span>
              <span className="flux__etiqueta">{p.etiqueta}</span>
            </button>
          </li>
        ))}
      </ol>

      <div className="flux__detall" aria-live="polite">
        <p className="flux__cap">
          <span className={`flux__tipus flux__tipus--${actual.tipus}`}>{textos.tipus[actual.tipus]}</span>
          <strong>{actual.etiqueta}</strong>
          <span className="flux__compte">{textos.pas.replace("{n}", String(pas + 1)).replace("{total}", String(passos.length))}</span>
        </p>
        <p className="gran">{actual.que}</p>
        <p className="suau"><Icona nom="sync" mida="petita" /> {actual.dades}</p>
      </div>

      <ul className="flux__llegenda">
        {TIPUS.map((t) => (
          <li key={t}><span className={`flux__tipus flux__tipus--${t}`}>{textos.tipus[t]}</span> {textos.llegenda[t]}</li>
        ))}
      </ul>
    </div>
  );
}
