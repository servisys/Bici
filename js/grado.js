// Grado: la basilica di Sant'Eufemia col campanile e l'angelo, il battistero e
// Santa Maria delle Grazie. Modellati a occhio su fotografie, non rilievi. Gli
// indici degli edifici valgono per il data/grado.json attuale.
import * as THREE from '../vendor/three.module.min.js';
import { oriented, lathe, box, rgb } from './geom.js';
import { piazzaDucaPrima, piazzaDuca } from './grado-piazza.js';
import { mareGradoPrima, mareGrado } from './grado-mare.js';
import { barbanaPrima, barbana } from './barbana.js';

const EUFEMIA = 1060, BATTISTERO = 1055, GRAZIE = 1035, CAMPANILE = 962;

export function gradoPrima(city) {
  piazzaDucaPrima(city);
  mareGradoPrima(city);
  barbanaPrima(city);
  for (const i of [EUFEMIA, BATTISTERO, GRAZIE, CAMPANILE]) city.buildings[i].skip = true;
}

const P2 = (x, z) => new THREE.Vector2(x, z);
const wallSeg = (city, ax, az, bx, bz) => {
  const s = [ax, az, bx, bz];
  s.open = []; s.solid = true;
  city.walls.add(...s, s);
};

const BRICK = '#c09272', BRICK2 = '#b4866a', STONE = '#d8cfbb', ROOF = '#a5533a', DARK = '#35302c';

// parete da a a b con finestre ad arco (vista da fuori, a a sinistra)
function sheet(M, a, b) {
  const len = a.distanceTo(b), d = b.clone().sub(a).divideScalar(len), n = P2(-d.y, d.x);
  const at = (u, y, off = 0) => [a.x + d.x * u + n.x * off, y, a.y + d.y * u + n.y * off];
  const quad = (mesh, u0, u1, y0, y1, off, c) => mesh.quad(at(u0, y0, off), at(u1, y0, off), at(u1, y1, off), at(u0, y1, off), c,
    [u0 / 2, y0 / 2, u1 / 2, y0 / 2, u1 / 2, y1 / 2, u0 / 2, y1 / 2]);
  const arch = (u, y, w, h, off, c) => {
    quad(M.plain, u - w, u + w, y, y + h, off, c);
    for (let k = 0; k < 8; k++) {
      const s = k / 8 * Math.PI, t = (k + 1) / 8 * Math.PI;
      M.plain.tri(at(u, y + h, off), at(u + Math.cos(s) * w, y + h + Math.sin(s) * w, off), at(u + Math.cos(t) * w, y + h + Math.sin(t) * w, off), c);
    }
  };
  return { len, at, quad, arch };
}

