import "server-only";
import { AlignmentType, BorderStyle, Document, Footer, HeadingLevel, Packer, PageNumber, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { numeroActa, type Modalitat, type ResumActa, type TipusOrgan, type TipusReunio } from "@/lib/actes/domini";
import { creaT, formatData, type Idioma } from "@/lib/i18n";

/**
 * L'acta completa en Word, seguint la plantilla del centre: dades de la reunió,
 * assistència, ordre del dia, desenvolupament, acords i signatures. És l'única
 * còpia amb els noms i el text sencer, i va directament al Drive del centre.
 */
export interface DadesDocActa {
  idioma: Idioma;
  centre: string;
  organ: string;
  tipusOrgan: TipusOrgan;
  numero: number | null;
  curs: string;
  data: string;
  horaInici: string;
  horaFi: string | null;
  lloc: string;
  modalitat: Modalitat;
  tipus: TipusReunio;
  convocant: string;
  presents: string[];
  excusats: { nom: string; motiu: string }[];
  absents: string[];
  altres: string;
  ordreDia: string[];
  text: string;
  resum: ResumActa | null;
  cap: string | null;
  secretari: string | null;
  iaRevisio: boolean;
  iaResum: boolean;
  /** Data de generació (per al peu). */
  ara?: Date;
}

const SUAU = "5F6368";
const BLAU = "0B57D0";
const VORA = { style: BorderStyle.SINGLE, size: 4, color: "DADCE0" };
const SENSE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };

function linies(text: string, opcions: { color?: string; size?: number; bold?: boolean; italics?: boolean } = {}): TextRun[] {
  return text.split("\n").map((l, i) => new TextRun({ text: l, break: i > 0 ? 1 : undefined, ...opcions }));
}

function titol(text: string): Paragraph {
  return new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 280, after: 100 }, children: [new TextRun({ text, bold: true, color: BLAU, size: 24 })] });
}

function cela(text: string, o: { amplada: number; cap?: boolean }): TableCell {
  return new TableCell({
    width: { size: o.amplada, type: WidthType.PERCENTAGE },
    margins: { top: 60, bottom: 60, left: 80, right: 80 },
    children: [new Paragraph({ children: linies(text || "—", o.cap ? { bold: true, color: SUAU, size: 18 } : { size: 20 }) })],
  });
}

function taula(capcalera: string[], files: string[][], amplades: number[]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: VORA, bottom: VORA, left: SENSE, right: SENSE, insideHorizontal: VORA, insideVertical: SENSE },
    rows: [
      new TableRow({ tableHeader: true, children: capcalera.map((c, i) => cela(c, { amplada: amplades[i]!, cap: true })) }),
      ...files.map((f) => new TableRow({ children: f.map((c, i) => cela(c, { amplada: amplades[i]! })) })),
    ],
  });
}

/** Nom del fitxer al Drive: «Acta 04 · 2026-2027 · Matemàtiques.docx». */
export function nomFitxerActa(d: Pick<DadesDocActa, "idioma" | "numero" | "curs" | "organ" | "data">): string {
  const t = creaT(d.idioma);
  const organ = d.organ.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  const num = d.numero === null ? d.data : numeroActa(d.numero);
  return `${t("acta.doc.fitxer")} ${num} · ${d.curs} · ${organ}.docx`;
}

