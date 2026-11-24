import type { CSSProperties } from "react";

/**
 * Dibuixos de la portada: una idea, un dibuix. Plans i propis, en el mateix
 * to que la il·lustració de l'entrada (el quadern, les targetes que suren, les
 * espurnes). Els colors surten dels tokens, així valen en clar i en fosc.
 *
 * Cada dibuix fa el seu gest un sol cop quan entra a la pantalla (les classes
 * `d-…` són a globals.css i `AnimaDibuixos` les posa en marxa). Sense
 * JavaScript, o si la persona ha demanat menys moviment, es veuen quiets.
 */

/** Espurna de quatre puntes, com les de la il·lustració de l'entrada. */
const espurna = (cx: number, cy: number, r: number) =>
  `M${cx} ${cy - r}Q${cx} ${cy} ${cx + r} ${cy}Q${cx} ${cy} ${cx} ${cy + r}Q${cx} ${cy} ${cx - r} ${cy}Q${cx} ${cy} ${cx} ${cy - r}Z`;

/** L'ordre en què entra cada peça (el retard el calcula el CSS). */
const ordre = (i: number) => ({ "--i": i }) as CSSProperties;

const PAPER = "var(--superficie)";
const RATLLA = "var(--contorn)";

/** Una fila del quadern: el punt de la línia, una casella de color i dues ratlles de text. */
function Fila({ i, y, color, curta = false, espurnes = false }: { i: number; y: number; color: string; curta?: boolean; espurnes?: boolean }) {
  return (
    <g className="d-llisca" style={ordre(i)}>
      <circle cx="104" cy={y + 12} r="5" fill={PAPER} stroke="var(--primari)" strokeWidth="2.5" />
      <rect x="120" y={y} width="24" height="24" rx="7" fill={color} />
      {espurnes ? <path d={espurna(132, y + 12, 8)} fill="var(--lila)" /> : null}
      <rect x="152" y={y + 5} width={curta ? 52 : 74} height="6" rx="3" fill={RATLLA} />
      <rect x="152" y={y + 15} width="40" height="5" rx="2.5" fill={RATLLA} opacity="0.6" />
    </g>
  );
}

