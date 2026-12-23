// Piazza Libertà: terrapieno rialzato sopra la strada, con muro in pietra,
// gradini e parapetto verso la salita. Forma letta dalla foto aerea e dalle
// foto del posto; la bici ci gira attorno e non ci sale.
import * as THREE from '../vendor/three.module.min.js';
import { box, lathe, rgb } from './geom.js';
import { inLoggia } from './sangiovanni.js';
import { segmentDistance } from './data.js';

export const TOP = 3.1;                       // quota del piano rialzato
// contorno: lato ovest (salita), dietro la loggia, est, lato sud (strada)
export const SHAPE = [[-4, -40], [-1, -47], [8, -59.5], [14.5, -68], [18, -70], [63, -41], [59, -21], [51, -18], [25, -28], [10, -33]];
const SOUTH = [[-4, -40], [10, -33], [25, -28], [51, -18], [59, -21]];
const WEST = SHAPE.slice(0, 4);
const street = x => 2.2 - (Math.max(-4, Math.min(59, x)) + 4) * 0.018;   // quota della strada ai piedi

function inside(x, z) {
  let odd = false;
  for (let i = 0, j = SHAPE.length - 1; i < SHAPE.length; j = i++) {
    const [ax, az] = SHAPE[i], [bx, bz] = SHAPE[j];
    if ((az > z) !== (bz > z) && x < ax + (z - az) / (bz - az) * (bx - ax)) odd = !odd;
  }
  return odd;
}

const clamp = v => Math.max(0, Math.min(1, v));
function southZ(x) {
  let i = 0;
  while (i < SOUTH.length - 2 && SOUTH[i + 1][0] < x) i++;
  const [ax, az] = SOUTH[i], [bx, bz] = SOUTH[i + 1];
  return az + clamp((x - ax) / (bx - ax)) * (bz - az);
}

// La Loggia del Lionello poggia in piano: il terreno attorno va alla stessa quota
const LIONELLO = [[-26.3, -17.9], [6.6, -2.3], [15.2, -20.2], [-17.7, -35.8]], LEVEL = 1.4;
function lionelloGround(x, z, y) {
  let odd = false, d = Infinity;
  for (let i = 0, j = LIONELLO.length - 1; i < LIONELLO.length; j = i++) {
    const [ax, az] = LIONELLO[i], [bx, bz] = LIONELLO[j];
    if ((az > z) !== (bz > z) && x < ax + (z - az) / (bz - az) * (bx - ax)) odd = !odd;
    d = Math.min(d, segmentDistance(x, z, ax, az, bx, bz).d);
  }
  const w = odd ? 1 : clamp((11 - d) / 9);
  return y * (1 - w) + LEVEL * w;
}

// Spiana la strada davanti, alza il piano della piazza e toglie le vie che la attraversavano.
// Va chiamata prima di costruire la griglia delle strade.
export function setTerrace(city) {
  const base = city.ground, height = city.height;
  city.slope0 = base;
  city.ground = (x, z) => {
    if (x < -42 || x > 68 || z < -76 || z > 14) return base(x, z);
    if (inside(x, z)) return street(x) - 0.1;
    // lungo il lato ovest il colle sbucava dal pavimento: il terreno lì sta sotto (lo copre il palazzo accanto)
    if (WEST.some((a, i) => i && segmentDistance(x, z, ...WEST[i - 1], ...a).d < 3)) return Math.min(base(x, z), street(x) - 0.1);
    return lionelloGround(x, z, x < -14 || z > 8 ? base(x, z) : around(x, z));
  };
  const around = (x, z) => {
    if (inLoggia(x, z)) return Math.min(base(x, z), street(x) - 0.1);     // il colle non entra sotto la loggia
    const d = z - southZ(x);
    if (d < 0) return base(x, z);
    const w = clamp((18 - d) / 10) * clamp((x + 14) / 10) * clamp((68 - x) / 9);
    return base(x, z) * (1 - w) + street(x) * w;
  };
  city.height = (x, z) => x > -14 && x < 68 && z > -76 && z < 0 && (inside(x, z) || inLoggia(x, z)) ? TOP : height(x, z);

  cutRoads(city, inside, [-4, -70, 63, -18]);
}

