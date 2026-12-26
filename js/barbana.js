// L'isola di Barbana, nella laguna di Grado: il santuario neoromanico con la cupola, il campanile
// e il pontile. Modellati sulle piante della mappa e sulle descrizioni, in attesa di fotografie.
// Il terreno, l'acqua, gli alberi e gli altri edifici li mette tools/add_barbana.py in data/grado.json.
import * as THREE from '../vendor/three.module.min.js';
import { oriented, lathe, box, rgb } from './geom.js';

// il pontile: dalla riva alla testata, dove attracca il battello
const PONTILE = [[2158, -2824], [2129, -2815], [2094, -2804]];
const LARGO = 3.6, PIANO = 0.55;

const nome = (city, n) => [...city.landmarks].find(([, v]) => v === n)?.[0];

function suPontile(x, z) {
  return PONTILE.some(([ax, az], i) => {
    const b = PONTILE[i + 1];
    if (!b) return false;
    const dx = b[0] - ax, dz = b[1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < LARGO / 2;
  });
}

export function barbanaPrima(city) {
  for (const n of ['Santuario di Santa Maria di Barbana', 'Campanile di Barbana']) {
    const i = nome(city, n);
    if (i !== undefined) city.buildings[i].skip = true;
  }
  city.molo = suPontile;                 // le barche non ci passano attraverso
  const terra = city.height;
  city.height = (x, z) => (x > 2085 && x < 2165 && z < -2795 && suPontile(x, z) ? Math.max(terra(x, z), PIANO) : terra(x, z));
}

const MURO = '#d6c4a2', COTTO = '#a9684c', PIETRA = '#e2dac8', TETTO = '#a5533a', PIOMBO = '#7d8a8e', SCURO = '#352f2a', LEGNO = '#7a6247';

const muro = (city, ax, az, bx, bz) => {
  const s = [ax, az, bx, bz];
  s.open = []; s.solid = true;
  city.walls.add(...s, s);
};

// parete da a a b (vista da fuori, a a sinistra) con finestre ad arco
function parete(M, a, b, y0) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
  const at = (u, y, off = 0) => [a[0] + dx * u - dz * off, y0 + y, a[1] + dz * u + dx * off];
  const quad = (mesh, u0, u1, h0, h1, off, c) => mesh.quad(at(u0, h0, off), at(u1, h0, off), at(u1, h1, off), at(u0, h1, off), c,
    [u0 / 2, h0 / 2, u1 / 2, h0 / 2, u1 / 2, h1 / 2, u0 / 2, h1 / 2]);
  const mezzo = (u, h, w, off, c) => {
    for (let k = 0; k < 10; k++) {
      const s = k / 10 * Math.PI, t = (k + 1) / 10 * Math.PI;
      M.plain.tri(at(u, h, off), at(u + Math.cos(s) * w, h + Math.sin(s) * w, off), at(u + Math.cos(t) * w, h + Math.sin(t) * w, off), c);
    }
  };
  const arco = (u, h, w, alto, off, c) => { quad(M.plain, u - w, u + w, h, h + alto, off, c); mezzo(u, h + alto, w, off, c); };
  const tondo = (u, h, r, off, c) => {
    for (let k = 0; k < 20; k++) {
      const s = k / 10 * Math.PI, t = (k + 1) / 10 * Math.PI;
      M.plain.tri(at(u, h, off), at(u + Math.cos(s) * r, h + Math.sin(s) * r, off), at(u + Math.cos(t) * r, h + Math.sin(t) * r, off), c);
    }
  };
  return { len, at, quad, arco, tondo };
}

