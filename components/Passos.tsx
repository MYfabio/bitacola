import { fasesDe, type Fase, type TipusTreball } from "@/lib/domini";
import type { T } from "@/lib/i18n";
import { Icona } from "./Icona";

/**
 * Les fases del treball, amb l'actual marcada: les set del TR o les sis
 * generals dels altres treballs, segons el tipus.
 */
export function Passos({ fase, tipus, t }: { fase: Fase; tipus: TipusTreball; t: T }) {
  const fases = fasesDe(tipus);
  const actual = fases.indexOf(fase);
  return (
    <ol className="passos" aria-label={t("fase.titol")}>
      {fases.map((f, i) => (
        <li key={f} className={`pas${i < actual ? " pas--fet" : i === actual ? " pas--actual" : ""}`} aria-current={i === actual ? "step" : undefined}>
          <span className="pas__punt">{i < actual ? <Icona nom="check" mida="petita" /> : i + 1}</span>
          <span>{t(`fase.${f}`)}</span>
        </li>
      ))}
    </ol>
  );
}
