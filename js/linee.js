// Rogge e ferrovie di tutto il Comune: acqua che scorre fra le sponde, ponticelli,
// massicciata, traversine, rotaie, pali della linea aerea e passaggi a livello.
// I calcoli si fanno una volta all'avvio; la grafica si crea a tasselli.
import * as THREE from '../vendor/three.module.min.js';
import { Mesh, rgb, box } from './geom.js';
import { ondeggia, materialeRisacca } from './mare.js';

const STONE = rgb('#9b9488'), COPING = rgb('#c4beb0'), MUD = rgb('#5f5c3c'), BANK = rgb('#6d8f42'), BANK2 = rgb('#5d7f38');
const BINARIO = 4.6;        // quanto palo e barra stanno lontani dall’asse di ogni binario (il treno è largo 3 m)
const SU = 1.45;            // barra alzata, in radianti
const STEEL = rgb('#8f8a85'), HEAD = rgb('#c9cbcc'), RUST = rgb('#7a5440'), SLEEPER = rgb('#8b877f'), MAST = rgb('#8d9294'), WIRE = rgb('#2c2f31');
const RED = rgb('#c8302a'), WHITE = rgb('#f2f0ea'), GRAVEL = rgb('#cbbfae'), DARK = rgb('#22262a');
const segDist = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
const crossing = (a, b, c, d) => {          // punto d'incrocio fra i segmenti ab e cd
  const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-6) return null;
  const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + rx * t, a[1] + rz * t] : null;
};

class Hash {
  constructor(size) { this.size = size; this.map = new Map(); }
  add(x0, z0, x1, z1, item) {
    const s = this.size;
    for (let i = Math.floor(Math.min(x0, x1) / s); i <= Math.floor(Math.max(x0, x1) / s); i++)
      for (let j = Math.floor(Math.min(z0, z1) / s); j <= Math.floor(Math.max(z0, z1) / s); j++) {
        const k = i * 100000 + j;
        let c = this.map.get(k);
        if (!c) this.map.set(k, c = []);
        c.push(item);
      }
  }
  near(x, z, r) {
    const s = this.size, out = new Set();
    for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i++)
      for (let j = Math.floor((z - r) / s); j <= Math.floor((z + r) / s); j++)
        for (const it of this.map.get(i * 100000 + j) || []) out.add(it);
    return out;
  }
}

const inRing = (x, z, r) => {
  let inside = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
    if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside;
  return inside;
};

// spezza una linea in tratti brevi; ogni vertice ha la sua normale, così le strisce combaciano
function resample(pts, step) {
  const P = [];
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i], az = pts[i + 1], dx = pts[i + 2] - ax, dz = pts[i + 3] - az, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / step));
    for (let k = 0; k < n; k++) P.push({ x: ax + dx * k / n, z: az + dz * k / n });
  }
  P.push({ x: pts[pts.length - 2], z: pts[pts.length - 1] });
  let run = 0;
  P.forEach((p, i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    p.nx = -(b.z - a.z) / l; p.nz = (b.x - a.x) / l;
    if (i) run += Math.hypot(p.x - P[i - 1].x, p.z - P[i - 1].z);
    p.d = run;
  });
  return P;
}

