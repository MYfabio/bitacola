// Sembra un centre de mostra amb dades INVENTADES. Dues variants:
//
//   node scripts/sembra.mjs demo     Centre de demostració (es_demo = true): només lectura, sense correus.
//   node scripts/sembra.mjs proves   Centre de proves per a desenvolupament: es pot escriure; mai en producció.
//
// Tot és fictici: cap nom, treball ni correu ve d'un centre real, i els
// correus acaben en .invalid (no poden existir). Tornar-lo a passar esborra el
// centre i el torna a crear (és la manera de reiniciar la demo).
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import pg from "pg";
import { opcioSsl } from "../db/ssl.mjs";

try { process.loadEnvFile(".env.local"); } catch { /* al servidor les variables ja hi són */ }

const variant = process.argv[2];
if (variant !== "demo" && variant !== "proves") { console.error("ús: node scripts/sembra.mjs demo|proves"); process.exit(1); }

const produccio = process.env.NODE_ENV === "production" || Boolean(process.env.RAILWAY_ENVIRONMENT);
if (variant === "proves" && produccio) { console.error("El centre de proves no es crea mai en producció."); process.exit(1); }
if (variant === "demo" && produccio && process.env.ALLOW_DEMO_SEED !== "1") {
  console.error("En producció cal ALLOW_DEMO_SEED=1 per sembrar la demo."); process.exit(1);
}

const url = process.env.DATABASE_URL;
if (!url) { console.error("Falta DATABASE_URL"); process.exit(1); }
const clauB64 = process.env.TOKEN_ENCRYPTION_KEY;
if (!clauB64 || Buffer.from(clauB64, "base64").length !== 32) { console.error("Falta TOKEN_ENCRYPTION_KEY (32 bytes en base64)"); process.exit(1); }

// Mateix format que lib/xifrat.ts.
function xifrar(text) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", Buffer.from(clauB64, "base64"), iv);
  const dades = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return `v1.${iv.toString("base64url")}.${dades.toString("base64url")}.${c.getAuthTag().toString("base64url")}`;
}
const empremta = (t) => createHash("sha256").update(t, "utf8").digest("hex");
const comptaParaules = (t) => t.split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length;

const CENTRE = variant === "demo"
  ? { nom: "Institut Demo Bitàcola", domini: "demo.bitacola.invalid", es_demo: true }
  : { nom: "Institut de Proves", domini: "proves.bitacola.invalid", es_demo: false };

const ara = new Date();
const fa = (dies, hores = 0) => new Date(ara.getTime() - dies * 86400000 - hores * 3600000);
const dia = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(d);
const any = ara.getMonth() >= 7 ? ara.getFullYear() : ara.getFullYear() - 1;
const CURS = `${any}-${any + 1}`;

