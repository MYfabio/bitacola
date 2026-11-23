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

// ─── Informes de l'equip docent (demostració) ────────────────────────────

/**
 * Resum de demostració: llegeix les línies «Matèria: … | Treball a classe: … |
 * Observacions: …» i agrupa per matèria el que va bé i el que cal millorar.
 * Sense cap crida externa.
 */
export function demoInformeFamilia(document: string): { punts_forts: string[]; a_millorar: string[]; propostes: string[] } {
  const fortes = new Map<string, string[]>();
  const millora = new Map<string, string[]>();
  const afegeix = (m: Map<string, string[]>, clau: string, materia: string) => m.set(clau, [...(m.get(clau) ?? []), materia]);
  const BE = /molt bé|^bé$|muy bien|^bien$|sempre|siempre|excel|notable|participa|pregunta|treballador|trabajador|bona actitud|buena actitud|autonomia|autonomía|ha millorat|ha mejorado/i;
  const MALAMENT = /irregular|insuficient|^mai$|^nunca$|a vegades|a veces|no assolit|no alcanzado|es distreu|se distrae|parla|habla|material|exàmens|exámenes|lliura|entrega|falta|conducta|reforç|refuerzo/i;
  for (const linia of document.split("\n")) {
    const parts = linia.split("|").map((p) => p.trim());
    const materia = parts[0]?.split(":").slice(1).join(":").trim();
    if (!materia) continue;
    for (const part of parts.slice(1)) {
      const [etiqueta, ...resta] = part.split(":");
      const valors = resta.join(":").split(";").map((v) => v.trim()).filter(Boolean);
      // La nota lliure del docent no es classifica: la demo no l'entén.
      if (/^\s*nota\b/i.test(etiqueta ?? "")) continue;
      for (const v of valors) {
        if (MALAMENT.test(v)) afegeix(millora, `${etiqueta!.trim()}: ${v}`, materia);
        else if (BE.test(v)) afegeix(fortes, `${etiqueta!.trim()}: ${v}`, materia);
      }
    }
  }
  const frases = (m: Map<string, string[]>) => [...m.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 5).map(([k, ms]) => `${k} (${ms.join(", ")})`);
  const propostes: string[] = [];
  if (/exàmens|exámenes/i.test(document)) propostes.push("Planificar l'estudi abans dels exàmens.");
  if (/a vegades|a veces|^mai|nunca|lliura|entrega/im.test(document)) propostes.push("Revisar cada dia l'agenda i els deures.");
  if (/material/i.test(document)) propostes.push("Preparar el material la nit abans.");
  if (/falta|retard|tarde/i.test(document)) propostes.push("Parlar de l'assistència i la puntualitat.");
  return { punts_forts: frases(fortes), a_millorar: frases(millora), propostes: propostes.slice(0, 4) };
}

// ─── Actes de reunió (demostració) ───────────────────────────────────────

/**
 * Revisió d'acta de demostració: arranja espais, majúscules d'inici i punts
 * finals. No canvia cap paraula: serveix per veure com funciona la comparació.
 */
export function demoRevisioActa(document: string): { text: string } {
  const linies = document.split("\n").map((l) => {
    let net = l.replace(/[ \t]+/g, " ").replace(/\s+([,.;:])/g, "$1").trim();
    if (!net) return "";
    net = net.replace(/^(\d+[.)]\s*)?(\p{Ll})/u, (_t, n: string | undefined, c: string) => `${n ?? ""}${c.toUpperCase()}`);
    // Un paràgraf llarg sense punt final el porta; els títols curts es queden com són.
    if (net.length > 40 && !/[.!?:…»"”)]$/.test(net)) net += ".";
    return net;
  });
  return { text: linies.join("\n").replace(/\n{3,}/g, "\n\n").trim() };
}

const FRASE_ACORD = /s'acorda|acordem|s'aprova|aprovem|es decideix|decidim|se acuerda|acordamos|se aprueba|se decide|decidimos/i;
const FRASE_TASCA = /s'encarrega|s'encarregarà|caldrà|cal que|ha de |han de |preparar|enviar|se encarga|habrá que|hay que|tiene que|tienen que/i;
const FRASE_INFORMA = /s'informa|informa que|es comunica|se informa|se comunica/i;

/**
 * Propera reunió de demostració: «propera reunió … 12/12» o «12/12/2026», amb
 * l'hora si n'hi ha. L'any, el de la reunió (primera línia del document).
 */
function properaDemo(document: string): { data: string; hora: string | null } | null {
  const any = /^Data d'aquesta reunió: (\d{4})-/.exec(document)?.[1] ?? String(new Date().getFullYear());
  const m = /(?:propera reuni[oó]|pr[oó]xima reuni[oó]n)[^\n]*?\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?(?:[^\n\d]*?(\d{1,2})[:.h](\d{2}))?/i.exec(document);
  if (!m) return null;
  const data = `${m[3] ?? any}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return { data, hora: m[4] ? `${m[4].padStart(2, "0")}:${m[5]}` : null };
}

/** Resum de demostració: frases que parlen d'acords, encàrrecs i informacions. Sense noms (fora marcadors). */
export function demoResumActa(document: string): { resum_executiu: string; temes_principals: string[]; acords: { text: string; tipus: "acord" | "tasca" | "informatiu" }[]; tasques_pendents: string[]; propera_reunio: { data: string; hora: string | null } | null } {
  const propera_reunio = properaDemo(document);
  const doc = document.replace(/^Data d'aquesta reunió: [^\n]*\n*/, "");
  const net = (s: string) => s.replace(/\[(?:PERSONA|CORREU|TELEFON|DOCUMENT)_\d+\]/g, "una persona").replace(/\s+/g, " ").trim();
  const temes = doc.split("\n").map((l) => /^\s*\d+[.)]\s*(.{3,120})$/.exec(l)?.[1]?.trim()).filter((x): x is string => Boolean(x)).slice(0, 8);
  const frases = doc.replace(/^\s*\d+[.)][^\n]*$/gm, " ").split(/(?<=[.!?])\s+|\n+/).map(net).filter((f) => f.length > 15);
  const acords: { text: string; tipus: "acord" | "tasca" | "informatiu" }[] = [];
  const tasques: string[] = [];
  for (const f of frases) {
    if (FRASE_ACORD.test(f)) acords.push({ text: f, tipus: "acord" });
    else if (FRASE_TASCA.test(f)) { acords.push({ text: f, tipus: "tasca" }); tasques.push(f); }
    else if (FRASE_INFORMA.test(f)) acords.push({ text: f, tipus: "informatiu" });
  }
  return {
    resum_executiu: frases.slice(0, 2).join(" ").slice(0, 400),
    temes_principals: temes,
    acords: acords.slice(0, 12),
    tasques_pendents: tasques.slice(0, 8),
    propera_reunio,
  };
}
