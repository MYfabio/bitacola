import { PaginaPublica } from "@/components/CapcaleraPublica";
import { Icona } from "@/components/Icona";
import { LLOC } from "@/config/lloc";
import { idiomaActual } from "@/lib/auth/sessio";
import { creaT, type Clau } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";
import { proveidorConfigurat, regioVertex } from "@/lib/ia/config";

export const generateMetadata = titolPagina("privacitat.titol");
// Depèn de la configuració del servidor (proveïdor d'IA i allotjament), no del moment de compilar.
export const dynamic = "force-dynamic";

const APARTATS_INICI: { titol: Clau; text: Clau }[] = [
  { titol: "privacitat.que.titol", text: "privacitat.que.text" },
  { titol: "privacitat.carpeta.titol", text: "privacitat.carpeta.text" },
  { titol: "privacitat.qui.titol", text: "privacitat.qui.text" },
];

const APARTATS_FINAL: { titol: Clau; text: Clau }[] = [
  { titol: "privacitat.actes.titol", text: "privacitat.actes.text" },
  { titol: "privacitat.tutoria.titol", text: "privacitat.tutoria.text" },
  { titol: "privacitat.informes.titol", text: "privacitat.informes.text" },
  { titol: "privacitat.terminis.titol", text: "privacitat.terminis.text" },
  { titol: "privacitat.drets.titol", text: "privacitat.drets.text" },
];

/**
 * Pàgina de privacitat. Descriu el que l'app fa de debò en aquesta instal·lació:
 * quin proveïdor d'IA hi ha configurat i on és la base de dades. Les dades del
 * responsable i la revisió jurídica estan pendents i es diu clarament: s'han de
 * completar abans del pilot amb alumnat real.
 */
export default async function Privacitat() {
  const t = creaT(await idiomaActual());
  const ia = proveidorConfigurat();
  const allotjament = process.env.RAILWAY_ENVIRONMENT ? "railway" : "centre";
  const apartats = [
    ...APARTATS_INICI.map((a) => ({ titol: t(a.titol), text: t(a.text) })),
    { titol: t("privacitat.ia.titol"), text: t("privacitat.ia.text", { model_ia: t(`privacitat.ia.model.${ia}`) }) },
    { titol: t("privacitat.on.titol"), text: `${t(`privacitat.on.bd.${allotjament}`)} ${t(`privacitat.on.ia.${ia}`, { regio: regioVertex() })}` },
    ...APARTATS_FINAL.map((a) => ({ titol: t(a.titol), text: t(a.text) })),
  ];
  return (
    <PaginaPublica t={t}>
      <div className="contingut contingut--estret" style={{ margin: "0 auto" }}>
        <h1>{t("privacitat.titol")}</h1>
        <p className="avis avis--ambre"><Icona nom="info" /><span>{t("privacitat.esborrany")}</span></p>
        {apartats.map((a) => (
          <section key={a.titol} className="pila pila--estreta">
            <h2>{a.titol}</h2>
            <p className="gran">{a.text}</p>
          </section>
        ))}
        <section className="pila pila--estreta">
          <h2>{t("privacitat.contacte.titol")}</h2>
          <p className="gran">{t("privacitat.contacte.text")} <a href={`mailto:${LLOC.correuContacte}`}>{LLOC.correuContacte}</a></p>
        </section>
      </div>
    </PaginaPublica>
  );
}
