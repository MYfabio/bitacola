import "server-only";
import { AlignmentType, BorderStyle, Document, Footer, HeadingLevel, Packer, PageNumber, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import JSZip from "jszip";
import { ACORDS, CANALS, INTERLOCUTORS, type Acord, type Canal, type Interlocutor, type Motiu } from "@/lib/tutoria/domini";
import { creaT, formatData, type Idioma, type T } from "@/lib/i18n";

/**
 * Registre d'entrevistes FML_02 en Word. Un document per alumne, acumulatiu:
 * la primera entrevista el crea amb la capçalera i cada entrevista nova s'hi
 * afegeix al final, sense tocar el que ja hi ha (també si algú l'ha editat).
 */
export interface DadesCapcaleraFml02 {
  idioma: Idioma;
  centre: string;
  alumne: string;
}

export interface BlocFml02 {
  idioma: Idioma;
  data: string;
  canal: Canal;
  interlocutors: Interlocutor[];
  motius: Motiu[];
  informacio: string;
  acords: Acord[];
  acordsLliures: string;
  grup: string;
  tutor: string;
  iaRedaccio: boolean;
}

const SUAU = "5F6368";
const BLAU = "0B57D0";
const VORA = { style: BorderStyle.SINGLE, size: 4, color: "DADCE0" };
const SENSE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const marca = (si: boolean) => (si ? "☑" : "☐");

function linies(text: string, opcions: { color?: string; size?: number; italics?: boolean } = {}): TextRun[] {
  return text.split("\n").map((l, i) => new TextRun({ text: l, break: i > 0 ? 1 : undefined, ...opcions }));
}

function fila(etiqueta: string, valor: string): TableRow {
  return new TableRow({ children: [
    new TableCell({ width: { size: 26, type: WidthType.PERCENTAGE }, margins: { top: 60, bottom: 60, left: 80, right: 80 },
      children: [new Paragraph({ children: [new TextRun({ text: etiqueta, bold: true, color: SUAU, size: 18 })] })] }),
    new TableCell({ width: { size: 74, type: WidthType.PERCENTAGE }, margins: { top: 60, bottom: 60, left: 80, right: 80 },
      children: [new Paragraph({ children: linies(valor || "—", { size: 20 }) })] }),
  ] });
}

/** Els paràgrafs i la taula d'una entrevista (sense llistes numerades: així es pot enganxar a qualsevol document). */
function contingutBloc(b: BlocFml02, t: T): (Paragraph | Table)[] {
  const acords = [...ACORDS.filter((a) => b.acords.includes(a)).map((a) => t(`tutoria.acord.${a}`)), ...(b.acordsLliures.trim() ? [b.acordsLliures.trim()] : [])];
  const out: (Paragraph | Table)[] = [
    new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 360, after: 120 },
      children: [new TextRun({ text: t("fml02.entrevista_del", { data: formatData(b.idioma, b.data, { dateStyle: "long" }) }), bold: true, color: BLAU, size: 24 })] }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { top: VORA, bottom: VORA, left: SENSE, right: SENSE, insideHorizontal: VORA, insideVertical: SENSE },
      rows: [
        fila(t("fml02.data"), formatData(b.idioma, b.data, { day: "2-digit", month: "2-digit", year: "numeric" })),
        fila(t("fml02.canal"), CANALS.map((c) => `${t(`tutoria.canal.${c}`)} ${marca(b.canal === c)}`).join("   ")),
        fila(t("fml02.interlocutor"), INTERLOCUTORS.map((i) => `${t(`tutoria.interlocutor.${i}`)} ${marca(b.interlocutors.includes(i))}`).join("   ")),
        fila(t("fml02.motius"), b.motius.map((m) => t(`tutoria.motiu.${m}`)).join(" · ")),
        fila(t("fml02.informacio"), b.informacio.trim()),
        fila(t("fml02.acords"), acords.join("\n")),
        fila(t("fml02.grup_tutor"), `${b.grup} · ${b.tutor}`),
      ],
    }),
  ];
  if (b.iaRedaccio) out.push(new Paragraph({ spacing: { before: 60 }, children: [new TextRun({ text: t("fml02.ia"), color: SUAU, size: 16, italics: true })] }));
  return out;
}

