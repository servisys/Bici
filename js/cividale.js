// Cividale: la forra del Natisone col Ponte del Diavolo, il Duomo col
// campanile, Palazzo Pretorio e Municipio coi portici. Modelli fatti su fotografie;
// quote di forra e ponte e altezze dal LiDAR (data/misure/cividale.json). Gli indici degli edifici valgono per il
// data/cividale.json attuale: se si rigenera, vanno ricontrollati.
import * as THREE from '../vendor/three.module.min.js';
import { Mesh, oriented, roof, lathe, box, rgb, hash } from './geom.js';
import { segmentDistance } from './data.js';

// questi li disegna questo file
const PROPRI = [1920, 1919, 1922, 1903, 1909];

// asse del ponte, da nord (centro) a sud (Borgo di Ponte)
const A = [50.6, 143.3], B = [65.6, 188.8];
const LEN = Math.hypot(B[0] - A[0], B[1] - A[1]);
const U = [(B[0] - A[0]) / LEN, (B[1] - A[1]) / LEN], N = [-U[1], U[0]];   // lungo il ponte e di lato
const HALF = 3.4;                              // mezza larghezza fra i parapetti
const DECK_N = -7.1, DECK_S = -6.7, WATER = -25.8;   // rive 131,3 e 131,7 m s.l.m., acqua 112,6
const BOX = { x0: -230, z0: -30, x1: 360, z1: 420 }, STEP = 2;

const inRing = (r, x, z) => {
  let odd = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
    if ((r[i + 1] > z) !== (r[j + 1] > z) && x < r[i] + (z - r[i + 1]) / (r[j + 1] - r[i + 1]) * (r[j] - r[i])) odd = !odd;
  return odd;
};
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
// posizione lungo il ponte e scostamento laterale
const onAxis = (x, z) => [(x - A[0]) * U[0] + (z - A[1]) * U[1], (x - A[0]) * N[0] + (z - A[1]) * N[1]];
const deckY = s => DECK_N + (DECK_S - DECK_N) * Math.max(0, Math.min(1, s / LEN));

// Prima di costruire la città: il terreno del modello è a maglie di 25 m e la
// forra non c'è. Attorno al ponte lo si rifà su una griglia di 2 m.
export function cividaleTerrain(city) {
  for (const i of PROPRI) city.buildings[i].skip = true;
  const areas = city.areas.filter(a => a.kind === 'water' && a.box[2] > BOX.x0 && a.box[0] < BOX.x1 && a.box[3] > BOX.z0 && a.box[1] < BOX.z1);
  for (const a of areas) a.own = true;          // l'acqua generica non deve colare giù per le pareti
  const rivers = areas.map(a => a.rings[0]);
  const wet = (x, z) => rivers.some(r => inRing(r, x, z));
  const edges = [];
  for (const r of rivers)
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length, s = [r[i], r[i + 1], r[j], r[j + 1]];
      const len = Math.hypot(s[2] - s[0], s[3] - s[1]);
      if (len < 0.3) continue;
      const nx = -(s[3] - s[1]) / len, nz = (s[2] - s[0]) / len, mx = (s[0] + s[2]) / 2, mz = (s[1] + s[3]) / 2;
      const left = wet(mx + nx * 0.6, mz + nz * 0.6), right = wet(mx - nx * 0.6, mz - nz * 0.6);
      if (left === right) continue;                 // il confine fra due pezzi dello stesso fiume
      edges.push({ s, land: left ? [-nx, -nz] : [nx, nz] });
    }
  const dem = city.ground;
  const nx = Math.round((BOX.x1 - BOX.x0) / STEP) + 1, nz = Math.round((BOX.z1 - BOX.z0) / STEP) + 1;
  const H = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x = BOX.x0 + i * STEP, z = BOX.z0 + j * STEP;
      let h = dem(x, z), d = Infinity;
      for (const e of edges) d = Math.min(d, segmentDistance(x, z, ...e.s).d);
      // si scava anche un paio di metri oltre la riva: la scarpata resta nascosta dietro la roccia
      if (wet(x, z) || d < 2) h = WATER - 1.5;
      else {
        // il ciglio della forra: a nord un po' più alto che a sud
        const north = (z - 195) + (x + 100) * 0.38 < 0, level = north ? DECK_N : DECK_S;
        const [s, o] = onAxis(x, z), ramp = Math.abs(o) < 12 && s > -40 && s < LEN + 40;
        if (ramp) h += (level - h) * smooth((12 - Math.abs(o)) / 6) * smooth((40 + Math.min(s, LEN - s)) / 25);
        else if (h < level) h += (level - h) * smooth((110 - d) / 70);
      }
      // ai bordi del riquadro si torna al terreno di prima
      const w = smooth(Math.min(x - BOX.x0, BOX.x1 - x, z - BOX.z0, BOX.z1 - z) / 40);
      H[j * nx + i] = dem(x, z) + (h - dem(x, z)) * w;
    }
  city.ground = (x, z) => {
    if (x <= BOX.x0 || x >= BOX.x1 - STEP || z <= BOX.z0 || z >= BOX.z1 - STEP) return dem(x, z);
    const gx = (x - BOX.x0) / STEP, gz = (z - BOX.z0) / STEP, i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * nx + i;
    const a = H[k], b = H[k + 1], c = H[k + nx], d = H[k + nx + 1];
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  };
  city.gorge = { box: BOX, edges, wet, rivers };
  // il fiume qui lo disegna questo file: le linee d'acqua generiche colerebbero giù per le pareti
  city.waterways = city.waterways.filter(w => {
    for (let i = 0; i < w.pts.length; i += 2) if (wet(w.pts[i], w.pts[i + 1])) return false;
    return true;
  });
  city.trees = city.trees.filter((v, i, a) => !wet(a[i - i % 2], a[i - i % 2 + 1]));
}

