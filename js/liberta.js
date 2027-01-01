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

// Il lato verso la salita: gradini continui a quote orizzontali, che si stringono man mano che la
// strada sale; dove è più alta di un metro e mezzo, muro con parapetto
function latoSalita(city, M, solid) {
  const PASSO = 0.4, ALZ = 0.17, PED = 0.32, MURO = 1.5, CIGLIO = 1.3;
  const fuori = WEST.slice(1).map((q, i) => {
    const p = WEST[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    let n = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
    if (inside((p[0] + q[0]) / 2 + n[0] * 0.3, (p[1] + q[1]) / 2 + n[1] * 0.3)) n = [-n[0], -n[1]];
    return n;
  });
  const nodo = i => {                       // normale nei vertici: media dei due lati
    const a = fuori[Math.max(0, i - 1)], b = fuori[Math.min(fuori.length - 1, i)], l = Math.hypot(a[0] + b[0], a[1] + b[1]);
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
  };
  const punti = [];
  WEST.slice(1).forEach((q, i) => {
    const p = WEST[i], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / PASSO), na = nodo(i), nb = nodo(i + 1);
    for (let k = i ? 1 : 0; k <= n; k++) {
      const t = k / n, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t;
      const nx = na[0] + (nb[0] - na[0]) * t, nz = na[1] + (nb[1] - na[1]) * t, l = Math.hypot(nx, nz);
      punti.push({ x, z, n: [nx / l, nz / l], r: city.height(x + nx / l * 0.5, z + nz / l * 0.5) + 0.06 });
    }
  });
  for (let i = 1; i < punti.length; i++) punti[i].r = Math.max(punti[i].r, punti[i - 1].r);
  const P = (p, d, y) => [p.x + p.n[0] * d, y, p.z + p.n[1] * d];      // d > 0 verso la strada
  // faccia verticale girata verso (vx, vz): una sola, altrimenti le ombre la rigano
  const faccia = (mesh, a, b, c, d, color, [vx, vz]) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nx = u[1] * w[2] - u[2] * w[1], nz = u[0] * w[1] - u[1] * w[0];
    if (Math.abs(nx) + Math.abs(nz) < 1e-9) {                       // lato di altezza nulla in a: si usa b-c
      const t = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
      nx = u[1] * t[2] - u[2] * t[1]; nz = u[0] * t[1] - u[1] * t[0];
    }
    if (nx * vx + nz * vz >= 0) mesh.quad(a, b, c, d, color); else mesh.quad(d, c, b, a, color);
  };
  const dentro = p => [-p.n[0], -p.n[1]];
  const piano = (a, b, c, d, color) => { M.plain.top(a, b, c, color); M.plain.top(a, c, d, color); };
  const fondo = p => street(p.x) - 0.6;
  // la quota dei piedi sui gradini: verso la strada se è più bassa della piazza, sennò verso la piazza
  const aPiedi = (a, b) => {
    const len = Math.hypot(b.x - a.x, b.z - a.z), u = [(b.x - a.x) / len, (b.z - a.z) / len];
    let out = [-u[1], u[0]];
    if (out[0] * (a.n[0] + b.n[0]) + out[1] * (a.n[1] + b.n[1]) < 0) out = [u[1], -u[0]];     // verso la strada
    const r = (a.r + b.r) / 2, reach = Math.abs(TOP - r) / ALZ * PED + PED;
    const scala = r < TOP ? { out, top: TOP, low: r, deep: 0.1 } : { out: [-out[0], -out[1]], top: r, low: TOP, deep: 0.1 };
    (city.stairs ||= []).push({ a: [a.x, a.z], u, len, reach, ...scala });
  };
  for (let i = 1; i < punti.length; i++) {
    const a = punti[i - 1], b = punti[i], alto = b.r - TOP > MURO, eraAlto = a.r - TOP > MURO;
    // il bordo ferma bici e mezzi; dove non c'è il parapetto è fatto di gradini e a piedi ci si passa
    const bordo = solid([a.x, a.z], [b.x, b.z]);
    if (!alto && !eraAlto) { bordo.step = true; aPiedi(a, b); }
    if (alto) {
      // muro arretrato (il terreno non sbuca nella piazza), fascia in cima e parapetto sul ciglio.
      // Dalla piazza si vede il muro arretrato: ci si ferma lì, non 1,3 m più dentro sul ciglio
      const faccia0 = p => [p.x - p.n[0] * CIGLIO, p.z - p.n[1] * CIGLIO];
      solid(faccia0(a), faccia0(b));
      if (!eraAlto) solid(faccia0(a), [a.x, a.z]);
      faccia(M.stone, P(a, -CIGLIO, TOP - 0.1), P(b, -CIGLIO, TOP - 0.1), P(b, -CIGLIO, b.r), P(a, -CIGLIO, a.r), STONE, dentro(a));
      faccia(M.stone, P(a, 0, fondo(a)), P(b, 0, fondo(b)), P(b, 0, b.r), P(a, 0, a.r), STONE, a.n);
      piano(P(a, -CIGLIO, a.r), P(b, -CIGLIO, b.r), P(b, 0, b.r), P(a, 0, a.r), COPING);
      for (const d of [0.05, -0.35]) faccia(M.stone, P(a, d, a.r), P(b, d, b.r), P(b, d, b.r + 0.85), P(a, d, a.r + 0.85), STONE, d > 0 ? a.n : dentro(a));
      piano(P(a, -0.42, a.r + 0.86), P(b, -0.42, b.r + 0.86), P(b, 0.12, b.r + 0.86), P(a, 0.12, a.r + 0.86), COPING);
      if (!eraAlto) faccia(M.stone, P(a, -CIGLIO, TOP - 0.1), P(a, 0, TOP - 0.1), P(a, 0, a.r + 0.85), P(a, -CIGLIO, a.r + 0.85), STONE, [a.x - b.x, a.z - b.z]);
      continue;
    }
    faccia(M.stone, P(a, 0, fondo(a)), P(b, 0, fondo(b)), P(b, 0, Math.max(TOP, b.r)), P(a, 0, Math.max(TOP, a.r)), STONE, a.n);
    if (Math.max(a.r, b.r) > TOP) {
      // ciglio alla quota della strada, poi un gradino per ogni quota scendendo nella piazza
      const da = p => -Math.max(0, p.r - TOP) / ALZ * PED;
      piano(P(a, -PED, Math.max(TOP, a.r)), P(b, -PED, Math.max(TOP, b.r)), P(b, 0, Math.max(TOP, b.r)), P(a, 0, Math.max(TOP, a.r)), COPING);
      for (let y = TOP; y < b.r; y += ALZ) {
        const fondoA = -PED + da(a) + (y - TOP) / ALZ * PED, fondoB = -PED + da(b) + (y - TOP) / ALZ * PED;
        const ia = Math.min(-PED, fondoA), ib = Math.min(-PED, fondoB), ya = Math.min(y, a.r), yb = Math.min(y, b.r);
        if (y > TOP) piano(P(a, ia, ya), P(b, ib, yb), P(b, -PED, yb), P(a, -PED, ya), COPING);
        faccia(M.plain, P(a, ia - 0.001, Math.max(TOP, ya - ALZ)), P(b, ib - 0.001, Math.max(TOP, yb - ALZ)), P(b, ib - 0.001, yb), P(a, ia - 0.001, ya), RISER, dentro(a));
      }
    }
    // dove la strada è più bassa della piazza i gradini scendono verso la strada
    for (let k = 1; TOP - k * ALZ > Math.min(a.r, b.r) - ALZ; k++) {
      const y = TOP - k * ALZ, ya = Math.max(y, a.r - 0.04), yb = Math.max(y, b.r - 0.04);
      if (a.r > TOP && b.r > TOP) break;
      piano(P(a, (k - 1) * PED, ya), P(b, (k - 1) * PED, yb), P(b, k * PED, yb), P(a, k * PED, ya), COPING);
      faccia(M.plain, P(a, k * PED, Math.min(ya, a.r - 0.3)), P(b, k * PED, Math.min(yb, b.r - 0.3)), P(b, k * PED, yb), P(a, k * PED, ya), RISER, a.n);
    }
  }
  const primo = punti.find(p => p.r - TOP > MURO);
  if (primo) box(M.stone, primo.x, TOP - 0.1, primo.z, 0.6, primo.r + 1.1 - TOP, 0.6, COPING, Math.atan2(primo.n[1], primo.n[0]));
}

