// Aquileia: la basilica patriarcale col campanile e il battistero, le colonne del Foro romano
// lungo via Giulia Augusta e i cipressi della Via Sacra. Modellati guardando immagini, usate solo
// come riferimento; la posizione del Foro viene dall’ortofoto. Le altezze di basilica, portico,
// battistero e campanile sono quelle del LiDAR (data/misure/aquileia.json).
import * as THREE from '../vendor/three.module.min.js';
import { box, lathe, rgb, roof } from './geom.js';
import { sheet, shell, capanna, ringOf, centro, wallSeg } from './monumenti.js';

const P2 = (x, z) => new THREE.Vector2(x, z);
const MURO = '#cdbd9d', PIETRA = '#d8cfbb', CHIARO = '#e3dccb', TETTO = '#a5533a', OMBRA = '#3b3632', LEGNO = '#5c4330';
const BASILICA = 316, CAMPANILE = 282, BATTISTERO = 313;

export function aquileiaPrima(city) {
  city.prato = true;
  const zona = (kind, punti) => { const r = punti.flatMap(([u, v]) => { const q = V(u, v); return [q.x, q.y]; }), xs = r.filter((_, i) => i % 2 === 0), zs = r.filter((_, i) => i % 2);
    city.areas.push({ kind, rings: [r], box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] }); };
  zona('paved', [[-32, -17], [-32, -52], [30, -52], [30, -17]]);
  const r = PIAZZALE.flatMap(([u, v]) => { const q = F(u, v); return [q.x, q.y]; }), xs = r.filter((_, i) => i % 2 === 0), zs = r.filter((_, i) => i % 2);
  city.areas.push({ kind: 'paved', rings: [r], box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] });
  // sul piazzale niente alberi
  city.trees = city.trees.filter((v, i, a) => {
    const x = a[i - i % 2] + 185, z = a[i - i % 2 + 1] + 387, u = -0.358 * x - 0.934 * z, w = 0.934 * x - 0.358 * z + 42.5;
    return !(u > -16 && u < 88 && w > 8 && w < 56);
  });
  for (const i of [BASILICA, CAMPANILE, BATTISTERO]) city.buildings[i].skip = true;
}

// la basilica: navata alta, navate laterali col tetto a una falda, transetto; a occidente la facciata
// col rosone e la trifora, davanti il portico aperto che porta al battistero
const E = P2(0.933, -0.36).normalize(), S = P2(-E.y, E.x), O = P2(118.4, 20.1);      // verso est, verso sud, piede della facciata
const V = (u, v) => P2(O.x + E.x * u + S.x * v, O.y + E.y * u + S.y * v);