// sul ponte si sta sull'impalcato, non in fondo al fiume
export function cividaleDeck(city) {
  const below = city.height;
  city.height = (x, z) => {
    const [s, o] = onAxis(x, z);
    return s > -5.5 && s < LEN + 1 && Math.abs(o) < HALF + 0.3 ? deckY(s) : below(x, z);
  };
}

const P2 = (x, z) => new THREE.Vector2(x, z);
const wallSeg = (city, ax, az, bx, bz) => {
  const s = [ax, az, bx, bz];
  s.open = []; s.solid = true;
  city.walls.add(...s, s);
};

// ---- la forra: pareti di roccia, acqua verde, massi e cespugli
function gorge(city, M, scene) {
  const { edges, rivers } = city.gorge;
  const ROCK = ['#b9ae98', '#a89d88', '#c6bca6', '#948a76'].map(rgb), LEAF = ['#4f6b32', '#66803c', '#3f5a2c', '#7a8a3e'].map(rgb);
  const bush = (x, y, z, r, k) => {
    const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position, idx = g.index;
    const n = idx ? idx.count : p.count;
    for (let i = 0; i < n; i += 3) {
      const v = [0, 1, 2].map(j => { const a = idx ? idx.getX(i + j) : i + j; return [x + p.getX(a), y + p.getY(a) * 0.75, z + p.getZ(a)]; });
      M.plain.tri(...v, LEAF[k % LEAF.length]);
    }
    g.dispose();
  };
  for (const { s, land } of edges) {
    const [ax, az, bx, bz] = s, len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len / 4));
    // solo dove il terreno è stato scavato
    const inside = (x, z) => x > BOX.x0 + 30 && x < BOX.x1 - 30 && z > BOX.z0 + 30 && z < BOX.z1 - 30;
    if (!inside((ax + bx) / 2, (az + bz) / 2)) continue;
    const at = k => {
      const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
      const jut = (hash(x * 3, z * 5) % 17) / 10;           // sporgenze della roccia
      // sotto il ponte il ciglio resta più basso dell'impalcato, o spunterebbe in mezzo alla strada
      const [sb, ob] = onAxis(x, z), under = Math.abs(ob) < 10 && sb > -16 && sb < LEN + 12;
      const top = city.ground(x + land[0] * 5, z + land[1] * 5) + (under ? -0.3 : 0.12);
      return {
        foot: [x - land[0] * (1.8 + jut), WATER - 1.5, z - land[1] * (1.8 + jut)],
        mid: [x - land[0] * jut * 1.3, (WATER + top) / 2, z - land[1] * jut * 1.3],
        lip: [x - land[0] * 0.4, top, z - land[1] * 0.4],
        back: [x + land[0] * 5, top, z + land[1] * 5],
      };
    };
    for (let k = 0; k < n; k++) {
      const p = at(k), q = at(k + 1), h = hash(p.lip[0], p.lip[2]);
      M.stone.quad(p.foot, q.foot, q.mid, p.mid, ROCK[h % 4], [0, 0, 1, 0, 1, 2, 0, 2]);
      M.stone.quad(p.mid, q.mid, q.lip, p.lip, ROCK[(h >> 2) % 4], [0, 0, 1, 0, 1, 2, 0, 2]);
      M.plain.top(p.lip, q.lip, q.back, LEAF[1]);
      M.plain.top(p.lip, q.back, p.back, LEAF[1]);
      const [s0] = onAxis(p.lip[0], p.lip[2]), [, o0] = onAxis(p.lip[0], p.lip[2]);
      if (Math.abs(o0) < 8 && s0 > -12 && s0 < LEN + 12) continue;      // davanti al ponte niente verde
      if (h % 2 === 0) bush(p.lip[0], p.lip[1] - 0.6, p.lip[2], 1 + (h % 12) / 10, h);
      if (h % 3 === 0) bush(p.mid[0], p.mid[1] + (h % 70) / 10 - 4, p.mid[2], 0.8 + (h % 9) / 10, h >> 1);
    }
  }
  // l'acqua
  const water = new THREE.MeshLambertMaterial({ color: '#2f9c86', emissive: '#0b342f', transparent: true, opacity: 0.9, side: THREE.DoubleSide });
  for (const r of rivers) {
    const ring = oriented(r, false), pos = [];
    for (const t of THREE.ShapeUtils.triangulateShape(ring, []))
      for (const k of t) pos.push(ring[k].x, WATER, ring[k].y);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, water));
  }
}

