// Monumenti di Udine modellati a mano, nelle posizioni e piante reali.
// Sono ricostruzioni semplificate, fatte a occhio su fotografie: non rilievi.
import * as THREE from '../vendor/three.module.min.js';
import { Mesh, oriented, roof, lathe, box, rgb } from './geom.js';

const WHITE = rgb('#f4efe4'), STONE = rgb('#ded6c6'), CREAM = rgb('#ecd9b4'), PINK = rgb('#d79383');
const TERRA = rgb('#b4603f'), RED = rgb('#a8502f'), LEAD = rgb('#4c525a'), GOLD = rgb('#f2c14e');
const BRONZE = rgb('#3f4a3c'), DARK = rgb('#2b2623'), NICHE = rgb('#b9623f');

// nome nei dati, oppure posizione (x, z in metri da Piazza Libertà)
const TARGETS = [
  { id: 'lionello', name: 'Loggia del Lionello' },
  { id: 'giovanni', name: 'Loggia di San Giovanni' },
  { id: 'orologio', name: 'Torre dell\'Orologio' },
  { id: 'castello', name: 'Castello di Udine' },
  { id: 'duomo', name: 'Cattedrale di Santa Maria Annunziata' },
  { id: 'tempio', name: 'Chiesa di San Nicolò al Tempio Ossario' },
  { id: 'angelo', at: [108, -170] },
  { id: 'campanile', at: [135, 33] },
  { id: 'sangiacomo', name: 'Chiesa di San Giacomo' },
  { id: 'porta', name: 'Porta Villalta' },
  { id: 'porta', name: 'Porta Aquileia' },
  { id: 'porta', name: 'Porta Manin' },
  { id: 'porta', name: 'Torre Santa Maria o Porta Torriani' },
];

// Riconosce l'edificio dei dati che va sostituito da un modello
export function landmarkOf(b, name) {
  const cx = (b.box[0] + b.box[2]) / 2, cz = (b.box[1] + b.box[3]) / 2;
  for (const t of TARGETS)
    if (t.name ? name === t.name : Math.hypot(cx - t.at[0], cz - t.at[1]) < 7 && b.box[2] - b.box[0] < 25) return t.id;
  return null;
}

// Loggiato: colonne e archi lungo tutto il perimetro
function arcade(plain, stone, ring, y, height, bay, colColor, archColor, pointed) {
  for (let i = 0; i < ring.length; i++)
    arcadeRun(plain, stone, ring[i], ring[(i + 1) % ring.length], y, height, bay, colColor, archColor, pointed);
}

export function arcadeRun(plain, stone, p, q, y, height, bay, colColor, archColor, pointed) {
    const len = p.distanceTo(q);
    const n = Math.max(1, Math.round(len / bay)), dir = q.clone().sub(p).divideScalar(len);
    for (let k = 0; k < n; k++) {
      const a = p.clone().addScaledVector(dir, k * len / n), b = p.clone().addScaledVector(dir, (k + 1) * len / n);
      lathe(plain, a.x, a.y, y, [[0.42, 0], [0.42, 0.3], [0.24, 0.45], [0.2, height * 0.58], [0.4, height * 0.63]], colColor, 8);
      // la parte piena sopra l'arco, a strisce verticali sottili
      const steps = 12, rise = height * (pointed ? 0.3 : 0.26), spring = y + height * 0.63;
      for (let s = 0; s < steps; s++) {
        const at = t => a.clone().lerp(b, t);
        const curve = t => {
          const u = Math.abs(t * 2 - 1);                 // 0 al centro, 1 sulle colonne
          return spring + rise * (pointed ? Math.pow(1 - Math.pow(u, 1.6), 0.75) : Math.sqrt(1 - u * u));
        };
        const t0 = s / steps, t1 = (s + 1) / steps, p0 = at(t0), p1 = at(t1);
        const h0 = curve(t0), h1 = curve(t1), top = y + height;
        const uv = [t0, (h0 - y) / height, t1, (h1 - y) / height, t1, 1, t0, 1];
        stone.quad([p0.x, h0, p0.y], [p1.x, h1, p1.y], [p1.x, top, p1.y], [p0.x, top, p0.y], archColor, uv);
      }
    }
}

