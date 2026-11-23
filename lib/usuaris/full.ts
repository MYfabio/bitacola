/**
 * Lectura de la fulla d'usuaris del centre (un Excel o una fulla de Google
 * exportada a Excel). Sense dependències de servidor: rep els bytes i en treu
 * les files del professorat i de l'alumnat, tal com són. Què se'n fa (qui
 * entra, amb quins rols) ho decideix lib/usuaris/pla.ts.
 *
 * La fulla és per a persones, no per a màquines: les capçaleres s'accepten en
 * català o castellà, amb accents o sense, i «Sí» es pot escriure de diverses
 * maneres (o ser una casella marcada).
 */
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { normalitzaCorreu } from "@/lib/domini";

export interface FilaProfessorat {
  /** Número de fila a la fulla, per poder dir on és cada avís. */
  fila: number;
  /** Normalitzat. Buit si la fila no en té. */
  correu: string;
  nom: string;
  departament: string;
  tutor: boolean;
  cap: boolean;
  coordinacio: boolean;
  direccio: boolean;
  admin: boolean;
}

export interface FilaAlumne {
  fila: number;
  correu: string;
  nom: string;
  grup: string;
}

export interface FullUsuaris {
  professorat: FilaProfessorat[];
  alumnat: FilaAlumne[];
}

export class ErrorFull extends Error {
  constructor(public codi: "format" | "sense_professorat" | "sense_columnes" | "massa_files") {
    super(`FULL_${codi.toUpperCase()}`);
  }
}

/** Mida màxima que es llegeix (una fulla de professorat i alumnat d'un centre en fa ben poc). */
export const MIDA_MAXIMA = 10 * 1024 * 1024;
const FILES_MAXIMES = 5000;