function santuario(city, M) {
  const o = [2150.85, -2732.45], e = [0.802, -0.597], s = [0.597, 0.802];   // e verso l'abside, s verso destra entrando
  const y0 = city.height(...o);
  const V = (u, v) => [o[0] + e[0] * u + s[0] * v, o[1] + e[1] * u + s[1] * v];
  const P = (u, v, y) => { const p = V(u, v); return [p[0], y0 + y, p[1]]; };
  const chiaro = rgb(MURO), cotto = rgb(COTTO), pietra = rgb(PIETRA), tetto = rgb(TETTO), scuro = rgb(SCURO);
  const L = 30, W = 11, N = 6, BASSO = 8.5, ALTO = 14, COLMO = 17;
  const falda = (a, b, c, d) => {
    M.tiles.quad(a, b, c, d, tetto, [0, 0, 12, 0, 12, 3, 0, 3]);
    M.tiles.quad(d, c, b, a, tetto, [0, 3, 12, 3, 12, 0, 0, 0]);
  };

  // la facciata (vista da fuori il lato -v sta a sinistra)
  const f = parete(M, V(0, -W), V(0, W), y0), m = W;
  f.quad(M.plain, 0, 2 * W, -1, BASSO, 0, chiaro);
  f.quad(M.plain, m - N, m + N, BASSO, ALTO, 0, chiaro);
  M.plain.tri(f.at(m - N, ALTO), f.at(m + N, ALTO), f.at(m, COLMO), chiaro);
  for (const u of [0.35, m - N, m + N, 2 * W - 0.35]) f.quad(M.plain, u - 0.35, u + 0.35, 0, u > 1 && u < 2 * W - 1 ? ALTO : BASSO, 0.15, cotto);
  for (const [u, w, alto] of [[m, 1.7, 3.6], [m - 8.4, 1, 2.6], [m + 8.4, 1, 2.6]]) {        // i tre portali
    f.arco(u, 0, w + 0.6, alto, 0.05, pietra);
    f.arco(u, 0, w + 0.3, alto, 0.08, cotto);
    f.arco(u, 0, w, alto, 0.11, scuro);
  }
  f.tondo(m, 10.4, 2.1, 0.05, pietra); f.tondo(m, 10.4, 1.7, 0.08, cotto); f.tondo(m, 10.4, 1.4, 0.11, scuro);
  for (const u of [m - 4.3, m + 4.3]) { f.arco(u, 9.4, 0.75, 1.9, 0.05, cotto); f.arco(u, 9.4, 0.5, 1.8, 0.08, scuro); }
  for (let k = -7; k <= 7; k++) { const u = m + k * 0.75, h = ALTO + (1 - Math.abs(k * 0.75) / N) * (COLMO - ALTO); f.arco(u, h - 1, 0.22, 0.35, 0.06, cotto); }
  for (const [u0, u1] of [[0, m - N], [m + N, 2 * W]]) f.quad(M.plain, u0, u1, BASSO - 0.5, BASSO, 0.2, cotto);
  const cima = V(-0.1, 0);
  box(M.plain, cima[0], y0 + COLMO, cima[1], 0.16, 1.6, 0.16, scuro);
  box(M.plain, cima[0], y0 + COLMO + 1, cima[1], 0.16, 0.16, 0.9, scuro, Math.atan2(e[1], e[0]));

  // fianchi, navatelle e navata alta
  for (const side of [-1, 1]) {
    const g = parete(M, V(side > 0 ? 0 : L, side * W), V(side > 0 ? L : 0, side * W), y0);
    g.quad(M.plain, 0, L, -1, BASSO, 0, chiaro);
    g.quad(M.plain, 0, L, BASSO - 0.45, BASSO, 0.15, cotto);
    for (let u = 3; u < L - 1; u += 4.8) { g.arco(u, 3, 0.85, 2.4, 0.05, cotto); g.arco(u, 3.1, 0.6, 2.25, 0.08, scuro); }
    const h = parete(M, V(side > 0 ? 0 : L, side * N), V(side > 0 ? L : 0, side * N), y0);
    h.quad(M.plain, 0, L, BASSO, ALTO, 0, chiaro);
    h.quad(M.plain, 0, L, ALTO - 0.4, ALTO, 0.15, cotto);
    for (let u = 3; u < L - 1; u += 4.8) h.arco(u, 10.7, 0.6, 1.5, 0.05, scuro);
    falda(P(-0.3, side * (W + 0.4), BASSO), P(L, side * (W + 0.4), BASSO), P(L, side * N, 10.4), P(-0.3, side * N, 10.4));
    M.plain.tri(P(0, side * W, BASSO), P(0, side * N, BASSO), P(0, side * N, 10.4), chiaro);
    falda(P(-0.3, side * (N + 0.4), ALTO), P(L, side * (N + 0.4), ALTO), P(L, 0, COLMO), P(-0.3, 0, COLMO));
  }
  // il fondo con l'abside
  const t = parete(M, V(L, W), V(L, -W), y0);
  t.quad(M.plain, 0, 2 * W, -1, BASSO, 0, chiaro);
  t.quad(M.plain, W - N, W + N, BASSO, ALTO, 0, chiaro);
  M.plain.tri(t.at(W - N, ALTO), t.at(W + N, ALTO), t.at(W, COLMO), chiaro);
  for (let k = 0; k < 6; k++) {
    const a = -Math.PI / 2 + k / 6 * Math.PI, b = -Math.PI / 2 + (k + 1) / 6 * Math.PI, R = 5;
    const p = V(L + Math.cos(a) * R, Math.sin(a) * R), q = V(L + Math.cos(b) * R, Math.sin(b) * R), g = parete(M, q, p, y0);
    g.quad(M.plain, 0, g.len, -1, 9.5, 0, chiaro);
    g.quad(M.plain, 0, g.len, 9.1, 9.5, 0.15, cotto);
    g.arco(g.len / 2, 4.5, 0.55, 2, 0.05, scuro);
    falda([p[0], y0 + 9.5, p[1]], [q[0], y0 + 9.5, q[1]], P(L, 0, 12.5), P(L, 0, 12.5));
    muro(city, ...p, ...q);
  }
  // la cupola sul tamburo a otto lati
  const [cx, cz] = V(21, 0);
  lathe(M.plain, cx, cz, y0 + 13, [[6.2, 0], [6.2, 7.2]], chiaro, 8);
  lathe(M.plain, cx, cz, y0 + 20.2, [[6.5, 0], [6.5, 0.6]], cotto, 8);
  for (let k = 0; k < 8; k++) {
    const a = (k + 0.5) / 8 * Math.PI * 2, r = 6.2 * Math.cos(Math.PI / 8) + 0.06, w = 1.1;
    const c = [cx + Math.cos(a) * r, cz + Math.sin(a) * r], tx = -Math.sin(a) * w, tz = Math.cos(a) * w;
    const g = parete(M, [c[0] + tx, c[1] + tz], [c[0] - tx, c[1] - tz], y0);
    g.arco(w, 16.8, 0.6, 1.9, 0.02, scuro);
  }
  lathe(M.plain, cx, cz, y0 + 20.8, [[6.3, 0], [5.9, 1.7], [4.7, 3.3], [2.9, 4.5], [1.2, 5]], rgb(PIOMBO), 16);
  lathe(M.plain, cx, cz, y0 + 25.6, [[1.3, 0], [1.3, 1.8], [1.6, 2], [0.1, 3.4]], pietra, 8);
  box(M.plain, cx, y0 + 29, cz, 0.14, 1.4, 0.14, scuro);

  for (const [a, b] of [[V(0, -W), V(0, W)], [V(0, W), V(L, W)], [V(L, -W), V(0, -W)]]) muro(city, ...a, ...b);
}

