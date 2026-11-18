/**
 * El que pot fer l'alumne amb els seus treballs. Cada funció comprova els
 * permisos abans de tocar res (lib/auth/permisos.ts): les accions de servidor
 * només hi passen la sessió. Sense dependències de Next: es prova amb la base
 * de dades de tests.
 */
import { z } from "zod";
import { VERSIO_BENVINGUDA } from "@/config/lloc";
import { ErrorPermis, exigeix, exigeixEscriptura, potEscriureAlTreball, potVeureTreball, teRol } from "@/lib/auth/permisos";
import { declaracioDelTreball, desarDeclaracio } from "@/lib/db/lliuraments";
import { crearSessioIa } from "@/lib/db/registre-ia";
import { desarAcceptacio, registrarAccio } from "@/lib/db/registre";
import { canviarFase, canviarTitol, treballPerId, treballsDeAlumne, type TreballAmbGrup } from "@/lib/db/treballs";
import type { Centre, Db, SessioIa, Treball, Usuari } from "@/lib/db/tipus";
import { CAMPS_DECLARACIO, DECISIONS, esFaseDe, FASES, USOS, type ContingutDeclaracio, type Fase, type Nivell } from "@/lib/domini";
import { avuiIso } from "@/lib/i18n";
import { empremta, signar, verificar } from "@/lib/xifrat";

export interface ActorComplet {
  usuari: Usuari;
  centre: Centre;
}

/** Treballs del curs actiu de l'alumne: un per tasca importada (buit si encara no n'hi ha cap). */
export async function treballsPropis(db: Db, a: ActorComplet): Promise<TreballAmbGrup[]> {
  if (!teRol(a, "alumne")) return [];
  return treballsDeAlumne(db, a.centre.id, a.usuari.id, a.centre.curs_actiu);
}

/**
 * El treball que l'alumne té obert: el que ha triat, si és seu i del curs
 * actiu; si no, el primer (el TR, si en té). null si no en té cap.
 */
export async function treballPropi(db: Db, a: ActorComplet, triat?: number | null): Promise<TreballAmbGrup | null> {
  const treballs = await treballsPropis(db, a);
  return treballs.find((t) => t.id === triat) ?? treballs[0] ?? null;
}

async function treballPerEscriure(db: Db, a: ActorComplet, treballId: number): Promise<Treball> {
  const t = await treballPerId(db, a.centre.id, treballId);
  exigeix(t !== null && potVeureTreball(a, t));
  exigeixEscriptura(a);
  exigeix(potEscriureAlTreball(a, t));
  return t;
}

export async function acceptaBenvinguda(db: Db, a: ActorComplet): Promise<void> {
  exigeixEscriptura(a);
  await desarAcceptacio(db, a.usuari.id, VERSIO_BENVINGUDA);
}

export async function canviaFase(db: Db, a: ActorComplet, treballId: number, fase: Fase): Promise<void> {
  const t = await treballPerEscriure(db, a, treballId);
  // Cada tipus de treball té les seves fases: un projecte no té «treball de camp» del TR.
  if (!esFaseDe(t.tipus, fase)) throw new ErrorValidacio(["fase"]);
  await canviarFase(db, a.centre.id, t.id, fase);
}

export async function canviaTitol(db: Db, a: ActorComplet, treballId: number, titol: string): Promise<void> {
  const t = await treballPerEscriure(db, a, treballId);
  await canviarTitol(db, a.centre.id, t.id, titol.trim());
}

// ─── Registre de sessions ────────────────────────────────────────────────

/**
 * Segell del que A1 ha detectat (avisos i dades personals), signat pel
 * servidor. L'alumne pot corregir la proposta, però no pot treure un avís
 * editant el formulari: en desar, els avisos surten del segell.
 */
interface Segell {
  h: string;
  avisos: string[];
  dp: boolean;
  exp: number;
}

export function creaSegell(resum: string, avisos: string[], dadesPersonals: boolean): string {
  return signar({ h: empremta(resum.trim()), avisos, dp: dadesPersonals, exp: Date.now() + 6 * 3600 * 1000 } satisfies Segell);
}

