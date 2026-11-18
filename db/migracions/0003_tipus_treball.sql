-- Bitàcola per a qualsevol treball llarg de l'alumnat, començant pel TR.
--
-- Cada grup (una tasca de Classroom) té un tipus:
--   tr     treball de recerca: fases del TR, dates de la coordinació, visible per a la coordinació;
--   altre  qualsevol altre treball (projecte, memòria, assaig…): fases genèriques i data de la tasca.
-- Els grups i treballs que ja hi havia són TR.

ALTER TABLE grups ADD COLUMN tipus TEXT NOT NULL DEFAULT 'tr' CHECK (tipus IN ('tr', 'altre'));
-- Data de lliurament de la tasca a Classroom (dueDate). Es torna a llegir a cada recollida.
ALTER TABLE grups ADD COLUMN data_lliurament DATE;

-- El tipus del treball és el del seu grup. Es copia en crear-lo perquè un TR
-- continuï sent un TR encara que el grup desaparegui.
ALTER TABLE treballs ADD COLUMN tipus TEXT NOT NULL DEFAULT 'tr' CHECK (tipus IN ('tr', 'altre'));

-- Abans: un treball per alumne i curs. Ara: un per alumne i tasca.
ALTER TABLE treballs DROP CONSTRAINT treballs_alumne_id_curs_key;
ALTER TABLE treballs ADD CONSTRAINT treballs_alumne_grup_key UNIQUE (alumne_id, grup_id);
-- El TR continua sent un per alumne i curs (si canvia de tutor, el treball el segueix).
CREATE UNIQUE INDEX treballs_un_tr_per_curs ON treballs (alumne_id, curs) WHERE tipus = 'tr';
CREATE INDEX treballs_alumne ON treballs (alumne_id, curs);

-- Fases: les del TR més les genèriques (redacció és de tots dos).
ALTER TABLE treballs DROP CONSTRAINT treballs_fase_check;
ALTER TABLE treballs ADD CONSTRAINT treballs_fase_check CHECK (fase IN (
  'tema', 'marc_teoric', 'metodologia', 'treball_camp', 'analisi', 'redaccio', 'conclusions',
  'planificacio', 'cerca', 'elaboracio', 'revisio', 'presentacio'));
ALTER TABLE sessions_ia DROP CONSTRAINT sessions_ia_fase_check;
ALTER TABLE sessions_ia ADD CONSTRAINT sessions_ia_fase_check CHECK (fase IN (
  'tema', 'marc_teoric', 'metodologia', 'treball_camp', 'analisi', 'redaccio', 'conclusions',
  'planificacio', 'cerca', 'elaboracio', 'revisio', 'presentacio'));
