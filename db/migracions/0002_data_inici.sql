-- La coordinació fixa l'inici i el final (lliurament) del treball de recerca del curs.
ALTER TABLE centres ADD COLUMN data_inici DATE;
ALTER TABLE centres ADD CONSTRAINT centres_dates_ordenades
  CHECK (data_inici IS NULL OR data_lliurament IS NULL OR data_inici < data_lliurament);
