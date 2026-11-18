import Link from "next/link";
import { redirect } from "next/navigation";
import { ConsellFlotant } from "@/components/ConsellFlotant";
import { FormulariSessio } from "@/components/FormulariSessio";
import { Icona } from "@/components/Icona";
import { TreballObert } from "@/components/TreballObert";
import { requerirAlumne } from "@/lib/auth/alumne";
import { avuiIso, creaT } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";

export const generateMetadata = titolPagina("alumne.registre.nova");

export default async function NovaSessio() {
  const { sessio, treballs, treball } = await requerirAlumne();
  if (!treball) redirect("/alumne");
  const t = creaT(sessio.idioma);
  return (
    <div className="contingut contingut--estret">
      <Link href="/alumne/registre" className="fila" style={{ gap: 4 }}><Icona nom="arrow_back" mida="petita" />{t("alumne.registre.titol")}</Link>
      <div className="fila fila--entre">
        <h1>{t("alumne.registre.nova")}</h1>
        <ConsellFlotant
          id="registre"
          titol={t("consell.registre.titol")}
          passos={[t("ajuda.alumne.3"), t("ajuda.alumne.4")]}
          ajuda={{ href: "/ajuda#alumne", text: t("consell.mes_ajuda") }}
        />
      </div>
      <TreballObert treball={treball} treballs={treballs} t={t} />
      <FormulariSessio treballId={treball.id} tipus={treball.tipus} faseActual={treball.fase} avui={avuiIso()} esDemo={sessio.centre.es_demo} />
    </div>
  );
}
