-- Mòdul d'actes de reunió: òrgans (departaments, equips docents, coordinació…),
-- reunions convocades i actes.
--
-- Bitàcola desa el mínim: la convocatòria (data, lloc, ordre del dia), els
-- recomptes d'assistència i el resum d'acords validat, sense noms. L'acta
-- completa, amb els noms i el text, només viu al Drive del centre: Bitàcola
-- en guarda l'enllaç. Vegeu docs/DADES.md.

-- Nou rol: docent. Professorat que no és tutor de cap treball però forma part
-- d'algun òrgan (i, per tant, veu i redacta actes).
ALTER TABLE usuaris DROP CONSTRAINT usuaris_rols_check;
ALTER TABLE usuaris ADD CONSTRAINT usuaris_rols_check
  CHECK (rols <@ ARRAY['alumne', 'docent', 'tutor', 'coordinacio'] AND cardinality(rols) > 0);

-- Un òrgan és qualsevol grup que es reuneix i fa actes. El configura la coordinació.
CREATE TABLE organs (
  id SERIAL PRIMARY KEY,
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  nom TEXT NOT NULL CHECK (char_length(nom) BETWEEN 1 AND 120),
  tipus TEXT NOT NULL CHECK (tipus IN ('departament', 'equip_docent', 'coordinacio', 'altre')),
  -- Carpeta del Drive del centre on es desen les seves actes (compartida amb el compte de Bitàcola).
  drive_carpeta_id TEXT,
  creat_a TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (centre_id, nom)
);

-- Qui en forma part. El cap convoca i redacta les actes; els membres les veuen.
CREATE TABLE membres_organ (
  organ_id INT NOT NULL REFERENCES organs(id) ON DELETE CASCADE,
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  usuari_id INT NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
  rol TEXT NOT NULL DEFAULT 'membre' CHECK (rol IN ('cap', 'membre')),
  PRIMARY KEY (organ_id, usuari_id)
);
CREATE INDEX membres_organ_usuari ON membres_organ (usuari_id);

-- Una reunió neix convocada. El dia de la reunió se'n redacta l'acta, es desa
-- al Drive i, finalment, es publica a l'arxiu.
CREATE TABLE reunions (
  id SERIAL PRIMARY KEY,
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  organ_id INT NOT NULL REFERENCES organs(id) ON DELETE CASCADE,
  curs TEXT NOT NULL,
  data DATE NOT NULL,
  hora_inici TIME NOT NULL,
  hora_fi TIME,
  lloc TEXT NOT NULL DEFAULT '',
  modalitat TEXT NOT NULL DEFAULT 'presencial' CHECK (modalitat IN ('presencial', 'telematica', 'mixta')),
  tipus TEXT NOT NULL DEFAULT 'ordinaria' CHECK (tipus IN ('ordinaria', 'extraordinaria')),
  -- Punts de l'ordre del dia: ["text", …].
  ordre_dia JSONB NOT NULL DEFAULT '[]',
  comentaris TEXT NOT NULL DEFAULT '',
  estat TEXT NOT NULL DEFAULT 'convocada' CHECK (estat IN ('convocada', 'desada', 'publicada')),
  -- Número d'acta dins de l'òrgan i el curs. S'assigna en desar-la al Drive.
  numero INT,
  -- Recomptes, mai noms.
  num_presents INT,
  num_excusats INT,
  num_absents INT,
  -- Resum validat per qui redacta: {resum_executiu, temes_principals[], acords[{text, tipus}], tasques_pendents[]}. Sense noms.
  resum JSONB,
  -- Transparència: si la IA hi ha intervingut (redacció i resum).
  ia_revisio BOOLEAN NOT NULL DEFAULT FALSE,
  ia_resum BOOLEAN NOT NULL DEFAULT FALSE,
  drive_fitxer_id TEXT,
  drive_url TEXT,
  convocada_per INT REFERENCES usuaris(id) ON DELETE SET NULL,
  convocada_a TIMESTAMPTZ NOT NULL DEFAULT now(),
  desada_a TIMESTAMPTZ,
  publicada_a TIMESTAMPTZ,
  UNIQUE (organ_id, curs, numero)
);
CREATE INDEX reunions_centre ON reunions (centre_id, data DESC);
CREATE INDEX reunions_organ ON reunions (organ_id, data DESC);

-- Compte de Google propi de Bitàcola (p. ex. bitacola@domini-del-centre) que
-- escriu les actes al Drive. Només veu les carpetes que el centre li comparteix.
-- Com a la resta de connexions: només el refresh token, xifrat.
CREATE TABLE compte_drive_actes (
  centre_id INT PRIMARY KEY REFERENCES centres(id) ON DELETE CASCADE,
  correu_google TEXT NOT NULL,
  refresh_token_xifrat TEXT NOT NULL,
  scopes TEXT NOT NULL,
  estat TEXT NOT NULL DEFAULT 'activa' CHECK (estat IN ('activa', 'caducada')),
  connectat_per INT REFERENCES usuaris(id) ON DELETE SET NULL,
  connectat_a TIMESTAMPTZ NOT NULL DEFAULT now(),
  darrer_us TIMESTAMPTZ
);
