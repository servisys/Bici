// Schermata iniziale (index.html e friuli.html): mezzi a riquadri, comandi del solo mezzo scelto
// e del solo dispositivo in uso, crediti e fonti in una pagina a parte.
import { APP } from './app.js';

const $ = id => document.getElementById(id);
const tocco = matchMedia('(pointer: coarse)').matches;
const select = $('vehicle'), tiles = $('tiles'), menu = $('menu');

// ---- i mezzi: la scelta resta nel <select> (nascosto), i riquadri la pilotano
function segna() {
  for (const b of tiles.children) b.setAttribute('aria-pressed', b.dataset.id === select.value);
}
// i mezzi sono tanti: a gruppi si trovano meglio anche sul telefono
const GRUPPI = [
  ['Su strada e rotaia', ['bici', 'piedi', 'auto', 'motostrada', 'motocross', 'babbo', 'corriera', 'treno']],
  ['In acqua', ['motoscafo', 'offshore', 'acquascooter', 'vela', 'remi', 'battello']],
  ['In volo', ['aereo', 'elicottero', 'frecce', 'deltaplano', 'parapendio', 'paracadute']],
  ['Nello spazio', ['navicella', 'corvo']],
];
function riquadri() {
  const crea = o => {
    const b = document.createElement('button'), spazio = o.text.indexOf(' ');
    const icona = document.createElement('span'), nome = document.createElement('small');
    icona.textContent = o.text.slice(0, spazio);
    nome.textContent = o.text.slice(spazio + 1).replace(' Tricolori', '');
    b.type = 'button';
    b.dataset.id = o.value;
    b.append(icona, nome);
    b.onclick = () => { select.value = o.value; select.dispatchEvent(new Event('change')); };
    return b;
  };
  const opzioni = [...select.options];
  tiles.replaceChildren(...GRUPPI.flatMap(([titolo, ids]) => {
    const dentro = ids.map(id => opzioni.find(o => o.value === id)).filter(Boolean);
    if (!dentro.length) return [];
    const t = document.createElement('small');
    t.textContent = titolo;
    t.style.cssText = 'grid-column:1/-1;font-weight:700;color:#666;margin-top:4px';
    return [t, ...dentro.map(crea)];
  }));
  segna();
}
new MutationObserver(riquadri).observe(select, { childList: true });
select.addEventListener('change', segna);
new MutationObserver(segna).observe($('start'), { attributes: true });

// ---- comandi: [tasto o pulsante, cosa fa]
const PIANO_PC = ['P', 'Piano sì o no: andatura tranquilla invece delle velocità vere'];
const PIANO_TOCCO = ['PIANO', 'acceso o spento: andatura tranquilla invece delle velocità vere'];
const STRADA = {
  pc: avanti => [['W ↑', avanti], ['A D ← →', 'sterza'], ['S ↓', 'frena, poi retromarcia'], ['Maiusc', 'scatto'], ['Spazio', 'freno a mano: sterzando, derapi']],
  tocco: (avanti, scatto) => [['Levetta', 'sterza'], [avanti, 'va avanti'], ['FRENO', 'frena, poi retromarcia'], [scatto, 'scatto'], ['DERAPA', 'freno a mano: sterzando, derapi']],
};
const CLOCHE_PC = lato => [['W ↑', 'scendi'], ['S ↓', 'sali'], ['A D ← →', lato], ['E', 'accelera'], ['Q', 'rallenta'], ['Maiusc', 'velocità massima, anche da solo'], PIANO_PC];
const CLOCHE_TOCCO = lato => [['Levetta', `cloche: avanti scendi, indietro sali, di lato ${lato}`], ['GAS', 'accelera'], ['TURBO', 'velocità massima, anche da solo'], PIANO_TOCCO];
// salti e acrobazie dei mezzi di terra
const SALTI_PC = [['J', 'salta (tenuto, più in alto)'], ['K in aria', 'acrobazia: A o D avvitamento, S indietro, W avanti, da sola table top; tenuto, di fila'], ['K a terra', 'impennata (tenuto); frenando, sulla ruota davanti'], ['Spazio + W', 'sterzando quasi da fermo: ciambella']];
const SALTI_TOCCO = [['SALTA', 'salta (tenuto, più in alto)'], ['ACRO in aria', 'con la levetta di lato avvitamento, indietro o avanti salto mortale, ferma table top; tenuto, di fila'], ['ACRO a terra', 'impennata (tenuto); frenando, sulla ruota davanti'], ['DERAPA + gas', 'sterzando quasi da fermo: ciambella']];
const AUTO_PC = [['K', 'su due ruote (tenuto); in volo dalle rampe: giro di botte, con A o D avvitamento'], ['Spazio + W', 'sterzando quasi da fermo: ciambella']];
const AUTO_TOCCO = [['ACRO', 'su due ruote (tenuto); in volo dalle rampe: giro di botte, di lato avvitamento'], ['DERAPA + gas', 'sterzando quasi da fermo: ciambella']];
const VELA_PC = ['K', 'acrobazia: looping, con A o D spirale'];
const VELA_TOCCO = ['ACRO', 'looping, con la levetta di lato la spirale'];
const ARIA_PC = ['K', 'acrobazia: giro della morte, tenendo A o D il tonneau'];
const ARIA_TOCCO = ['ACRO', 'giro della morte, con la levetta di lato il tonneau'];

