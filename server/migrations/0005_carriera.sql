-- la carriera: casa, osteria (ora dell'ultimo incasso, 0 = non comprata) e ultima rapina
ALTER TABLE gioco ADD COLUMN casa INTEGER NOT NULL DEFAULT 0;
ALTER TABLE gioco ADD COLUMN osteria INTEGER NOT NULL DEFAULT 0;
ALTER TABLE gioco ADD COLUMN rapina INTEGER NOT NULL DEFAULT 0;