function walls(mesh, ring, y0, y1, color, bay, storey, low) {
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], n = Math.max(1, Math.round(p.distanceTo(q) / bay));
    mesh.wall(p, q, y0, y1, color, 0, n, 0, (y1 - y0) / storey, low);
  }
}

// Statua stilizzata (usata per angelo, mori, Ercole e Caco, leone)
function figure(plain, x, z, y, h, color, wings) {
  lathe(plain, x, z, y, [[h * 0.14, 0], [h * 0.09, h * 0.35], [h * 0.15, h * 0.68], [h * 0.06, h * 0.76]], color, 8);
  lathe(plain, x, z, y + h * 0.76, [[0.01, 0], [h * 0.09, h * 0.07], [h * 0.07, h * 0.17], [0.01, h * 0.22]], color, 8);
  box(plain, x, y + h * 0.6, z, h * 0.62, h * 0.07, h * 0.07, color, 0.5);
  if (wings)
    for (const s of [-1, 1]) {
      const a = [x, y + h * 0.66, z], b = [x + s * h * 0.42, y + h * 0.98, z - h * 0.14], c = [x + s * h * 0.34, y + h * 0.55, z - h * 0.12];
      plain.tri(a, b, c, color); plain.tri(a, c, b, color);
    }
}

function disc(plain, x, y, z, nx, nz, r, color) {   // disco verticale (orologi, rosoni)
  const ux = -nz, uz = nx;
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2, b = (i + 1) / 20 * Math.PI * 2;
    const P = t => [x + ux * Math.cos(t) * r, y + Math.sin(t) * r, z + uz * Math.cos(t) * r];
    plain.tri([x, y, z], P(a), P(b), color); plain.tri([x, y, z], P(b), P(a), color);
  }
}

function tower(M, x, z, y, stages, turn) {
  // canne sovrapposte: [raggio, altezza, colore, tipo]
  let h = y;
  for (const [r, height, color, kind, mat = 'stone'] of stages) {
    lathe(M[mat], x, z, h, [[r, 0], [r, height]], color, 8, turn);
    lathe(M.plain, x, z, h + height - 0.35, [[r, 0], [r + 0.45, 0.2], [r + 0.45, 0.4], [r, 0.55]], STONE, 8, turn);
    if (kind)
      for (let i = 0; i < 8; i += kind === 'bells' ? 2 : 1) {
        const a = turn + (i + 0.5) / 8 * Math.PI * 2, d = r * 0.924 + 0.05;
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        const w = r * 0.3, ux = -Math.sin(a) * w, uz = Math.cos(a) * w;
        const col = kind === 'niche' ? NICHE : DARK, top = h + height * 0.68;
        M.plain.quad([px + ux, h + height * 0.14, pz + uz], [px - ux, h + height * 0.14, pz - uz], [px - ux, top, pz - uz], [px + ux, top, pz + uz], col);
        M.plain.tri([px + ux, top, pz + uz], [px - ux, top, pz - uz], [px, top + w, pz], col);
      }
    h += height;
  }
  return h;
}

