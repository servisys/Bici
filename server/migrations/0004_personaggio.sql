-- il personaggio creato dal giocatore (nome e scelte, in JSON)
ALTER TABLE gioco ADD COLUMN personaggio TEXT NOT NULL DEFAULT '';
