import Link from "next/link";
import type { triaTreballAccio } from "@/app/(app)/alumne/accions";
import { nomDelTreball } from "@/lib/auth/alumne";
import type { TreballAmbGrup } from "@/lib/db/treballs";
import type { T } from "@/lib/i18n";
import { Icona } from "./Icona";

/**
 * Quan l'alumne té més d'un treball, diu a quin està treballant (al registre i
 * al lliurament) i porta a triar-ne un altre. Amb un sol treball no es mostra.
 */
export function TreballObert({ treball, treballs, t }: { treball: TreballAmbGrup; treballs: TreballAmbGrup[]; t: T }) {
  if (treballs.length < 2) return null;
  return (
    <p className="treball-obert">
      <Icona nom="description" mida="petita" />
      <span>
        <strong>{t("alumne.treball.actual", { nom: nomDelTreball(treball, t("alumne.treball.sense_nom")) })}</strong>
        {" · "}<span className="suau">{t(`treball_tipus.${treball.tipus}`)}</span>
      </span>
      <Link href="/alumne#treballs" className="boto boto--text">{t("alumne.treball.canvia")}</Link>
    </p>
  );
}

/** Llista per triar el treball obert (a «El meu treball»). */
export function TriaTreball({ treball, treballs, t, accio }: { treball: TreballAmbGrup; treballs: TreballAmbGrup[]; t: T; accio: typeof triaTreballAccio }) {
  if (treballs.length < 2) return null;
  return (
    <section className="targeta pila" id="treballs" aria-labelledby="treballs-titol">
      <div className="pila pila--estreta">
        <h2 id="treballs-titol">{t("alumne.treballs.titol")}</h2>
        <p className="suau">{t("alumne.treballs.text", { n: treballs.length })}</p>
      </div>
      <ul className="tria-treball">
        {treballs.map((x) => {
          const obert = x.id === treball.id;
          return (
            <li key={x.id} className={obert ? "tria-treball__actual" : undefined}>
              <div className="creix">
                <p style={{ fontWeight: 500 }}>{nomDelTreball(x, t("alumne.treball.sense_nom"))}</p>
                <p className="suau petit">{t(`treball_tipus.${x.tipus}`)}{x.grup_nom && x.titol ? ` · ${x.grup_nom}` : ""}</p>
              </div>
              {obert ? (
                <span className="estat estat--verd"><Icona nom="check" mida="petita" />{t("alumne.treballs.obert")}</span>
              ) : (
                <form action={accio}>
                  <input type="hidden" name="treball_id" value={x.id} />
                  <input type="hidden" name="tornar" value="/alumne" />
                  <button type="submit" className="boto boto--contorn">{t("alumne.treballs.obre")}</button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
