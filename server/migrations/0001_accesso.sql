-- utenti: identificativo nostro, casuale. Tutti i dati si legano solo a questo.
CREATE TABLE utenti (
  id TEXT PRIMARY KEY,
  creato INTEGER NOT NULL,
  bloccato INTEGER NOT NULL DEFAULT 0
);
-- accessi: chi è per Entra. Mai sub né email come chiave.
CREATE TABLE accessi (
  tid TEXT NOT NULL,
  oid TEXT NOT NULL,
  utente TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  email TEXT NOT NULL DEFAULT '',
  modo TEXT NOT NULL DEFAULT '',
  creato INTEGER NOT NULL,
  PRIMARY KEY (tid, oid)
);
CREATE INDEX accessi_email ON accessi(email);
CREATE INDEX accessi_utente ON accessi(utente);
-- sessioni: solo l'impronta del valore che sta nel cookie
CREATE TABLE sessioni (
  impronta TEXT PRIMARY KEY,
  utente TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  tid TEXT NOT NULL,
  oid TEXT NOT NULL,
  suggerimento TEXT NOT NULL DEFAULT '',
  creata INTEGER NOT NULL,
  scade INTEGER NOT NULL
);
CREATE INDEX sessioni_utente ON sessioni(utente);
-- nonce: valgono una volta sola e pochi minuti
CREATE TABLE nonce (
  valore TEXT PRIMARY KEY,
  scade INTEGER NOT NULL
);
