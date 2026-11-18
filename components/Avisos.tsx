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
};

type ParamsAvis = { ok?: string; avis?: string; error?: string; alumnes?: string; fora?: string; fitxers?: string; congelats?: string };

/** Nombre enter d'un paràmetre de la URL (només recomptes; qualsevol altra cosa s'ignora). */
function enter(v: string | undefined): number | null {
  return v !== undefined && /^\d{1,6}$/.test(v) ? Number(v) : null;
}

/** Missatge d'una lectura de Classroom amb els recomptes: quants alumnes, fitxers i còpies. */
function missatgeRecollida(params: ParamsAvis, t: T): string | null {
  const alumnes = enter(params.alumnes);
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
