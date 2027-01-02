// Il menu iniziale della base nuova: luogo, mezzo, punto di partenza, comandi e crediti.
// Sta per conto suo e usa window.zona; si riapre col pulsante «🏠 Menu». ?menu=no lo salta.
import { NOME, SLOGAN } from './marchio.js';
import { LUOGHI as DOVE } from './luogo.js';
import { sigla } from './condividi.js';

const MEZZI = [
  ['bici', '🚲', 'Bici'], ['piedi', '🚶', 'A piedi'], ['auto', '🚗', 'Auto'], ['motostrada', '🏍️', 'Moto'], ['motocross', '🏁', 'Cross'],
  ['corriera', '🚌', 'Corriera'], ['babbo', '🎅', 'Babbo Natale'], ['elicottero', '🚁', 'Elicottero'], ['aereo', '✈️', 'Aereo'],
  ['navicella', '🚀', 'Airone'], ['corvo', '🛸', 'Corvo'], ['deltaplano', '🪁', 'Deltaplano'], ['parapendio', '🪂', 'Parapendio'], ['paracadute', '🤸', 'Paracadute'],
  ['treno', '🚆', 'Treno'], ['frecce', '🛩️', 'Frecce'],
  ['motoscafo', '🚤', 'Motoscafo'], ['offshore', '🚤', 'Offshore'], ['acquascooter', '🌊', 'Moto d’acqua'], ['vela', '⛵', 'Vela'], ['remi', '🚣', 'Remi'], ['battello', '⛴️', 'Battello'],
];
const LUOGHI = [['', 'Udine'], ['aquileia', 'Aquileia'], ['cividale', 'Cividale del Friuli'], ['costiera', 'Costiera triestina'],
  ['gemona', 'Gemona'], ['gorizia', 'Gorizia'], ['grado', 'Grado'], ['lauzacco', 'Lauzacco'], ['lignano', 'Lignano'], ['palmanova', 'Palmanova'],
  ['pordenone', 'Pordenone'], ['talmassons', 'Talmassons'], ['tarvisio', 'Tarvisio'], ['tolmezzo', 'Tolmezzo'], ['trieste', 'Trieste']];
const COMANDI = [
  ['Frecce o W A S D', 'andare e sterzare'], ['Maiusc', 'scatto'], ['Spazio', 'derapata'], ['J e K', 'salto e acrobazie'], ['E e Q', 'aereo e jet: più e meno veloce'], ['Spazio e Q', 'elicottero: sale e scende'],
  ['E', 'parlare, salire e scendere'], ['V', 'cambia mezzo'], ['C', 'visuale'], ['M', 'mappa'], ['R', 'torna in strada'],
];

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const nuovo = (tag, prop = {}, ...figli) => { const e = Object.assign(document.createElement(tag), prop); e.append(...figli); return e; };

document.head.append(nuovo('style', { textContent: `
  #inizio { position: fixed; inset: 0; z-index: 15; display: flex; align-items: center; justify-content: center; background: #0b162ccc; padding: 10px; touch-action: pan-y; }
  #inizio .scheda { background: #fff; color: #1c1e22; border-radius: 14px; padding: 16px 18px; width: min(560px, 100%); max-height: 100%; overflow: auto; display: flex; flex-direction: column; gap: 10px; touch-action: pan-y; }
  #inizio h1 { font-size: 24px; } #inizio h2 { font-size: 18px; } #inizio h3 { font-size: 15px; }
  #inizio .marca { display: flex; align-items: center; gap: 6px; font-size: 12px; color: inherit; text-decoration: none; }
  #inizio .marca img { width: 22px; height: 22px; }
  #inizio select, #inizio button { background: #eef0f3; }
  #inizio select { width: 100%; }
  #inizio .mezzi { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 6px; }
  #inizio .mezzi button { padding: 6px 2px; font-size: 12px; border: 2px solid transparent; }
  #inizio .mezzi span { display: block; font-size: 22px; }
  #inizio .mezzi button[aria-pressed="true"] { background: #fdecef; border-color: #c8102e; font-weight: 700; }
  #inizio .parti { background: #c8102e; color: #fff; font-size: 18px; font-weight: 700; }
  #inizio .riga { display: flex; gap: 6px; } #inizio .riga > * { flex: 1; font-size: 13px; text-align: center; border-radius: 10px; background: #eef0f3; padding: 9px 4px; color: inherit; text-decoration: none; }
  #inizio .testo p, #inizio .testo li { font-size: 13px; user-select: text; -webkit-user-select: text; margin-bottom: 6px; }
` }));

const pronta = () => new Promise(ok => { const t = setInterval(() => { if (window.zona?.scegli && $('condividi-btn')) { clearInterval(t); ok(window.zona); } }, 300); });

