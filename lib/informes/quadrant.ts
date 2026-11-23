/**
 * Lectura del quadrant del centre: l'Excel que diu quin docent fa cada matèria
 * a cada grup. Està fet per a persones, no per a màquines, i Bitàcola el llegeix
 * tal com és:
 *
 *  - una pestanya per nivell (1ESO, 2ESO, 1BATX…); les de tutories i caps de
 *    departament no es llegeixen;
 *  - a cada pestanya, els grups van en blocs de columnes: el nom del grup a dalt
 *    i, a sota, «MATÈRIA … PROF. … H»;
 *  - els docents hi surten abreujats («M.Garriga», «C.M.Ferrater»), de vegades
 *    més d'un amb «/» (desdoblaments, optatives).
 *
 * Sense dependències de servidor: rep els bytes i en treu les files. Qui és cada
 * docent ho decideix aparellaNom, amb la llista del professorat de Bitàcola.
 */
import type ExcelJS from "exceljs";
import { obreLlibre, textCela } from "@/lib/usuaris/full";
import { clauText } from "./domini";

export interface FilaQuadrant {
  grup: string;
  materia: string;
  /** Tal com surt al quadrant. */
  nom: string;
  /** clauText(nom): és el que es compara i es recorda. */
  clau: string;
  optativa: boolean;
  ordre: number;
}

export interface Quadrant {
  /** En l'ordre del fitxer. */
  grups: string[];
  files: FilaQuadrant[];
}

const MAX_FILES = 400;
const MAX_COLUMNES = 120;

/** Pestanyes que no són de grups (tutories, caps de departament…). */
function esPestanyaDeGrups(nom: string): boolean {
  const c = clauText(nom);
  return !/(tutori|caps|dept|departament|resum|index)/.test(c);
}

/** Un nom de grup porta un número de curs («1ESOA», «1BATX Tecnològic - 1BTA»); un títol com «QUADRANT ESO», no. */
function semblaGrup(text: string): boolean {
  return /\d/.test(text) && text.length <= 80 && !/quadrant/i.test(text);
}

