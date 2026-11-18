import type { TipusFitxer } from "@/lib/domini";

/** Paraules d'un text pla: seqüències amb almenys una lletra o xifra. */
export function comptaParaules(text: string): number {
  let n = 0;
  for (const tros of text.split(/\s+/)) if (/[\p{L}\p{N}]/u.test(tros)) n += 1;
  return n;
}

/**
 * Text pla i estable per calcular-ne l'empremta: mateixos salts de línia,
 * sense BOM ni espais al final de línia. No canvia cap paraula.
 */
export function normalitzaText(text: string): string {
  return text.replace(/^﻿/, "").replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
}

const MIME_DOC = "application/vnd.google-apps.document";
const MIME_PRESENTACIO = "application/vnd.google-apps.presentation";
const MIME_FULL = "application/vnd.google-apps.spreadsheet";

export function esDocumentDeText(mime: string): boolean {
  return mime === MIME_DOC || mime === "text/plain" || mime === "text/markdown";
}

/** Tipus MIME dels quals Drive pot exportar text pla. */
export function esExportableAText(mime: string): boolean {
  return mime === MIME_DOC || mime === MIME_PRESENTACIO;
}

/**
 * Quina peça del lliurament és cada fitxer, pel tipus i pel nom. És una
 * primera classificació: entre diversos documents de text, el TR és el que té
 * més paraules (ho resol la recollida).
 */
export function classificaFitxer(nom: string, mime: string): TipusFitxer {
  const n = nom.toLowerCase();
  if (mime === MIME_PRESENTACIO || /\.(pptx?|odp|key)$/.test(n)) return "presentacio";
  if (mime === MIME_FULL || /\.(xlsx?|ods|csv)$/.test(n)) return "full";
  if (/registre|registro|bit[aà]cola/.test(n)) return "registre";
  if (/convers|\bxat\b|\bchat\b|export/.test(n) || mime === "text/plain" || mime === "text/markdown" || mime === "application/json") return "converses";
  if (mime === MIME_DOC || /\.(docx?|odt|pdf)$/.test(n) || mime === "application/pdf") return "tr";
  return "altre";
}