export function prepare(city, chunk) {
  const tiles = new Map();
  const tile = (x, z) => {
    const k = `${Math.floor(x / chunk)},${Math.floor(z / chunk)}`;
    let t = tiles.get(k);
    if (!t) tiles.set(k, t = { pond: [], edges: [], water: [], rails: [], bridges: [], sleepers: [], poles: [], wires: [], gates: [], riva: [] });
    return t;
  };
  const roads = new Hash(30);
  for (const r of city.roads) {
    if (r.type === 6) continue;
    for (let i = 0; i + 3 < r.pts.length; i += 2) {
      const [ax, az, bx, bz] = r.pts.slice(i, i + 4);
      roads.add(ax, az, bx, bz, { ax, az, bx, bz, w: r.w, type: r.type, bridge: r.bridge });
    }
  }
  const onRoad = (x, z, margin) => {
    for (const s of roads.near(x, z, 9)) if (segDist(x, z, s.ax, s.az, s.bx, s.bz) < s.w / 2 + margin) return true;
    return false;
  };
  const houses = new Hash(50);
  for (const b of city.buildings) houses.add(b.box[0], b.box[1], b.box[2], b.box[3], b);
  const inHouse = (x, z) => [...houses.near(x, z, 1)].some(b => x > b.box[0] && x < b.box[2] && z > b.box[1] && z < b.box[3] && inRing(x, z, b.rings[0]));
  const urban = (x, z) => [...houses.near(x, z, 25)].filter(b => x > b.box[0] - 18 && x < b.box[2] + 18 && z > b.box[1] - 18 && z < b.box[3] + 18).length >= 2;
  // tratti con un modello proprio: city.noWater è un elenco di spezzate [[x, z], ...]
  const inRoggia = (x, z) => (city.noWater || []).some(line => line.some((p, i) => i && segDist(x, z, ...line[i - 1], ...p) < 9));

  // ---- specchi d'acqua e canali larghi, disegnati nei dati come superfici
  const ponds = city.areas.filter(a => a.kind === 'water' && !a.own).filter(a => {   // own: la disegna un altro file
    const r = a.rings[0];
    let area = 0;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) area += r[j] * r[i + 1] - r[i] * r[j + 1];
    return Math.abs(area) / 2 > 200;                    // le piscine restano dipinte
  });
  const pondHash = new Hash(100);
  for (const a of ponds) pondHash.add(...a.box, a);
  const inPond = (x, z) => [...pondHash.near(x, z, 1)].some(a => x >= a.box[0] && x <= a.box[2] && z >= a.box[1] && z <= a.box[3]
    && a.rings.filter(r => inRing(x, z, r)).length % 2 === 1);
  for (const a of ponds) {
    const rings = a.rings.map(r => Array.from({ length: r.length / 2 }, (_, i) => new THREE.Vector2(r[2 * i], r[2 * i + 1])));
    const all = rings.flat();
    const lay = (p, q, o, depth) => {                    // triangoli piccoli, che seguano il terreno
      if (depth < 7 && Math.max(p.distanceTo(q), q.distanceTo(o), o.distanceTo(p)) > 14) {
        const pq = p.clone().lerp(q, 0.5), qo = q.clone().lerp(o, 0.5), op = o.clone().lerp(p, 0.5);
        for (const t of [[p, pq, op], [pq, q, qo], [op, qo, o], [pq, qo, op]]) lay(...t, depth + 1);
      } else tile((p.x + q.x + o.x) / 3, (p.y + q.y + o.y) / 3).pond.push([p, q, o, a.livello]);
    };
    for (const t of THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1))) lay(...t.map(i => all[i]), 0);
    for (const r of a.rings) {
      const P = resample([...r, r[0], r[1]], 4);
      for (let i = 0; i + 1 < P.length; i++) {
        const x = (P[i].x + P[i + 1].x) / 2, z = (P[i].z + P[i + 1].z) / 2;
        if (onRoad(x, z, 1) || inHouse(x, z)) continue;
        tile(x, z).edges.push({ a: P[i], b: P[i + 1], wall: urban(x, z) });
      }
    }
  }

  if (city.mare) riva(city, tile, inHouse, onRoad);

  // ---- corsi d'acqua
  const bridges = new Hash(20);
  const bridge = (at, s, width) => {
    if (s.type === 3 || inRoggia(...at) || [...bridges.near(...at, 7)].some(q => Math.hypot(q[0] - at[0], q[1] - at[1]) < 7)) return;
    bridges.add(...at, ...at, at);
    const l = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1, ux = (s.bx - s.ax) / l, uz = (s.bz - s.az) / l;
    const item = { x: at[0], z: at[1], ux, uz, half: s.w / 2 + 0.25, len: width + 3 };
    tile(...at).bridges.push(item);
    for (const side of [-1, 1]) {
      const px = at[0] - uz * side * item.half, pz = at[1] + ux * side * item.half;
      const seg = [px - ux * item.len / 2, pz - uz * item.len / 2, px + ux * item.len / 2, pz + uz * item.len / 2];
      if (onRoad((seg[0] + seg[2]) / 2, (seg[1] + seg[3]) / 2, -0.1)) continue;    // un'altra strada passa di lì
      Object.assign(seg, { open: [], solid: true, keep: true, pigro: true });
      city.walls.add(...seg.slice(0, 4), seg);
    }
  };
  for (const w of city.waterways) {
    const P = resample(w.pts, 2.5);
    const kind = [];
    for (let i = 0; i + 1 < P.length; i++) {
      const x = (P[i].x + P[i + 1].x) / 2, z = (P[i].z + P[i + 1].z) / 2;
      kind.push(inRoggia(x, z) || inPond(x, z) || inHouse(x, z) || onRoad(x, z, 1.2) ? null : urban(x, z) ? 'wall' : 'earth');
    }
    kind.forEach((k, i) => {
      if (!k) return;
      const a = P[i], b = P[i + 1];
      tile((a.x + b.x) / 2, (a.z + b.z) / 2).water.push({ a, b, w: w.w, bank: k, head: !kind[i - 1], tail: !kind[i + 1] });
      // le sponde fermano chi passa, tranne dove arriva una strada
      if (w.w >= 2.5) for (const side of [-1, 1]) {
        const o = side * (w.w / 2 + 0.3), seg = [a.x + a.nx * o, a.z + a.nz * o, b.x + b.nx * o, b.z + b.nz * o];
        if (onRoad(seg[0], seg[1], 0.3) || onRoad(seg[2], seg[3], 0.3)) continue;
        Object.assign(seg, { open: [], solid: true, keep: true, pigro: true });
        city.walls.add(...seg.slice(0, 4), seg);
      }
    });
    // ponticelli: parapetti sulla strada, dove l'acqua la incrocia
    for (let i = 0; i + 3 < w.pts.length; i += 2) {
      const c = w.pts.slice(i, i + 2), d = w.pts.slice(i + 2, i + 4);
      for (const s of roads.near((c[0] + d[0]) / 2, (c[1] + d[1]) / 2, Math.hypot(d[0] - c[0], d[1] - c[1]) / 2 + 5)) {
        const at = crossing(c, d, [s.ax, s.az], [s.bx, s.bz]);
        if (at) bridge(at, s, w.w);
      }
    }
    // nei dati il tratto sotto la strada manca (è un tombotto): il parapetto va dove l'acqua si ferma
    for (const [x, z] of [w.pts.slice(0, 2), w.pts.slice(-2)]) {
      let best = null;
      for (const s of roads.near(x, z, 9)) {
        const d = segDist(x, z, s.ax, s.az, s.bx, s.bz);
        if (s.type !== 3 && d < s.w / 2 + 4 && (!best || d < best[0])) best = [d, s];
      }
      if (!best) continue;
      const s = best[1], dx = s.bx - s.ax, dz = s.bz - s.az;
      const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)));
      bridge([s.ax + dx * t, s.az + dz * t], s, w.w);
    }
  }

  // ---- ferrovie
  const tracks = new Hash(20);
  for (const r of city.rails)
    for (let i = 0; i + 3 < r.pts.length; i += 2) {
      const [ax, az, bx, bz] = r.pts.slice(i, i + 4);
      tracks.add(ax, az, bx, bz, { ax, az, bx, bz, line: r });
    }
  const gates = [];
  for (const r of city.rails) {
    const P = resample(r.pts, 3), electric = r.flags & 2, disused = r.flags & 4;
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1], x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, t = tile(x, z);
      const flush = disused || onRoad(x, z, 1.4);
      t.rails.push({ a, b, flush, disused });
      if (!flush) {
        const l = Math.hypot(b.x - a.x, b.z - a.z), ang = Math.atan2(b.z - a.z, b.x - a.x);
        for (let d = 0.3; d < l; d += 0.65) t.sleepers.push([a.x + (b.x - a.x) * d / l, a.z + (b.z - a.z) * d / l, ang]);
      }
      if (!electric) continue;
      t.wires.push({ a, b });
      if (Math.floor(a.d / 45) === Math.floor(b.d / 45) || onRoad(x, z, 2)) continue;
      // il palo va sul lato libero da altri binari
      for (const side of [1, -1]) {
        const px = a.x + a.nx * side * 2.9, pz = a.z + a.nz * side * 2.9;
        if ([...tracks.near(px, pz, 3)].some(s => segDist(px, pz, s.ax, s.az, s.bx, s.bz) < 1.8)) continue;
        t.poles.push([px, pz, a.nx * side, a.nz * side]);
        break;
      }
    }
    for (let i = 0; i + 3 < r.pts.length; i += 2) {
      const c = r.pts.slice(i, i + 2), d = r.pts.slice(i + 2, i + 4);
      if (r.flags & 5) continue;
      for (const s of roads.near((c[0] + d[0]) / 2, (c[1] + d[1]) / 2, Math.hypot(d[0] - c[0], d[1] - c[1]) / 2 + 5)) {
        const at = s.type <= 3 && !s.bridge && crossing(c, d, [s.ax, s.az], [s.bx, s.bz]);
        if (!at || city.piani?.vicino(at[0], at[1], 3)) continue;     // lì passano su due piani
        const l = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1, ux = (s.bx - s.ax) / l, uz = (s.bz - s.az) / l;
        let g = gates.find(g => Math.abs(g.ux * ux + g.uz * uz) > 0.8 && g.hits.some(h => Math.hypot(h[0] - at[0], h[1] - at[1]) < 30)
          && Math.abs((at[0] - g.x) * g.uz - (at[1] - g.z) * g.ux) < 4);
        if (!g) gates.push(g = { x: at[0], z: at[1], ux, uz, w: s.w, hits: [], seg: new Map() });
        g.hits.push(at);
        g.seg.set(at, s);
      }
    }
  }
  // un passaggio a livello per strada, prima e dopo tutti i binari che attraversa. La barriera va
  // cercata lungo la strada finché palo e punta della barra stanno fuori dall’ingombro del treno
  // da ogni binario: conta anche se la strada taglia di sbieco o i binari sono più di uno
  const capi = new Map(), chiave = (x, z) => `${Math.round(x)},${Math.round(z)}`;
  for (const g of gates) for (const s of roads.near(g.x, g.z, 70)) {
    if (s.type > 3) continue;
    for (const k of [chiave(s.ax, s.az), chiave(s.bx, s.bz)]) {
      if (!capi.has(k)) capi.set(k, new Set());
      capi.get(k).add(s);
    }
  }
  const libero = (x, z) => ![...tracks.near(x, z, BINARIO)].some(s => segDist(x, z, s.ax, s.az, s.bx, s.bz) < BINARIO);
  // cammina sulla strada da un punto di un tratto, nel verso (ux, uz), fino al primo posto buono
  const cerca = (s, [x, z], ux, uz, w) => {
    let dx = ux, dz = uz;
    for (let fatto = 0.5; fatto <= 45; fatto += 0.5) {
      x += dx * 0.5; z += dz * 0.5;
      const bx = (s.bx - x) * dx + (s.bz - z) * dz, ax = (s.ax - x) * dx + (s.az - z) * dz;
      if (Math.max(ax, bx) <= 0) {                                   // finito il tratto: quello che continua più dritto
        const fine = ax > bx ? [s.ax, s.az] : [s.bx, s.bz];
        let meglio = 0.5, prossimo;
        for (const n of capi.get(chiave(...fine)) || []) {
          if (n === s) continue;
          const da = Math.hypot(n.ax - fine[0], n.az - fine[1]) < 1.5, l = Math.hypot(n.bx - n.ax, n.bz - n.az) || 1;
          const nx = (da ? n.bx - n.ax : n.ax - n.bx) / l, nz = (da ? n.bz - n.az : n.az - n.bz) / l;
          if (nx * dx + nz * dz > meglio) { meglio = nx * dx + nz * dz; prossimo = [n, nx, nz]; }
        }
        if (prossimo) { [s, dx, dz] = prossimo; [x, z] = fine; }
      }
      // la corsia di chi va verso i binari è a destra del suo senso di marcia
      const off = w / 2 + 0.6, px = x + dz * off, pz = z - dx * off, bracci = [-dz, dx];
      if (fatto < 3) continue;
      if ([0, 0.5, 1].every(t => libero(px + bracci[0] * off * t, pz + bracci[1] * off * t))) return { x: px, z: pz, ux: bracci[0], uz: bracci[1], w };
    }
    return null;
  };
  for (const g of gates) {
    const along = ([x, z]) => (x - g.x) * g.ux + (z - g.z) * g.uz;
    const primo = g.hits.reduce((a, b) => along(b) < along(a) ? b : a), ultimo = g.hits.reduce((a, b) => along(b) > along(a) ? b : a);
    for (const [hit, verso] of [[primo, -1], [ultimo, 1]]) {
      const gate = cerca(g.seg.get(hit), hit, g.ux * verso, g.uz * verso, g.w);
      if (gate) tile(gate.x, gate.z).gates.push({ ...gate, hits: g.hits });
    }
  }
  return { tiles, tracks, barriere: [...tiles.values()].flatMap(t => t.gates) };
}

