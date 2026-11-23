/**
 * Anell de cobertura: una sola proporció (alumnes amb entrevista sobre el total)
 * en forma de mesurador rodó. La pista és el to clar del mateix color i l'arc,
 * el primari; el número del mig va en color de text. Funciona en clar i en fosc
 * (variables del tema) i porta l'etiqueta per als lectors de pantalla.
 */
export function AnellCobertura({ part, total, etiqueta, mida = 104 }: { part: number; total: number; etiqueta: string; mida?: number }) {
  const gruix = Math.round(mida / 9);
  const radi = (mida - gruix) / 2;
  const circumferencia = 2 * Math.PI * radi;
  const proporcio = total > 0 ? Math.min(1, Math.max(0, part / total)) : 0;
  const percent = Math.round(proporcio * 100);
  return (
    <figure className="anell" style={{ width: mida }}>
      <svg viewBox={`0 0 ${mida} ${mida}`} width={mida} height={mida} role="img" aria-label={etiqueta}>
        <title>{etiqueta}</title>
        <circle cx={mida / 2} cy={mida / 2} r={radi} fill="none" className="anell__pista" strokeWidth={gruix} />
        {proporcio > 0 ? (
          <circle
            cx={mida / 2} cy={mida / 2} r={radi} fill="none" className="anell__valor" strokeWidth={gruix} strokeLinecap="round"
            strokeDasharray={`${circumferencia * proporcio} ${circumferencia}`} transform={`rotate(-90 ${mida / 2} ${mida / 2})`}
          />
        ) : null}
        <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="anell__xifra" style={{ fontSize: Math.round(mida / 4.2) }}>{percent}%</text>
      </svg>
    </figure>
  );
}
