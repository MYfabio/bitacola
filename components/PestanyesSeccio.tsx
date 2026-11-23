import Link from "next/link";
import type { Rol } from "@/lib/domini";
import type { T } from "@/lib/i18n";
import { pestanyesDe, type Seccio } from "@/lib/menu";

/**
 * Pestanyes de dalt de les pantalles de Coordinació i de Configuració: al menú
 * lateral hi ha una sola entrada per secció i aquí es tria la pantalla.
 */
export function PestanyesSeccio({ seccio, actual, rols, t }: { seccio: Seccio; actual: string; rols: readonly Rol[]; t: T }) {
  const pestanyes = pestanyesDe(seccio, rols);
  if (pestanyes.length < 2) return null;
  return (
    <nav className="pestanyes" aria-label={t(seccio === "configuracio" ? "nav.grup_config" : "rol.coordinacio")}>
      {pestanyes.map((p) => (
        <Link key={p.href} href={p.href} className="pestanya" aria-current={p.href === actual ? "page" : undefined}>
          {t(p.clau)}
        </Link>
      ))}
    </nav>
  );
}
