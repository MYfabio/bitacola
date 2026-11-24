/**
 * Dibuixos de la portada: una idea, un dibuix. Plans i propis, en el mateix
 * to que la il·lustració de l'entrada (el quadern, les targetes que suren, les
 * espurnes). Els colors surten dels tokens, així valen en clar i en fosc.
 */

/** Espurna de quatre puntes, com les de la il·lustració de l'entrada. */
const espurna = (cx: number, cy: number, r: number) =>
  `M${cx} ${cy - r}Q${cx} ${cy} ${cx + r} ${cy}Q${cx} ${cy} ${cx} ${cy + r}Q${cx} ${cy} ${cx - r} ${cy}Q${cx} ${cy} ${cx} ${cy - r}Z`;

const PAPER = "var(--superficie)";
const RATLLA = "var(--contorn)";

/** Una fila del quadern: una casella de color i dues ratlles de text. */
function Fila({ y, color, curta = false }: { y: number; color: string; curta?: boolean }) {
  return (
    <g>
      <rect x="120" y={y} width="24" height="24" rx="7" fill={color} />
      <rect x="152" y={y + 5} width={curta ? 52 : 74} height="6" rx="3" fill={RATLLA} />
      <rect x="152" y={y + 15} width="40" height="5" rx="2.5" fill={RATLLA} opacity="0.6" />
    </g>
  );
}

