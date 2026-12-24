# Statistiche di Xplore

Due cose separate:

- **Cloudflare Web Analytics** (visite, paesi, dispositivi): snippet in fondo a
  `index.html`, `friuli.html` e `statistiche.html`. Si guarda dal pannello Cloudflare.
- **Contatore anonimo** (partite, città, mezzi, minuti, km): `worker.js`, mostrato
  nella pagina pubblica `statistiche.html`. Il gioco funziona anche se è spento.

## Mettere online il contatore (pannello Cloudflare)

1. **D1 SQL database → Create Database**, nome `xplore-statistiche`, posizione
   Europa occidentale.
2. **Workers & Pages → Create → Worker** (modello "Hello World"), nome
   `xplore-statistiche`, **Deploy**. Poi **Edit code**: sostituire tutto con il
   contenuto di `worker.js` e **Deploy**.
3. Nel Worker, scheda **Bindings → Add binding → D1 database**: variabile `DB`,
   database `xplore-statistiche`.
4. **Settings → Domains & Routes → Add → Custom domain**: `xplore-stats.layertre.it`.
   Il record DNS lo crea Cloudflare. Lasciare `xplore.layertre.it` com'è.
5. Lasciare spenti i **Logs** del Worker (Settings → Observability).

La tabella si crea da sola al primo invio. Non servono chiavi o token.

Il Worker fa anche da tramite per il meteo del gioco (`/xplore/meteo?l=udine`): chiede a
MET Norway solo per le città note e tiene la risposta per 30 minuti. Dopo una modifica a
`worker.js`: **Edit code**, incollare tutto, **Deploy**. Se il Worker non è aggiornato, il
browser chiede il meteo direttamente a MET Norway.

## Limiti di frequenza e blocco degli abusi

- Nel Worker: solo il sito Xplore (controllo dell'origine), solo città e mezzi noti,
  tetti su secondi e metri, al massimo 90 invii al minuto per indirizzo.
- Regola di Cloudflare (**Security → Security rules → Rate limiting**): percorso
  uguale a `/xplore/evento`, 50 richieste in 10 secondi per IP, azione *Block*.
  Il piano Free ne consente una sola, per tutta la zona.
- Per bloccare qualcuno (**Security → Security rules → Custom rule**):
  `Hostname equals xplore-stats.layertre.it` e `IP Source Address equals …`,
  azione *Block*. Blocca solo il contatore: il gioco sta su GitHub Pages.

## Cosa si salva

Una riga per giorno, città e mezzo, con tre somme: partite, secondi, metri.
L'indirizzo IP serve solo al limite di frequenza, in memoria per un minuto.
Chi scrive richieste a mano può gonfiare un po' i numeri: entro i tetti, non di più.

## Piano gratuito

Workers: 100.000 richieste al giorno. D1: 100.000 righe scritte e 5 milioni lette
al giorno, 5 GB. Ogni minuto di gioco è circa un invio: bastano per circa
1.600 ore di gioco al giorno. Superati i limiti si perdono conteggi fino alle
00:00 UTC, il gioco continua.
