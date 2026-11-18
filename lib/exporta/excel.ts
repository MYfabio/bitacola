import "server-only";
import ExcelJS from "exceljs";
import { LLOC } from "@/config/lloc";
import { paraulesSetmana, senseActivitat, type FilaPanell } from "@/lib/db/panell";
import type { SessioIa } from "@/lib/db/tipus";
import type { T } from "@/lib/i18n";

/**
 * Exportació a Excel del panell. Només fets: paraules, sessions i dates. No
 * hi ha (ni hi haurà) cap columna de «% fet amb IA».
 */

/** Nom de full vàlid per a Excel: 31 caràcters i sense []:*?/\ */
function nomFull(nom: string, usats: Set<string>): string {
  const net = nom.replace(/[[\]:*?/\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 31) || "Full";
  let candidat = net;
  for (let i = 2; usats.has(candidat.toLowerCase()); i++) candidat = `${net.slice(0, 28)} ${i}`;
  usats.add(candidat.toLowerCase());
  return candidat;
}

const aData = (iso: string | null): Date | null => (iso ? new Date(iso) : null);

function fullPanell(llibre: ExcelJS.Workbook, nom: string, files: FilaPanell[], t: T, ara: Date, ambTutor: boolean) {
  const full = llibre.addWorksheet(nom, { views: [{ state: "frozen", ySplit: 1 }] });
  full.columns = [
    { header: t("panell.col.alumne"), key: "alumne", width: 28 },
    ...(ambTutor ? [{ header: t("panell.col.tutor"), key: "tutor", width: 24 }] : []),
    { header: t("excel.titol"), key: "titol", width: 44 },
    { header: t("panell.col.fase"), key: "fase", width: 18 },
    { header: t("excel.estat"), key: "estat", width: 14 },
    { header: t("excel.activitat"), key: "activitat", width: 20, style: { numFmt: "dd/mm/yyyy" } },
    { header: t("panell.col.paraules"), key: "paraules", width: 12 },
    { header: t("excel.paraules_setmana"), key: "paraules_setmana", width: 18 },
    { header: t("panell.col.sessions"), key: "sessions", width: 14 },
    { header: t("excel.sessions_setmana"), key: "sessions_setmana", width: 18 },
    { header: t("excel.nivell"), key: "nivell", width: 14 },
    { header: t("excel.darrera_sessio"), key: "darrera_sessio", width: 20, style: { numFmt: "dd/mm/yyyy" } },
    { header: t("excel.lliurat"), key: "lliurat", width: 18, style: { numFmt: "dd/mm/yyyy hh:mm" } },
    { header: t("excel.declaracio"), key: "declaracio", width: 18 },
    { header: t("excel.sense_activitat"), key: "sense_activitat", width: 22 },
  ];
  for (const f of files) {
    full.addRow({
      alumne: f.alumne_nom, tutor: f.tutor_nom ?? "", titol: f.titol, fase: t(`fase.${f.fase}`), estat: t(`estat.${f.estat}`),
      activitat: aData(f.darrera_activitat), paraules: f.paraules, paraules_setmana: paraulesSetmana(f),
      sessions: f.sessions, sessions_setmana: f.sessions_setmana, nivell: f.nivell_maxim,
      darrera_sessio: aData(f.darrera_sessio), lliurat: aData(f.lliurat_a),
      declaracio: f.declaracio_signada_a ? t("comu.si") : t("comu.no"), sense_activitat: senseActivitat(f, ara) ? t("comu.si") : t("comu.no"),
    });
  }
  full.getRow(1).font = { bold: true };
  full.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: full.columnCount } };
}

