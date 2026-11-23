/**
 * Vocabulari del mòdul d'actes. Sense dependències de servidor: es pot
 * importar des de components i tests. Els textos visibles són als diccionaris.
 */

export const TIPUS_ORGAN = ["departament", "equip_docent", "coordinacio", "altre"] as const;
export type TipusOrgan = (typeof TIPUS_ORGAN)[number];

/** Dins d'un òrgan: el cap convoca i redacta les actes; els membres les veuen. */
export const ROLS_MEMBRE = ["cap", "membre"] as const;
export type RolMembre = (typeof ROLS_MEMBRE)[number];

export const MODALITATS = ["presencial", "telematica", "mixta"] as const;
export type Modalitat = (typeof MODALITATS)[number];

export const TIPUS_REUNIO = ["ordinaria", "extraordinaria"] as const;
export type TipusReunio = (typeof TIPUS_REUNIO)[number];

/** convocada → (l'acta es desa al Drive) desada → (es publica a l'arxiu) publicada. */
export const ESTATS_REUNIO = ["convocada", "desada", "publicada"] as const;
export type EstatReunio = (typeof ESTATS_REUNIO)[number];

export const ESTATS_ASSISTENCIA = ["present", "excusat", "absent"] as const;
export type EstatAssistencia = (typeof ESTATS_ASSISTENCIA)[number];

export const TIPUS_ACORD = ["acord", "tasca", "informatiu"] as const;
export type TipusAcord = (typeof TIPUS_ACORD)[number];

/** Resum d'una acta tal com queda a l'arxiu: sense noms de persones. */
export interface ResumActa {
  resum_executiu: string;
  temes_principals: string[];
  acords: { text: string; tipus: TipusAcord }[];
  tasques_pendents: string[];
  /** Data (YYYY-MM-DD) i hora (HH:MM) de la propera reunió, si l'acta la diu. Serveix per convocar-la amb un clic. */
  propera_reunio?: { data: string; hora: string | null } | null;
}

export const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
export const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Una data real (no «2026-02-31»). */
export function esDataReal(s: string): boolean {
  if (!RE_DATA.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export const LIMITS = {
  /** Punts de l'ordre del dia. */
  punts: 30,
  punt: 300,
  /** Text de l'acta que es pot escriure. */
  text: 60000,
  /** Text que es pot enviar a la IA d'una vegada (una acta normal en té uns 3.000–9.000). */
  textIa: 20000,
  comentaris: 2000,
  lloc: 200,
  motiu: 200,
  altres: 1000,
  resum: 1500,
  element: 400,
  temes: 10,
  acords: 25,
  tasques: 20,
} as const;

export function esTipusOrgan(v: unknown): v is TipusOrgan {
  return typeof v === "string" && (TIPUS_ORGAN as readonly string[]).includes(v);
}

/** Número d'acta com a la plantilla del centre: 4 → «04». */
export function numeroActa(n: number | null): string {
  return n === null ? "" : String(n).padStart(2, "0");
}

/**
 * Identificador d'una carpeta de Drive a partir del que enganxa la coordinació:
 * l'enllaç de la carpeta («…/folders/<id>»), un enllaç «?id=<id>» o l'identificador sol.
 */
export function idCarpetaDrive(valor: string): string | null {
  const s = valor.trim();
  if (!s) return null;
  const m = /\/folders\/([A-Za-z0-9_-]{10,})/.exec(s) ?? /[?&]id=([A-Za-z0-9_-]{10,})/.exec(s);
  if (m) return m[1]!;
  return /^[A-Za-z0-9_-]{10,}$/.test(s) ? s : null;
}

/** Enllaç per obrir una carpeta de Drive al navegador. */
export function urlCarpetaDrive(id: string): string {
  return `https://drive.google.com/drive/folders/${encodeURIComponent(id)}`;
}

/**
 * Comprovacions del compte de Google que la coordinació connecta per a les actes:
 *  - ha de ser del domini del centre;
 *  - no pot ser el compte de qui el connecta (seria donar accés a tot el seu Drive);
 *  - si la instal·lació fixa ACTES_COMPTE_DRIVE, ha de ser aquest.
 */
export function motiuRebuigCompteActes(correu: string, o: { domini: string; correuSessio: string; esperat?: string }): "compte_domini" | "compte_personal" | "compte_esperat" | null {
  const net = (s: string) => s.trim().toLowerCase();
  const c = net(correu);
  if (c.slice(c.lastIndexOf("@") + 1) !== net(o.domini)) return "compte_domini";
  if (c === net(o.correuSessio)) return "compte_personal";
  if (o.esperat && c !== net(o.esperat)) return "compte_esperat";
  return null;
}

/** Plantilla inicial de l'acta: un apartat per cada punt de l'ordre del dia. */
export function plantillaText(punts: string[]): string {
  return punts.map((p, i) => `${i + 1}. ${p}\n\n`).join("\n");
}
