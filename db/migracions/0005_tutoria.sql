-- Acció tutorial: registre d'entrevistes amb l'alumnat, la família o l'empresa
-- (plantilla FML_02 del centre).
--
-- Dades de menors i famílies: Bitàcola en desa el mínim. De cada entrevista,
-- només la data, el canal, amb qui s'ha fet i els motius i acords marcats (codis
-- tancats). El que escriu el tutor (informació rellevant i acords lliures) va
-- únicament al document FML_02 de l'alumne, al Drive del centre. Les
-- entrevistes s'esborren amb el termini del centre, com els treballs. Vegeu docs/DADES.md.

-- Carpeta arrel de tutoria al Drive del centre (compartida amb el compte de Bitàcola).
-- A dins, Bitàcola hi crea una carpeta per alumne: així el traspàs de tutor no mou res.
ALTER TABLE centres ADD COLUMN drive_tutoria_carpeta_id TEXT;

-- Un grup de tutoria: una classe amb el seu tutor/a, importada d'un curs de Classroom.
CREATE TABLE grups_tutoria (
  id SERIAL PRIMARY KEY,
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  tutor_id INT NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
  nom TEXT NOT NULL CHECK (char_length(nom) BETWEEN 1 AND 200),
  curs TEXT NOT NULL,
  -- Per a les dades agregades de la coordinació (mai per tutor).
  etapa TEXT NOT NULL CHECK (etapa IN ('eso', 'batxillerat', 'fp', 'altre')),
  classroom_curs_id TEXT,
  darrera_lectura TIMESTAMPTZ,
  creat_a TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (centre_id, tutor_id, classroom_curs_id, curs)
);
CREATE INDEX grups_tutoria_tutor ON grups_tutoria (tutor_id, curs);

CREATE TABLE alumnes_tutoria (
  grup_id INT NOT NULL REFERENCES grups_tutoria(id) ON DELETE CASCADE,
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  alumne_id INT NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
  PRIMARY KEY (grup_id, alumne_id)
);
CREATE INDEX alumnes_tutoria_alumne ON alumnes_tutoria (alumne_id);

-- El document FML_02 de cada alumne: un de sol, acumulatiu, que el segueix d'un curs a l'altre.
CREATE TABLE documents_tutoria (
  alumne_id INT PRIMARY KEY REFERENCES usuaris(id) ON DELETE CASCADE,
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  drive_carpeta_id TEXT NOT NULL,
  drive_fitxer_id TEXT NOT NULL,
  drive_url TEXT NOT NULL,
  actualitzat_a TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Una entrevista. Sense cap text lliure.
CREATE TABLE entrevistes (
  id SERIAL PRIMARY KEY,
  centre_id INT NOT NULL REFERENCES centres(id) ON DELETE CASCADE,
  grup_id INT REFERENCES grups_tutoria(id) ON DELETE SET NULL,
  alumne_id INT NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
  tutor_id INT REFERENCES usuaris(id) ON DELETE SET NULL,
  curs TEXT NOT NULL,
  etapa TEXT NOT NULL CHECK (etapa IN ('eso', 'batxillerat', 'fp', 'altre')),
  data DATE NOT NULL,
  canal TEXT NOT NULL CHECK (canal IN ('entrevista', 'trucada')),
  interlocutors TEXT[] NOT NULL
    CHECK (interlocutors <@ ARRAY['alumne', 'pare', 'mare', 'tutor_empresa', 'altres'] AND cardinality(interlocutors) > 0),
  motius TEXT[] NOT NULL DEFAULT '{}'
    CHECK (motius <@ ARRAY['seguiment', 'dificultats', 'comportament', 'absentisme', 'nese', 'orientacio', 'familia', 'fct', 'avaluacio', 'altres']),
  acords TEXT[] NOT NULL DEFAULT '{}'
    CHECK (acords <@ ARRAY['reforc', 'seguiment', 'nese', 'orientacio', 'familia_actua', 'centre_actua', 'empresa_seguiment', 'mediacio', 'proper_trimestre', 'cap_accio']),
  -- Si hi ha acords escrits a mà (el text només és al document).
  acords_lliures BOOLEAN NOT NULL DEFAULT FALSE,
  -- Transparència: si la IA ha proposat la redacció.
  ia_redaccio BOOLEAN NOT NULL DEFAULT FALSE,
  creat_a TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX entrevistes_alumne ON entrevistes (alumne_id, data DESC);
CREATE INDEX entrevistes_centre_curs ON entrevistes (centre_id, curs);
