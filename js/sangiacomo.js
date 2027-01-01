// Piazza San Giacomo (Matteotti): lastricato rialzato di tre gradini, la fontana
// al centro e la colonna della Vergine sul suo basamento.
import * as THREE from '../vendor/three.module.min.js';
import { box, lathe, rgb } from './geom.js';
import { segmentDistance } from './data.js';

export const RISE = 0.48;
const SHAPE = [[-175, -15.5], [-136, -35], [-115.5, -9.5], [-158, 24.5]];     // bordo del ripiano

// fuori da Udine queste coordinate non vogliono dire niente
let spento = false;
export const spegniSanGiacomo = () => { spento = true; };
export const accendiSanGiacomo = () => { spento = false; };     // la città dentro la carta (js/unica.js)

export function inSanGiacomo(x, z) {
  if (spento) return false;
  let odd = false;
  for (let i = 0, j = SHAPE.length - 1; i < SHAPE.length; j = i++) {
    const [ax, az] = SHAPE[i], [bx, bz] = SHAPE[j];
    if ((az > z) !== (bz > z) && x < ax + (z - az) / (bz - az) * (bx - ax)) odd = !odd;
  }
  return odd;
}

const EDGE = SHAPE.map((p, i) => [p, SHAPE[(i + 1) % SHAPE.length]]);
// di quanto il piano è più alto della strada (a piedi ci si sale dai gradini)
export function giacomoRise(x, z) {
  if (spento) return 0;
  if (inSanGiacomo(x, z)) return RISE;
  if (x < -178 || x > -112 || z < -38 || z > 28) return 0;
  const d = Math.min(...EDGE.map(([a, b]) => segmentDistance(x, z, ...a, ...b).d));
  return d < 1.5 ? RISE * (1 - d / 1.5) : 0;
}

const PIETRA = rgb('#cfc7b6'), CHIARA = rgb('#ddd7c8'), BIANCO = rgb('#e9e4d8'), ACQUA = rgb('#41585a'), PIGNA = rgb('#3b3a30'), WHITE = rgb('#ffffff');

