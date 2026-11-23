import { z } from "zod";
import { TIPUS_ACORD } from "@/lib/actes/domini";
import { DECISIONS, FASES_ALTRE, FASES_TR, USOS, type Decisio, type Fase, type Nivell, type TipusTreball, type Us } from "@/lib/domini";

/**
 * Esquema de sortida d'A1 (guia tècnica, secció 5). Tota sortida d'un agent
 * es valida amb el seu esquema abans de fer-ne res. Les fases que admet
 * depenen del tipus de treball: un projecte no té «marc teòric» del TR.
 */
function esquema<F extends readonly [Fase, ...Fase[]]>(fases: F) {
  return z.object({
    data: z.string().nullable().describe("Data de la sessió, YYYY-MM-DD, o null"),
    eina: z.string().nullable(),
    fase: z.enum(fases).nullable(),
    us: z.array(z.enum(USOS)),
    nivell: z.enum(["0", "1", "2", "3"]).nullable(),
    preguntes: z.array(z.string()).describe("Preguntes principals de l'alumne, copiades literalment"),
    decisio_alumne: z.enum(DECISIONS).nullable(),
    dades_personals_detectades: z.boolean(),
    avisos: z.array(z.string()),
  });
}

const ESQUEMES = { tr: esquema(FASES_TR), altre: esquema(FASES_ALTRE) };

export function esquemaA1(tipus: TipusTreball) {
  return ESQUEMES[tipus];
}

export type SortidaA1 = Omit<z.infer<(typeof ESQUEMES)["tr"]>, "fase"> & { fase: Fase | null };

/** Proposta d'A1 ja neta, que l'alumne revisa i confirma. */
export interface PropostaSessio {
  data: string | null;
  eina: string | null;
  fase: Fase | null;
  us: Us[];
  nivell: Nivell | null;
  preguntes: string[];
  decisio_alumne: Decisio | null;
  dades_personals: boolean;
  avisos: string[];
}

// ─── Actes de reunió ─────────────────────────────────────────────────────

/** Revisió de redacció: només el text proposat. */
/** Resum per a l'entrevista amb la família: tres llistes curtes, sense noms. */
export const esquemaInformeFamilia = z.object({
  punts_forts: z.array(z.string()).describe("El que va bé, amb les matèries; com a molt 5"),
  a_millorar: z.array(z.string()).describe("El que cal millorar, amb les matèries; com a molt 5"),
  propostes: z.array(z.string()).describe("Propostes per parlar amb la família; com a molt 4"),
});
export type SortidaInformeFamilia = z.infer<typeof esquemaInformeFamilia>;

export const esquemaRevisioActa = z.object({
  text: z.string().describe("L'acta amb la redacció millorada, amb la mateixa informació i estructura"),
});

/** Resum per a l'arxiu del centre. Sense noms de persones. */
export const esquemaResumActa = z.object({
  resum_executiu: z.string().describe("Dues o tres frases, sense noms de persones"),
  temes_principals: z.array(z.string()),
  acords: z.array(z.object({ text: z.string(), tipus: z.enum(TIPUS_ACORD) })),
  tasques_pendents: z.array(z.string()),
  propera_reunio: z.object({
    data: z.string().describe("YYYY-MM-DD"),
    hora: z.string().nullable().describe("HH:MM, o null si l'acta no la diu"),
  }).nullable().optional().describe("Només si l'acta diu la data de la propera reunió; si no, null"),
});

function dataValida(s: string | null, avui: string): string | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return null;
  // Una sessió no pot ser del futur.
  return s > avui ? null : s;
}

export function aProposta(s: SortidaA1, avui: string): PropostaSessio {
  return {
    data: dataValida(s.data, avui),
    eina: s.eina?.trim().slice(0, 80) || null,
    fase: s.fase,
    us: Array.from(new Set(s.us)),
    nivell: s.nivell === null ? null : (Number(s.nivell) as Nivell),
    preguntes: s.preguntes.map((p) => p.trim()).filter(Boolean).slice(0, 12).map((p) => p.slice(0, 600)),
    decisio_alumne: s.decisio_alumne,
    dades_personals: s.dades_personals_detectades,
    avisos: s.avisos.map((a) => a.trim()).filter(Boolean).slice(0, 5).map((a) => a.slice(0, 300)),
  };
}
