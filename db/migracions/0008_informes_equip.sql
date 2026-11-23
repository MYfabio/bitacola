-- Informes de l'equip docent per preparar una entrevista amb la família.
--
-- 1) El quadrant: l'Excel del centre que diu quin docent fa cada matèria a cada
--    grup. Bitàcola el llegeix del Drive (com la fulla d'usuaris) i en desa
--    només el grup, la matèria i el docent.
-- 2) La petició: abans d'una entrevista, el tutor demana a l'equip docent de
--    l'alumne com li va a cada matèria.
-- 3) Les respostes: cada docent marca opcions tancades (codis) i, si vol, una
--    nota curta. Les notes s'esborren de Bitàcola quan l'informe es desa al
--    Drive de l'alumne; la resta, amb el termini del curs. Vegeu docs/DADES.md.

ALTER TABLE centres ADD COLUMN quadrant_id TEXT;
ALTER TABLE centres ADD COLUMN quadrant_nom TEXT;
ALTER TABLE centres ADD COLUMN quadrant_llegit_a TIMESTAMPTZ;

-- Una fila per grup, matèria i docent (tal com surt al quadrant: «M.Gómez»).
CREATE TABLE equips_docents (
  id SERIAL PRIMARY KEY,
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  curs TEXT NOT NULL,
  grup TEXT NOT NULL CHECK (char_length(grup) BETWEEN 1 AND 80),
  materia TEXT NOT NULL CHECK (char_length(materia) BETWEEN 1 AND 120),
  nom_quadrant TEXT NOT NULL CHECK (char_length(nom_quadrant) BETWEEN 1 AND 80),
  clau_nom TEXT NOT NULL,
  -- Buit si Bitàcola no ha sabut qui és: la coordinació ho resol una vegada.
  docent_id INT REFERENCES usuaris(id) ON DELETE SET NULL,
  -- Optatives i itineraris: a la petició surten desmarcades.
  optativa BOOLEAN NOT NULL DEFAULT FALSE,
  ordre INT NOT NULL DEFAULT 0,
  UNIQUE (centre_id, curs, grup, materia, clau_nom)
);
CREATE INDEX equips_docents_grup ON equips_docents (centre_id, curs, grup);

-- Noms del quadrant que la coordinació ha dit qui són. Es recorden d'un curs a l'altre.
CREATE TABLE alies_quadrant (
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  clau_nom TEXT NOT NULL,
  usuari_id INT NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
  PRIMARY KEY (centre_id, clau_nom)
);

-- Quin grup del quadrant és cada grup de tutoria (el tria el tutor).
ALTER TABLE grups_tutoria ADD COLUMN grup_quadrant TEXT;

CREATE TABLE peticions_informe (
  id SERIAL PRIMARY KEY,
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  grup_id INT NOT NULL REFERENCES grups_tutoria(id) ON DELETE CASCADE,
  alumne_id INT NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
  tutor_id INT REFERENCES usuaris(id) ON DELETE SET NULL,
  curs TEXT NOT NULL,
  data_entrevista DATE NOT NULL,
  hora_entrevista TEXT CHECK (hora_entrevista ~ '^[0-2][0-9]:[0-5][0-9]$'),
  data_limit DATE NOT NULL,
  estat TEXT NOT NULL DEFAULT 'oberta' CHECK (estat IN ('oberta', 'desada', 'anullada')),
  -- Transparència: si el resum per a l'entrevista el va proposar la IA.
  ia_resum BOOLEAN NOT NULL DEFAULT FALSE,
  drive_url TEXT,
  calendar_event_id TEXT,
  avisos_enviats_a TIMESTAMPTZ,
  desada_a TIMESTAMPTZ,
  creat_a TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (data_limit <= data_entrevista)
);
CREATE INDEX peticions_informe_grup ON peticions_informe (grup_id, creat_a DESC);
-- Una sola petició oberta per alumne.
CREATE UNIQUE INDEX peticions_informe_oberta ON peticions_informe (alumne_id) WHERE estat = 'oberta';

CREATE TABLE respostes_informe (
  id SERIAL PRIMARY KEY,
  peticio_id INT NOT NULL REFERENCES peticions_informe(id) ON DELETE CASCADE,
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  materia TEXT NOT NULL CHECK (char_length(materia) BETWEEN 1 AND 120),
  docent_id INT NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
  ordre INT NOT NULL DEFAULT 0,
  estat TEXT NOT NULL DEFAULT 'pendent' CHECK (estat IN ('pendent', 'resposta', 'no_el_tinc')),
  treball TEXT CHECK (treball IN ('molt_be', 'be', 'irregular', 'insuficient')),
  deures TEXT CHECK (deures IN ('sempre', 'gairebe_sempre', 'a_vegades', 'mai', 'no_en_posa')),
  assoliment TEXT CHECK (assoliment IN ('excellent', 'notable', 'assolit', 'no_assolit', 'sense_notes')),
  observacions TEXT[] NOT NULL DEFAULT '{}'
    CHECK (observacions <@ ARRAY['participa', 'pregunta_dubtes', 'treballador', 'bona_actitud', 'autonom', 'ha_millorat',
                                 'es_distreu', 'parla', 'material', 'examens', 'lliuraments', 'assistencia', 'conducta', 'reforc']),
  -- Text lliure i curt. S'esborra quan l'informe es desa al Drive.
  nota TEXT CHECK (char_length(nota) <= 400),
  respost_a TIMESTAMPTZ,
  UNIQUE (peticio_id, materia, docent_id)
);
CREATE INDEX respostes_informe_docent ON respostes_informe (docent_id, estat);