function campanile(city, M) {
  const x = 2174, z = -2732, y = city.height(x, z), giro = Math.atan2(-0.597, 0.802);
  const cotto = rgb(COTTO), pietra = rgb(PIETRA), scuro = rgb(SCURO), c = Math.cos(giro), t = Math.sin(giro);
  box(M.brick, x, y - 1, z, 6.2, 34, 6.2, cotto, giro);
  for (const h of [11, 22, 33]) box(M.stone, x, y + h, z, 6.6, 0.45, 6.6, pietra, giro);
  box(M.stone, x, y + 33.4, z, 5.8, 6.6, 5.8, pietra, giro);
  box(M.stone, x, y + 40, z, 6.8, 0.5, 6.8, pietra, giro);
  for (const [nx, nz] of [[c, t], [-c, -t], [-t, c], [t, -c]]) {
    for (const d of [-1.2, 0, 1.2]) box(M.plain, x + nx * 2.93 - nz * d, y + 34.6, z + nz * 2.93 + nx * d, 0.8, 3.8, 0.06, scuro, Math.atan2(nx, -nz));
    for (const h of [6, 16, 27]) box(M.plain, x + nx * 3.13, y + h, z + nz * 3.13, 0.55, 1.8, 0.06, scuro, Math.atan2(nx, -nz));
  }
  lathe(M.plain, x, z, y + 40.5, [[2.7, 0], [2.7, 2.4], [2.95, 2.6]], pietra, 8);
  lathe(M.plain, x, z, y + 43.1, [[2.9, 0], [2.2, 1.5], [1, 3.2], [0.1, 4.8]], rgb(PIOMBO), 8);
  box(M.plain, x, y + 47.6, z, 0.14, 1.8, 0.14, scuro);
  box(M.plain, x, y + 48.7, z, 0.14, 0.14, 0.9, scuro, giro);
}

function pontile(city, M) {
  const legno = rgb(LEGNO), scuro = rgb('#4d3f30');
  for (let i = 0; i + 1 < PONTILE.length; i++) {
    const [a, b] = [PONTILE[i], PONTILE[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, nx = -dz * LARGO / 2, nz = dx * LARGO / 2;
    for (let u = 0; u < len; u += 0.6) {
      const p = [a[0] + dx * u, a[1] + dz * u], q = [a[0] + dx * Math.min(len, u + 0.55), a[1] + dz * Math.min(len, u + 0.55)];
      M.plain.quad([p[0] - nx, PIANO, p[1] - nz], [p[0] + nx, PIANO, p[1] + nz], [q[0] + nx, PIANO, q[1] + nz], [q[0] - nx, PIANO, q[1] - nz], legno);
      M.plain.quad([q[0] - nx, PIANO, q[1] - nz], [q[0] + nx, PIANO, q[1] + nz], [p[0] + nx, PIANO, p[1] + nz], [p[0] - nx, PIANO, p[1] - nz], legno);
    }
    for (let u = 1; u < len; u += 4) for (const k of [-1, 1]) {
      lathe(M.plain, a[0] + dx * u + nx * k, a[1] + dz * u + nz * k, -1.4, [[0.18, 0], [0.18, 2.7], [0.05, 2.8]], scuro, 6);
    }
  }
}

export function barbana(city, M) {
  if (nome(city, 'Campanile di Barbana') === undefined) return;
  santuario(city, M);
  campanile(city, M);
  pontile(city, M);
}
