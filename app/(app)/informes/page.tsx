import Link from "next/link";
import { notFound } from "next/navigation";
import { Avisos } from "@/components/Avisos";
import { EstatBuit } from "@/components/EstatBuit";
import { Icona } from "@/components/Icona";
import { esDelProfessorat } from "@/lib/auth/permisos";
import { requerirSessio } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { avuiIso, creaT, formatData } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";
import { peticionsPendents } from "@/lib/serveis/informes";

export const generateMetadata = titolPagina("informes.titol");

/** Les peticions d'informe que el docent té per respondre (i les que encara pot canviar). */
export default async function Informes({ searchParams }: { searchParams: Promise<{ ok?: string; avis?: string }> }) {
  const sessio = await requerirSessio();
  if (!esDelProfessorat(sessio)) notFound();
  const t = creaT(sessio.idioma);
  const params = await searchParams;
  const peticions = await peticionsPendents(pool(), sessio);
  const avui = avuiIso();
  const pendents = peticions.filter((p) => p.pendents > 0);
  const fetes = peticions.filter((p) => p.pendents === 0);

  return (
    <div className="contingut contingut--estret">
      <Avisos params={params} t={t} />
      <div className="pila pila--estreta">
        <h1>{t("informes.titol")}</h1>
        <p className="suau gran">{t("informes.intro")}</p>
      </div>

      {pendents.length === 0 ? (
        <EstatBuit dibuix="grup" titol={t("informes.buit")}>
          <p className="suau">{t("informes.buit.text")}</p>
        </EstatBuit>
      ) : (
        <section className="pila">
          {pendents.map((p) => (
            <article key={p.peticio_id} className="targeta pila">
              <div className="fila fila--entre">
                <div>
                  <h2>{p.alumne_nom || p.alumne_correu}</h2>
                  <p className="suau petit">{p.grup_nom}{p.tutor_nom ? ` · ${t("informes.tutor", { nom: p.tutor_nom })}` : ""}</p>
                </div>
                <span className={`estat ${p.data_limit < avui ? "estat--ambre" : ""}`}>{t("informes.termini", { data: formatData(sessio.idioma, p.data_limit, { day: "numeric", month: "short" }) })}</span>
              </div>
              <p className="petit">{t("informes.materies", { materies: p.materies.join(" · ") })}</p>
              <div className="accions"><Link href={`/informes/${p.peticio_id}`} className="boto boto--ple"><Icona nom="edit_note" />{t("informes.respon")}</Link></div>
            </article>
          ))}
        </section>
      )}

      {fetes.length > 0 ? (
        <section className="targeta pila">
          <h2>{t("informes.fetes")}</h2>
          <p className="suau petit">{t("informes.fetes.text")}</p>
          <ul className="pila pila--estreta" style={{ listStyle: "none", padding: 0 }}>
            {fetes.map((p) => (
              <li key={p.peticio_id} className="fila fila--entre">
                <span>{p.alumne_nom || p.alumne_correu} · <span className="suau">{p.grup_nom}</span></span>
                <Link href={`/informes/${p.peticio_id}`} className="boto boto--text"><Icona nom="edit" />{t("informes.canvia")}</Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <p className="suau petit"><Icona nom="lock" mida="petita" /> {t("informes.privacitat")}</p>
    </div>
  );
}
