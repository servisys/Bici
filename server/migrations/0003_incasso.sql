-- quando è stata raccolta l'ultima mazzetta da terra (freno agli incassi)
ALTER TABLE gioco ADD COLUMN incasso INTEGER NOT NULL DEFAULT 0;
