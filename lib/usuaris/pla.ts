/**
 * Què canviaria a Bitàcola si s'aplica la fulla d'usuaris. Funció pura: rep la
 * fulla i l'estat actual del centre i torna la llista de canvis, que es pot
 * ensenyar abans d'aplicar-la. Res no es toca sense que algú ho confirmi.
 *
 * Regles:
 *  - el professorat de la fulla entra com a docent, més els rols que hi tingui
 *    marcats (la direcció entra amb el rol de coordinació: veu el mateix);
 *  - qui té rol de professorat a Bitàcola i ja no surt a la fulla queda
 *    desactivat (no pot entrar), però no s'esborra res seu;
 *  - el tutor d'un TR o d'un grup de tutoria no perd el rol de tutor encara que
 *    la fulla no el marqui: perdria l'accés als seus alumnes;
 *  - qui aplica la fulla no es pot treure a si mateix la gestió;
 *  - els correus de COORDINACIO_EMAILS (els configura el servidor) no es toquen;
 *  - els departaments de la fulla són òrgans d'actes: es creen si no hi són i
 *    els seus membres (i el cap) són els que diu la fulla;
 *  - l'alumnat només s'afegeix: la fulla mai no en dona ningú de baixa.
 */
import type { RolMembre, TipusOrgan } from "@/lib/actes/domini";
import { dominiDe, ROLS, type Rol } from "@/lib/domini";
import type { FullUsuaris } from "./full";

export interface UsuariActual {
  id: number;
  correu: string;
  nom: string;
  rols: Rol[];
  actiu: boolean;
}

export interface EstatActual {
  domini: string;
  /** Qui aplica la fulla. */
  actorId: number;
  usuaris: UsuariActual[];
  /** Tutors d'algun TR o grup de tutoria (no perden el rol de tutor). */
  ambAlumnes: number[];
  /** Correus que el servidor fa entrar sempre amb coordinació. */
  correusFixos: string[];
  /** Correus de la fulla que ja pertanyen a un altre centre. */
  altresCentres: string[];
  organs: { id: number; nom: string; tipus: TipusOrgan }[];
  membres: { organ_id: number; usuari_id: number; rol: RolMembre }[];
}

export interface Persona {
  correu: string;
  nom: string;
}

export type MotiuAvis =
  | "sense_correu" | "correu_invalid" | "fora_domini" | "altre_centre" | "repetit"
  | "tambe_professorat" | "conserva_tutor" | "tu_mateix";

export interface Avis extends Persona {
  full: "professorat" | "alumnat";
  fila: number;
  motiu: MotiuAvis;
}

export interface MembreDepartament extends Persona {
  departament: string;
  cap: boolean;
}

export interface Pla {
  altes: (Persona & { rols: Rol[] })[];
  canvisRols: (Persona & { usuari_id: number; abans: Rol[]; despres: Rol[] })[];
  reactivacions: (Persona & { usuari_id: number; rols: Rol[] })[];
  baixes: (Persona & { usuari_id: number; rols: Rol[] })[];
  departamentsNous: string[];
  membresNous: MembreDepartament[];
  membresCanvi: MembreDepartament[];
  membresFora: (MembreDepartament & { usuari_id: number; organ_id: number })[];
  alumnesNous: Persona[];
  avisos: Avis[];
}

const ROLS_PROFESSORAT_GESTIONATS: readonly Rol[] = ["docent", "tutor", "coordinacio", "admin"];
const CORREU = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Rols en l'ordre de sempre, sense repeticions: així es poden comparar. */
export function ordena(rols: Iterable<Rol>): Rol[] {
  const s = new Set(rols);
  return ROLS.filter((r) => s.has(r));
}

const iguals = (a: Rol[], b: Rol[]) => a.length === b.length && a.every((r, i) => r === b[i]);

/** Nom de departament comparable (els òrgans no es poden repetir sense distingir majúscules). */
const clauDept = (nom: string) => nom.trim().replace(/\s+/g, " ").toLowerCase();

