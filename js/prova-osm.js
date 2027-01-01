import { sulPavimento, FLOOR } from './sangiovanni.js';
// Prova «solo OpenStreetMap e Overture» (prova-osm.html): il centro di Udine rifatto da zero con
// uno stile unico, ora blu o giorno. Dal gioco vengono solo il terreno LiDAR, i mezzi e i comandi;
// i dati li prepara tools/build_prova_osm.py.
import { stradeLisce } from './prova-strade.js';
import * as THREE from '../vendor/three.module.min.js';
import { Bike } from './bike.js';
import { Walker, Car, Helicopter } from './mezzi.js';
import { joypad } from './joypad.js';
import { segmentDistance } from './data.js';
import { distanzaTriangolo } from './ingombri.js';
import { preparaMonumenti } from './prova-monumenti.js';
import { sopraSotto } from './prova-solidi.js';
import { tingiFoto } from './photos.js';
import { effetti } from './prova-effetti.js';
import { mappa } from './prova-mappa.js';
import { traffico } from './prova-traffico.js';
import { altriMezzi } from './prova-mezzi.js';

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

// ---- dati
const dati = await fetch('data/prova-osm.json').then(r => {
  if (!r.ok) throw new Error(`data/prova-osm.json: ${r.status}`);
  return r.json();
}).catch(e => { $('attesa').textContent = 'Non riesco a caricare la zona. Ricarica la pagina.'; throw e; });
const R = dati.r;

const coppie = a => { const p = []; for (let i = 0; i < a.length; i += 2) p.push([a[i] / 10, a[i + 1] / 10]); return p; };

// ---- terreno: il rilievo LiDAR, spianato sotto le strade (tools/strade_osm.py). La stessa griglia
// serve per disegnare e per camminarci: niente ruote sotto il prato
const LATO = 400, PASSO = 2 * R / LATO;
const quote = Float32Array.from(dati.quote, v => v / 10);
// i monumenti fatti a mano del gioco (js/prova-monumenti.js); se non si caricano, la prova va senza
const monumenti = await preparaMonumenti(R).catch(e => { console.warn('monumenti', e); return null; });
function grosso(x, z, q = quote) {
  const gx = Math.max(0, Math.min(LATO - 0.001, (x + R) / PASSO)), gz = Math.max(0, Math.min(LATO - 0.001, (z + R) / PASSO));
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * (LATO + 1) + i;
  const a = q[k], b = q[k + 1], c = q[k + LATO + 1], d = q[k + LATO + 2];
  return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
}

