import { notFound } from "next/navigation";
import { PaginaPublica } from "@/components/CapcaleraPublica";
import { Icona, type NomIcona } from "@/components/Icona";
import { demoActiva, idiomaActual } from "@/lib/auth/sessio";
import type { Rol } from "@/lib/domini";
import { creaT } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";

export const generateMetadata = titolPagina("demo.titol", { robots: { index: false, follow: false } });

/** Les portes de la demo (l'admin no en té: només gestiona usuaris, i la demo no s'escriu). */
type RolDemo = Exclude<Rol, "admin">;
const ROLS_DEMO: readonly RolDemo[] = ["alumne", "docent", "tutor", "coordinacio"];
const ICONA: Record<RolDemo, NomIcona> = { alumne: "school", docent: "history_edu", tutor: "group", coordinacio: "monitoring" };

/** Demo pública: una porta per rol. Tot és inventat i de només lectura. */
export default async function Demo({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!demoActiva()) notFound();
  const t = creaT(await idiomaActual());
  const { error } = await searchParams;
  return (
    <PaginaPublica t={t}>
      <div className="pila">
        <h1>{t("demo.titol")}</h1>
        <p className="gran suau">{t("demo.text")}</p>
        {error ? <p className="avis avis--ambre" role="alert"><Icona nom="info" /><span>{t("demo.buida")}</span></p> : null}
      </div>
      <div className="graella">
        {ROLS_DEMO.map((rol) => (
          <form key={rol} action="/api/demo" method="post" className="targeta pila">
            <input type="hidden" name="rol" value={rol} />
            <span className="medalla"><Icona nom={ICONA[rol]} /></span>
            <h2>{t(`demo.${rol}.titol`)}</h2>
            <p className="suau creix">{t(`demo.${rol}.text`)}</p>
            <button type="submit" className="boto boto--tonal">{t(`demo.${rol}.boto`)}</button>
          </form>
        ))}
      </div>
      <p className="avis"><Icona nom="info" /><span>{t("demo.avis")}</span></p>
    </PaginaPublica>
  );
}