// Dove il mare tocca terra: i lati dei poligoni d'acqua con l'acqua da una parte sola (quelli
// fra due poligoni sono in mezzo al mare), a quota di mare e non sul taglio della mappa
function riva(city, tile, inHouse, onRoad) {
  const acque = new Hash(100), tutte = city.areas.filter(a => a.kind === 'water');
  for (const a of tutte) acque.add(...a.box, a);
  const bagnato = (x, z) => [...acque.near(x, z, 1)].some(a => x >= a.box[0] && x <= a.box[2] && z >= a.box[1] && z <= a.box[3]
    && a.rings.filter(r => inRing(x, z, r)).length % 2 === 1);
  const T = city.terrain, x1 = T.x0 + (T.nx - 1) * T.cell, z1 = T.z0 + (T.nz - 1) * T.cell, mare = -T.base;
  for (const a of tutte) for (const r of a.rings) {
    const P = resample([...r, r[0], r[1]], 4);
    let fatto = 0;
    for (let i = 0; i + 1 < P.length; i++) {
      const p = P[i], q = P[i + 1], x = (p.x + q.x) / 2, z = (p.z + q.z) / 2, lungo = Math.hypot(q.x - p.x, q.z - p.z);
      if (lungo < 0.2 || x < T.x0 + 40 || z < T.z0 + 40 || x > x1 - 40 || z > z1 - 40) continue;
      const nx = -(q.z - p.z) / lungo, nz = (q.x - p.x) / lungo;
      const di = bagnato(x + nx, z + nz), dila = bagnato(x - nx, z - nz);
      if (di === dila) continue;
      const verso = di ? 1 : -1;
      if (!bagnato(x + nx * verso * 9, z + nz * verso * 9)) continue;          // canali e darsene strette
      if (city.height(x, z) > mare + 1.5 || onRoad(x, z, 0) || inHouse(x + nx * verso * 2, z + nz * verso * 2)) continue;
      tile(x, z).riva.push({ p, q, nx: nx * verso, nz: nz * verso, s: fatto });
      fatto += lungo;
    }
  }
}

