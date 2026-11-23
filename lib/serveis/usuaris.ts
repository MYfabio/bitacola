/**
 * Gestió d'usuaris des de la fulla del centre: enllaçar-la, llegir-la, veure
 * què canviaria i aplicar-ho. Ho fan la coordinació o l'admin. Sense
 * dependències de Next: el Drive arriba com a client (simulat als tests).
 */
import { createHash } from "node:crypto";
import { ErrorPermis, exigeix, exigeixEscriptura, potGestionarUsuaris } from "@/lib/auth/permisos";
import { aplicaPla, configFullUsuaris, desaFullUsuaris, estatPerPla, type ConfigFull } from "@/lib/db/full-usuaris";
import { registrarAccio } from "@/lib/db/registre";
import type { Db } from "@/lib/db/tipus";
import { normalitzaCorreu } from "@/lib/domini";
import { ErrorGoogle } from "@/lib/google/api";
import type { ClientFull } from "@/lib/google/compte-actes";
import { MIME_FULL_GOOGLE, MIME_XLSX } from "@/lib/google/drive";
import { ErrorFull, idFullDeEnllac, llegeixFull, type FullUsuaris } from "@/lib/usuaris/full";
import { nombreDeCanvis, planifica, type Pla } from "@/lib/usuaris/pla";
import type { ActorComplet } from "./alumne";
import { ErrorValidacio } from "./alumne";

/** Codi d'avís per a la pantalla a partir d'un error conegut (els altres continuen sent errors). */
export function codiAvisFull(e: unknown): string | null {
  if (e instanceof ErrorPermis) return e.codi;
  if (e instanceof ErrorFull) return `full_${e.codi}`;
  if (e instanceof ErrorValidacio) {
    for (const c of ["enllac", "format", "sense_full", "canviat"]) {
      if (e.camps.includes(c)) return c === "canviat" ? "full_canviada" : `full_${c}`;
    }
    return "validacio";
  }
  if (e instanceof ErrorGoogle) return e.codi === "invalid_grant" ? "drive_caducat" : e.codi === "servei" ? "drive_error" : "full_sense_acces";
  return null;
}

export function esFormatFull(mime: string): boolean {
  return mime === MIME_FULL_GOOGLE || mime === MIME_XLSX;
}

/** Correus que el servidor fa entrar sempre amb coordinació (no els toca la fulla). */
function correusFixos(): string[] {
  return (process.env.COORDINACIO_EMAILS ?? "").split(",").map(normalitzaCorreu).filter(Boolean);
}

export async function configFull(db: Db, a: ActorComplet): Promise<ConfigFull> {
  exigeix(potGestionarUsuaris(a));
  return configFullUsuaris(db, a.centre.id);
}

/** Desa quina és la fulla, després de comprovar que el compte de Bitàcola la veu i que és una fulla de càlcul. */
export async function enllacaFull(db: Db, a: ActorComplet, enllac: string, client: ClientFull): Promise<void> {
  exigeix(potGestionarUsuaris(a));
  exigeixEscriptura(a);
  const id = idFullDeEnllac(enllac);
  if (!id) throw new ErrorValidacio(["enllac"]);
  const info = await client.metadades(id);
  if (!esFormatFull(info.mime)) throw new ErrorValidacio(["format"]);
  await desaFullUsuaris(db, a.centre.id, { id, nom: info.nom });
  await registrarAccio(db, a.centre.id, a.usuari.id, "enllaca_full_usuaris");
}

export async function desenllacaFull(db: Db, a: ActorComplet): Promise<void> {
  exigeix(potGestionarUsuaris(a));
  exigeixEscriptura(a);
  await desaFullUsuaris(db, a.centre.id, null);
  await registrarAccio(db, a.centre.id, a.usuari.id, "desenllaca_full_usuaris");
}

/** Llegeix la fulla enllaçada del Drive del centre. */
export async function llegeixFullDelCentre(db: Db, a: ActorComplet, client: ClientFull): Promise<FullUsuaris> {
  exigeix(potGestionarUsuaris(a));
  const cfg = await configFullUsuaris(db, a.centre.id);
  if (!cfg.id) throw new ErrorValidacio(["sense_full"]);
  const info = await client.metadades(cfg.id);
  if (!esFormatFull(info.mime)) throw new ErrorValidacio(["format"]);
  return llegeixFull(await client.baixa(cfg.id, info.mime));
}

/** Empremta del pla: si entre revisar i aplicar canvia res (la fulla o Bitàcola), no s'aplica. */
export function empremta(pla: Pla): string {
  return createHash("sha256").update(JSON.stringify(pla)).digest("hex").slice(0, 32);
}

export interface Revisio {
  pla: Pla;
  empremta: string;
  canvis: number;
}

/** Què canviaria si s'aplica aquesta fulla. No toca res. */
export async function revisaFull(db: Db, a: ActorComplet, full: FullUsuaris): Promise<Revisio> {
  exigeix(potGestionarUsuaris(a));
  const correus = [...full.professorat, ...full.alumnat].map((f) => f.correu).filter(Boolean);
  const estat = await estatPerPla(db, a.centre.id, a.centre.curs_actiu, correus);
  const pla = planifica(full, { ...estat, domini: a.centre.domini_google, actorId: a.usuari.id, correusFixos: correusFixos() });
  return { pla, empremta: empremta(pla), canvis: nombreDeCanvis(pla) };
}

/**
 * Aplica la fulla, si el que es va revisar és el que s'aplicaria ara. `db` ha
 * de ser una transacció: o es fa tot o res.
 */
export async function aplicaFull(db: Db, a: ActorComplet, full: FullUsuaris, empremtaRevisada: string): Promise<Revisio> {
  exigeix(potGestionarUsuaris(a));
  exigeixEscriptura(a);
  const r = await revisaFull(db, a, full);
  if (r.empremta !== empremtaRevisada) throw new ErrorValidacio(["canviat"]);
  await aplicaPla(db, a.centre.id, r.pla);
  await registrarAccio(db, a.centre.id, a.usuari.id, "aplica_full_usuaris", `canvis:${r.canvis}`);
  return r;
}
