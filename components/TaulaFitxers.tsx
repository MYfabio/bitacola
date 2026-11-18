import type { FitxerTreball } from "@/lib/db/tipus";
import { fa, formatNombre, type Idioma, type T } from "@/lib/i18n";
import { IconaTipus } from "./Etiquetes";

/** El que Bitàcola ha trobat a la carpeta de la tasca, com una llista de Drive. */
export function TaulaFitxers({ fitxers, idioma, t }: { fitxers: FitxerTreball[]; idioma: Idioma; t: T }) {
  return (
    <div className="taula-embolcall">
      <table className="taula taula--fitxes">
        <thead>
          <tr>
            <th>{t("fitxers.nom")}</th>
            <th>{t("fitxers.tipus")}</th>
            <th>{t("fitxers.modificat")}</th>
            <th className="num">{t("fitxers.paraules")}</th>
          </tr>
        </thead>
        <tbody>
          {fitxers.map((f) => (
            <tr key={f.id}>
              <td className="principal-cel"><span className="nom-fitxer"><IconaTipus tipus={f.tipus} /><span>{f.nom}</span></span></td>
              <td data-etiqueta={t("fitxers.tipus")}>{t(`tipus.${f.tipus}`)}</td>
              <td data-etiqueta={t("fitxers.modificat")}>{f.modificat_a ? fa(idioma, f.modificat_a) : "—"}</td>
              <td className="num" data-etiqueta={t("fitxers.paraules")}>{f.paraules === null ? "—" : formatNombre(idioma, f.paraules)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
