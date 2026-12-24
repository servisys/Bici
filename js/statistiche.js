// Pagina pubblica statistiche.html: chiede i totali al contatore e li disegna.
import { LUOGHI } from './luogo.js';

const SERVIZIO = 'https://xplore-stats.layertre.it/xplore/totali';
const MEZZI = { bici: '🚲 Bici', piedi: '🚶 A piedi', auto: '🚗 Auto', aereo: '✈️ Aereo', elicottero: '🚁 Elicottero', frecce: '🛩️ Frecce', babbo: '🎅 Babbo Natale', motostrada: '🏍️ Moto', motocross: '🏁 Cross', corriera: '🚌 Corriera', treno: '🚆 Treno', navicella: '🚀 Airone', corvo: '🛸 Corvo', deltaplano: '🪁 Deltaplano', parapendio: '🪂 Parapendio', paracadute: '🤸 Paracadute' };
const $ = id => document.getElementById(id);
const el = (tag, text = '') => Object.assign(document.createElement(tag), { textContent: text });
const num = n => Math.round(n).toLocaleString('it-IT');
const tempo = s => s < 3600 ? `${num(s / 60)} min` : `${num(s / 3600)} h`;
const data = g => new Date(`${g}T12:00:00`).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });

function somma(righe, campo, per) {
  const m = new Map();
  for (const r of righe) m.set(r[per], (m.get(r[per]) || 0) + r[campo]);
  return [...m].sort((a, b) => b[1] - a[1]);
}

function barre(dove, righe, nome, valore) {
  const max = Math.max(1, ...righe.map(r => r[1]));
  $(dove).replaceChildren(...righe.filter(r => r[1] > 0).flatMap(([k, v]) => {
    const pista = el('div'), barra = el('i');
    barra.style.width = `${100 * v / max}%`;
    pista.append(barra);
    return [el('span', nome(k)), pista, el('b', valore(v))];
  }));
}

// tutti gli ultimi 30 giorni, anche quelli senza partite
function giorni(righe) {
  const trovati = new Map(righe.map(r => [r.giorno, r]));
  const elenco = [];
  for (let i = 29; i >= 0; i--) {
    const g = new Date(Date.now() - i * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
    elenco.push(trovati.get(g) || { giorno: g, partite: 0, secondi: 0 });
  }
  const max = Math.max(1, ...elenco.map(r => r.partite));
  $('giorni').replaceChildren(...elenco.map(r => {
    const col = el('div'), barra = el('i');
    barra.style.height = `${100 * r.partite / max}%`;
    col.title = `${data(r.giorno)}: ${num(r.partite)} partite, ${tempo(r.secondi)}`;
    col.onclick = col.onpointerenter = () => { $('quale').textContent = col.title; };
    col.append(barra);
    return col;
  }));
  $('da').textContent = data(elenco[0].giorno);
  $('a').textContent = data(elenco.at(-1).giorno);
  $('tabella').replaceChildren(...[...elenco].reverse().map(r => {
    const tr = el('tr');
    tr.append(el('td', data(r.giorno)), el('td', num(r.partite)), el('td', num(r.secondi / 60)));
    return tr;
  }));
}

async function carica() {
  const r = await fetch(SERVIZIO);
  if (!r.ok) throw new Error(r.status);
  const { dal, uso, giorni: ultimi } = await r.json();
  if (!dal) { $('stato').textContent = 'Ancora nessuna partita registrata.'; return; }
  const tot = campo => uso.reduce((s, r) => s + r[campo], 0);
  const secondi = tot('secondi');
  $('partite').textContent = num(tot('partite'));
  $('ore').textContent = num(secondi < 3600 ? secondi / 60 : secondi / 3600);
  $('ore-nome').textContent = secondi < 3600 ? 'minuti di gioco' : 'ore di gioco';
  const km = tot('metri') / 1000;
  $('km').textContent = km < 100 ? km.toLocaleString('it-IT', { maximumFractionDigits: 1 }) : num(km);
  barre('citta', somma(uso, 'partite', 'luogo'), k => k === 'friuli' ? 'Carta del Friuli' : LUOGHI[k]?.nome || k, num);
  barre('mezzi', somma(uso, 'secondi', 'mezzo'), k => MEZZI[k] || k, tempo);
  giorni(ultimi);
  $('dal').textContent = `Conteggi dal ${new Date(`${dal}T12:00:00`).toLocaleDateString('it-IT')}, aggiornati ogni 5 minuti.`;
  $('dati').hidden = false;
  $('stato').hidden = true;
}

carica().catch(() => { $('stato').textContent = 'Le statistiche non sono disponibili in questo momento. Riprova più tardi.'; });
