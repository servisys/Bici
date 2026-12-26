// Nessuna copia dei file: ogni richiesta al sito viene solo ricontrollata col server (se il file
// non è cambiato risponde "uguale" e non si riscarica). Così dopo un aggiornamento il telefono non
// mescola file vecchi e nuovi, anche dove non c'è Ctrl+F5.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  // accesso, account e chiamate al server vanno dritti in rete
  if (/^\/(api|auth|accesso|account|riservato)\//.test(new URL(r.url).pathname)) return;
  e.respondWith(fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).catch(() => fetch(r)));
});