// ─── Sessions de mostra (totes inventades) ───────────────────────────────
const SESSIONS = [
  { fase: "tema", eina: "Gemini", us: ["idees"], nivell: 1, decisio: "barreja",
    preguntes: ["Quins temes de recerca puc fer sobre l'ús de l'aigua al meu municipi?", "Quines preguntes de recerca són massa àmplies per a un treball de batxillerat?"],
    nota: "M'ha servit per obrir opcions. He triat jo el tema: el consum d'aigua a les escoles del barri." },
  { fase: "tema", eina: "Gemini", us: ["idees", "estructura"], nivell: 1, decisio: "modificat",
    preguntes: ["Com puc convertir aquest tema en una hipòtesi que es pugui comprovar?"],
    nota: "La hipòtesi que proposava era massa general. L'he reescrit amb les meves paraules." },
  { fase: "marc_teoric", eina: "Gemini", us: ["explicacio"], nivell: 1, decisio: "acceptat",
    preguntes: ["Explica'm la diferència entre consum domèstic i consum municipal d'aigua.", "Què vol dir petjada hídrica?"],
    nota: "He entès els conceptes i després els he contrastat amb l'informe de l'Agència Catalana de l'Aigua." },
  { fase: "marc_teoric", eina: "NotebookLM", us: ["explicacio", "estructura"], nivell: 1, decisio: "modificat",
    preguntes: ["Fes-me un esquema dels apartats que hauria de tenir el marc teòric."],
    nota: "He fet servir l'esquema com a punt de partida i n'he tret dos apartats que no encaixaven." },
  { fase: "metodologia", eina: "Gemini", us: ["estructura"], nivell: 1, decisio: "modificat",
    preguntes: ["Quines preguntes hauria de tenir una enquesta sobre hàbits de consum d'aigua?", "Quantes respostes necessito perquè la mostra sigui raonable?"],
    nota: "De les quinze preguntes proposades n'he aprofitat sis i n'he afegit quatre de meves." },
  { fase: "treball_camp", eina: "Gemini", us: ["explicacio"], nivell: 1, decisio: "descartat",
    preguntes: ["Com es llegeix un comptador d'aigua antic?"],
    nota: "La resposta no coincidia amb el comptador del centre. Ho he preguntat al conserge." },
  { fase: "analisi", eina: "Gemini", us: ["dades", "codi"], nivell: 2, decisio: "modificat",
    preguntes: ["Com faig un gràfic de barres amb aquestes dades al full de càlcul?", "Quina fórmula calcula la mitjana per setmana?"],
    nota: "Les fórmules les he comprovat a mà amb tres setmanes. Una estava malament i l'he corregida." },
  { fase: "analisi", eina: "Gemini", us: ["dades", "explicacio"], nivell: 1, decisio: "acceptat",
    preguntes: ["Què vol dir que dues variables tenen correlació però no causalitat?"],
    nota: "M'ha ajudat a no afirmar més del que diuen les dades." },
  { fase: "redaccio", eina: "Gemini", us: ["revisio"], nivell: 2, decisio: "barreja",
    preguntes: ["Revisa l'ortografia i la puntuació d'aquest paràgraf que he escrit jo.", "Aquest apartat s'entén? Digues-me on m'embolico."],
    nota: "He acceptat les correccions d'ortografia. No he acceptat dos canvis d'estil perquè ja no sonava meu." },
  { fase: "redaccio", eina: "DeepL", us: ["traduccio"], nivell: 2, decisio: "modificat",
    preguntes: ["Tradueix aquest resum de l'article de l'anglès al català."],
    nota: "He revisat la traducció amb el diccionari i he canviat tres termes tècnics." },
  { fase: "redaccio", eina: "Gemini", us: ["revisio", "estructura"], nivell: 2, decisio: "modificat",
    preguntes: ["L'ordre d'aquests apartats és lògic? Proposa'm alternatives."],
    nota: "He canviat l'ordre de dos apartats. La resta l'he deixat com estava." },
  { fase: "redaccio", eina: "Gemini", us: ["revisio"], nivell: 3, decisio: "modificat",
    preguntes: ["Reescriu aquesta introducció perquè sigui més clara."],
    nota: "N'he aprofitat dues frases i la resta l'he tornat a escriure jo. Ho indico amb una nota a peu de pàgina." },
  { fase: "conclusions", eina: "Gemini", us: ["explicacio"], nivell: 1, decisio: "descartat",
    preguntes: ["Quines limitacions sol tenir un estudi amb enquestes?"],
    nota: "Les conclusions són meves. Només volia saber si em deixava alguna limitació." },
  { fase: "metodologia", eina: "Gemini", us: ["idees"], nivell: 1, decisio: "acceptat",
    preguntes: ["Quins mètodes hi ha per mesurar el consum d'una aixeta?"],
    nota: "He triat el mètode del recipient graduat perquè el puc fer al laboratori del centre." },
];

// Sessions d'un altre treball (un assaig de filosofia): fases generals, no les del TR.
const SESSIONS_ALTRE = [
  { fase: "planificacio", eina: "Gemini", us: ["estructura"], nivell: 1, decisio: "modificat",
    preguntes: ["Com puc organitzar tres setmanes per escriure un assaig de filosofia?"],
    nota: "El calendari l'he fet jo. M'ha recordat que deixés uns dies per revisar." },
  { fase: "cerca", eina: "Gemini", us: ["explicacio"], nivell: 1, decisio: "acceptat",
    preguntes: ["Què vol dir que la tècnica no és neutral?", "Quins autors han escrit sobre la tècnica al segle XX?"],
    nota: "Ho he contrastat amb els apunts de classe i el llibre de text." },
  { fase: "elaboracio", eina: "Gemini", us: ["idees", "estructura"], nivell: 1, decisio: "barreja",
    preguntes: ["Quins arguments hi ha a favor i en contra de dir que la tècnica és neutral?"],
    nota: "N'he triat dos i n'he afegit un de meu sobre les xarxes socials." },
  { fase: "redaccio", eina: "Gemini", us: ["revisio"], nivell: 2, decisio: "modificat",
    preguntes: ["Revisa la coherència d'aquest paràgraf que he escrit jo."],
    nota: "He acceptat dos connectors. La resta l'he deixat com estava." },
  { fase: "revisio", eina: "Gemini", us: ["revisio"], nivell: 2, decisio: "acceptat",
    preguntes: ["Hi ha faltes d'ortografia en aquesta conclusió?"],
    nota: "Només ortografia. Les idees no les he tocat." },
];

