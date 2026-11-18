// Prepara les imatges de marca (logotip, icona i il·lustració de benvinguda)
// a partir dels originals que ha fet el propietari. Les deixa a public/marca/
// i a app/ (icona del navegador) en mides i formats lleugers.
//
// Ús: node scripts/prepara-marca.mjs <carpeta amb els tres PNG originals>
import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const origen = process.argv[2];
if (!origen) { console.error("Falta la carpeta dels originals"); process.exit(1); }

const arrel = path.join(import.meta.dirname, "..");
const marca = path.join(arrel, "public", "marca");
await mkdir(marca, { recursive: true });

const transparent = { r: 0, g: 0, b: 0, alpha: 0 };
const icona = path.join(origen, "Quadern obert amb IA i validació.png");
const logo = path.join(origen, "Logotip horitzontal de Bitàcola.png");
const benvinguda = path.join(origen, "Bitàcola digital amb revisió humana.png");

/** Icona quadrada (l'original no ho és): es retalla el marge i es centra. */
const quadrada = (mida) => sharp(icona).trim().resize(mida, mida, { fit: "contain", background: transparent });

await quadrada(96).webp({ quality: 90 }).toFile(path.join(marca, "icona-96.webp"));
await quadrada(192).png().toFile(path.join(marca, "icona-192.png"));
await quadrada(512).png().toFile(path.join(marca, "icona-512.png"));
await quadrada(64).png().toFile(path.join(arrel, "app", "icon.png"));
// Apple no vol transparència a la icona d'inici: fons blanc.
await sharp(icona).trim().resize(150, 150, { fit: "contain", background: transparent })
  .extend({ top: 15, bottom: 15, left: 15, right: 15, background: "#ffffff" }).flatten({ background: "#ffffff" })
  .png().toFile(path.join(arrel, "app", "apple-icon.png"));

await sharp(logo).trim().resize({ width: 720 }).webp({ quality: 90 }).toFile(path.join(marca, "logotip.webp"));

for (const amplada of [640, 1200]) {
  await sharp(benvinguda).trim().resize({ width: amplada }).webp({ quality: 82 }).toFile(path.join(marca, `benvinguda-${amplada}.webp`));
}
console.log("imatges de marca preparades");
