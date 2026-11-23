-- Gestió d'usuaris des d'una fulla de càlcul del Drive del centre.
--
-- La coordinació (o l'admin) enllaça una fulla de Google amb el professorat i
-- l'alumnat. Bitàcola la llegeix amb el compte propi del centre (el de les
-- actes), ensenya els canvis i, quan algú els confirma, els aplica: rols,
-- altes, baixes i membres dels departaments. La fulla viu al Drive del centre;
-- aquí només se'n guarda l'identificador.

-- Nou rol: admin. Gestiona els usuaris i la configuració, però no veu els treballs.
-- (La direcció entra amb el rol de coordinació: veu el mateix.)
ALTER TABLE usuaris DROP CONSTRAINT usuaris_rols_check;
ALTER TABLE usuaris ADD CONSTRAINT usuaris_rols_check
  CHECK (rols <@ ARRAY['alumne', 'docent', 'tutor', 'coordinacio', 'admin'] AND cardinality(rols) > 0);

ALTER TABLE centres ADD COLUMN full_usuaris_id TEXT;
ALTER TABLE centres ADD COLUMN full_usuaris_nom TEXT;
ALTER TABLE centres ADD COLUMN full_usuaris_sincronitzat_a TIMESTAMPTZ;