/** Tria `n` sessions de la llista per a una fase màxima, amb dates repartides. */
function sessionsPer(n, diesEnrere, opcions = {}) {
  const out = [];
  const llista = opcions.llista ?? SESSIONS;
  for (let i = 0; i < n; i++) {
    const s = llista[(i * 3 + (opcions.desplacament ?? 0)) % llista.length];
    const dies = opcions.totAlFinal ? Math.min(2, i % 3) : Math.round(diesEnrere * (1 - (i + 1) / (n + 0.5))) + (opcions.minim ?? 0);
    // A la tarda, com qui registra en acabar de treballar; mai en el futur.
    let quan = fa(dies);
    quan.setHours(16 + (i % 4), (i * 13) % 60, 0, 0);
    if (quan > ara) quan = new Date(ara.getTime() - (i + 1) * 3600000);
    out.push({ ...s, nivell: opcions.nivellMaxim !== undefined ? Math.min(s.nivell, opcions.nivellMaxim) : s.nivell, quan });
  }
  return out;
}

// ─── Alumnat (noms ficticis) ─────────────────────────────────────────────
// Cada grup és una tasca de Classroom. Els dos primers són TR; el tercer és un
// altre treball del mateix tutor, amb alumnes que també tenen TR (així la demo
// ensenya un alumne amb dos treballs i un panell amb dos grups).
const GRUPS = [
  {
    nom: "TR 2n Batx A · Humanitats i socials", tipus: "tr", tutor: { nom: "Jordi Ferrer Puig", usuari: "jferrer" },
    alumnes: [
      { nom: "Laia Martí Roca", usuari: "lmarti", titol: "El consum d'aigua als centres educatius del barri", fase: "redaccio",
        paraules: 6200, setmana: 900, activitat: 3, sessions: sessionsPer(11, 70), fitxers: ["tr", "presentacio", "registre", "converses"], declaracio: "esborrany" },
      { nom: "Pau Vidal Serra", usuari: "pvidal", titol: "Les cooperatives agràries de la comarca (1950-1980)", fase: "analisi",
        paraules: 4100, setmana: 350, activitat: 1, sessions: sessionsPer(6, 55, { desplacament: 2 }), fitxers: ["tr", "full", "registre"] },
      { nom: "Aina Costa Bosch", usuari: "acosta", titol: "Com ha canviat el comerç de proximitat en vint anys", fase: "conclusions",
        paraules: 9800, setmana: 0, activitat: 9, sessions: sessionsPer(14, 85, { desplacament: 1, minim: 9 }), fitxers: ["tr", "presentacio", "registre", "converses"], declaracio: "signada", lliurat: 8 },
      { nom: "Marc Roig Font", usuari: "mroig", titol: "", fase: "marc_teoric",
        paraules: 1200, setmana: null, activitat: 21, sessions: sessionsPer(1, 0, { minim: 24 }), fitxers: ["tr", "registre"] },
      { nom: "Júlia Pons Riera", usuari: "jpons", titol: "La premsa local durant la Transició", fase: "marc_teoric",
        paraules: 2300, setmana: 600, activitat: 2, sessions: [], fitxers: ["tr", "registre"] },
      { nom: "Biel Sala Mora", usuari: "bsala", titol: "Hàbits de lectura de l'alumnat de primer d'ESO", fase: "treball_camp",
        paraules: 3500, setmana: 200, activitat: 4, sessions: sessionsPer(4, 40, { desplacament: 4, nivellMaxim: 1 }), fitxers: ["tr", "full", "registre"] },
      { nom: "Ona Ribas Coll", usuari: "oribas", titol: "L'evolució dels noms de carrer del municipi", fase: "conclusions",
        paraules: 8900, setmana: 1500, activitat: 0, sessions: sessionsPer(9, 0, { totAlFinal: true, desplacament: 3 }), fitxers: ["tr", "presentacio", "registre"] },
      { nom: "Nil Camps Oliva", usuari: "ncamps", titol: "", fase: "tema",
        paraules: null, setmana: null, activitat: null, sessions: sessionsPer(2, 10), fitxers: [] },
    ],
  },
  {
    nom: "TR 2n Batx B · Ciències i tecnologia", tipus: "tr", tutor: { nom: "Núria Soler Camps", usuari: "nsoler" },
    alumnes: [
      { nom: "Jan Ortiz Vives", usuari: "jortiz", titol: "Qualitat de l'aire a tres carrers del centre", fase: "analisi",
        paraules: 5300, setmana: 700, activitat: 2, sessions: sessionsPer(8, 60, { desplacament: 5 }), fitxers: ["tr", "full", "registre"] },
      { nom: "Clara Mas Torrent", usuari: "cmas", titol: "Un hort escolar amb reg automàtic", fase: "redaccio",
        paraules: 7400, setmana: 1100, activitat: 1, sessions: sessionsPer(10, 75, { desplacament: 6 }), fitxers: ["tr", "presentacio", "registre", "converses"], declaracio: "esborrany" },
      { nom: "Arnau Gil Prat", usuari: "agil", titol: "Les matemàtiques de la música: escales i freqüències", fase: "metodologia",
        paraules: 1900, setmana: 150, activitat: 6, sessions: sessionsPer(3, 30, { desplacament: 7 }), fitxers: ["tr", "registre"] },
      { nom: "Emma Rius Casas", usuari: "erius", titol: "Microplàstics a la riera: un mostreig", fase: "conclusions",
        paraules: 9100, setmana: 0, activitat: 5, sessions: sessionsPer(12, 80, { desplacament: 8, minim: 6 }), fitxers: ["tr", "presentacio", "full", "registre"], declaracio: "signada", lliurat: 4 },
      { nom: "Pol Serra Bonet", usuari: "pserra", titol: "", fase: "tema",
        paraules: 400, setmana: null, activitat: 18, sessions: [], fitxers: ["tr"] },
    ],
  },
  {
    nom: "Filosofia 2n Batx A · Assaig", tipus: "altre", document: "Assaig de filosofia", lliuramentDies: 19,
    tutor: { nom: "Jordi Ferrer Puig", usuari: "jferrer" },
    alumnes: [
      { nom: "Laia Martí Roca", usuari: "lmarti", titol: "La tècnica és neutral?", fase: "redaccio",
        paraules: 1450, setmana: 520, activitat: 1, sessions: sessionsPer(4, 18, { llista: SESSIONS_ALTRE }), fitxers: ["tr", "registre"] },
      { nom: "Pau Vidal Serra", usuari: "pvidal", titol: "", fase: "cerca",
        paraules: 300, setmana: null, activitat: 4, sessions: sessionsPer(2, 12, { llista: SESSIONS_ALTRE, desplacament: 1 }), fitxers: ["tr"] },
      { nom: "Aina Costa Bosch", usuari: "acosta", titol: "Tècnica i llibertat", fase: "elaboracio",
        paraules: 900, setmana: 400, activitat: 2, sessions: sessionsPer(3, 15, { llista: SESSIONS_ALTRE, desplacament: 2 }), fitxers: ["tr", "registre"] },
      { nom: "Júlia Pons Riera", usuari: "jpons", titol: "", fase: "planificacio",
        paraules: null, setmana: null, activitat: null, sessions: [], fitxers: [] },
    ],
  },
];