/** «Tecnologia - pràctica» és la mateixa matèria que «Tecnologia», amb el mateix docent. */
export function netejaMateria(text: string): string {
  return text
    .replace(/\s*-\s*pr[àa]ctic\w*\.?$/i, "")
    .replace(/^pr[àa]ctiques\s+(de\s+)?/i, "")
    .replace(/\s*\(\s*anual\s*\)$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

/** Files que no són matèries: la tutoria, el total d'alumnes o d'hores, l'aula, les franges horàries… */
function esFilaDeServei(clau: string): boolean {
  return /^(tutoria|totalalumnes|totalhores|aula|total|modalitat|alternatives|fr\d)/.test(clau) || !/[a-z]/.test(clau);
}

/** Capçaleres de secció que marquen que el que ve a sota són optatives. */
function esCapcaleraOptatives(clau: string): boolean {
  return /^(optativ|itinerari|fr\d)/.test(clau);
}

/** Els docents d'una cel·la: «P.Rov./M.Bosch/R.Tor.» → tres noms. */
export function partsDocents(text: string): string[] {
  return text
    .split("/")
    .map((x) => x.replace(/\s+/g, " ").trim())
    .filter((x) => /[A-Za-zÀ-ÿ]/.test(x) && x.length <= 40 && !/^total\b|hores$/i.test(x));
}

function text(full: ExcelJS.Worksheet, fila: number, col: number): string {
  if (fila < 1 || col < 1) return "";
  const cela = full.getRow(fila).getCell(col);
  const v = cela.value as unknown;
  // Text enriquit o fórmula: el que es veu.
  if (v && typeof v === "object") {
    if ("richText" in v && Array.isArray((v as { richText: unknown[] }).richText)) {
      return (v as { richText: { text?: string }[] }).richText.map((r) => r.text ?? "").join("").replace(/\s+/g, " ").trim();
    }
    if ("result" in v) return String((v as { result: unknown }).result ?? "").replace(/\s+/g, " ").trim();
  }
  const t = textCela(cela);
  return t === "[object Object]" ? "" : t;
}

interface Bloc {
  fila: number;
  colMateria: number;
  colProf: number;
  grup: string;
}

/** Busca els blocs «MATÈRIA … PROF.» d'una pestanya i el nom del grup de cadascun. */
function blocs(full: ExcelJS.Worksheet): Bloc[] {
  const out: Bloc[] = [];
  const files = Math.min(full.rowCount, MAX_FILES);
  const columnes = Math.min(full.columnCount, MAX_COLUMNES);
  for (let f = 1; f <= files; f++) {
    for (let c = 1; c <= columnes; c++) {
      if (clauText(text(full, f, c)) !== "materia") continue;
      let colProf = 0;
      for (let d = c + 1; d <= Math.min(c + 4, columnes); d++) {
        if (clauText(text(full, f, d)).startsWith("prof")) { colProf = d; break; }
      }
      if (!colProf) continue;
      // El nom del grup és a la fila de sobre. Si la cel·la és buida (un nom que
      // ocupa dos blocs, com un batxillerat amb dues modalitats), el de l'esquerra.
      let grup = "";
      for (let e = c; e >= Math.max(1, c - 12) && !grup; e--) {
        const candidat = text(full, f - 1, e).replace(/\s+/g, " ").trim();
        if (candidat) grup = candidat;
      }
      if (semblaGrup(grup)) out.push({ fila: f, colMateria: c, colProf, grup: grup.slice(0, 80) });
    }
  }
  return out;
}

export async function llegeixQuadrant(bytes: Uint8Array): Promise<Quadrant> {
  const llibre = await obreLlibre(bytes);
  const grups: string[] = [];
  const files: FilaQuadrant[] = [];
  const vistes = new Set<string>();
  let ordre = 0;

  for (const full of llibre.worksheets) {
    if (!esPestanyaDeGrups(full.name)) continue;
    const ultimaFila = Math.min(full.rowCount, MAX_FILES);
    for (const b of blocs(full)) {
      if (!grups.includes(b.grup)) grups.push(b.grup);
      let optativa = false;
      let buides = 0;
      for (let f = b.fila + 1; f <= ultimaFila; f++) {
        const materiaCrua = text(full, f, b.colMateria);
        const clau = clauText(materiaCrua);
        if (clau === "materia") break; // comença un altre bloc a sota
        if (!clau) {
          if (++buides > 8) break;
          continue;
        }
        buides = 0;
        if (esCapcaleraOptatives(clau)) {
          // «Optatives», «ITINERARI 1…»: a partir d'aquí, optatives. Les franges (FR1…) són horaris.
          optativa = true;
          continue;
        }
        if (esFilaDeServei(clau)) continue;
        const profCru = text(full, f, b.colProf);
        // Un títol de secció que ocupa tota la fila es llegeix igual a les dues columnes.
        if (clauText(profCru) === clau) continue;
        const docents = partsDocents(profCru);
        if (docents.length === 0) continue;
        const materia = netejaMateria(materiaCrua);
        if (!materia) continue;
        // «Química/Dibuix Tècnic» amb «S.Duran/P.Esteve»: cada matèria amb el seu docent.
        const materies = materia.split("/").map((m) => m.trim()).filter(Boolean);
        const parelles: [string, string][] = materies.length > 1 && materies.length === docents.length
          ? docents.map((d, i) => [materies[i]!, d])
          : docents.map((d) => [materia, d]);
        for (const [m, nom] of parelles) {
          const clauNom = clauText(nom);
          if (!clauNom) continue;
          const id = `${b.grup}|${clauText(m)}|${clauNom}`;
          if (vistes.has(id)) continue;
          vistes.add(id);
          files.push({ grup: b.grup, materia: m, nom, clau: clauNom, optativa, ordre: ordre++ });
        }
      }
    }
  }
  return { grups, files };
}

// ─── Qui és cada docent ──────────────────────────────────────────────────

export interface DocentConegut {
  id: number;
  nom: string;
  correu: string;
}

const PARTICULES = new Set(["de", "del", "dels", "la", "les", "el", "i", "y", "d", "l"]);

function paraules(s: string): string[] {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
}

/** «Garriga Puig, Marta» → «Marta Garriga Puig». */
function nomEnOrdre(nom: string): string {
  const i = nom.indexOf(",");
  return i > 0 ? `${nom.slice(i + 1)} ${nom.slice(0, i)}` : nom;
}

/**
 * Qui és «M.Garriga»: el docent de Bitàcola el nom del qual comença per M i té
 * Garriga entre els cognoms. Si n'hi ha més d'un (o cap), null: ho resol la
 * coordinació una vegada i Bitàcola ho recorda.
 */
export function aparellaNom(nomQuadrant: string, docents: DocentConegut[]): number | null {
  const net = nomQuadrant.trim();
  const trossos = net.split(".").map((x) => x.trim()).filter(Boolean);
  if (trossos.length < 2) return null;
  // «P.Rov.» o «R.Torr.»: el cognom està escurçat.
  const escurcat = /\.\s*$/.test(net);
  const cognom = paraules(trossos[trossos.length - 1]!).filter((p) => !PARTICULES.has(p));
  // «JM.Bonastre» o «C.M.Ferrater»: dues inicials.
  const inicials = trossos.slice(0, -1).flatMap((x) => paraules(x).join("").split("")).filter(Boolean);
  if (cognom.length === 0 || inicials.length === 0) return null;

  const encaixa = (d: DocentConegut, quantesInicials: number) => {
    const ps = paraules(nomEnOrdre(d.nom));
    if (ps.length < 2) return false;
    const cognomsDocent = ps.slice(1);
    const cognomOk = cognom.every((c) => cognomsDocent.some((p) => p === c || ((escurcat || c.length <= 3) && p.startsWith(c))));
    if (!cognomOk) return false;
    return inicials.slice(0, quantesInicials).every((ini, i) => (ps[i] ?? "").startsWith(ini));
  };
  const candidats = docents.filter((d) => encaixa(d, 1));
  if (candidats.length === 1) return candidats[0]!.id;
  if (candidats.length > 1 && inicials.length > 1) {
    const fins = candidats.filter((d) => encaixa(d, 2));
    if (fins.length === 1) return fins[0]!.id;
  }
  return null;
}

/**
 * El grup del quadrant que sembla el grup de tutoria («4t ESO C» ↔ «4ESOC»).
 * Només una suggerència: el tutor el confirma.
 */
export function suggereixGrup(nomTutoria: string, grups: string[]): string | null {
  const signatura = (s: string) => {
    const n = s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
    const eso = /(\d)\s*(?:R|N|T|RT|º|ª|O)?\.?\s*(?:D'|DE\s+)?ESO\W*([A-F])\b/.exec(n) ?? /(\d)ESO([A-F])\b/.exec(n);
    if (eso) return `${eso[1]}eso${eso[2]}`;
    return clauText(s);
  };
  const objectiu = signatura(nomTutoria);
  return grups.find((g) => signatura(g) === objectiu) ?? null;
}
