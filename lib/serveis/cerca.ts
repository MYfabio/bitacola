/**
 * Cercador del professorat. Regla única: només troba el que aquesta persona ja
 * pot veure a les seves pantalles, amb les mateixes funcions de permís.
 *
 *  - Alumnat i entrevistes: només el tutor, i només els alumnes dels seus grups
 *    de tutoria del curs actiu. De l'entrevista en surt la data i el canal; el
 *    text no és a Bitàcola.
 *  - Actes: les reunions dels seus òrgans (la coordinació, totes). Es busca al
 *    que Bitàcola guarda (convocatòria i resum sense noms), mai dins dels
 *    documents del Drive. L'enllaç a l'acta completa no surt a la llista: és a
 *    la fitxa de la reunió, i només per a qui la redacta.
 *  - Informes: les peticions obertes que aquest docent ha de respondre.
 */
import { esDataReal } from "@/lib/actes/domini";
import { esDelProfessorat, exigeix, potGestionarOrgans, potVeureReunio, teRol } from "@/lib/auth/permisos";
import { consultaBuida, conteTotes, dinsDelPeriode, esDelDia, fragment, interpretaConsulta, LIMITS_CERCA } from "@/lib/cerca/text";
import { membresiesDe, reunionsDe, type Reunio } from "@/lib/db/actes";
import { peticionsDelDocent, type PeticioDelDocent } from "@/lib/db/informes";
import type { Db } from "@/lib/db/tipus";
import { entrevistesDelsAlumnes } from "@/lib/db/tutoria";
import type { Canal } from "@/lib/tutoria/domini";
import type { ActorComplet } from "./alumne";
import { panellTutoria } from "./tutoria";

export const TIPUS_CERCA = ["tot", "alumnes", "actes", "informes"] as const;
export type TipusCerca = (typeof TIPUS_CERCA)[number];

export interface FiltreCerca {
  q: string;
  tipus: TipusCerca;
  /** YYYY-MM-DD o null. */
  des: string | null;
  fins: string | null;
}

/** Com a molt, resultats de cada mena a la pantalla. */
export const MAXIM_RESULTATS = 50;
/** Reunions que es llegeixen per buscar-hi (les més recents). */
const MAXIM_REUNIONS = 1000;

/** Llegeix el filtre del formulari o de la galeta: tot el que no és vàlid es descarta. */
export function llegeixFiltre(p: { q?: unknown; tipus?: unknown; des?: unknown; fins?: unknown }): FiltreCerca {
  const data = (v: unknown) => (typeof v === "string" && esDataReal(v) ? v : null);
  const tipus = typeof p.tipus === "string" && (TIPUS_CERCA as readonly string[]).includes(p.tipus) ? (p.tipus as TipusCerca) : "tot";
  return { q: typeof p.q === "string" ? p.q.trim().slice(0, LIMITS_CERCA.consulta) : "", tipus, des: data(p.des), fins: data(p.fins) };
}

/**
 * El que es busca sol ser el nom d'un alumne: no viatja a l'adreça de la pàgina
 * (quedaria a l'historial del navegador i als registres del servidor). Es desa
 * uns minuts en una galeta que només llegeix el servidor (app/(app)/cerca/accions.ts).
 */
export const GALETA_CERCA = "bitacola_cerca";
export const MINUTS_CERCA = 15;

export function filtreAGaleta(f: FiltreCerca): string {
  return JSON.stringify({ q: f.q, tipus: f.tipus, des: f.des, fins: f.fins });
}

export function filtreDeGaleta(valor: string | undefined): FiltreCerca {
  if (!valor) return llegeixFiltre({});
  try {
    const o: unknown = JSON.parse(valor);
    return llegeixFiltre(typeof o === "object" && o !== null ? o : {});
  } catch {
    return llegeixFiltre({});
  }
}

export interface AlumneTrobat {
  alumne_id: number;
  nom: string;
  correu: string;
  grup_id: number;
  grup_nom: string;
  /** Entrevistes d'aquest curs. */
  entrevistes: number;
  darrera: string | null;
  drive_url: string | null;
}

export interface EntrevistaTrobada {
  id: number;
  alumne_id: number;
  alumne_nom: string;
  grup_id: number;
  data: string;
  canal: Canal;
}

export type ReunioTrobada = Pick<Reunio, "id" | "estat" | "organ_nom" | "numero" | "curs" | "data" | "hora_inici" | "hora_fi" | "lloc" | "resum">;

export interface ActaTrobada {
  reunio: ReunioTrobada;
  /** El tros del resum o de l'ordre del dia on surt el que s'ha buscat. */
  fragment: string | null;
}