// ---- materiali
function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export function waterMaterial(mare, laguna = null) {
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const map = canvasTexture(256, (g, s) => {
    g.fillStyle = '#2f7a72'; g.fillRect(0, 0, s, s);
    // filetti di corrente, qualche macchia di fondale e un po' di schiuma
    for (const [n, color, w, h] of [[60, 'rgba(20,70,66,0.35)', 18, 40], [140, 'rgba(150,215,200,0.30)', 2, 22], [50, 'rgba(235,250,245,0.60)', 2, 9]])
      for (let k = 0; k < n; k++) {
        g.fillStyle = color;
        const x = rnd() * s, y = rnd() * s;
        for (const dy of [0, -s]) { g.beginPath(); g.ellipse(x, y + dy, w * (0.5 + rnd()) / 2, h * (0.6 + rnd()) / 2, 0, 0, 7); g.fill(); }
      }
  });
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = canvasTexture(128, (g, s) => {
    const img = g.createImageData(s, s), k = Math.PI * 2 / s;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const dx = Math.cos(k * (3 * x + 2 * y)) * 0.5 + Math.cos(k * (7 * x - 4 * y)) * 0.3 + Math.cos(k * (x + 9 * y)) * 0.2;
      const dy = Math.cos(k * (2 * x + 5 * y)) * 0.5 + Math.cos(k * (-5 * x + 8 * y)) * 0.3 + Math.cos(k * (11 * x + 3 * y)) * 0.2;
      img.data.set([128 + dx * 70, 128 + dy * 70, 255, 255], (y * s + x) * 4);
    }
    g.putImageData(img, 0, 0);
  });
  const material = new THREE.MeshPhongMaterial({ map, normalMap, specular: '#7fa8a6', shininess: 60, transparent: true, opacity: 0.9, emissive: '#0b2a28', side: THREE.DoubleSide });
  material.normalScale.set(0.4, 0.4);
  // il cielo si riflette di più quando l'acqua si guarda di taglio: il colore è quello
  // dell'orizzonte in quel momento (sta nella foschia), sennò di notte il mare resta chiaro
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
      `outgoingLight = mix(outgoingLight, fogColor * vec3(0.88, 0.97, 1.1), pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0) * 0.75);
#include <opaque_fragment>`);
    if (!mare) return;
    // sul mare, lontano o dall'alto l'acqua vicina sfuma nell'azzurro piatto del mare
    // tutt'intorno, sennò il riquadro caricato si vede a gradoni
    const azzurro = new THREE.Color(mare), k = v => v.toFixed(4);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