const DIBUIXOS = {
  /** El quadern de registre: les sessions s'hi apunten una a una i queda signat. */
  ia: (
    <>
      <circle cx="266" cy="50" r="36" fill="var(--ambre)" opacity="0.35" />
      <rect x="78" y="32" width="172" height="160" rx="16" fill={PAPER} stroke="var(--primari)" strokeWidth="3" />
      <path d="M212 28h22v42l-11-9-11 9z" fill="var(--ambre)" />
      <path d="M104 62v100" stroke={RATLLA} strokeWidth="3" strokeLinecap="round" />
      <Fila i={0} y={50} color="var(--contenidor-primari)" curta />
      <Fila i={1} y={83} color="var(--contenidor-verd)" />
      <Fila i={2} y={116} color="var(--contenidor-lila)" espurnes />
      <Fila i={3} y={149} color="var(--contenidor-ambre)" curta />
      <g className="d-surt" style={ordre(4)}>
        <rect x="34" y="18" width="58" height="58" rx="17" fill="var(--contenidor-lila)" stroke={PAPER} strokeWidth="4" />
        <path className="d-brilla" d={espurna(58, 43, 14)} fill="var(--lila)" />
        <path className="d-brilla" style={{ animationDelay: "1.1s" }} d={espurna(76, 60, 7)} fill="var(--lila)" />
      </g>
      <g className="d-surt" style={ordre(6)}>
        <rect x="200" y="130" width="94" height="60" rx="13" fill="var(--contenidor-verd)" stroke={PAPER} strokeWidth="4" />
        <circle cx="222" cy="152" r="11" fill="var(--verd)" />
        <path d="M216.5 152l4 4 7-8" fill="none" stroke={PAPER} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <path className="d-traca" style={ordre(9)} pathLength={1} d="M240 172c5-11 9 6 15-2s8-7 13-2 8 2 12-3" fill="none" stroke="var(--verd)" strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
  /** L'acta: els acords es marquen un a un, la reunió és al calendari i el rellotge corre. */
  actes: (
    <>
      <circle cx="52" cy="182" r="34" fill="var(--verd)" opacity="0.18" />
      <rect x="62" y="24" width="150" height="176" rx="15" fill={PAPER} stroke="var(--verd)" strokeWidth="3" />
      <rect x="82" y="44" width="80" height="9" rx="4.5" fill="var(--primari)" />
      <rect x="82" y="60" width="52" height="5" rx="2.5" fill={RATLLA} />
      {[88, 116, 144].map((y, i) => (
        <g key={y}>
          <rect x="110" y={y - 3} width={i === 1 ? 62 : 82} height="6" rx="3" fill={RATLLA} />
          <circle className="d-surt" style={ordre(i * 2)} cx="92" cy={y} r="9" fill="var(--contenidor-verd)" />
          <path className="d-traca" style={ordre(i * 2 + 1)} pathLength={1} d={`M87.5 ${y}l3.2 3.2 5.8-6.4`} fill="none" stroke="var(--verd)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ))}
      <path className="d-traca" style={ordre(7)} pathLength={1} d="M84 178c7-12 11 7 18-2s10-7 17 0" fill="none" stroke="var(--primari)" strokeWidth="2.5" strokeLinecap="round" />
      <g className="d-surt" style={ordre(1)}>
        <rect x="186" y="38" width="98" height="94" rx="15" fill={PAPER} stroke="var(--primari)" strokeWidth="3" />
        <path d="M187.5 62V53a13.5 13.5 0 0113.5-13.5h68a13.5 13.5 0 0113.5 13.5v9z" fill="var(--primari)" />
        {[84, 102, 120].flatMap((cy) => [205, 225, 245, 265].map((cx) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="4.5" fill={RATLLA} />))}
      </g>
      <circle className="d-surt" style={ordre(4)} cx="245" cy="102" r="9" fill="var(--ambre)" />
      <g className="d-surt" style={ordre(5)}>
        <circle cx="252" cy="170" r="25" fill={PAPER} stroke="var(--ambre)" strokeWidth="4" />
      </g>
      {/* La busca gira al voltant del centre del rellotge (coordenades del dibuix). */}
      <path className="d-gira" style={{ ...ordre(6), transformBox: "view-box", transformOrigin: "252px 170px" }} d="M252 155v15l10 6" fill="none" stroke="var(--primari)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  /** La conversa amb la família i la carpeta de l'alumne on queda desada. */
  tutoria: (
    <>
      <circle cx="270" cy="184" r="36" fill="var(--lila)" opacity="0.2" />
      <path d="M66 112a11 11 0 0111-11h44l14 14h106a11 11 0 0111 11v62a11 11 0 01-11 11H77a11 11 0 01-11-11z" fill={PAPER} stroke="var(--lila)" strokeWidth="3" strokeLinejoin="round" />
      <g className="d-puja" style={ordre(6)}>
        <rect x="88" y="130" width="144" height="52" rx="11" fill="var(--contenidor-lila)" />
        <circle cx="112" cy="156" r="15" fill="var(--lila)" />
        <circle cx="112" cy="151" r="5" fill={PAPER} />
        <path d="M103 164a9 7 0 0118 0z" fill={PAPER} />
        <rect x="138" y="145" width="76" height="7" rx="3.5" fill={PAPER} />
        <rect x="138" y="159" width="48" height="6" rx="3" fill={PAPER} opacity="0.75" />
      </g>
      <g className="d-surt" style={ordre(0)}>
        <path d="M56 22h96a13 13 0 0113 13v26a13 13 0 01-13 13H98L82 88V74H56a13 13 0 01-13-13V35a13 13 0 0113-13z" fill="var(--primari)" />
      </g>
      {[72, 97, 122].map((cx, i) => <circle key={cx} className="d-surt" style={ordre(i + 1)} cx={cx} cy="48" r="5" fill={PAPER} />)}
      <g className="d-surt" style={ordre(4)}>
        <path d="M186 40h80a13 13 0 0113 13v22a13 13 0 01-13 13h-12v13l-15-13h-53a13 13 0 01-13-13V53a13 13 0 0113-13z" fill={PAPER} stroke="var(--lila)" strokeWidth="3" strokeLinejoin="round" />
        <rect x="190" y="55" width="66" height="6" rx="3" fill={RATLLA} />
        <rect x="190" y="68" width="42" height="6" rx="3" fill={RATLLA} />
      </g>
      <g className="d-surt" style={ordre(8)}>
        <circle cx="250" cy="190" r="15" fill="var(--verd)" stroke="var(--contenidor-lila)" strokeWidth="4" />
        <path d="M243.5 190l4.5 4.5 8-9" fill="none" stroke={PAPER} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </>
  ),
  /** La caixa de cerca: s'hi escriu i van sortint els resultats. */
  cerca: (
    <>
      <circle cx="54" cy="176" r="34" fill="var(--ambre)" opacity="0.3" />
      <rect x="42" y="28" width="236" height="46" rx="23" fill={PAPER} stroke="var(--primari)" strokeWidth="3" />
      <circle cx="68" cy="49" r="8.5" fill="none" stroke="var(--primari)" strokeWidth="3" />
      <path d="M74.5 55.5l7 7" stroke="var(--primari)" strokeWidth="3" strokeLinecap="round" />
      <g opacity="0.5">
        <rect className="d-creix" style={ordre(0)} x="94" y="47" width="78" height="8" rx="4" fill="var(--text-suau)" />
      </g>
      <rect className="d-parpelleja" x="178" y="41" width="3" height="20" rx="1.5" fill="var(--primari)" />
      {[
        { y: 92, color: "var(--contenidor-lila)", ample: 96, clar: 1 },
        { y: 134, color: "var(--contenidor-verd)", ample: 78, clar: 1 },
        { y: 176, color: "var(--contenidor-primari)", ample: 88, clar: 0.55 },
      ].map((f, i) => (
        <g key={f.y} className="d-puja" style={ordre(i * 2 + 5)}>
          <g opacity={f.clar}>
            <rect x="60" y={f.y} width="200" height="34" rx="11" fill={PAPER} />
            <rect x="70" y={f.y + 7} width="20" height="20" rx="6" fill={f.color} />
            <rect x="100" y={f.y + 9} width={f.ample} height="6" rx="3" fill={RATLLA} />
            <rect x="100" y={f.y + 20} width="52" height="5" rx="2.5" fill={RATLLA} opacity="0.6" />
          </g>
        </g>
      ))}
      <path className="d-brilla" d={espurna(280, 104, 13)} fill="var(--primari)" />
      <path className="d-brilla" style={{ animationDelay: "1.3s" }} d={espurna(294, 130, 6)} fill="var(--primari)" />
    </>
  ),
} as const;

export type NomDibuix = keyof typeof DIBUIXOS;

export function DibuixPortada({ nom }: { nom: NomDibuix }) {
  return <svg viewBox="0 0 320 220" aria-hidden="true" focusable="false">{DIBUIXOS[nom]}</svg>;
}
