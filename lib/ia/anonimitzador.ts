/**
 * A0, part per codi: substitueix dades personals abans de qualsevol crida a
 * la IA. La taula de substitucions es queda al servidor i només viu el temps
 * de la petició.
 *
 * Què cobreix: correus, telèfons, DNI/NIE i els noms complets de les persones
 * properes al treball (alumne, tutor i companys de grup).
 * Què NO cobreix: noms de pila sols («Marc», «Font») ni persones que no són a
 * la llista (entrevistats, familiars). Molts noms són també paraules
 * corrents i substituir-los trencaria el text; aquest repàs el farà la segona
 * capa d'A0 amb el model petit (fase 3).
 */

export interface Substitucio {
  marcador: string;
  original: string;
  tipus: "persona" | "correu" | "telefon" | "document";
}

export interface TextAnonim {
  text: string;
  taula: Substitucio[];
}

const RE_CORREU = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/gu;
// DNI (8 xifres + lletra) i NIE (X/Y/Z + 7 xifres + lletra).
const RE_DOCUMENT = /\b(?:\d{8}[-\s]?[A-Za-z]|[XYZxyz][-\s]?\d{7}[-\s]?[A-Za-z])\b/g;
// Telèfons de 9 xifres (amb prefix +34 opcional i separadors).
const RE_TELEFON = /(?<![\d.,])(?:\+34[\s.-]?)?[6789]\d{2}(?:[\s.-]?\d{3}){2}(?![\d])|(?<![\d.,])(?:\+34[\s.-]?)?[6789]\d(?:[\s.-]?\d{2}){3}[\s.-]?\d(?![\d])/g;

const ETIQUETA: Record<Substitucio["tipus"], string> = { persona: "PERSONA", correu: "CORREU", telefon: "TELEFON", document: "DOCUMENT" };

function senseAccents(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "");
}

function escapa(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Patró que troba un nom sense distingir majúscules, accents ni espais repetits. */
function patroNom(nom: string): RegExp | null {
  const parts = nom.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return null;
  const cos = parts
    .map((p) => Array.from(senseAccents(p)).map((c) => (/\p{L}/u.test(c) ? `${escapa(c)}\\p{M}*` : escapa(c))).join(""))
    .join("\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${cos}(?![\\p{L}\\p{N}])`, "giu");
}

/** Variants d'un nom complet: sencer i «nom + primer cognom». */
function variants(nom: string): string[] {
  const parts = nom.trim().split(/\s+/).filter(Boolean);
  const out = [parts.join(" ")];
  if (parts.length > 2) out.push(parts.slice(0, 2).join(" "));
  return out;
}

export function anonimitza(text: string, noms: string[] = []): TextAnonim {
  const taula: Substitucio[] = [];
  const perClau = new Map<string, string>();
  const comptador: Record<Substitucio["tipus"], number> = { persona: 0, correu: 0, telefon: 0, document: 0 };

  const marcador = (tipus: Substitucio["tipus"], original: string, clau: string): string => {
    const k = `${tipus}:${clau}`;
    let m = perClau.get(k);
    if (!m) {
      comptador[tipus] += 1;
      m = `[${ETIQUETA[tipus]}_${comptador[tipus]}]`;
      perClau.set(k, m);
      taula.push({ marcador: m, original, tipus });
    }
    return m;
  };

  let out = text.normalize("NFC");
  out = out.replace(RE_CORREU, (m) => marcador("correu", m, m.toLowerCase()));
  out = out.replace(RE_DOCUMENT, (m) => marcador("document", m, m.replace(/[-\s]/g, "").toUpperCase()));
  out = out.replace(RE_TELEFON, (m) => marcador("telefon", m, m.replace(/\D/g, "").slice(-9)));

  // Els noms més llargs primer: «Marta Pons Vila» abans que «Marta Pons».
  const candidats = noms.flatMap((n) => variants(n).map((v) => ({ variant: v, persona: senseAccents(n).toLowerCase().trim() })))
    .sort((a, b) => b.variant.length - a.variant.length);
  for (const c of candidats) {
    const re = patroNom(c.variant);
    if (!re) continue;
    out = out.normalize("NFD").replace(re, (m) => marcador("persona", m.normalize("NFC"), c.persona)).normalize("NFC");
  }
  return { text: out, taula };
}

/** Torna a posar els originals en un text que ve de la IA (per ensenyar-lo al seu autor). */
export function restaura(text: string, taula: Substitucio[]): string {
  let out = text;
  for (const s of taula) out = out.split(s.marcador).join(s.original);
  return out;
}
