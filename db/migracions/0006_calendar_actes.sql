-- Convocatòries amb invitació de Google Calendar, enviada des del compte propi
-- de Bitàcola als membres de l'òrgan. Es desa l'identificador de l'esdeveniment
-- per poder-lo actualitzar o anul·lar; els correus dels convidats no es desen
-- (es llegeixen dels membres en el moment de convocar).
ALTER TABLE reunions ADD COLUMN calendar_event_id TEXT;
ALTER TABLE reunions ADD COLUMN invitacio_enviada_a TIMESTAMPTZ;
