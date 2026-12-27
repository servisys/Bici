# Accesso di Xplore (fasi 1 e 2)

Un Cloudflare Worker serve il gioco e le chiamate sullo stesso dominio. Si gioca senza entrare;
l'accesso è quello dell'account Layer 3 (Entra External ID). **La produzione non è configurata:**
`wrangler.jsonc` pubblica solo il sito di prova.

| File | Contenuto |
|---|---|
| `server/worker.js`, `server/rotte.js` | controllo di chi chiama ed elenco delle chiamate (il default è riservato) |
| `server/accesso.js` | verifica del gettone, sessione, contenuti riservati |
| `server/migrations/` | database degli utenti (D1) |
| `server/build.mjs` | prepara `dist/` con i soli file pubblici |
| `accesso/`, `account/`, `js/accesso/` | pagine di accesso e di account |
| `wrangler.jsonc` | configurazione e valori di Entra (nessuno è segreto) |

## 1. Entra (tenant Layer3 Giochi)

1. Registrazioni app, Nuova registrazione: nome `Xplore`, account solo in questa directory.
2. Autenticazione, aggiungi piattaforma **Applicazione a pagina singola** con questi indirizzi:
   - `http://localhost:8787/accesso/`
   - `https://xplore-prova.layertre.it/accesso/`
   - `https://xplore.layertre.it/accesso/`
3. Autorizzazioni API, **Concedi consenso amministratore**.
4. Flussi utente, `AccessoGiochi`, Applicazioni: aggiungi `Xplore`.
5. ID applicazione (client): già in `wrangler.jsonc` (registrazione fatta il 26/12; il consenso del punto 3 è da confermare).

## 2. Cloudflare (pannello)

1. D1, Create database: nome `xplore-utenti-prova`; in **Data location** scegliere
   **Specify jurisdiction: European Union**. Dopo non si può cambiare. Serve il **Database ID**.
2. Workers KV, Create namespace: `xplore-riservati-prova`. Serve il **Namespace ID**.

I due ID vanno in `env.prova` di `wrangler.jsonc`.

## 3. Pubblicare il sito di prova (PC con Node 22 o successivo e Git)

    git clone -b claude/project-thread-dtqfyu https://github.com/servisys/Bici.git xplore-prova
    cd xplore-prova
    npm ci
    npx wrangler login
    npm run prova

`npm run prova` prepara i file, crea le tabelle e pubblica su `https://xplore-prova.layertre.it`
(il record DNS lo crea Cloudflare). `xplore.layertre.it` non viene toccato.
Per aggiornare: `git pull`, `npm ci`, `npm run prova`.

## Contenuti riservati

Non stanno nel repo pubblico. Si caricano nello spazio KV e si leggono da `/riservato/<nome>`,
solo con la sessione:

    npx wrangler kv key put nome.js --path C:\percorso\nome.js --binding RISERVATI --env prova --remote

## Modalità gioco

Missioni, soldi e garage (`server/gioco.js`), solo per chi è nella tabella `abilitati`. La pagina
pubblica ha solo `js/modalita.js`; il resto sta nello spazio riservato, fuori dal repo:

    npx wrangler kv key put gioco.js --path C:\percorso\gioco.js --binding RISERVATI --env prova --remote
    npx wrangler kv key put gioco-dati.json --path C:\percorso\gioco-dati.json --binding RISERVATI --env prova --remote

Per abilitare un account (deve essere già entrato una volta):

    npx wrangler d1 execute DB --env prova --remote --command "INSERT OR IGNORE INTO abilitati SELECT utente FROM accessi WHERE email = 'indirizzo'"

L'email serve solo a trovare l'utente; l'abilitazione resta legata al suo identificativo.

## Prove

    npm test                 # server: accesso negato, gettoni falsi, sessione, origine, limiti, gioco
    npm run test:browser     # giro con MSAL e Entra finto, vecchio sw.js (serve Playwright)
