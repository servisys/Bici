import { sulPavimento, FLOOR } from './sangiovanni.js';
// Prova «solo OpenStreetMap e Overture» (prova-osm.html): il centro di Udine rifatto da zero con
// uno stile unico, ora blu o giorno. Dal gioco vengono solo il terreno LiDAR, i mezzi e i comandi;
// i dati li prepara tools/build_prova_osm.py.
import { forma } from './tetti.js';
import { stradeLisce } from './prova-strade.js';
import * as THREE from '../vendor/three.module.min.js';
import { Bike } from './bike.js';
import { Walker, Car, Helicopter, roofs } from './mezzi.js';
import { joypad } from './joypad.js';
import { segmentDistance } from './data.js';
import { distanzaTriangolo } from './ingombri.js';
import { preparaMonumenti } from './prova-monumenti.js';
import { preparaCividale, preparaGemona, preparaGioco } from './prova-cividale.js';
import { preparaGrado } from './prova-grado.js';
import { caricaMare, montaMare } from './prova-mare.js';
import { sopraSotto } from './prova-solidi.js';
import { tingiFoto } from './photos.js';
import { effetti } from './prova-effetti.js';
import { loadOrto, ortoGLSL, RIQUADRI } from './orto.js';
import { mappa } from './prova-mappa.js';
import { mondoVivo } from './prova-vivo.js';
import { giroMonumenti, luoghiUdine } from './prova-giro.js';
import { CITTA, UDINE, LUOGO } from './prova-citta.js';
import { LUOGHI } from './luogo.js';
import { segna, fase, preparaShader, riepilogo } from './prova-avvio.js';
import { traffico } from './prova-traffico.js';
import { altriMezzi } from './prova-mezzi.js';
import { caricaPiani, montaPiani, caricaPonti, senzaPonti } from './prova-piani.js';
import { caricaFriuli } from './prova-friuli.js';
import { cittaLontane } from './prova-lontane.js';
import { cartelliCitta } from './prova-cartelli.js';
import { campagna } from './prova-campagna.js';

const $ = id => document.getElementById(id);
const TOCCO = matchMedia('(pointer: coarse)').matches;
const rgb = s => new THREE.Color(s);
const caso = (a, b = 0) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

// ---- lo stile: due luci, stessa città
const STILI = {
  sera: {
    alto: '#132648', orizzonte: '#6a82a6', cielo: '#a9bde8', terra: '#6a5347', emi: 1.55,
    sole: '#ffb98a', forza: 1.25, acceso: 1, nebbia: [260, 1900],
  },
  giorno: {
    alto: '#4d8fd6', orizzonte: '#d8e6f2', cielo: '#dbe9ff', terra: '#8a7a66', emi: 1.5,
    sole: '#fff1d6', forza: 2.1, acceso: 0, nebbia: [500, 2600],
  },
};
const MURI = ['#d3bd9f', '#c39c87', '#b3ada2', '#d0a676', '#bd8577', '#ddcdae', '#a9a6a1', '#cdb392', '#c9b7a6', '#b99a72'].map(rgb);
const TETTI = ['#86533f', '#935c45', '#74493c', '#8b5f4c', '#6f4f47'].map(rgb);
const PIETRA = rgb('#d8d0c0'), CAPANNONE = rgb('#a7a8a6'), LAMIERA = rgb('#70737a'), PIANO = rgb('#77716b');
const acceso = { value: 1 };           // finestre e lampioni: 1 di sera, 0 di giorno

// ---- dati: tutta Udine a tasselli di 650 m (tools/build_prova_osm.py). L'indice ha le vie di tutta
// la città e il terreno visto da lontano; case, alberi, suolo e terreno fine arrivano a pezzi
const leggiDati = nome => fetch(`data/prova-${CITTA}/${nome}.json`).then(r => {
  if (!r.ok) throw new Error(`${nome}.json: ${r.status}`);
  return r.json();
});
// la carta del Friuli attorno (js/prova-friuli.js): si scarica insieme ai dati della città; ?friuli=no
const cartaFriuli = new URLSearchParams(location.search).get('friuli') === 'no' ? null : Promise.all([
  caricaFriuli({ luogo: LUOGO, telefono: TOCCO }),
  fetch(`data/${CITTA}.json`).then(r => r.json()).then(d => d.terrain.base || 0),      // quota sul mare della città
]).then(([f, base]) => { f.base(base); return f; }).catch(e => { console.warn('friuli', e); return null; });
const indice = await leggiDati('indice').catch(e => { $('attesa').textContent = 'Non riesco a caricare la zona. Ricarica la pagina.'; throw e; });
const PASSO = indice.passo, CELLE = indice.celle, TASSELLO = PASSO * CELLE;
// gli alberi visti nella foto aerea (tools/chiome.py): posizioni stimate, in aggiunta a quelle dei dati
const conChiome = new Set(await leggiDati('chiome').catch(() => []));
// gli attraversamenti pedonali di OpenStreetMap (tools/strisce.py)
const attraversamenti = await leggiDati('strisce').catch(() => []);
const R = 1300;                       // attorno a Piazza Libertà stanno i monumenti
const esistono = new Set(indice.tasselli);
const chiave = (i, j) => `${i}_${j}`;
const pronti = new Map();             // tasselli caricati e disegnati

const coppie = a => { const p = []; for (let i = 0; i < a.length; i += 2) p.push([a[i] / 10, a[i + 1] / 10]); return p; };

// ---- terreno: il rilievo LiDAR, spianato sotto le strade (tools/strade_osm.py). La stessa griglia
// serve per disegnare e per camminarci: niente ruote sotto il prato
segna('dati');
await fase('Preparo monumenti e strade…');
// l'ortofoto della Regione (js/orto.js, IODL 2.0) su tetti e terreno fuori dalla carreggiata; forme e
// larghezze restano quelle di OpenStreetMap, Overture, LiDAR e Regione. Con ?orto=no non si carica
// Tutta Udine a quadrati di 1300 m (tools/orto.py griglia); su PC in più la foto fitta del centro
const quadrati = !UDINE ? [] : await fetch('data/prova-orto.json').then(r => r.ok ? r.json() : []).catch(() => []);
for (const r of quadrati) if (r.url.endsWith('udine-g_-3_2.jpg')) r.vuoti = true;     // due buchi neri del server
const riquadri = !quadrati.length ? RIQUADRI[CITTA] ?? [] : TOCCO ? quadrati : [RIQUADRI.udine[0], ...quadrati];
const orto = loadOrto(CITTA, { elenco: riquadri, quante: TOCCO ? 3 : 4, vicino: 450 });
// i monumenti fatti a mano del gioco (js/prova-monumenti.js); se non si caricano, la prova va senza
const monumenti = await (UDINE ? preparaMonumenti(R, orto) : CITTA === 'cividale' ? preparaCividale() : CITTA === 'gemona' ? preparaGemona() : CITTA === 'grado' ? preparaGrado() : preparaGioco(CITTA)).catch(e => { console.warn('monumenti', e); return null; });
const LONTANO = indice.lontano;
const quoteLontane = Float32Array.from(LONTANO.q, v => v / 10);
function triangolo(q, nx, gx, gz) {           // la quota sui due triangoli della cella, come si disegna
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * nx + i;
  const a = q[k], b = q[k + 1], c = q[k + nx], d = q[k + nx + 1];
  return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
}
const dentroTassello = (t, x, z) => [Math.max(0, Math.min(CELLE - 0.001, x / PASSO - t.i * CELLE)), Math.max(0, Math.min(CELLE - 0.001, z / PASSO - t.j * CELLE))];
const grosso = (t, x, z, q = t.quote) => triangolo(q, CELLE + 1, ...dentroTassello(t, x, z));

// Attorno ai monumenti il suolo è quello del gioco, che cambia quota in pochi metri (gradinate,
// terrapieno): con le maglie da 6,5 m venivano dei dossi. Dove serve, la maglia si divide in 5 (1,3 m)
const FITTO = 5;
// le vie senza gobbe: profilo LiDAR lungo l'asse, in piano da muro a muro (js/prova-strade.js)
// i pezzi su un ponte non spianano il terreno che scavalcano
const [vieTerra, profiloTerra] = senzaPonti(await caricaPonti(CITTA),
  indice.roads.map(([type, w, , p]) => ({ type, w: w / 10, p: coppie(p) })),
  (await fetch(`data/profili/${CITTA}.json`).then(r => r.ok ? r.json() : { punti: [] })).punti);
const lisce = stradeLisce(vieTerra, profiloTerra,
  (x, z) => triangolo(quoteLontane, LONTANO.nx, Math.max(0, Math.min(LONTANO.nx - 1.001, (x - LONTANO.x0) / LONTANO.passo)), Math.max(0, Math.min(LONTANO.nz - 1.001, (z - LONTANO.z0) / LONTANO.passo))), UDINE);
segna('strade');
await fase(`Costruisco il centro di ${LUOGO.titolo}…`);
// il colle non entra mai sotto la loggia di San Giovanni, che ha il suo pavimento piano
const asciutto = (x, z, y) => UDINE && monumenti && sulPavimento(x, z, -1.4) ? Math.min(y, FLOOR - 0.15) : y;
function* adatta(t) {
  t.fitte = new Map();
  const x0 = t.i * TASSELLO, z0 = t.j * TASSELLO;
  const celle = [], prima = Float32Array.from(t.quote);
  const liscia = (x, z, y) => {
    const c = +(monumenti?.crudo?.(x, z) ?? 0);               // 0 = via spianata, 1 = suolo grezzo, in mezzo sfuma
    return c >= 1 ? y : c ? y * c + lisce.quota(x, z, y) * (1 - c) : lisce.quota(x, z, y);
  };     // sul ciglio della forra niente spianate
  const corretto = (x, z, y) => asciutto(x, z, liscia(x, z, monumenti?.sempre?.(x, z) || monumenti?.vicino(x, z, PASSO) ? monumenti.terreno(x, z, y) : y));
  for (let j = 0; j <= CELLE; j++) {                                  // prima i nodi grossi
    for (let i = 0; i <= CELLE; i++) {
      const x = x0 + i * PASSO, z = z0 + j * PASSO, k = j * (CELLE + 1) + i;
      t.quote[k] = corretto(x, z, prima[k]);
      if (i < CELLE && j < CELLE && (monumenti?.vicino(x, z, PASSO) || lisce.tocca(x + PASSO / 2, z + PASSO / 2, PASSO / 2))) celle.push([i, j]);
    }
    if (j % 25 === 24) yield;
  }
  // poi i nodi fini, dove la maglia grossa sbaglia di più di 3 cm (15 lontano dai monumenti)
  const punto = (i, j, a, b) => [x0 + (i + a / FITTO) * PASSO, z0 + (j + b / FITTO) * PASSO];
  const vero = (x, z) => asciutto(x, z, liscia(x, z, monumenti ? monumenti.terreno(x, z, grosso(t, x, z, prima)) : grosso(t, x, z, prima)));
  const scarto = celle.filter(([i, j]) => {
    for (let b = 0; b <= FITTO; b++)
      for (let a = 0; a <= FITTO; a++) {
        const [x, z] = punto(i, j, a, b);
        if (Math.abs(vero(x, z) - grosso(t, x, z)) > (monumenti?.vicino(x, z, PASSO) ? 0.03 : 0.15)) return true;
      }
    return false;
  });
  const divise = new Set(scarto.map(([i, j]) => j * CELLE + i));
  for (const [i, j] of scarto) {
    const h = new Float32Array((FITTO + 1) ** 2);
    for (let b = 0; b <= FITTO; b++)
      for (let a = 0; a <= FITTO; a++) {
        const [x, z] = punto(i, j, a, b);
        // sul lato in comune con una cella non divisa si resta sulla sua retta: niente fessure
        const bordo = a === 0 && i > 0 && !divise.has(j * CELLE + i - 1) || a === FITTO && i < CELLE - 1 && !divise.has(j * CELLE + i + 1)
          || b === 0 && j > 0 && !divise.has((j - 1) * CELLE + i) || b === FITTO && j < CELLE - 1 && !divise.has((j + 1) * CELLE + i);
        h[b * (FITTO + 1) + a] = bordo ? grosso(t, x, z) : vero(x, z);
      }
    t.fitte.set(j * CELLE + i, h);
  }
}
const tasselloDi = (x, z) => pronti.get(chiave(Math.floor(x / TASSELLO), Math.floor(z / TASSELLO)));
function terreno(x, z) {
  const t = tasselloDi(x, z);
  if (!t && friuli && fuoriCitta(x, z)) return lontane?.quota(x, z) ?? friuli.quota(x, z) + (sullaStrada(x, z, 0)?.regione ? 0.2 : 0);
  if (!t) {                                // non ancora caricato: il terreno visto da lontano
    const L = LONTANO;
    return triangolo(quoteLontane, L.nx, Math.max(0, Math.min(L.nx - 1.001, (x - L.x0) / L.passo)), Math.max(0, Math.min(L.nz - 1.001, (z - L.z0) / L.passo)));
  }
  const [gx, gz] = dentroTassello(t, x, z);
  const h = t.fitte.get(Math.floor(gz) * CELLE + Math.floor(gx));
  if (!h) return grosso(t, x, z);
  return triangolo(h, FITTO + 1, Math.min(FITTO - 0.001, (gx % 1) * FITTO), Math.min(FITTO - 0.001, (gz % 1) * FITTO));
}