export function buildLandmark(id, b, city, M) {
  const ring = oriented(b.rings[0], false);
  let cx = 0, cz = 0, lo = Infinity, hi = -Infinity;
  for (const p of ring) {
    cx += p.x / ring.length; cz += p.y / ring.length;
    const y = city.height(p.x, p.y);
    lo = Math.min(lo, y); hi = Math.max(hi, y);
  }
  const turn = Math.atan2(ring[1].y - ring[0].y, ring[1].x - ring[0].x);
  const low = c => c.clone().multiplyScalar(0.72);

  if (id === 'lionello') {
    // Loggia gotica: basamento, archi acuti su colonne, fasce bianche e rosa
    walls(M.stone, ring, lo - 0.3, hi + 0.7, STONE, 4, 1.5);
    roof(M.stone, M.plain, ring, [], hi + 0.7, STONE, { depth: 0, eave: 0 });
    arcade(M.plain, M.stripes, ring, hi + 0.7, 6.2, 3.6, WHITE, rgb('#ffffff'), true);
    const y = hi + 6.9;
    walls(M.stripes, ring, y, y + 5, rgb('#ffffff'), 4, 4);
    for (let i = 0; i < ring.length; i++) {         // bifore del piano nobile
      const p = ring[i], q = ring[(i + 1) % ring.length], len = p.distanceTo(q), n = Math.floor(len / 6);
      const d = q.clone().sub(p).divideScalar(len || 1), out = { x: d.y, y: -d.x };
      for (let k = 0; k < n; k++)
        for (const off of [-0.65, 0.65]) {
          const t = (k + 0.5) * len / n + off;
          for (const s of [0.07, -0.07]) {
            const at = w => [p.x + d.x * (t + w) + out.x * s, 0, p.y + d.y * (t + w) + out.y * s];
            const A = at(-0.45), B = at(0.45), C = at(0);
            M.plain.quad([A[0], y + 1.2, A[2]], [B[0], y + 1.2, B[2]], [B[0], y + 3.2, B[2]], [A[0], y + 3.2, A[2]], DARK);
            M.plain.tri([A[0], y + 3.2, A[2]], [B[0], y + 3.2, B[2]], [C[0], y + 4, C[2]], DARK);
          }
        }
    }
    roof(M.tiles, M.plain, ring, [], y + 5, RED, { depth: 6, eave: 0.6 });
  } else if (id === 'giovanni') {
    // Loggia rinascimentale bianca con archi a tutto sesto
    walls(M.stone, ring, lo - 0.3, hi + 0.2, STONE, 4, 1.5);
    roof(M.stone, M.plain, ring, [], hi + 0.2, STONE, { depth: 0, eave: 0 });
    arcade(M.plain, M.stone, ring, hi + 0.2, 7.2, 4.2, WHITE, WHITE, false);
    walls(M.stone, ring, hi + 7.4, hi + 9, WHITE, 3, 1.6);
    roof(M.tiles, M.plain, ring, [], hi + 9, RED, { depth: 4, eave: 0.5 });
  } else if (id === 'orologio') {
    // Torre dell'Orologio: orologio verso la piazza e i due mori in cima
    const r = 3.4;
    box(M.stone, cx, lo, cz, r * 2, hi - lo + 15, r * 2, WHITE, turn);
    const y = hi + 15;
    box(M.plain, cx, y, cz, r * 2 + 0.8, 0.5, r * 2 + 0.8, STONE, turn);
    const dx = -cx, dz = -cz, d = Math.hypot(dx, dz), nx = dx / d, nz = dz / d;
    disc(M.plain, cx + nx * (r + 0.55), hi + 11.5, cz + nz * (r + 0.55), nx, nz, 1.7, GOLD);
    disc(M.plain, cx + nx * (r + 0.62), hi + 11.5, cz + nz * (r + 0.62), nx, nz, 1.35, rgb('#27456e'));
    box(M.stone, cx, y + 0.5, cz, r * 1.3, 2.2, r * 1.3, WHITE, turn);
    lathe(M.plain, cx, cz, y + 2.7, [[0.6, 0], [0.9, 0.5], [0.75, 1.4], [0.1, 2]], GOLD, 10);   // campana
    for (const s of [-1, 1]) figure(M.plain, cx - nz * s * 2, cz + nx * s * 2, y + 0.5, 3.2, BRONZE);
  } else if (id === 'angelo') {
    // Campanile di Santa Maria di Castello, con l'angelo dorato
    const top = tower(M, cx, cz, lo - 0.3, [
      [4, hi - lo + 16, CREAM, 'niche'], [3.7, 7, WHITE, 'bells'], [3, 2.2, STONE], [2.6, 4, CREAM]], turn);
    lathe(M.plain, cx, cz, top, [[2.7, 0], [2.7, 0.6], [2.2, 1.9], [1.2, 2.8], [0.35, 3.3], [0.35, 4]], LEAD, 12);
    figure(M.plain, cx, cz, top + 4, 3.6, GOLD, true);
  } else if (id === 'campanile') {
    // Campanile ottagonale del Duomo, in mattoni e mai completato
    const top = tower(M, cx, cz, lo - 0.3, [
      [8, hi - lo + 13, rgb('#ffffff'), null, 'brick'], [7.7, 11, rgb('#ffffff'), null, 'brick'],
      [7.4, 8, rgb('#ffffff'), 'bells', 'brick']], turn);
    lathe(M.tiles, cx, cz, top, [[8, 0], [0.2, 2.6]], RED, 8, turn);
  } else if (id === 'porta') {
    // Porte-torri medievali: mattoni, arco, tetto a quattro falde
    const h = Math.min(20, Math.max(14, b.h));
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], len = p.distanceTo(q);
      const piece = (t0, t1, y) => {
        if (t1 - t0 > 0.001) M.brick.wall(p.clone().lerp(q, t0), p.clone().lerp(q, t1), y, hi + h, rgb('#ffffff'), t0 * len / 3, t1 * len / 3, 0, (hi + h - y) / 3);
      };
      let from = 0;
      for (const [a, b] of city.openings(p.x, p.y, q.x, q.y)) {
        piece(from, a, lo - 0.3); piece(a, b, hi + 4.5); from = b;
      }
      piece(from, 1, lo - 0.3);
    }
    roof(M.tiles, M.plain, ring, [], hi + h, RED, { depth: 6, slope: 0.6, eave: 0.8 });
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], len = p.distanceTo(q);
      if (len < 6 || city.openings(p.x, p.y, q.x, q.y).length) continue;
      const d = q.clone().sub(p).divideScalar(len), m = p.clone().lerp(q, 0.5);
      for (const s of [0.08, -0.08]) {
        const x = m.x + d.y * s, z = m.y - d.x * s, w = 2.1;
        M.plain.quad([x - d.x * w, lo, z - d.y * w], [x + d.x * w, lo, z + d.y * w], [x + d.x * w, hi + 3.4, z + d.y * w], [x - d.x * w, hi + 3.4, z - d.y * w], DARK);
        for (let k = 0; k < 8; k++) {
          const a = k / 8 * Math.PI, c = (k + 1) / 8 * Math.PI;
          const P = t => [x + d.x * Math.cos(t) * w, hi + 3.4 + Math.sin(t) * w, z + d.y * Math.cos(t) * w];
          M.plain.tri([x, hi + 3.4, z], P(a), P(c), DARK); M.plain.tri([x, hi + 3.4, z], P(c), P(a), DARK);
        }
      }
    }
  } else if (id === 'sangiacomo') {
    // Chiesa di San Giacomo: alta facciata in pietra chiara rivolta alla piazza
    let front = null;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], len = p.distanceTo(q);
      if (len < 9) continue;
      const near = city.nearestRoad((p.x + q.x) / 2, (p.y + q.y) / 2, 60, r => /Matteotti/.test(city.names[r.name]));
      if (near && (!front || near.d < front.d)) front = { p, q, len, d: near.d };
    }
    walls(M.stone, ring, lo - 0.3, hi + 13, rgb('#f3e3c6'), 4, 3, low(CREAM));
    roof(M.tiles, M.plain, ring, [], hi + 13, RED, { depth: 6, slope: 0.45 });
    if (!front) return;
    const { p, q, len } = front, d = q.clone().sub(p).divideScalar(len), out = { x: -d.y, y: d.x };
    const P = (t, y, off = 0.25) => [p.x + d.x * t + out.x * off, y, p.y + d.y * t + out.y * off];
    const rect = (mesh, t0, t1, y0, y1, color, off) => mesh.quad(P(t0, y0, off), P(t1, y0, off), P(t1, y1, off), P(t0, y1, off), color, [0, 0, (t1 - t0) / 4, 0, (t1 - t0) / 4, (y1 - y0) / 4, 0, (y1 - y0) / 4]);
    const mid = len / 2, w = Math.min(len, 18) / 2;
    rect(M.stone, mid - w, mid + w, lo - 0.3, hi + 15, WHITE, 0.25);
    rect(M.stone, mid - w * 0.55, mid + w * 0.55, hi + 15, hi + 19, WHITE, 0.25);
    M.stone.tri(P(mid - w * 0.55, hi + 19), P(mid + w * 0.55, hi + 19), P(mid, hi + 21.5), WHITE);
    for (const y of [hi + 7, hi + 14.6]) rect(M.plain, mid - w - 0.3, mid + w + 0.3, y, y + 0.45, STONE, 0.45);
    for (const s of [-1, -0.45, 0.45, 1]) rect(M.plain, mid + s * w * 0.95 - 0.3, mid + s * w * 0.95 + 0.3, lo, hi + 14.6, STONE, 0.4);
    rect(M.plain, mid - 1.5, mid + 1.5, lo, hi + 4.4, DARK, 0.35);                       // portale
    M.plain.tri(P(mid - 2.2, hi + 4.7, 0.5), P(mid + 2.2, hi + 4.7, 0.5), P(mid, hi + 6.3, 0.5), STONE);
    for (const t of [mid - w * 0.7, mid + w * 0.7, mid]) rect(M.plain, t - 0.8, t + 0.8, hi + 8.5, hi + 12, DARK, 0.35);
    const c = P(mid, hi + 17, 0.35);
    disc(M.plain, c[0], c[1], c[2], out.x, out.y, 1.3, STONE);                           // orologio
    disc(M.plain, c[0] + out.x * 0.08, c[1], c[2] + out.y * 0.08, out.x, out.y, 1, rgb('#27456e'));
    // pozzo-fontana e colonna della Vergine davanti, in Piazza Matteotti
    for (const [dist, what] of [[14, 'fontana'], [24, 'colonna']]) {
      const x = p.x + d.x * mid + out.x * dist, z = p.y + d.y * mid + out.y * dist, y = city.height(x, z);
      if (what === 'fontana') {
        lathe(M.plain, x, z, y, [[3, 0], [3, 0.35], [2.4, 0.35], [2.4, 0.9], [2, 0.9], [2, 0.5], [0.01, 0.5]], STONE, 8);
        lathe(M.plain, x, z, y + 0.5, [[0.45, 0], [0.25, 1.2], [0.9, 1.5], [0.2, 1.7], [0.15, 2.3], [0.01, 2.4]], WHITE, 10);
      } else {
        box(M.stone, x, y, z, 2, 1.4, 2, STONE);
        lathe(M.plain, x, z, y + 1.4, [[0.45, 0], [0.32, 6], [0.6, 6.3], [0.6, 6.6], [0.01, 6.6]], WHITE, 10);
        figure(M.plain, x, z, y + 8, 2.2, WHITE);
      }
    }
  } else if (id === 'castello') {
    // Palazzo cinquecentesco chiaro: basamento in pietra e tre piani di finestre
    walls(M.stone, ring, lo - 0.3, hi + 5.5, STONE, 4, 2.7, low(STONE));
    walls(M.palace, ring, hi + 5.5, hi + 21.5, rgb('#fbf6ea'), 4.4, 5.33);
    for (const y of [5.5, 21.2])
      walls(M.plain, inflate(ring, 0.35), hi + y, hi + y + 0.45, STONE, 4, 1);
    roof(M.tiles, M.plain, ring, [], hi + 21.6, TERRA, { depth: 9, slope: 0.38, eave: 0.9 });
  } else if (id === 'duomo') {
    walls(M.brick, ring, lo - 0.3, hi + 17, rgb('#f6e6d6'), 5, 5, rgb('#a89a90'));
    walls(M.plain, inflate(ring, 0.3), hi + 16.4, hi + 17, STONE, 4, 1);
    roof(M.tiles, M.plain, ring, [], hi + 17, RED, { depth: 12, slope: 0.5 });
    // finestroni ad arco sui fianchi; portale e rosone sulla facciata a ovest
    let front = null;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], len = p.distanceTo(q), mx = (p.x + q.x) / 2;
      if (len > 14 && (!front || mx < front.mx)) front = { p, q, len, mx };
    }
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], len = p.distanceTo(q);
      if (len < 6) continue;
      const d = q.clone().sub(p).divideScalar(len), out = { x: -d.y, y: d.x };
      const opening = (t, w, y0, y1, color, off) => {
        const P = (u, y) => [p.x + d.x * (t + u) + out.x * off, y, p.y + d.y * (t + u) + out.y * off];
        M.plain.quad(P(-w, y0), P(w, y0), P(w, y1), P(-w, y1), color);
        for (let k = 0; k < 8; k++) {
          const a = k / 8 * Math.PI, c = (k + 1) / 8 * Math.PI;
          M.plain.tri(P(0, y1), P(Math.cos(a) * w, y1 + Math.sin(a) * w), P(Math.cos(c) * w, y1 + Math.sin(c) * w), color);
        }
      };
      if (front && p === front.p) {
        opening(len / 2, 2.6, lo, hi + 5, STONE, 0.12);
        opening(len / 2, 1.7, lo, hi + 4.4, DARK, 0.18);
        const x = p.x + d.x * len / 2 + out.x * 0.15, z = p.y + d.y * len / 2 + out.y * 0.15;
        disc(M.plain, x, hi + 11.5, z, out.x, out.y, 2.4, STONE);
        disc(M.plain, x + out.x * 0.08, hi + 11.5, z + out.y * 0.08, out.x, out.y, 1.8, DARK);
      } else
        for (let k = 0, n = Math.floor(len / 7); k < n; k++) {
          opening((k + 0.5) * len / n, 1.15, hi + 6, hi + 11.5, STONE, 0.1);
          opening((k + 0.5) * len / n, 0.85, hi + 6.3, hi + 11.3, DARK, 0.15);
        }
    }
  } else if (id === 'tempio') {
    walls(M.stone, ring, lo - 0.3, hi + 17, rgb('#ffffff'), 5, 3, low(WHITE));
    roof(M.tiles, M.plain, ring, [], hi + 17, TERRA, { depth: 6 });
    lathe(M.stone, cx, cz, hi + 17, [[13, 0], [13, 11]], WHITE, 24);
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2;
      lathe(M.plain, cx + Math.cos(a) * 13.4, cz + Math.sin(a) * 13.4, hi + 18, [[0.55, 0], [0.45, 9]], STONE, 8);
    }
    lathe(M.plain, cx, cz, hi + 28, [[14, 0], [13.6, 1], [12.4, 1.2], [11.6, 5], [9.4, 9], [6, 12], [2.4, 13.6], [2.4, 16.5], [0.2, 18]], rgb('#7d8f8a'), 24);
  }
}