// un masso: cupola irregolare
function rock(M, x, y, z, r, h) {
  const sides = 11, rings = [[1, 0], [0.96, 0.4], [0.72, 0.78], [0.35, 1]];
  const P = (k, i) => {
    const a = i / sides * Math.PI * 2, n = 0.8 + (hash(i % sides * 13 + k * 7 + x, z + k) % 40) / 100;
    return [x + Math.cos(a) * r * rings[k][0] * n, y + h * rings[k][1], z + Math.sin(a) * r * rings[k][0] * n];
  };
  const c = ['#c3b9a3', '#aaa08c', '#d0c7b2'].map(rgb);
  for (let k = 0; k + 1 < rings.length; k++)
    for (let i = 0; i < sides; i++) M.stone.quad(P(k, i + 1), P(k, i), P(k + 1, i), P(k + 1, i + 1), c[(i + k) % 3]);
  for (let i = 0; i < sides; i++) M.stone.tri(P(3, i + 1), P(3, i), [x, y + h * 1.07, z], c[1]);
}

// ---- il Ponte del Diavolo: due arcate diseguali e il pilone sullo sperone
function bridge(city, M) {
  const STONE = rgb('#d9d2c2'), DARK = rgb('#a59e90'), COBBLE = rgb('#8f8a85'), SLAB = rgb('#c9c3b6'), IRON = rgb('#2f3236'), GLOBE = rgb('#fff6dc');
  const P = (s, o, y) => [A[0] + U[0] * s + N[0] * o, y, A[1] + U[1] * s + N[1] * o];
  const W = HALF + 0.45;                              // filo esterno dei parapetti
  const strip = (mesh, s0, s1, o0, o1, y0, y1, color) => {
    mesh.top(P(s0, o0, y0), P(s1, o0, y1), P(s1, o1, y1), color);
    mesh.top(P(s0, o0, y0), P(s1, o1, y1), P(s0, o1, y0), color);
  };
  for (let s = -5.5; s < LEN; s += 3) {
    const e = Math.min(LEN, s + 3), y0 = deckY(s), y1 = deckY(e);
    strip(M.stone, s, e, -HALF + 1, HALF - 1, y0 + 0.02, y1 + 0.02, COBBLE);
    for (const side of [-1, 1]) {
      strip(M.stone, s, e, side * (HALF - 1), side * HALF, y0 + 0.06, y1 + 0.06, SLAB);
      // parapetto pieno: faccia interna, faccia esterna e copertina
      M.stone.quad(P(s, side * HALF, y0), P(e, side * HALF, y1), P(e, side * HALF, y1 + 1.05), P(s, side * HALF, y0 + 1.05), STONE, [s / 3, 0, e / 3, 0, e / 3, 0.4, s / 3, 0.4]);
      M.stone.quad(P(s, side * W, y0 - 0.9), P(e, side * W, y1 - 0.9), P(e, side * W, y1 + 1.05), P(s, side * W, y0 + 1.05), STONE, [s / 3, 0, e / 3, 0, e / 3, 0.8, s / 3, 0.8]);
      strip(M.stone, s, e, side * (HALF - 0.08), side * (W + 0.1), y0 + 1.1, y1 + 1.1, SLAB);
    }
  }
  for (const side of [-1, 1]) {
    wallSeg(city, ...[P(0.5, side * HALF, 0), P(LEN - 0.5, side * HALF, 0)].flatMap(p => [p[0], p[2]]));
    for (let s = 4; s < LEN; s += 9) {                 // lampioni a globo
      const [x, , z] = P(s, side * (HALF + 0.2), 0), y = deckY(s);
      lathe(M.plain, x, z, y + 1.1, [[0.09, 0], [0.05, 2.4]], IRON, 6);
      lathe(M.plain, x, z, y + 3.5, [[0.05, 0], [0.24, 0.12], [0.3, 0.32], [0.24, 0.52], [0.05, 0.62]], GLOBE, 10);
    }
  }
  // fianchi e intradosso: sotto l'impalcato tutto pieno, tranne le due arcate
  const PIER = 25.5, arches = [[2.5, PIER - 1.7, 13.5], [PIER + 1.7, 40.5, 10]];    // inizio, fine, freccia
  const soffit = s => {
    for (const [s0, s1, rise] of arches)
      if (s > s0 && s < s1) {
        const t = (s - s0) / (s1 - s0) * 2 - 1, crown = deckY((s0 + s1) / 2) - 2.2;
        return crown - rise + rise * Math.sqrt(1 - t * t);
      }
    return null;
  };
  const cuts = new Set([-5.5, LEN, ...arches.flatMap(([a, b]) => [a, b])]);
  for (let s = -5.5; s < LEN; s += 1) cuts.add(s);
  const list = [...cuts].sort((a, b) => a - b);
  for (let k = 0; k + 1 < list.length; k++) {
    const s = list[k], e = list[k + 1], m = (s + e) / 2, open = soffit(m) !== null;
    const low = t => open ? soffit(Math.max(s + 1e-3, Math.min(e - 1e-3, t))) : WATER - 1.5;
    const y0 = low(s), y1 = low(e);
    for (const side of [-1, 1])
      M.stone.quad(P(s, side * W, y0), P(e, side * W, y1), P(e, side * W, deckY(e) - 0.9), P(s, side * W, deckY(s) - 0.9), STONE,
        [s / 3, y0 / 3, e / 3, y1 / 3, e / 3, deckY(e) / 3, s / 3, deckY(s) / 3]);
    if (open) {
      M.stone.quad(P(s, -W, y0), P(e, -W, y1), P(e, W, y1), P(s, W, y0), DARK);
      for (const side of [-1, 1])                       // ghiera chiara dell'arco
        M.stone.quad(P(s, side * (W + 0.12), y0), P(e, side * (W + 0.12), y1), P(e, side * (W + 0.12), y1 + 0.7), P(s, side * (W + 0.12), y0 + 0.7), SLAB);
    }
  }
  // fianchi delle arcate, spallone del pilone coi contrafforti
  for (const [s0, s1] of arches)
    for (const s of [s0, s1]) M.stone.quad(P(s, -W, WATER - 1.5), P(s, W, WATER - 1.5), P(s, W, soffit(s + (s === s0 ? 1e-3 : -1e-3))), P(s, -W, soffit(s + (s === s0 ? 1e-3 : -1e-3))), DARK);
  const [px, , pz] = P(PIER, 0, 0), turn = Math.atan2(U[1], U[0]);
  for (const side of [-1, 1]) {
    const [x, , z] = P(PIER, side * (W + 0.3), 0);
    box(M.stone, x, WATER + 3, z, 2.6, deckY(PIER) + 1.1 - WATER - 3, 0.8, STONE, turn);
  }
  rock(M, px, WATER - 1.5, pz, 7.5, 9);
  for (const [s, o, r] of [[18, 14, 2.6], [33, 19, 1.7], [20, -16, 3.2], [28, -26, 1.4], [12, 30, 2], [31, -9, 1.2]]) {
    const [x, , z] = P(s, o, 0);
    rock(M, x, WATER - 1.2, z, r, r * 0.9);
  }
}