// ---- piazze rialzate: tre gradini tutto attorno (il ripiano è 40 cm sopra il selciato)
const ALZATA = 0.4;
const dentro = (a, x, z) => {
  let si = false;
  for (let i = 0, j = a.length - 1; i < a.length; j = i++)
    if ((a[i][1] > z) !== (a[j][1] > z) && x < a[i][0] + (z - a[i][1]) / (a[j][1] - a[i][1]) * (a[j][0] - a[i][0])) si = !si;
  return si;
};
// il contorno allargato di d metri, per i gradini
function allarga(a, d) {
  let area = 0;
  a.forEach((p, i) => { const q = a[(i + 1) % a.length]; area += p[0] * q[1] - q[0] * p[1]; });
  const s = Math.sign(area);
  const fuori = a.map((p, i) => { const q = a[(i + 1) % a.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [s * (q[1] - p[1]) / l, -s * (q[0] - p[0]) / l]; });
  return a.map((p, i) => {
    const m = fuori[(i + a.length - 1) % a.length], n = fuori[i], k = d / Math.max(0.35, 1 + m[0] * n[0] + m[1] * n[1]);
    return [p[0] + (m[0] + n[0]) * k, p[1] + (m[1] + n[1]) * k];
  });
}
// dove c'è il ripiano fatto a mano (piazza Matteotti) quello automatico non serve
const pedaneDi = lista => lista.filter(r => !coppie(r).some(p => monumenti?.alza(...p) > 0 || monumenti?.occupato(...p))).map(r => {
  const a = coppie(r).filter((p, i, t) => { const q = t[(i + 1) % t.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.5; });
  return [0, 1, 2].map(k => ({ a: allarga(a, (2 - k) * 0.35), alto: ALZATA * (k + 1) / 3 }));
});
function suolo(x, z) {
  const piano = monumenti?.piano?.(x, z);       // un impalcato sopra il vuoto (il Ponte del Diavolo)
  if (piano !== undefined) return piano;
  let su = 0;
  for (const livelli of tasselloDi(x, z)?.pedane ?? []) for (const l of livelli) if (l.alto > su && dentro(l.a, x, z)) su = l.alto;
  return terreno(x, z) + su + (monumenti?.alza(x, z) ?? 0);
}

// ---- strade, per sapere dove si è e per i varchi nei muri
function griglia(cella) {
  const m = new Map();
  return {
    add(x0, z0, x1, z1, v) {
      for (let i = Math.floor(x0 / cella); i <= Math.floor(x1 / cella); i++)
        for (let j = Math.floor(z0 / cella); j <= Math.floor(z1 / cella); j++) {
          const k = i * 100000 + j;
          if (!m.has(k)) m.set(k, []);
          m.get(k).push(v);
        }
    },
    near(x, z, r) {
      const out = new Set();
      for (let i = Math.floor((x - r) / cella); i <= Math.floor((x + r) / cella); i++)
        for (let j = Math.floor((z - r) / cella); j <= Math.floor((z + r) / cella); j++)
          for (const v of m.get(i * 100000 + j) || []) out.add(v);
      return out;
    },
  };
}
const strade = indice.roads.map(([type, w, name, p]) => ({ type, w: w / 10, name, p: coppie(p) }));
// sottopassi e cavalcavia (js/prova-piani.js), con i tratti in galleria che qui mancano
const PIANI = await caricaPiani(CITTA);
strade.push(...PIANI?.strade ?? []);
const tratti = griglia(20);
for (const s of strade)
  for (let i = 1; i < s.p.length; i++) {
    const [a, b] = [s.p[i - 1], s.p[i]];
    const m = Math.max(6, s.w / 2 + 2);                // i viali più larghi di 12 m si perdevano ai lati
    tratti.add(Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m, { s, a, b });
  }
function sullaStrada(x, z, margine = 0.6) {
  let trovata = null, vicino = Infinity;
  for (const t of tratti.near(x, z, 0.1)) {
    const d = segmentDistance(x, z, ...t.a, ...t.b).d;
    if (d < t.s.w / 2 + margine && d < vicino) { vicino = d; trovata = t.s; }
  }
  return trovata;
}

// la carreggiata dove passano le auto (non le zone pedonali e i sentieri), allargata di margine metri
const sullaCarreggiata = (x, z, margine = 0) => [...tratti.near(x, z, 0.1)].some(t => t.s.type <= 3
  && segmentDistance(x, z, ...t.a, ...t.b).d < t.s.w / 2 + margine);

monumenti?.muri.strade((x, z) => !!sullaStrada(x, z, 0));
// dove la città non ha tasselli c'è la carta del Friuli, con le sue strade
const friuli = await cartaFriuli;
const fuoriCitta = (x, z) => !esistono.has(chiave(Math.floor(x / TASSELLO), Math.floor(z / TASSELLO)));
friuli?.guida(fuoriCitta);
const trattiCitta = tratti.near;
tratti.near = (x, z, r) => { const out = trattiCitta(x, z, r); friuli?.vicine(x, z, r, out); return out; };
let lontane = null;                     // le altre città, quando ci si avvicina
let intorno = null;                     // rogge, binari e monumenti sparsi (dopo costruisci)
// al bordo dei dati il terreno della città scende (o sale) fino a quello della carta: niente gradini.
// Si fa dopo adatta(), sennò le spianate delle strade rifanno il gradino proprio dove passa la strada
function raccorda(t) {
  if (!friuli) return;
  const manca = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if ((i || j) && !esistono.has(chiave(t.i + i, t.j + j))) manca.push([t.i + i, t.j + j]);
  if (!manca.length) return;
  const verso = (x, z, y) => {
    const d = Math.min(...manca.map(([a, b]) => Math.hypot(Math.max(a * TASSELLO - x, 0, x - (a + 1) * TASSELLO), Math.max(b * TASSELLO - z, 0, z - (b + 1) * TASSELLO))));
    if (d >= 200) return y;
    const peso = 1 - d / 200, q = friuli.quota(x, z);
    if (mare && friuli.sulMare(x, z)) return y;             // il fondale non risale a pelo d'acqua
    return y + (q - y) * peso * peso * (3 - 2 * peso);
  };
  for (let j = 0; j <= CELLE; j++) for (let i = 0; i <= CELLE; i++) {
    const k = j * (CELLE + 1) + i;
    t.quote[k] = verso((t.i * CELLE + i) * PASSO, (t.j * CELLE + j) * PASSO, t.quote[k]);
  }
  for (const [c, h] of t.fitte)
    for (let b = 0; b <= FITTO; b++) for (let a = 0; a <= FITTO; a++) {
      const k = b * (FITTO + 1) + a;
      h[k] = verso((t.i * CELLE + c % CELLE + a / FITTO) * PASSO, (t.j * CELLE + Math.floor(c / CELLE) + b / FITTO) * PASSO, h[k]);
    }
}

// ---- edifici: muri (per urtarli) e forme da disegnare, un mucchio per tassello
let lidar = false;                     // altezze del confronto
function muriVicini(x, z, r) {
  const out = new Set();
  for (let i = Math.floor((x - r) / TASSELLO - 0.1); i <= Math.floor((x + r) / TASSELLO + 0.1); i++)
    for (let j = Math.floor((z - r) / TASSELLO - 0.1); j <= Math.floor((z + r) / TASSELLO + 0.1); j++)
      for (const w of pronti.get(chiave(i, j))?.muri.near(x, z, r) ?? []) out.add(w);
  return out;
}
const muri = { near: muriVicini };
function edificiDi(t) {
  t.muri = griglia(12);
  t.edifici = [];
  t.inCasa = griglia(12);
  for (const e of t.case) {
    const anelli = e.r.map(coppie);
    const punti = anelli[0];
    const xs = punti.map(p => p[0]), zs = punti.map(p => p[1]);
    const quoteBordo = punti.map(p => suolo(...p)).sort((a, b) => a - b);
    const b = {
      anelli, e, rings: e.r.map(r => r.map(v => v / 10)), box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)],
      sotto: quoteBordo[0] - 0.6, suolo: quoteBordo[quoteBordo.length >> 1], h: 0,
    };
    t.edifici.push(b);
    t.inCasa.add(...b.box, b);
    for (const a of e.o ? [] : anelli)                 // sotto una tettoia si passa
      for (let i = 0; i < a.length; i++) {
        const [p, q] = [a[i], a[(i + 1) % a.length]];
        const w = [p[0], p[1], q[0], q[1]];
        w.solid = true;
        t.muri.add(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1]), w);
      }
  }
}
const altezza = b => (lidar && b.e.l || b.e.h) / 10;
const gronda = b => Math.max(2.6, altezza(b) - b.e.s / 10 * 0.6);

const city = {
  height: suolo, ground: suolo, raised: suolo, stairs: monumenti?.gradini ?? [], buildings: [],
  roofBase: (x, z) => suolo(x, z),
  onRoad: (x, z) => sullaStrada(x, z),
  walls: { near: (x, z, r) => { const out = muri.near(x, z, r); lontane?.muri(x, z, r, out); if (monumenti) for (const w of monumenti.muri.near(x, z, r)) out.add(w); return out; } },
  // quello che è solo disegnato (js/prova-solidi.js) si giudica dall'altezza di chi passa
  inOpening: (w, x, z) => w.disegno ? sopraSotto(w, ride?.piedi ?? city.height(x, z), mezzo === 'piedi' ? 0.5 : 0.3)
    : lontane?.passa(w, x, z) ?? monumenti?.muri.passa(w, x, z) ?? !!sullaStrada(x, z, 0.2),
  openings: () => [],
  nearestRoad(x, z, max = 600, ok = () => true) {
    let migliore = null;
    for (const t of tratti.near(x, z, Math.min(max, 250))) {
      if (!ok(t.s)) continue;
      const q = segmentDistance(x, z, ...t.a, ...t.b);
      if (q.d < (migliore?.d ?? max)) migliore = { d: q.d, x: q.x, z: q.z, heading: Math.atan2(t.b[0] - t.a[0], t.b[1] - t.a[1]), road: t.s };
    }
    return migliore;
  },
};

// ---- disegno
const tela = $('view');
const renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, TOCCO ? 1.6 : 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, 1, 0.3, 6000);
const emi = new THREE.HemisphereLight('#fff', '#444', 1);
const sole = new THREE.DirectionalLight('#fff', 1);
sole.position.set(-0.75, 0.42, 0.5);
scene.add(emi, sole);
const dueLivelli = PIANI && montaPiani({ city, dati: PIANI.dati, tratti, vie: strade, gallerie: PIANI.strade, scene });
// le città di mare (js/prova-mare.js): acqua, fondo e riva
const datiMare = await caricaMare(CITTA, indice, leggiDati);
const mare = datiMare && montaMare({ mare: datiMare, city, scene, lontano: LONTANO, strada: (x, z) => !!sullaStrada(x, z, 1) && !monumenti?.impalcato?.(x, z) });
if (mare) monumenti?.barche?.(city);

const volta = new THREE.Mesh(new THREE.SphereGeometry(4500, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { alto: { value: new THREE.Color() }, orizzonte: { value: new THREE.Color() }, stelle: acceso },
  vertexShader: 'varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 alto, orizzonte; uniform float stelle; varying vec3 d;
    void main() {
      vec3 c = mix(orizzonte, alto, pow(clamp(d.y * 2.2, 0.0, 1.0), 0.65));
      vec3 p = floor(d * 420.0);
      c += stelle * step(0.9988, fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5)) * smoothstep(0.15, 0.5, d.y) * 0.5;
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
}));
scene.add(volta);

// ---- il suolo dipinto: strade, piazze, prati, acqua e ombre ai piedi delle case, un quadro per tassello
function dipinto(t, lato, disegna) {
  const c = document.createElement('canvas');
  c.width = c.height = lato;
  const g = c.getContext('2d');
  g.scale(lato / TASSELLO, lato / TASSELLO);
  g.translate(-t.i * TASSELLO, -t.j * TASSELLO);
  g.lineCap = g.lineJoin = 'round';
  disegna(g);
  const quadro = new THREE.CanvasTexture(c);
  quadro.colorSpace = THREE.SRGBColorSpace;
  quadro.anisotropy = 8;
  return quadro;
}
const traccia = (g, punti, chiudi) => { punti.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); if (chiudi) g.closePath(); };
const poligoni = (g, lista, colore) => {
  g.fillStyle = colore;
  for (const anelli of lista) {
    g.beginPath();
    for (const a of anelli) traccia(g, coppie(a), true);
    g.fill('evenodd');
  }
};
function vieDi(t) {
  const m = 12, x0 = t.i * TASSELLO - m, z0 = t.j * TASSELLO - m, x1 = x0 + TASSELLO + 2 * m, z1 = z0 + TASSELLO + 2 * m;
  return aTerra.filter(s => s.box[0] < x1 && s.box[2] > x0 && s.box[1] < z1 && s.box[3] > z0);
}
// sul ponte la via la disegna l'impalcato: a terra, sotto, non si dipinge
const aTerra = senzaPonti(await caricaPonti(CITTA), strade, [])[0];
for (const s of aTerra) {
  const xs = s.p.map(p => p[0]), zs = s.p.map(p => p[1]);
  s.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}
// il pavimento dei portici è selciato, mai prato né foto aerea
const sottoPortico = () => (monumenti?.portici?.().zone ?? []).map(o => [[-0.4, -0.5], [o.len + 0.4, -0.5], [o.len + 0.4, o.depth], [-0.4, o.depth]]
  .map(([a, d]) => [o.px + o.dx * a + o.nx * d, o.pz + o.dz * a + o.nz * d]));