export function terrace(city, M, figure) {
  const V = (p, y) => [p[0], y, p[1]];
  const solid = (p, q) => {
    const seg = [p[0], p[1], q[0], q[1]];
    seg.open = []; seg.solid = true;                 // nessun varco, neanche dove nei dati finisce una scalinata
    city.walls.add(...seg, seg);
    return seg;
  };
  const pts = SHAPE.map(([x, z]) => new THREE.Vector2(x, z));
  for (const tri of THREE.ShapeUtils.triangulateShape(pts, []))
    M.stone.top(...tri.map(i => [pts[i].x, TOP, pts[i].y]), GRAVEL);

  // muro di sostegno con copertina; verso la salita diventa parapetto
  SHAPE.forEach((p, i) => {
    const q = SHAPE[(i + 1) % SHAPE.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = Math.ceil(len / 2), turn = Math.atan2(q[1] - p[1], q[0] - p[0]), west = i < WEST.length - 1;
    const at = t => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (let k = 0; k < n; k++) {
      const a = at(k / n), b = at((k + 1) / n), m = at((k + 0.5) / n);
      if (west) continue;                             // il bordo verso la salita lo mette latoSalita
      solid(a, b);
      const top = TOP + 0.12;
      M.stone.quad(V(a, street(a[0]) - 0.6), V(b, street(b[0]) - 0.6), V(b, top), V(a, top), STONE);
      box(M.stone, m[0], top, m[1], len / n + 0.02, 0.16, 0.5, COPING, turn);
    }
  });
  latoSalita(city, M, solid);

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
  // Fontana d'angolo (Carrara, 1542): sta a cavallo del muro est, con la base tonda sulla strada,
  // il tamburo con i mascheroni, la ringhiera e la vasca alta in pietra scura
  function fountain(x, z) {
    const low = street(x) - 0.1, H = TOP + 0.35 - low;
    const DARK = rgb('#77746a'), WATER = rgb('#4f7f86'), N = 32;
    const ring = (r, i, n) => [x + Math.cos(i / n * Math.PI * 2) * r, z + Math.sin(i / n * Math.PI * 2) * r];
    lathe(M.plain, x, z, low, [[4.2, 0], [4.2, 0.22], [3.6, 0.22], [3.6, 0.42], [2.6, 0.42]], COPING, N);
    lathe(M.plain, x, z, low + 0.42, [[2.95, 0], [2.95, 0.18], [2.7, 0.3], [2.7, H - 0.72], [2.95, H - 0.62],
      [2.95, H - 0.42], [2.35, H - 0.42]], STONE, N);
    lathe(M.plain, x, z, low + H, [[2.35, 0], [2.35, 0.22], [1.95, 0.22], [1.95, 0.44], [1.55, 0.44], [1.55, 0.6], [1.3, 0.6],
      [1.3, 0.5]], COPING, N);
    lathe(M.plain, x, z, low + H + 0.5, [[1.3, 0], [0.01, 0]], WATER, N);
    for (let i = 0; i < 8; i++) {                             // mascheroni a testa di leone con lo zampillo
      const t = (i + 0.5) / 8 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), y = low + 1.35;
      const put = (r, h, w, ht, d, col) => box(M.plain, x + c * r, h, z + s * r, d, ht, w, col, t);
      put(2.74, y - 0.08, 0.5, 0.5, 0.14, DARK);
      put(2.85, y + 0.04, 0.28, 0.22, 0.16, STONE);
      put(3.05, y - 0.22, 0.04, 0.3, 0.04, WATER);
    }
    for (let i = 0; i < 24; i++) {                            // ringhiera in ferro
      const a = ring(2.15, i, 24), b = ring(2.15, i + 1, 24), y = low + H + 0.22;
      box(M.plain, a[0], y, a[1], 0.05, 0.85, 0.05, IRON);
      for (const h of [0.2, 0.83]) M.plain.quad([a[0], y + h, a[1]], [b[0], y + h, b[1]], [b[0], y + h + 0.05, b[1]], [a[0], y + h + 0.05, a[1]], IRON);
    }
    lathe(M.plain, x, z, low + H + 0.5, [[0.62, 0], [0.62, 0.2], [0.3, 0.35], [0.46, 0.8], [0.2, 1.25], [0.32, 1.5],
      [1.55, 1.85], [1.65, 2.05], [1.45, 2.05]], DARK, N);
    lathe(M.plain, x, z, low + H + 2.5, [[1.45, 0], [0.01, 0]], WATER, N);
    lathe(M.plain, x, z, low + H + 2.5, [[0.34, 0], [0.16, 0.25], [0.3, 0.5], [0.12, 0.7], [0.2, 0.85], [0.01, 1]], DARK, 12);
    for (let i = 0; i < 12; i++) solid(ring(2.95, i, 12), ring(2.95, i + 1, 12));   // il tamburo che si vede: i gradini attorno si salgono
  }
  const column = (x, z, h) => {
    for (let k = 0; k < 3; k++) box(M.stone, x, TOP + k * 0.25, z, 3.6 - k * 0.7, 0.25, 3.6 - k * 0.7, COPING, 0.5);
    box(M.stone, x, TOP + 0.75, z, 1.5, 1.7, 1.5, WHITE, 0.5);
    lathe(M.plain, x, z, TOP + 2.45, [[0.55, 0], [0.4, h], [0.72, h + 0.45], [0.72, h + 0.8], [0.01, h + 0.8]], WHITE, 12);
    return TOP + 2.45 + h + 0.8;
  };
  // nella prova il posto è quello di OpenStreetMap (data/prova-oggetti.json); nel gioco quello a mano
  const posto = (nome, x, z) => city.oggetti?.[nome] ?? [x, z];
  const [mx, mz] = posto('san_marco', 46.5, -22);
  let y = column(mx, mz, 7.5);                              // leone di San Marco
  const BRONZE = rgb('#4a4a3c');
  box(M.plain, mx, y + 0.3, mz, 1.8, 0.8, 0.6, BRONZE);
  box(M.plain, mx + 0.9, y + 0.9, mz, 0.7, 0.8, 0.7, BRONZE);
  for (const dx of [-0.7, 0.6]) box(M.plain, mx + dx, y, mz, 0.25, 0.35, 0.5, BRONZE);
  const [gx, gz] = posto('giustizia', 0, -43);
  y = column(gx, gz, 7);                                       // Giustizia
  figure(M.plain, gx, gz, y, 2.4, WHITE, true);
  for (const [x, z] of [posto('caco', 31.5, -29.5), posto('ercole', 12, -37.5)]) {
    box(M.stone, x, TOP, z, 1.7, 0.3, 1.7, COPING);
    box(M.stone, x, TOP + 0.3, z, 1.25, 1.5, 1.25, STONE);
    figure(M.plain, x, z, TOP + 1.8, 3.8, WHITE);
  }
  fountain(...posto('carrara', 57.6, -25).slice(0, 2));
  const [px, pz] = posto('pace', 5, -52);
  box(M.stone, px, TOP, pz, 2.2, 1.9, 2.2, COPING, 0.6);       // statua della Pace
  figure(M.plain, px, pz, TOP + 1.9, 2.6, WHITE);
}
