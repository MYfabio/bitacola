"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { fasesDe } from "@/lib/domini";
import { fa, formatData, formatNombre, type Clau } from "@/lib/i18n";
import { useIdioma, useT } from "@/lib/i18n/client";
import type { FilaVista } from "@/lib/panell-vista";
import { Icona } from "./Icona";

type Columna = "nom" | "tutor" | "fase" | "activitat" | "paraules" | "sessions" | "nivell" | "lliurament";
type Filtre = "tots" | "sense_activitat" | "sense_registre" | "lliurats";

const FILTRES: { id: Filtre; clau: Clau; passa: (f: FilaVista) => boolean }[] = [
  { id: "tots", clau: "panell.filtre.tots", passa: () => true },
  { id: "sense_activitat", clau: "panell.filtre.sense_activitat", passa: (f) => f.senseActivitat },
  { id: "sense_registre", clau: "panell.filtre.sense_registre", passa: (f) => f.sessions === 0 },
  { id: "lliurats", clau: "panell.filtre.lliurats", passa: (f) => f.lliuratA !== null },
];

/** Què vol dir cada columna (llegenda i ajuda en passar el ratolí). */
const DEFINICIO: Record<Columna, Clau> = {
  nom: "panell.llegenda.alumne",
  tutor: "panell.llegenda.tutor",
  fase: "panell.llegenda.fase",
  activitat: "panell.llegenda.activitat",
  paraules: "panell.llegenda.paraules",
  sessions: "panell.llegenda.sessions",
  nivell: "panell.llegenda.nivell",
  lliurament: "panell.llegenda.lliurament",
};

function valor(f: FilaVista, c: Columna): string | number {
  switch (c) {
    case "nom": return f.nom;
    case "tutor": return f.tutor ?? "";
    // L'ordre de les fases és el del tipus de treball (redacció no és al mateix lloc al TR que en un projecte).
    case "fase": return fasesDe(f.tipus).indexOf(f.fase);
    case "activitat": return f.darreraActivitat ? new Date(f.darreraActivitat).getTime() : 0;
    case "paraules": return f.paraules ?? -1;
    case "sessions": return f.sessions;
    case "nivell": return f.nivellMaxim ?? -1;
    case "lliurament": return f.lliuratA ? new Date(f.lliuratA).getTime() : 0;
  }
}

/**
 * Panell del grup: una fila per alumne, ordenable i filtrable. Descriu fets
 * (paraules, sessions, dates); no hi ha cap percentatge ni cap judici.
 */
