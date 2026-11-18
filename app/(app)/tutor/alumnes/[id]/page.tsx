import { notFound } from "next/navigation";
import { FitxaAlumne } from "@/components/FitxaAlumne";
import { requerirRol } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { creaT } from "@/lib/i18n";
import { fitxaDelTreball } from "@/lib/serveis/docent";
import { titolPagina } from "@/lib/i18n/servidor";

export const generateMetadata = titolPagina("fitxa.pagina");

export default async function Fitxa({ params }: { params: Promise<{ id: string }> }) {
  const sessio = await requerirRol("tutor");
  const t = creaT(sessio.idioma);
  const id = Number((await params).id);
  // Un identificador d'un altre tutor o d'un altre centre es comporta igual que un que no existeix.
  const fitxa = Number.isInteger(id) ? await fitxaDelTreball(pool(), sessio, id, { registra: true }) : null;
  if (!fitxa || fitxa.treball.tutor_id !== sessio.usuari.id) notFound();
  return <FitxaAlumne fitxa={fitxa} idioma={sessio.idioma} t={t} tornar={{ href: "/tutor", text: t("panell.titol") }} />;
}
