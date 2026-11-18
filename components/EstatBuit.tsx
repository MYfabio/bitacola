import type { ReactNode } from "react";

/**
 * Estat buit amb una il·lustració plana i amable, pròpia (no copiada de cap
 * producte). Els colors surten dels tokens, així funciona en clar i en fosc.
 */
const DIBUIXOS = {
  /** Un quadern obert amb línies de registre. */
  quadern: (
    <svg viewBox="0 0 160 120" aria-hidden="true">
      <ellipse cx="80" cy="104" rx="64" ry="8" fill="var(--superficie-2)" />
      <path d="M22 28c18-8 38-8 58 4v62c-20-12-40-12-58-4z" fill="var(--superficie)" stroke="var(--primari)" strokeWidth="4" strokeLinejoin="round" />
      <path d="M138 28c-18-8-38-8-58 4v62c20-12 40-12 58-4z" fill="var(--superficie)" stroke="var(--primari)" strokeWidth="4" strokeLinejoin="round" />
      <g stroke="var(--verd)" strokeWidth="4" strokeLinecap="round">
        <path d="M44 46h22M44 60h22M44 74h22" />
      </g>
      <g fill="var(--verd)">
        <circle cx="34" cy="46" r="4" /><circle cx="34" cy="60" r="4" /><circle cx="34" cy="74" r="4" />
      </g>
      <path d="M112 40l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="var(--ambre)" />
      <path d="M98 72l8 8 16-16" fill="none" stroke="var(--verd)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  /** Una carpeta amb documents. */
  carpeta: (
    <svg viewBox="0 0 160 120" aria-hidden="true">
      <ellipse cx="80" cy="104" rx="64" ry="8" fill="var(--superficie-2)" />
      <rect x="56" y="18" width="52" height="64" rx="6" fill="var(--superficie)" stroke="var(--contorn-fort)" strokeWidth="3" />
      <g stroke="var(--contorn)" strokeWidth="4" strokeLinecap="round"><path d="M66 34h32M66 46h32M66 58h20" /></g>
      <path d="M26 46a8 8 0 018-8h26l10 10h56a8 8 0 018 8v34a8 8 0 01-8 8H34a8 8 0 01-8-8z" fill="var(--contenidor-primari)" stroke="var(--primari)" strokeWidth="4" strokeLinejoin="round" />
    </svg>
  ),
  /** Un grup de persones. */
  grup: (
    <svg viewBox="0 0 160 120" aria-hidden="true">
      <ellipse cx="80" cy="104" rx="64" ry="8" fill="var(--superficie-2)" />
      <circle cx="50" cy="48" r="14" fill="var(--contenidor-verd)" stroke="var(--verd)" strokeWidth="4" />
      <path d="M26 96c0-16 10-26 24-26s24 10 24 26" fill="var(--contenidor-verd)" stroke="var(--verd)" strokeWidth="4" strokeLinecap="round" />
      <circle cx="108" cy="44" r="16" fill="var(--contenidor-primari)" stroke="var(--primari)" strokeWidth="4" />
      <path d="M80 96c0-18 12-30 28-30s28 12 28 30" fill="var(--contenidor-primari)" stroke="var(--primari)" strokeWidth="4" strokeLinecap="round" />
    </svg>
  ),
} as const;

export function EstatBuit({ dibuix, titol, children }: { dibuix: keyof typeof DIBUIXOS; titol: string; children?: ReactNode }) {
  return (
    <div className="buit">
      {DIBUIXOS[dibuix]}
      <h3>{titol}</h3>
      {children}
    </div>
  );
}