const EsquemaSessio = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  eina: z.string().trim().min(1).max(80),
  fase: z.enum(FASES),
  us: z.array(z.enum(USOS)).min(1).max(USOS.length),
  nivell: z.number().int().min(0).max(3),
  preguntes: z.array(z.string().trim().min(1).max(600)).max(12),
  decisio_alumne: z.enum(DECISIONS),
  nota_propia: z.string().trim().max(1000),
  resum_original: z.string().max(12000),
  segell: z.string().max(4000).optional(),
});
export type EntradaSessio = z.input<typeof EsquemaSessio>;

export class ErrorValidacio extends Error {
  constructor(public camps: string[]) {
    super("validacio");
  }
}

export async function desaSessio(db: Db, a: ActorComplet, treballId: number, entrada: unknown): Promise<SessioIa> {
  const t = await treballPerEscriure(db, a, treballId);
  const r = EsquemaSessio.safeParse(entrada);
  if (!r.success) throw new ErrorValidacio(Array.from(new Set(r.error.issues.map((i) => String(i.path[0])))));
  const s = r.data;
  // Una sessió no pot ser del futur.
  if (s.data > avuiIso()) throw new ErrorValidacio(["data"]);
  if (!esFaseDe(t.tipus, s.fase)) throw new ErrorValidacio(["fase"]);

  const resum = s.resum_original.trim();
  const segell = verificar<Segell>(s.segell);
  const segellValid = Boolean(segell && resum && segell.h === empremta(resum) && segell.exp > Date.now());
  return crearSessioIa(db, t.id, {
    data: s.data, eina: s.eina, fase: s.fase, us: Array.from(new Set(s.us)), nivell: s.nivell as Nivell,
    preguntes: s.preguntes, decisio_alumne: s.decisio_alumne, nota_propia: s.nota_propia,
    resum_original: resum,
    origen: segellValid ? "resum" : "manual",
    dades_personals: segellValid ? segell!.dp : false,
    avisos: segellValid ? segell!.avisos : [],
  });
}

// ─── Declaració final ────────────────────────────────────────────────────

const EsquemaDeclaracio = z.object({
  contingut: z.object(Object.fromEntries(CAMPS_DECLARACIO.map((c) => [c, z.string().trim().max(4000).optional()])) as Record<(typeof CAMPS_DECLARACIO)[number], z.ZodOptional<z.ZodString>>),
  sense_dades_tercers: z.boolean(),
  signar: z.boolean(),
  nom_signatura: z.string().trim().max(120),
});

/**
 * Desa l'esborrany de la declaració o la signa (casella + nom). Per signar
 * cal haver omplert tots els apartats i confirmar les dades de tercers.
 */
export async function desaDeclaracio(db: Db, a: ActorComplet, treballId: number, entrada: unknown): Promise<"desada" | "signada"> {
  const t = await treballPerEscriure(db, a, treballId);
  const r = EsquemaDeclaracio.safeParse(entrada);
  if (!r.success) throw new ErrorValidacio(["contingut"]);
  const d = r.data;
  const contingut: ContingutDeclaracio = {};
  for (const c of CAMPS_DECLARACIO) contingut[c] = d.contingut[c] ?? "";
  if (d.signar) {
    const buits = CAMPS_DECLARACIO.filter((c) => !contingut[c]);
    if (buits.length) throw new ErrorValidacio(buits);
    if (!d.sense_dades_tercers) throw new ErrorValidacio(["sense_dades_tercers"]);
    if (d.nom_signatura.length < 3) throw new ErrorValidacio(["nom_signatura"]);
  }
  const resultat = await desarDeclaracio(db, t.id, {
    contingut, sense_dades_tercers: d.sense_dades_tercers, nom_signatura: d.signar ? d.nom_signatura : null,
  });
  if (resultat === "ja_signada") throw new ErrorPermis("permis");
  if (resultat === "signada") await registrarAccio(db, a.centre.id, a.usuari.id, "signa_declaracio", `treball:${t.id}`);
  return resultat;
}

export { declaracioDelTreball };