const NOM_FITXER = {
  tr: (n, document = "Treball de recerca") => [`${n} - ${document}`, "application/vnd.google-apps.document"],
  presentacio: (n) => [`${n} - Presentació de la defensa`, "application/vnd.google-apps.presentation"],
  full: (n) => [`${n} - Dades i gràfics`, "application/vnd.google-apps.spreadsheet"],
  registre: (n) => [`${n} - Registre d'ús de la IA`, "application/vnd.google-apps.document"],
  converses: () => ["Converses amb Gemini (exportació).txt", "text/plain"],
};

const DECLARACIO = {
  eines: "Gemini amb el compte del centre durant tot el treball i DeepL per traduir dos articles en anglès.",
  usos: "Tria del tema i marc teòric: nivell 1 (idees i comprensió). Anàlisi: nivell 2 (fórmules del full de càlcul). Redacció: nivell 2 (revisió de text propi). Treball de camp i conclusions: nivell 0.",
  propi: "La hipòtesi, el disseny de l'enquesta, la recollida de dades, l'anàlisi i les conclusions són meves.",
  verificacio: "He contrastat les definicions amb dues fonts oficials. He detectat una fórmula errònia i una dada de consum que la IA no va saber justificar, i les he descartades.",
  prompts: "«Explica'm la diferència entre consum domèstic i consum municipal d'aigua.»\n«Revisa l'ortografia i la puntuació d'aquest paràgraf que he escrit jo.»\n«Què vol dir que dues variables tenen correlació però no causalitat?»",
  reflexio: "He après que la IA va bé per entendre conceptes i per revisar, però que s'equivoca amb dades concretes. Una altra vegada registraria les sessions el mateix dia, perquè al cap d'una setmana ja no recordava què havia descartat.",
};

/** Text de mostra del TR (inventat) amb el nombre de paraules que es demana. */
function textDeMostra(titol, paraules) {
  const frases = [
    `Aquest document és un text de mostra de la demo de Bitàcola i no correspon a cap treball real.`,
    `El treball «${titol}» parteix d'una pregunta de recerca concreta i d'una hipòtesi que es pot comprovar amb dades pròpies.`,
    `El marc teòric recull les definicions necessàries i les fonts que s'han consultat i contrastat.`,
    `La metodologia descriu com s'han recollit les dades, amb quins instruments i durant quant de temps.`,
    `L'anàlisi presenta els resultats amb taules i gràfics, i en discuteix els límits.`,
    `Les conclusions responen la pregunta inicial i proposen línies per continuar la recerca.`,
  ];
  // Exactament `paraules` paraules: l'última frase es talla on calgui.
  const linies = [];
  let n = 0;
  for (let i = 0; n < paraules; i++) {
    const mots = frases[i % frases.length].split(" ").slice(0, paraules - n);
    linies.push(mots.join(" "));
    n += mots.length;
  }
  return linies.join("\n");
}

const client = new pg.Client({ connectionString: url, ssl: opcioSsl(url) });
await client.connect();
const q = (text, params) => client.query(text, params);