export function giacomoPiazza(city, M, figure) {
  const at = (x, z) => city.height(x, z);
  const solid = (p, q, step, salta) => {
    const seg = [p[0], p[1], q[0], q[1]];
    seg.open = []; seg.solid = true; seg.step = step; seg.salta = salta; seg.gradino = step;   // gradino: ci salgono anche i mezzi
    city.walls.add(...seg, seg);
  };
  // ripiano: il quadrilatero diviso in riquadri che seguono il terreno
  const [a, b, c, d] = SHAPE, mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const N = 24, P = (u, v) => { const [x, z] = mix(mix(a, b, u), mix(d, c, u), v); return [x, at(x, z) + RISE, z]; };
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) M.piazza.quad(P(i / N, j / N), P(i / N, (j + 1) / N), P((i + 1) / N, (j + 1) / N), P((i + 1) / N, j / N), WHITE);

  // tre gradini tutto attorno
  const centre = [-146, -9];
  const grow = k => SHAPE.map(([x, z]) => {
    const l = Math.hypot(x - centre[0], z - centre[1]);
    return [x + (x - centre[0]) / l * k * 0.5, z + (z - centre[1]) / l * k * 0.5];
  });
  for (let k = 0; k < 3; k++) {
    const inner = grow(k), outer = grow(k + 1), up = RISE - k * RISE / 3, down = up - RISE / 3;
    inner.forEach((p, i) => {
      const j = (i + 1) % inner.length, n = 30;
      for (let s = 0; s < n; s++) {
        const i0 = mix(p, inner[j], s / n), i1 = mix(p, inner[j], (s + 1) / n), o0 = mix(outer[i], outer[j], s / n), o1 = mix(outer[i], outer[j], (s + 1) / n);
        const V = (q, h) => [q[0], at(...q) + h, q[1]];
        M.stone.quad(V(i0, up), V(i1, up), V(o1, up), V(o0, up), k % 2 ? PIETRA : CHIARA);
        M.stone.quad(V(o0, up), V(o1, up), V(o1, down), V(o0, down), rgb('#9d9686'));
      }
    });
  }
  grow(3).forEach((p, i, all) => solid(p, all[(i + 1) % all.length], true));   // a piedi si sale

  // fontana: quattro gradini tondi, vasca ottagonale, fusto, coppa grande e coppa piccola
  let [x, z] = city.oggetti?.giacomo_fontana ?? [-147, -7], y = at(x, z) + RISE;
  for (let k = 0; k < 4; k++) lathe(M.stone, x, z, y + k * 0.16, [[3.7 - k * 0.42, 0], [3.7 - k * 0.42, 0.16], [2, 0.16]], k % 2 ? PIETRA : CHIARA, 32);
  y += 0.64;
  lathe(M.plain, x, z, y, [[2.05, 0], [2.05, 0.1], [1.92, 0.16], [1.92, 0.52], [2.08, 0.6], [2.08, 0.72], [1.78, 0.72], [1.78, 0.45]], PIETRA, 8, Math.PI / 8);
  lathe(M.plain, x, z, y, [[1.8, 0.46], [0.01, 0.46]], ACQUA, 8, Math.PI / 8);
  lathe(M.plain, x, z, y + 0.3, [[0.55, 0], [0.55, 0.3], [0.3, 0.45], [0.42, 0.8], [0.2, 1.25], [0.34, 1.45]], PIETRA, 14);      // balaustro
  lathe(M.plain, x, z, y + 1.75, [[0.34, 0], [1.05, 0.22], [1.42, 0.46], [1.5, 0.55], [1.5, 0.66], [1.32, 0.66], [1.25, 0.56], [0.01, 0.56]], PIETRA, 24);
  for (let k = 0; k < 24; k++) {                                                   // scanalature sotto la coppa
    const t = k / 24 * Math.PI * 2;
    lathe(M.plain, x + Math.cos(t) * 1.14, z + Math.sin(t) * 1.14, y + 2, [[0.02, 0], [0.11, 0.14], [0.08, 0.3], [0.01, 0.34]], CHIARA, 6);
  }
  lathe(M.plain, x, z, y + 2.3, [[0.22, 0], [0.14, 0.3], [0.26, 0.45], [0.62, 0.62], [0.66, 0.74], [0.5, 0.74], [0.01, 0.68]], PIETRA, 18);
  lathe(M.plain, x, z, y + 2.98, [[0.08, 0], [0.24, 0.16], [0.2, 0.36], [0.01, 0.56]], PIGNA, 9);
  for (let k = 0; k < 16; k++) {
    const t = k / 16 * Math.PI * 2, u = (k + 1) / 16 * Math.PI * 2;
    // al piede i mezzi salgono con le ruote; a piedi i quattro gradini si salgono fino alla vasca
    solid([x + Math.cos(t) * 3.7, z + Math.sin(t) * 3.7], [x + Math.cos(u) * 3.7, z + Math.sin(u) * 3.7], true, true);      // saltando si passa
    solid([x + Math.cos(t) * 2.08, z + Math.sin(t) * 2.08], [x + Math.cos(u) * 2.08, z + Math.sin(u) * 2.08]);
    // e il balaustro al centro: chi salta il bordo non lo attraversa
    solid([x + Math.cos(t) * 0.6, z + Math.sin(t) * 0.6], [x + Math.cos(u) * 0.6, z + Math.sin(u) * 0.6]);
  }

  // colonna con la Vergine sul basamento a gradini
  [x, z] = city.oggetti?.giacomo_colonna ?? [-165.5, 2.5]; y = at(x, z) + RISE;
  for (let k = 0; k < 3; k++) box(M.stone, x, y + k * 0.22, z, 3.8 - k * 0.7, 0.22, 3.8 - k * 0.7, CHIARA, 0.55);
  box(M.stone, x, y + 0.66, z, 1.6, 1.8, 1.6, PIETRA, 0.55);
  lathe(M.plain, x, z, y + 2.46, [[0.55, 0], [0.4, 0.4], [0.33, 8.4], [0.62, 8.8], [0.62, 9.2], [0.01, 9.2]], CHIARA, 12);
  figure(M.plain, x, z, y + 11.66, 2.4, BIANCO, false);
}
