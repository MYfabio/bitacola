import { Icona, type NomIcona } from "@/components/Icona";
import { requerirRol } from "@/lib/auth/sessio";
import { creaT, type Clau } from "@/lib/i18n";
import { acceptaBenvingudaAccio } from "../accions";
import { titolPagina } from "@/lib/i18n/servidor";

export const generateMetadata = titolPagina("alumne.benvinguda.pagina");

const PUNTS: { icona: NomIcona; titol: Clau; text: Clau }[] = [
  { icona: "edit_note", titol: "alumne.benvinguda.que.titol", text: "alumne.benvinguda.que.text" },
  { icona: "folder", titol: "alumne.benvinguda.carpeta.titol", text: "alumne.benvinguda.carpeta.text" },
  { icona: "visibility", titol: "alumne.benvinguda.qui.titol", text: "alumne.benvinguda.qui.text" },
  { icona: "psychology_alt", titol: "alumne.benvinguda.ia.titol", text: "alumne.benvinguda.ia.text" },
];

/** Primera entrada de l'alumne: què és Bitàcola, quina carpeta llegeix i qui veu què. */
export default async function Benvinguda() {
  const sessio = await requerirRol("alumne");
  const t = creaT(sessio.idioma);
  return (
    <div className="contingut contingut--estret">
      <picture>
        <source media="(max-width: 760px)" srcSet="/marca/benvinguda-640.webp" />
        <img src="/marca/benvinguda-1200.webp" alt="" width={1200} height={722} />
      </picture>
      <h1>{t("alumne.benvinguda.titol")}</h1>
      <p className="avis avis--verd gran"><Icona nom="verified_user" /><span>{t("alumne.benvinguda.declarar")}</span></p>
      <div className="pila">
        {PUNTS.map((p) => (
          <div key={p.titol} className="fila fila--dalt" style={{ flexWrap: "nowrap" }}>
            <span className="medalla"><Icona nom={p.icona} /></span>
            <div className="creix">
              <h3>{t(p.titol)}</h3>
              <p className="suau">{t(p.text)}</p>
            </div>
          </div>
        ))}
      </div>
      <form action={acceptaBenvingudaAccio} className="accions">
        <button type="submit" className="boto boto--ple">{t("alumne.benvinguda.boto")}</button>
      </form>
    </div>
  );
}