// in acqua: [avanti, scatto]
const ACQUA = (avanti, scatto, nota) => ({
  pc: [['W ↑', avanti], ['A D ← →', 'timone'], ['S ↓', 'rallenta, poi indietro'], ['Maiusc', scatto], PIANO_PC],
  tocco: [['Levetta', 'timone'], ['GAS', avanti], ['INDIETRO', 'rallenta, poi indietro'], ['TURBO', scatto], PIANO_TOCCO], nota,
});

// motoscafo e battello hanno la leva: resta dove la si mette, anche su PC
const conLeva = c => ({ ...c, pc: [['W ↑', 'alza la leva a destra: la velocità resta lì'], ['S ↓', 'la abbassa: allo scatto il folle, poi indietro'], ['A D ← →', 'timone'], ['Maiusc', 'leva tutta avanti'], ['Mouse', 'la leva si trascina anche con il mouse'], PIANO_PC] });
const conDerapa = c => ({ ...c, pc: [...c.pc, ['Spazio', 'derapata: sterzando, la poppa parte di lato']], tocco: [...c.tocco, ['DERAPA', 'sterzando, la poppa parte di lato']] });

const conSalto = (c, figura) => ({ ...c, pc: [...c.pc, ['J', 'salta, se corri'], ['K in aria', figura]], tocco: [...c.tocco, ['SALTA', 'salta, se corri'], ['ACRO in aria', figura]] });