export async function actaADocx(d: DadesDocActa): Promise<Buffer> {
  const t = creaT(d.idioma);
  const hora = d.horaFi ? `${d.horaInici} – ${d.horaFi}` : d.horaInici;
  const fills: (Paragraph | Table)[] = [
    new Paragraph({ children: [new TextRun({ text: d.centre.toUpperCase(), bold: true, size: 22 })] }),
    new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: `${d.organ} · ${t(`acta.tipus.${d.tipus}`)}`, color: SUAU, size: 22 })] }),
    new Paragraph({
      heading: HeadingLevel.TITLE, spacing: { after: 60 },
      children: [new TextRun({ text: d.numero === null ? t("acta.doc.titol_sense_num") : t("acta.doc.titol", { num: numeroActa(d.numero), curs: d.curs }), bold: true, size: 36 })],
    }),
    new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: t(`acta.modalitat.${d.modalitat}`), color: SUAU, size: 20 })] }),

    titol(t("acta.doc.dades")),
    taula(
      [t("acta.data"), t("acta.hora"), t("acta.lloc"), t("acta.doc.convoca")],
      [[formatData(d.idioma, d.data, { dateStyle: "long" }), hora, d.lloc, d.convocant]],
      [25, 20, 25, 30],
    ),

    titol(t("acta.doc.assistencia")),
    taula(
      [t("acta.doc.presents", { n: d.presents.length }), t("acta.doc.excusats", { n: d.excusats.length }), t("acta.doc.absents", { n: d.absents.length })],
      [[d.presents.join("\n"), d.excusats.map((e) => (e.motiu ? `${e.nom} (${e.motiu})` : e.nom)).join("\n"), d.absents.join("\n")]],
      [40, 30, 30],
    ),
  ];
  if (d.altres.trim()) {
    fills.push(new Paragraph({ spacing: { before: 100 }, children: [new TextRun({ text: `${t("acta.altres")}: `, color: SUAU, size: 20 }), ...linies(d.altres.trim(), { size: 20 })] }));
  }

  fills.push(titol(t("acta.ordre_dia")));
  d.ordreDia.forEach((p, i) => fills.push(new Paragraph({ spacing: { after: 60 }, indent: { left: 240 }, children: [new TextRun({ text: `${i + 1}. ${p}`, size: 21 })] })));

  fills.push(titol(t("acta.doc.desenvolupament")));
  for (const paragraf of d.text.replace(/\r\n/g, "\n").split(/\n{2,}/)) {
    if (paragraf.trim()) fills.push(new Paragraph({ spacing: { after: 120 }, children: linies(paragraf.trim(), { size: 21 }) }));
  }

  const r = d.resum;
  if (r && r.acords.length > 0) {
    fills.push(titol(t("acta.doc.acords")));
    fills.push(taula(
      [t("acta.doc.num"), t("acta.doc.acord"), t("acta.doc.tipus")],
      r.acords.map((a, i) => [`${numeroActa(d.numero) || "A"}.${i + 1}`, a.text, t(`acta.acord.${a.tipus}`)]),
      [12, 68, 20],
    ));
  }
  if (r && r.tasques_pendents.length > 0) {
    fills.push(titol(t("acta.tasques")));
    for (const x of r.tasques_pendents) fills.push(new Paragraph({ bullet: { level: 0 }, children: [new TextRun({ text: x, size: 21 })] }));
  }

  if (r?.propera_reunio) {
    fills.push(titol(t("acta.doc.propera")));
    fills.push(taula(
      [t("acta.data"), t("acta.hora")],
      [[formatData(d.idioma, r.propera_reunio.data, { dateStyle: "long" }), r.propera_reunio.hora ?? "—"]],
      [60, 40],
    ));
  }

  fills.push(titol(t("acta.doc.signatures")));
  fills.push(new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: SENSE, bottom: SENSE, left: SENSE, right: SENSE, insideHorizontal: SENSE, insideVertical: SENSE },
    rows: [new TableRow({ children: [
      new TableCell({ width: { size: 50, type: WidthType.PERCENTAGE }, children: [
        new Paragraph({ children: [new TextRun({ text: t("acta.doc.signa_cap"), color: SUAU, size: 18 })] }),
        new Paragraph({ spacing: { before: 720 }, children: [new TextRun({ text: d.cap ?? "", size: 21 })] }),
      ] }),
      new TableCell({ width: { size: 50, type: WidthType.PERCENTAGE }, children: [
        new Paragraph({ children: [new TextRun({ text: t("acta.secretari"), color: SUAU, size: 18 })] }),
        new Paragraph({ spacing: { before: 720 }, children: [new TextRun({ text: d.secretari ?? "", size: 21 })] }),
      ] }),
    ] })],
  }));

  const peu: Paragraph[] = [new Paragraph({
    alignment: AlignmentType.LEFT,
    children: [
      new TextRun({ text: `${t("acta.doc.peu", { data: formatData(d.idioma, d.ara ?? new Date(), { dateStyle: "long" }) })}   ·   `, color: SUAU, size: 16 }),
      new TextRun({ children: [PageNumber.CURRENT, " / ", PageNumber.TOTAL_PAGES], color: SUAU, size: 16 }),
    ],
  })];
  // Transparència (AI Act): es diu quan la IA hi ha intervingut, i que ho ha validat una persona.
  const ia = d.iaRevisio && d.iaResum ? "acta.doc.ia_tot" : d.iaRevisio ? "acta.doc.ia_revisio" : d.iaResum ? "acta.doc.ia_resum" : null;
  if (ia) peu.push(new Paragraph({ children: [new TextRun({ text: t(ia), color: SUAU, size: 14, italics: true })] }));

  const doc = new Document({
    creator: "Bitàcola",
    title: d.numero === null ? `${d.organ} · ${d.data}` : `${d.organ} · ${t("acta.doc.titol", { num: numeroActa(d.numero), curs: d.curs })}`,
    styles: { default: { document: { run: { font: "Arial", size: 21 } } } },
    sections: [{
      properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
      footers: { default: new Footer({ children: peu }) },
      children: fills,
    }],
  });
  return Buffer.from(await Packer.toBuffer(doc));
}
