-- modalità gioco: soldi, garage e la missione in corso, per utente
CREATE TABLE gioco (
  utente TEXT PRIMARY KEY REFERENCES utenti(id) ON DELETE CASCADE,
  soldi INTEGER NOT NULL DEFAULT 0,
  garage TEXT NOT NULL DEFAULT '[]',
  fatte TEXT NOT NULL DEFAULT '{}',
  corsa TEXT NOT NULL DEFAULT '',
  missione TEXT NOT NULL DEFAULT '',
  percorso INTEGER NOT NULL DEFAULT 0,
  inizio INTEGER NOT NULL DEFAULT 0,
  multa INTEGER NOT NULL DEFAULT 0
);
-- chi può entrare nella modalità gioco (si aggiunge a mano, per utente)
CREATE TABLE abilitati (
  utente TEXT PRIMARY KEY REFERENCES utenti(id) ON DELETE CASCADE
);
