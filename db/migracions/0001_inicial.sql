-- Bitàcola, fase 1 (registre i lliurament).
-- Les taules de valoració, punts per aclarir i notificacions arriben amb la seva fase.
-- Dades personals: només nom i correu del centre (vegeu docs/DADES.md).

CREATE TABLE centres (
  id SERIAL PRIMARY KEY,
  nom TEXT NOT NULL,
  -- Un centre = un domini de Google Workspace.
  domini_google TEXT NOT NULL UNIQUE,
  curs_actiu TEXT NOT NULL,
  data_lliurament DATE,
  rubrica_versio TEXT NOT NULL DEFAULT 'v1',
  escala_versio TEXT NOT NULL DEFAULT 'propia-0-3.v1',
  -- Mesos després de tancar el curs en què s'esborren documents i anàlisis.
  termini_esborrat_mesos INT NOT NULL DEFAULT 12 CHECK (termini_esborrat_mesos BETWEEN 1 AND 60),
  -- Llindar de «salt gran» (el fa servir A6 a la fase 3).
  llindar_salt_paraules INT NOT NULL DEFAULT 1000 CHECK (llindar_salt_paraules BETWEEN 100 AND 20000),
  llindar_salt_minuts INT NOT NULL DEFAULT 15 CHECK (llindar_salt_minuts BETWEEN 1 AND 240),
  idioma_defecte TEXT NOT NULL DEFAULT 'ca' CHECK (idioma_defecte IN ('ca', 'es')),
  -- Centre de demostració: dades inventades, només lectura, sense correus.
  es_demo BOOLEAN NOT NULL DEFAULT FALSE,
  creat_a TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE usuaris (
  id SERIAL PRIMARY KEY,
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  correu TEXT NOT NULL UNIQUE,
  nom TEXT NOT NULL DEFAULT '',
  -- alumne | tutor | coordinacio. Un usuari pot ser tutor i coordinació alhora.
  rols TEXT[] NOT NULL DEFAULT '{alumne}' CHECK (rols <@ ARRAY['alumne', 'tutor', 'coordinacio'] AND cardinality(rols) > 0),
  idioma TEXT CHECK (idioma IN ('ca', 'es')),
  google_sub TEXT,
  actiu BOOLEAN NOT NULL DEFAULT TRUE,
  creat_a TIMESTAMPTZ NOT NULL DEFAULT now(),
  darrer_acces TIMESTAMPTZ
);
CREATE INDEX usuaris_centre ON usuaris (centre_id);

CREATE TABLE sessions (
  id_hash TEXT PRIMARY KEY,
  usuari_id INT NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
  expira_a TIMESTAMPTZ NOT NULL,
  creat_a TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sessions_usuari ON sessions (usuari_id);

-- Acceptació del text de benvinguda (què llegeix Bitàcola i qui ho veu).
CREATE TABLE acceptacions (
  usuari_id INT NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
  versio_text TEXT NOT NULL,
  data TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (usuari_id, versio_text)
);

-- Connexió de només lectura del tutor amb Classroom i Drive. Només el refresh
-- token, xifrat; l'access token no es desa mai.
CREATE TABLE connexions_google (
  usuari_id INT PRIMARY KEY REFERENCES usuaris(id) ON DELETE CASCADE,
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  correu_google TEXT NOT NULL,
  refresh_token_xifrat TEXT NOT NULL,
  scopes TEXT NOT NULL,
  estat TEXT NOT NULL DEFAULT 'activa' CHECK (estat IN ('activa', 'caducada')),
  connectada_a TIMESTAMPTZ NOT NULL DEFAULT now(),
  darrer_us TIMESTAMPTZ
);

-- Un grup = la tasca del TR d'un curs de Classroom, a càrrec d'un tutor.
CREATE TABLE grups (
  id SERIAL PRIMARY KEY,
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  tutor_id INT NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
  nom TEXT NOT NULL,
  curs TEXT NOT NULL,
  classroom_curs_id TEXT,
  classroom_tasca_id TEXT,
  darrera_recollida TIMESTAMPTZ,
  error_recollida TEXT,
  creat_a TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (centre_id, classroom_curs_id, classroom_tasca_id)
);
CREATE INDEX grups_tutor ON grups (tutor_id);

-- Un treball de recerca per alumne i curs.
CREATE TABLE treballs (
  id SERIAL PRIMARY KEY,
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  alumne_id INT NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
  tutor_id INT REFERENCES usuaris(id) ON DELETE SET NULL,
  grup_id INT REFERENCES grups(id) ON DELETE SET NULL,
  titol TEXT NOT NULL DEFAULT '',
  curs TEXT NOT NULL,
  fase TEXT NOT NULL DEFAULT 'tema'
    CHECK (fase IN ('tema', 'marc_teoric', 'metodologia', 'treball_camp', 'analisi', 'redaccio', 'conclusions')),
  estat TEXT NOT NULL DEFAULT 'en_curs'
    CHECK (estat IN ('en_curs', 'lliurat', 'en_revisio', 'revisat', 'tancat')),
  -- Identificador del lliurament de l'alumne a Classroom (studentSubmission).
  classroom_lliurament_id TEXT,
  creat_a TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (alumne_id, curs)
);
CREATE INDEX treballs_centre ON treballs (centre_id);
CREATE INDEX treballs_tutor ON treballs (tutor_id);

-- Registre d'ús de la IA: una fila per sessió. No s'edita ni s'esborra:
-- el valor del registre és que s'ha fet al moment.
CREATE TABLE sessions_ia (
  id SERIAL PRIMARY KEY,
  treball_id INT NOT NULL REFERENCES treballs(id) ON DELETE CASCADE,
  data DATE NOT NULL,
  eina TEXT NOT NULL,
  fase TEXT NOT NULL
    CHECK (fase IN ('tema', 'marc_teoric', 'metodologia', 'treball_camp', 'analisi', 'redaccio', 'conclusions')),
  us TEXT[] NOT NULL
    CHECK (us <@ ARRAY['idees', 'explicacio', 'estructura', 'revisio', 'traduccio', 'codi', 'dades'] AND cardinality(us) > 0),
  -- Escala pròpia del centre: 0 sense IA, 1 idees i comprensió, 2 revisió de text propi, 3 fragments generats i reelaborats.
  nivell SMALLINT NOT NULL CHECK (nivell BETWEEN 0 AND 3),
  preguntes JSONB NOT NULL DEFAULT '[]',
  decisio_alumne TEXT NOT NULL CHECK (decisio_alumne IN ('acceptat', 'modificat', 'descartat', 'barreja')),
  -- Què m'ha servit i què he decidit jo (línia pròpia de l'alumne).
  nota_propia TEXT NOT NULL DEFAULT '',
  resum_original TEXT NOT NULL DEFAULT '',
  -- 'resum' si A1 l'ha estructurat a partir d'un resum enganxat; 'manual' si l'alumne l'ha omplert.
  origen TEXT NOT NULL DEFAULT 'manual' CHECK (origen IN ('resum', 'manual')),
  dades_personals BOOLEAN NOT NULL DEFAULT FALSE,
  avisos JSONB NOT NULL DEFAULT '[]',
  creat_a TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sessions_ia_treball ON sessions_ia (treball_id, data);

CREATE FUNCTION sessions_ia_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'El registre de sessions no es pot modificar';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER sessions_ia_sense_canvis
  BEFORE UPDATE ON sessions_ia
  FOR EACH ROW EXECUTE FUNCTION sessions_ia_immutable();

-- Declaració final de l'alumne (plantilla de la guia docent). Un cop signada no es pot canviar.
CREATE TABLE declaracions (
  treball_id INT PRIMARY KEY REFERENCES treballs(id) ON DELETE CASCADE,
  contingut JSONB NOT NULL DEFAULT '{}',
  sense_dades_tercers BOOLEAN NOT NULL DEFAULT FALSE,
  nom_signatura TEXT,
  signada_a TIMESTAMPTZ,
  actualitzada_a TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- El que Bitàcola ha trobat a la carpeta de la tasca de cada alumne.
CREATE TABLE fitxers_treball (
  id SERIAL PRIMARY KEY,
  treball_id INT NOT NULL REFERENCES treballs(id) ON DELETE CASCADE,
  drive_id TEXT NOT NULL,
  nom TEXT NOT NULL,
  tipus TEXT NOT NULL CHECK (tipus IN ('tr', 'presentacio', 'full', 'registre', 'converses', 'altre')),
  mime TEXT NOT NULL DEFAULT '',
  modificat_a TIMESTAMPTZ,
  paraules INT,
  vist_a TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (treball_id, drive_id)
);

-- Versions del document del TR. A la fase 1 se'n desa la darrera de cada
-- recollida; A6 (fase 3) hi afegirà l'historial complet i els salts.
CREATE TABLE versions_document (
  id SERIAL PRIMARY KEY,
  treball_id INT NOT NULL REFERENCES treballs(id) ON DELETE CASCADE,
  fitxer_id TEXT NOT NULL,
  revisio_id TEXT NOT NULL,
  data TIMESTAMPTZ NOT NULL,
  paraules INT NOT NULL,
  paraules_afegides INT NOT NULL DEFAULT 0,
  UNIQUE (treball_id, fitxer_id, revisio_id)
);
CREATE INDEX versions_treball ON versions_document (treball_id, data);

-- Còpia congelada del lliurament: text extret xifrat + hash que prova que no ha canviat.
CREATE TABLE lliuraments (
  id SERIAL PRIMARY KEY,
  treball_id INT NOT NULL REFERENCES treballs(id) ON DELETE CASCADE,
  -- Quan Classroom diu que l'alumne ha marcat «Lliurat».
  lliurat_a TIMESTAMPTZ NOT NULL,
  congelat_a TIMESTAMPTZ NOT NULL DEFAULT now(),
  text_tr_xifrat TEXT,
  hash_tr TEXT,
  paraules_tr INT,
  -- Dossier de transparència: declaració + registre de sessions en aquell moment.
  dossier_xifrat TEXT NOT NULL,
  hash_dossier TEXT NOT NULL,
  -- La resta de fitxers: [{drive_id, nom, tipus, hash, paraules}].
  fitxers JSONB NOT NULL DEFAULT '[]',
  UNIQUE (treball_id, lliurat_a)
);

-- Traça de cada crida d'agent: versió del prompt, model, tokens i hora. Sense contingut.
CREATE TABLE analisis (
  id BIGSERIAL PRIMARY KEY,
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  usuari_id INT REFERENCES usuaris(id) ON DELETE SET NULL,
  treball_id INT REFERENCES treballs(id) ON DELETE CASCADE,
  lliurament_id INT REFERENCES lliuraments(id) ON DELETE CASCADE,
  agent TEXT NOT NULL,
  versio_prompt TEXT NOT NULL,
  model TEXT NOT NULL,
  entrada_hash TEXT NOT NULL,
  -- Sortida de l'agent quan cal conservar-la (fase 3). A1 no la desa: la sessió confirmada ja és a sessions_ia.
  sortida JSONB,
  tokens_entrada INT NOT NULL DEFAULT 0,
  tokens_sortida INT NOT NULL DEFAULT 0,
  estat TEXT NOT NULL CHECK (estat IN ('ok', 'error', 'revisio_manual')),
  creat_a TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX analisis_usuari_dia ON analisis (usuari_id, creat_a);

-- Cupo diari de tokens per centre.
CREATE TABLE quota_ia (
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  data DATE NOT NULL,
  tokens_usats INT NOT NULL DEFAULT 0,
  PRIMARY KEY (centre_id, data)
);

-- Qui ha vist, canviat o exportat què. Només identificadors, mai contingut.
CREATE TABLE registre_accions (
  id BIGSERIAL PRIMARY KEY,
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  usuari_id INT REFERENCES usuaris(id) ON DELETE SET NULL,
  accio TEXT NOT NULL,
  objecte TEXT NOT NULL DEFAULT '',
  data TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX registre_centre ON registre_accions (centre_id, data);