// slarghi selciati che nei dati delle vie non ci sono ma sull'ortofoto sì: coprono carreggiata e cordoli
const SLARGHI = (await fetch('data/prova-slarghi.json').then(r => r.json()).catch(() => ({})))[CITTA] ?? [];
const CAMPAGNA = ['lauzacco', 'talmassons', 'aquileia'].includes(CITTA);
const coloriDi = (t, sue) => dipinto(t, TOCCO ? 768 : 1024, g => {
  const x0 = t.i * TASSELLO, z0 = t.j * TASSELLO, seme = t.i * 977 + t.j * 131;
  g.fillStyle = CAMPAGNA ? '#5f6b45' : '#77716a';      // in campagna (come nel gioco) attorno alle case è verde
  g.fillRect(x0, z0, TASSELLO, TASSELLO);
  if (friuli) {
    // dove non c'è abitato continua la campagna della carta, senza stacco; il selciato resta attorno alle case
    friuli.campagna(g, x0, z0, TASSELLO, TASSELLO);
    if (!CAMPAGNA) {
      g.strokeStyle = g.fillStyle = '#77716a';
      g.lineWidth = 60;
      // (tutte le case dei dati, anche quelle rifatte a mano coi monumenti, se no lì sotto resta il prato della carta)
      for (const b of t.buildings) { g.beginPath(); traccia(g, coppie(b.r[0]), true); g.stroke(); g.fill(); }
    }
  }
  for (let i = 0; i < 1600; i++) {                       // grana, perché non sembri cartoncino
    g.fillStyle = caso(i + seme, 3) > 0.5 ? '#ffffff0b' : '#0000000e';
    g.fillRect(x0 + caso(i + seme) * TASSELLO, z0 + caso(i + seme, 1) * TASSELLO, 3 + caso(i, 2) * 9, 3 + caso(i, 4) * 9);
  }
  poligoni(g, t.areas.sand ?? [], '#c9b48a');              // spiagge
  poligoni(g, t.areas.field ?? [], '#87925a');              // campi e vigne, di un tono vicino alla carta attorno
  poligoni(g, t.areas.green, '#527040');
  poligoni(g, monumenti?.prati ?? [], '#527040');           // i prati dei colli messi dal gioco
  poligoni(g, t.areas.paved, '#8f867a');
  poligoni(g, t.areas.pitch, '#8a5c48');
  g.fillStyle = '#8f867a';
  for (const z of sottoPortico()) { g.beginPath(); traccia(g, z, true); g.fill(); }
  poligoni(g, t.areas.water, '#25486a');
  g.strokeStyle = '#2a5578';
  for (const [w, p] of t.water) { g.lineWidth = w / 10; g.beginPath(); traccia(g, coppie(p)); g.stroke(); }
  const passata = (quali, colore, extra = 0) => {
    g.strokeStyle = colore;
    for (const s of sue) if (quali(s.type)) { g.lineWidth = s.w + extra; g.beginPath(); traccia(g, s.p); g.stroke(); }
  };
  passata(t2 => t2 <= 3, '#a89f90', 2.6);                   // cordoli e marciapiedi
  passata(t2 => t2 <= 3, '#55555b');
  passata(t2 => t2 === 4, '#958a7a');                       // zone pedonali in pietra
  passata(t2 => t2 === 5 || t2 === 6 || t2 === 8, '#8c8478');
  passata(t2 => t2 === 7, '#8d5a4c');
  g.fillStyle = '#958a7a';
  for (const z of SLARGHI) { g.beginPath(); traccia(g, z, true); g.fill(); }
  g.strokeStyle = '#d8d2c470';
  g.lineWidth = 0.18;
  g.setLineDash([3, 4]);
  for (const s of sue) if (s.type <= 1) { g.beginPath(); traccia(g, s.p); g.stroke(); }
  g.setLineDash([]);
  // ombra di contatto
  g.shadowColor = '#000b';
  g.shadowBlur = 9 * g.canvas.width / TASSELLO / 2;
  g.fillStyle = '#4a4440';
  for (const b of t.edifici) { g.beginPath(); traccia(g, b.anelli[0], true); g.fill(); }
});
// la luce dei lampioni sul selciato
const luciDi = (t, sue) => dipinto(t, TOCCO ? 384 : 512, g => {
  g.fillStyle = '#000';
  g.fillRect(t.i * TASSELLO, t.j * TASSELLO, TASSELLO, TASSELLO);
  g.globalCompositeOperation = 'lighter';
  for (const s of sue) {
    if (s.type > 4) continue;
    g.strokeStyle = s.type <= 2 ? '#3a2008' : '#2a1705';
    g.lineWidth = s.w * 0.9;
    g.beginPath(); traccia(g, s.p); g.stroke();
  }
});

const uvDi = (t, x, z) => [x / TASSELLO - t.i, 1 - (z / TASSELLO - t.j)];
const maglia = (posizioni, uv, indici) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(posizioni, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (indici) g.setIndex(indici);
  g.computeVertexNormals();
  return g;
};
// La maschera del terreno: rosso = lì va la foto aerea (solo sul verde e sui campi: mai su strade,
// marciapiedi, piazze e zone pedonali, nemmeno dall'alto), verde = distanza
// in metri dal bordo della carreggiata (da -2 dentro a +2 fuori). Una distanza si interpola diritta:
// il bordo resta netto e senza onde anche con un punto ogni 60 cm
function mascheraDi(t, sue) {
  const x0 = t.i * TASSELLO, z0 = t.j * TASSELLO, lato = TOCCO ? 768 : 1024, passo = TASSELLO / lato;
  const m = dipinto(t, lato, g => {
    g.fillStyle = '#000';
    g.fillRect(x0, z0, TASSELLO, TASSELLO);
    poligoni(g, t.areas.field ?? [], '#f00');
    poligoni(g, t.areas.green, '#f00');
    poligoni(g, t.areas.pitch, '#f00');
    poligoni(g, t.areas.paved, '#000');
    poligoni(g, t.areas.water, '#000');
    g.fillStyle = '#000';
    for (const z of sottoPortico()) { g.beginPath(); traccia(g, z, true); g.fill(); }
    g.strokeStyle = '#000';
    for (const s of sue) if (s.type > 3) { g.lineWidth = s.w; g.beginPath(); traccia(g, s.p); g.stroke(); }
    for (const [w, p] of t.water) { g.lineWidth = w / 10; g.beginPath(); traccia(g, coppie(p)); g.stroke(); }
  });
  const bordo = new Float32Array(lato * lato).fill(2);
  for (const s of sue) if (s.type <= 3) for (let k = 1; k < s.p.length; k++) {
    const [ax, az] = s.p[k - 1], [bx, bz] = s.p[k], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, r = s.w / 2 + 2;
    const da = v => Math.max(0, Math.floor(v / passo)), fino = v => Math.min(lato - 1, Math.ceil(v / passo));
    for (let j = da(Math.min(az, bz) - r - z0); j <= fino(Math.max(az, bz) + r - z0); j++)
      for (let i = da(Math.min(ax, bx) - r - x0); i <= fino(Math.max(ax, bx) + r - x0); i++) {
        const x = x0 + (i + 0.5) * passo - ax, z = z0 + (j + 0.5) * passo - az;
        const u = Math.max(0, Math.min(1, (x * dx + z * dz) / l2));
        const d = Math.hypot(x - dx * u, z - dz * u) - s.w / 2;
        if (d < bordo[j * lato + i]) bordo[j * lato + i] = d;
      }
  }
  for (const z of SLARGHI) {
    const xs = z.map(p => p[0]), zs = z.map(p => p[1]);
    for (let j = Math.max(0, Math.floor((Math.min(...zs) - z0) / passo)); j < Math.min(lato, (Math.max(...zs) - z0) / passo); j++)
      for (let i = Math.max(0, Math.floor((Math.min(...xs) - x0) / passo)); i < Math.min(lato, (Math.max(...xs) - x0) / passo); i++) {
        const x = x0 + (i + 0.5) * passo, y = z0 + (j + 0.5) * passo;
        let dentroZ = false, vicino = 2;
        for (let a = 0, b = z.length - 1; a < z.length; b = a++) {
          const [ax, az] = z[a], [bx, bz] = z[b], dx = bx - ax, dz = bz - az;
          if ((az > y) !== (bz > y) && x < dx * (y - az) / dz + ax) dentroZ = !dentroZ;
          const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - az) * dz) / (dx * dx + dz * dz || 1)));
          vicino = Math.min(vicino, Math.hypot(x - ax - dx * u, y - az - dz * u));
        }
        // la distanza dal contorno, col segno: si interpola diritta, senza scalette
        if (dentroZ) bordo[j * lato + i] = Math.max(bordo[j * lato + i], vicino);
      }
  }
  const g = m.image.getContext('2d'), punti = g.getImageData(0, 0, lato, lato);
  for (let k = 0; k < bordo.length; k++) {
    punti.data[4 * k + 1] = Math.max(0, Math.min(255, Math.round(128 + bordo[k] * 63)));
    if (bordo[k] < 0) punti.data[4 * k] = 0;
  }
  g.putImageData(punti, 0, 0);
  m.colorSpace = THREE.NoColorSpace;
  return m;
}
// Il terreno: da vicino materiali puliti (asfalto, cordolo, lastre di pietra), da lontano e dall'alto
// la foto aerea, che da terra è solo una macchia sfocata con le ombre e le auto stampate dentro
function vestiTerra(material, maschera) {
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, orto?.uniforms, { maschera: { value: maschera } });
    s.vertexShader = 'varying vec2 vPiano;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPiano = position.xz;');
    s.fragmentShader = `varying vec2 vPiano;
      uniform sampler2D maschera;
      float grana(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        #define CASO(q) fract(sin(dot(mod(q, 289.0), vec2(127.1, 311.7))) * 43758.5453)
        return mix(mix(CASO(i), CASO(i + vec2(1, 0)), f.x), mix(CASO(i + vec2(0, 1)), CASO(i + vec2(1, 1)), f.x), f.y);
      }
      ` + (orto ? ortoGLSL(orto) : '') + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        float lontano = length(vViewPosition);
        vec4 m = texture2D(maschera, vMapUv);
        float vicino = 1.0 - smoothstep(60.0, 150.0, lontano);
        float sd = (m.g * 255.0 - 128.0) / 63.0;      // metri dal bordo della carreggiata
        float w = max(fwidth(sd), 0.02);
        float strada = 1.0 - smoothstep(-w, w, sd);
        float verde = step(diffuseColor.r * 1.15, diffuseColor.g);
        float acqua = step(diffuseColor.r * 1.8, diffuseColor.b);
        vec3 c = diffuseColor.rgb;
        // le righe di mezzeria restano: sono chiare e ben dentro la carreggiata
        float riga = (1.0 - step(-1.5, sd)) * step(0.16, c.g);
        c = mix(c, vec3(0.092, 0.092, 0.105), strada * vicino * (1.0 - riga));
        float marciapiede = (1.0 - strada) * (1.0 - smoothstep(1.2, 1.4, sd)) * (1.0 - acqua);
        c = mix(c, vec3(0.34, 0.31, 0.27), marciapiede * vicino);
        // lastre di pietra, sfalsate, dove si cammina
        vec2 q = vPiano / vec2(0.9, 0.6);
        q.x += 0.5 * mod(floor(q.y), 2.0);
        vec2 fq = fwidth(q), g = min(fract(q), 1.0 - fract(q));
        float fuga = max(1.0 - smoothstep(0.02, 0.02 + fq.x, g.x), 1.0 - smoothstep(0.03, 0.03 + fq.y, g.y));
        float sabbia = step(0.3, diffuseColor.g) * step(diffuseColor.b * 1.4, diffuseColor.r);      // in spiaggia niente lastre
        float presso = (1.0 - smoothstep(14.0, 40.0, lontano)) * (1.0 - strada) * (1.0 - verde) * (1.0 - acqua) * (1.0 - sabbia);
        c *= 1.0 - 0.22 * fuga * presso;
        c *= 1.0 + presso * 0.16 * (grana(floor(q) * 7.3) - 0.5);
        // il cordolo, di pietra chiara, dove finisce la carreggiata
        float cordolo = (1.0 - smoothstep(0.13, 0.13 + w, abs(sd - 0.12))) * vicino * (1.0 - acqua);
        c = mix(c, vec3(0.5, 0.47, 0.42), cordolo);
        // grana fine, perché da vicino non sembri cartoncino
        c *= 1.0 + vicino * (1.0 - acqua) * (0.22 * (grana(vPiano * 11.0) - 0.5) + 0.18 * (grana(vPiano * 1.3) - 0.5));
        diffuseColor.rgb = c;
        ${orto ? 'vec4 o = ortoSample(vPiano); diffuseColor.rgb = mix(diffuseColor.rgb, o.rgb, o.a * m.r * (1.0 - vicino));' : ''}
      }`);
  };
  material.customProgramCacheKey = () => orto ? 'terra-orto' : 'terra';
}

// sotto un sottopasso il terreno disegnato si abbassa: le celle toccate dallo scavo si dividono
function scaviDi(t) {
  const x0 = t.i * TASSELLO, z0 = t.j * TASSELLO;
  if (!city.piani?.nel(x0 - PASSO, z0 - PASSO, x0 + TASSELLO + PASSO, z0 + TASSELLO + PASSO).some(o => o.sotto)) return null;
  for (let j = 0; j < CELLE; j++) for (let i = 0; i < CELLE; i++) {
    if (t.fitte.has(j * CELLE + i)) continue;
    const punti = Array.from({ length: (FITTO + 1) ** 2 }, (_, k) => [x0 + (i + (k % (FITTO + 1)) / FITTO) * PASSO, z0 + (j + Math.floor(k / (FITTO + 1)) / FITTO) * PASSO]);
    if (punti.some(p => city.piani.scavo(...p) > 0.02)) t.fitte.set(j * CELLE + i, Float32Array.from(punti, p => grosso(t, ...p)));
  }
  return city.piani.scavo;
}
function suoloDi(t) {
  const pos = [], uv = [], idx = [], n = CELLE + 1, scavo = scaviDi(t);
  const punto = (gi, gj, y) => { const x = (t.i * CELLE + gi) * PASSO, z = (t.j * CELLE + gj) * PASSO; pos.push(x, mare ? mare.disegnato(x, z, y) : y - (scavo?.(x, z) ?? 0), z); uv.push(...uvDi(t, x, z)); };
  for (let j = 0; j <= CELLE; j++) for (let i = 0; i <= CELLE; i++) punto(i, j, t.quote[j * n + i]);
  for (let j = 0; j < CELLE; j++) for (let i = 0; i < CELLE; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1, h = t.fitte.get(j * CELLE + i);
    if (!h) { idx.push(a, c, b, b, c, d); continue; }
    const primo = pos.length / 3;
    for (let v = 0; v <= FITTO; v++) for (let u = 0; u <= FITTO; u++) punto(i + u / FITTO, j + v / FITTO, h[v * (FITTO + 1) + u]);
    for (let v = 0; v < FITTO; v++) for (let u = 0; u < FITTO; u++) {
      const e = primo + v * (FITTO + 1) + u, f = e + FITTO + 1;
      idx.push(e, f, e + 1, e + 1, f, f + 1);
    }
  }
  return maglia(pos, uv, idx);
}

// Fra un tassello disegnato e uno non ancora caricato il terreno della carta sta a un'altra quota e si
// vedrebbe il vuoto: lungo quel lato si chiude con una scarpata, dal bordo del tassello fino alla carta
const scarpata = new THREE.MeshLambertMaterial({ color: '#6f7355', side: THREE.DoubleSide });
const LATI = [[-1, 0], [1, 0], [0, -1], [0, 1]];
function orlo(t, [di, dj]) {
  const pos = [], idx = [];
  for (let k = 0; k <= CELLE; k++) {
    const gi = di ? (di < 0 ? 0 : CELLE) : k, gj = dj ? (dj < 0 ? 0 : CELLE) : k;
    const x = (t.i * CELLE + gi) * PASSO, z = (t.j * CELLE + gj) * PASSO, y = t.quote[gj * (CELLE + 1) + gi];
    const carta = mare && friuli.sulMare(x, z) ? y : friuli.quota(x, z);
    pos.push(x, y, z, x, carta, z);
    if (k) { const a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  return new THREE.Mesh(maglia(pos, null, idx), scarpata);
}
function orli() {
  if (!friuli) return;
  for (const t of pronti.values()) {
    if (!t.gruppo) continue;
    t.orli ||= [];
    LATI.forEach(([di, dj], n) => {
      const vicino = chiave(t.i + di, t.j + dj), serve = esistono.has(vicino) && !pronti.get(vicino)?.gruppo;
      if (serve && !t.orli[n]) t.gruppo.add(t.orli[n] = orlo(t, [di, dj]));
      if (t.orli[n]) t.orli[n].visible = serve;
    });
  }
}

// le pedane: il piano ha lo stesso selciato dipinto, le alzate sono di pietra chiara
// le strisce: barre da mezzo metro nel senso della strada, una al metro lungo il percorso a piedi, solo
// dove quel percorso è sulla carreggiata
const vernice = new THREE.MeshLambertMaterial({ color: '#cfccc2', polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
vernice.userData.suolo = true;
let barre = null;                     // [x, z, ux, uz] di ogni barra, divise per tassello
function barreDi(nome) {
  if (!barre) {
    barre = new Map();
    for (const linea of attraversamenti) {
      // il percorso a piedi spesso finisce prima del ciglio (le larghezze sono quelle della Regione):
      // lo si prolunga di qualche metro, e le barre si mettono solo dove c'è carreggiata
      const p = coppie(linea), oltre = (a, b) => {
        const l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
        return [a[0] + (a[0] - b[0]) / l * 4, a[1] + (a[1] - b[1]) / l * 4];
      };
      p.unshift(oltre(p[0], p[1]));
      p.push(oltre(p.at(-1), p.at(-2)));
      let resto = 0.5;
      for (let i = 1; i < p.length; i++) {
        const [ax, az] = p[i - 1], [bx, bz] = p[i], l = Math.hypot(bx - ax, bz - az);
        for (; resto < l; resto += 1) {
          const x = ax + (bx - ax) * resto / l, z = az + (bz - az) * resto / l;
          if (!sullaCarreggiata(x, z, -0.2)) continue;
          const k = chiave(Math.floor(x / TASSELLO), Math.floor(z / TASSELLO));
          if (!barre.has(k)) barre.set(k, []);
          barre.get(k).push([x, z, (bx - ax) / l, (bz - az) / l]);
        }
        resto -= l;
      }
    }
  }
  return barre.get(nome) ?? [];
}
function disegnaStrisce(t, gruppo) {
  const pos = [], idx = [];
  for (const [x, z, ux, uz] of barreDi(t.nome)) {
    const primo = pos.length / 3;
    for (let k = 0; k <= 2; k++)                      // lunga 2,6 m, in due pezzi per seguire il terreno
      for (const lato of [-0.25, 0.25]) {
        const lungo = (k - 1) * 1.3, px = x - uz * lungo + ux * lato, pz = z + ux * lungo + uz * lato;
        pos.push(px, suolo(px, pz) + 0.025, pz);
      }
    for (const a of [primo, primo + 2]) idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
  }
  if (idx.length) gruppo.add(new THREE.Mesh(maglia(pos, null, idx), vernice));
}

const pietra = new THREE.MeshLambertMaterial({ color: '#ddd6c6' });
const alzate = new THREE.MeshLambertMaterial({ color: '#8f887c', side: THREE.DoubleSide });
function disegnaPedane(t, terra, gruppo) {
  for (const livelli of t.pedane) {
    let sotto = 0;
    for (const { a, alto } of livelli) {
      const pos = [], uv = [], lati = [];
      const vertice = ([x, z]) => { pos.push(x, terreno(x, z) + alto, z); uv.push(...uvDi(t, x, z)); };
      // triangoli spezzati finché sono piccoli, per seguire il terreno
      const spezza = (p, q, r, n) => {
        const m = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2];
        if (n) { const pq = m(p, q), qr = m(q, r), rp = m(r, p); for (const k of [[p, pq, rp], [pq, q, qr], [rp, qr, r], [pq, qr, rp]]) spezza(...k, n - 1); return; }
        const su = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) < 0;
        for (const v of su ? [p, q, r] : [p, r, q]) vertice(v);
      };
      const piatti = a.map(p => new THREE.Vector2(...p));
      for (const k of THREE.ShapeUtils.triangulateShape(piatti, [])) spezza(...k.map(i => a[i]), 4);
      a.forEach((p, i) => {
        const q = a[(i + 1) % a.length], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3);
        for (let k = 0; k < n; k++) {
          const [u, v] = [k, k + 1].map(j => [p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n]);
          const y = w => terreno(...w) + sotto, Y = w => terreno(...w) + alto;
          lati.push(u[0], y(u), u[1], v[0], y(v), v[1], u[0], Y(u), u[1], u[0], Y(u), u[1], v[0], y(v), v[1], v[0], Y(v), v[1]);
        }
      });
      // i due gradini sono di pietra chiara, il ripiano ha il selciato
      const ripiano = alto > ALZATA - 0.01;
      gruppo.add(new THREE.Mesh(maglia(pos, ripiano && uv), ripiano ? terra : pietra), new THREE.Mesh(maglia(lati), alzate));
      sotto = alto;
    }
  }
}

// il terreno di tutta la città visto da lontano, sotto i tasselli: niente vuoto all'orizzonte
const sfondo = new THREE.Mesh(
  (() => {
    const L = LONTANO, pos = [], idx = [];
    for (let j = 0; j < L.nz; j++) for (let i = 0; i < L.nx; i++) {
      const x = L.x0 + i * L.passo, z = L.z0 + j * L.passo;
      pos.push(x, mare?.lontano(x, z, quoteLontane[j * L.nx + i]) ?? monumenti?.fondo?.(x, z, quoteLontane[j * L.nx + i] - 2.5) ?? quoteLontane[j * L.nx + i] - 2.5, z);
    }
    for (let j = 0; j < L.nz - 1; j++) for (let i = 0; i < L.nx - 1; i++) { const a = j * L.nx + i, c = a + L.nx; idx.push(a, c, a + 1, a + 1, c, c + 1); }
    return maglia(pos, null, idx);
  })(),
  new THREE.MeshLambertMaterial({ color: '#6d6a60' }));
// A maglie di 52 m, sul colle del Castello e dove il suolo è ripido sbucava sopra quello vero in grandi
// macchie grigie: dove un tassello è disegnato lo sfondo non si disegna (tools/prova_sfondo.mjs)
const LATO_COPERTI = 64;
const coperti = new THREE.DataTexture(new Uint8Array(LATO_COPERTI * LATO_COPERTI * 4), LATO_COPERTI, LATO_COPERTI);
function copre(t, si) {
  coperti.image.data[4 * ((t.j + LATO_COPERTI / 2) * LATO_COPERTI + t.i + LATO_COPERTI / 2)] = si ? 255 : 0;
  coperti.needsUpdate = true;
}
sfondo.material.onBeforeCompile = s => {
  s.uniforms.coperti = { value: coperti };
  s.vertexShader = 'varying vec2 vLontano;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLontano = position.xz;');
  s.fragmentShader = 'varying vec2 vLontano;\nuniform sampler2D coperti;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
    if (texture2D(coperti, (floor(vLontano / ${TASSELLO.toFixed(1)}) + ${(LATO_COPERTI / 2 + 0.5).toFixed(1)}) / ${LATO_COPERTI.toFixed(1)}).r > 0.5) discard;`);
};
sfondo.name = 'sfondo';
scene.add(sfondo);
// la carta del Friuli prende il posto dello sfondo
let campi = null;                        // campi, alberi e case fra le città (js/prova-campagna.js)
const disegnoFriuli = friuli?.monta({ scene, coperti, TASSELLO, mare: !!mare });
if (disegnoFriuli) {
  campi = campagna({ partenza: CITTA, scene, buca: disegnoFriuli.buca, telefono: TOCCO, quota: (x, z) => lontane?.quota(x, z) ?? friuli.quota(x, z) });
  disegnoFriuli.senzaCase(campi.copre);
  lontane = cittaLontane({ campi: () => campi, partenza: CITTA, base: friuli.livello, scene, friuli, tratti, telefono: TOCCO, quota: () => city.quota, cambiate: () => { campi?.riposa(); cambiati(); }, intonaco: () => intonaco, suStrada: (x, z) => !!sullaStrada(x, z, 0), traffico: vie => giro?.vie(vie),
    esiste: (x, z) => !fuoriCitta(x, z) });
  sfondo.visible = false;
  volta.renderOrder = -1;              // sta a 4,5 km: il rilievo più lontano le va disegnato sopra
}

