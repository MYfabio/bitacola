// Quan cal SSL per connectar a Postgres. Una sola regla per a l'app, les
// migracions i els scripts. Sense SSL: la màquina local, la xarxa interna de
// Railway, un contenidor de la mateixa xarxa de Docker (nom sense punt, com
// `db`) o `?sslmode=disable` a la URL. Qualsevol altre host, amb SSL.
export function necessitaSsl(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return true;
  }
  if (u.searchParams.get("sslmode") === "disable") return false;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host === "127.0.0.1" || host === "::1") return false;
  if (host.endsWith(".railway.internal")) return false;
  return host.includes(".");
}

/** Opció `ssl` de `pg` per a aquesta URL. */
export function opcioSsl(url) {
  return necessitaSsl(url) ? { rejectUnauthorized: false } : false;
}
