import { LLOC } from "@/config/lloc";
import type { Centre } from "@/lib/db/tipus";
import { CAMPS_DECLARACIO } from "@/lib/domini";
import { formatData, formatDataHora, formatNombre, type Idioma, type T } from "@/lib/i18n";
import type { Fitxa } from "@/lib/serveis/docent";

/**
 * Informe de l'alumne per descarregar i compartir (PDF i Word). És un model
 * neutre de blocs que després es pinta en cada format.
 *
 * Conté el que l'alumne ha registrat i el que Bitàcola ha llegit a la seva
 * carpeta: fets amb data. No conté cap anàlisi feta amb IA; quan arribi la
 * revisió assistida (fase 3) s'hi afegirà només el que el tutor hagi validat.
 */
export type Bloc =
  | { tipus: "titol"; text: string }
  | { tipus: "subtitol"; text: string }
  | { tipus: "paragraf"; text: string; suau?: boolean }
  | { tipus: "cita"; text: string }
  | { tipus: "dades"; files: [string, string][] }
  | { tipus: "taula"; capcalera: string[]; files: string[][]; amplades: number[] };

export interface Informe {
  titol: string;
  subtitol: string;
  peu: string;
  blocs: Bloc[];
  nomFitxer: string;
}

function slug(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "alumne";
}

export function informeDeFitxa(fitxa: Fitxa, centre: Centre, idioma: Idioma, t: T, ara: Date = new Date()): Informe {
  const { treball, alumne, tutor, sessions, fitxers, lliurament, declaracio } = fitxa;
  const tr = fitxers.find((f) => f.tipus === "tr") ?? null;
  const nivellMaxim = sessions.length ? Math.max(...sessions.map((s) => s.nivell)) : null;
  const blocs: Bloc[] = [];

  blocs.push({ tipus: "dades", files: [
    [t("informe.centre"), centre.nom],
    [t("informe.curs"), treball.curs],
    [t("informe.tipus"), fitxa.grup ? `${t(`treball_tipus.${treball.tipus}`)} · ${fitxa.grup.nom}` : t(`treball_tipus.${treball.tipus}`)],
    [t("alumne.treball.tutor"), tutor?.nom ?? "—"],
    [t("alumne.treball.fase"), t(`fase.${treball.fase}`)],
    [t("excel.estat"), t(`estat.${treball.estat}`)],
    [t("fitxa.paraules"), tr?.paraules == null ? "—" : formatNombre(idioma, tr.paraules)],
    [t("fitxa.sessions"), String(sessions.length)],
    [t("fitxa.nivell_maxim"), nivellMaxim === null ? "—" : `${nivellMaxim} · ${t(`nivell.${nivellMaxim as 0 | 1 | 2 | 3}`)}`],
  ] });

  blocs.push({ tipus: "titol", text: t("nav.lliurament") });
  if (lliurament) {
    blocs.push({ tipus: "dades", files: [
      [t("lliurament.lliurat_a"), formatDataHora(idioma, lliurament.lliurat_a)],
      [t("lliurament.congelat_a"), formatDataHora(idioma, lliurament.congelat_a)],
      ...(lliurament.hash_tr ? [[t("lliurament.empremta_tr"), lliurament.hash_tr] as [string, string]] : []),
      [t("lliurament.empremta_dossier"), lliurament.hash_dossier],
    ] });
  } else {
    blocs.push({ tipus: "paragraf", text: t("fitxa.no_lliurat_text"), suau: true });
  }

  blocs.push({ tipus: "titol", text: t("fitxa.cronologia") });
  if (sessions.length === 0) blocs.push({ tipus: "paragraf", text: t("fitxa.sense_sessions_text"), suau: true });
  // De la més antiga a la més recent: es llegeix com una cronologia.
  for (const s of [...sessions].reverse()) {
    blocs.push({ tipus: "subtitol", text: `${formatData(idioma, s.data)} · ${s.eina} · ${t(`fase.${s.fase}`)}` });
    blocs.push({ tipus: "paragraf", suau: true, text: [
      `${t("sessio.nivell_curt", { n: s.nivell })} · ${t(`nivell.${s.nivell}`)}`,
      `${t("sessio.us")}: ${s.us.map((u) => t(`us.${u}`)).join(", ")}`,
      `${t("sessio.decisio")}: ${t(`decisio.${s.decisio_alumne}`)}`,
    ].join("   |   ") });
    for (const p of s.preguntes) blocs.push({ tipus: "cita", text: p });
    if (s.nota_propia) blocs.push({ tipus: "paragraf", text: s.nota_propia });
    blocs.push({ tipus: "paragraf", suau: true, text: t("sessio.registrada", { data: formatDataHora(idioma, s.creat_a) }) });
  }

  blocs.push({ tipus: "titol", text: t("fitxa.fitxers") });
  if (fitxers.length === 0) {
    blocs.push({ tipus: "paragraf", text: t("fitxa.sense_fitxers_text"), suau: true });
  } else {
    blocs.push({
      tipus: "taula", amplades: [46, 20, 18, 16],
      capcalera: [t("fitxers.nom"), t("fitxers.tipus"), t("fitxers.modificat"), t("fitxers.paraules")],
      files: fitxers.map((f) => [f.nom, t(`tipus.${f.tipus}`), f.modificat_a ? formatData(idioma, f.modificat_a) : "—", f.paraules === null ? "—" : formatNombre(idioma, f.paraules)]),
    });
  }

  blocs.push({ tipus: "titol", text: t("declaracio.titol") });
  if (!declaracio) {
    blocs.push({ tipus: "paragraf", text: t("fitxa.sense_declaracio_text"), suau: true });
  } else {
    blocs.push({ tipus: "paragraf", suau: true, text: declaracio.signada_a
      ? t("declaracio.signada_text", { nom: declaracio.nom_signatura ?? "", data: formatData(idioma, declaracio.signada_a, { dateStyle: "long" }) })
      : t("informe.declaracio_esborrany") });
    CAMPS_DECLARACIO.forEach((c, i) => {
      blocs.push({ tipus: "subtitol", text: `${i + 1}. ${t(`declaracio.${c}`)}` });
      blocs.push({ tipus: "paragraf", text: declaracio.contingut[c] || t("fitxa.sense_resposta"), suau: !declaracio.contingut[c] });
    });
    blocs.push({ tipus: "paragraf", text: `${declaracio.sense_dades_tercers ? "☑" : "☐"} ${t("declaracio.sense_dades_tercers")}` });
  }

  return {
    titol: t("informe.titol"),
    subtitol: `${alumne.nom}${treball.titol ? ` · ${treball.titol}` : ""}`,
    peu: `${t("informe.peu", { data: formatDataHora(idioma, ara) })} ${LLOC.nom} · ${LLOC.domini}`,
    blocs,
    nomFitxer: `informe-${slug(alumne.nom)}`,
  };
}