function documentWord(idioma: Idioma, titol: string, peu: string, fills: (Paragraph | Table)[]): Document {
  return new Document({
    creator: "Bitàcola",
    title: titol,
    styles: { default: { document: { run: { font: "Arial", size: 20 } } } },
    sections: [{
      properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.LEFT, children: [
        new TextRun({ text: `${peu}   ·   `, color: SUAU, size: 16 }),
        new TextRun({ children: [PageNumber.CURRENT, " / ", PageNumber.TOTAL_PAGES], color: SUAU, size: 16 }),
      ] })] }) },
      children: fills,
    }],
  });
}

export function nomFitxerFml02(idioma: Idioma, alumne: string): string {
  return `${creaT(idioma)("fml02.fitxer")} · ${alumne.replace(/[\\/:*?"<>|]+/g, " ").trim()}.docx`;
}

/** Document nou: capçalera de la plantilla i la primera entrevista. */
export async function fml02Nou(c: DadesCapcaleraFml02, b: BlocFml02, ara: Date = new Date()): Promise<Buffer> {
  const t = creaT(c.idioma);
  const fills: (Paragraph | Table)[] = [
    new Paragraph({ children: [new TextRun({ text: c.centre.toUpperCase(), bold: true, size: 22 })] }),
    new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: t("fml02.titol"), color: SUAU, size: 20 })] }),
    new Paragraph({ heading: HeadingLevel.TITLE, spacing: { after: 80 }, children: [new TextRun({ text: c.alumne, bold: true, size: 34 })] }),
    new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text: t("fml02.creat", { data: formatData(c.idioma, ara, { dateStyle: "long" }) }), color: SUAU, size: 18 })] }),
    ...contingutBloc(b, t),
  ];
  return Buffer.from(await Packer.toBuffer(documentWord(c.idioma, `FML_02 · ${c.alumne}`, `FML_02 · ${c.alumne}`, fills)));
}

/** Només una entrevista, en un document a part (per afegir-la a un document que ja existeix). */
export async function fml02Bloc(b: BlocFml02): Promise<Buffer> {
  const t = creaT(b.idioma);
  return Buffer.from(await Packer.toBuffer(documentWord(b.idioma, "FML_02", "FML_02", contingutBloc(b, t))));
}

/**
 * Afegeix una entrevista al final d'un document FML_02 que ja és al Drive. Es
 * copia el cos del bloc (paràgrafs i taula, sense imatges ni llistes) abans de
 * la configuració de pàgina final; la resta del document no es toca.
 */
export async function afegeixBlocFml02(existent: Uint8Array, bloc: Buffer): Promise<Buffer> {
  const doc = await JSZip.loadAsync(existent);
  const fitxer = doc.file("word/document.xml");
  if (!fitxer) throw new Error("FML02_SENSE_DOCUMENT");
  const xml = await fitxer.async("string");
  const xmlBloc = await (await JSZip.loadAsync(bloc)).file("word/document.xml")!.async("string");
  const inici = xmlBloc.indexOf("<w:body>") + "<w:body>".length;
  const fiBloc = xmlBloc.lastIndexOf("<w:sectPr");
  const cos = xmlBloc.slice(inici, fiBloc > inici ? fiBloc : xmlBloc.lastIndexOf("</w:body>"));
  const finalCos = xml.lastIndexOf("</w:body>");
  if (finalCos < 0) throw new Error("FML02_SENSE_COS");
  // La configuració de pàgina final és l'últim fill del cos; si no n'hi ha, s'afegeix al final.
  const sect = xml.lastIndexOf("<w:sectPr", finalCos);
  const punt = sect > xml.lastIndexOf("</w:p>", finalCos) ? sect : finalCos;
  doc.file("word/document.xml", xml.slice(0, punt) + cos + xml.slice(punt));
  return doc.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