// Toglie dalle strade i tratti che entrano in un rialzo (box: dove può succedere)
export function cutRoads(city, inside, box) {
  city.roads = city.roads.flatMap(road => {
    if (road.box[0] > box[2] || road.box[2] < box[0] || road.box[1] > box[3] || road.box[3] < box[1]) return [road];
    const p = road.pts, parts = [[]];
    for (let i = 0; i + 3 < p.length; i += 2) {
      let hit = false;
      for (let k = 0; k <= 20; k++) hit ||= inside(p[i] + (p[i + 2] - p[i]) * k / 20, p[i + 1] + (p[i + 3] - p[i + 1]) * k / 20);
      const part = parts[parts.length - 1];
      if (hit) { if (part.length) parts.push([]); continue; }
      if (!part.length) part.push(p[i], p[i + 1]);
      part.push(p[i + 2], p[i + 3]);
    }
    return parts.filter(a => a.length).map(a => {
      const xs = a.filter((v, i) => !(i % 2)), zs = a.filter((v, i) => i % 2);
      return { ...road, pts: a, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
    });
  });
}

const STONE = rgb('#b9b1a0'), COPING = rgb('#ddd7c8'), GRAVEL = rgb('#d8d2c4'), WHITE = rgb('#f2efe6'), IRON = rgb('#1c1d1f'), RISER = rgb('#8d8676');

export function terrace(city, M, figure) {
  const V = (p, y) => [p[0], y, p[1]];
  const solid = (p, q) => {
    const seg = [p[0], p[1], q[0], q[1]];
    seg.open = [];                                   // nessun varco, neanche dove passano strade
    city.walls.add(...seg, seg);
  };
  const pts = SHAPE.map(([x, z]) => new THREE.Vector2(x, z));
  for (const tri of THREE.ShapeUtils.triangulateShape(pts, []))
    M.stone.tri(...tri.map(i => [pts[i].x, TOP, pts[i].y]), GRAVEL);

  // muro di sostegno con copertina; verso la salita diventa parapetto
  SHAPE.forEach((p, i) => {
    const q = SHAPE[(i + 1) % SHAPE.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = Math.ceil(len / 2), turn = Math.atan2(q[1] - p[1], q[0] - p[0]), west = i < WEST.length - 1;
    const at = t => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (let k = 0; k < n; k++) {
      const a = at(k / n), b = at((k + 1) / n), m = at((k + 0.5) / n);
      const top = west ? Math.max(TOP, city.slope0(...m)) + 0.85 : TOP + 0.12;
      M.stone.quad(V(a, street(a[0]) - 0.6), V(b, street(b[0]) - 0.6), V(b, top), V(a, top), STONE);
      box(M.stone, m[0], top, m[1], len / n + 0.02, 0.16, 0.5, COPING, turn);
      solid(a, b);
    }
    if (west) box(M.stone, p[0], street(p[0]), p[1], 0.7, Math.max(TOP, city.slope0(...p)) + 1.35 - street(p[0]), 0.7, COPING, turn);
  });

  // gradinata sul lato strada: a = inizio e b = fine sul bordo, out = verso cui scende
  const stairs = (a, b, rails) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const out = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], low = street(m[0]);
    const steps = Math.ceil((TOP - low) / 0.17), rise = (TOP + 0.3 - low) / (steps + 1);
    for (let k = 0; k < steps; k++) {
      const d = 0.25 + (k + 0.5) * 0.32, y = TOP + 0.14 - (k + 1) * rise;
      box(M.stone, m[0] + out[0] * d, low - 0.4, m[1] + out[1] * d, len, y - low + 0.33, 0.32, RISER, turn);    // alzata in ombra
      box(M.plain, m[0] + out[0] * (d + 0.03), y - 0.07, m[1] + out[1] * (d + 0.03), len + 0.1, 0.07, 0.36, COPING, turn);   // pedata chiara
    }
    const reach = 0.3 + steps * 0.32;
    const A = [a[0] + out[0] * reach, a[1] + out[1] * reach], B = [b[0] + out[0] * reach, b[1] + out[1] * reach];
    solid(A, B); solid(a, A); solid(b, B);
    // a piedi la gradinata si sale
    (city.stairs ||= []).push({ a, u: [(b[0] - a[0]) / len, (b[1] - a[1]) / len], out, len, reach, top: TOP, low });
    if (rails) for (const [t, o] of [[a, A], [m, [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]], [b, B]]) {
      box(M.plain, o[0], low, o[1], 0.07, 1, 0.07, IRON);
      box(M.plain, t[0], TOP, t[1], 0.07, 1, 0.07, IRON);
      const s = [-out[1] * 0.035, out[0] * 0.035];
      M.plain.quad([o[0] - s[0], low + 1, o[1] - s[1]], [o[0] + s[0], low + 1, o[1] + s[1]],
        [t[0] + s[0], TOP + 1, t[1] + s[1]], [t[0] - s[0], TOP + 1, t[1] - s[1]], IRON);
    }
  };
  const along = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  // "out" è a sinistra di a→b: per scendere verso la strada si percorre il bordo da ovest a est
  stairs(along(SOUTH[2], SOUTH[3], 0.12), along(SOUTH[2], SOUTH[3], 0.62), false);
  stairs(along(SOUTH[0], SOUTH[1], 0.15), along(SOUTH[0], SOUTH[1], 0.55), true);

  // ---- quello che sta sopra
  const column = (x, z, h) => {
    for (let k = 0; k < 3; k++) box(M.stone, x, TOP + k * 0.25, z, 3.6 - k * 0.7, 0.25, 3.6 - k * 0.7, COPING, 0.5);
    box(M.stone, x, TOP + 0.75, z, 1.5, 1.7, 1.5, WHITE, 0.5);
    lathe(M.plain, x, z, TOP + 2.45, [[0.55, 0], [0.4, h], [0.72, h + 0.45], [0.72, h + 0.8], [0.01, h + 0.8]], WHITE, 12);
    return TOP + 2.45 + h + 0.8;
  };
  let y = column(46.5, -22, 7.5);                              // leone di San Marco
  const BRONZE = rgb('#4a4a3c');
  box(M.plain, 46.5, y + 0.3, -22, 1.8, 0.8, 0.6, BRONZE);
  box(M.plain, 47.4, y + 0.9, -22, 0.7, 0.8, 0.7, BRONZE);
  for (const dx of [-0.7, 0.6]) box(M.plain, 46.5 + dx, y, -22, 0.25, 0.35, 0.5, BRONZE);
  y = column(0, -43, 7);                                       // Giustizia
  figure(M.plain, 0, -43, y, 2.4, WHITE, true);
  for (const [x, z] of [[31.5, -29.5], [12, -37.5]]) {         // Ercole e Caco
    box(M.stone, x, TOP, z, 1.7, 0.3, 1.7, COPING);
    box(M.stone, x, TOP + 0.3, z, 1.25, 1.5, 1.25, STONE);
    figure(M.plain, x, z, TOP + 1.8, 3.8, WHITE);
  }
  lathe(M.plain, 55.5, -27, TOP, [[2.3, 0], [2.3, 0.6], [2, 0.6], [2, 0.3], [0.01, 0.3]], STONE, 16);       // fontana
  lathe(M.plain, 55.5, -27, TOP + 0.3, [[0.45, 0], [0.28, 1.3], [1.05, 1.55], [0.25, 1.75], [0.18, 2.5], [0.01, 2.6]], WHITE, 12);
  box(M.stone, 5, TOP, -52, 2.2, 1.9, 2.2, COPING, 0.6);       // statua della Pace
  figure(M.plain, 5, -52, TOP + 1.9, 2.6, WHITE);
}
