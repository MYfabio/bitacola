import "server-only";

const TIPUS = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
} as const;

/** Resposta de descàrrega d'un fitxer generat al moment. Mai es desa a la memòria cau. */
export function descarrega(dades: Buffer, nom: string, ext: keyof typeof TIPUS): Response {
  const fitxer = `${nom}.${ext}`;
  return new Response(new Uint8Array(dades), {
    headers: {
      "Content-Type": TIPUS[ext],
      "Content-Disposition": `attachment; filename="${fitxer.replace(/[^\w.-]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(fitxer)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
