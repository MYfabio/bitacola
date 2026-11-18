import { notFound } from "next/navigation";
import { FitxaAlumne } from "@/components/FitxaAlumne";
import { requerirRol } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { creaT } from "@/lib/i18n";
import { fitxaDelTreball } from "@/lib/serveis/docent";
import { titolPagina } from "@/lib/i18n/servidor";

export const generateMetadata = titolPagina("fitxa.pagina");

export default async function FitxaCoordinacio({ params }: { params: Promise<{ id: string }> }) {
  const sessio = await requerirRol("coordinacio");
  const t = creaT(sessio.idioma);
  const id = Number((await params).id);
  const fitxa = Number.isInteger(id) ? await fitxaDelTreball(pool(), sessio, id, { registra: true }) : null;
  if (!fitxa) notFound();
  return <FitxaAlumne fitxa={fitxa} idioma={sessio.idioma} t={t} tornar={{ href: "/coordinacio", text: t("curs.titol") }} />;
}
