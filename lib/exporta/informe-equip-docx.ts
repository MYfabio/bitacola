import "server-only";
import { AlignmentType, BorderStyle, Document, Footer, HeadingLevel, Packer, PageNumber, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { creaT, formatData, type Idioma, type T } from "@/lib/i18n";
import type { Assoliment, Deures, EstatResposta, Observacio, Treball } from "@/lib/informes/domini";

/**
 * Informe de l'equip docent per a una entrevista amb la família, en Word. Té la
 * mateixa taula que el model del centre (Assignatura | Comentari del
 * professor/a) i, si el tutor l'ha preparat, el resum per a l'entrevista.
 */
export interface DadesInformeDocx {
  idioma: Idioma;
  centre: string;
  alumne: string;
  grup: string;
  tutor: string;
  curs: string;
  dataEntrevista: string;
  respostes: {
    materia: string;
    docent: string;
    estat: EstatResposta;
    treball: Treball | null;
    deures: Deures | null;
    assoliment: Assoliment | null;
    observacions: Observacio[];
    nota: string | null;
  }[];
  resum: { punts_forts: string; a_millorar: string; propostes: string };
  iaResum: boolean;
}

const SUAU = "5F6368";
const BLAU = "0B57D0";
const VORA = { style: BorderStyle.SINGLE, size: 4, color: "DADCE0" };
const MARGES = { top: 60, bottom: 60, left: 80, right: 80 };

function cela(fills: Paragraph[], amplada: number, fons?: string): TableCell {
  return new TableCell({ width: { size: amplada, type: WidthType.PERCENTAGE }, margins: MARGES, shading: fons ? { fill: fons } : undefined, children: fills });
}

function linia(etiqueta: string, valor: string): Paragraph {
  return new Paragraph({ children: [new TextRun({ text: `${etiqueta}: `, bold: true, size: 20 }), new TextRun({ text: valor, size: 20 })] });
}

function comentari(r: DadesInformeDocx["respostes"][number], t: T): Paragraph[] {
  if (r.estat === "no_el_tinc") return [new Paragraph({ children: [new TextRun({ text: t("infeq.docx.no_el_te"), italics: true, color: SUAU, size: 20 })] })];
  if (r.estat === "pendent") return [new Paragraph({ children: [new TextRun({ text: t("infeq.docx.sense_resposta"), italics: true, color: SUAU, size: 20 })] })];
  const out: Paragraph[] = [];
  if (r.treball) out.push(linia(t("infeq.treball"), t(`infeq.treball.${r.treball}`)));
  if (r.deures) out.push(linia(t("infeq.deures"), t(`infeq.deures.${r.deures}`)));
  if (r.assoliment) out.push(linia(t("infeq.notes"), t(`infeq.assoliment.${r.assoliment}`)));
  const obs = [...r.observacions.map((o) => t(`infeq.obs.${o}`)), ...(r.nota?.trim() ? [r.nota.trim()] : [])];
  if (obs.length) out.push(linia(t("infeq.observacions"), obs.join(". ").replace(/\.\./g, ".")));
  return out.length ? out : [new Paragraph({ children: [new TextRun({ text: "—", size: 20 })] })];
}

function capcalera(etiqueta: string, valor: string): TableRow {
  return new TableRow({ children: [
    cela([new Paragraph({ children: [new TextRun({ text: etiqueta, bold: true, color: SUAU, size: 18 })] })], 26),
    cela([new Paragraph({ children: [new TextRun({ text: valor || "—", size: 20 })] })], 74),
  ] });
}

/** Un apartat del resum: una línia per element (el tutor l'ha escrit o revisat). */
function apartat(titol: string, text: string): Paragraph[] {
  const elements = text.split("\n").map((l) => l.replace(/^\s*[-•·*]\s*/, "").trim()).filter(Boolean);
  if (elements.length === 0) return [];
  return [
    new Paragraph({ spacing: { before: 200, after: 60 }, children: [new TextRun({ text: titol, bold: true, color: BLAU, size: 22 })] }),
    ...elements.map((e) => new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: `•  ${e}`, size: 20 })] })),
  ];
}

export async function informeDocx(d: DadesInformeDocx, ara: Date = new Date()): Promise<Buffer> {
  const t = creaT(d.idioma);
  const files = d.respostes.map((r) => new TableRow({ children: [
    cela([
      new Paragraph({ children: [new TextRun({ text: r.materia, bold: true, size: 20 })] }),
      new Paragraph({ children: [new TextRun({ text: r.docent, color: SUAU, size: 16 })] }),
    ], 28),
    cela(comentari(r, t), 72),
  ] }));
  const resum = [
    ...apartat(t("infeq.resum.punts_forts"), d.resum.punts_forts),
    ...apartat(t("infeq.resum.a_millorar"), d.resum.a_millorar),
    ...apartat(t("infeq.resum.propostes"), d.resum.propostes),
  ];
  const fills: (Paragraph | Table)[] = [
    new Paragraph({ children: [new TextRun({ text: d.centre.toUpperCase(), bold: true, size: 22 })] }),
    new Paragraph({ heading: HeadingLevel.TITLE, spacing: { before: 120, after: 160 }, children: [new TextRun({ text: t("infeq.docx.titol"), bold: true, size: 32 })] }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { top: VORA, bottom: VORA, left: VORA, right: VORA, insideHorizontal: VORA, insideVertical: VORA },
      rows: [
        capcalera(t("infeq.docx.alumne"), d.alumne),
        capcalera(t("infeq.docx.grup"), d.grup),
        capcalera(t("infeq.docx.tutor"), d.tutor),
        capcalera(t("infeq.docx.curs"), d.curs),
        capcalera(t("infeq.docx.data"), formatData(d.idioma, d.dataEntrevista, { day: "2-digit", month: "2-digit", year: "numeric" })),
      ],
    }),
    new Paragraph({ spacing: { before: 240 }, children: [] }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { top: VORA, bottom: VORA, left: VORA, right: VORA, insideHorizontal: VORA, insideVertical: VORA },
      rows: [
        new TableRow({ tableHeader: true, children: [
          cela([new Paragraph({ children: [new TextRun({ text: t("infeq.docx.assignatura"), bold: true, size: 20 })] })], 28, "F1F3F4"),
          cela([new Paragraph({ children: [new TextRun({ text: t("infeq.docx.comentari"), bold: true, size: 20 })] })], 72, "F1F3F4"),
        ] }),
        ...files,
      ],
    }),
  ];
  if (resum.length) {
    fills.push(new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 360, after: 60 }, children: [new TextRun({ text: t("infeq.resum.titol"), bold: true, size: 26 })] }), ...resum);
    if (d.iaResum) fills.push(new Paragraph({ spacing: { before: 80 }, children: [new TextRun({ text: t("infeq.docx.ia"), italics: true, color: SUAU, size: 16 })] }));
  }
  fills.push(new Paragraph({ spacing: { before: 240 }, children: [new TextRun({ text: t("infeq.docx.generat", { data: formatData(d.idioma, ara, { dateStyle: "long" }) }), color: SUAU, size: 16 })] }));

  const peu = `${t("infeq.docx.titol")} · ${d.alumne}`;
  const doc = new Document({
    creator: "Bitàcola",
    title: peu,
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
  return Buffer.from(await Packer.toBuffer(doc));
}
