import Link from "next/link";
import { redirect } from "next/navigation";
import { PaginaPublica } from "@/components/CapcaleraPublica";
import { Icona } from "@/components/Icona";
import { accesDevActiu, camiInicial, demoActiva, getSessio, idiomaPublic } from "@/lib/auth/sessio";
import { pool } from "@/lib/db/client";
import { creaT, type Clau } from "@/lib/i18n";
import { titolPagina } from "@/lib/i18n/servidor";

export const generateMetadata = titolPagina("entra.titol", { robots: { index: false } });

const ERRORS: Record<string, Clau> = {
  domini: "entra.error.domini",
  verificat: "entra.error.verificat",
  estat: "entra.error.estat",
  inactiu: "entra.error.inactiu",
  configuracio: "entra.error.configuracio",
  google: "entra.error.google",
};

interface UsuariDev {
  id: number;
  nom: string;
  rols: string[];
  centre: string;
}

/** Persones del centre de proves per entrar sense contrasenya. Només fora de producció i amb DEV_LOGIN=1. */
async function usuarisDev(): Promise<UsuariDev[]> {
  if (!accesDevActiu()) return [];
  const { rows } = await pool().query<UsuariDev>(
    `SELECT u.id, u.nom, u.rols, c.nom AS centre FROM usuaris u JOIN centres c ON c.id = u.centre_id
     WHERE c.es_demo = FALSE AND u.actiu = TRUE
     ORDER BY c.id, array_position(ARRAY['coordinacio', 'tutor', 'docent', 'alumne'], u.rols[1]), u.id LIMIT 12`,
  );
  return rows;
}

export default async function Entra({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sessio = await getSessio();
  if (sessio) redirect(camiInicial(sessio.usuari.rols));
  const t = creaT(await idiomaPublic());
  const { error } = await searchParams;
  const clauError = error ? ERRORS[error] ?? "entra.error.google" : null;
  const dev = await usuarisDev();
  return (
    <PaginaPublica t={t} ambAcces={false}>
      <div className="centrat pila pila--ampla">
        <div className="targeta pila">
          <h1>{t("entra.titol")}</h1>
          <p className="suau">{t("entra.text")}</p>
          {clauError ? <p className="avis avis--ambre" role="alert"><Icona nom="info" /><span>{t(clauError)}</span></p> : null}
          <a href="/api/auth/google" className="boto boto--ple">{t("entra.boto")}</a>
          <p className="suau petit">{t("entra.menors")}</p>
        </div>

        {demoActiva() ? (
          <div className="targeta pila">
            <h2>{t("entra.demo.titol")}</h2>
            <p className="suau">{t("entra.demo.text")}</p>
            <Link href="/demo" className="boto boto--tonal">{t("landing.demo")}</Link>
          </div>
        ) : null}

        {dev.length > 0 ? (
          <div className="targeta pila">
            <h2>{t("entra.dev.titol")}</h2>
            <p className="suau petit">{t("entra.dev.text")}</p>
            <div className="pila pila--estreta">
              {dev.map((u) => (
                <form key={u.id} action="/api/auth/dev" method="post">
                  <input type="hidden" name="usuari_id" value={u.id} />
                  <button type="submit" className="boto boto--contorn" style={{ width: "100%", justifyContent: "flex-start" }}>
                    <Icona nom="person" />{u.nom} · {u.rols.join(", ")}
                  </button>
                </form>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </PaginaPublica>
  );
}