// ---- le case: le finestre le calcola la scheda grafica, da lontano sfumano
const intonaco = new THREE.MeshLambertMaterial({ vertexColors: true });
intonaco.onBeforeCompile = s => {
  if (orto) {                       // i tetti (le facce rivolte in su) prendono il colore dalla foto
    Object.assign(s.uniforms, orto.uniforms);
    s.vertexShader = 'varying vec3 vTetto;\n' + s.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vTetto = vec3(position.xz, normal.y);');
    s.fragmentShader = 'varying vec3 vTetto;\n' + ortoGLSL(orto) + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (vTetto.z > 0.25) { vec4 o = ortoSample(vTetto.xy); diffuseColor.rgb = mix(diffuseColor.rgb, o.rgb, o.a); }`);
  }
  s.uniforms.acceso = acceso;
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 muro;\nvarying vec3 vMuro;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMuro = muro;');
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float acceso;\nvarying vec3 vMuro;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 lume = vec3(0.0);
      float specchia = 0.0;
      if (vMuro.y >= 0.0) {
        vec2 c = vMuro.xy, f = fract(c), n = floor(c);
        vec2 passo = fwidth(c);
        // in vMuro.z: il numero della casa e, in migliaia, quanti piani ha questo muro (0 = senza fregi)
        float zeta = floor(vMuro.z + 0.5), casa = mod(zeta, 1000.0), piani = floor(zeta / 1000.0);
        float stile = fract(sin(casa * 91.73 + 3.1) * 4375.85), stile2 = fract(sin(casa * 47.11 + 1.7) * 2531.37);
        float caso = fract(sin(dot(n + casa * vec2(1.7, 3.1), vec2(12.9898, 78.233))) * 4375.85);
        float piano0 = 1.0 - step(1.0, c.y);
        // ogni casa ha le sue finestre: più strette o più larghe, più alte o più basse
        float largo = 0.17 + 0.07 * stile;
        vec2 lo = mix(vec2(0.5 - largo, 0.2 + 0.1 * stile2), vec2(0.18, 0.0), piano0), hi = mix(vec2(0.5 + largo, 0.76 + 0.08 * stile), vec2(0.82, 0.72), piano0);
        vec2 dentro = smoothstep(lo - passo, lo + passo, f) * (1.0 - smoothstep(hi - passo, hi + passo, f));
        float lontano = clamp(max(passo.x, passo.y) * 1.8 - 0.35, 0.0, 1.0);
        float vetro = mix(dentro.x * dentro.y, 0.22, lontano);
        float cornice = (1.0 - lontano) * smoothstep(lo.x - 0.07 - passo.x, lo.x - 0.07 + passo.x, f.x) * (1.0 - smoothstep(hi.x + 0.07 - passo.x, hi.x + 0.07 + passo.x, f.x))
          * smoothstep(lo.y - 0.07, lo.y - 0.04, f.y) * (1.0 - smoothstep(hi.y + 0.05, hi.y + 0.08, f.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + 0.04, max(0.0, cornice - vetro) * 0.55);
        diffuseColor.rgb *= 1.0 - 0.22 * piano0;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.055, 0.095), vetro * 0.92);
        specchia = vetro;
        if (piani > 0.5) {
          float netto = 1.0 - lontano;
          // persiane, sopra il piano terra di poco più di metà delle case; qualcuna è chiusa
          if (stile2 < 0.58) {
            vec3 legnoP = stile < 0.4 ? vec3(0.035, 0.09, 0.055) : stile < 0.75 ? vec3(0.115, 0.052, 0.026) : vec3(0.2, 0.2, 0.18);
            float alta = smoothstep(lo.y - passo.y, lo.y + passo.y, f.y) * (1.0 - smoothstep(hi.y - passo.y, hi.y + passo.y, f.y));
            float ante = (smoothstep(lo.x - largo - passo.x, lo.x - largo + passo.x, f.x) * (1.0 - smoothstep(lo.x - passo.x, lo.x + passo.x, f.x))
              + smoothstep(hi.x - passo.x, hi.x + passo.x, f.x) * (1.0 - smoothstep(hi.x + largo - passo.x, hi.x + largo + passo.x, f.x)));
            float chiusa = step(0.84, fract(caso * 13.0));
            float persiana = (1.0 - piano0) * netto * alta * clamp(ante + chiusa * dentro.x, 0.0, 1.0);
            float stecche = 0.8 + 0.2 * mix(step(0.5, fract(f.y * 22.0)), 0.5, clamp(passo.y * 30.0, 0.0, 1.0));
            diffuseColor.rgb = mix(diffuseColor.rgb, legnoP * stecche, persiana);
            specchia *= 1.0 - (1.0 - piano0) * chiusa * netto;
          }
          // il marcapiano sopra il piano terra e il cornicione con la sua ombra sotto la gronda
          float marca = step(1.5, piani) * netto * (1.0 - smoothstep(0.018, 0.018 + passo.y, abs(c.y - 1.0)));
          float cima = smoothstep(piani - 0.07 - passo.y, piani - 0.07 + passo.y, c.y);
          float ombra = smoothstep(piani - 0.17, piani - 0.07, c.y) * (1.0 - cima);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + 0.06, max(marca, cima * (1.0 - vetro)) * 0.8);
          diffuseColor.rgb *= 1.0 - 0.28 * ombra;
        }
        float quota = mix(0.14, 0.42, piano0);
        float on = mix(step(1.0 - quota, caso), quota, lontano);
        // il telaio sulle finestre accese: montanti, traversa e bordo, e più luce in alto
        vec2 v = clamp((f - lo) / (hi - lo), 0.0, 1.0);
        float ante = mix(2.0, 3.0, piano0), traversa = mix(0.62, 0.74, piano0);
        float legno = max(step(abs(fract(v.x * ante + 0.5) - 0.5), 0.05), step(abs(v.y - traversa), 0.025));
        legno = max(legno, max(step(abs(v.x - 0.5), 0.5) * step(0.455, abs(v.x - 0.5)), step(0.46, abs(v.y - 0.5))));
        float telaio = mix((1.0 - 0.85 * legno) * (0.55 + 0.55 * v.y), 0.75, clamp(max(passo.x, passo.y) * 12.0 - 0.3, 0.0, 1.0));
        lume = acceso * vetro * on * telaio * mix(vec3(1.0, 0.62, 0.25), vec3(1.0, 0.85, 0.55), fract(caso * 7.0)) * 1.1;
        diffuseColor.rgb *= 0.86 + 0.14 * smoothstep(0.0, 1.6, c.y);
      }`)
    // di giorno i vetri specchiano il cielo (il colore dell'aria segue il meteo), di più guardati di sbieco
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (specchia > 0.0) {
        #ifdef USE_FOG
          vec3 aria = fogColor;
        #else
          vec3 aria = vec3(0.6, 0.7, 0.8);
        #endif
        vec3 verso = normalize(vViewPosition), faccia = normalize(vNormal);
        float su = inverseTransformDirection(reflect(-verso, faccia), viewMatrix).y;
        vec3 riflesso = mix(aria * 0.3, aria * vec3(0.72, 0.88, 1.08), smoothstep(-0.08, 0.3, su));
        float sbieco = 0.18 + 0.82 * pow(1.0 - clamp(dot(faccia, verso), 0.0, 1.0), 3.0);
        lume += riflesso * sbieco * specchia * (1.0 - acceso) * 0.7;
      }
      totalEmissiveRadiance += lume;`);
};

// Tetti veri dal rilievo LiDAR (js/tetti.js, dati di tools/build_tetti.py): per ora c'è il centro di Udine.
// Ogni voce è legata a un vertice della pianta
const vociTetti = CITTA !== 'udine' ? [] : await fetch('data/tetti/udine/indice.json').then(r => r.json())
  .then(i => Promise.all([...i.tasselli, ...i.grandi ? ['grandi'] : []].map(n => fetch(`data/tetti/udine/${n}.json`).then(r => r.json()))))
  .then(f => f.flatMap(d => Object.values(d)).filter(v => v.p)).catch(() => []);
function tettoVero(b) {
  if (b.e.o || b.e.v || b.e.k === 1) return null;
  const a = b.anelli[0];
  const v = vociTetti.find(v => a.some(q => Math.abs(q[0] - v.p[0] / 10) < 1.2 && Math.abs(q[1] - v.p[1] / 10) < 1.2));
  return v ? forma(v) : null;
}

// un balcone: la soletta di pietra e la ringhiera di ferro. (x, z) sul muro, (ux, uz) lungo il muro, (nx, nz) in fuori
const FERRO = rgb('#33373d'), PASSI = TOCCO ? [-0.4, 0, 0.4] : [-0.75, -0.45, -0.15, 0.15, 0.45, 0.75];     // sul telefono meno ferri
function balcone(vertice, x, z, y, ux, uz, nx, nz) {
  const P = (a, f, h) => [x + ux * a + nx * f, y + h, z + uz * a + nz * f];
  // un quadrato visto da tutt'e due le parti; la normale non punta mai in alto, sennò prende la foto dei tetti
  const quadro = (A, B, C, D, mx, my, mz, c) => {
    for (const v of [A, B, C, C, B, D]) vertice(...v, mx, my, mz, c, 0, -1);
    for (const v of [A, C, B, B, C, D]) vertice(...v, -mx, -my, -mz, c, 0, -1);
  };
  const L = 0.8, F = 0.6;
  quadro(P(-L, 0, 0), P(L, 0, 0), P(-L, F, 0), P(L, F, 0), nx * 0.97, 0.22, nz * 0.97, PIETRA);            // il piano
  quadro(P(-L, F, -0.14), P(L, F, -0.14), P(-L, F, 0), P(L, F, 0), nx, 0, nz, PIETRA);                      // la fronte
  quadro(P(-L, F, 0.92), P(L, F, 0.92), P(-L, F, 1), P(L, F, 1), nx, 0, nz, FERRO);                         // il corrimano
  for (const a of PASSI) quadro(P(a - 0.015, F, 0), P(a + 0.015, F, 0), P(a - 0.015, F, 0.92), P(a + 0.015, F, 0.92), nx, 0, nz, FERRO);
  for (const a of [-L, L]) {
    quadro(P(a, 0, -0.14), P(a, F, -0.14), P(a, 0, 0), P(a, F, 0), ux, 0, uz, PIETRA);
    quadro(P(a, 0, 0.92), P(a, F, 0.92), P(a, 0, 1), P(a, F, 1), ux, 0, uz, FERRO);
    quadro(P(a, F - 0.03, 0), P(a, F, 0), P(a, F - 0.03, 0.92), P(a, F, 0.92), ux, 0, uz, FERRO);
  }
}

function caseDi(t) {
  const zone = new Map(), seme = (t.i * 977 + t.j * 131) % 997;
  t.edifici.forEach((b, k0) => {
    const n = k0 + Math.abs(seme) * 13;
    b.h = altezza(b);
    const k = `${Math.floor(b.box[0] / 325)},${Math.floor(b.box[1] / 325)}`;
    let z = zone.get(k);
    if (!z) zone.set(k, z = { pos: [], nor: [], col: [], muro: [] });
    const tinta = caso(n), tipo = b.e.k;
    const parete = tipo === 1 ? PIETRA : tipo === 2 ? CAPANNONE : MURI[Math.floor(tinta * MURI.length)];
    const copertura = tipo === 2 || b.e.s === 0 ? (tipo === 2 ? LAMIERA : PIANO) : TETTI[Math.floor(caso(n, 9) * TETTI.length)];
    const vero = tettoVero(b), alta = vero ? null : gronda(b);
    let cima = b.suolo + (alta ?? 0);
    const vertice = (x, y, zz, nx, ny, nz, c, u, v, fregi = 0) => {
      z.pos.push(x, y, zz); z.nor.push(nx, ny, nz); z.col.push(c.r, c.g, c.b); z.muro.push(u, v, n % 997 + 1000 * fregi);
    };
    // le tettoie (OpenStreetMap: building=roof) sono una copertura su pali, senza muri
    if (b.e.o) for (const [x, zz] of b.anelli[0].filter((_, i, a) => a.length < 9 || i % Math.ceil(a.length / 8) === 0))
      for (const [nx, nz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const ax = x + (nx - nz) * 0.08, az = zz + (nz + nx) * 0.08, cx = x + (nx + nz) * 0.08, cz = zz + (nz - nx) * 0.08;
        for (const [px, y, pz] of [[cx, b.sotto, cz], [cx, cima, cz], [ax, b.sotto, az], [ax, b.sotto, az], [cx, cima, cz], [ax, cima, az]]) vertice(px, y, pz, nx, 0, nz, PIETRA, 0, -1);
      }
    else b.anelli.forEach((a, buco) => {
      let area = 0;
      for (let i = 0; i < a.length; i++) { const p = a[i], q = a[(i + 1) % a.length]; area += p[0] * q[1] - q[0] * p[1]; }
      const verso = (area > 0) === !buco ? 1 : -1;
      const lati = a.flatMap((p, i) => {
        let q = a[(i + 1) % a.length];
        if (verso < 0) [p, q] = [q, p];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (!vero || l < 0.05) return [[p, q]];
        // col tetto vero il lato si divide dove cambiano le falde: ogni tratto ha la sua gronda
        const loc = ([x, z]) => [x - vero.x, z - vero.z], nu = -(q[1] - p[1]) / l, nv = (q[0] - p[0]) / l;
        const punto = k => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
        return vero.profilo(loc(p), loc(q), nu, nv).map(([t0, t1, h0, h1]) => [punto(t0), punto(t1), h0, h1]);
      });
      for (const [p, q, h0, h1] of lati) {
        const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
        if (l < 0.05) continue;
        const nx = dz / l, nz = -dx / l;
        if (vero) {
          cima = b.suolo + Math.min(h0, h1);
          // sopra la gronda il muro segue la falda (timpani)
          if (Math.abs(h1 - h0) > 0.02) {
            const y0 = b.suolo + h0, y1 = b.suolo + h1;
            for (const [w, y] of [[p, cima], [p, y0], [q, cima], [q, cima], [p, y0], [q, y1]]) vertice(w[0], y, w[1], nx, 0, nz, parete, 0, -1);
          }
        }
        const alta = cima - b.suolo, piani = Math.max(1, Math.round(alta / (tipo === 1 ? 6 : 3.1)));
        const finestre = tipo === 2 || tipo === 3 || l < 2.2 ? 0 : Math.max(1, Math.round(l / (tipo === 1 ? 6 : 2.5)));
        // porte e finestre partono dal suolo che hanno davanti: dove lungo il lato il suolo cambia, ogni
        // campata ha la sua base, e sotto resta uno zoccolo di muro senza aperture
        const davanti = t => suolo(p[0] + dx * t + nx * 0.35, p[1] + dz * t + nz * 0.35);
        const quote = finestre ? Array.from({ length: finestre * 3 + 1 }, (_, k) => davanti(k / finestre / 3)) : [];
        const piatto = !finestre || Math.max(...quote) - Math.min(...quote) < 0.25;
        for (let k = 0; k < (piatto ? 1 : finestre); k++) {
          const t0 = piatto ? 0 : k / finestre, t1 = piatto ? 1 : (k + 1) / finestre;
          const a = [p[0] + dx * t0, p[1] + dz * t0], c = [p[0] + dx * t1, p[1] + dz * t1];
          const u0 = finestre * t0, u1 = finestre * t1;
          const base = finestre ? Math.max(...(piatto ? quote : quote.slice(k * 3, k * 3 + 4))) : b.suolo;
          const alto = (cima - base) / (alta / piani), su = finestre && alto >= 0.9 ? Math.max(1, Math.round(alto)) : -1;
          const giu = su > 0 ? (b.sotto - base) / Math.max(0.1, cima - base) * su : -1;
          const fregi = tipo === 1 || su < 0 ? 0 : su;
          const parte = (a, c, sotto, u0, u1, giu) => {
            vertice(a[0], sotto, a[1], nx, 0, nz, parete, u0, giu, fregi);
            vertice(a[0], cima, a[1], nx, 0, nz, parete, u0, su, fregi);
            vertice(c[0], sotto, c[1], nx, 0, nz, parete, u1, giu, fregi);
            vertice(c[0], sotto, c[1], nx, 0, nz, parete, u1, giu, fregi);
            vertice(a[0], cima, a[1], nx, 0, nz, parete, u0, su, fregi);
            vertice(c[0], cima, c[1], nx, 0, nz, parete, u1, su, fregi);
          };
          if (!b.e.v) { parte(a, c, b.sotto, u0, u1, giu); continue; }
          // passaggio coperto: dove passa la via il muro comincia sopra il varco (3,4 m)
          const n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 0.5));
          for (let j = 0; j < n; j++) {
            const a1 = [a[0] + (c[0] - a[0]) * j / n, a[1] + (c[1] - a[1]) * j / n], c1 = [a[0] + (c[0] - a[0]) * (j + 1) / n, a[1] + (c[1] - a[1]) * (j + 1) / n];
            const aperto = sullaStrada((a1[0] + c1[0]) / 2, (a1[1] + c1[1]) / 2, 0.2), sotto = aperto ? base + 3.4 : b.sotto;
            if (sotto >= cima) continue;
            const v0 = u0 + (u1 - u0) * j / n, v1 = u0 + (u1 - u0) * (j + 1) / n;
            parte(a1, c1, sotto, v0, v1, su > 0 ? (sotto - base) / Math.max(0.1, cima - base) * su : -1);
          }
        }
        // qualche casa ha i balconi, sui lati che danno su una via: davanti a una finestra, al primo piano
        // (e al secondo nelle case alte). Sono fregi come le finestre: non contano per gli urti
        if (tipo === 0 && finestre && piatto && !b.e.v && l > 5 && caso(n, 31) < 0.3 && sullaStrada(p[0] + dx / 2 + nx * 5, p[1] + dz / 2 + nz * 5, 3)) {
          const base = Math.max(...quote), su = Math.round((cima - base) / (alta / piani));
          if (su >= 2) for (let k = 1; k <= (su >= 4 && !TOCCO ? 2 : 1); k++)
            balcone(vertice, p[0] + dx * ((n % finestre) + 0.5) / finestre, p[1] + dz * ((n % finestre) + 0.5) / finestre, base + (cima - base) / su * k, dx / l, dz / l, nx, nz);
        }
      }
    });
    if (vero) {
      const anelli = b.anelli.map(a => a.map(([x, z]) => new THREE.Vector2(x - vero.x, z - vero.z)));
      const punti = anelli.flat();
      for (const tre of THREE.ShapeUtils.triangulateShape(anelli[0], anelli.slice(1)))
        vero.falde(tre.map(i => [punti[i].x, punti[i].y]), poli => {
          for (let i = 1; i + 1 < poli.length; i++) {
            let v = [poli[0], poli[i], poli[i + 1]].map(([u, h, w]) => [u + vero.x, b.suolo + h, w + vero.z]);
            const [A, B, C] = v;
            const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = C[0] - A[0], wy = C[1] - A[1], wz = C[2] - A[2];
            let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
            const l = Math.hypot(nx, ny, nz);
            if (!l) continue;
            nx /= l; ny /= l; nz /= l;
            if (ny < 0) { v = [A, C, B]; nx = -nx; ny = -ny; nz = -nz; }
            for (const [x, y, zz] of v) vertice(x, y, zz, nx, ny, nz, copertura, 0, -1);
          }
        });
      // i salti fra una falda e l'altra si chiudono
      for (const [p, q, a0, b0, a1, b1] of vero.gradini(anelli.map(a => a.map(v => [v.x, v.y])))) {
        const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l;
        for (const [w, h] of [[p, a0], [p, a1], [q, b0], [q, b0], [p, a1], [q, b1], [p, a0], [q, b0], [p, a1], [q, b0], [q, b1], [p, a1]])
          vertice(w[0] + vero.x, b.suolo + h, w[1] + vero.z, nx, 0, nz, parete, 0, -1);
      }
      return;
    }
    const t = b.e.t;
    for (let i = 0; i < t.length; i += 9) {
      let v = [0, 3, 6].map(k2 => [t[i + k2] / 10, cima + t[i + k2 + 1] / 10, t[i + k2 + 2] / 10]);
      const [A, B, C] = v;
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = C[0] - A[0], wy = C[1] - A[1], wz = C[2] - A[2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const l = Math.hypot(nx, ny, nz);
      if (!l) continue;
      nx /= l; ny /= l; nz /= l;
      if (ny < 0) { v = [A, C, B]; nx = -nx; ny = -ny; nz = -nz; }
      for (const [x, y, zz] of v) vertice(x, y, zz, nx, ny, nz, copertura, 0, -1);
    }
  });
  return [...zone.values()].map(z => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(z.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(z.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(z.col, 3));
    g.setAttribute('muro', new THREE.Float32BufferAttribute(z.muro, 3));
    return new THREE.Mesh(g, intonaco);
  });
}

// ---- alberi e lampioni
const tronco = new THREE.CylinderGeometry(0.12, 0.18, 2.6, 5);
const palo = new THREE.CylinderGeometry(0.06, 0.09, 4.4, 5), globo = new THREE.SphereGeometry(0.22, 8, 6);
const foglie = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), legno = new THREE.MeshLambertMaterial({ color: '#4a3a2e' });
const ferro = new THREE.MeshLambertMaterial({ color: '#2c2f35' }), vetroLampione = new THREE.MeshBasicMaterial({ color: '#ffcb7a', fog: false });
// La chioma: più ciuffi di foglie dal bordo frastagliato, chiari in cima e scuri sotto, non una palla.
// Lontano (oltre CHIOME_PIENE metri) ne basta uno da venti facce
function chiomaDi(ciuffi, fitto) {
  const pos = [], col = [], c = new THREE.Color();
  ciuffi.forEach(([x, y, z, r], k) => {
    const g = new THREE.IcosahedronGeometry(r, fitto), p = g.attributes.position;
    for (let i = 0; i < p.count; i += 3) {
      c.setHSL(0.235 + caso(i, k) * 0.03, 0.34, 0.2 + caso(i, k + 9) * 0.09 + (p.getY(i) + y) * 0.022);
      for (let j = 0; j < 3; j++) {
        const a = p.getX(i + j), b = p.getY(i + j), d = p.getZ(i + j);
        const n = 0.8 + caso(Math.round(a * 31 + k * 7), Math.round(b * 17 + d * 53)) * 0.38;   // lo stesso per lo stesso vertice
        pos.push(x + a * n, y + b * n, z + d * n);
        col.push(c.r, c.g, c.b);
      }
    }
    g.dispose();
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
const chioma = chiomaDi([[0, 0, 0, 1.75], [1.15, -0.5, 0.45, 1.2], [-1.05, -0.35, -0.55, 1.25], [0.15, 1.15, -0.25, 1.1]], 1);
const chiomaLontana = chiomaDi([[0, 0.1, 0, 2.2]], 0);
const CHIOME_PIENE = 170;
function copie(gruppo, geometria, materiale, posti, sistema) {
  if (!posti.length) return;
  const m = new THREE.InstancedMesh(geometria, materiale, posti.length), o = new THREE.Object3D();
  posti.forEach((p, i) => { sistema(o, p, i); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.computeBoundingSphere();
  gruppo.add(m);
  return m;
}
// dove andrebbero i lampioni di tutte le vie, già divisi per tassello
const postiLampioni = new Map();
for (const s of strade) {
  if (s.type > 4) continue;
  let resto = 8;
  for (let i = 1; i < s.p.length; i++) {
    const [ax, az] = s.p[i - 1], [bx, bz] = s.p[i], l = Math.hypot(bx - ax, bz - az);
    for (; resto < l; resto += 30) {
      const u = resto / l, lato = s.w / 2 + 0.6;
      const x = ax + (bx - ax) * u - (bz - az) / l * lato, z = az + (bz - az) * u + (bx - ax) / l * lato;
      const k = chiave(Math.floor(x / TASSELLO), Math.floor(z / TASSELLO));
      if (!postiLampioni.has(k)) postiLampioni.set(k, []);
      postiLampioni.get(k).push([x, z]);
    }
    resto -= l;
  }
}
function verdeELuci(t, gruppo) {
  // niente arredo in mezzo alla strada (tools/prova_arredo.mjs)
  const alberi = t.posti = coppie(t.trees.concat(t.chiome ?? [])).filter(p => !monumenti?.occupato(...p) && !sullaCarreggiata(...p) && !city.piani?.vicino(...p, 2));
  // a quarti di tassello: la chioma piena solo dove si è vicini
  const quarti = [[], [], [], []];
  for (const p of alberi) quarti[(p[0] >= (t.i + 0.5) * TASSELLO ? 1 : 0) + (p[1] >= (t.j + 0.5) * TASSELLO ? 2 : 0)].push(p);
  t.quarti = quarti.flatMap((posti, q) => {
    const m = copie(gruppo, chiomaLontana, foglie, posti, (o, [x, z]) => {
      const s = 0.7 + caso(Math.round(x * 7), Math.round(z * 7)) * 0.7;
      o.position.set(x, suolo(x, z) + 1.6 + 1.9 * s, z); o.scale.set(s, s * 1.15, s); o.rotation.set(0, caso(Math.round(x), Math.round(z)) * 6, 0);
    });
    return m ? [{ m, x: (t.i + 0.25 + 0.5 * (q & 1)) * TASSELLO, z: (t.j + 0.25 + 0.5 * (q >> 1)) * TASSELLO }] : [];
  });
  // per le ombre (js/prova-effetti.js) gli alberi del tassello si leggono come fossero un gruppo solo
  const tutte = t.quarti.map(q => q.m);
  t.alberi = { count: alberi.length, getMatrixAt(i, dove) { for (const m of tutte) { if (i < m.count) return m.getMatrixAt(i, dove); i -= m.count; } } };
  copie(gruppo, tronco, legno, alberi, (o, [x, z]) => { o.scale.set(1, 1, 1); o.rotation.set(0, 0, 0); o.position.set(x, suolo(x, z) + 1.3, z); });
  // i lampioni messi da noi (i dati non li hanno) stanno solo sul bordo: accanto a una carreggiata o
  // a un muro, mai in mezzo a una strada o a una piazza
  const lampioni = (postiLampioni.get(t.nome) ?? []).filter(([x, z]) => {
    let muro = Infinity;
    for (const w of muri.near(x, z, 1.6)) muro = Math.min(muro, segmentDistance(x, z, ...w).d);
    return muro > 0.45 && !sullaCarreggiata(x, z, 0.4) && (muro < 1.5 || sullaCarreggiata(x, z, 1)) && !monumenti?.occupato(x, z) && !city.piani?.vicino(x, z, 1);
  });
  t.lampioni = lampioni;
  copie(gruppo, palo, ferro, lampioni, (o, [x, z]) => o.position.set(x, suolo(x, z) + 2.2, z));
  copie(gruppo, globo, vetroLampione, lampioni, (o, [x, z]) => o.position.set(x, suolo(x, z) + 4.55, z));
}

// ---- i tasselli: si caricano quelli attorno a chi guida e si buttano quelli lontani
let fx = null;                        // la luce e gli effetti del gioco, quando ci sono
const dati = new Map();                // nome → promessa dei dati (le case sotto un monumento già tolte)
function scarica(nome) {
  if (!dati.has(nome))
    dati.set(nome, Promise.all([leggiDati(nome), conChiome.has(nome) ? leggiDati(`chiome/${nome}`).catch(() => []) : []]).then(([d, chiome]) => {
      const [i, j] = nome.split('_').map(Number);
      return { ...d, chiome, nome, i, j, case: d.buildings.filter(e => !monumenti?.coperto(coppie(e.r[0]))) };
    }).catch(e => { dati.delete(nome); throw e; }));
  return dati.get(nome);
}
// prepara e disegna un tassello, un pezzo per volta per non fermare il disegno
// in laguna ci sono tasselli senza case: add() senza niente è un errore
const aggiungi = (gruppo, cose) => { if (cose.length) gruppo.add(...cose); };
function* monta(d) {
  const t = { ...d, quote: Float32Array.from(d.quote, v => v / 10) };
  t.pedane = pedaneDi(d.pedane);
  yield* adatta(t);
  raccorda(t);
  mare?.tassello(t, { PASSO, CELLE, FITTO, grosso });
  pronti.set(t.nome, t);               // da qui suolo() e i muri lo usano
  edificiDi(t);
  yield;
  const sue = vieDi(t);
  const terra = new THREE.MeshLambertMaterial({ map: coloriDi(t, sue), emissiveMap: luciDi(t, sue), emissive: '#ffffff' });
  terra.emissiveIntensity = acceso.value * 2.4;
  terra.userData.suolo = true;
  vestiTerra(terra, t.maschera = mascheraDi(t, sue));
  yield;
  t.gruppo = new THREE.Group();
  t.terra = terra;
  scene.add(t.gruppo);
  t.gruppo.add(new THREE.Mesh(suoloDi(t), terra));
  copre(t, true);
  disegnaPedane(t, terra, t.gruppo);
  disegnaStrisce(t, t.gruppo);
  const riva = mare?.ciglio(t, TASSELLO);
  if (riva) t.gruppo.add(riva);
  yield;
  t.case_ = new THREE.Group();
  aggiungi(t.case_, caseDi(t));
  t.gruppo.add(t.case_);
  const linee = intorno?.tassello(t.nome);
  if (linee) t.gruppo.add(linee);
  yield;
  verdeELuci(t, t.gruppo);
  t.fatto = true;
  dueLivelli?.aggiorna((x, z) => !!tasselloDi(x, z));
  intorno?.monumenti((x, z) => !!tasselloDi(x, z));
  fx?.nuovo(t);
}
function butta(t) {
  pronti.delete(t.nome);
  if (!t.gruppo) return;
  fx?.cambiati();
  copre(t, false);
  scene.remove(t.gruppo);
  t.gruppo.traverse(o => {
    if (o.isInstancedMesh) o.dispose();
    else if (o.isMesh) o.geometry.dispose();
  });
  // Safari su iPhone conta le tele finché non si azzerano (come nel gioco, v160)
  for (const q of [t.maschera, t.terra.map, t.terra.emissiveMap]) if (q) { q.dispose(); if (q.image?.getContext) q.image.width = q.image.height = 0; }
  t.terra.dispose();
}
const distanza = (nome, x, z) => {
  const [i, j] = nome.split('_').map(Number);
  return Math.hypot(Math.max(i * TASSELLO - x, 0, x - (i + 1) * TASSELLO), Math.max(j * TASSELLO - z, 0, z - (j + 1) * TASSELLO));
};
const VICINO = 750, VIA = 1050;        // quanto attorno si carica, oltre quanto si butta
function attorno(x, z, raggio) {
  const out = [];
  for (let i = Math.floor((x - raggio) / TASSELLO); i <= Math.floor((x + raggio) / TASSELLO); i++)
    for (let j = Math.floor((z - raggio) / TASSELLO); j <= Math.floor((z + raggio) / TASSELLO); j++) {
      const nome = chiave(i, j);
      if (esistono.has(nome) && distanza(nome, x, z) <= raggio) out.push(nome);
    }
  return out.sort((a, b) => distanza(a, x, z) - distanza(b, x, z));
}
const cambiati = () => {
  orli();
  city.buildings = [...pronti.values()].flatMap(t => t.edifici ?? []).concat(lontane?.case() ?? []);
  // chi vola sta sopra i tetti: cambiano coi tasselli
  const volanti = mezziVolanti?.() ?? [];
  if (volanti.length) { const tetti = roofs(city); for (const r of volanti) r.surface = tetti; }
};
let lavoro = null, inArrivo = false, mezziVolanti = null;
function carica() {
  if (lavoro) {
    if (lavoro.next().done) { lavoro = null; cambiati(); }
    return;
  }
  for (const t of pronti.values()) for (const q of t.quarti ?? [])
    q.m.geometry = Math.hypot(q.x - ride.x, q.z - ride.z) < CHIOME_PIENE + TASSELLO / 4 ? chioma : chiomaLontana;
  // chi vola alto vede la città più in là: si carica (e si tiene) più larga
  const piu = Math.min(TOCCO ? 0 : 900, Math.max(0, ride.y - terreno(ride.x, ride.z) - 30) * 3);
  for (const t of pronti.values()) if (distanza(t.nome, ride.x, ride.z) > (TOCCO && ride.flies ? 700 : VIA + piu)) { butta(t); dati.delete(t.nome); cambiati(); }
  if (inArrivo) return;
  // sul telefono in volo si tiene in memoria meno città: sotto passa in fretta e dall'alto bastano le forme
  const manca = attorno(ride.x, ride.z, TOCCO && ride.flies ? 500 : VICINO + piu).find(n => !pronti.has(n));
  if (!manca) return;
  inArrivo = true;
  scarica(manca).then(d => { if (!pronti.has(d.nome)) lavoro = monta(d); }).catch(e => console.warn('tassello', manca, e)).finally(() => { inArrivo = false; });
}
// tutto quello che serve attorno a un punto, subito (partenza e salti da un posto all'altro)
async function aspetta(x, z, raggio = 250) {
  const tutti = await Promise.all(attorno(x, z, raggio).filter(n => !pronti.has(n)).map(scarica));
  if (lavoro) { for (const _ of lavoro); lavoro = null; }      // quello a metà si finisce, sennò si monta due volte
  for (const d of tutti) if (!pronti.has(d.nome)) for (const _ of monta(d));
  cambiati();
}
// i monumenti devono sapere quali case automatiche coprono prima di essere costruiti
await Promise.all(attorno(0, 0, 450).map(scarica));

// le vie percorse dai mezzi, per le case del gioco che devono lasciarle libere
const carrabili = strade.filter(s => s.type <= 4);
const vie = [...new Set(carrabili.map(s => s.w))].map(w => ({
  w, tratti: (x, z, r) => [...tratti.near(x, z, r)].filter(t => t.s.type <= 4 && t.s.w === w).map(t => [...t.a, ...t.b]),
}));
// il suolo del centro serve anche ai monumenti
await aspetta(...(UDINE ? [0, 0] : [(LUOGO.luoghi[0][1] - LUOGO.lon) * 111320 * Math.cos(LUOGO.lat * Math.PI / 180), (LUOGO.lat - LUOGO.luoghi[0][2]) * 111132]), 450);
const disegnati = await monumenti?.costruisci(scene, vie).catch(e => { console.warn('monumenti', e); return null; });
// i portici si conoscono solo adesso: il suolo dei tasselli già pronti si ridipinge col selciato sotto gli archi
if (monumenti?.portici?.().zone.length)
  for (const t of pronti.values()) {
    if (!t.terra) continue;
    const sue = vieDi(t);
    for (const [vecchia, nuova] of [[t.terra.map, coloriDi(t, sue)], [t.maschera, mascheraDi(t, sue)]]) {
      vecchia.dispose();
      vecchia.image = nuova.image;
      vecchia.needsUpdate = true;
    }
  }
if (disegnati) {
  intorno = monumenti.intorno(strade, (x, z) => suolo(x, z), TASSELLO, scene);
  for (const t of pronti.values()) {         // i tasselli del centro, montati prima
    const linee = intorno.tassello(t.nome);
    if (linee) t.gruppo.add(linee);
  }
}
if (disegnati && monumenti.ingombri) city.ingombri = monumenti.ingombri(suolo);        // a piedi si sale su quello che si vede
if (disegnati && monumenti.rails) city.rails = monumenti.rails;     // i binari per il treno (js/prova-mezzi.js)
if (intorno?.citta) Object.defineProperty(intorno.citta, 'treno', { get: () => city.treno });   // le sbarre si abbassano

// ---- ora blu o giorno
let stile = 'sera';
try { stile = localStorage.getItem('prova-osm-stile') || 'sera'; } catch { /* navigazione privata */ }
function luce(nome) {
  stile = STILI[nome] ? nome : 'sera';
  const s = STILI[stile];
  volta.material.uniforms.alto.value.set(s.alto);
  volta.material.uniforms.orizzonte.value.set(s.orizzonte);
  scene.fog = new THREE.Fog(s.orizzonte, ...s.nebbia);
  emi.color.set(s.cielo); emi.groundColor.set(s.terra); emi.intensity = s.emi;
  sole.color.set(s.sole); sole.intensity = s.forza;
  acceso.value = s.acceso;
  for (const t of pronti.values()) if (t.terra) t.terra.emissiveIntensity = s.acceso * 2.4;
  for (const m of disegnati?.finestre ?? []) { m.emissive.set('#ffd9a0'); m.emissiveIntensity = s.acceso * 0.9; }
  tingiFoto(s.acceso ? '#a4a4b4' : '#ffffff');
  vetroLampione.color.set(s.acceso ? '#ffcb7a' : '#d9d6cc');
  $('btn-luce').textContent = stile === 'sera' ? '🌆 Ora blu' : '☀️ Giorno';
  try { localStorage.setItem('prova-osm-stile', stile); } catch { /* navigazione privata */ }
}

// ---- mezzi e comandi, quelli del gioco
const bici = new Bike(city, scene);
const MEZZI = {
  bici: { name: '🚲 Bici', ride: bici, pad: ['PEDALA', 'FRENO', 'SCATTO'] },
  piedi: { name: '🚶 A piedi', ride: new Walker(city, scene), pad: ['AVANTI', 'INDIETRO', 'CORRI'] },
  auto: { name: '🚗 Auto', ride: new Car(city, scene), pad: ['GAS', 'FRENO', 'SPRINT'] },
  elicottero: { name: '🚁 Elicottero', ride: new Helicopter(city, scene), pad: ['AVANTI', 'INDIETRO', 'VELOCE'] },
};
mezziVolanti = () => Object.values(MEZZI).map(m => m.ride).filter(r => r.surface);
let mezzo = 'bici', ride = bici, vista = 1, camPos = null;
const comandi = joypad(() => ride), { touch, stick } = comandi;
const tasti = new Set();
const giu = (...c) => c.some(k => tasti.has(k) || touch.has(k));

let altri = null;                       // gli altri mezzi del gioco (js/prova-mezzi.js)
function scegli(id) {
  const da = ride;
  mezzo = id;
  ride = MEZZI[id].ride;
  for (const m of Object.values(MEZZI)) m.ride.object.visible = m.ride === ride;
  const [va, indietro, scatto] = MEZZI[id].pad;
  $('pedal').textContent = va; $('brake').textContent = indietro; $('sprint').textContent = scatto;
  $('up').hidden = $('down').hidden = !ride.flies;
  $('hand').hidden = !ride.skids;
  comandi.mezzo(id, ride);
  $('btn-ride').textContent = MEZZI[id].name;
  const r = !ride.flies && city.nearestRoad(da.x, da.z, 600, s => s.type !== 0 && s.type !== 6);
  city.quota = null;                       // chi si posa non ha ancora una quota
  if (ride.flies) ride.place(da.x, da.z, da.heading);
  else posa(da.x, da.z, da.heading, 0.8, 6);              // si resta dove si è, se si può
  if (ride.flies) vista = 1;
  camPos = null;
  altri?.cambia(id);
}
const tornaInStrada = () => {
  const r = city.nearestRoad(ride.x, ride.z, 600, s => s.type !== 0 && s.type !== 6);
  if (r) posa(r.x, r.z, r.heading, 0.8, 6);
  camPos = null;
};
const VISTE = ['In sella', 'Da dietro', 'Dall’alto', 'Panorama'];
const cambiaVista = () => { vista = (vista + 1) % VISTE.length; camPos = null; avviso(VISTE[vista]); };
let spegni = 0;
function avviso(testo) {
  $('toast').textContent = testo;
  $('toast').hidden = false;
  clearTimeout(spegni);
  spegni = setTimeout(() => { $('toast').hidden = true; }, 2200);
}
// i posti della prova: quelli che nel gioco di oggi vengono male, e un viale dritto
// nelle altre città i posti sono quelli del gioco (js/luogo.js), portati dalla longitudine e latitudine
const POSTI = UDINE ? [['Piazza Libertà', 0, 0]] : LUOGO.luoghi.map(([nome, lon, lat]) =>
  [nome, (lon - LUOGO.lon) * 111320 * Math.cos(LUOGO.lat * Math.PI / 180), (LUOGO.lat - lat) * 111132]);
const [, PX, PZ] = POSTI[0];
for (const [etichetta, nome, quanto] of UDINE ? [['Piazza Primo Maggio', 'Piazza Primo Maggio', 0.5], ['Castello (salita)', 'Salita al Castello', 0.15],
  ['Via Mercatovecchio', 'Via Mercatovecchio', 0.15], ['Via Manin', 'Via Daniele Manin', 0.2], ['Viale Trieste', 'Viale Trieste', 0.33]] : []) {
  const lunghe = strade.filter(s => s.name === nome)
    .map(s => ({ s, l: s.p.reduce((t, p, i) => t + (i ? Math.hypot(p[0] - s.p[i - 1][0], p[1] - s.p[i - 1][1]) : 0), 0) }))
    .sort((a, b) => b.l - a.l);
  if (!lunghe.length) continue;
  const { p } = lunghe[0].s;
  // il punto a quella frazione della via
  let resto = lunghe[0].l * quanto, i = 1;
  while (i < p.length - 1 && resto > Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])) { resto -= Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); i++; }
  POSTI.push([etichetta, ...p[i - 1]]);
}
// in piazza si parte dal punto più largo vicino alla loggia, guardando dove si vede più lontano
const muroA = (x, z, r) => [...muri.near(x, z, r)].reduce((d, w) => Math.min(d, segmentDistance(x, z, ...w).d), r);
let largo = [PX, PZ, 0];
for (let x = PX - 30; x <= PX + 30; x += 5) for (let z = PZ - 30; z <= PZ + 30; z += 5) { const d = muroA(x, z, 25) - Math.hypot(x - PX, z - PZ) * 0.1; if (d > largo[2]) largo = [x, z, d]; }
let guarda = [0, 0];
for (let k = 0; k < 24; k++) {
  const h = k * Math.PI / 12;
  let d = 3;
  while (d < 150 && muroA(largo[0] + Math.sin(h) * d, largo[1] + Math.cos(h) * d, 3) > 1.5) d += 2;
  if (d > guarda[1]) guarda = [h, d];
}
POSTI[0] = [POSTI[0][0], largo[0], largo[1], guarda[0]];
if (UDINE) POSTI.push(['Piazza Matteotti', -146, 31, Math.PI]);
// ---- dove si può partire: sulla strada, niente sopra la testa, spazio attorno e davanti. Vale per
// l'avvio, per «Vai», per il cambio di mezzo e per «torna in strada»
// che cosa dei monumenti sta sopra la testa (volte, logge, portici), a quadretti di un metro. Si
// legge subito, finché le forme sono in memoria
const soffitti = new Set();
const quadretto = (x, z) => Math.floor(x) * 100000 + Math.floor(z);
for (const nome of Object.keys(monumenti?.pesi ?? {})) {
  const gruppo = scene.getObjectByName(nome);
  gruppo?.updateMatrixWorld(true);
  gruppo?.traverse(o => {
    const a = o.isMesh && !o.isInstancedMesh && o.geometry.attributes.position;
    if (!a?.array) return;
    const idx = o.geometry.index?.array, n = idx ? idx.length : a.count, v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let t = 0; t + 2 < n; t += 3) {
      const [p, q, r] = v.map((u, k) => u.fromBufferAttribute(a, idx ? idx[t + k] : t + k).applyMatrix4(o.matrixWorld));
      if (Math.abs((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x)) < 0.05) continue;       // un muro, non un soffitto
      const alto = Math.min(p.y, q.y, r.y) - suolo((p.x + q.x + r.x) / 3, (p.z + q.z + r.z) / 3);
      if (alto < 2.2 || alto > 25) continue;
      for (let x = Math.floor(Math.min(p.x, q.x, r.x)); x <= Math.max(p.x, q.x, r.x); x++)
        for (let z = Math.floor(Math.min(p.z, q.z, r.z)); z <= Math.max(p.z, q.z, r.z); z++)
          if (distanzaTriangolo(x + 0.5, z + 0.5, p.x, p.z, q.x, q.z, r.x, r.z) < 0.3) soffitti.add(quadretto(x, z));
    }
  });
}
const coperto = (x, z) => soffitti.has(quadretto(x, z)) || inCasa(x, z);
// dentro una casa: le case stanno nel tassello del loro primo punto, si guardano anche quelli accanto
function inCasa(x, z) {
  for (let i = Math.floor(x / TASSELLO - 0.1); i <= Math.floor(x / TASSELLO + 0.1); i++)
    for (let j = Math.floor(z / TASSELLO - 0.1); j <= Math.floor(z / TASSELLO + 0.1); j++)
      for (const b of pronti.get(chiave(i, j))?.inCasa?.near(x, z, 0.1) ?? []) if (dentro(b.anelli[0], x, z)) return true;
  return false;
}
const spazio = (x, z, r) => [...city.walls.near(x, z, r)].reduce((d, w) => w.step || w.disegno && sopraSotto(w, city.height(x, z), 0.3) ? d : Math.min(d, segmentDistance(x, z, ...w).d), r);
function libero(x, z, h, largo, avanti) {
  const s = sullaStrada(x, z, -0.2);
  const suGradini = (u, v) => MEZZI.piedi.ride.onStairs(u, v) || (monumenti?.alza(u, v) ?? 0) > 0.3;      // né su scale né su ripiani
  if (!s || s.type === 6 || coperto(x, z) || suGradini(x, z) || spazio(x, z, largo + 0.1) < largo) return false;
  const dx = Math.sin(h), dz = Math.cos(h);
  for (let d = 1.5; d <= avanti; d += 1.5)
    if (coperto(x + dx * d, z + dz * d) || suGradini(x + dx * d, z + dz * d) || spazio(x + dx * d, z + dz * d, 2) < 0.9) return false;
  if (largo >= 2)                                          // alla partenza niente volte nemmeno di fianco
    for (let k = 0; k < 16; k++)
      if (soffitti.has(quadretto(x + Math.cos(k * Math.PI / 8) * 5, z + Math.sin(k * Math.PI / 8) * 5))) return false;
  return !coperto(x - dx * 4, z - dz * 4) && spazio(x - dx * 2, z - dz * 2, 2) >= 0.9;      // dietro sta la telecamera
}
// il punto libero più vicino a (x, z), possibilmente girati verso h
function piazzola(x, z, h, largo = 2, avanti = 18) {
  for (let r = 0; r <= 120; r += 2)
    for (let k = 0, n = Math.max(1, Math.round(r * 2.5)); k < n; k++) {
      const a = k / n * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      const via = city.nearestRoad(px, pz, 4, s => s.type !== 0 && s.type !== 6);
      if (!via) continue;
      for (const verso of [h, via.heading, via.heading + Math.PI])
        if (libero(px, pz, verso, largo, avanti)) return { x: px, z: pz, heading: verso };
    }
  return { x, z, heading: h };
}
const posa = (x, z, h, largo, avanti) => { city.quota = null; const p = piazzola(x, z, h, largo, avanti); ride.place(p.x, p.z, p.heading); };
const vai = n => { const [, x, z, verso] = POSTI[n % POSTI.length]; return portaA(x, z, verso, n % POSTI.length === 0); };
// una partenza per posizione (menu e vecchi link)
const vaiLuogo = (lon, lat, verso) => portaA((lon - LUOGO.lon) * 111320 * Math.cos(LUOGO.lat * Math.PI / 180), (LUOGO.lat - lat) * 111132, verso);
async function portaA(x, z, verso, prima) {
  await aspetta(x, z);
  const r = city.nearestRoad(x, z, 300, s => s.type >= 1 && s.type <= 4);
  city.quota = null;
  if (ride.flies) ride.place(x, z + 180, Math.PI);
  else if (prima) posa(x, z, verso, 3.5);                           // la prima cosa che si vede: più aria
  else if (verso !== undefined) posa(x, z, verso);
  else if (r) posa(r.x, r.z, r.heading);
  camPos = null;
}
$('btn-ride').onclick = () => { const id = Object.keys(MEZZI); scegli(id[(id.indexOf(mezzo) + 1) % id.length]); };
$('btn-cam').onclick = cambiaVista;
$('btn-road').onclick = tornaInStrada;
$('btn-luce').onclick = () => luce(stile === 'sera' ? 'giorno' : 'sera');
// «Vai»: i posti della città in cui si è. In quella raggiunta sono i suoi, con in fondo il ritorno
let posto = 0, elenco = POSTI, quale = '';
const prossimo = () => elenco[(posto + 1) % elenco.length][0];
const scritta = () => { $('btn-vai').textContent = `📍 Vai: ${prossimo()}`; };
function postiQui() {
  const id = lontane?.ospite && fuoriCitta(ride.x, ride.z) && lontane.dove(ride.x, ride.z) ? lontane.ospite.id : '';
  if (id === quale || !id && !fuoriCitta(ride.x, ride.z) && !quale) return;
  if (!id && fuoriCitta(ride.x, ride.z)) return;                          // in campagna restano gli ultimi
  quale = id;
  elenco = !id ? POSTI : [...LUOGHI[id].luoghi.map(([nome, lon, lat]) =>
    [nome, (lon - LUOGO.lon) * 111320 * Math.cos(LUOGO.lat * Math.PI / 180), (LUOGO.lat - lat) * 111132, undefined, true]),
    [`${LUOGO.titolo}: ${POSTI[0][0]}`, ...POSTI[0].slice(1)]];
  posto = id ? -1 : 0;
  scritta();
}
// nella città raggiunta le case arrivano avvicinandosi: prima ci si porta lì, poi si cerca la strada
async function vaiFuori([, x, z]) {
  ride.place(x, ride.flies ? z + 180 : z, Math.PI);
  for (let n = 0; n < 60 && lontane.quota(x, z) === undefined; n++) await new Promise(r => setTimeout(r, 200));
  const r = !ride.flies && city.nearestRoad(x, z, 300, s => s.type >= 1 && s.type <= 4);
  if (r) posa(r.x, r.z, r.heading, 0.8, 6);
  camPos = null;
}
scritta();
$('btn-vai').onclick = () => {
  posto = (posto + 1) % elenco.length;
  const p = elenco[posto];
  if (p[4]) vaiFuori(p);
  else if (elenco === POSTI) vai(posto);
  else vai(0);
  scritta();
};
// per confrontare i fotogrammi con e senza: la pagina si ricarica
$('btn-monumenti').textContent = `🏛️ Monumenti: ${monumenti ? 'sì' : 'no'}`;
if (!UDINE) {
  $('btn-monumenti').hidden = true;
  $('share').onclick = () => { location.href = `friuli.html?citta=${CITTA}`; };
  document.title = `Prova ${LUOGO.titolo}`;
}
$('btn-monumenti').onclick = () => { location.href = monumenti ? '?monumenti=no' : 'prova-osm.html'; };
$('btn-altezze').onclick = () => {
  lidar = !lidar;
  $('btn-altezze').textContent = lidar ? '📏 Altezze: LiDAR' : '📏 Altezze: OpenStreetMap';
  for (const t of pronti.values()) {
    if (!t.case_) continue;
    for (const m of t.case_.children) m.geometry.dispose();
    t.case_.clear();
    aggiungi(t.case_, caseDi(t));
    fx?.nuovo(t);
  }
  avviso(lidar ? 'Altezze misurate dal rilievo LiDAR' : 'Altezze di OpenStreetMap e Overture');
};
addEventListener('keydown', e => {
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  tasti.add(e.code);
  if (e.repeat) return;
  if (e.code === 'KeyC') cambiaVista();
  if (e.code === 'KeyR') tornaInStrada();
  if (e.code === 'KeyV') $('btn-ride').click();
});
addEventListener('keyup', e => tasti.delete(e.code));
addEventListener('blur', () => tasti.clear());

function leggi() {
  const sterzo = Math.max(-1, Math.min(1, (giu('KeyD', 'ArrowRight') ? 1 : 0) - (giu('KeyA', 'ArrowLeft') ? 1 : 0) + stick.steer));
  const letti = {
    steer: sterzo,
    pedal: giu('KeyW', 'ArrowUp'),
    brake: giu('KeyS', 'ArrowDown') || !ride.flies && !ride.skids && giu('Space'),
    hand: !!ride.skids && giu('Space'),
    up: giu('Space', 'KeyE'),
    down: giu('KeyQ'),
    sprint: giu('ShiftLeft', 'ShiftRight'),
  };
  // chi vola a cloche legge i suoi tasti in js/prova-mezzi.js: qui la manetta non va toccata
  return ride.yoke && !ride.veleggia ? letti : comandi.completa(letti, ride);
}

function inquadra(dt, t) {
  const fx = Math.sin(ride.heading), fz = Math.cos(ride.heading), y = ride.y;
  ride.model.root.visible = vista > 0;
  if (MEZZI.auto.ride.cabin) MEZZI.auto.ride.cabin.visible = vista === 0 && mezzo === 'auto';
  if (vista === 0) {
    camera.position.set(ride.x, y + ride.eye, ride.z);
    camera.lookAt(ride.x + fx * 12, ride.flies ? y - 1 : y + ride.eye * 0.7 + suolo(ride.x + fx * 12, ride.z + fz * 12) - suolo(ride.x, ride.z), ride.z + fz * 12);
    return;
  }
  let want, mira;
  if (vista === 3) {
    // giro lento sopra la città, come nei video
    const a = t * 0.045;
    want = new THREE.Vector3(ride.x + Math.sin(a) * 340, suolo(ride.x, ride.z) + 210, ride.z + Math.cos(a) * 340);
    mira = new THREE.Vector3(ride.x, suolo(ride.x, ride.z), ride.z);
  } else if (vista === 2) {
    want = new THREE.Vector3(ride.x - fx * 45, y + 80, ride.z - fz * 45);
    mira = new THREE.Vector3(ride.x + fx * 10, y, ride.z + fz * 10);
  } else {
    // se un muro si mette in mezzo, la telecamera si avvicina
    const tutta = ride.chase.dist, bx = -fx * tutta, bz = -fz * tutta;
    let dist = tutta;
    if (!ride.flies)
      for (const [ax, az, cx, cz] of muri.near(ride.x + bx / 2, ride.z + bz / 2, tutta / 2 + 1)) {
        const den = bx * (cz - az) - bz * (cx - ax);
        if (Math.abs(den) < 1e-6) continue;
        const k = ((ax - ride.x) * (cz - az) - (az - ride.z) * (cx - ax)) / den;
        const u = ((ax - ride.x) * bz - (az - ride.z) * bx) / den;
        if (k > 0 && k < 1 && u >= 0 && u <= 1) dist = Math.min(dist, Math.max(1.4, k * tutta - 0.4));
      }
    const x = ride.x - fx * dist, z = ride.z - fz * dist;
    want = new THREE.Vector3(x, Math.max(y, suolo(x, z)) + ride.chase.height + (tutta - dist) * 0.3, z);
    mira = new THREE.Vector3(ride.x + fx * 4, y + 1.2, ride.z + fz * 4);
  }
  if (!camPos) camPos = want.clone();
  camPos.lerp(want, 1 - Math.exp(-dt * (vista === 1 ? 6 : 3)));
  camera.position.copy(camPos);
  camera.lookAt(mira);
}

function misura() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 84 : 66;
  camera.updateProjectionMatrix();
}
addEventListener('resize', misura);
misura();

luce(stile);
for (const m of Object.values(MEZZI)) m.ride.object.visible = m.ride === ride;
ride.x = ride.z = 0;
await vai(0);
comandi.mezzo(mezzo, ride);
segna('città');

altri = altriMezzi({ MEZZI, city, terreno: { x0: LONTANO.x0, z0: LONTANO.z0, nx: LONTANO.nx, nz: LONTANO.nz, cell: LONTANO.passo }, scene, camera, renderer, emi, comandi, tasti, avviso, scegli, ride: () => ride, mezzo: () => mezzo });
altri.cambia(mezzo);
// chi vola ha tutta la regione, non solo il riquadro della città
if (friuli) {
  const { x0, z0, x1, z1 } = friuli.limiti;
  city.terrain = { x0, z0, cell: 200, nx: Math.floor((x1 - x0) / 200) + 1, nz: Math.floor((z1 - z0) / 200) + 1 };
}
cambiati();

// la luce e gli effetti del gioco (cielo e meteo veri, ombre, grafica): js/prova-effetti.js
window.zona = null;                  // sennò il riquadro con id «zona» passa per l'oggetto delle prove
fx = effetti({ renderer, scene, camera, emi, sole, volta, acceso, intonaco, comuni: [pietra, alzate], vetroLampione, disegnati, city, mezzi: Object.values(MEZZI).map(m => m.ride.object),
  pezzi: () => [...pronti.values()].filter(t => t.fatto) });

// minimappa, mappa grande e navigatore: js/prova-mappa.js
const carta = mappa({ coppie, strade, pezzi: () => [...pronti.values()].filter(t => t.fatto), altre: () => lontane?.carta(), city, scene, ride: () => ride, mezzo: () => mezzo, avviso,
  posti: [...POSTI, ...(UDINE ? luoghiUdine() : []).filter(l => !POSTI.some(p => p[0] === l.name)).map(l => [l.name, l.x, l.z])],
  bersaglio: () => tour?.bersaglio(),
  segni: (g, inTela, r) => vivo?.sullaMappa(g, inTela, r),
  porta: (x, z) => {
    const r = city.nearestRoad(x, z, 250, s => s.type !== 0 && s.type !== 6);
    if (!r) return false;
    aspetta(r.x, r.z).then(() => { posa(r.x, r.z, r.heading, 0.8, 6); camPos = null; });
    return true;
  } });

// auto, ciclisti e pedoni: js/prova-traffico.js (dopo gli effetti, che non li devono trattare da muri)
const giro = traffico({ strade, city, scene, avviso });

// il giro dei monumenti a tempo: js/prova-giro.js
const tour = !UDINE ? null : giroMonumenti({ scene, city, ride: () => ride, mezzo: () => mezzo, avviso, parti: () => vai(0) });
// gli shader si preparano tutti insieme, con la pagina ancora coperta
await preparaShader(renderer, scene, camera);
$('attesa').remove();
riepilogo();

// missioni, salire e scendere dai mezzi (js/vivo): js/prova-vivo.js
const vivo = !UDINE ? null : mondoVivo({ city, scene, camera, traffico: giro.mondo, mezzo: () => mezzo, ride: () => ride, avviso,
  monta: (id, x, z, heading) => { scegli(id); if (ride.flies) ride.place(x, z, heading); else posa(x, z, heading, 0.8, 6); camPos = null; } });

const cartelli = friuli && cartelliCitta({ scene, camera, partenza: CITTA, quota: (x, z) => friuli.quota(x, z) });

// per le prove automatiche
window.zona = { lontane, friuli, disegnoFriuli, vivo, tour, giro, carta, aspetta, pronti, monumenti, terreno, lisce, scene, THREE, POSTI, city, coperto, soffitti, camera, renderer, scegli, luce: fx ? nome => fx.metti(nome === 'sera' ? 'blu' : nome) : luce, fx, vai, vaiLuogo, mezzi: () => Object.keys(MEZZI), get ride() { return ride; }, vista: v => { vista = v; camPos = null; } };

// salendo, o usciti dalla città, si vede più lontano: si allargano foschia e telecamera. Con la nebbia no
function orizzonte() {
  if (!disegnoFriuli || !scene.fog || scene.fog.near <= 2) return;
  const alto = Math.max(0, camera.position.y - terreno(ride.x, ride.z) - 25);
  const lontano = Math.max(scene.fog.far, 2600) + alto * 40 + (fuoriCitta(ride.x, ride.z) ? 4000 : 0);
  if (!fx) scene.fog.near = STILI[stile].nebbia[0] + alto * 5;       // con gli effetti la foschia si rifà a ogni fotogramma
  else scene.fog.near += alto * 8;
  scene.fog.far = Math.min(40000, lontano);
  const far = Math.max(6000, Math.round(Math.min(45000, lontano * 1.15) / 500) * 500), near = alto > 60 ? 2 : 0.3;
  if (camera.far !== far || camera.near !== near) { camera.far = far; camera.near = near; camera.updateProjectionMatrix(); }
}
let prima = performance.now(), fotogrammi = 0, daQuando = prima;
renderer.setAnimationLoop(ora => {
  const dt = Math.min(0.05, (ora - prima) / 1000);
  prima = ora;
  city.quota = ride.y;                      // su quale piano si sta: sottopasso, strada, cavalcavia
  ride.update(dt, vivo?.blocca ? { steer: 0, pitch: 0 } : altri.input(leggi()));
  // oltre il terreno non c'è niente
  const fin = friuli?.limiti ?? { x0: LONTANO.x0, z0: LONTANO.z0, x1: LONTANO.x0 + (LONTANO.nx - 1) * LONTANO.passo, z1: LONTANO.z0 + (LONTANO.nz - 1) * LONTANO.passo };
  ride.x = Math.max(fin.x0 + 100, Math.min(fin.x1 - 100, ride.x));
  ride.z = Math.max(fin.z0 + 100, Math.min(fin.z1 - 100, ride.z));
  carica();
  if (!altri.inquadra(dt, vista)) inquadra(dt, ora / 1000);
  altri.dopo(dt, vista);
  carta.aggiorna(dt);
  tour?.aggiorna(dt);
  orto?.update(ride.x, ride.z);
  vivo?.aggiorna(dt, { gioco: !tour?.attivo });
  giro.aggiorna(dt, ride, mezzo, camera);
  volta.position.copy(camera.position);
  fx?.prima(dt, { ride, vista });
  disegnoFriuli?.aggiorna(ride.x, ride.z, dt);
  lontane?.aggiorna(ride.x, ride.z, dt);
  campi?.aggiorna(ride.x, ride.z, dt);
  postiQui();
  cartelli?.aggiorna(ride.x, ride.z, !!ride.flies || fuoriCitta(ride.x, ride.z));
  orizzonte();
  renderer.render(scene, camera);
  fx?.dopo();
  $('speed').textContent = Math.round(Math.abs(ride.speed) * 3.6);
  fotogrammi++;
  if (ora - daQuando > 500) {
    $('fps').textContent = Math.round(fotogrammi * 1000 / (ora - daQuando));
    fotogrammi = 0; daQuando = ora;
    const s = sullaStrada(ride.x, ride.z, 3);
    $('street').textContent = s?.name || lontane?.dove(ride.x, ride.z) || '';
  }
});