// Attorno ai monumenti il suolo è quello del gioco, che cambia quota in pochi metri (gradinate,
// terrapieno): con le maglie da 6,5 m venivano dei dossi. Dove serve, la maglia si divide in 5 (1,3 m)
const FITTO = 5, fitte = new Map();
// le vie senza gobbe: profilo LiDAR lungo l'asse, in piano da muro a muro (js/prova-strade.js)
const lisce = stradeLisce(dati.roads.map(([type, w, , p]) => ({ type, w: w / 10, p: coppie(p) })),
  (await fetch('data/profili/udine.json').then(r => r.json())).punti, (x, z) => grosso(x, z));
{
  // il colle non entra mai sotto la loggia di San Giovanni, che ha il suo pavimento piano
  const asciutto = (x, z, y) => monumenti && sulPavimento(x, z, -1.4) ? Math.min(y, FLOOR - 0.15) : y;
  const celle = [];
  for (let j = 0; j <= LATO; j++)
    for (let i = 0; i <= LATO; i++) {
      const x = -R + i * PASSO, z = -R + j * PASSO;
      if (i < LATO && j < LATO && (monumenti?.vicino(x, z, PASSO) || lisce.tocca(x + PASSO / 2, z + PASSO / 2, PASSO / 2))) celle.push([i, j]);
    }
  const punto = (i, j, a, b) => [-R + (i + a / FITTO) * PASSO, -R + (j + b / FITTO) * PASSO];
  // prima i nodi grossi
  const prima = Float32Array.from(quote);
  for (let j = 0; j <= LATO; j++)
    for (let i = 0; i <= LATO; i++) {
      const x = -R + i * PASSO, z = -R + j * PASSO, k = j * (LATO + 1) + i;
      quote[k] = asciutto(x, z, lisce.quota(x, z, monumenti?.vicino(x, z, PASSO) ? monumenti.terreno(x, z, prima[k]) : prima[k]));
    }
  // poi i nodi fini, dove la maglia grossa sbaglia di più di 3 cm
  const vero = (x, z) => asciutto(x, z, lisce.quota(x, z, monumenti ? monumenti.terreno(x, z, grosso(x, z, prima)) : grosso(x, z, prima)));   // il suolo di prima, corretto una volta sola
  const scarto = celle.filter(([i, j]) => {
    for (let b = 0; b <= FITTO; b++)
      for (let a = 0; a <= FITTO; a++) {
        const [x, z] = punto(i, j, a, b);
        if (Math.abs(vero(x, z) - grosso(x, z)) > (monumenti?.vicino(x, z, PASSO) ? 0.03 : 0.15)) return true;
      }
    return false;
  });
  const divise = new Set(scarto.map(([i, j]) => j * LATO + i)), nuove = [];
  for (const [i, j] of scarto) {
    const h = new Float32Array((FITTO + 1) ** 2);
    for (let b = 0; b <= FITTO; b++)
      for (let a = 0; a <= FITTO; a++) {
        const [x, z] = punto(i, j, a, b);
        // sul lato in comune con una cella non divisa si resta sulla sua retta: niente fessure
        const bordo = a === 0 && !divise.has(j * LATO + i - 1) || a === FITTO && !divise.has(j * LATO + i + 1)
          || b === 0 && !divise.has((j - 1) * LATO + i) || b === FITTO && !divise.has((j + 1) * LATO + i);
        h[b * (FITTO + 1) + a] = bordo ? grosso(x, z) : vero(x, z);
      }
    nuove.push([j * LATO + i, h]);
  }
  for (const [k, h] of nuove) fitte.set(k, h);
}
function terreno(x, z) {
  const gx = Math.max(0, Math.min(LATO - 0.001, (x + R) / PASSO)), gz = Math.max(0, Math.min(LATO - 0.001, (z + R) / PASSO));
  const h = fitte.get(Math.floor(gz) * LATO + Math.floor(gx));
  if (!h) return grosso(x, z);
  const u = (gx % 1) * FITTO, v = (gz % 1) * FITTO, i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j, k = j * (FITTO + 1) + i;
  const a = h[k], b = h[k + 1], c = h[k + FITTO + 1], d = h[k + FITTO + 2];
  return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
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
const pedane = dati.pedane.filter(r => !coppie(r).some(p => monumenti?.alza(...p) > 0 || monumenti?.occupato(...p))).map(r => {
  const a = coppie(r).filter((p, i, t) => { const q = t[(i + 1) % t.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.5; });
  return [0, 1, 2].map(k => ({ a: allarga(a, (2 - k) * 0.35), alto: ALZATA * (k + 1) / 3 }));
});
function suolo(x, z) {
  let su = 0;
  for (const livelli of pedane) for (const l of livelli) if (l.alto > su && dentro(l.a, x, z)) su = l.alto;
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
const strade = dati.roads.map(([type, w, name, p]) => ({ type, w: w / 10, name, p: coppie(p) }));
const tratti = griglia(20);
for (const s of strade)
  for (let i = 1; i < s.p.length; i++) {
    const [a, b] = [s.p[i - 1], s.p[i]];
    tratti.add(Math.min(a[0], b[0]) - 6, Math.min(a[1], b[1]) - 6, Math.max(a[0], b[0]) + 6, Math.max(a[1], b[1]) + 6, { s, a, b });
  }
function sullaStrada(x, z, margine = 0.6) {
  let trovata = null, vicino = Infinity;
  for (const t of tratti.near(x, z, 0.1)) {
    const d = segmentDistance(x, z, ...t.a, ...t.b).d;
    if (d < t.s.w / 2 + margine && d < vicino) { vicino = d; trovata = t.s; }
  }
  return trovata;
}

monumenti?.muri.strade((x, z) => !!sullaStrada(x, z, 0));

// ---- edifici: muri (per urtarli) e forme da disegnare
const muri = griglia(12), edifici = [];
let lidar = false;                     // altezze del confronto
for (const e of dati.buildings) {
  const anelli = e.r.map(coppie);
  const punti = anelli[0];
  if (monumenti?.coperto(punti)) continue;
  const xs = punti.map(p => p[0]), zs = punti.map(p => p[1]);
  const quoteBordo = punti.map(p => suolo(...p)).sort((a, b) => a - b);
  const b = {
    anelli, e, rings: e.r.map(r => r.map(v => v / 10)), box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)],
    sotto: quoteBordo[0] - 0.6, suolo: quoteBordo[quoteBordo.length >> 1], h: 0,
  };
  edifici.push(b);
  for (const a of anelli)
    for (let i = 0; i < a.length; i++) {
      const [p, q] = [a[i], a[(i + 1) % a.length]];
      const w = [p[0], p[1], q[0], q[1]];
      w.solid = true;
      muri.add(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1]), w);
    }
}
const altezza = b => (lidar && b.e.l || b.e.h) / 10;
const gronda = b => Math.max(2.6, altezza(b) - b.e.s / 10 * 0.6);

