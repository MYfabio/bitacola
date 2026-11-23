import type { Clau, T } from "@/lib/i18n";
import { Icona } from "./Icona";
import { Snackbar } from "./Snackbar";

/** Missatges de confirmació (snackbar) que arriben per `?ok=`. */
const OK: Record<string, Clau> = {
  fase: "ok.fase",
  titol: "ok.titol",
  desada: "ok.sessio",
  esborrany: "ok.esborrany",
  signada: "ok.declaracio_signada",
  falta_signar: "ok.falta_signar",
  connectat: "ok.connectat",
  importat: "ok.importat",
  actualitzat: "ok.actualitzat",
  desconnectat: "ok.desconnectat",
  configuracio: "ok.configuracio",
  grup_esborrat: "ok.grup_esborrat",
  rols: "ok.rols",
  docent: "ok.docent",
  organ: "ok.organ",
  organ_esborrat: "ok.organ_esborrat",
  membre: "ok.membre",
  membre_tret: "ok.membre_tret",
  drive_connectat: "ok.drive_connectat",
  drive_desconnectat: "ok.drive_desconnectat",
  convocada: "ok.convocada",
  anullada: "ok.anullada",
  publicada: "ok.publicada",
  convocada_invitacio: "ok.convocada_invitacio",
  anullada_invitacio: "ok.anullada_invitacio",
  grup_tutoria: "ok.grup_tutoria",
  grup_tutoria_llegit: "ok.grup_tutoria_llegit",
  carpeta_tutoria: "ok.carpeta_tutoria",
  full_enllacada: "ok.full_enllacada",
  full_desenllacada: "ok.full_desenllacada",
  full_aplicada: "ok.full_aplicada",
  quadrant_enllacat: "ok.quadrant_enllacat",
  quadrant_desenllacat: "ok.quadrant_desenllacat",
  quadrant_llegit: "ok.quadrant_llegit",
  nom_resolt: "ok.nom_resolt",
  grup_quadrant: "ok.grup_quadrant",
  peticio_creada: "ok.peticio_creada",
  peticio_avisada: "ok.peticio_avisada",
  peticio_anullada: "ok.peticio_anullada",
  recordatori: "ok.recordatori",
  informe_respost: "ok.informe_respost",
};

/** Avisos que arriben per `?avis=` o `?error=`: sempre en to informatiu, mai vermell si no és un error del sistema. */
const AVIS: Record<string, Clau> = {
  demo: "avis.demo",
  permis: "avis.permis",
  incompleta: "avis.declaracio_incompleta",
  validacio: "avis.validacio",
  correu: "avis.correu",
  coordinacio: "avis.coordinacio",
  dates: "avis.dates",
  grup_amb_dades: "avis.grup_amb_dades",
  estat: "avis.google_estat",
  permisos: "avis.google_permisos",
  compte: "avis.google_compte",
  google: "avis.google",
  google_permis: "avis.google_permis",
  configuracio: "avis.google_configuracio",
  invalid_grant: "avis.google_caducada",
  servei: "avis.google",
  no_trobat: "avis.google",
  nom_ocupat: "avis.nom_ocupat",
  carpeta: "avis.carpeta",
  carpeta_sense_acces: "avis.carpeta_sense_acces",
  reunions: "avis.organ_amb_reunions",
  hora: "avis.hora",
  ordre_dia: "avis.ordre_dia",
  estat_reunio: "avis.estat_reunio",
  drive_caducat: "acta.drive.caducat",
  drive_carpeta: "acta.drive.carpeta",
  drive_error: "acta.drive.error",
  compte_domini: "avis.compte_domini",
  compte_personal: "avis.compte_personal",
  compte_esperat: "avis.compte_esperat",
  grup_amb_entrevistes: "avis.grup_amb_entrevistes",
  invitacio_error: "avis.invitacio_error",
  sense_calendar: "avis.sense_calendar",
  anullacio_error: "avis.anullacio_error",
  full_enllac: "avis.full_enllac",
  full_format: "avis.full_format",
  full_sense_acces: "avis.full_sense_acces",
  full_sense_compte: "avis.full_sense_compte",
  full_sense_full: "avis.full_sense_full",
  full_sense_professorat: "avis.full_sense_professorat",
  full_sense_columnes: "avis.full_sense_columnes",
  full_massa_files: "avis.full_massa_files",
  full_canviada: "avis.full_canviada",
  quadrant_sense: "avis.quadrant_sense",
  quadrant_buit: "avis.quadrant_buit",
  peticio_oberta: "avis.peticio_oberta",
  peticio_equip: "avis.peticio_equip",
  peticio_dates: "avis.peticio_dates",
  peticio_tancada: "avis.peticio_tancada",
  correu_error: "avis.correu_error",
  sense_correu: "avis.sense_correu",
};

type ParamsAvis = { ok?: string; avis?: string; error?: string; alumnes?: string; fora?: string; fitxers?: string; congelats?: string };

/** Nombre enter d'un paràmetre de la URL (només recomptes; qualsevol altra cosa s'ignora). */
function enter(v: string | undefined): number | null {
  return v !== undefined && /^\d{1,6}$/.test(v) ? Number(v) : null;
}

/** Missatge d'una lectura de Classroom amb els recomptes: quants alumnes, fitxers i còpies. */
function missatgeRecollida(params: ParamsAvis, t: T): string | null {
  const alumnes = enter(params.alumnes);
  if (alumnes !== null && (params.ok === "grup_tutoria" || params.ok === "grup_tutoria_llegit")) {
    const fora = enter(params.fora) ?? 0;
    return [t("ok.grup_tutoria_detall", { alumnes }), ...(fora > 0 ? [t("ok.fora_domini", { n: fora })] : [])].join(" ");
  }
  if (alumnes === null || (params.ok !== "importat" && params.ok !== "actualitzat")) return null;
  const parts = [t(params.ok === "importat" ? "ok.importat_detall" : "ok.actualitzat_detall", { alumnes, fitxers: enter(params.fitxers) ?? 0 })];
  const congelats = enter(params.congelats) ?? 0;
  if (congelats > 0) parts.push(t("ok.congelats", { n: congelats }));
  const fora = enter(params.fora) ?? 0;
  if (fora > 0) parts.push(t("ok.fora_domini", { n: fora }));
  return parts.join(" ");
}

export function Avisos({ params, t }: { params: ParamsAvis; t: T }) {
  const clauOk = params.ok ? OK[params.ok] : undefined;
  const codiAvis = params.avis ?? params.error;
  const clauAvis = codiAvis ? AVIS[codiAvis] : undefined;
  const recollida = missatgeRecollida(params, t);
  return (
    <>
      {clauAvis ? <p className="avis avis--ambre" role="alert"><Icona nom="info" /><span>{t(clauAvis)}</span></p> : null}
      <Snackbar missatge={recollida ?? (clauOk ? t(clauOk) : null)} />
    </>
  );
}
