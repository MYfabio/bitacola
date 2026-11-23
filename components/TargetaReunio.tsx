import Link from "next/link";
import { numeroActa } from "@/lib/actes/domini";
import type { Reunio } from "@/lib/db/actes";
import { formatData, type Idioma, type T } from "@/lib/i18n";
import { Icona } from "./Icona";

const COLOR = { convocada: "estat--blau", desada: "estat--ambre", publicada: "estat--verd" } as const;

/** Una reunió a l'arxiu: òrgan, data, estat i, si ja és publicada, l'inici del resum. */
export function TargetaReunio({ r, t, idioma }: { r: Reunio; t: T; idioma: Idioma }) {
  const resum = r.estat === "publicada" ? r.resum?.resum_executiu ?? "" : "";
  return (
    <Link href={`/actes/${r.id}`} className="targeta targeta--enllac">
      <span className="medalla" aria-hidden="true"><Icona nom={r.estat === "publicada" ? "history_edu" : "event"} /></span>
      <div className="creix pila pila--estreta" style={{ minWidth: 0 }}>
        <p style={{ fontWeight: 500 }}>
          {r.organ_nom}
          {r.numero !== null ? <span className="suau"> · {t("actes.num", { num: numeroActa(r.numero), curs: r.curs })}</span> : null}
        </p>
        <p className="suau petit">
          {formatData(idioma, r.data, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {r.hora_inici}{r.hora_fi ? `–${r.hora_fi}` : ""}{r.lloc ? ` · ${r.lloc}` : ""}
        </p>
        {resum ? <p className="petit">{resum.length > 220 ? `${resum.slice(0, 220)}…` : resum}</p> : null}
      </div>
      <span className={`estat ${COLOR[r.estat]}`}>{t(`actes.estat.${r.estat}`)}</span>
    </Link>
  );
}
