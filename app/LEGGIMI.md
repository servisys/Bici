# App Xplore (iPhone e Android)

Guscio Capacitor: l'app apre il sito e gli aggiunge `XploreApp` al nome del browser. Con quello
`js/app.js` toglie le navicelle, la stazione spaziale e la livrea del jet. Il gioco si aggiorna da
solo quando si pubblica il sito; l'app va ricompilata solo se cambia questa cartella.

- Identificativo `it.layertre.xplore`; indirizzo aperto: `server.url` in `capacitor.config.json`.
- Icone e schermata d'avvio: `icona/icona.png`, poi `python3 icona/genera.py`.
- iPhone (Mac di build): `bash app/ios-mac.sh`, con `--carica` per TestFlight.
- Android: `npm ci && npx cap sync android && cd android && ./gradlew assembleDebug` (JDK 21).
  Per l'APK firmato: `XPLORE_KEYSTORE`, `XPLORE_KEYSTORE_PASSWORD`, `XPLORE_BUILD` e `assembleRelease`.
  Il file delle chiavi non va mai nel repo.