export function TaulaPanell({ files, basFitxa, ambTutor = false }: { files: FilaVista[]; basFitxa: string; ambTutor?: boolean }) {
  const t = useT();
  const idioma = useIdioma();
  const [filtre, setFiltre] = useState<Filtre>("tots");
  const [ordre, setOrdre] = useState<{ columna: Columna; asc: boolean }>({ columna: "nom", asc: true });

  const visibles = useMemo(() => {
    const passa = FILTRES.find((x) => x.id === filtre)!.passa;
    return files.filter(passa).sort((a, b) => {
      const va = valor(a, ordre.columna);
      const vb = valor(b, ordre.columna);
      const cmp = typeof va === "string" && typeof vb === "string" ? va.localeCompare(vb, idioma) : Number(va) - Number(vb);
      return ordre.asc ? cmp : -cmp;
    });
  }, [files, filtre, ordre, idioma]);

  // La definició de cada columna surt en passar-hi el ratolí i, sempre, a la llegenda de sobre la taula.
  const cap = (columna: Columna, clau: Clau, num = false) => (
    <th className={num ? "num" : undefined} aria-sort={ordre.columna === columna ? (ordre.asc ? "ascending" : "descending") : undefined}>
      <button type="button" className="taula__ordena" title={t(DEFINICIO[columna])} onClick={() => setOrdre((o) => ({ columna, asc: o.columna === columna ? !o.asc : columna === "nom" || columna === "tutor" }))}>
        {t(clau)}
        {ordre.columna === columna ? <Icona nom={ordre.asc ? "arrow_upward" : "arrow_downward"} /> : null}
      </button>
    </th>
  );

  const columnes: { columna: Columna; clau: Clau }[] = [
    { columna: "nom", clau: "panell.col.alumne" },
    ...(ambTutor ? [{ columna: "tutor" as const, clau: "panell.col.tutor" as const }] : []),
    { columna: "fase", clau: "panell.col.fase" },
    { columna: "activitat", clau: "panell.col.activitat" },
    { columna: "paraules", clau: "panell.col.paraules" },
    { columna: "sessions", clau: "panell.col.sessions" },
    { columna: "nivell", clau: "panell.col.nivell" },
    { columna: "lliurament", clau: "panell.col.lliurament" },
  ];

  return (
    <div>
      <div className="targeta__capcalera">
        <div className="xips" role="group" aria-label={t("panell.filtre.etiqueta")}>
          {FILTRES.map((x) => (
            <button key={x.id} type="button" className="xip" aria-pressed={filtre === x.id} onClick={() => setFiltre(x.id)}>
              <Icona nom="check" />{t(x.clau)} · {files.filter(x.passa).length}
            </button>
          ))}
        </div>
      </div>
      <details className="llegenda">
        <summary><Icona nom="help" mida="petita" />{t("panell.llegenda.titol")}<Icona nom="keyboard_arrow_down" mida="petita" /></summary>
        <div className="llegenda__cos">
          <p className="suau">{t("panell.llegenda.intro")}</p>
          <dl>
            {columnes.map((c) => (
              <div key={c.columna}>
                <dt>{t(c.clau)}</dt>
                <dd>
                  {t(DEFINICIO[c.columna])}
                  {c.columna === "nivell" ? (
                    <ul className="llegenda__nivells">
                      {([0, 1, 2, 3] as const).map((n) => <li key={n}><strong>{n}</strong> {t(`nivell.${n}`)}</li>)}
                    </ul>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
          <p className="suau petit">{t("panell.llegenda.filtres")}</p>
        </div>
      </details>
      <div className="taula-embolcall">
        <table className="taula taula--fitxes">
          <thead>
            <tr>
              {cap("nom", "panell.col.alumne")}
              {ambTutor ? cap("tutor", "panell.col.tutor") : null}
              {cap("fase", "panell.col.fase")}
              {cap("activitat", "panell.col.activitat")}
              {cap("paraules", "panell.col.paraules", true)}
              {cap("sessions", "panell.col.sessions", true)}
              {cap("nivell", "panell.col.nivell", true)}
              {cap("lliurament", "panell.col.lliurament")}
            </tr>
          </thead>
          <tbody>
            {visibles.map((f) => (
              <tr key={f.id}>
                <td className="principal-cel">
                  <Link href={`${basFitxa}/${f.id}`}>{f.nom}</Link>
                  <div className="suau petit">{f.titol || t("panell.sense_titol")}</div>
                </td>
                {ambTutor ? <td data-etiqueta={t("panell.col.tutor")}>{f.tutor ?? "—"}</td> : null}
                <td data-etiqueta={t("panell.col.fase")}>{t(`fase.${f.fase}`)}</td>
                <td data-etiqueta={t("panell.col.activitat")}>
                  {f.darreraActivitat ? fa(idioma, f.darreraActivitat) : <span className="suau">{t("panell.sense_document")}</span>}
                  {f.senseActivitat ? <div><span className="estat estat--ambre">{t("panell.sense_activitat")}</span></div> : null}
                </td>
                <td className="num" data-etiqueta={t("panell.col.paraules")}>
                  {f.paraules === null ? "—" : formatNombre(idioma, f.paraules)}
                  {f.paraulesSetmana !== null && f.paraulesSetmana !== 0 ? (
                    <span className="suau petit"> ({f.paraulesSetmana > 0 ? "+" : "−"}{formatNombre(idioma, Math.abs(f.paraulesSetmana))} {t("panell.setmana")})</span>
                  ) : null}
                </td>
                <td className="num" data-etiqueta={t("panell.col.sessions")}>
                  {f.sessions}
                  {f.sessionsSetmana > 0 ? <span className="suau petit"> (+{f.sessionsSetmana} {t("panell.setmana")})</span> : null}
                </td>
                <td className="num" data-etiqueta={t("panell.col.nivell")}>
                  {f.nivellMaxim === null ? "—" : <span title={t(`nivell.${f.nivellMaxim as 0 | 1 | 2 | 3}`)}>{f.nivellMaxim}</span>}
                </td>
                <td data-etiqueta={t("panell.col.lliurament")}>
                  {f.lliuratA
                    ? <span className="estat estat--verd">{t("panell.lliurat", { data: formatData(idioma, f.lliuratA, { day: "numeric", month: "short" }) })}</span>
                    : <span className="estat estat--blau">{t("estat.en_curs")}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {visibles.length === 0 ? <p className="suau" style={{ padding: 24, textAlign: "center" }}>{t("panell.cap")}</p> : null}
      </div>
    </div>
  );
}