/** Text comparable: minúscules, sense accents ni signes. «Tutor/a» → «tutora». */
export function clau(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

const PESTANYES = {
  professorat: ["professorat", "profesorado", "docents", "docentes"],
  alumnat: ["alumnat", "alumnado", "alumnes", "alumnos"],
};

const COLUMNES_PROFESSORAT = {
  correu: ["correu", "correo", "email", "mail", "correuelectronic", "correoelectronico"],
  nom: ["nom", "nombre", "nomcomplet", "nombrecompleto"],
  departament: ["departament", "departamento"],
  tutor: ["tutora", "tutor", "tutoradegrup", "tutordegrup", "tutordegrupo"],
  cap: ["capdedepartament", "capdepartament", "jefededepartamento", "jefedepartamento", "cap"],
  coordinacio: ["coordinacio", "coordinacion"],
  direccio: ["direccio", "direccion"],
  admin: ["adminbitacola", "admin", "administradorbitacola"],
} as const;

const COLUMNES_ALUMNAT = {
  correu: COLUMNES_PROFESSORAT.correu,
  nom: COLUMNES_PROFESSORAT.nom,
  grup: ["grup", "grupo", "classe", "clase", "curs", "curso"],
} as const;

const SI = new Set(["si", "s", "x", "yes", "y", "1", "true", "cert", "verdadero", "vertader"]);

/** «Sí», «si», «x», una casella marcada… Qualsevol altra cosa (o buit) és que no. */
export function esSi(valor: unknown): boolean {
  if (valor === true) return true;
  if (typeof valor === "number") return valor === 1;
  if (typeof valor !== "string") return false;
  const net = valor.trim();
  if (net === "✓" || net === "✔") return true;
  return SI.has(clau(net));
}

/**
 * L'identificador d'un fitxer del Drive a partir de l'enllaç que s'enganxa
 * (docs.google.com/spreadsheets/d/…, drive.google.com/file/d/…, ?id=…) o de
 * l'identificador sol. null si no ho sembla.
 */
export function idFullDeEnllac(text: string): string | null {
  const net = text.trim();
  const d = net.match(/\/d\/([A-Za-z0-9_-]{20,})/);
  if (d) return d[1]!;
  const q = net.match(/[?&]id=([A-Za-z0-9_-]{20,})/);
  if (q) return q[1]!;
  return /^[A-Za-z0-9_-]{20,}$/.test(net) ? net : null;
}

export function urlFull(id: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit`;
}

/** Text que es veu a la cel·la (també si és un enllaç, text enriquit o una fórmula). */
export function textCela(cela: ExcelJS.Cell): string {
  const v = cela.value;
  if (v === null || v === undefined) return "";
  if (typeof v === "object" && "hyperlink" in v) return String((v as { text?: unknown }).text ?? (v as { hyperlink: string }).hyperlink).trim();
  return (cela.text ?? "").replace(/\s+/g, " ").trim();
}

function valorCela(cela: ExcelJS.Cell): unknown {
  const v = cela.value;
  if (v && typeof v === "object" && "result" in v) return (v as { result: unknown }).result;
  if (v && typeof v === "object" && "richText" in v) return textCela(cela);
  return v;
}

function pestanya(llibre: ExcelJS.Workbook, noms: readonly string[]): ExcelJS.Worksheet | undefined {
  return llibre.worksheets.find((w) => noms.includes(clau(w.name)));
}

type Mapa<K extends string> = Partial<Record<K, number>>;

/** Busca la fila de capçaleres (una de les cinc primeres que tingui «Correu») i en treu les columnes. */
function capcaleres<K extends string>(full: ExcelJS.Worksheet, columnes: Record<K, readonly string[]>): { fila: number; mapa: Mapa<K> } | null {
  for (let f = 1; f <= Math.min(5, full.rowCount); f++) {
    const fila = full.getRow(f);
    const mapa: Mapa<K> = {};
    fila.eachCell((cela, col) => {
      const c = clau(textCela(cela));
      if (!c) return;
      for (const [camp, alies] of Object.entries(columnes) as [K, readonly string[]][]) {
        if (mapa[camp] === undefined && alies.includes(c)) mapa[camp] = col;
      }
    });
    if (mapa["correu" as K] !== undefined) return { fila: f, mapa };
  }
  return null;
}

function* files<K extends string>(full: ExcelJS.Worksheet, inici: number, mapa: Mapa<K>): Generator<{ fila: number; text: (k: K) => string; valor: (k: K) => unknown }> {
  if (full.rowCount - inici > FILES_MAXIMES) throw new ErrorFull("massa_files");
  for (let f = inici + 1; f <= full.rowCount; f++) {
    const fila = full.getRow(f);
    const cela = (k: K) => (mapa[k] !== undefined ? fila.getCell(mapa[k]!) : null);
    const text = (k: K) => { const c = cela(k); return c ? textCela(c) : ""; };
    const valor = (k: K) => { const c = cela(k); return c ? valorCela(c) : null; };
    yield { fila: f, text, valor };
  }
}

/**
 * El mateix Excel sense els comentaris de les cel·les. Alguns programes els
 * desen d'una manera que la llibreria no entén (i fa caure tota la lectura);
 * per llegir usuaris no calen.
 */
async function senseComentaris(bytes: Uint8Array): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(bytes);
  const fitxers = Object.keys(zip.files);
  for (const nom of fitxers.filter((n) => /^xl\/worksheets\/_rels\/[^/]+\.rels$/.test(n))) {
    const xml = await zip.file(nom)!.async("string");
    zip.file(nom, xml.replace(/<Relationship\b[^>]*\/relationships\/(?:comments|vmlDrawing)"[^>]*\/>/g, ""));
  }
  for (const nom of fitxers.filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n))) {
    const xml = await zip.file(nom)!.async("string");
    zip.file(nom, xml.replace(/<legacyDrawing\b[^>]*\/>/g, ""));
  }
  return zip.generateAsync({ type: "uint8array" });
}

/** Obre un Excel (també el quadrant de l'equip docent). Si no s'entén, ErrorFull("format"). */
export async function obreLlibre(bytes: Uint8Array): Promise<ExcelJS.Workbook> {
  const carrega = async (b: Uint8Array) => {
    const llibre = new ExcelJS.Workbook();
    await llibre.xlsx.load(Buffer.from(b) as unknown as ArrayBuffer);
    return llibre;
  };
  try {
    return await carrega(bytes);
  } catch {
    try {
      return await carrega(await senseComentaris(bytes));
    } catch {
      throw new ErrorFull("format");
    }
  }
}

export async function llegeixFull(bytes: Uint8Array): Promise<FullUsuaris> {
  if (bytes.length === 0 || bytes.length > MIDA_MAXIMA) throw new ErrorFull("format");
  const llibre = await obreLlibre(bytes);

  const fullProf = pestanya(llibre, PESTANYES.professorat);
  if (!fullProf) throw new ErrorFull("sense_professorat");
  const capProf = capcaleres(fullProf, COLUMNES_PROFESSORAT);
  if (!capProf || capProf.mapa.nom === undefined) throw new ErrorFull("sense_columnes");

  const professorat: FilaProfessorat[] = [];
  for (const { fila, text, valor } of files(fullProf, capProf.fila, capProf.mapa)) {
    const correu = normalitzaCorreu(text("correu"));
    const nom = text("nom");
    if (!correu && !nom) continue;
    professorat.push({
      fila, correu, nom,
      departament: text("departament"),
      tutor: esSi(valor("tutor")),
      cap: esSi(valor("cap")),
      coordinacio: esSi(valor("coordinacio")),
      direccio: esSi(valor("direccio")),
      admin: esSi(valor("admin")),
    });
  }

  const alumnat: FilaAlumne[] = [];
  const fullAlum = pestanya(llibre, PESTANYES.alumnat);
  const capAlum = fullAlum ? capcaleres(fullAlum, COLUMNES_ALUMNAT) : null;
  if (fullAlum && capAlum) {
    for (const { fila, text } of files(fullAlum, capAlum.fila, capAlum.mapa)) {
      const correu = normalitzaCorreu(text("correu"));
      const nom = text("nom");
      if (!correu && !nom) continue;
      alumnat.push({ fila, correu, nom, grup: text("grup") });
    }
  }
  return { professorat, alumnat };
}
