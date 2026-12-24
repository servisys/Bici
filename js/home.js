// Schermata iniziale (index.html e friuli.html): mezzi a riquadri, comandi del solo mezzo scelto
// e del solo dispositivo in uso, crediti e fonti in una pagina a parte.
const $ = id => document.getElementById(id);
const tocco = matchMedia('(pointer: coarse)').matches;
const select = $('vehicle'), tiles = $('tiles'), menu = $('menu');

// ---- i mezzi: la scelta resta nel <select> (nascosto), i riquadri la pilotano
function segna() {
  for (const b of tiles.children) b.setAttribute('aria-pressed', b.dataset.id === select.value);
}
function riquadri() {
  tiles.replaceChildren(...[...select.options].map(o => {
    const b = document.createElement('button'), spazio = o.text.indexOf(' ');
    const icona = document.createElement('span'), nome = document.createElement('small');
    icona.textContent = o.text.slice(0, spazio);
    nome.textContent = o.text.slice(spazio + 1).replace(' Tricolori', '');
    b.type = 'button';
    b.dataset.id = o.value;
    b.append(icona, nome);
    b.onclick = () => { select.value = o.value; select.dispatchEvent(new Event('change')); };
    return b;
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
const COMANDI = {
  bici: { pc: STRADA.pc('pedala'), tocco: STRADA.tocco('PEDALA', 'SCATTO') },
  auto: { pc: [...STRADA.pc('accelera'), PIANO_PC], tocco: [...STRADA.tocco('GAS', 'SPRINT'), PIANO_TOCCO] },
  babbo: { pc: [...STRADA.pc('accelera'), PIANO_PC], tocco: [...STRADA.tocco('GAS', 'SPRINT'), PIANO_TOCCO] },
  piedi: {
    pc: [['W ↑', 'avanti'], ['S ↓', 'indietro'], ['A D ← →', 'gira'], ['Maiusc', 'corri']],
    tocco: [['Levetta', 'gira'], ['AVANTI', 'cammina'], ['INDIETRO', 'torna indietro'], ['CORRI', 'corri']],
  },
  aereo: { pc: CLOCHE_PC('vira'), tocco: CLOCHE_TOCCO('viri') },
  frecce: {
    pc: [...CLOCHE_PC('rollio'), ['F', 'fumo tricolore']],
    tocco: [...CLOCHE_TOCCO('rolli'), ['FUMO', 'tricolore sì o no']],
    nota: 'Tieni la cloche indietro per il giro della morte.',
  },
  elicottero: {
    pc: [['W ↑', 'avanti'], ['S ↓', 'indietro'], ['A D ← →', 'gira'], ['Spazio E', 'sali'], ['Q', 'scendi'], ['Maiusc', 'velocità massima, anche da solo'], PIANO_PC],
    tocco: [['Levetta', 'gira'], ['AVANTI', 'avanti'], ['INDIETRO', 'indietro'], ['SU', 'sali'], ['GIÙ', 'scendi'], ['TURBO', 'velocità massima, anche da solo'], PIANO_TOCCO],
  },
};
const SEMPRE = {
  pc: [['M', 'mappa: clicca un punto per andarci'], ['C', 'cambia visuale'], ['R', 'torna in strada'], ['V', 'cambia mezzo'], ['Tasto destro', 'tienilo e muovi il mouse per guardarti attorno']],
  tocco: [['👁️', 'tienilo e trascina il dito per guardarti attorno'], ['Mappa tonda', 'aprila e tocca un punto per andarci'], ['In alto a destra', 'mezzo, visuale, torna in strada, menu']],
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
function comandi() {
  const c = COMANDI[select.value] || COMANDI.bici, dove = tocco ? 'tocco' : 'pc';
  const nome = select.selectedOptions[0]?.text || '🚲 Bici';
  const sempre = [...SEMPRE[dove]];
  if ($('btn-fast')) sempre.push([tocco ? '⏩' : 'Pulsante ⏩', 'tempo ×1, ×3, ×8 per le distanze lunghe']);
  $('keys').replaceChildren(titolo('h3', nome), lista(c[dove]), ...c.nota ? [titolo('p', c.nota)] : [], titolo('h3', 'Sempre'), lista(sempre));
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