const COMANDI = {
  motoscafo: conDerapa(conSalto(conLeva(ACQUA('accelera', 'tutta manetta', 'Sull’acqua si scivola: per fermarti rallenta per tempo.')), 'giro di botte, con la levetta o A e D avvitamento')),
  acquascooter: conDerapa(conSalto(ACQUA('accelera', 'tutta manetta', 'Vira stretto e si piega in curva.'), 'salto mortale indietro, con la levetta o A e D avvitamento')),
  offshore: conDerapa(conSalto(conLeva(ACQUA('accelera', 'tutta manetta', 'Da corsa: fino a 150 km/h, vira largo e sulle onde decolla.')), 'giro di botte, con la levetta o A e D avvitamento')),
  vela: { pc: [['W ↑', 'alza la leva: più vele'], ['S ↓', 'ammaina; sotto lo scatto, motorino indietro'], ['A D ← →', 'timone'], ['Maiusc', 'tutte le vele'], ['Mouse', 'la leva si trascina anche con il mouse']],
    tocco: [['Levetta', 'timone'], ['GAS', 'più vele'], ['INDIETRO', 'ammaina']], nota: 'Va col vento vero del meteo: di lato o col vento in poppa corre, contro vento le vele non portano.' },
  battello: conLeva(ACQUA('avanti', 'avanti tutta', 'La motonave è lunga 19 metri: parte, frena e vira con calma.')),
  remi: {
    pc: [['W ↑', 'rema'], ['A D ← →', 'vira'], ['S ↓', 'ferma e voga indietro'], ['Maiusc', 'remate più forti']],
    tocco: [['Levetta', 'vira'], ['REMA', 'rema'], ['INDIETRO', 'voga indietro'], ['FORZA', 'remate più forti']],
  },
  bici: { pc: [...STRADA.pc('pedala'), ...SALTI_PC], tocco: [...STRADA.tocco('PEDALA', 'SCATTO'), ...SALTI_TOCCO] },
  auto: { pc: [...STRADA.pc('accelera'), ...AUTO_PC, PIANO_PC], tocco: [...STRADA.tocco('GAS', 'SPRINT'), ...AUTO_TOCCO, PIANO_TOCCO] },
  babbo: { pc: [...STRADA.pc('accelera'), ...SALTI_PC, PIANO_PC], tocco: [...STRADA.tocco('GAS', 'SPRINT'), ...SALTI_TOCCO, PIANO_TOCCO] },
  corriera: {
    pc: [...STRADA.pc('accelera').filter(c => c[0] !== 'Spazio'), ['K', 'su due ruote (tenuto)'], PIANO_PC], tocco: [...STRADA.tocco('GAS', 'SPRINT').filter(c => c[0] !== 'DERAPA'), ['ACRO', 'su due ruote (tenuto)'], PIANO_TOCCO],
    nota: 'È lunga 11 metri: nelle curve allarga, nei vicoli non passa.',
  },
  treno: {
    pc: [['W ↑', 'accelera'], ['S ↓', 'frena; da fermo inverte la marcia'], ['A D ← →', 'un tocco prima dello scambio sceglie il binario'], ['Maiusc', 'sprint'], PIANO_PC],
    tocco: [['Levetta', 'un tocco prima dello scambio sceglie il binario'], ['GAS', 'accelera'], ['FRENO', 'frena; da fermo inverte la marcia'], ['SPRINT', 'più veloce'], PIANO_TOCCO],
    nota: 'Parte dal binario più vicino. Dove non ci sono ferrovie il treno non c’è.',
  },
  deltaplano: {
    pc: [['W ↑', 'picchia e corri'], ['S ↓', 'rallenta e sali un attimo'], ['A D ← →', 'vira'], ['Spazio', 'decolla di nuovo dopo l’atterraggio'], VELA_PC],
    tocco: [['Levetta', 'avanti scendi, indietro sali, di lato viri'], ['DECOLLA', 'riparti dopo l’atterraggio'], VELA_TOCCO],
    nota: 'Senza motore: dentro i fiocchi bianchi l’aria sale.',
  },
  parapendio: {
    pc: [['W ↑', 'accelera e scendi'], ['S ↓', 'frena'], ['A D ← →', 'vira'], ['Spazio', 'decolla di nuovo dopo l’atterraggio'], VELA_PC],
    tocco: [['Levetta', 'avanti scendi, indietro freni, di lato viri'], ['DECOLLA', 'riparti dopo l’atterraggio'], VELA_TOCCO],
    nota: 'Lento e tranquillo: dentro i fiocchi bianchi si sale.',
  },
  paracadute: {
    pc: [['Spazio', 'apri il paracadute'], ['W S ↑ ↓', 'in caduta ti sposti; aperto, tira (S) per frenare'], ['A D ← →', 'gira'], ['K', 'in caduta libera: capriole e avvitamento; aperto, con A o D la spirale']],
    tocco: [['APRI', 'apri il paracadute'], ['ACRO', 'in caduta libera: capriole e, di lato, avvitamento; aperto, di lato la spirale'], ['Levetta', 'guida; prima di toccare terra tirala indietro']],
    nota: 'Si parte in caduta libera da 1400 m; a 200 m si apre da solo.',
  },
  motostrada: { pc: [...STRADA.pc('accelera'), ...SALTI_PC, PIANO_PC], tocco: [...STRADA.tocco('GAS', 'SPRINT'), ...SALTI_TOCCO, PIANO_TOCCO] },
  motocross: {
    pc: [...STRADA.pc('accelera'), ...SALTI_PC, PIANO_PC],
    tocco: [...STRADA.tocco('GAS', 'SPRINT'), ...SALTI_TOCCO, PIANO_TOCCO],
    nota: 'Sulle rampe si vola: prendile dritto e con lo sprint.',
  },
  piedi: {
    pc: [['W ↑', 'avanti'], ['S ↓', 'indietro'], ['A D ← →', 'gira'], ['Maiusc', 'corri'], ['J', 'salta'], ['K', 'capriola; con A, D o S cambia figura']],
    tocco: [['Levetta', 'gira'], ['AVANTI', 'cammina'], ['INDIETRO', 'torna indietro'], ['CORRI', 'corri'], ['SALTA', 'salta'], ['ACRO', 'capriola; con la levetta cambi figura']],
  },
  aereo: { pc: [...CLOCHE_PC('vira'), ARIA_PC], tocco: [...CLOCHE_TOCCO('viri'), ARIA_TOCCO] },
  frecce: {
    pc: [...CLOCHE_PC('rollio'), ['F', APP ? 'fumo' : 'fumo tricolore'], ARIA_PC],
    tocco: [...CLOCHE_TOCCO('rolli'), ['FUMO', APP ? 'fumo sì o no' : 'tricolore sì o no'], ARIA_TOCCO],
    nota: 'Tieni la cloche indietro per il giro della morte.',
  },
  elicottero: {
    pc: [['W ↑', 'avanti'], ['S ↓', 'indietro'], ['A D ← →', 'gira'], ['Spazio E', 'sali'], ['Q', 'scendi'], ['Maiusc', 'velocità massima, anche da solo'], ARIA_PC, PIANO_PC],
    tocco: [['Levetta', 'gira'], ['AVANTI', 'avanti'], ['INDIETRO', 'indietro'], ['SU', 'sali'], ['GIÙ', 'scendi'], ['TURBO', 'velocità massima, anche da solo'], ARIA_TOCCO, PIANO_TOCCO],
  },  navicella: {
    pc: [...CLOCHE_PC('rolli'), ['F', 'raggi']],
    tocco: [...CLOCHE_TOCCO('rolli'), ['RAGGI', 'spara i raggi'], ARIA_TOCCO],
    nota: 'Si vola come un aereo: su si scende, giù si sale.',
  },
  corvo: {
    pc: [...CLOCHE_PC('rolli'), ['F', 'raggi']],
    tocco: [...CLOCHE_TOCCO('rolli'), ['RAGGI', 'spara i raggi'], ARIA_TOCCO],
    nota: 'Si vola come un aereo: su si scende, giù si sale.',
  },

};
const SEMPRE = {
  pc: [['M', 'mappa: clicca un punto per andarci'], ['C', 'cambia visuale'], ['R', 'torna in strada'], ['V', 'cambia mezzo'], ['T', 'cielo vero (ora e meteo di adesso) o giorno sereno'], ['H', 'legenda dei comandi: la nasconde o la richiama'], ['Tasto destro', 'tienilo e muovi il mouse per guardarti attorno']],
  tocco: [['👁️', 'tienilo e trascina il dito per guardarti attorno'], ['Meteo in alto a sinistra', 'tocca: cielo vero o giorno sereno'], ['Mappa tonda', 'aprila e tocca un punto per andarci'], ['In alto a destra', 'il mezzo e “Altro”: visuale, torna in strada, piano, menu']],
};