// ---- un palazzo su pianta vera, con o senza portici sui lati indicati
// stile: muro, mesh ('plain' | 'brick' | 'stone'), h, portico (lati: indici), arco (altezza), finestre
function palazzo(city, M, i, st) {
  const ring = oriented(city.buildings[i].rings[0], false);
  let lo = Infinity, hi = -Infinity;
  for (const p of ring) { const y = city.height(p.x, p.y); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  const wall = M[st.mesh || 'plain'], color = rgb(st.color), trim = rgb(st.trim || '#e3ddcd'), glass = rgb('#2f3a44'), shutter = rgb(st.scuri || '#4a5a48');
  const top = hi + st.h;
  const area = THREE.ShapeUtils.area(ring);
  ring.forEach((p, k) => {
    const q = ring[(k + 1) % ring.length], len = p.distanceTo(q);
    if (len < 0.4) return;
    const d = q.clone().sub(p).divideScalar(len), out = P2(d.y, -d.x).multiplyScalar(area > 0 ? 1 : -1);
    const at = (t, off) => p.clone().addScaledVector(d, t).addScaledVector(out, off);
    const rect = (mesh, t0, t1, y0, y1, off, c) => {
      const a = at(t0, off), b = at(t1, off);
      mesh.quad([a.x, y0, a.y], [b.x, y0, b.y], [b.x, y1, b.y], [a.x, y1, a.y], c, [t0 / 3, y0 / 3, t1 / 3, y0 / 3, t1 / 3, y1 / 3, t0 / 3, y1 / 3]);
    };
    const porch = st.portico?.includes(k), arco = st.arco || 6;
    const n = Math.max(1, Math.round(len / (st.passo || 3.6))), bay = len / n;
    if (porch) {
      // pilastri e archi sul filo, muro arretrato, soffitto
      const DEEP = 3.5, floor = city.height((p.x + q.x) / 2, (p.y + q.y) / 2), spring = floor + arco * 0.62;
      for (let b = 0; b <= n; b++) {
        const t = Math.max(0.35, Math.min(len - 0.35, b * bay)), c = at(t, -0.35);
        box(M.stone, c.x, lo - 0.3, c.y, 0.7, spring - lo + 0.3, 0.7, trim, Math.atan2(d.y, d.x));
        wallSeg(city, at(t - 0.35, -0.35).x, at(t - 0.35, -0.35).y, at(t + 0.35, -0.35).x, at(t + 0.35, -0.35).y);
      }
      for (let b = 0; b < n; b++) {
        const t0 = b * bay, r = bay / 2 - 0.35, c = t0 + bay / 2, S = 10;
        const curve = t => spring + Math.min(arco * 0.34, r * (st.acuto ? 1.3 : 1)) * (st.acuto ? Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t - c) / r, 1.6)), 0.75) : Math.sqrt(Math.max(0, 1 - ((t - c) / r) ** 2)));
        const pts = [t0, ...Array.from({ length: S + 1 }, (_, s) => c - r + 2 * r * s / S), t0 + bay];
        for (let s = 0; s + 1 < pts.length; s++) {
          const a = at(pts[s], 0), e = at(pts[s + 1], 0), h0 = s === 0 ? spring : curve(pts[s]), h1 = s + 2 === pts.length ? spring : curve(pts[s + 1]);
          wall.quad([a.x, h0, a.y], [e.x, h1, e.y], [e.x, floor + arco, e.y], [a.x, floor + arco, a.y], color,
            [pts[s] / 3, h0 / 3, pts[s + 1] / 3, h1 / 3, pts[s + 1] / 3, (floor + arco) / 3, pts[s] / 3, (floor + arco) / 3]);
        }
      }
      const back = [at(0, -DEEP), at(len, -DEEP)], inside = color.clone().multiplyScalar(0.8);
      rect(M.plain, 0, len, lo - 0.3, floor + arco, -DEEP, inside);
      wallSeg(city, back[0].x, back[0].y, back[1].x, back[1].y);
      const a = at(0, 0), e = at(len, 0);
      M.plain.quad([a.x, floor + arco - 0.05, a.y], [e.x, floor + arco - 0.05, e.y], [back[1].x, floor + arco - 0.05, back[1].y], [back[0].x, floor + arco - 0.05, back[0].y], inside);
      for (let b = 0; b < n; b++) {                      // porte e finestre in fondo
        rect(M.plain, b * bay + bay / 2 - 0.6, b * bay + bay / 2 + 0.6, floor, floor + (b % 2 ? 3 : 2.4), -DEEP + 0.06, glass);
      }
      rect(wall, 0, len, floor + arco, top, 0, color);
      rect(M.stone, -0.1, len + 0.1, floor + arco, floor + arco + 0.35, 0.12, trim);
    } else {
      rect(wall, 0, len, lo - 0.3, top, 0, color);
      wallSeg(city, p.x, p.y, q.x, q.y);
    }
    rect(M.stone, -0.15, len + 0.15, top - 0.35, top, 0.18, trim);
    if (len < 4 || st.cieco) return;
    // finestre ai piani
    const base = hi + (porch ? arco + 1.4 : st.piano || 1.2), floors = Math.floor((top - base - 0.8) / 3.4) + 1;
    for (let b = 0; b < n; b++)
      for (let f = 0; f < floors; f++) {
        const c = b * bay + bay / 2, y = base + f * 3.4, w = st.bifore ? 0.8 : 0.55, hh = Math.min(1.9, top - 0.6 - y);
        if (hh < 1) continue;
        rect(M.stone, c - w - 0.18, c + w + 0.18, y - 0.18, y + hh + 0.18, 0.05, trim);
        rect(M.plain, c - w, c + w, y, y + hh, 0.09, glass);
        if (st.bifore) {
          rect(M.stone, c - 0.07, c + 0.07, y, y + hh, 0.12, trim);
          for (const s of [-1, 1]) {                     // due archetti
            const m = at(c + s * w / 2, 0.08);
            for (let k = 0; k < 6; k++) {
              const u0 = k / 6 * Math.PI, u1 = (k + 1) / 6 * Math.PI, V = u => { const v = at(c + s * w / 2 + Math.cos(u) * w / 2, 0.09); return [v.x, y + hh + Math.sin(u) * w / 2, v.y]; };
              M.plain.tri([m.x, y + hh, m.y], V(u0), V(u1), glass);
            }
          }
        } else if (st.scuri) for (const s of [-1, 1]) rect(M.plain, c + s * w, c + s * (w + 0.55), y, y + hh, 0.1, shutter);
      }
  });
  roof(M.tiles, M.plain, ring, [], top, rgb('#a5533a'), { depth: st.falda || 4, slope: 0.34, eave: 0.6 });
}