// Sant'Eufemia: navata alta, navatelle, abside; u verso l'abside, v di lato
function basilica(city, M) {
  const o = [-776, 229], e = [0.84, -0.543], s = [0.543, 0.84];   // s: verso sud
  const y0 = city.height(...o);
  const V = (u, v) => P2(o[0] + e[0] * u + s[0] * v, o[1] + e[1] * u + s[1] * v);
  const P = (u, v, y) => { const p = V(u, v); return [p.x, y0 + y, p.y]; };
  const brick = rgb(BRICK), dark = rgb(DARK), trim = rgb(STONE), roof = rgb(ROOF);
  const L = 36, W = 10.6, N = 5.6;                                 // lunghezza, mezza larghezza, mezza navata

  const tile = (a, b, c, d) => M.tiles.quad(a, b, c, d, roof, [0, 0, 12, 0, 12, 3, 0, 3]);
  // fianchi delle navatelle e della navata alta, con le finestre
  for (const side of [-1, 1]) {
    const a = V(side > 0 ? 0 : L, side * W), b = V(side > 0 ? L : 0, side * W), f = sheet(M, a, b);
    f.quad(M.brick, 0, L, y0 - 1.5, y0 + 6.8, 0, brick);
    for (let u = 3; u < L - 1; u += 4.6) f.arch(u, y0 + 2.6, 0.6, 1.8, 0.05, dark);
    const c = V(side > 0 ? 0 : L, side * N), d = V(side > 0 ? L : 0, side * N), g = sheet(M, c, d);
    g.quad(M.brick, 0, L, y0 + 6.5, y0 + 12.6, 0, rgb(BRICK2));
    for (let u = 2.6; u < L - 1; u += 3.6) g.arch(u, y0 + 8.6, 0.6, 1.9, 0.05, dark);
    tile(P(0, side * (W + 0.3), 6.6), P(L, side * (W + 0.3), 6.6), P(L, side * N, 8.4), P(0, side * N, 8.4));
    tile(P(-0.2, side * (N + 0.3), 12.5), P(L + 0.2, side * (N + 0.3), 12.5), P(L + 0.2, 0, 15.2), P(-0.2, 0, 15.2));
  }
  // facciata e fondo: navata col timpano, navatelle con lo spiovente
  for (const [u, front] of [[0, true], [L, false]]) {
    const a = V(u, front ? -W : W), b = V(u, front ? W : -W), f = sheet(M, a, b), m = W;
    const [muro, tono] = front ? [M.plain, rgb('#9d978a')] : [M.brick, brick];        // davanti è intonacata grigia
    f.quad(muro, 0, 2 * W, y0 - 1.5, y0 + 6.8, 0, tono);
    f.quad(muro, m - N, m + N, y0 + 6.8, y0 + 12.6, 0, tono);
    muro.tri(f.at(m - N, y0 + 12.6), f.at(m + N, y0 + 12.6), f.at(m, y0 + 15.2), tono);
    for (const [x0, x1] of [[0, m - N], [2 * W, m + N]]) muro.tri(f.at(x0, y0 + 6.8), f.at(x1, y0 + 6.8), f.at(x1, y0 + 8.4), tono);
    if (!front) continue;
    for (const x of [m - 3.8, m, m + 3.8]) f.arch(x, y0 + 7.6, 0.75, 2.4, 0.07, dark);
    f.quad(M.stone, m - 1.7, m + 1.7, y0, y0 + 4.3, 0.1, trim);
    f.quad(M.plain, m - 1.2, m + 1.2, y0, y0 + 3.6, 0.16, rgb('#5c4330'));
    for (const x of [m - 8, m + 8]) f.quad(M.plain, x - 0.7, x + 0.7, y0, y0 + 2.6, 0.08, rgb('#5c4330'));
  }
  // l'ingresso di fianco, sul Campo dei Patriarchi: un avancorpo col timpano e la porta ad arco
  {
    const a = V(0.6, -W - 1.4), b = V(6.6, -W - 1.4), f = sheet(M, a, b);
    f.quad(M.brick, 0, 6, y0 - 1.5, y0 + 7.2, 0, brick);
    M.brick.tri(f.at(0, y0 + 7.2), f.at(6, y0 + 7.2), f.at(3, y0 + 8.8), brick);
    for (const [u, q] of [[0, V(0.6, -W)], [6, V(6.6, -W)]]) {
      const p = f.at(u, 0);
      M.brick.quad([p[0], y0 - 1.5, p[2]], [q.x, y0 - 1.5, q.y], [q.x, y0 + 7.2, q.y], [p[0], y0 + 7.2, p[2]], brick);
      wallSeg(city, p[0], p[2], q.x, q.y);
    }
    f.arch(3, y0, 1.35, 2.7, 0.05, rgb('#e2d6bc'));
    f.arch(3, y0, 0.9, 2.4, 0.09, rgb('#3d2c22'));
    tile(P(0.3, -W - 1.7, 7.2), P(3.6, -W - 1.7, 8.9), P(3.6, -W, 8.9), P(0.3, -W, 7.2));
    tile(P(3.6, -W - 1.7, 8.9), P(6.9, -W - 1.7, 7.2), P(6.9, -W, 7.2), P(3.6, -W, 8.9));
    wallSeg(city, a.x, a.y, b.x, b.y);
  }
  // abside poligonale in fondo
  const ring = [-4, -2.6, 0, 2.6, 4].map(v => V(L + (v === 0 ? 4.6 : Math.abs(v) < 3 ? 3.6 : 0), v));
  for (let k = 0; k + 1 < ring.length; k++) {
    const f = sheet(M, ring[k + 1], ring[k]);
    f.quad(M.brick, 0, f.len, y0 - 1.5, y0 + 9, 0, brick);
    f.arch(f.len / 2, y0 + 4.4, 0.5, 1.8, 0.05, dark);
    M.tiles.tri([ring[k].x, y0 + 9, ring[k].y], [ring[k + 1].x, y0 + 9, ring[k + 1].y], P(L, 0, 11.4), roof);
    wallSeg(city, ring[k].x, ring[k].y, ring[k + 1].x, ring[k + 1].y);
  }
  const c = [V(0, -W), V(L, -W), V(L, W), V(0, W)];
  c.forEach((a, k) => { const b = c[(k + 1) % 4]; wallSeg(city, a.x, a.y, b.x, b.y); });
}