const city = {
  height: suolo, ground: suolo, raised: suolo, stairs: monumenti?.gradini ?? [], buildings: edifici,
  roofBase: (x, z) => suolo(x, z),
  onRoad: (x, z) => sullaStrada(x, z),
  walls: { near: (x, z, r) => { const out = muri.near(x, z, r); if (monumenti) for (const w of monumenti.muri.near(x, z, r)) out.add(w); return out; } },
  // quello che è solo disegnato (js/prova-solidi.js) si giudica dall'altezza di chi passa
  inOpening: (w, x, z) => w.disegno ? sopraSotto(w, ride?.piedi ?? city.height(x, z), mezzo === 'piedi' ? 0.5 : 0.3)
    : monumenti?.muri.passa(w, x, z) ?? !!sullaStrada(x, z, 0.2),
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

// ---- il suolo dipinto: strade, piazze, prati, acqua e ombre ai piedi delle case
function dipinto(lato, disegna) {
  const c = document.createElement('canvas');
  c.width = c.height = lato;
  const g = c.getContext('2d');
  g.scale(lato / (2 * R), lato / (2 * R));
  g.translate(R, R);
  g.lineCap = g.lineJoin = 'round';
  disegna(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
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
const colori = dipinto(TOCCO ? 3072 : 4096, g => {
  g.fillStyle = '#77716a';
  g.fillRect(-R, -R, 2 * R, 2 * R);
  for (let i = 0; i < 26000; i++) {                       // grana, perché non sembri cartoncino
    g.fillStyle = caso(i, 3) > 0.5 ? '#ffffff0b' : '#0000000e';
    g.fillRect(caso(i) * 2 * R - R, caso(i, 1) * 2 * R - R, 3 + caso(i, 2) * 9, 3 + caso(i, 4) * 9);
  }
  poligoni(g, dati.areas.green, '#55663f');
  poligoni(g, dati.areas.paved, '#8f867a');
  poligoni(g, dati.areas.pitch, '#8a5c48');
  poligoni(g, dati.areas.water, '#25486a');
  g.strokeStyle = '#2a5578';
  for (const [w, p] of dati.water) { g.lineWidth = w / 10; g.beginPath(); traccia(g, coppie(p)); g.stroke(); }
  const passata = (quali, colore, extra = 0) => {
    g.strokeStyle = colore;
    for (const s of strade) if (quali(s.type)) { g.lineWidth = s.w + extra; g.beginPath(); traccia(g, s.p); g.stroke(); }
  };
  passata(t => t <= 3, '#a89f90', 2.6);                   // cordoli e marciapiedi
  passata(t => t <= 3, '#55555b');
  passata(t => t === 4, '#958a7a');                       // zone pedonali in pietra
  passata(t => t === 5 || t === 6 || t === 8, '#8c8478');
  passata(t => t === 7, '#8d5a4c');
  g.strokeStyle = '#d8d2c470';
  g.lineWidth = 0.18;
  g.setLineDash([3, 4]);
  for (const s of strade) if (s.type <= 1) { g.beginPath(); traccia(g, s.p); g.stroke(); }
  g.setLineDash([]);
  // ombra di contatto
  g.shadowColor = '#000b';
  g.shadowBlur = 9 * g.canvas.width / (2 * R);
  g.fillStyle = '#4a4440';
  for (const b of edifici) { g.beginPath(); traccia(g, b.anelli[0], true); g.fill(); }
});
// la luce dei lampioni sul selciato
const luci = dipinto(TOCCO ? 1536 : 2048, g => {
  g.fillStyle = '#000';
  g.fillRect(-R, -R, 2 * R, 2 * R);
  g.globalCompositeOperation = 'lighter';
  for (const s of strade) {
    if (s.type > 4) continue;
    g.strokeStyle = s.type <= 2 ? '#3a2008' : '#2a1705';
    g.lineWidth = s.w * 0.9;
    g.beginPath(); traccia(g, s.p); g.stroke();
  }
});

const terra = new THREE.MeshLambertMaterial({ map: colori, emissiveMap: luci, emissive: '#ffffff' });
const PEZZI = 8, per = LATO / PEZZI;
for (let tz = 0; tz < PEZZI; tz++) for (let tx = 0; tx < PEZZI; tx++) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= per; j++) for (let i = 0; i <= per; i++) {
    const gi = tx * per + i, gj = tz * per + j;
    pos.push(-R + gi * PASSO, quote[gj * (LATO + 1) + gi], -R + gj * PASSO);
    uv.push(gi / LATO, 1 - gj / LATO);
  }
  for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) {
    const a = j * (per + 1) + i, b = a + 1, c = a + per + 1, d = c + 1;
    const gi = tx * per + i, gj = tz * per + j, h = fitte.get(gj * LATO + gi);
    if (!h) { idx.push(a, c, b, b, c, d); continue; }
    const primo = pos.length / 3;
    for (let v = 0; v <= FITTO; v++) for (let u = 0; u <= FITTO; u++) {
      pos.push(-R + (gi + u / FITTO) * PASSO, h[v * (FITTO + 1) + u], -R + (gj + v / FITTO) * PASSO);
      uv.push((gi + u / FITTO) / LATO, 1 - (gj + v / FITTO) / LATO);
    }
    for (let v = 0; v < FITTO; v++) for (let u = 0; u < FITTO; u++) {
      const e = primo + v * (FITTO + 1) + u, f = e + FITTO + 1;
      idx.push(e, f, e + 1, e + 1, f, f + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, terra));
}

// le pedane: il piano ha lo stesso selciato dipinto, le alzate sono di pietra chiara
const pietra = new THREE.MeshLambertMaterial({ color: '#ddd6c6' });
const alzate = new THREE.MeshLambertMaterial({ color: '#8f887c', side: THREE.DoubleSide });
for (const livelli of pedane) {
  let sotto = 0;
  for (const { a, alto } of livelli) {
    const pos = [], uv = [], lati = [];
    const vertice = ([x, z]) => { pos.push(x, terreno(x, z) + alto, z); uv.push((x + R) / (2 * R), 1 - (z + R) / (2 * R)); };
    // triangoli spezzati finché sono piccoli, per seguire il terreno
    const spezza = (p, q, r, n) => {
      const m = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2];
      if (n) { const pq = m(p, q), qr = m(q, r), rp = m(r, p); for (const t of [[p, pq, rp], [pq, q, qr], [rp, qr, r], [pq, qr, rp]]) spezza(...t, n - 1); return; }
      const su = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) < 0;
      for (const v of su ? [p, q, r] : [p, r, q]) vertice(v);
    };
    const piatti = a.map(p => new THREE.Vector2(...p));
    for (const t of THREE.ShapeUtils.triangulateShape(piatti, [])) spezza(...t.map(i => a[i]), 4);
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
    for (const [p, materiale, mappa] of [[pos, ripiano ? terra : pietra, ripiano && uv], [lati, alzate]]) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      if (mappa) g.setAttribute('uv', new THREE.Float32BufferAttribute(mappa, 2));
      g.computeVertexNormals();
      scene.add(new THREE.Mesh(g, materiale));
    }
    sotto = alto;
  }
}