pronta().then(zona => {
  const velo = nuovo('div', { id: 'inizio', hidden: true }), scheda = nuovo('div', { className: 'scheda' });
  velo.append(scheda); document.body.append(velo);
  // i tocchi e i tasti nel menu non vanno al gioco
  for (const e of ['pointerdown', 'touchstart', 'keydown']) velo.addEventListener(e, ev => ev.stopPropagation());
  const chiudi = () => { velo.hidden = true; document.activeElement?.blur(); };
  const indietro = () => nuovo('button', { type: 'button', textContent: '← Indietro', onclick: casa });

  let mezzo = document.body.dataset.mezzo || 'bici';
  function casa() {
    const marca = nuovo('a', { className: 'marca', href: 'https://www.layertre.it', target: '_blank', rel: 'noopener' },
      nuovo('img', { src: 'assets/brand/layer3.svg', alt: '' }), 'Sviluppato da Layer 3');
    const luogo = nuovo('select', {}, ...LUOGHI.map(([id, nome]) => nuovo('option', { value: id, textContent: nome })));
    luogo.value = query.get('citta') || '';
    luogo.onchange = () => { const q = new URLSearchParams(location.search); q.delete('qui'); if (luogo.value) q.set('citta', luogo.value); else q.delete('citta'); location.search = q; };
    // a Udine anche tutte le partenze del gioco di prima (le altre città le hanno già in POSTI)
    const altre = query.get('citta') ? [] : DOVE.udine.luoghi.filter(([nome]) => !zona.POSTI.some(p => p[0] === nome));
    const partenza = nuovo('select', {}, nuovo('option', { value: '', textContent: 'Dove sono ora' }), ...zona.POSTI.map(([nome], i) => nuovo('option', { value: i, textContent: nome })),
      ...altre.map(([nome]) => nuovo('option', { value: sigla(nome), textContent: nome })));
    const mezzi = nuovo('div', { className: 'mezzi' }, ...MEZZI.filter(([id]) => zona.mezzi().includes(id)).map(([id, icona, nome]) => {
      const b = nuovo('button', { type: 'button', onclick: () => { mezzo = id; for (const t of mezzi.children) t.setAttribute('aria-pressed', t === b); } }, nuovo('span', { textContent: icona }), nome);
      b.setAttribute('aria-pressed', id === mezzo);
      return b;
    }));
    const parti = nuovo('button', { type: 'button', className: 'parti', textContent: 'Parti', onclick: async () => {
      chiudi();
      if (mezzo !== (document.body.dataset.mezzo || 'bici')) zona.scegli(mezzo);
      const altra = altre.find(([nome]) => sigla(nome) === partenza.value);
      if (altra) await zona.vaiLuogo(altra[1], altra[2], altra[3]);
      else if (partenza.value !== '') await zona.vai(+partenza.value);
    } });
    scheda.replaceChildren(
      nuovo('h1', { textContent: `🗺️ ${NOME}` }), marca, nuovo('p', { textContent: SLOGAN }),
      nuovo('label', {}, 'Luogo', luogo), mezzi, nuovo('label', {}, 'Parti da', partenza), parti,
      nuovo('div', { className: 'riga' },
        nuovo('button', { type: 'button', textContent: '🎮 Comandi', onclick: comandi }),
        nuovo('button', { type: 'button', textContent: '© Crediti e fonti', onclick: crediti }),
        nuovo('a', { href: 'statistiche.html', textContent: '📊 Statistiche' })));
  }
  function comandi() {
    const tocco = matchMedia('(pointer: coarse)').matches;
    scheda.replaceChildren(indietro(), nuovo('h2', { textContent: 'Comandi' }), nuovo('div', { className: 'testo' },
      ...(tocco ? [nuovo('p', { textContent: 'Levetta a sinistra per sterzare e muoversi, pulsanti a destra per gas, freno e salto. «☰ Altro» apre gli altri pulsanti.' })]
        : COMANDI.map(([tasto, cosa]) => nuovo('p', {}, nuovo('b', { textContent: tasto }), ` — ${cosa}`)))));
  }
  // i crediti sono quelli del gioco, presi dalla sua pagina: restano uno solo
  async function crediti() {
    const testo = nuovo('div', { className: 'testo', textContent: 'Carico…' });
    scheda.replaceChildren(indietro(), testo);
    try {
      const pagina = new DOMParser().parseFromString(await (await fetch('friuli.html')).text(), 'text/html');
      const box = pagina.getElementById('p-crediti');
      box.querySelector('.back')?.remove();
      testo.replaceChildren(...box.childNodes);
    } catch { testo.textContent = 'Crediti non disponibili senza rete.'; }
  }

  const apri = () => { mezzo = document.body.dataset.mezzo || 'bici'; casa(); velo.hidden = false; };
  $('tools').append(nuovo('button', { type: 'button', id: 'menu-btn', textContent: '🏠 Menu', onclick: e => { e.target.blur(); apri(); } }));
  // chi arriva da un link che parte subito (?qui=, ?vai=) non vede il menu
  if (!query.has('qui') && !query.has('vai') && query.get('menu') !== 'no') apri();
});