float lontano = smoothstep(60.0, 450.0, length(vViewPosition));
diffuseColor = mix(vec4(${k(azzurro.r)}, ${k(azzurro.g)}, ${k(azzurro.b)}, opacity), vec4(${k(azzurro.r)}, ${k(azzurro.g)}, ${k(azzurro.b)}, 1.0), lontano);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance *= 1.0 - lontano;`)
      .replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;',
        'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + (reflectedLight.directSpecular + reflectedLight.indirectSpecular) * (1.0 - lontano) + totalEmissiveRadiance;')
      .replace('* 0.75);', '* 0.45 * (1.0 - lontano));');
  };
  if (mare) { material.opacity = 0.96; material.normalScale.set(0.12, 0.12); material.emissive.set('#06141c'); material.specular.set('#243a40'); ondeggia(material, true, laguna); }
  material.userData.flow = () => {
    const t = performance.now() / 1000;
    map.offset.y = -(t * 0.22) % 1;
    normalMap.offset.set((t * 0.03) % 1, -(t * 0.35) % 1);
  };
  return material;
}

export class Lines {
  constructor(city, chunk, gravelImage) {
    this.city = city;
    ({ tiles: this.tiles, tracks: this.tracks, barriere: this.barriere } = prepare(city, chunk));
    const gravel = new THREE.Texture(gravelImage);
    if (gravelImage) gravel.needsUpdate = true;
    gravel.wrapS = gravel.wrapT = THREE.RepeatWrapping;
    gravel.colorSpace = THREE.SRGBColorSpace;
    this.water = waterMaterial(city.mare, city.luogo === 'grado' ? -900 : null);
    if (city.mare) this.risacca = materialeRisacca();
    this.solid = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.accesa = new THREE.MeshBasicMaterial({ color: '#ff2a1f' });
    this.spenta = new THREE.MeshBasicMaterial({ color: '#4a1512' });
    this.stones = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: gravelImage ? gravel : null });
    this.sleeper = new THREE.BoxGeometry(0.26, 0.12, 2.5);
    this.sleeperMat = new THREE.MeshLambertMaterial({ color: SLEEPER });
  }

  // la barra che si alza e si abbassa: chiusa finché il treno è sul passaggio o sta per arrivare
  barra(g, x, y, z, angle) {
    const lunga = g.w / 2 + 0.6, asta = new Mesh(), passi = Math.max(4, Math.round(lunga / 0.6));
    for (let k = 0; k < passi; k++) box(asta, (k + 0.5) * lunga / passi, -0.07, 0, lunga / passi, 0.14, 0.1, k % 2 ? WHITE : RED, 0);
    box(asta, -0.35, -0.14, 0, 0.5, 0.28, 0.2, DARK, 0);             // il contrappeso
    const braccio = asta.build(this.solid);
    braccio.position.set(g.x, y + 1.1, g.z);
    braccio.rotation.set(0, -angle, SU, 'YXZ');
    const luci = [-0.2, 0.2].map(d => {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), this.spenta);
      l.position.set(x - g.uz * d, y + 2.25, z + g.ux * d);
      return l;
    });
    const gruppo = new THREE.Group();
    gruppo.add(braccio, ...luci);
    let ultimo = 0;
    braccio.frustumCulled = false;
    braccio.onBeforeRender = () => {
      const ora = performance.now() / 1000, dt = ora - ultimo;
      ultimo = ora;
      const punti = this.city.treno;
      const chiusa = !!punti && g.hits.some(([hx, hz]) => punti.some(([px, pz]) => Math.abs(px - hx) < 5 && Math.abs(pz - hz) < 5));
      const meta = chiusa ? 0 : SU, a = braccio.rotation.z;
      braccio.rotation.z = dt > 2 ? meta : a + Math.max(-dt * 0.45, Math.min(dt * 0.45, meta - a));
      braccio.updateMatrixWorld();
      const lampo = chiusa && Math.floor(ora * 2) % 2;
      luci.forEach((l, i) => l.material = chiusa && i === lampo ? this.accesa : this.spenta);
    };
    return gruppo;
  }

  // qui passa un binario o c’è una barriera: niente auto parcheggiate
  busy(x, z) {
    return this.barriere.some(g => Math.hypot(g.x - x, g.z - z) < 9) || [...this.tracks.near(x, z, 4)].some(s => segDist(x, z, s.ax, s.az, s.bx, s.bz) < 3.5);
  }

  // { group, detail }: il dettaglio (traversine, pali, fili) si vede solo da vicino
  build(key) {
    const t = this.tiles.get(key);
    if (!t) return null;
    const city = this.city, h = (x, z) => (city.sottoPontili ?? city.height)(x, z);      // l'acqua resta sotto i pontili
    const water = new Mesh(), solid = new Mesh(), stones = new Mesh(), fine = new Mesh();
    // punto a distanza o dall'asse, alto y sopra il terreno dell'asse
    const P = (p, o, y, base = h(p.x, p.z)) => [p.x + p.nx * o, base + y, p.z + p.nz * o];
    const strip = (mesh, a, b, o0, y0, o1, y1, color, uv) => mesh.quad(P(a, o0, y0), P(b, o0, y0), P(b, o1, y1), P(a, o1, y1), color, uv);

    for (const s of t.water) {
      const { a, b, w, bank } = s, e = w / 2, u = w / 4;
      strip(water, a, b, -e, 0.12, e, 0.12, WHITE, [0, a.d / 6, 0, b.d / 6, u, b.d / 6, u, a.d / 6]);
      const top = bank === 'wall' ? 0.55 : Math.min(0.42, 0.22 + w * 0.05);
      for (const side of [-1, 1]) {
        const o = v => side * (e + v);
        if (bank === 'wall') {
          strip(solid, a, b, o(0), 0, o(0), top, STONE);
          strip(solid, a, b, o(-0.06), top, o(0.36), top, COPING);
          strip(solid, a, b, o(0.36), top, o(0.36), -0.1, STONE);
        } else {
          strip(solid, a, b, o(-0.08), 0.08, o(0.3), top, MUD);
          strip(solid, a, b, o(0.3), top, o(0.65), top, BANK);
          strip(solid, a, b, o(0.65), top, o(0.65 + top * 2), -0.05, BANK2);
        }
      }
      for (const [p, on] of [[a, s.head], [b, s.tail]])       // testata dove l'acqua passa sotto
        if (on) solid.quad(P(p, -e - 0.36, 0), P(p, e + 0.36, 0), P(p, e + 0.36, top), P(p, -e - 0.36, top), STONE);
    }
    for (const [p, q, o, livello] of t.pond) {
      const tri = [p, q, o];
      water.tri(...tri.map(p => [p.x, (livello ?? h(p.x, p.y)) + 0.1, p.y]), WHITE, tri.flatMap(p => [p.x / 6, p.y / 6]));
    }
    let risacca;
    if (t.riva.length) {                       // la risacca, tre metri e mezzo dalla riva
      const schiuma = new Mesh(), pos = (x, z) => [x, 0.15 - this.city.terrain.base, z];   // a pelo del mare: non risale il terreno
      for (const { p, q, nx, nz, s } of t.riva) {
        const fine = s + Math.hypot(q.x - p.x, q.z - p.z);
        schiuma.quad(pos(p.x, p.z), pos(q.x, q.z), pos(q.x + nx * 3.5, q.z + nz * 3.5), pos(p.x + nx * 3.5, p.z + nz * 3.5),
          WHITE, [s, 0, fine, 0, fine, 1, s, 1]);
      }
      const mesh = schiuma.build(this.risacca);
      mesh.castShadow = false;
      mesh.renderOrder = 1;                    // sopra l'acqua, che è trasparente anche lei
      risacca = mesh;
    }
    for (const { a, b, wall } of t.edges) {
      strip(solid, a, b, -0.25, 0, -0.25, 0.4, wall ? STONE : BANK2);
      strip(solid, a, b, -0.25, 0.4, 0.25, 0.4, wall ? COPING : BANK);
      strip(solid, a, b, 0.25, 0.4, 0.25, 0, wall ? STONE : MUD);
    }
    for (const q of t.bridges) {
      const angle = Math.atan2(q.uz, q.ux);
      for (const side of [-1, 1]) {
        const x = q.x - q.uz * side * q.half, z = q.z + q.ux * side * q.half, y = h(x, z);
        box(solid, x, y, z, q.len, 0.75, 0.28, STONE, angle);
        box(solid, x, y + 0.75, z, q.len + 0.1, 0.12, 0.4, COPING, angle);
        for (const d of [-q.len / 2, q.len / 2]) box(solid, x + q.ux * d, y, z + q.uz * d, 0.42, 1.05, 0.42, COPING, angle);
      }
    }

    for (const s of t.rails) {
      const { a, b, flush, disused } = s;
      const base = flush ? 0.03 : 0.3;
      if (!flush) {
        const v0 = a.d / 2, v1 = b.d / 2;
        const uv = (l, r) => [l, v0, l, v1, r, v1, r, v0];
        strip(stones, a, b, -1.55, 0.24, 1.55, 0.24, GRAVEL, uv(0, 1.5));
        for (const side of [-1, 1]) strip(stones, a, b, side * 1.55, 0.24, side * 2.3, -0.04, GRAVEL, uv(0, 0.4));
      }
      for (const side of [-0.75, 0.75]) {
        const o = side, color = disused ? RUST : STEEL;
        for (const edge of [-0.04, 0.04]) strip(solid, a, b, o + edge, base, o + edge, base + 0.14, color);
        strip(solid, a, b, o - 0.04, base + 0.14, o + 0.04, base + 0.14, disused ? RUST : HEAD);
      }
    }
    for (const [x, z, nx, nz] of t.poles) {
      const y = h(x, z), angle = Math.atan2(nz, nx);
      box(fine, x, y, z, 0.22, 7.2, 0.22, MAST, angle);
      box(fine, x - nx * 1.5, y + 6.6, z - nz * 1.5, 3, 0.08, 0.08, MAST, angle);
      box(fine, x - nx * 1.5, y + 5.7, z - nz * 1.5, 3, 0.06, 0.06, MAST, angle);
    }
    for (const { a, b } of t.wires)
      for (const y of [5.6, 6.65]) {
        const p = [a.x, h(a.x, a.z) + y, a.z], q = [b.x, h(b.x, b.z) + y, b.z];
        fine.quad(p, q, [q[0], q[1] + 0.025, q[2]], [p[0], p[1] + 0.025, p[2]], WIRE);
      }
    const barriere = [];
    for (const g of t.gates) {                                    // palo, croce di Sant’Andrea, luci e barra
      const y = h(g.x, g.z), angle = Math.atan2(g.uz, g.ux);
      box(solid, g.x, y, g.z, 0.35, 1.25, 0.35, MAST, angle);
      const x = g.x - g.ux * 0.4, z = g.z - g.uz * 0.4;
      box(solid, x, y, z, 0.09, 2.6, 0.09, MAST, angle);
      const nx = -g.uz, nz = g.ux;
      for (const s of [-1, 1]) {
        const p = (u, v) => [x + nx * u, y + 2.85 + v, z + nz * u];
        solid.quad(p(-0.55, -0.42 * s - 0.07), p(0.55, 0.42 * s - 0.07), p(0.55, 0.42 * s + 0.07), p(-0.55, -0.42 * s + 0.07), s > 0 ? WHITE : RED);
      }
      barriere.push(this.barra(g, x, y, z, angle));
    }

    const group = new THREE.Group(), detail = new THREE.Group();
    if (!water.empty) {
      const mesh = water.build(this.water);
      mesh.onBeforeRender = this.water.userData.flow;
      mesh.castShadow = false;
      group.add(mesh);
    }
    for (const [mesh, material] of [[solid, this.solid], [stones, this.stones]]) if (!mesh.empty) group.add(mesh.build(material));
    if (!fine.empty) detail.add(fine.build(this.solid));
    if (t.sleepers.length) {
      const inst = new THREE.InstancedMesh(this.sleeper, this.sleeperMat, t.sleepers.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
      t.sleepers.forEach(([x, z, a], i) => inst.setMatrixAt(i, m.compose(new THREE.Vector3(x, h(x, z) + 0.29, z), q.setFromAxisAngle(up, -a), one)));
      inst.receiveShadow = true;
      inst.userData.shared = true;
      detail.add(inst);
    }
    group.add(detail);
    if (risacca) group.add(risacca);
    if (barriere.length) group.add(...barriere);
    return { group, detail };
  }
}
