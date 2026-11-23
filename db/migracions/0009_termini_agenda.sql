-- El termini per respondre una petició d'informe, a l'agenda dels docents.
-- És un esdeveniment de dia sencer al calendari del compte de Bitàcola, amb els
-- docents que encara han de respondre com a convidats (sense el nom de l'alumne).
-- Qui respon en surt; quan la petició es tanca, s'esborra.
ALTER TABLE peticions_informe ADD COLUMN calendar_termini_id TEXT;
