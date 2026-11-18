import { paraulesSetmana, senseActivitat, type FilaPanell } from "@/lib/db/panell";
import type { EstatTreball, Fase, TipusTreball } from "@/lib/domini";

/** Fila del panell preparada per pintar (i per passar a un component client). */
export interface FilaVista {
  id: number;
  nom: string;
  titol: string;
  tutor: string | null;
  grup: string | null;
  tipus: TipusTreball;
  fase: Fase;
  estat: EstatTreball;
  darreraActivitat: string | null;
  paraules: number | null;
  paraulesSetmana: number | null;
  sessions: number;
  sessionsSetmana: number;
  nivellMaxim: number | null;
  lliuratA: string | null;
  declaracioSignada: boolean;
  senseActivitat: boolean;
}

export function aFilaVista(f: FilaPanell, ara: Date = new Date()): FilaVista {
  return {
    id: f.treball_id, nom: f.alumne_nom, titol: f.titol, tutor: f.tutor_nom, grup: f.grup_nom, tipus: f.tipus, fase: f.fase, estat: f.estat,
    darreraActivitat: f.darrera_activitat, paraules: f.paraules, paraulesSetmana: paraulesSetmana(f),
    sessions: f.sessions, sessionsSetmana: f.sessions_setmana, nivellMaxim: f.nivell_maxim,
    lliuratA: f.lliurat_a, declaracioSignada: f.declaracio_signada_a !== null, senseActivitat: senseActivitat(f, ara),
  };
}