const DIBUIXOS = {
  /** El quadern de registre: què s'ha fet amb la IA, a la vista i signat. */
  ia: (
    <>
      <circle cx="266" cy="50" r="36" fill="var(--ambre)" opacity="0.35" />
      <rect x="78" y="32" width="172" height="160" rx="16" fill={PAPER} stroke="var(--primari)" strokeWidth="3" />
      <path d="M212 28h22v42l-11-9-11 9z" fill="var(--ambre)" />
      <path d="M104 62v100" stroke={RATLLA} strokeWidth="3" strokeLinecap="round" />
      {[62, 95, 128, 161].map((y) => <circle key={y} cx="104" cy={y} r="5" fill={PAPER} stroke="var(--primari)" strokeWidth="2.5" />)}
      <Fila y={50} color="var(--contenidor-primari)" curta />
      <Fila y={83} color="var(--contenidor-verd)" />
      <Fila y={116} color="var(--contenidor-lila)" />
      <Fila y={149} color="var(--contenidor-ambre)" curta />
      <path d={espurna(132, 128, 8)} fill="var(--lila)" />
      <rect x="34" y="18" width="58" height="58" rx="17" fill="var(--contenidor-lila)" stroke={PAPER} strokeWidth="4" />
      <path d={espurna(58, 43, 14)} fill="var(--lila)" />
      <path d={espurna(76, 60, 7)} fill="var(--lila)" />
      <rect x="200" y="130" width="94" height="60" rx="13" fill="var(--contenidor-verd)" stroke={PAPER} strokeWidth="4" />
      <circle cx="222" cy="152" r="11" fill="var(--verd)" />
      <path d="M216.5 152l4 4 7-8" fill="none" stroke={PAPER} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M240 172c5-11 9 6 15-2s8-7 13-2 8 2 12-3" fill="none" stroke="var(--verd)" strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
  /** L'acta amb els acords marcats, la convocatòria al calendari i el rellotge. */
  actes: (
    <>
      <circle cx="52" cy="182" r="34" fill="var(--verd)" opacity="0.18" />
      <rect x="62" y="24" width="150" height="176" rx="15" fill={PAPER} stroke="var(--verd)" strokeWidth="3" />
      <rect x="82" y="44" width="80" height="9" rx="4.5" fill="var(--primari)" />
      <rect x="82" y="60" width="52" height="5" rx="2.5" fill={RATLLA} />
      {[88, 116, 144].map((y, i) => (
        <g key={y}>
          <circle cx="92" cy={y} r="9" fill="var(--contenidor-verd)" />
          <path d={`M87.5 ${y}l3.2 3.2 5.8-6.4`} fill="none" stroke="var(--verd)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="110" y={y - 3} width={i === 1 ? 62 : 82} height="6" rx="3" fill={RATLLA} />
        </g>
      ))}
      <path d="M84 178c7-12 11 7 18-2s10-7 17 0" fill="none" stroke="var(--primari)" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="186" y="38" width="98" height="94" rx="15" fill={PAPER} stroke="var(--primari)" strokeWidth="3" />
      <path d="M187.500 62V53a13.500 13.500 0 0113.500-13.500h68a13.500 13.500 0 0113.500 13.500v9z" fill="var(--primari)" />
      {[84, 102, 120].flatMap((cy) => [205, 225, 245, 265].map((cx) => (
        cx === 245 && cy === 102
          ? <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="9" fill="var(--ambre)" />
          : <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="4.5" fill={RATLLA} />
      )))}
      <circle cx="252" cy="170" r="25" fill={PAPER} stroke="var(--ambre)" strokeWidth="4" />
      <path d="M252 155v15l10 6" fill="none" stroke="var(--primari)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  /** La conversa amb la família i la carpeta de l'alumne on queda desada. */
  tutoria: (
    <>
      <circle cx="270" cy="184" r="36" fill="var(--lila)" opacity="0.2" />
      <path d="M66 112a11 11 0 0111-11h44l14 14h106a11 11 0 0111 11v62a11 11 0 01-11 11H77a11 11 0 01-11-11z" fill={PAPER} stroke="var(--lila)" strokeWidth="3" strokeLinejoin="round" />
      <rect x="88" y="130" width="144" height="52" rx="11" fill="var(--contenidor-lila)" />
      <circle cx="112" cy="156" r="15" fill="var(--lila)" />
      <circle cx="112" cy="151" r="5" fill={PAPER} />
      <path d="M103 164a9 7 0 0118 0z" fill={PAPER} />
      <rect x="138" y="145" width="76" height="7" rx="3.5" fill={PAPER} />
      <rect x="138" y="159" width="48" height="6" rx="3" fill={PAPER} opacity="0.75" />
      <path d="M56 22h96a13 13 0 0113 13v26a13 13 0 01-13 13H98L82 88V74H56a13 13 0 01-13-13V35a13 13 0 0113-13z" fill="var(--primari)" />
      {[72, 97, 122].map((cx) => <circle key={cx} cx={cx} cy="48" r="5" fill={PAPER} />)}
      <path d="M186 40h80a13 13 0 0113 13v22a13 13 0 01-13 13h-12v13l-15-13h-53a13 13 0 01-13-13V53a13 13 0 0113-13z" fill={PAPER} stroke="var(--lila)" strokeWidth="3" strokeLinejoin="round" />
      <rect x="190" y="55" width="66" height="6" rx="3" fill={RATLLA} />
      <rect x="190" y="68" width="42" height="6" rx="3" fill={RATLLA} />
      <circle cx="250" cy="190" r="15" fill="var(--verd)" stroke="var(--contenidor-lila)" strokeWidth="4" />
      <path d="M243.500 190l4.500 4.500 8-9" fill="none" stroke={PAPER} strokeWidth="2.800" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  /** La caixa de cerca i el que troba. */
  cerca: (
    <>
      <circle cx="54" cy="176" r="34" fill="var(--ambre)" opacity="0.3" />
      <rect x="42" y="28" width="236" height="46" rx="23" fill={PAPER} stroke="var(--primari)" strokeWidth="3" />
      <circle cx="68" cy="49" r="8.500" fill="none" stroke="var(--primari)" strokeWidth="3" />
      <path d="M74.500 55.500l7 7" stroke="var(--primari)" strokeWidth="3" strokeLinecap="round" />
      <rect x="94" y="47" width="78" height="8" rx="4" fill="var(--text-suau)" opacity="0.5" />
      <rect x="178" y="41" width="3" height="20" rx="1.500" fill="var(--primari)" />
      {[
        { y: 92, color: "var(--contenidor-lila)", ample: 96, clar: 1 },
        { y: 134, color: "var(--contenidor-verd)", ample: 78, clar: 1 },
        { y: 176, color: "var(--contenidor-primari)", ample: 88, clar: 0.55 },
      ].map((f) => (
        <g key={f.y} opacity={f.clar}>
          <rect x="60" y={f.y} width="200" height="34" rx="11" fill={PAPER} />
          <rect x="70" y={f.y + 7} width="20" height="20" rx="6" fill={f.color} />
          <rect x="100" y={f.y + 9} width={f.ample} height="6" rx="3" fill={RATLLA} />
          <rect x="100" y={f.y + 20} width="52" height="5" rx="2.500" fill={RATLLA} opacity="0.6" />
        </g>
      ))}
      <path d={espurna(280, 104, 13)} fill="var(--primari)" />
      <path d={espurna(294, 130, 6)} fill="var(--primari)" />
    </>
  ),
} as const;

export type NomDibuix = keyof typeof DIBUIXOS;

export function DibuixPortada({ nom }: { nom: NomDibuix }) {
  return <svg viewBox="0 0 320 220" aria-hidden="true" focusable="false">{DIBUIXOS[nom]}</svg>;
}
