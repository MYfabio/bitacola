import "server-only";
import PDFDocument from "pdfkit";
import type { Informe } from "./informe";

/**
 * Pinta l'informe en PDF (A4) amb pdfkit i les tipografies estàndard del
 * format, que cobreixen el català i el castellà (codificació WinAnsi). El que
 * en queda fora es substitueix per un equivalent o es treu, en lloc de sortir
 * com un caràcter estrany.
 */
const EQUIVALENTS: Record<string, string> = { "−": "-", "→": "->", "←": "<-", "≥": ">=", "≤": "<=", "☑": "[x]", "☐": "[ ]", " ": " ", " ": " ", "ŀ": "l·", "Ŀ": "L·" };
// Caràcters de WinAnsi fora de Latin-1 (cometes tipogràfiques, guions, punts suspensius, euro…).
const EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";

export function netejaPerPdf(text: string): string {
  let out = "";
  for (const c of text.normalize("NFC")) {
    const eq = EQUIVALENTS[c];
    if (eq !== undefined) out += eq;
    else if (c === "\n" || c === "\t") out += c;
    else if (c.charCodeAt(0) >= 0x20 && c.charCodeAt(0) <= 0xff && c.length === 1) out += c;
    else if (EXTRA.includes(c)) out += c;
    // La resta (emojis, altres alfabets) no es pot pintar amb aquestes tipografies.
  }
  return out;
}

const BLAU = "#0B57D0";
const TEXT = "#1F1F1F";
const SUAU = "#5F6368";
const VORA = "#DADCE0";

export function informeAPdf(informe: Informe): Promise<Buffer> {
  return new Promise((resol, rebutja) => {
    const doc = new PDFDocument({ size: "A4", margins: { top: 56, bottom: 64, left: 56, right: 56 }, bufferPages: true, info: { Title: netejaPerPdf(`${informe.titol} · ${informe.subtitol}`) } });
    const trossos: Buffer[] = [];
    doc.on("data", (c: Buffer) => trossos.push(c));
    doc.on("end", () => resol(Buffer.concat(trossos)));
    doc.on("error", rebutja);

    const amplada = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const esquerra = doc.page.margins.left;
    const n = netejaPerPdf;

    doc.font("Helvetica-Bold").fontSize(20).fillColor(TEXT).text(n(informe.titol));
    doc.moveDown(0.2).font("Helvetica").fontSize(12).fillColor(SUAU).text(n(informe.subtitol));
    doc.moveDown(0.6).moveTo(esquerra, doc.y).lineTo(esquerra + amplada, doc.y).strokeColor(VORA).stroke();
    doc.moveDown(0.8);

    for (const b of informe.blocs) {
      // Un títol no es queda sol al peu de la pàgina: si no hi cap també el que ve després, salta.
      if ((b.tipus === "titol" || b.tipus === "subtitol") && doc.y > doc.page.height - doc.page.margins.bottom - 72) doc.addPage();
      switch (b.tipus) {
        case "titol":
          doc.moveDown(0.8).font("Helvetica-Bold").fontSize(14).fillColor(BLAU).text(n(b.text));
          doc.moveDown(0.4);
          break;
        case "subtitol":
          doc.moveDown(0.5).font("Helvetica-Bold").fontSize(10.5).fillColor(TEXT).text(n(b.text));
          doc.moveDown(0.15);
          break;
        case "paragraf":
          doc.font("Helvetica").fontSize(b.suau ? 9 : 10.5).fillColor(b.suau ? SUAU : TEXT).text(n(b.text), { lineGap: 2 });
          doc.moveDown(0.3);
          break;
        case "cita": {
          const y = doc.y;
          doc.font("Helvetica-Oblique").fontSize(10).fillColor(SUAU).text(n(b.text), esquerra + 12, y, { width: amplada - 12, lineGap: 2 });
          // La barra de la cita només si no ha saltat de pàgina.
          if (doc.y > y) doc.moveTo(esquerra + 2, y).lineTo(esquerra + 2, doc.y - 2).lineWidth(2).strokeColor(VORA).stroke().lineWidth(1);
          doc.x = esquerra;
          doc.moveDown(0.3);
          break;
        }
        case "dades":
          for (const [clau, valor] of b.files) {
            const y = doc.y;
            doc.font("Helvetica").fontSize(9).fillColor(SUAU).text(n(clau), esquerra, y, { width: 150 });
            const yClau = doc.y;
            // Les empremtes (64 xifres hexadecimals) van en lletra de pas fix i més petita perquè càpiguen en una línia.
            const esEmpremta = /^[0-9a-f]{64}$/.test(valor);
            doc.font(esEmpremta ? "Courier" : "Helvetica").fontSize(esEmpremta ? 8 : 10.5).fillColor(TEXT).text(n(valor), esquerra + 160, y + (esEmpremta ? 1 : 0), { width: amplada - 160 });
            doc.x = esquerra;
            doc.y = Math.max(doc.y, yClau) + 4;
          }
          break;
        case "taula": {
          const total = b.amplades.reduce((a, x) => a + x, 0);
          const cols = b.amplades.map((x) => (x / total) * amplada);
          const fila = (celes: string[], negreta: boolean) => {
            doc.font(negreta ? "Helvetica-Bold" : "Helvetica").fontSize(9);
            const alcada = Math.max(...celes.map((c, i) => doc.heightOfString(n(c), { width: cols[i]! - 8 }))) + 8;
            if (doc.y + alcada > doc.page.height - doc.page.margins.bottom) doc.addPage();
            const y = doc.y;
            let x = esquerra;
            celes.forEach((c, i) => {
              doc.fillColor(negreta ? SUAU : TEXT).text(n(c), x + 4, y + 4, { width: cols[i]! - 8 });
              x += cols[i]!;
            });
            doc.moveTo(esquerra, y + alcada).lineTo(esquerra + amplada, y + alcada).strokeColor(VORA).stroke();
            doc.x = esquerra;
            doc.y = y + alcada;
          };
          fila(b.capcalera, true);
          for (const f of b.files) fila(f, false);
          doc.moveDown(0.4);
          break;
        }
      }
    }

    // Peu a totes les pàgines, amb el número.
    const pagines = doc.bufferedPageRange();
    for (let i = 0; i < pagines.count; i++) {
      doc.switchToPage(pagines.start + i);
      // El peu va dins del marge inferior: sense marge, pdfkit no obre una pàgina nova en escriure-hi.
      doc.page.margins.bottom = 0;
      const y = doc.page.height - 44;
      doc.font("Helvetica").fontSize(8).fillColor(SUAU)
        .text(n(informe.peu), esquerra, y, { width: amplada - 50, lineBreak: false, height: 24 })
        .text(`${i + 1} / ${pagines.count}`, esquerra, y, { width: amplada, align: "right", lineBreak: false });
    }
    doc.end();
  });
}
