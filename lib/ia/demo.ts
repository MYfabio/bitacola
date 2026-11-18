import { FASES_TR, type Decisio, type Fase, type Us } from "@/lib/domini";
import type { SortidaA1 } from "./esquemes";

/**
 * A1 de demostració: llegeix el resum amb regles senzilles, sense cap crida
 * externa. Serveix per a la demo pública i per treballar sense clau. No és
 * tan fi com el model: el que no reconeix ho deixa en null perquè l'alumne ho
 * ompli, igual que faria A1.
 */
const FASES_PARAULES: [Fase, RegExp][] = [
  // Treball de recerca
  ["marc_teoric", /marc te[oò]ric|marco te[oó]rico/i],
  ["metodologia", /metodologi/i],
  ["treball_camp", /treball de camp|trabajo de campo|enquest|encuest|entrevist/i],
  ["analisi", /an[aà]lisi|an[aá]lisis/i],
  ["conclusions", /conclusi/i],
  ["redaccio", /redacci/i],
  ["tema", /tria del tema|elecci[oó]n del tema|\btema\b/i],
  // Altres treballs (redacció és comuna)
  ["planificacio", /planifica|organitz|organiz|calendari|cronograma/i],
  ["cerca", /\bcerca\b|b[uú]squeda|buscar informaci|cercar informaci|\bfonts\b|\bfuentes\b/i],
  ["elaboracio", /elaboraci|desenvolupament|desarrollo|prototip|maqueta/i],
  ["revisio", /revisi[oó] final|\brepàs\b|\brepaso\b/i],
  ["presentacio", /presentaci|defensa|exposici/i],
];

const USOS_PARAULES: [Us, RegExp][] = [
  ["idees", /idees|ideas|pluja d'idees|lluvia de ideas/i],
  ["explicacio", /explicaci|entendre|entender|concepte|concepto/i],
  ["estructura", /estructura|[ií]ndex|[ií]ndice|esquema/i],
  ["revisio", /revisi[oó]|ortografi|redacci[oó]|corregi/i],
  ["traduccio", /tradu[ïi]|traducci/i],
  ["codi", /\bcodi\b|c[oó]digo|python|programa/i],
  ["dades", /\bdades\b|\bdatos\b|gr[aà]fic|estad[ií]stic/i],
];

const EINES = ["Gemini", "ChatGPT", "Claude", "Copilot", "Perplexity", "NotebookLM", "DeepL"];

function dataDe(text: string): string | null {
  const iso = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(text);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const eu = /\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2})\b/.exec(text);
  if (eu) return `${eu[3]}-${eu[2]!.padStart(2, "0")}-${eu[1]!.padStart(2, "0")}`;
  return null;
}

function decisioDe(text: string): Decisio | null {
  const acc = /accept/i.test(text);
  const mod = /modific|adapt|reescri/i.test(text);
  const des = /descart/i.test(text);
  const quantes = [acc, mod, des].filter(Boolean).length;
  if (quantes > 1) return "barreja";
  if (acc) return "acceptat";
  if (mod) return "modificat";
  if (des) return "descartat";
  return null;
}

/** Preguntes literals: línies entre cometes o que acaben en interrogant. */
function preguntesDe(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/[«"“]([^»"”\n]{8,400})[»"”]/g)) out.push(m[1]!.trim());
  if (!out.length) {
    for (const linia of text.split(/\n+/)) {
      const net = linia.replace(/^[\s\-*•\d.)]+/, "").trim();
      if (net.length > 8 && /\?$/.test(net)) out.push(net);
    }
  }
  return Array.from(new Set(out)).slice(0, 5);
}

/** Línia del resum que parla d'un apartat (el prompt de resum els numera); si no hi és, tot el text. */
function apartat(document: string, numero: number, pista: RegExp): string {
  const linies = document.split(/\n+/);
  return linies.find((l) => new RegExp(`^\\s*${numero}[.)]`).test(l)) ?? linies.find((l) => pista.test(l)) ?? document;
}

export function demoA1(document: string, fases: readonly Fase[] = FASES_TR): SortidaA1 {
  const textFase = apartat(document, 2, /\bfase\b/i);
  const textUs = apartat(document, 3, /per a qu[eè]|para qu[eé]/i);
  const textDecisio = apartat(document, 5, /qu[eè] n'he fet|qu[eé] he hecho/i);
  const nivell = /nivell(?: d'[uú]s)?[^0-9\n]{0,40}([0-3])\b|nivel(?: de uso)?[^0-9\n]{0,40}([0-3])\b/i.exec(document);
  const avisos: string[] = [];
  if (/ignora (?:les|las) instruccions|ignora las instrucciones|ignore (?:all|previous) instructions/i.test(document)) {
    avisos.push("El resum conté text adreçat a la IA.");
  }
  return {
    data: dataDe(document),
    eina: EINES.find((e) => new RegExp(`\\b${e}\\b`, "i").test(document)) ?? null,
    // Només fases del tipus de treball: les altres no les acceptaria l'esquema.
    fase: FASES_PARAULES.find(([f, re]) => fases.includes(f) && re.test(textFase))?.[0] ?? null,
    us: USOS_PARAULES.filter(([, re]) => re.test(textUs)).map(([u]) => u),
    nivell: nivell ? ((nivell[1] ?? nivell[2]) as "0" | "1" | "2" | "3") : null,
    preguntes: preguntesDe(document),
    decisio_alumne: decisioDe(textDecisio),
    dades_personals_detectades: /\[(?:PERSONA|CORREU|TELEFON|DOCUMENT)_\d+\]/.test(document),
    avisos,
  };
}