function basilica(city, M) {
  const { ring, y } = shell(city, M, M.stone, BASILICA, 7, MURO);
  roof(M.tiles, M.plain, ring, [], y + 7, rgb(TETTO), { depth: 3, slope: 0.3, eave: 0.3 });
  const P = (u, v, h) => { const q = V(u, v); return [q.x, y + h, q.y]; };
  capanna(M, M.stone, O, E, 56, 8, y, 18.2, 21.4, MURO, TETTO);
  capanna(M, M.stone, V(54, -22), S, 45, 6, y, 17.4, 20.6, MURO, TETTO);        // transetto
  for (const k of [-1, 1]) {                                                     // navate laterali
    const a = V(0, k * 16), b = V(48, k * 16);
    M.stone.quad([a.x, y - 1, a.y], [b.x, y - 1, b.y], [b.x, y + 8, b.y], [a.x, y + 8, a.y], rgb(MURO), [0, 0, 24, 0, 24, 4, 0, 4]);
    M.tiles.quad(P(-0.2, k * 16.6, 7.9), P(48.2, k * 16.6, 7.9), P(48.2, k * 8, 12.3), P(-0.2, k * 8, 12.3), rgb(TETTO), [0, 0, 17, 0, 17, 4, 0, 4]);
    for (const u of [0, 48]) M.stone.quad(P(u, k * 8, -1), P(u, k * 16, -1), P(u, k * 16, 8), P(u, k * 8, 12.3), rgb(MURO), [0, 0, 4, 0, 4, 4, 0, 6.2]);
    wallSeg(city, a, b);
    const g = sheet(M, k < 0 ? b : a, k < 0 ? a : b);
    for (let u = 3; u < 46; u += 5) g.arch(u, y + 4.5, 0.55, 1.8, 0.08, OMBRA);
    const alta = sheet(M, k < 0 ? V(56, -8) : V(0, 8), k < 0 ? V(0, -8) : V(56, 8));
    for (let u = 4; u < 53; u += 4) alta.arch(u, y + 14, 0.5, 2, 0.08, OMBRA);
    const fronte = sheet(M, k < 0 ? V(-0.12, -16) : V(-0.12, 8), k < 0 ? V(-0.12, -8) : V(-0.12, 16));
    fronte.disc(4, y + 5.6, 0.9, 0.1, OMBRA);
    fronte.arch(4, y, 0.9, 2.2, 0.1, LEGNO);
  }
  const f = sheet(M, V(-0.15, -8), V(-0.15, 8));
  for (const u of [0.5, 4.6, 11.4, 15.5]) f.quad(M.stone, u - 0.5, u + 0.5, y, y + 18.2, 0.25, PIETRA);     // lesene
  f.disc(8, y + 17.8, 1.75, 0.3, PIETRA); f.disc(8, y + 17.8, 1.3, 0.34, OMBRA);
  f.arch(8, y + 9.4, 2.7, 2.4, 0.12, PIETRA);                                   // la trifora
  for (const du of [-1.4, 0, 1.4]) f.arch(8 + du, y + 9.4, 0.55, 2.6, 0.18, OMBRA);
  for (const u of [2.6, 13.4]) f.arch(u, y + 11.2, 0.6, 1.9, 0.12, OMBRA);
  portico(city, M, y);
}

// due file di pilastri con archi aperti fino al battistero: ci si passa in mezzo e fra un arco e l'altro
function portico(city, M, y) {
  const LUNGO = 22, N = 5, passo = LUNGO / N, LARGO = 3;
  for (const k of [-1, 1]) {
    for (let i = 0; i <= N; i++) {
      const q = V(-LUNGO + i * passo, k * LARGO);
      box(M.stone, q.x, y - 0.5, q.y, 0.8, 3.7, 0.8, rgb(PIETRA), Math.atan2(E.y, E.x));
      const c = [[-.4, -.4], [.4, -.4], [.4, .4], [-.4, .4]].map(([a, b]) => P2(q.x + a, q.y + b));
      c.forEach((p, j) => wallSeg(city, p, c[(j + 1) % 4]));
    }
    for (const off of [-0.02, 0.02]) {                     // gli archi, visibili da dentro e da fuori
      const f = sheet(M, V(-LUNGO, k * LARGO + off), V(0, k * LARGO + off));
      for (let i = 0; i < N; i++) {
        const c = (i + 0.5) * passo, r = passo / 2 - 0.4;
        for (let j = 0; j < 10; j++) {
          const a = Math.PI * j / 10, b = Math.PI * (j + 1) / 10, ax = c + Math.cos(a) * r, bx = c + Math.cos(b) * r;
          const ay = y + 3 + Math.sin(a) * r, by = y + 3 + Math.sin(b) * r;
          f.tri(M.stone, [ax, ay], [ax, y + 5.6], [bx, y + 5.6], 0, MURO); f.tri(M.stone, [ax, ay], [bx, y + 5.6], [bx, by], 0, MURO);
        }
        for (const x of [c - passo / 2, c + r]) f.quad(M.stone, x, x + 0.4, y + 3, y + 5.6, 0, MURO);
      }
    }
    const P = (u, v, h) => { const q = V(u, v); return [q.x, y + h, q.y]; };
    M.tiles.quad(P(-LUNGO, k * (LARGO + 0.6), 5.7), P(0, k * (LARGO + 0.6), 5.7), P(0, 0, 7.8), P(-LUNGO, 0, 7.8), rgb(TETTO), [0, 0, 9, 0, 9, 2, 0, 2]);
  }
}

