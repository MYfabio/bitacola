import "server-only";
import { AlignmentType, BorderStyle, Document, Footer, HeadingLevel, Packer, PageNumber, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import type { Informe } from "./informe";

/** Pinta l'informe en Word (.docx): es pot editar, comentar i compartir. */
const SUAU = "5F6368";
const BLAU = "0B57D0";
const VORA = { style: BorderStyle.SINGLE, size: 4, color: "DADCE0" };
const SENSE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };

function linies(text: string, opcions: { color?: string; size?: number; italics?: boolean; bold?: boolean } = {}): TextRun[] {
  return text.split("\n").map((l, i) => new TextRun({ text: l, break: i > 0 ? 1 : undefined, ...opcions }));
}

export async function informeADocx(informe: Informe): Promise<Buffer> {
  const fills: (Paragraph | Table)[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: informe.titol, bold: true, size: 40 })] }),
    new Paragraph({ spacing: { after: 240 }, children: [new TextRun({ text: informe.subtitol, color: SUAU, size: 24 })] }),
  ];

  for (const b of informe.blocs) {
    switch (b.tipus) {
      case "titol":
        fills.push(new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { before: 320, after: 120 }, children: [new TextRun({ text: b.text, bold: true, color: BLAU, size: 28 })] }));
        break;
      case "subtitol":
        fills.push(new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 200, after: 60 }, children: [new TextRun({ text: b.text, bold: true, size: 22 })] }));
        break;
      case "paragraf":
        fills.push(new Paragraph({ spacing: { after: 100 }, children: linies(b.text, b.suau ? { color: SUAU, size: 18 } : { size: 21 }) }));
        break;
      case "cita":
        fills.push(new Paragraph({
          spacing: { after: 100 }, indent: { left: 240 },
          border: { left: { style: BorderStyle.SINGLE, size: 12, color: "DADCE0", space: 8 } },
          children: linies(b.text, { color: SUAU, italics: true, size: 20 }),
        }));
        break;
      case "dades":
        fills.push(new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: { top: SENSE, bottom: SENSE, left: SENSE, right: SENSE, insideHorizontal: SENSE, insideVertical: SENSE },
          rows: b.files.map(([clau, valor]) => new TableRow({ children: [
            new TableCell({ width: { size: 32, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: clau, color: SUAU, size: 18 })] })] }),
            new TableCell({ width: { size: 68, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: valor, size: 21 })] })] }),
          ] })),
        }));
        break;
      case "taula": {
        const total = b.amplades.reduce((a, x) => a + x, 0);
        const cela = (text: string, i: number, cap: boolean) => new TableCell({
          width: { size: Math.round((b.amplades[i]! / total) * 100), type: WidthType.PERCENTAGE },
          margins: { top: 60, bottom: 60, left: 80, right: 80 },
          children: [new Paragraph({ children: [new TextRun({ text, bold: cap, color: cap ? SUAU : undefined, size: 18 })] })],
        });
        fills.push(new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: { top: VORA, bottom: VORA, left: SENSE, right: SENSE, insideHorizontal: VORA, insideVertical: SENSE },
          rows: [
            new TableRow({ tableHeader: true, children: b.capcalera.map((c, i) => cela(c, i, true)) }),
            ...b.files.map((f) => new TableRow({ children: f.map((c, i) => cela(c, i, false)) })),
          ],
        }));
        fills.push(new Paragraph({ spacing: { after: 80 }, children: [] }));
        break;
      }
    }
  }

  const doc = new Document({
    creator: "Bitàcola",
    title: `${informe.titol} · ${informe.subtitol}`,
    styles: { default: { document: { run: { font: "Arial", size: 21 } } } },
    sections: [{
      properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
      footers: {
        default: new Footer({ children: [new Paragraph({
          alignment: AlignmentType.LEFT,
          children: [new TextRun({ text: `${informe.peu}   ·   `, color: SUAU, size: 16 }), new TextRun({ children: [PageNumber.CURRENT, " / ", PageNumber.TOTAL_PAGES], color: SUAU, size: 16 })],
        })] }),
      },
      children: fills,
    }],
  });
  return Buffer.from(await Packer.toBuffer(doc));
}