// il campanile con la cella, il tamburo dell'orologio, la cuspide e l'angelo
function campanile(city, M) {
  const x = -766.5, z = 240.5, S = 6.6, turn = Math.atan2(-0.543, 0.84), y = city.height(x, z);
  const brick = rgb(BRICK), dark = rgb(DARK), trim = rgb(STONE), BRONZE = rgb('#3f4d44');
  box(M.brick, x, y - 2, z, S, 26, S, brick, turn);
  box(M.stone, x, y + 24, z, S + 0.6, 0.45, S + 0.6, trim, turn);
  const e = P2(Math.cos(turn), Math.sin(turn)), s = P2(-e.y, e.x);
  const corner = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([i, j]) => P2(x + (e.x * i + s.x * j) * S / 2, z + (e.y * i + s.y * j) * S / 2));
  corner.forEach((a, k) => {
    const b = corner[(k + 1) % 4];
    const f = sheet(M, a, b);
    for (const u of [S / 2 - 1.3, S / 2 + 1.3]) f.arch(u, y + 19.6, 0.75, 2.4, 0.06, dark);
    wallSeg(city, a.x, a.y, b.x, b.y);
  });
  lathe(M.brick, x, z, y + 24.4, [[3, 0], [3, 3.6], [3.4, 3.9]], brick, 8, turn);
  for (let k = 0; k < 4; k++) {                          // i quattro orologi
    const a = turn + k * Math.PI / 2, nx = Math.cos(a), nz = Math.sin(a), r = 2.86;
    const C = (u, v) => [x + nx * r - nz * u, y + 26.4 + v, z + nz * r + nx * u];
    for (let i = 0; i < 16; i++) {
      const p = i / 16 * Math.PI * 2, q = (i + 1) / 16 * Math.PI * 2;
      M.plain.tri(C(0, 0), C(Math.cos(p) * 1.05, Math.sin(p) * 1.05), C(Math.cos(q) * 1.05, Math.sin(q) * 1.05), rgb('#ece7d8'));
    }
  }
  lathe(M.tiles, x, z, y + 28.3, [[3.3, 0], [0.25, 12.5]], rgb('#8f4f38'), 8, turn);
  // l'"Anzolo" di Grado
  lathe(M.plain, x, z, y + 40.8, [[0.3, 0], [0.18, 0.4], [0.45, 0.9], [0.25, 2], [0.1, 2.15], [0.22, 2.45], [0.02, 2.7]], BRONZE, 8);
  box(M.plain, x, y + 42.2, z, 2, 0.9, 0.14, BRONZE, turn + 0.9);
}

// il battistero ottagonale
function battistero(city, M) {
  const ring = oriented(city.buildings[BATTISTERO].rings[0], false);
  const c = ring.reduce((a, p) => a.addScaledVector(p, 1 / ring.length), P2(0, 0)), y = city.height(c.x, c.y), R = 6.6;
  lathe(M.brick, c.x, c.y, y - 1, [[R, 0], [R, 8.4]], rgb(BRICK), 8, Math.PI / 8);
  lathe(M.stone, c.x, c.y, y + 7.2, [[R + 0.2, 0], [R + 0.2, 0.35]], rgb(STONE), 8, Math.PI / 8);
  lathe(M.tiles, c.x, c.y, y + 7.5, [[R + 0.4, 0], [0.1, 2.8]], rgb(ROOF), 8, Math.PI / 8);
  const pts = Array.from({ length: 8 }, (_, k) => P2(c.x + Math.cos(k * Math.PI / 4 + Math.PI / 8) * R, c.y + Math.sin(k * Math.PI / 4 + Math.PI / 8) * R));
  pts.forEach((a, k) => {
    const b = pts[(k + 1) % 8], f = sheet(M, b, a);
    f.arch(f.len / 2, y + 3.6, 0.55, 1.6, 0.06, rgb(DARK));
    wallSeg(city, a.x, a.y, b.x, b.y);
  });
}

// Santa Maria delle Grazie: piccola basilica accanto
function grazie(city, M) {
  const ring = oriented(city.buildings[GRAZIE].rings[0], false), y0 = city.height(ring[0].x, ring[0].y);
  const brick = rgb(BRICK2), dark = rgb(DARK), roof = rgb(ROOF);
  const a = P2(-808.2, 192.7), b = P2(-799.3, 202.5), c = P2(-783.9, 188.9), d = P2(-792.7, 178.7);
  for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]]) {
    const f = sheet(M, p, q);
    f.quad(M.brick, 0, f.len, y0 - 1.5, y0 + 7, 0, brick);
    for (let u = 3; u < f.len - 2; u += 3.6) f.arch(u, y0 + 3.6, 0.5, 1.5, 0.05, dark);
    wallSeg(city, p.x, p.y, q.x, q.y);
  }
  const m = (p, q) => p.clone().add(q).multiplyScalar(0.5), w = m(a, b), e = m(c, d);
  const R = p => [p.x, y0 + 9.6, p.y], E = p => [p.x, y0 + 7, p.y];
  M.brick.tri(E(a), E(b), R(w), brick);
  M.brick.tri(E(c), E(d), R(e), brick);
  M.tiles.quad(E(b), E(c), R(e), R(w), roof, [0, 0, 8, 0, 8, 3, 0, 3]);
  M.tiles.quad(E(d), E(a), R(w), R(e), roof, [0, 0, 8, 0, 8, 3, 0, 3]);
}

export function grado(city, M) {
  basilica(city, M);
  campanile(city, M);
  battistero(city, M);
  grazie(city, M);
  piazzaDuca(city, M);
  mareGrado(city, M);
  barbana(city, M);
}