export function planifica(full: FullUsuaris, e: EstatActual): Pla {
  const pla: Pla = {
    altes: [], canvisRols: [], reactivacions: [], baixes: [], departamentsNous: [],
    membresNous: [], membresCanvi: [], membresFora: [], alumnesNous: [], avisos: [],
  };
  const perCorreu = new Map(e.usuaris.map((u) => [u.correu, u]));
  const ambAlumnes = new Set(e.ambAlumnes);
  const fixos = new Set(e.correusFixos);
  const altresCentres = new Set(e.altresCentres);
  const avisa = (full: Avis["full"], f: { fila: number; correu: string; nom: string }, motiu: MotiuAvis) =>
    pla.avisos.push({ full, fila: f.fila, correu: f.correu, nom: f.nom, motiu });

  /** Correu acceptable per entrar al centre; si no, l'avís corresponent. */
  const valid = (full: Avis["full"], f: { fila: number; correu: string; nom: string }, vistos: Set<string>): boolean => {
    if (!f.correu) { avisa(full, f, "sense_correu"); return false; }
    if (!CORREU.test(f.correu)) { avisa(full, f, "correu_invalid"); return false; }
    if (dominiDe(f.correu) !== e.domini) { avisa(full, f, "fora_domini"); return false; }
    if (altresCentres.has(f.correu)) { avisa(full, f, "altre_centre"); return false; }
    if (vistos.has(f.correu)) { avisa(full, f, "repetit"); return false; }
    vistos.add(f.correu);
    return true;
  };

  // ─── Professorat ──────────────────────────────────────────────────────
  const delProfessorat = new Set<string>();
  /** Departament → persones (correu → és cap). */
  const departaments = new Map<string, { nom: string; persones: Map<string, { nom: string; cap: boolean }> }>();

  for (const f of full.professorat) {
    if (!valid("professorat", f, delProfessorat)) continue;
    const u = perCorreu.get(f.correu);
    const rols = new Set<Rol>(["docent"]);
    if (f.tutor) rols.add("tutor");
    else if (u?.rols.includes("tutor") && ambAlumnes.has(u.id)) {
      rols.add("tutor");
      avisa("professorat", f, "conserva_tutor");
    }
    if (f.coordinacio || f.direccio || fixos.has(f.correu)) rols.add("coordinacio");
    if (f.admin) rols.add("admin");
    if (u && u.id === e.actorId && !rols.has("coordinacio") && !rols.has("admin")) {
      for (const r of u.rols) if (r === "coordinacio" || r === "admin") rols.add(r);
      avisa("professorat", f, "tu_mateix");
    }
    const despres = ordena(rols);
    const nom = f.nom || u?.nom || "";
    if (!u) pla.altes.push({ correu: f.correu, nom, rols: despres });
    else if (!u.actiu) pla.reactivacions.push({ usuari_id: u.id, correu: f.correu, nom, rols: despres });
    else if (!iguals(ordena(u.rols), despres)) pla.canvisRols.push({ usuari_id: u.id, correu: f.correu, nom, abans: ordena(u.rols), despres });

    if (f.departament.trim()) {
      const k = clauDept(f.departament);
      const d = departaments.get(k) ?? { nom: f.departament.trim().replace(/\s+/g, " "), persones: new Map() };
      d.persones.set(f.correu, { nom, cap: f.cap });
      departaments.set(k, d);
    }
  }

  // Qui té rol de professorat i ja no surt a la fulla: baixa (mai qui aplica, ni els correus fixos).
  for (const u of e.usuaris) {
    if (!u.actiu || delProfessorat.has(u.correu) || fixos.has(u.correu)) continue;
    if (!u.rols.some((r) => ROLS_PROFESSORAT_GESTIONATS.includes(r))) continue;
    if (u.id === e.actorId) { avisa("professorat", { fila: 0, correu: u.correu, nom: u.nom }, "tu_mateix"); continue; }
    pla.baixes.push({ usuari_id: u.id, correu: u.correu, nom: u.nom, rols: ordena(u.rols) });
  }

  // ─── Departaments (òrgans d'actes) ────────────────────────────────────
  const organsPerNom = new Map(e.organs.map((o) => [clauDept(o.nom), o]));
  const correuDe = new Map(e.usuaris.map((u) => [u.id, u]));
  for (const [k, d] of departaments) {
    const organ = organsPerNom.get(k);
    if (!organ) pla.departamentsNous.push(d.nom);
    const nomDept = organ?.nom ?? d.nom;
    const actuals = new Map(
      (organ ? e.membres.filter((m) => m.organ_id === organ.id) : [])
        .map((m) => [correuDe.get(m.usuari_id)?.correu ?? "", m] as const),
    );
    for (const [correu, p] of d.persones) {
      const ara = actuals.get(correu);
      if (!ara) pla.membresNous.push({ departament: nomDept, correu, nom: p.nom, cap: p.cap });
      else if ((ara.rol === "cap") !== p.cap) pla.membresCanvi.push({ departament: nomDept, correu, nom: p.nom, cap: p.cap });
    }
    for (const [correu, m] of actuals) {
      if (d.persones.has(correu)) continue;
      const u = correuDe.get(m.usuari_id);
      pla.membresFora.push({ departament: nomDept, correu, nom: u?.nom ?? "", cap: m.rol === "cap", usuari_id: m.usuari_id, organ_id: m.organ_id });
    }
  }

  // ─── Alumnat: només altes ─────────────────────────────────────────────
  const delAlumnat = new Set<string>();
  for (const f of full.alumnat) {
    if (f.correu && delProfessorat.has(f.correu)) { avisa("alumnat", f, "tambe_professorat"); continue; }
    if (!valid("alumnat", f, delAlumnat)) continue;
    if (!perCorreu.has(f.correu)) pla.alumnesNous.push({ correu: f.correu, nom: f.nom });
  }

  return pla;
}

/** Quants canvis aplicaria (els avisos no compten: són coses que no es faran). */
export function nombreDeCanvis(p: Pla): number {
  return p.altes.length + p.canvisRols.length + p.reactivacions.length + p.baixes.length + p.departamentsNous.length
    + p.membresNous.length + p.membresCanvi.length + p.membresFora.length + p.alumnesNous.length;
}