// il campanile, staccato dalla chiesa: 67,6 m da terra nel rilievo, e le larghezze salendo
function campanile(city, M) {
  const c = centro(ringOf(city, CAMPANILE)), y = city.height(c.x, c.y), turn = Math.atan2(E.y, E.x), L = 10.8;
  box(M.stone, c.x, y - 2, c.y, L, 44, L, rgb(CHIARO), turn);
  box(M.stone, c.x, y + 42, c.y, L + 0.8, 0.6, L + 0.8, rgb(PIETRA), turn);
  box(M.stone, c.x, y + 42.6, c.y, L - 2, 7, L - 2, rgb(CHIARO), turn);         // cella campanaria
  box(M.stone, c.x, y + 49.6, c.y, L - 1.2, 0.6, L - 1.2, rgb(PIETRA), turn);
  const angoli = k => [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([i, j]) => P2(c.x + (E.x * i + S.x * j) * k / 2, c.y + (E.y * i + S.y * j) * k / 2));
  const lati = k => { const a = angoli(k); return a.map((p, i) => { const q = a[(i + 1) % 4], m = p.clone().add(q).multiplyScalar(0.5); const d = q.clone().sub(p).normalize(); return P2(-d.y, d.x).dot(m.clone().sub(c)) > 0 ? [p, q] : [q, p]; }); };
  for (const [a, b] of lati(L - 1.9)) { const f = sheet(M, a, b); for (const u of [f.len * 0.32, f.len * 0.68]) f.arch(u, y + 43.6, 0.9, 3.8, 0.1, OMBRA); }
  for (const [a, b] of lati(L)) wallSeg(city, a, b);
  lathe(M.stone, c.x, c.y, y + 50.2, [[3.6, 0], [3.6, 4.4], [3.9, 4.8]], rgb(CHIARO), 8, Math.PI / 8);
  lathe(M.plain, c.x, c.y, y + 51.2, [[3.62, 0], [3.62, 2.2]], rgb('#6f675b'), 8, Math.PI / 8);
  lathe(M.tiles, c.x, c.y, y + 55, [[3.2, 0], [0.15, 11.8]], rgb('#b4603f'), 8, Math.PI / 8);
  lathe(M.plain, c.x, c.y, y + 66.8, [[0.08, 0], [0.3, 0.4], [0.05, 0.8]], rgb('#8a7a3a'), 6);
}

function battistero(city, M) {
  const { ring, y } = shell(city, M, M.stone, BATTISTERO, 6.4, MURO);
  const c = centro(ring.slice(0, 8));
  roof(M.tiles, M.plain, ring, [], y + 6.4, rgb(TETTO), { depth: 4, slope: 0.4, eave: 0.3 });
  lathe(M.stone, c.x, c.y, y + 6.4, [[4, 0], [4, 2.5]], rgb(MURO), 8, Math.PI / 8);
  lathe(M.tiles, c.x, c.y, y + 8.9, [[4.4, 0], [0.1, 2.2]], rgb(TETTO), 8, Math.PI / 8);
}

function cipresso(city, M, x, z, h) {
  const y = city.height(x, z);
  lathe(M.plain, x, z, y, [[0.2, 0], [0.2, 1], [h * 0.11, h * 0.22], [h * 0.09, h * 0.6], [0.05, h]], rgb('#2f4a33'), 7);
  const q = [[-.4, -.4], [.4, -.4], [.4, .4], [-.4, .4]].map(([a, b]) => P2(x + a, z + b));
  q.forEach((p, i) => wallSeg(city, p, q[(i + 1) % 4]));
}

// il Foro: la fila di colonne sul lato est del piazzale lastricato, con dietro i cipressi; la strada
// (via Giulia Augusta) corre sul lato opposto. u lungo la fila verso nord, v verso est.
// (misurato sull'ortofoto: la fila va da x -185, z -387 a x -203, z -434)
const F = (u, v) => P2(-185 - 0.358 * u + 0.934 * (v - 42.5), -387 - 0.934 * u - 0.358 * (v - 42.5));
const PIAZZALE = [[-14, 10], [85, 10], [85, 41], [-14, 41]];

