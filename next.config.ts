import type { NextConfig } from "next";

/**
 * Capçaleres de seguretat (patró aulaia): no emmarcar, no endevinar tipus,
 * res de càmera, micròfon ni ubicació, i HSTS.
 */
const capcaleresSeguretat = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  // exceljs, pdfkit, docx i pg fan servir mòduls i fitxers de Node: no s'empaqueten.
  serverExternalPackages: ["exceljs", "pdfkit", "docx", "pg"],
  async headers() {
    const regles = [{ source: "/:path*", headers: capcaleresSeguretat }];
    // El domini tècnic de Railway serveix el mateix que el públic: que no s'indexi.
    const dominiRailway = process.env.RAILWAY_PUBLIC_DOMAIN;
    if (dominiRailway) {
      regles.push({
        source: "/:path*",
        // @ts-expect-error `has` no és al tipus de la regla simple però Next l'accepta
        has: [{ type: "host", value: dominiRailway }],
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      });
    }
    return regles;
  },
};

export default nextConfig;