function fullSessions(llibre: ExcelJS.Workbook, nom: string, sessions: (SessioIa & { alumne_nom: string })[], t: T) {
  const full = llibre.addWorksheet(nom, { views: [{ state: "frozen", ySplit: 1 }] });
  full.columns = [
    { header: t("panell.col.alumne"), key: "alumne", width: 28 },
    { header: t("sessio.data"), key: "data", width: 14, style: { numFmt: "dd/mm/yyyy" } },
    { header: t("sessio.eina"), key: "eina", width: 16 },
    { header: t("sessio.fase"), key: "fase", width: 18 },
    { header: t("sessio.us"), key: "us", width: 30 },
    { header: t("excel.nivell_sessio"), key: "nivell", width: 10 },
    { header: t("sessio.decisio"), key: "decisio", width: 16 },
    { header: t("sessio.preguntes"), key: "preguntes", width: 60 },
    { header: t("sessio.nota"), key: "nota", width: 60 },
    { header: t("excel.registrada"), key: "registrada", width: 18, style: { numFmt: "dd/mm/yyyy hh:mm" } },
  ];
  for (const s of sessions) {
    full.addRow({
      alumne: s.alumne_nom, data: new Date(`${s.data}T12:00:00Z`), eina: s.eina, fase: t(`fase.${s.fase}`),
      us: s.us.map((u) => t(`us.${u}`)).join(", "), nivell: s.nivell, decisio: t(`decisio.${s.decisio_alumne}`),
      preguntes: s.preguntes.join("\n"), nota: s.nota_propia, registrada: new Date(s.creat_a),
    });
  }
  full.getRow(1).font = { bold: true };
  full.getColumn("preguntes").alignment = { wrapText: true, vertical: "top" };
  full.getColumn("nota").alignment = { wrapText: true, vertical: "top" };
}

/** Full final amb el significat de cada columna: l'Excel s'entén sense obrir Bitàcola. */
function fullLlegenda(llibre: ExcelJS.Workbook, nom: string, t: T, ambTutor: boolean) {
  const full = llibre.addWorksheet(nom);
  full.columns = [
    { header: t("excel.llegenda.columna"), key: "columna", width: 30 },
    { header: t("excel.llegenda.significat"), key: "significat", width: 100 },
  ];
  const files: [string, string][] = [
    [t("panell.col.alumne"), t("panell.llegenda.alumne")],
    ...(ambTutor ? [[t("panell.col.tutor"), t("panell.llegenda.tutor")] as [string, string]] : []),
    [t("panell.col.fase"), t("panell.llegenda.fase")],
    [t("excel.activitat"), t("panell.llegenda.activitat")],
    [t("panell.col.paraules"), t("panell.llegenda.paraules")],
    [t("panell.col.sessions"), t("panell.llegenda.sessions")],
    [t("excel.nivell"), `${t("panell.llegenda.nivell")} 0 ${t("nivell.0")} · 1 ${t("nivell.1")} · 2 ${t("nivell.2")} · 3 ${t("nivell.3")}.`],
    [t("excel.lliurat"), t("panell.llegenda.lliurament")],
    [t("excel.sense_activitat"), t("curs.llegenda")],
    ["", t("panell.llegenda.intro")],
    ["", t("excel.llegenda.dates")],
  ];
  for (const [columna, significat] of files) full.addRow({ columna, significat });
  full.getRow(1).font = { bold: true };
  full.getColumn("significat").alignment = { wrapText: true, vertical: "top" };
  full.getColumn("columna").alignment = { vertical: "top" };
}

export interface DadesExcel {
  /** Un full per grup. Amb un sol grup sense nom, el full es diu «Panell». */
  grups: { nom: string; files: FilaPanell[] }[];
  sessions: (SessioIa & { alumne_nom: string })[];
  ambTutor: boolean;
}

export async function llibrePanell(d: DadesExcel, t: T, ara: Date = new Date()): Promise<Buffer> {
  const llibre = new ExcelJS.Workbook();
  llibre.creator = LLOC.nom;
  llibre.created = ara;
  llibre.title = t("panell.titol");
  const usats = new Set<string>();
  for (const g of d.grups) fullPanell(llibre, nomFull(g.nom, usats), g.files, t, ara, d.ambTutor);
  fullSessions(llibre, nomFull(t("excel.full_sessions"), usats), d.sessions, t);
  fullLlegenda(llibre, nomFull(t("excel.full_llegenda"), usats), t, d.ambTutor);
  return Buffer.from(await llibre.xlsx.writeBuffer());
}
