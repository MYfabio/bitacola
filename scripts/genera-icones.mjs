// Genera components/icones.ts a partir dels SVG de Material Symbols (Rounded,
// pes 400, llicència Apache 2.0). Així les icones van dins de l'app i no es
// demana cap tipografia a Google des del navegador de l'alumnat.
//
// Ús (el paquet no és dependència del projecte; instal·la'l en una carpeta temporal):
//   npm install @material-symbols/svg-400
//   node scripts/genera-icones.mjs <carpeta>/node_modules/@material-symbols/svg-400/rounded
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ICONES = [
  "home", "edit_note", "upload_file", "group", "link", "monitoring", "settings", "add", "content_copy",
  "check_circle", "schedule", "description", "slideshow", "table_chart", "chat", "draft", "download",
  "sync", "logout", "translate", "arrow_back", "arrow_forward", "chevron_right", "keyboard_arrow_down", "info",
  "warning", "lock", "person", "school", "wand_stars", "task_alt", "close", "arrow_upward",
  "arrow_downward", "picture_as_pdf", "article", "visibility", "calendar_today", "flag", "help", "folder",
  "error", "fact_check", "lightbulb", "edit", "delete", "history_edu", "shield_person", "explore",
  "check", "open_in_new", "badge", "more_vert", "event", "inventory_2", "psychology_alt", "verified_user", "menu", "search", "stop", "play_arrow", "mail",
];

const origen = process.argv[2];
if (!origen) { console.error("Falta la carpeta dels SVG (…/svg-400/rounded)"); process.exit(1); }

const linies = [];
for (const nom of ICONES) {
  const svg = readFileSync(path.join(origen, `${nom}.svg`), "utf8");
  const d = /<path d="([^"]+)"/.exec(svg)?.[1];
  if (!d) { console.error(`Sense camí: ${nom}`); process.exit(1); }
  linies.push(`  ${nom}: "${d}",`);
}

const sortida = `// Fitxer generat per scripts/genera-icones.mjs. No l'editis a mà.
// Material Symbols Rounded (Apache 2.0). viewBox: 0 -960 960 960.
export const ICONES = {
${linies.join("\n")}
} as const;

export type NomIcona = keyof typeof ICONES;
`;
writeFileSync(path.join(import.meta.dirname, "..", "components", "icones.ts"), sortida);
console.log(`${ICONES.length} icones generades`);
