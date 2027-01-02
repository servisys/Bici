// Minimappa coi nomi delle vie, mappa grande (tocco: ci si va o ci si fa portare) e navigatore
// per la base nuova (prova-osm.html). La minimappa si disegna dai dati a ogni giro, senza immagini
// da tenere in memoria; il navigatore è quello del gioco (js/navigatore.js, js/percorso.js).
import { CITTA, LUOGO } from './prova-citta.js';
import { creaNavigatore } from './navigatore.js';

const el = (tag, proprieta, ...figli) => {
  const e = Object.assign(document.createElement(tag), proprieta);
  e.append(...figli);
  return e;
};
const VERDI = '#c4d6a8', PIAZZE = '#f4f0e6', ACQUA = '#8fbbd9', CASE = '#c9bfae';

// la città arriva a pezzi: strade tutte subito; case, prati e rogge da pezzi(), quelli montati
export function mappa({ coppie, strade, pezzi, city, scene, posti, ride, mezzo, porta, avviso, bersaglio, segni, altre }) {
  const larghe = strade.map(s => ({ s, box: scatola(s.p) }));
  const fatti = new WeakMap(), diFuori = new WeakMap(), vieFuori = new WeakMap();
  const COLORI = { green: VERDI, paved: PIAZZE, pitch: '#e0b49c', water: ACQUA };
  const fuori = () => altre?.() ?? { pezzi: [], strade: [] };
  function tutte() {                                    // le vie di qui e quelle delle città raggiunte
    return larghe.concat(...fuori().strade.map(vie => {
      let v = vieFuori.get(vie);
      if (!v) vieFuori.set(vie, v = vie.map(s => ({ s, box: scatola(s.p) })));
      return v;
    }));
  }
  function diLontano(t) {
    let d = diFuori.get(t);
    if (!d) diFuori.set(t, d = { case_: t.case_, aree: t.aree.map(([k, a]) => ({ a, colore: COLORI[k], box: scatola(a[0]) })), rogge: [] });
    return d;
  }
  function diTassello(t) {
    let d = fatti.get(t);
    if (!d) fatti.set(t, d = {
      case_: t.edifici.map(b => ({ p: b.anelli[0], box: b.box })),
      aree: Object.entries(COLORI)
        .flatMap(([k, colore]) => t.areas[k].map(anelli => { const a = anelli.map(coppie); return { a, colore, box: scatola(a[0]) }; })),
      rogge: t.water.map(([w, p]) => { const q = coppie(p); return { w: w / 10, p: q, box: scatola(q) }; }),
    });
    return d;
  }
  function scatola(p) {
    const xs = p.map(q => q[0]), zs = p.map(q => q[1]);
    return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  }
  const traccia = (g, p) => p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]));

  // il disegno di un riquadro, in metri (la tela è già trasformata)
  function disegna(g, x0, z0, x1, z1) {
    const dentro = b => b[2] >= x0 && b[0] <= x1 && b[3] >= z0 && b[1] <= z1;
    g.lineCap = g.lineJoin = 'round';
    g.fillStyle = '#e9e6dc';
    g.fillRect(x0, z0, x1 - x0, z1 - z0);
    const dati = pezzi().map(diTassello).concat(fuori().pezzi.map(diLontano));
    for (const z of dati.flatMap(d => d.aree)) {
      if (!dentro(z.box)) continue;
      g.fillStyle = z.colore;
      g.beginPath();
      for (const a of z.a) { traccia(g, a); g.closePath(); }
      g.fill('evenodd');
    }
    g.strokeStyle = ACQUA;
    for (const r of dati.flatMap(d => d.rogge)) if (dentro(r.box)) { g.lineWidth = r.w; g.beginPath(); traccia(g, r.p); g.stroke(); }
    const vie = tutte().filter(v => dentro(v.box));
    for (const [colore, extra] of [['#b9b2a2', 2], ['#fff', 0]]) {
      g.strokeStyle = colore;
      for (const { s } of vie) { g.lineWidth = (s.type <= 4 ? Math.max(s.w, 5) : 2) + extra; g.beginPath(); traccia(g, s.p); g.stroke(); }
    }
    g.fillStyle = CASE;
    g.beginPath();
    for (const d of dati) for (const c of d.case_) if (dentro(c.box)) { traccia(g, c.p); g.closePath(); }
    g.fill();
  }

  // i nomi: uno per via, sul tratto più lungo che si vede, mai capovolti
  function nomi(g, x0, z0, x1, z1, inTela, corpo) {
    const meglio = new Map();
    for (const { s, box } of tutte()) {
      if (!s.name || box[2] < x0 || box[0] > x1 || box[3] < z0 || box[1] > z1) continue;
      for (let i = 1; i < s.p.length; i++) {
        const [a, b] = [s.p[i - 1], s.p[i]], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
        if (mx < x0 || mx > x1 || mz < z0 || mz > z1) continue;
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l > (meglio.get(s.name)?.l || 0)) meglio.set(s.name, { l, a, b, mx, mz });
      }
    }
    g.font = `600 ${corpo}px system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = corpo / 3.5; g.strokeStyle = '#fff'; g.fillStyle = '#333';
    const presi = [];
    for (const [nome, v] of [...meglio].sort((a, b) => b[1].l - a[1].l)) {
      const [x, y] = inTela(v.mx, v.mz);
      if (presi.some(p => Math.hypot(p[0] - x, p[1] - y) < corpo * 4)) continue;
      presi.push([x, y]);
      let giro = Math.atan2(v.b[1] - v.a[1], v.b[0] - v.a[0]);
      if (giro > Math.PI / 2) giro -= Math.PI; else if (giro < -Math.PI / 2) giro += Math.PI;
      g.save(); g.translate(x, y); g.rotate(giro);
      g.strokeText(nome, 0, 0); g.fillText(nome, 0, 0);
      g.restore();
    }
  }

  function freccia(g, x, y, angolo, quanto) {
    g.save(); g.translate(x, y); g.rotate(angolo);
    g.fillStyle = '#c8102e'; g.strokeStyle = '#fff'; g.lineWidth = quanto / 5;
    g.beginPath(); g.moveTo(0, -quanto); g.lineTo(quanto * 0.7, quanto * 0.8); g.lineTo(0, quanto * 0.4); g.lineTo(-quanto * 0.7, quanto * 0.8); g.closePath();
    g.stroke(); g.fill(); g.restore();
  }

  // ---- a schermo (lo stile di #minimap e #bigmap è già in prova-osm.html)
  const tela = el('canvas', { id: 'minimap', width: 260, height: 260, title: 'Apri la mappa (M)' });
  const grande = el('canvas', { id: 'bigcanvas' });
  const scorri = el('div', { id: 'bigscroll' }, grande);
  const chiudi = el('button', { type: 'button', textContent: '✕ Chiudi' });
  const carta = el('div', { id: 'bigmap', hidden: true }, scorri,
    el('div', { id: 'mapbar' }, el('span', { className: 'panel', textContent: 'Tocca un punto' }), chiudi));
  document.body.append(tela, carta);

  // ---- il navigatore del gioco, sulle strade di questa città
  const names = [...new Set(strade.map(s => s.name || ''))], indice = new Map(names.map((n, i) => [n, i]));
  const roads = strade.map(s => ({ pts: s.p.flat(), type: s.type, name: indice.get(s.name || ''), bridge: false }));
  const citta = { roads, names, height: (x, z) => city.height(x, z) };
  const stato = () => {
    const r = ride();
    return { x: r.x, z: r.z, heading: r.heading, speed: Math.abs(r.speed), flies: !!r.flies, agl: r.flies ? r.y - city.height(r.x, r.z) : 0, mezzo: mezzo(), binario: false };
  };
  const nav = creaNavigatore({
    scene, stato, avviso, apriCarta: () => apri(),
    R: { places: [], roads: [], names: [], ground: city.height },
    unica: { id: CITTA, sopra: () => true, stato: { citta, gruppo: { position: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1 } } } },
    unpack: a => a, xy: () => [0, 0],
    mete: posti.map(([nome, x, z]) => ({ nome, dove: LUOGO.titolo, x, z })),
    posto: document.getElementById('tools'),
  });

  // ---- la mappa grande: due chilometri e mezzo attorno a chi guida, un pixel al metro circa
  const R = 2500, SCALA = matchMedia('(pointer: coarse)').matches ? 0.6 : 0.7;
  let cx0 = 0, cz0 = 0;                // il centro della mappa aperta
  function apri() {
    carta.hidden = !carta.hidden;
    if (carta.hidden) { grande.width = grande.height = 1; nav.chiudiScelta(); return; }   // si libera la memoria
    const lato = Math.round(2 * R * SCALA);
    grande.width = grande.height = lato;
    cx0 = ride().x; cz0 = ride().z;
    const g = grande.getContext('2d'), inTela = (x, z) => [(x - cx0 + R) * SCALA, (z - cz0 + R) * SCALA];
    g.save(); g.scale(SCALA, SCALA); g.translate(R - cx0, R - cz0); disegna(g, cx0 - R, cz0 - R, cx0 + R, cz0 + R); g.restore();
    nomi(g, cx0 - R, cz0 - R, cx0 + R, cz0 + R, inTela, 13);
    nav.sullaMappa(g, inTela, 8);
    segni?.(g, inTela, 12);
    const me = ride();
    freccia(g, ...inTela(me.x, me.z), Math.PI - me.heading, 20);
    const [cx, cy] = inTela(me.x, me.z);
    scorri.scrollLeft = cx - scorri.clientWidth / 2;
    scorri.scrollTop = cy - scorri.clientHeight / 2;
  }
  tela.onclick = apri;
  chiudi.onclick = apri;
  grande.onclick = e => {
    const q = grande.getBoundingClientRect();
    const x = (e.clientX - q.left) * grande.width / q.width / SCALA - R + cx0, z = (e.clientY - q.top) * grande.height / q.height / SCALA - R + cz0;
    nav.tocco(x, z, () => { if (porta(x, z)) apri(); else avviso('Lì vicino non ci sono strade'); });
  };
  addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && !nav.aperto) apri(); if (e.code === 'Escape' && !carta.hidden) apri(); });

  // ---- la minimappa: nord in alto, dieci volte al secondo
  const g = tela.getContext('2d');
  let attesa = 0;
  function aggiorna(dt) {
    nav.aggiorna(dt);
    if (!carta.hidden || (attesa += dt) < 0.1) return;
    attesa = 0;
    const me = ride(), lato = tela.width, zoom = me.flies ? 0.5 : 0.95, r = lato / 2 / zoom;     // pixel al metro
    const inTela = (x, z) => [(x - me.x) * zoom + lato / 2, (z - me.z) * zoom + lato / 2];
    g.save(); g.translate(lato / 2, lato / 2); g.scale(zoom, zoom); g.translate(-me.x, -me.z);
    disegna(g, me.x - r, me.z - r, me.x + r, me.z + r);
    g.restore();
    nav.sullaMappa(g, inTela, 7);
    const meta = bersaglio?.();                                          // la tappa del giro, anche sul bordo
    if (meta) {
      const [x, y] = inTela(meta.x, meta.z), dx = x - lato / 2, dy = y - lato / 2, k = Math.min(1, (lato / 2 - 10) / (Math.hypot(dx, dy) || 1));
      g.fillStyle = '#ff8a00';
      g.beginPath(); g.arc(lato / 2 + dx * k, lato / 2 + dy * k, 8, 0, 7); g.fill();
    }
    if (!me.flies) nomi(g, me.x - r * 0.75, me.z - r * 0.75, me.x + r * 0.75, me.z + r * 0.75, inTela, 17);
    segni?.(g, inTela, 6);                                               // missioni (js/prova-vivo.js)
    freccia(g, lato / 2, lato / 2, Math.PI - me.heading, 12);
  }
  return { aggiorna, nav, apri };
}
