"use client";
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { Icona } from "./Icona";

/** Confirmació breu a peu de pantalla. Es tanca sola al cap de 6 segons o amb el botó. */
export function Snackbar({ missatge }: { missatge: string | null }) {
  const t = useT();
  const [tancat, setTancat] = useState<string | null>(null);
  useEffect(() => {
    if (!missatge) return;
    const id = setTimeout(() => setTancat(missatge), 6000);
    return () => clearTimeout(id);
  }, [missatge]);
  if (!missatge || tancat === missatge) return null;
  return (
    <div className="snackbar" role="status">
      <span>{missatge}</span>
      <button type="button" onClick={() => setTancat(missatge)} aria-label={t("comu.tanca")}>
        <Icona nom="close" mida="petita" />
      </button>
    </div>
  );
}