function inflate(ring, d) {
  const c = ring.reduce((s, p) => s.add(p), new THREE.Vector2()).divideScalar(ring.length);
  return ring.map(p => p.clone().add(p.clone().sub(c).normalize().multiplyScalar(d)));
}

// Colonne, statue e fontana di Piazza Libertà (posizioni approssimate)
export function piazza(city, M) {
  const at = (x, z) => city.height(x, z);
  const column = (x, z, h) => {
    const y = at(x, z);
    box(M.stone, x, y, z, 2.2, 1.6, 2.2, STONE);
    lathe(M.plain, x, z, y + 1.6, [[0.55, 0], [0.42, h], [0.75, h + 0.4], [0.75, h + 0.8], [0.01, h + 0.8]], WHITE, 10);
    return y + 1.6 + h + 0.8;
  };
  let y = column(20, -14, 8);                       // colonna con il leone di San Marco
  box(M.plain, 20, y + 0.3, -14, 2, 0.9, 0.7, BRONZE);
  box(M.plain, 21, y + 1, -14, 0.8, 0.9, 0.8, BRONZE);
  y = column(8, -38, 7);                            // colonna della Giustizia
  figure(M.plain, 8, -38, y, 2.6, WHITE, true);
  for (const [x, z] of [[26, -36], [29, -30]]) {    // Ercole e Caco
    box(M.stone, x, at(x, z), z, 1.8, 1.8, 1.8, STONE);
    figure(M.plain, x, z, at(x, z) + 1.8, 4.2, WHITE);
  }
  const fy = at(6, -28);                            // fontana
  lathe(M.plain, 6, -28, fy, [[3.2, 0], [3.2, 0.7], [2.8, 0.7], [2.8, 0.4], [0.01, 0.4]], STONE, 16);
  lathe(M.plain, 6, -28, fy + 0.4, [[0.5, 0], [0.3, 1.6], [1.3, 1.9], [0.3, 2.1], [0.2, 2.9], [0.01, 3]], WHITE, 12);
}