function lista(righe) {
  const dl = document.createElement('dl');
  for (const [tasto, cosa] of righe) {
    const t = document.createElement('dt'), d = document.createElement('dd'), k = document.createElement('kbd');
    k.textContent = tasto;
    d.textContent = cosa;
    t.append(k);
    dl.append(t, d);
  }
  return dl;
}
const titolo = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
// con i comandi nuovi del telefono le righe della levetta e dei pulsanti cambiano
const VECCHI = /^(Levetta|REMA|FORZA|GAS|FRENO|SPRINT|SCATTO|PEDALA|AVANTI|INDIETRO|CORRI|TURBO|SU|GIÙ)$/;
function nuoviTocco(id, righe) {
  let classici = false;
  try { classici = localStorage.getItem('comandi') === 'classici'; } catch { /* navigazione privata */ }
  if (classici || ['deltaplano', 'parapendio', 'paracadute'].includes(id)) return righe;
  const resto = righe.filter(c => !VECCHI.test(c[0]));
  if (['aereo', 'frecce', 'navicella', 'corvo'].includes(id))
    return [['Levetta', 'cloche: avanti scendi, indietro sali, di lato rolli o viri'], ['Manetta a destra', 'la velocità resta dove la lasci; il numero sono i km/h'], ...resto];
  if (id === 'elicottero')
    return [['Levetta', 'avanti sali, indietro scendi, di lato gira'], ['Manetta a destra', 'velocità: resta dove la lasci, allo scatto sei fermo, sotto vai indietro'], ...resto];
  if (id === 'vela')
    return [['Leva a destra', 'quanta vela: resta dove la lasci, allo scatto sono ammainate, sotto il motorino va indietro'], ['Levetta di lato', 'timone'], ...resto];
  if (id === 'motoscafo' || id === 'offshore' || id === 'battello')
    return [['Leva a destra', 'l’unico comando della velocità: resta dove la lasci, allo scatto è il folle, sotto vai indietro'], ['Levetta di lato', 'timone'], ...resto];
  if (id === 'remi')
    return [['Levetta in avanti', 'rema; oltre il cerchio, remate più forti'], ['Levetta indietro', 'ferma e voga indietro'], ['Levetta di lato', 'vira'], ...resto];
  if (id === 'treno')
    return [['Manetta a destra', 'la velocità resta dove la lasci; in basso il treno si ferma'], ['Levetta indietro', 'frena; da fermo, mollala e ritira per invertire la marcia'], ['Levetta di lato', 'prima dello scambio sceglie il binario'], ...resto];
  return [['Levetta in avanti', id === 'piedi' ? 'cammina; spinta oltre il cerchio, corri' : 'gas, quanto la spingi; oltre il cerchio, sprint'],
    ['Levetta indietro', id === 'piedi' ? 'torna indietro' : 'frena, poi retromarcia'],
    ['Levetta di lato', 'sterza'], ...resto];
}
function comandi() {
  const c = COMANDI[select.value] || COMANDI.bici, dove = tocco ? 'tocco' : 'pc';
  const nome = select.selectedOptions[0]?.text || '🚲 Bici';
  const sempre = [...SEMPRE[dove]];
  if ($('btn-fast')) sempre.push([tocco ? '⏩' : 'Pulsante ⏩', 'tempo ×1, ×3, ×8 per le distanze lunghe']);
  $('keys').replaceChildren(titolo('h3', nome), lista(dove === 'tocco' ? nuoviTocco(COMANDI[select.value] ? select.value : 'bici', c[dove]) : c[dove]), ...c.nota ? [titolo('p', c.nota)] : [], titolo('h3', 'Sempre'), lista(sempre));
}

