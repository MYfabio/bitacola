// Crida una tasca programada de l'app des de dins del contenidor, sense passar
// per Caddy ni pel DNS: el crontab del servidor no ha de conèixer el secret.
//
//   docker compose exec -T app node scripts/tasca.mjs recollida
//   docker compose exec -T app node scripts/tasca.mjs esborrat
//
// Només surt el recompte que torna l'app (cap nom).
const TASQUES = { recollida: "/api/ops/recollida", esborrat: "/api/ops/esborrat" };

const nom = process.argv[2];
const ruta = TASQUES[nom];
if (!ruta) { console.error(`ús: node scripts/tasca.mjs ${Object.keys(TASQUES).join("|")}`); process.exit(1); }

const secret = process.env.CRON_SECRET;
if (!secret) { console.error("Falta CRON_SECRET"); process.exit(1); }

const port = process.env.PORT || 3000;
try {
  const r = await fetch(`http://127.0.0.1:${port}${ruta}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(10 * 60 * 1000),
  });
  const cos = await r.text();
  console.log(`${new Date().toISOString()} ${nom}: ${r.status} ${cos.slice(0, 300)}`);
  process.exit(r.ok ? 0 : 1);
} catch (e) {
  console.error(`${new Date().toISOString()} ${nom}: no s'ha pogut connectar (${e instanceof Error ? e.name : "error"})`);
  process.exit(1);
}