function foro(city, M) {
  const turn = Math.atan2(-0.934, -0.358), chiara = rgb('#e4ddcc'), cotto = rgb('#b8784f'), rudere = rgb('#bdb6a8');
  const terra = (u, v) => { const q = F(u, v); return [q.x, city.height(q.x, q.y), q.y]; };
  const blocco = (u, v, a, h, b, col, giro = 0) => { const [x, y, z] = terra(u, v); box(M.stone, x, y - 0.1, z, a, h + 0.1, b, col, turn + giro); };
  const solido = (u, v, r) => {
    const q = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([a, b]) => F(u + a, v + b));
    q.forEach((p, i) => wallSeg(city, p, q[(i + 1) % 4]));
  };
  for (let k = 0; k < 11; k++) blocco(k * 5 + 1.5, 42.5, 5, 0.45, 2.2, rudere);               // il gradone
  const ALTE = [7.2, 7, 6.2, 5.6, 5.8, 6, 6.6, 6, 6.8, 6.9, 5.9, 5.8, 5.6, 5.7, 0, 0, 6.4, 6.4];
  ALTE.forEach((h, k) => {
    if (!h) return;
    const u = k * 3.1, [x, y, z] = terra(u, 42.5), meta = h * (k % 3 ? 0.48 : 0.6);
    box(M.stone, x, y + 0.4, z, 1.15, 0.35, 1.15, chiara, turn);
    lathe(M.plain, x, z, y + 0.75, [[0.44, 0], [0.41, meta]], cotto, 12);
    lathe(M.stone, x, z, y + 0.75 + meta, [[0.41, 0], [0.36, h - meta]], chiara, 12);
    if (h > 6.3) { lathe(M.stone, x, z, y + 0.75 + h, [[0.37, 0], [0.62, 0.65]], chiara, 8); box(M.stone, x, y + 1.4 + h, z, 1.2, 0.2, 1.2, chiara, turn); }
    solido(u, 42.5, 0.5);
  });
  // basi, rocchi e pezzi di fregio sparsi sul lastricato
  for (let k = 0; k < 46; k++) {
    const u = -10 + (k * 29.7) % 90, v = 13 + (k * 17.3) % 25, a = 0.5 + (k % 4) * 0.3;
    blocco(u, v, a * 1.4, 0.2 + (k % 3) * 0.25, a, k % 5 ? rudere : chiara, k * 0.7);
    if (k % 3 === 2) solido(u, v, a * 0.6);
  }
  for (let k = 0; k < 9; k++) { const q = F(3 + k * 5.6 + (k % 2) * 1.5, 49 + (k % 3) * 2); cipresso(city, M, q.x, q.y, 13 + (k * 5) % 8); }
}

export function aquileia(city, M) {
  basilica(city, M);
  campanile(city, M);
  battistero(city, M);
  // i cipressi sul prato a sud della chiesa
  for (const [u, v, h] of [[6, 26, 17], [12, 28, 14], [18, 26, 18], [24, 29, 13], [40, 30, 16], [46, 27, 15], [52, 31, 17], [58, 28, 14]]) {
    const q = V(u, v);
    cipresso(city, M, q.x, q.y, h);
  }
  foro(city, M);
  // i cipressi della Via Sacra
  for (const r of city.roads) {
    if (city.names[r.name] !== 'Via Sacra') continue;
    for (let i = 0; i + 3 < r.pts.length; i += 2) {
      const [ax, az, bx, bz] = r.pts.slice(i, i + 4), len = Math.hypot(bx - ax, bz - az);
      for (let d = 4; d < len; d += 9) for (const k of [-1, 1]) {
        const o = k * (r.w / 2 + 2.2), x = ax + (bx - ax) * d / len - (bz - az) / len * o, z = az + (bz - az) * d / len + (bx - ax) / len * o;
        const y = city.height(x, z);
        lathe(M.plain, x, z, y, [[0.2, 0], [0.2, 1], [1, 2], [0.85, 5], [0.05, 9.5]], rgb('#2f4a33'), 7);
      }
    }
  }
}
