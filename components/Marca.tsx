import Link from "next/link";
import { LLOC } from "@/config/lloc";

/** Logotip propi de Bitàcola (quadern obert) i el nom, com a la barra d'una app de Workspace. */
export function Marca({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="marca">
      {/* eslint-disable-next-line @next/next/no-img-element -- icona petita i ja optimitzada (4 kB) */}
      <img src="/marca/icona-96.webp" alt="" width={36} height={36} />
      <span>{LLOC.nom}</span>
    </Link>
  );
}