// ---- il Duomo e il campanile
function duomo(city, M) {
  const p = [25, 29], q = [36, 56], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const d = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], n = [-d[1], d[0]];       // n: fuori dalla facciata
  if (n[0] > 0) { n[0] = -n[0]; n[1] = -n[1]; }
  const y0 = Math.min(city.height(...p), city.height(...q));
  // facciata, navate e campanile sulle quote del LiDAR (data/misure/cividale.json, "Duomo, tetti"):
  // il disegno della facciata, alto 25,6, va in scala fino al coronamento a 31,4
  const K = 31.4 / 25.6;
  const at = (u, y, off = 0) => [p[0] + d[0] * u + n[0] * off, y0 + y * K, p[1] + d[1] * u + n[1] * off];
  const WHITE = rgb('#eae6da'), TRIM = rgb('#d3cdbd'), CREAM = rgb('#e6c9a8'), DARK = rgb('#2c2a2a'), WOOD = rgb('#57432f'), ROSA = rgb('#d9b39c');
  const rect = (mesh, u0, u1, a, b, off, c) => mesh.quad(at(u0, a, off), at(u1, a, off), at(u1, b, off), at(u0, b, off), c,
    [u0 / 3, a / 3, u1 / 3, a / 3, u1 / 3, b / 3, u0 / 3, b / 3]);
  const disc = (u, y, r, off, c) => {
    for (let k = 0; k < 20; k++) {
      const a = k / 20 * Math.PI * 2, b = (k + 1) / 20 * Math.PI * 2;
      M.plain.tri(at(u, y, off), at(u + Math.cos(a) * r, y + Math.sin(a) * r / K, off), at(u + Math.cos(b) * r, y + Math.sin(b) * r / K, off), c);
    }
  };
  // facciata bassa, cornice, parte alta col timpano e le due volute
  rect(M.stone, 0, L, -0.6, 13, 0, WHITE);
  rect(M.stone, -0.3, L + 0.3, 12.8, 13.5, 0.3, TRIM);
  rect(M.stone, -0.1, L + 0.1, -0.2, 0.9, 0.12, TRIM);
  const c0 = 7.7, c1 = 21.5, mid = L / 2;                // la navata centrale, larga 14 m
  rect(M.stone, c0, c1, 13.4, 21.8, 0, WHITE);
  for (const u of [c0, c1 - 0.6]) rect(M.stone, u, u + 0.6, 13.4, 21.8, 0.18, TRIM);
  rect(M.stone, c0 - 0.4, c1 + 0.4, 21.6, 22.3, 0.35, TRIM);
  M.stone.tri(at(c0 - 0.4, 22.3, 0.2), at(c1 + 0.4, 22.3, 0.2), at(mid, 25.2, 0.2), WHITE);
  for (const [a, b] of [[c0 - 0.6, mid], [c1 + 0.6, mid]])
    M.stone.quad(at(a, 22.3, 0.4), at(b, 25.2, 0.4), at(b, 25.6, 0.4), at(a, 22.7, 0.4), TRIM);
  for (const [edge, inner] of [[0.2, c0], [L - 0.2, c1]]) {          // volute: curve rientranti
    const S = 14, curve = t => [edge + (inner - edge) * t, 13.5 + 6.6 * Math.pow(t, 2.4)];
    for (let k = 0; k < S; k++) {
      const [u0, h0] = curve(k / S), [u1, h1] = curve((k + 1) / S);
      M.stone.quad(at(u0, 13.4), at(u1, 13.4), at(u1, h1), at(u0, h0), WHITE);
      M.stone.quad(at(u0, h0, 0.25), at(u1, h1, 0.25), at(u1, h1 + 0.4, 0.25), at(u0, h0 + 0.4, 0.25), TRIM);
    }
  }
  // trifora
  rect(M.stone, mid - 3.2, mid + 3.2, 13.8, 18.4, 0.12, TRIM);
  for (const k of [-1, 0, 1]) {
    rect(M.plain, mid + k * 2 - 0.65, mid + k * 2 + 0.65, 14.4, 16.8, 0.16, DARK);
    disc(mid + k * 2, 16.8, 0.65, 0.17, DARK);
  }
  rect(M.stone, mid - 3.6, mid + 3.6, 18.2, 18.8, 0.3, TRIM);
  // i due rosoni
  for (const u of [L * 0.19, L * 0.83]) {
    disc(u, 9.4, 2.1, 0.08, TRIM);
    disc(u, 9.4, 1.55, 0.14, DARK);
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 4, x = Math.cos(a) * 1.55, y = Math.sin(a) * 1.55, w = 0.06;
      M.plain.quad(at(u - x - Math.sin(a) * w, 9.4 - y + Math.cos(a) * w, 0.18), at(u - x + Math.sin(a) * w, 9.4 - y - Math.cos(a) * w, 0.18),
        at(u + x + Math.sin(a) * w, 9.4 + y - Math.cos(a) * w, 0.18), at(u + x - Math.sin(a) * w, 9.4 + y + Math.cos(a) * w, 0.18), TRIM);
    }
  }
  // tre portali ad arco acuto
  const portal = (u, w, h, peak) => {
    rect(M.stone, u - w - 0.45, u + w + 0.45, 0, h, 0.14, TRIM);
    M.stone.tri(at(u - w - 0.45, h, 0.14), at(u + w + 0.45, h, 0.14), at(u, h + peak + 0.6, 0.14), TRIM);
    M.plain.tri(at(u - w, h + 0.15, 0.18), at(u + w, h + 0.15, 0.18), at(u, h + peak, 0.18), ROSA);
    rect(M.plain, u - w, u + w, 0, h - 0.25, 0.18, WOOD);
    rect(M.plain, u - 0.04, u + 0.04, 0, h - 0.25, 0.2, DARK);
  };
  portal(mid, 1.45, 5.4, 3);
  portal(L * 0.16, 0.95, 3.6, 2);
  portal(L * 0.84, 0.95, 3.6, 2);
  for (const u of [mid - 2.6, mid + 2.6]) {               // i due cipressini in vaso
    const [x, , z] = at(u, 0, 1);
    lathe(M.plain, x, z, y0, [[0.35, 0], [0.4, 0.5], [0.42, 0.6], [0.05, 2.6]], rgb('#2f4a2a'), 8);
  }

  // corpo della chiesa: fianchi color crema, navata più alta col suo tetto
  const ring = oriented(city.buildings[1920].rings[0], false), area = THREE.ShapeUtils.area(ring);
  const base = city.height(60, 30) - 1.5;
  ring.forEach((a, k) => {
    const b = ring[(k + 1) % ring.length];
    wallSeg(city, a.x, a.y, b.x, b.y);
    if (segmentDistance((a.x + b.x) / 2, (a.y + b.y) / 2, ...p, ...q).d < 1.5) return;      // lì c'è la facciata
    M.plain.wall(a, b, base, y0 + 16.3, CREAM);
    const len = a.distanceTo(b);
    if (len < 8) return;
    const e = b.clone().sub(a).divideScalar(len), o = P2(e.y, -e.x).multiplyScalar(area > 0 ? 1 : -1);
    const W = (t, y, off) => [a.x + e.x * t + o.x * off, y0 + y, a.y + e.y * t + o.y * off];
    M.stone.quad(W(0, 15.6, 0.25), W(len, 15.6, 0.25), W(len, 16.3, 0.25), W(0, 16.3, 0.25), TRIM);
    for (let t = 6; t < len - 3; t += 11) {               // finestre alte e strette
      M.plain.quad(W(t - 0.65, 5, 0.06), W(t + 0.65, 5, 0.06), W(t + 0.65, 12.5, 0.06), W(t - 0.65, 12.5, 0.06), DARK);
      for (let s = 0; s < 8; s++) {
        const u0 = s / 8 * Math.PI, u1 = (s + 1) / 8 * Math.PI;
        M.plain.tri(W(t, 12.5, 0.06), W(t + Math.cos(u0) * 0.65, 12.5 + Math.sin(u0) * 0.65, 0.06), W(t + Math.cos(u1) * 0.65, 12.5 + Math.sin(u1) * 0.65, 0.06), DARK);
      }
    }
  });
  roof(M.tiles, M.plain, ring, [], y0 + 16.3, rgb('#a5533a'), { depth: 7, slope: 0.4, eave: 0.4 });
  const back = [-n[0], -n[1]];
  const V = (u, v) => P2(p[0] + d[0] * u + back[0] * v, p[1] + d[1] * u + back[1] * v);
  const R = (v, y, u) => { const w = V(u, v); return [w.x, y0 + y, w.y]; };
  // un corpo alto sulla navata, col tetto a due falde: la navata e, in fondo, la parte che sale di più
  const alto = (v0, v1, sotto, gronda, colmo, davanti) => {
    const giro = [V(c0, v0), V(c1, v0), V(c1, v1), V(c0, v1)];
    for (let k = davanti ? 0 : 1; k < 4; k++) M.brick.wall(giro[k], giro[(k + 1) % 4], y0 + sotto, y0 + gronda, rgb('#f2ddc8'));
    for (const u of [c0 - 0.4, c1 + 0.4])
      M.tiles.quad(R(v0, gronda, u), R(v1, gronda, u), R(v1, colmo, mid), R(v0, colmo, mid), rgb('#a5533a'), [0, 0, 20, 0, 20, 3, 0, 3]);
    for (const v of davanti ? [v0, v1] : [v1]) M.brick.tri(R(v, gronda, c0), R(v, gronda, c1), R(v, colmo, mid), rgb('#f2ddc8'));
  };
  alto(0.3, 50, 16.3, 23.1, 25.9, false);
  alto(50, 61, 16.3, 28.2, 31.1, true);

  // campanile: pietra a corsi, riquadro bianco con l'orologio, bifore in cima
  const c = city.buildings[1919].rings[0];
  let cx = 0, cz = 0;
  for (let k = 0; k < c.length; k += 2) { cx += c[k] * 2 / c.length; cz += c[k + 1] * 2 / c.length; }
  const turn = Math.atan2(d[1], d[0]), S = 9.4, STONE = rgb('#b4ab99'), LIGHT = rgb('#d8d2c2');
  box(M.stone, cx, y0 - 1, cz, S, 33, S, STONE, turn);
  for (const h of [0, 9, 17, 25, 31]) box(M.stone, cx, y0 + h, cz, S + 0.5, 0.5, S + 0.5, LIGHT, turn);
  const faces = [n, back, d, [-d[0], -d[1]]];
  for (const f of faces) {
    const t = [-f[1], f[0]];
    const F = (a, y, off = 0) => [cx + f[0] * (S / 2 + off) + t[0] * a, y0 + y, cz + f[1] * (S / 2 + off) + t[1] * a];
    for (const a of [-S / 2 + 0.45, S / 2 - 0.45]) M.stone.quad(F(a - 0.45, -1, 0.1), F(a + 0.45, -1, 0.1), F(a + 0.45, 31, 0.1), F(a - 0.45, 31, 0.1), LIGHT);
    M.plain.quad(F(-3.2, 22, 0.15), F(3.2, 22, 0.15), F(3.2, 30, 0.15), F(-3.2, 30, 0.15), WHITE);
    for (const [r, color, off] of [[2.5, TRIM, 0.2], [1.9, WHITE, 0.24], [0.25, DARK, 0.3]])
      for (let k = 0; k < 20; k++) {
        const a = k / 20 * Math.PI * 2, b = (k + 1) / 20 * Math.PI * 2;
        M.plain.tri(F(0, 26, off), F(Math.cos(a) * r, 26 + Math.sin(a) * r, off), F(Math.cos(b) * r, 26 + Math.sin(b) * r, off), color);
      }
    M.plain.quad(F(-0.08, 26, 0.32), F(0.08, 26, 0.32), F(0.08, 27.6, 0.32), F(-0.08, 27.6, 0.32), DARK);
    M.plain.quad(F(0, 25.92, 0.32), F(1.2, 25.92, 0.32), F(1.2, 26.08, 0.32), F(0, 26.08, 0.32), DARK);
    for (const a of [-2.1, 2.1]) {                        // bifora
      M.plain.quad(F(a - 1.3, 32.2, 0.1), F(a + 1.3, 32.2, 0.1), F(a + 1.3, 35.4, 0.1), F(a - 1.3, 35.4, 0.1), DARK);
      for (let k = 0; k < 10; k++) {
        const u0 = k / 10 * Math.PI, u1 = (k + 1) / 10 * Math.PI;
        M.plain.tri(F(a, 35.4, 0.1), F(a + Math.cos(u0) * 1.3, 35.4 + Math.sin(u0) * 1.3, 0.1), F(a + Math.cos(u1) * 1.3, 35.4 + Math.sin(u1) * 1.3, 0.1), DARK);
      }
    }
  }
  box(M.stone, cx, y0 + 32, cz, S, 6, S, STONE, turn);
  box(M.stone, cx, y0 + 37.8, cz, S + 1, 0.6, S + 1, LIGHT, turn);
  lathe(M.tiles, cx, cz, y0 + 38.4, [[S * 0.76, 0], [0.1, 40.4 - y0 - 38.4]],      // cima a 178,8 m s.l.m.
    rgb('#a5533a'), 4, turn + Math.PI / 4);
  const cr = oriented(c, false);
  cr.forEach((a, k) => wallSeg(city, a.x, a.y, cr[(k + 1) % cr.length].x, cr[(k + 1) % cr.length].y));
}

