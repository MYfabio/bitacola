import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AssistentActa } from "@/components/AssistentActa";
import { Icona } from "@/components/Icona";
import { ErrorPermis } from "@/lib/auth/permisos";
import { requerirRol } from "@/lib/auth/sessio";
import { compteDriveDe } from "@/lib/db/actes";
import { pool } from "@/lib/db/client";
import { creaT, formatData } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";
import { membresPerPassarLlista } from "@/lib/serveis/actes";

export const generateMetadata = titolPagina("acta.titol");

/** Fase B: el dia de la reunió, l'acta en sis passos. Només per a qui la redacta. */
export default async function RedactaActa({ params }: { params: Promise<{ id: string }> }) {
  const sessio = await requerirRol("docent", "tutor", "coordinacio");
  const t = creaT(sessio.idioma);
  const { id } = await params;
  if (!(Number(id) > 0)) notFound();
  let dades: Awaited<ReturnType<typeof membresPerPassarLlista>>;
  try {
    dades = await membresPerPassarLlista(pool(), sessio, Number(id));
  } catch (e) {
    if (e instanceof ErrorPermis) notFound();
    throw e;
  }
  const { reunio: r, organ, membres } = dades;
  if (r.estat === "publicada") redirect(`/actes/${r.id}`);
  const compte = await compteDriveDe(pool(), sessio.centre.id);
  const drive = sessio.centre.es_demo ? "demo" : compte?.estat !== "activa" ? "sense_compte" : !organ.drive_carpeta_id ? "sense_carpeta" : "ok";

  return (
    <div className="contingut">
      <div className="pila pila--estreta">
        <Link href={`/actes/${r.id}`} className="boto boto--text" style={{ alignSelf: "flex-start" }}><Icona nom="arrow_back" />{t("actes.fitxa.titol")}</Link>
        <h1>{t("acta.titol_de", { organ: r.organ_nom })}</h1>
        <p className="suau gran">{formatData(sessio.idioma, r.data, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {r.hora_inici}{r.lloc ? ` · ${r.lloc}` : ""}</p>
      </div>
      <AssistentActa
        reunioId={r.id}
        ordreDia={r.ordre_dia}
        membres={membres.map((m) => ({ id: m.usuari_id, nom: m.nom || m.correu, cap: m.rol === "cap" }))}
        jaDesada={r.estat === "desada" ? { url: r.drive_url ?? "", numero: r.numero } : null}
        drive={drive}
        esDemo={sessio.centre.es_demo}
      />
    </div>
  );
}