export interface ResultatCerca {
  /** No s'ha escrit res ni s'ha triat cap data: no es busca. */
  buida: boolean;
  alumnes: AlumneTrobat[];
  entrevistes: EntrevistaTrobada[];
  actes: ActaTrobada[];
  informes: PeticioDelDocent[];
  /** N'hi havia més dels que es mostren: cal afinar. */
  retallat: boolean;
  /** És tutor: pot buscar el seu alumnat. */
  esTutor: boolean;
}

function textosDeLaReunio(r: Reunio): string[] {
  const s = r.resum;
  const resum = s ? [...s.acords.map((x) => x.text), ...s.temes_principals, ...s.tasques_pendents, s.resum_executiu] : [];
  return [...resum, ...r.ordre_dia, r.comentaris].filter((x) => typeof x === "string" && x.length > 0);
}

export async function cerca(db: Db, a: ActorComplet, filtre: FiltreCerca): Promise<ResultatCerca> {
  exigeix(esDelProfessorat(a));
  const esTutor = teRol(a, "tutor");
  const consulta = interpretaConsulta(filtre.q);
  const { paraules, dia } = consulta;
  const res: ResultatCerca = { buida: false, alumnes: [], entrevistes: [], actes: [], informes: [], retallat: false, esTutor };
  if (consultaBuida(consulta) && !filtre.des && !filtre.fins) return { ...res, buida: true };
  const vol = (t: TipusCerca) => filtre.tipus === "tot" || filtre.tipus === t;
  const talla = <T>(llista: T[]): T[] => {
    if (llista.length > MAXIM_RESULTATS) res.retallat = true;
    return llista.slice(0, MAXIM_RESULTATS);
  };

  // ── Alumnat i entrevistes: només el tutor, només els seus grups d'aquest curs ──
  if (esTutor && vol("alumnes")) {
    const meus = new Map<number, AlumneTrobat>();
    for (const { grup, alumnes } of await panellTutoria(db, a)) {
      for (const x of alumnes) {
        if (meus.has(x.alumne_id)) continue;
        meus.set(x.alumne_id, {
          alumne_id: x.alumne_id, nom: x.nom || x.correu, correu: x.correu, grup_id: grup.id, grup_nom: grup.nom,
          entrevistes: x.entrevistes, darrera: x.darrera, drive_url: x.drive_url,
        });
      }
    }
    const coincideixen = Array.from(meus.values()).filter((x) => conteTotes(`${x.nom} ${x.correu.split("@")[0]} ${x.grup_nom}`, paraules));
    if (paraules.length > 0) res.alumnes = talla(coincideixen);
    const entrevistes = await entrevistesDelsAlumnes(db, a.centre.id, coincideixen.map((x) => x.alumne_id), { des: filtre.des, fins: filtre.fins, limit: MAXIM_RESULTATS * 4 });
    res.entrevistes = talla(entrevistes.filter((e) => esDelDia(e.data, dia)).map((e) => ({
      id: e.id, alumne_id: e.alumne_id, alumne_nom: e.alumne_nom || e.alumne_correu, grup_id: meus.get(e.alumne_id)!.grup_id, data: e.data, canal: e.canal,
    })));
  }

  // ── Actes: les reunions dels seus òrgans; la coordinació, totes ──
  if (vol("actes")) {
    const membresies = await membresiesDe(db, a.centre.id, a.usuari.id);
    const organs = potGestionarOrgans(a) ? null : membresies.map((m) => m.organ_id);
    const llegides = organs && organs.length === 0 ? [] : await reunionsDe(db, a.centre.id, { organs, des: filtre.des, fins: filtre.fins, limit: MAXIM_REUNIONS });
    if (llegides.length >= MAXIM_REUNIONS) res.retallat = true;
    const trobades = llegides.filter((r) => {
      if (!potVeureReunio(a, r, membresies) || !esDelDia(r.data, dia)) return false;
      return conteTotes([...textosDeLaReunio(r), r.organ_nom, r.lloc].join(" "), paraules);
    });
    res.actes = talla(trobades).map((r) => ({
      reunio: { id: r.id, estat: r.estat, organ_nom: r.organ_nom, numero: r.numero, curs: r.curs, data: r.data, hora_inici: r.hora_inici, hora_fi: r.hora_fi, lloc: r.lloc, resum: r.resum },
      fragment: fragment(textosDeLaReunio(r), paraules),
    }));
  }

  // ── Informes: el que aquest docent ha de respondre ──
  if (vol("informes")) {
    const peticions = await peticionsDelDocent(db, a.centre.id, a.usuari.id);
    res.informes = talla(peticions.filter((p) =>
      conteTotes(`${p.alumne_nom} ${p.alumne_correu.split("@")[0]} ${p.grup_nom} ${p.materies.join(" ")}`, paraules)
      && (esDelDia(p.data_entrevista, dia) || esDelDia(p.data_limit, dia))
      && dinsDelPeriode(p.data_entrevista, filtre.des, filtre.fins)));
  }

  return res;
}