// la statua di Giulio Cesare sul suo piedistallo, davanti al Municipio
function statue(city, M, x, z) {
  const y = city.height(x, z), STONE = rgb('#d6d0c0'), BRONZE = rgb('#35423a');
  box(M.stone, x, y, z, 1.7, 0.3, 1.7, STONE);
  box(M.stone, x, y + 0.3, z, 1.2, 2, 1.2, STONE);
  box(M.stone, x, y + 2.3, z, 1.5, 0.25, 1.5, STONE);
  lathe(M.plain, x, z, y + 2.55, [[0.38, 0], [0.3, 0.9], [0.36, 1.5], [0.18, 1.85], [0.14, 1.95], [0.2, 2.1], [0.19, 2.3], [0.02, 2.4]], BRONZE, 10);
  box(M.plain, x + 0.45, y + 4.1, z, 0.7, 0.14, 0.14, BRONZE, -0.5);
  wallSeg(city, x - 0.8, z - 0.8, x + 0.8, z + 0.8);
}

// lati di una pianta che guardano un certo punto, lunghi almeno "min" metri
function facing(city, i, target, min, dist) {
  const ring = oriented(city.buildings[i].rings[0], false), area = THREE.ShapeUtils.area(ring);
  return ring.flatMap((p, k) => {
    const q = ring[(k + 1) % ring.length], len = p.distanceTo(q), mx = (p.x + q.x) / 2, mz = (p.y + q.y) / 2;
    if (len < min || Math.hypot(mx - target[0], mz - target[1]) > dist) return [];
    const s = area > 0 ? 1 : -1, ox = (q.y - p.y) / len * s, oz = -(q.x - p.x) / len * s;
    return ox * (target[0] - mx) + oz * (target[1] - mz) > 0 ? [k] : [];
  });
}

export function cividale(city, M, scene) {
  gorge(city, M, scene);
  bridge(city, M);
  duomo(city, M);
  // Palazzo Pretorio (museo archeologico): portico sulla piazza
  palazzo(city, M, 1922, { color: '#ece5d2', h: 19, arco: 7, passo: 3.6, portico: facing(city, 1922, [40, 5], 20, 60), falda: 6 });
  // Municipio: mattoni, bifore e archi acuti verso il Duomo
  palazzo(city, M, 1903, { color: '#e8c8b0', mesh: 'brick', h: 12.3, arco: 5.6, passo: 4.6, acuto: true, bifore: true, piano: 1.4,
    portico: facing(city, 1903, [30, 45], 8, 40) });
  // la casa in pietra all'imbocco del ponte
  palazzo(city, M, 1909, { color: '#c9c0ae', mesh: 'stone', h: 11.6, scuri: '#46604e', passo: 3, falda: 3 });
  statue(city, M, 14, 41);
}