// ---- le case: le finestre le calcola la scheda grafica, da lontano sfumano
const intonaco = new THREE.MeshLambertMaterial({ vertexColors: true });
intonaco.onBeforeCompile = s => {
  s.uniforms.acceso = acceso;
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 muro;\nvarying vec3 vMuro;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMuro = muro;');
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float acceso;\nvarying vec3 vMuro;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 lume = vec3(0.0);
      if (vMuro.y >= 0.0) {
        vec2 c = vMuro.xy, f = fract(c), n = floor(c);
        vec2 passo = fwidth(c);
        float caso = fract(sin(dot(n + floor(vMuro.z + 0.5) * vec2(1.7, 3.1), vec2(12.9898, 78.233))) * 4375.85);
        float piano0 = 1.0 - step(1.0, c.y);
        vec2 lo = mix(vec2(0.3, 0.26), vec2(0.18, 0.0), piano0), hi = mix(vec2(0.7, 0.8), vec2(0.82, 0.72), piano0);
        vec2 dentro = smoothstep(lo - passo, lo + passo, f) * (1.0 - smoothstep(hi - passo, hi + passo, f));
        float lontano = clamp(max(passo.x, passo.y) * 1.8 - 0.35, 0.0, 1.0);
        float vetro = mix(dentro.x * dentro.y, 0.22, lontano);
        float cornice = (1.0 - lontano) * smoothstep(lo.x - 0.07 - passo.x, lo.x - 0.07 + passo.x, f.x) * (1.0 - smoothstep(hi.x + 0.07 - passo.x, hi.x + 0.07 + passo.x, f.x))
          * smoothstep(lo.y - 0.07, lo.y - 0.04, f.y) * (1.0 - smoothstep(hi.y + 0.05, hi.y + 0.08, f.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + 0.04, max(0.0, cornice - vetro) * 0.55);
        diffuseColor.rgb *= 1.0 - 0.22 * piano0;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.055, 0.095), vetro * 0.92);
        float quota = mix(0.14, 0.42, piano0);
        float on = mix(step(1.0 - quota, caso), quota, lontano);
        lume = acceso * vetro * on * mix(vec3(1.0, 0.62, 0.25), vec3(1.0, 0.85, 0.55), fract(caso * 7.0)) * 1.1;
        diffuseColor.rgb *= 0.86 + 0.14 * smoothstep(0.0, 1.6, c.y);
      }`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lume;');
};

const case_ = new THREE.Group();
scene.add(case_);
function costruisci() {
  for (const m of [...case_.children]) { m.geometry.dispose(); case_.remove(m); }
  const zone = new Map();
  edifici.forEach((b, n) => {
    b.h = altezza(b);
    const k = `${Math.floor(b.box[0] / 325)},${Math.floor(b.box[1] / 325)}`;
    let z = zone.get(k);
    if (!z) zone.set(k, z = { pos: [], nor: [], col: [], muro: [] });
    const tinta = caso(n), tipo = b.e.k;
    const parete = tipo === 1 ? PIETRA : tipo === 2 ? CAPANNONE : MURI[Math.floor(tinta * MURI.length)];
    const copertura = tipo === 2 || b.e.s === 0 ? (tipo === 2 ? LAMIERA : PIANO) : TETTI[Math.floor(caso(n, 9) * TETTI.length)];
    const alta = gronda(b), cima = b.suolo + alta;
    const piani = Math.max(1, Math.round(alta / (tipo === 1 ? 6 : 3.1)));
    const vertice = (x, y, zz, nx, ny, nz, c, u, v) => {
      z.pos.push(x, y, zz); z.nor.push(nx, ny, nz); z.col.push(c.r, c.g, c.b); z.muro.push(u, v, n % 997);
    };
    b.anelli.forEach((a, buco) => {
      let area = 0;
      for (let i = 0; i < a.length; i++) { const p = a[i], q = a[(i + 1) % a.length]; area += p[0] * q[1] - q[0] * p[1]; }
      const verso = (area > 0) === !buco ? 1 : -1;
      for (let i = 0; i < a.length; i++) {
        let p = a[i], q = a[(i + 1) % a.length];
        if (verso < 0) [p, q] = [q, p];
        const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
        if (l < 0.05) continue;
        const nx = dz / l, nz = -dx / l;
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
          vertice(a[0], b.sotto, a[1], nx, 0, nz, parete, u0, giu);
          vertice(a[0], cima, a[1], nx, 0, nz, parete, u0, su);
          vertice(c[0], b.sotto, c[1], nx, 0, nz, parete, u1, giu);
          vertice(c[0], b.sotto, c[1], nx, 0, nz, parete, u1, giu);
          vertice(a[0], cima, a[1], nx, 0, nz, parete, u0, su);
          vertice(c[0], cima, c[1], nx, 0, nz, parete, u1, su);
        }
      }
    });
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
  for (const z of zone.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(z.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(z.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(z.col, 3));
    g.setAttribute('muro', new THREE.Float32BufferAttribute(z.muro, 3));
    case_.add(new THREE.Mesh(g, intonaco));
  }
}

// ---- alberi e lampioni
function copie(geometria, materiale, posti, sistema) {
  const m = new THREE.InstancedMesh(geometria, materiale, posti.length), o = new THREE.Object3D();
  posti.forEach((p, i) => { sistema(o, p, i); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.computeBoundingSphere();
  scene.add(m);
  return m;
}
const alberi = coppie(dati.trees).filter(p => !monumenti?.occupato(...p));
copie(new THREE.IcosahedronGeometry(2.1, 1), new THREE.MeshLambertMaterial({ color: '#4d6440', flatShading: true }), alberi,
  (o, [x, z], i) => { const s = 0.7 + caso(i) * 0.7; o.position.set(x, suolo(x, z) + 1.6 + 1.9 * s, z); o.scale.set(s, s * 1.15, s); o.rotation.y = caso(i, 2) * 6; });
copie(new THREE.CylinderGeometry(0.12, 0.18, 2.6, 5), new THREE.MeshLambertMaterial({ color: '#4a3a2e' }), alberi,
  (o, [x, z]) => { o.scale.set(1, 1, 1); o.rotation.y = 0; o.position.set(x, suolo(x, z) + 1.3, z); });
const lampioni = [];
for (const s of strade) {
  if (s.type > 4) continue;
  let resto = 8;
  for (let i = 1; i < s.p.length; i++) {
    const [ax, az] = s.p[i - 1], [bx, bz] = s.p[i], l = Math.hypot(bx - ax, bz - az);
    for (; resto < l; resto += 30) {
      const t = resto / l, lato = s.w / 2 + 0.6;
      const x = ax + (bx - ax) * t - (bz - az) / l * lato, z = az + (bz - az) * t + (bx - ax) / l * lato;
      let libero = true;
      for (const w of muri.near(x, z, 0.5)) if (segmentDistance(x, z, ...w).d < 0.45) { libero = false; break; }
      if (libero && !sullaStrada(x, z, -0.2) && !monumenti?.occupato(x, z)) lampioni.push([x, z]);
    }
    resto -= l;
  }
}
copie(new THREE.CylinderGeometry(0.06, 0.09, 4.4, 5), new THREE.MeshLambertMaterial({ color: '#2c2f35' }), lampioni,
  (o, [x, z]) => o.position.set(x, suolo(x, z) + 2.2, z));
const vetroLampione = new THREE.MeshBasicMaterial({ color: '#ffcb7a', fog: false });
copie(new THREE.SphereGeometry(0.22, 8, 6), vetroLampione, lampioni, (o, [x, z]) => o.position.set(x, suolo(x, z) + 4.55, z));

// le vie percorse dai mezzi, per le case del gioco che devono lasciarle libere
const carrabili = strade.filter(s => s.type <= 4);
const vie = [...new Set(carrabili.map(s => s.w))].map(w => ({
  w, tratti: (x, z, r) => [...tratti.near(x, z, r)].filter(t => t.s.type <= 4 && t.s.w === w).map(t => [...t.a, ...t.b]),
}));
const disegnati = await monumenti?.costruisci(scene, vie).catch(e => { console.warn('monumenti', e); return null; });
if (disegnati) city.ingombri = monumenti.ingombri(suolo);        // a piedi si sale su quello che si vede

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
  terra.emissiveIntensity = s.acceso * 2.4;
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
const POSTI = [['Piazza Libertà', 0, 0]];
for (const [etichetta, nome, quanto] of [['Piazza Primo Maggio', 'Piazza Primo Maggio', 0.5], ['Castello (salita)', 'Salita al Castello', 0.15],
  ['Via Mercatovecchio', 'Via Mercatovecchio', 0.15], ['Via Manin', 'Via Daniele Manin', 0.2], ['Viale Trieste', 'Viale Trieste', 0.33]]) {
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
let largo = [0, 0, 0];
for (let x = -30; x <= 30; x += 5) for (let z = -30; z <= 30; z += 5) { const d = muroA(x, z, 25) - Math.hypot(x, z) * 0.1; if (d > largo[2]) largo = [x, z, d]; }
let guarda = [0, 0];
for (let k = 0; k < 24; k++) {
  const h = k * Math.PI / 12;
  let d = 3;
  while (d < 150 && muroA(largo[0] + Math.sin(h) * d, largo[1] + Math.cos(h) * d, 3) > 1.5) d += 2;
  if (d > guarda[1]) guarda = [h, d];
}
POSTI[0] = ['Piazza Libertà', largo[0], largo[1], guarda[0]];
POSTI.push(['Piazza Matteotti', -146, 31, Math.PI]);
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
const inCasa = griglia(12);
for (const b of edifici) inCasa.add(...b.box, b);
const coperto = (x, z) => soffitti.has(quadretto(x, z)) || [...inCasa.near(x, z, 0.1)].some(b => dentro(b.anelli[0], x, z));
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
const posa = (x, z, h, largo, avanti) => { const p = piazzola(x, z, h, largo, avanti); ride.place(p.x, p.z, p.heading); };
function vai(n) {
  const [, x, z, verso] = POSTI[n % POSTI.length];
  const r = city.nearestRoad(x, z, 300, s => s.type >= 1 && s.type <= 4);
  if (ride.flies) ride.place(x, z + 180, Math.PI);
  else if (n % POSTI.length === 0) posa(x, z, verso, 3.5);          // la prima cosa che si vede: più aria
  else if (verso !== undefined) posa(x, z, verso);
  else if (r) posa(r.x, r.z, r.heading);
  camPos = null;
}
$('btn-ride').onclick = () => { const id = Object.keys(MEZZI); scegli(id[(id.indexOf(mezzo) + 1) % id.length]); };
$('btn-cam').onclick = cambiaVista;
$('btn-road').onclick = tornaInStrada;
$('btn-luce').onclick = () => luce(stile === 'sera' ? 'giorno' : 'sera');
let posto = 0;
const prossimo = () => POSTI[(posto + 1) % POSTI.length][0];
$('btn-vai').textContent = `📍 Vai: ${prossimo()}`;
$('btn-vai').onclick = () => { posto = (posto + 1) % POSTI.length; vai(posto); $('btn-vai').textContent = `📍 Vai: ${prossimo()}`; };
// per confrontare i fotogrammi con e senza: la pagina si ricarica
$('btn-monumenti').textContent = `🏛️ Monumenti: ${monumenti ? 'sì' : 'no'}`;
$('btn-monumenti').onclick = () => { location.href = monumenti ? '?monumenti=no' : 'prova-osm.html'; };
$('btn-altezze').onclick = () => {
  lidar = !lidar;
  $('btn-altezze').textContent = lidar ? '📏 Altezze: LiDAR' : '📏 Altezze: OpenStreetMap';
  costruisci();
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
  return comandi.completa({
    steer: sterzo,
    pedal: giu('KeyW', 'ArrowUp'),
    brake: giu('KeyS', 'ArrowDown') || !ride.flies && !ride.skids && giu('Space'),
    hand: !!ride.skids && giu('Space'),
    up: giu('Space', 'KeyE'),
    down: giu('KeyQ'),
    sprint: giu('ShiftLeft', 'ShiftRight'),
  }, ride);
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

costruisci();
luce(stile);
for (const m of Object.values(MEZZI)) m.ride.object.visible = m.ride === ride;
ride.x = ride.z = 0;
vai(0);
comandi.mezzo(mezzo, ride);
$('attesa').remove();

altri = altriMezzi({ MEZZI, city, terreno: { x0: -R, z0: -R, nx: LATO + 1, nz: LATO + 1, cell: PASSO }, scene, camera, renderer, emi, comandi, tasti, avviso, scegli, ride: () => ride, mezzo: () => mezzo });
altri.cambia(mezzo);

// la luce e gli effetti del gioco (cielo e meteo veri, ombre, grafica): js/prova-effetti.js
const fx = effetti({ renderer, scene, camera, emi, sole, volta, acceso, terra, intonaco, vetroLampione, lampioni, case_, disegnati, city, mezzi: Object.values(MEZZI).map(m => m.ride.object) });

// minimappa, mappa grande e navigatore: js/prova-mappa.js
const carta = mappa({ dati, coppie, strade, edifici, city, scene, posti: POSTI, ride: () => ride, mezzo: () => mezzo, avviso,
  porta: (x, z) => {
    const r = city.nearestRoad(x, z, 250, s => s.type !== 0 && s.type !== 6);
    if (!r) return false;
    posa(r.x, r.z, r.heading, 0.8, 6); camPos = null;
    return true;
  } });

// auto, ciclisti e pedoni: js/prova-traffico.js (dopo gli effetti, che non li devono trattare da muri)
const giro = traffico({ strade, city, scene, avviso });

// per le prove automatiche
window.zona = { giro, carta, monumenti, terreno, lisce, scene, THREE, POSTI, city, coperto, soffitti, camera, renderer, scegli, luce: fx ? nome => fx.metti(nome === 'sera' ? 'blu' : nome) : luce, fx, vai, get ride() { return ride; }, vista: v => { vista = v; camPos = null; } };

let prima = performance.now(), fotogrammi = 0, daQuando = prima;
renderer.setAnimationLoop(ora => {
  const dt = Math.min(0.05, (ora - prima) / 1000);
  prima = ora;
  ride.update(dt, altri.input(leggi()));
  const lontano = Math.hypot(ride.x, ride.z);
  if (lontano > R - 60) { ride.x *= (R - 60) / lontano; ride.z *= (R - 60) / lontano; }      // oltre non c'è niente
  if (!altri.inquadra(dt, vista)) inquadra(dt, ora / 1000);
  altri.dopo(dt, vista);
  carta.aggiorna(dt);
  giro.aggiorna(dt, ride, mezzo, camera);
  volta.position.copy(camera.position);
  fx?.prima(dt, { ride, vista });
  renderer.render(scene, camera);
  fx?.dopo();
  $('speed').textContent = Math.round(Math.abs(ride.speed) * 3.6);
  fotogrammi++;
  if (ora - daQuando > 500) {
    $('fps').textContent = Math.round(fotogrammi * 1000 / (ora - daQuando));
    fotogrammi = 0; daQuando = ora;
    const s = sullaStrada(ride.x, ride.z, 3);
    $('street').textContent = s?.name || '';
  }
});
