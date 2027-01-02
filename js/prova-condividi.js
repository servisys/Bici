// Nella base nuova: il pulsante «Condividi» (il link riporta nello stesso punto, con lo stesso mezzo)
// e il conteggio anonimo delle partite, lo stesso del gioco (js/contatore.js): città, mezzo, secondi
// e metri, senza cookie né identificativi, solo dal sito vero. Sta per conto suo e usa window.zona.
import { LUOGHI, STAZIONI, APPRODI } from './luogo.js';
import { CITTA } from './prova-citta.js';
import { sigla } from './condividi.js';

const SERVIZIO = 'https://xplore-stats.layertre.it/xplore/evento';
const MAX_MS = { bici: 30, piedi: 10, auto: 60, aereo: 100, elicottero: 80, babbo: 30, motostrada: 80, motocross: 60, corriera: 40, navicella: 300, corvo: 300, deltaplano: 60, parapendio: 40, paracadute: 90, treno: 80, frecce: 260, offshore: 65, vela: 20, motoscafo: 40, acquascooter: 45, remi: 10, battello: 20 };

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const luogo = query.get('citta') || 'udine';
const mezzo = () => document.body.dataset.mezzo || 'bici';      // lo scrive js/prova-mezzi.js

// window.zona c'è quando la città è pronta (prima può essere il riquadro con id «zona»)
const pronta = () => new Promise(ok => { const t = setInterval(() => { if (window.zona?.scegli) { clearInterval(t); ok(window.zona); } }, 300); });

pronta().then(async zona => {
  // arrivo da un link condiviso: ?mezzo=auto&qui=x,z,direzione
  const qui = (query.get('qui') || '').split(',').map(Number);
  const chiesto = query.get('mezzo');
  if (Object.hasOwn(MAX_MS, chiesto) && zona.mezzi().includes(chiesto)) zona.scegli(chiesto);
  const partenza = query.get('partenza');
  const posto = partenza && [...LUOGHI[CITTA].luoghi, ...STAZIONI[CITTA] ?? [], ...APPRODI[CITTA] ?? []].find(([nome]) => sigla(nome) === partenza);
  if (posto && !query.has('qui')) await zona.vaiLuogo(posto[1], posto[2], posto[3]);
  if (qui.length === 3 && qui.every(Number.isFinite)) {
    await zona.aspetta(qui[0], qui[1]);
    zona.city.quota = null; zona.ride.place(qui[0], qui[1], qui[2]);
    zona.vista?.(1);
  }

  const tasto = Object.assign(document.createElement('button'), { type: 'button', id: 'condividi-btn', textContent: '🔗 Condividi' });
  const esito = testo => { tasto.textContent = testo; setTimeout(() => { tasto.textContent = '🔗 Condividi'; }, 2500); };
  tasto.onclick = async () => {
    tasto.blur();
    const { x, z, heading } = zona.ride;
    const parametri = new URLSearchParams({ ...query.get('citta') && { citta: luogo }, mezzo: mezzo(), qui: `${x.toFixed(1)},${z.toFixed(1)},${heading.toFixed(2)}` });
    const url = `${location.origin}${location.pathname}?${String(parametri).replaceAll('%2C', ',')}`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: 'Xplore', text: 'Vieni a esplorare il Friuli con me', url }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); esito('Link copiato ✓'); }
    catch { prompt('Copia il link:', url); }
  };
  $('tools').append(tasto);
  conta(zona);
});

function conta(zona) {
  let m = null, secondi = 0, metri = 0, nuova = 1, prima = performance.now(), toccato = prima, mosso = 0;
  let x = zona.ride.x, z = zona.ride.z;
  const invia = () => {
    if (!m || (!secondi && !nuova)) return;
    const dati = JSON.stringify({ l: luogo, m, p: nuova, s: Math.min(120, Math.round(secondi)), d: Math.round(metri) });
    nuova = secondi = metri = 0;
    if (location.hostname !== 'xplore.layertre.it') return;
    try { navigator.sendBeacon(SERVIZIO, dati); } catch { /* le statistiche non devono mai disturbare */ }
  };
  for (const e of ['keydown', 'pointerdown']) addEventListener(e, () => { toccato = performance.now(); }, true);
  setInterval(() => {
    const ora = performance.now(), passati = Math.min(2, (ora - prima) / 1000);
    prima = ora;
    const r = zona.ride, fatti = Math.hypot(r.x - x, r.z - z), adesso = mezzo();
    x = r.x; z = r.z;
    if (document.hidden || !Object.hasOwn(MAX_MS, adesso)) return;
    if (adesso !== m) {
      invia();
      const primo = !m;
      m = adesso;
      if (primo) invia();                     // la partita si conta subito
      return;                                 // lo spostamento del cambio mezzo non è strada fatta
    }
    const vero = Math.min(fatti, MAX_MS[m] * passati);
    if (vero > 0.5) mosso = ora;
    if (ora - mosso > 60000 && ora - toccato > 60000) return;
    secondi += passati;
    metri += fatti > 300 ? 0 : vero;          // i salti («Vai», i link) non sono strada
    if (secondi >= 60) invia();
  }, 1000);
  addEventListener('visibilitychange', () => { if (document.hidden) invia(); });
  addEventListener('pagehide', invia);
}