// ---- le pagine della scheda
function mostra(pagina) {
  if (pagina === 'comandi') comandi();
  for (const p of ['home', 'comandi', 'crediti']) $(`p-${p}`).hidden = p !== pagina;
  menu.firstElementChild.scrollTop = 0;
}
for (const b of document.querySelectorAll('[data-panel]')) b.onclick = () => mostra(b.dataset.panel);
// riaprendo il menu si riparte dalla prima pagina
new MutationObserver(() => { if (menu.hidden) return; mostra('home'); segna(); }).observe(menu, { attributes: true, attributeFilter: ['hidden'] });
// durante il gioco il marchio in basso porta diritto ai crediti
$('brand').onclick = () => {
  if ($('start').hidden) return;
  $('btn-menu').click();
  setTimeout(() => mostra('crediti'));
};

// ---- legenda dei tasti mentre si gioca, solo su PC: segue il mezzo in uso, H la nasconde o la richiama
if (!tocco) {
  const stile = document.createElement('style');
  stile.textContent = `
  #legenda { position: fixed; left: max(10px, var(--bordo-left, env(safe-area-inset-left))); bottom: 36px; z-index: 2; padding: 6px 9px 7px; max-width: 220px;
    background: rgba(255,255,255,0.82); color: #1d2025; border-radius: 10px; box-shadow: 0 1px 6px rgba(0,0,0,0.25); font-size: 11px; line-height: 1.25; }
  #legenda[hidden] { display: none; }
  #legenda button { all: unset; cursor: pointer; font-weight: 700; display: flex; justify-content: space-between; gap: 14px; width: 100%; }
  #legenda dl { display: grid; grid-template-columns: auto 1fr; gap: 2px 7px; margin: 5px 0 0; align-items: center; }
  #legenda dt { margin: 0; } #legenda dd { margin: 0; }
  #legenda kbd { display: inline-block; padding: 0 4px; border: 1px solid #b8bcc2; border-bottom-width: 2px; border-radius: 4px; background: #fff; font: 600 10px system-ui, sans-serif; white-space: nowrap; }`;
  document.head.append(stile);
  const box = document.createElement('div');
  box.id = 'legenda';
  box.hidden = true;
  document.body.append(box);
  let aperta = true;
  try { aperta = localStorage.getItem('legenda') !== '0'; } catch {}
  const sempre = [['M', 'mappa'], ['C', 'visuale'], ['V', 'cambia mezzo'], ['R', 'torna in strada'], ['T', 'cielo vero o sereno'], ['Tasto destro', 'guardati attorno']];
  const disegna = () => {
    box.hidden = !menu.hidden || $('start').hidden;
    const c = COMANDI[select.value] || COMANDI.bici;
    const testa = document.createElement('button');
    testa.type = 'button';
    testa.setAttribute('aria-expanded', aperta);
    testa.append(titolo('span', aperta ? (select.selectedOptions[0]?.text || 'Comandi') : '⌨️ Comandi'), titolo('span', aperta ? 'H ✕' : 'H'));
    testa.onclick = () => { cambia(); testa.blur(); };
    // qui solo le prime parole: la spiegazione intera sta nella pagina Comandi del menu
    box.replaceChildren(testa, ...aperta ? [lista([...c.pc, ...sempre].map(([tasto, cosa]) => [tasto, cosa.split(/[:,]/)[0]]))] : []);
  };
  const cambia = () => {
    aperta = !aperta;
    try { localStorage.setItem('legenda', aperta ? '1' : '0'); } catch {}
    disegna();
  };
  addEventListener('keydown', e => { if (e.code === 'KeyH' && !e.repeat && !e.ctrlKey && !e.metaKey && menu.hidden) cambia(); });
  new MutationObserver(disegna).observe(menu, { attributes: true, attributeFilter: ['hidden'] });
  // il pulsante del mezzo cambia scritta a ogni cambio
  new MutationObserver(disegna).observe($('btn-ride'), { childList: true });
}
