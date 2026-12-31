// Link condivisibili: la scelta fatta nella schermata iniziale (luogo, mezzo, partenza) sta nell'indirizzo.
// I nomi nel link devono restare stabili: se un luogo cambia nome, aggiungere qui quello vecchio.
import { APP } from './app.js';
import { TITOLO } from './marchio.js';

const CORTI = {
  'istituto-bearzi': 'bearzi', 'castello-di-udine': 'castello', 'piazzale-del-castello': 'piazzale-castello',
  'salita-al-castello': 'salita-castello', 'chiosco-in-piazza-i-maggio': 'chiosco', 'piazza-primo-maggio': 'primo-maggio',
  'teatro-nuovo-giovanni-da-udine': 'teatro', 'stazione-ferroviaria': 'stazione', 'via-bini-centro': 'via-bini',
  'viale-del-sole-pineta': 'pineta',
};

export function sigla(nome) {
  const s = nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return CORTI[s] || s;
}

const INVITO = {
  bici: 'Prova ad andare in bici', piedi: 'Prova a fare due passi', auto: 'Prova a guidare',
  aereo: 'Prova a volare in aereo', elicottero: 'Prova a volare in elicottero', frecce: APP ? 'Prova a volare in jet' : 'Prova a volare con le Frecce',
  babbo: 'Prova a girare con Babbo Natale in Lambretta',
  motostrada: 'Prova a guidare in moto', motocross: 'Prova a saltare con la moto da cross',
  navicella: 'Prova a volare col caccia spaziale Airone', corvo: 'Prova a volare col caccia spaziale Corvo',
  deltaplano: 'Prova a volare in deltaplano', parapendio: 'Prova a volare in parapendio', paracadute: 'Prova a lanciarti col paracadute',
  corriera: 'Prova a guidare la corriera', treno: 'Prova a guidare il treno',
  motoscafo: 'Prova il motoscafo', offshore: 'Prova l’offshore', vela: 'Esci in barca a vela', acquascooter: 'Prova la moto d’acqua', remi: 'Vieni a remare', battello: 'Sali sul battello',
};

// dati() -> { params: {…}, mezzo, dove }. Il pulsante apre la condivisione del telefono, sul PC copia il link.
export function condivisione(button, selects, dati) {
  const link = () => `${location.origin}${location.pathname.replace(/index\.html$/, '')}?${new URLSearchParams(dati().params)}`;
  // anche l'indirizzo nella barra segue la scelta
  // nella barra restano anche ?unica= e ?prova= (le prove): ricaricando non si torna al gioco di prima
  const query = new URLSearchParams(location.search);
  const barra = () => link() + ['unica', 'prova', 'tetti', 'facciate', 'ombre', 'fps', 'prof', 'fluido', 'leggera', 'orto', 'personaggi'].filter(k => query.get(k)).map(k => `&${k}=${encodeURIComponent(query.get(k))}`).join('');
  for (const s of selects) s.addEventListener('change', () => history.replaceState(null, '', barra()));
  const label = button.textContent;
  let timer;
  const esito = text => {
    button.textContent = text;
    clearTimeout(timer);
    timer = setTimeout(() => { button.textContent = label; }, 2500);
  };
  button.onclick = async () => {
    const url = link(), { mezzo, dove } = dati(), text = `${INVITO[mezzo] || 'Vieni a esplorare'}: ${dove}. ${TITOLO}`;
    history.replaceState(null, '', barra());
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: TITOLO, text, url }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); esito('Link copiato ✓'); }
    catch { prompt('Copia il link:', url); }
  };
}