try {
  await q("BEGIN");
  await q("DELETE FROM centres WHERE domini_google = $1", [CENTRE.domini]);
  const lliurament = dia(new Date(ara.getTime() + 38 * 86400000));
  const inici = dia(fa(90));
  const centreId = (await q(
    `INSERT INTO centres (nom, domini_google, curs_actiu, data_inici, data_lliurament, es_demo) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [CENTRE.nom, CENTRE.domini, CURS, inici, lliurament, CENTRE.es_demo],
  )).rows[0].id;

  // Una persona pot sortir a més d'un grup (el mateix tutor, o un alumne amb el TR i un altre treball): es crea un sol cop.
  const usuaris = new Map();
  const creaUsuari = async (nom, usuari, rols, acceptada) => {
    if (usuaris.has(usuari)) return usuaris.get(usuari);
    const id = (await q(`INSERT INTO usuaris (centre_id, correu, nom, rols) VALUES ($1, $2, $3, $4) RETURNING id`,
      [centreId, `${usuari}@${CENTRE.domini}`, nom, rols])).rows[0].id;
    if (acceptada) await q(`INSERT INTO acceptacions (usuari_id, versio_text, data) VALUES ($1, $2, $3)`, [id, "2026-11.v2", fa(80)]);
    usuaris.set(usuari, id);
    return id;
  };

  await creaUsuari("Roser Vilalta Mas", "rvilalta", ["coordinacio"], false);

  for (const [gi, g] of GRUPS.entries()) {
    const nouTutor = !usuaris.has(g.tutor.usuari);
    const tutorId = await creaUsuari(g.tutor.nom, g.tutor.usuari, ["tutor"], false);
    if (nouTutor) {
      await q(`INSERT INTO connexions_google (usuari_id, centre_id, correu_google, refresh_token_xifrat, scopes, connectada_a, darrer_us)
               VALUES ($1, $2, $3, $4, 'demo', $5, $6)`,
        [tutorId, centreId, `${g.tutor.usuari}@${CENTRE.domini}`, xifrar("token-de-mostra-sense-valor"), fa(85), fa(0, 9)]);
    }
    // Als TR la data la fixa la coordinació; als altres treballs, la tasca de Classroom.
    const dataTasca = g.lliuramentDies ? dia(new Date(ara.getTime() + g.lliuramentDies * 86400000)) : null;
    const grupId = (await q(
      `INSERT INTO grups (centre_id, tutor_id, nom, curs, tipus, data_lliurament, classroom_curs_id, classroom_tasca_id, darrera_recollida)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [centreId, tutorId, g.nom, CURS, g.tipus, dataTasca, `demo-curs-${gi + 1}`, `demo-tasca-${gi + 1}`, fa(0, 9)],
    )).rows[0].id;

    for (const [ai, a] of g.alumnes.entries()) {
      // A la demo la benvinguda ja està acceptada (no s'hi pot escriure). Al centre de proves, la primera alumna la veu.
      const acceptada = CENTRE.es_demo || !(gi === 0 && ai === 0);
      const alumneId = await creaUsuari(a.nom, a.usuari, ["alumne"], acceptada);
      // L'altre treball es crea després que el TR: la demo obre primer el TR.
      const creat = g.tipus === "tr" ? fa(90) : fa(20);
      const treballId = (await q(
        `INSERT INTO treballs (centre_id, alumne_id, tutor_id, grup_id, tipus, titol, curs, fase, estat, classroom_lliurament_id, creat_a)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
        [centreId, alumneId, tutorId, grupId, g.tipus, a.titol, CURS, a.fase, a.lliurat !== undefined ? "lliurat" : "en_curs", `demo-lliurament-${gi + 1}-${ai + 1}`, creat],
      )).rows[0].id;

      for (const s of a.sessions) {
        await q(
          `INSERT INTO sessions_ia (treball_id, data, eina, fase, us, nivell, preguntes, decisio_alumne, nota_propia, resum_original, origen, creat_a)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, '', 'resum', $10)`,
          [treballId, dia(s.quan), s.eina, s.fase, s.us, s.nivell, JSON.stringify(s.preguntes), s.decisio, s.nota, s.quan],
        );
      }

      const modificat = a.activitat === null ? null : fa(a.activitat, 3);
      const fitxersCongelats = [];
      for (const tipus of a.fitxers) {
        const [nom, mime] = NOM_FITXER[tipus](a.nom, g.document);
        const driveId = `demo-${tipus}-${gi + 1}-${ai + 1}`;
        const paraules = tipus === "tr" ? a.paraules : tipus === "registre" ? a.sessions.length * 85 : tipus === "converses" ? 2400 : tipus === "presentacio" ? 320 : null;
        await q(`INSERT INTO fitxers_treball (treball_id, drive_id, nom, tipus, mime, modificat_a, paraules) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [treballId, driveId, nom, tipus, mime, tipus === "tr" ? modificat : fa((a.activitat ?? 5) + 2), paraules]);
        fitxersCongelats.push({ drive_id: driveId, nom, tipus, hash: paraules === null ? null : empremta(`${driveId}:${paraules}`), paraules });
      }

      // Creixement del document: tres versions conegudes, l'última és l'actual.
      if (a.paraules !== null && a.activitat !== null) {
        const driveId = `demo-tr-${gi + 1}-${ai + 1}`;
        const abans = a.setmana === null ? null : a.paraules - a.setmana;
        const punts = [];
        if (abans !== null) {
          punts.push([fa(a.activitat + 24), Math.round(abans * 0.6)]);
          punts.push([fa(Math.max(a.activitat + 8, 8)), abans]);
        }
        punts.push([modificat, a.paraules]);
        let previ = 0;
        for (const [k, [data, paraules]] of punts.entries()) {
          await q(`INSERT INTO versions_document (treball_id, fitxer_id, revisio_id, data, paraules, paraules_afegides) VALUES ($1, $2, $3, $4, $5, $6)`,
            [treballId, driveId, `demo-rev-${k + 1}`, data, paraules, Math.max(0, paraules - previ)]);
          previ = paraules;
        }
      }

      if (a.declaracio) {
        const signada = a.declaracio === "signada";
        const contingut = signada ? DECLARACIO : { eines: DECLARACIO.eines, usos: DECLARACIO.usos, propi: "", verificacio: "", prompts: "", reflexio: "" };
        await q(`INSERT INTO declaracions (treball_id, contingut, sense_dades_tercers, nom_signatura, signada_a, actualitzada_a)
                 VALUES ($1, $2::jsonb, $3, $4, $5, $6)`,
          [treballId, JSON.stringify(contingut), signada, signada ? a.nom : null, signada ? fa(a.lliurat + 1) : null, fa(signada ? a.lliurat + 1 : 2)]);
      }

      if (a.lliurat !== undefined) {
        const text = textDeMostra(a.titol, a.paraules);
        const dossier = JSON.stringify({ declaracio: { contingut: DECLARACIO, nom_signatura: a.nom }, sessions: a.sessions.length });
        const congelats = fitxersCongelats.map((f) => (f.tipus === "tr" ? { ...f, hash: empremta(text), paraules: comptaParaules(text) } : f));
        await q(
          `INSERT INTO lliuraments (treball_id, lliurat_a, congelat_a, text_tr_xifrat, hash_tr, paraules_tr, dossier_xifrat, hash_dossier, fitxers)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
          [treballId, fa(a.lliurat, 5), fa(a.lliurat, 1), xifrar(text), empremta(text), comptaParaules(text), xifrar(dossier), empremta(dossier), JSON.stringify(congelats)],
        );
        await q(`UPDATE fitxers_treball SET paraules = $2 WHERE treball_id = $1 AND tipus = 'tr'`, [treballId, comptaParaules(text)]);
      }
    }
  }
  // ─── Actes de reunió: dos òrgans, una acta publicada i dues convocatòries ───
  // El docent és el primer amb aquest rol: és qui obre la demo com a «Docent» (cap de Matemàtiques).
  const montse = await creaUsuari("Montse Riera Pou", "mriera", ["docent"], false);
  const pau = await creaUsuari("Pau Casals Roig", "pcasals", ["docent"], false);
  const jordi = usuaris.get("jferrer");
  const nuria = usuaris.get("nsoler");
  const mates = (await q(`INSERT INTO organs (centre_id, nom, tipus) VALUES ($1, $2, 'departament') RETURNING id`, [centreId, "Departament de Matemàtiques"])).rows[0].id;
  const equip = (await q(`INSERT INTO organs (centre_id, nom, tipus) VALUES ($1, $2, 'equip_docent') RETURNING id`, [centreId, "Equip docent de 2n de Batxillerat"])).rows[0].id;
  for (const [organ, usuari, rol] of [[mates, montse, "cap"], [mates, pau, "membre"], [mates, nuria, "membre"], [equip, jordi, "cap"], [equip, nuria, "membre"], [equip, montse, "membre"]]) {
    await q(`INSERT INTO membres_organ (organ_id, centre_id, usuari_id, rol) VALUES ($1, $2, $3, $4)`, [organ, centreId, usuari, rol]);
  }
  const reunio = (organ, dies, hora, estat, extra = {}) => q(
    `INSERT INTO reunions (centre_id, organ_id, curs, data, hora_inici, hora_fi, lloc, ordre_dia, estat, numero, num_presents, num_excusats, num_absents,
       resum, ia_revisio, ia_resum, drive_fitxer_id, drive_url, convocada_per, convocada_a, desada_a, publicada_a)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12, $13, $14::jsonb, $15, $16, $17, $18, $19, $20, $21, $22)`,
    [centreId, organ, CURS, dia(new Date(ara.getTime() + dies * 86400000)), hora, extra.fi ?? null, extra.lloc ?? "Sala de reunions",
      JSON.stringify(extra.ordre ?? ["Lectura i aprovació de l'acta anterior", "Precs i preguntes"]), estat, extra.numero ?? null,
      extra.presents ?? null, extra.excusats ?? null, extra.absents ?? null, extra.resum ? JSON.stringify(extra.resum) : null,
      Boolean(extra.resum), Boolean(extra.resum), extra.resum ? "demo-acta" : null, extra.resum ? "https://drive.google.com/" : null,
      extra.convoca ?? montse, fa(Math.max(1, -dies + 7)), extra.resum ? fa(-dies - 1) : null, estat === "publicada" ? fa(-dies - 1) : null],
  );
  await reunio(mates, -14, "13:30", "publicada", {
    fi: "15:00", numero: 1, presents: 3, excusats: 0, absents: 0,
    ordre: ["Lectura i aprovació de l'acta anterior", "Calendari de proves trimestrals", "Proves de competències bàsiques de 4t d'ESO", "Precs i preguntes"],
    resum: {
      resum_executiu: "Es revisa el calendari de proves del primer trimestre i es prepara el simulacre de competències bàsiques de 4t d'ESO.",
      temes_principals: ["Calendari de proves trimestrals", "Simulacre de competències bàsiques", "Material comú de 1r d'ESO"],
      acords: [
        { text: "Deixar una setmana de marge entre les proves de matemàtiques i les de les altres àrees.", tipus: "acord" },
        { text: "Preparar el simulacre de competències bàsiques amb el model de l'any passat.", tipus: "tasca" },
        { text: "La coordinació informa que el claustre de desembre serà telemàtic.", tipus: "informatiu" },
      ],
      tasques_pendents: ["Enviar la proposta de calendari a la coordinació abans de divendres.", "Revisar el dossier de problemes de 1r d'ESO."],
    },
  });
  await reunio(mates, -2, "13:30", "convocada", { ordre: ["Lectura i aprovació de l'acta anterior", "Resultats del simulacre de competències bàsiques", "Precs i preguntes"] });
  await reunio(mates, 6, "13:30", "convocada", { fi: "14:30", ordre: ["Lectura i aprovació de l'acta anterior", "Avaluació del primer trimestre", "Precs i preguntes"] });
  await reunio(equip, 3, "16:00", "convocada", { lloc: "Aula 2.4", convoca: jordi, ordre: ["Seguiment del treball de recerca", "Preparació de les sessions d'avaluació", "Precs i preguntes"] });

  // ─── Acció tutorial: el grup de tutoria del primer tutor, amb unes quantes entrevistes (només metadades) ───
  const tutoria = (await q(
    `INSERT INTO grups_tutoria (centre_id, tutor_id, nom, curs, etapa, classroom_curs_id, darrera_lectura) VALUES ($1, $2, $3, $4, 'batxillerat', 'demo-tutoria-1', $5) RETURNING id`,
    [centreId, jordi, "Tutoria 2n Batx A", CURS, fa(0, 9)],
  )).rows[0].id;
  const alumnesTutoria = GRUPS[0].alumnes.map((a) => usuaris.get(a.usuari));
  for (const id of alumnesTutoria) await q(`INSERT INTO alumnes_tutoria (grup_id, centre_id, alumne_id) VALUES ($1, $2, $3)`, [tutoria, centreId, id]);
  const ENTREVISTES = [
    { alumne: 0, dies: 40, canal: "entrevista", inter: ["mare", "alumne"], motius: ["seguiment"], acords: ["seguiment"], lliures: false },
    { alumne: 0, dies: 9, canal: "trucada", inter: ["mare"], motius: ["avaluacio"], acords: ["proper_trimestre"], lliures: true },
    { alumne: 1, dies: 21, canal: "entrevista", inter: ["pare", "mare"], motius: ["dificultats", "orientacio"], acords: ["reforc", "orientacio"], lliures: false },
    { alumne: 3, dies: 5, canal: "entrevista", inter: ["alumne"], motius: ["absentisme"], acords: ["familia_actua", "seguiment"], lliures: true },
  ];
  for (const e of ENTREVISTES) {
    const alumne = alumnesTutoria[e.alumne];
    if (!alumne) continue;
    await q(
      `INSERT INTO entrevistes (centre_id, grup_id, alumne_id, tutor_id, curs, etapa, data, canal, interlocutors, motius, acords, acords_lliures)
       VALUES ($1, $2, $3, $4, $5, 'batxillerat', $6, $7, $8, $9, $10, $11)`,
      [centreId, tutoria, alumne, jordi, CURS, dia(fa(e.dies)), e.canal, e.inter, e.motius, e.acords, e.lliures],
    );
    await q(`INSERT INTO documents_tutoria (alumne_id, centre_id, drive_carpeta_id, drive_fitxer_id, drive_url) VALUES ($1, $2, 'demo', $3, 'https://drive.google.com/')
             ON CONFLICT (alumne_id) DO NOTHING`, [alumne, centreId, `demo-fml02-${alumne}`]);
  }

  // Dos grups més de batxillerat: amb tres grups l'etapa ja surt a les dades agregades de la coordinació.
  for (const [i, g] of [[2, GRUPS[1]], [3, GRUPS[2]]]) {
    const grup = (await q(
      `INSERT INTO grups_tutoria (centre_id, tutor_id, nom, curs, etapa, classroom_curs_id, darrera_lectura) VALUES ($1, $2, $3, $4, 'batxillerat', $5, $6) RETURNING id`,
      [centreId, nuria, `Tutoria 2n Batx ${i === 2 ? "B" : "C"}`, CURS, `demo-tutoria-${i}`, fa(1, 3)],
    )).rows[0].id;
    const ids = g.alumnes.map((a) => usuaris.get(a.usuari));
    for (const id of ids) await q(`INSERT INTO alumnes_tutoria (grup_id, centre_id, alumne_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [grup, centreId, id]);
    for (const [k, id] of ids.slice(0, i === 2 ? 3 : 1).entries()) {
      await q(
        `INSERT INTO entrevistes (centre_id, grup_id, alumne_id, tutor_id, curs, etapa, data, canal, interlocutors, motius, acords)
         VALUES ($1, $2, $3, $4, $5, 'batxillerat', $6, $7, $8, $9, $10)`,
        [centreId, grup, id, nuria, CURS, dia(fa(6 + k * 7)), k % 2 ? "trucada" : "entrevista", k % 2 ? ["pare"] : ["mare", "alumne"],
          [["orientacio"], ["avaluacio", "seguiment"], ["fct"]][k % 3], [["orientacio"], ["proper_trimestre"], ["seguiment"]][k % 3]],
      );
    }
  }

  // ─── Informes de l'equip docent: l'equip del grup de Jordi (com si vingués del quadrant) i una petició a mig respondre ───
  const GRUP_Q = "2BATX Tecnològic 2BTA";
  const EQUIP = [
    ["Matemàtiques", "M.Riera", montse, false], ["Física", "P.Casals", pau, false], ["Química", "N.Soler", nuria, false],
    ["Tecnologia i Enginyeria", "J.Ferrer", jordi, false], ["Anglès", "X.Nou", null, false], ["Dibuix Tècnic", "P.Casals", pau, true],
  ];
  for (const [i, [materia, nom, docent, optativa]] of EQUIP.entries()) {
    await q(`INSERT INTO equips_docents (centre_id, curs, grup, materia, nom_quadrant, clau_nom, docent_id, optativa, ordre) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [centreId, CURS, GRUP_Q, materia, nom, nom.toLowerCase().replace(/[^a-z]/g, ""), docent, optativa, i]);
  }
  await q(`UPDATE grups_tutoria SET grup_quadrant = $2 WHERE id = $1`, [tutoria, GRUP_Q]);
  const alumneInforme = alumnesTutoria[1];
  if (alumneInforme) {
    const peticio = (await q(
      `INSERT INTO peticions_informe (centre_id, grup_id, alumne_id, tutor_id, curs, data_entrevista, hora_entrevista, data_limit, avisos_enviats_a)
       VALUES ($1, $2, $3, $4, $5, $6, '17:00', $7, $8) RETURNING id`,
      [centreId, tutoria, alumneInforme, jordi, CURS, dia(fa(-6)), dia(fa(-3)), fa(1)],
    )).rows[0].id;
    const RESPOSTES = [
      ["Matemàtiques", montse, "resposta", "be", "a_vegades", "assolit", ["pregunta_dubtes", "examens"], "Va millorant des de l'última prova."],
      ["Física", pau, "resposta", "molt_be", "sempre", "notable", ["participa", "treballador"], null],
      ["Química", nuria, "pendent", null, null, null, [], null],
      ["Tecnologia i Enginyeria", jordi, "pendent", null, null, null, [], null],
    ];
    for (const [i, [materia, docent, estat, treball, deures, assoliment, observacions, nota]] of RESPOSTES.entries()) {
      await q(
        `INSERT INTO respostes_informe (peticio_id, centre_id, materia, docent_id, ordre, estat, treball, deures, assoliment, observacions, nota, respost_a)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [peticio, centreId, materia, docent, i, estat, treball, deures, assoliment, observacions, nota, estat === "pendent" ? null : fa(0, 2)],
      );
    }
  }

  await q("COMMIT");
  const n = GRUPS.reduce((s, g) => s + g.alumnes.length, 0);
  console.log(`${CENTRE.nom} sembrat: ${GRUPS.length} grups, ${n} treballs, ${usuaris.size} persones (curs ${CURS}).`);
} catch (e) {
  await q("ROLLBACK").catch(() => undefined);
  console.error("No s'ha pogut sembrar:", e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
