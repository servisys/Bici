// Contatore anonimo delle partite: città, mezzo, secondi e metri. Niente cookie né identificativi.
// Legge lo stato dalla pagina (menu, mezzo, km) senza toccare il gioco; se il servizio non risponde, tace.
import { LUOGO } from './luogo.js';
import { ARRIVO } from './passaggio.js';

const SERVIZIO = 'https://xplore-stats.layertre.it/xplore/evento';
const $ = id => document.getElementById(id);
const carta = location.pathname.endsWith('friuli.html');
// sulla mappa unica si è "in una città" finché ci si sta dentro
let luogo = carta ? 'friuli' : LUOGO;
const MAX_MS = { bici: 30, piedi: 10, auto: 60, aereo: 100, elicottero: 80, frecce: 260, babbo: 30, motostrada: 80, motocross: 60, corriera: 40, treno: 80, navicella: 300, corvo: 300, deltaplano: 60, parapendio: 40, paracadute: 90, offshore: 65, vela: 20, motoscafo: 40, acquascooter: 45, remi: 10, battello: 20 };

// passando fra carta e città la partita continua: non se ne conta un'altra
let mezzo = null, secondi = 0, metri = 0, nuova = ARRIVO ? 0 : 1;
let prima = performance.now(), km = (ARRIVO?.distance || 0) / 1000, mosso = 0, toccato = 0;

function invia() {
  if (!mezzo || (!secondi && !nuova)) return;
  const dati = JSON.stringify({ l: luogo, m: mezzo, p: nuova, s: Math.min(120, Math.round(secondi)), d: Math.round(metri) });
  nuova = secondi = metri = 0;
  // solo dal sito vero: le prove in locale non finiscono nei conteggi
  if (location.hostname !== 'xplore.layertre.it') return;
  try { navigator.sendBeacon(SERVIZIO, dati); } catch { /* le statistiche non devono mai disturbare il gioco */ }
}

for (const e of ['keydown', 'pointerdown']) addEventListener(e, () => { toccato = performance.now(); }, true);

setInterval(() => {
  const ora = performance.now(), passati = Math.min(2, (ora - prima) / 1000);
  prima = ora;
  const letti = +$('km').textContent || 0, fatti = Math.max(0, letti - km) * 1000;
  km = letti;
  if (!$('menu').hidden || $('start').hidden || document.hidden) return;
  const adesso = $('vehicle').value;
  if (!Object.hasOwn(MAX_MS, adesso)) return;
  const dove = carta ? document.body.dataset.citta || 'friuli' : LUOGO;
  if (dove !== luogo) {
    if (mezzo) invia();           // quel che si è fatto finora va al posto di prima
    luogo = dove;
  }
  if (adesso !== mezzo) {
    if (mezzo && (secondi || nuova)) invia();
    mezzo = adesso;
    if (nuova) invia();           // la partita si conta subito
    return;                       // i km del cambio mezzo non sono strada fatta
  }
  if (fatti) mosso = ora;
  // fermi e senza toccare niente da un minuto: non è tempo di gioco
  if (ora - mosso > 60000 && ora - toccato > 60000) return;
  secondi += passati;
  metri += Math.min(fatti, MAX_MS[mezzo] * (carta ? 8 : 1) * passati);
  if (secondi >= 60) invia();
}, 1000);

addEventListener('visibilitychange', () => { if (document.hidden) invia(); });
addEventListener('pagehide', invia);
