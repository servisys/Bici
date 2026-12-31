// Monumenti di Pordenone, Gorizia, Tolmezzo e Tarvisio, modellati a occhio e
// senza rilievi: forme e colori sono indicativi. Gli indici degli edifici
// valgono per i data/*.json attuali.
import * as THREE from '../vendor/three.module.min.js';
import { oriented, lathe, box, roof, rgb } from './geom.js';
import colleGorizia from './colle-gorizia.js';
import colleTrieste from './colle-trieste.js';
import { lauzacco } from './lauzacco.js';
import { miramare, miramarePrima } from './miramare.js';
import { costiera, costieraPrima } from './costiera.js';
import { selvuzzisPrima } from './selvuzzis.js';
import { talmassonsComune } from './talmassons.js';
import { piazzaPrima, mulinoPrima } from './talmassons2.js';
import { palmanova, palmanovaPrima } from './palmanova.js';
import { aquileia, aquileiaPrima } from './aquileia.js';
import { ariis, ariisPrima } from './ariis.js';
import { lignano, lignanoPrima } from './lignano.js';
import { principato, principatoPrima } from './principato.js';

const SALTA = {
  pordenone: [2258, 2257, 2253],
  gorizia: [3073, 3074, 3075, 4785],
  tolmezzo: [721],
  lauzacco: [369, 370, 662],
  tarvisio: [298, 327, 328, 329, 1647],
  talmassons: [653, 656, 714, 1099, 1313, 1359, 2592, 2594, 2745, 2891, 2926, 2927, 3219, 3235, 3236, 3239, 3241],
};

const P2 = (x, z) => new THREE.Vector2(x, z);
const DARK = '#35302c', STONE = '#d8cfbb', ROOF = '#a5533a', WOOD = '#5c4330';

// Sovrappone al terreno (maglia di 25 m) una griglia fine del rilievo, sfumata
// sui bordi. Stessa triangolazione della maglia disegnata, così coincidono.
export function terrenoFine(city, C) {
  const base = city.ground, x1 = C.x0 + (C.nx - 1) * C.passo, z1 = C.z0 + (C.nz - 1) * C.passo;
  const h = C.q.map((q, k) => {
    const x = C.x0 + k % C.nx * C.passo, z = C.z0 + Math.floor(k / C.nx) * C.passo;
    const peso = Math.max(0, Math.min(x - C.x0, x1 - x, z - C.z0, z1 - z, 20)) / 20;
    return base(x, z) * (1 - peso) + q * peso;
  });
  city.fine = { x0: C.x0, x1, z0: C.z0, z1 };
  (city.fitte ??= []).push(city.fine);            // dove il suolo va disegnato a maglia fitta
  city.ground = (x, z) => {
    if (x <= C.x0 || x >= x1 || z <= C.z0 || z >= z1) return base(x, z);
    const gx = (x - C.x0) / C.passo, gz = (z - C.z0) / C.passo;
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * C.nx + i;
    const a = h[k], b = h[k + 1], c = h[k + C.nx], d = h[k + C.nx + 1];
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  };
}

// Spiana il rilievo fitto sotto le strade: salita regolare e carreggiata piana
// di traverso. Restituisce una copia della griglia.
export function spianaStrade(city, C) {
  const q = [...C.q];
  const quota = (x, z) => {
    const gx = Math.max(0, Math.min(C.nx - 1.001, (x - C.x0) / C.passo)), gz = Math.max(0, Math.min(C.nz - 1.001, (z - C.z0) / C.passo));
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * C.nx + i;
    return (C.q[k] * (1 - fx) + C.q[k + 1] * fx) * (1 - fz) + (C.q[k + C.nx] * (1 - fx) + C.q[k + C.nx + 1] * fx) * fz;
  };
  const vicino = new Map();              // nodo -> [distanza dalla strada, quota della strada lì]
  for (const r of city.roads) {
    if (r.type === 6) continue;                                   // le scalinate restano
    const punti = [];
    for (let i = 0; i + 3 < r.pts.length; i += 2) {
      const [ax, az, bx, bz] = r.pts.slice(i, i + 4), n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
      for (let k = 0; k < n; k++) punti.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
    }
    punti.push(r.pts.slice(-2));
    const h = punti.map(([x, z]) => quota(x, z));
    punti.forEach(([x, z], k) => {
      if (x < C.x0 || z < C.z0 || x > C.x0 + (C.nx - 1) * C.passo || z > C.z0 + (C.nz - 1) * C.passo) return;
      const giro = h.slice(Math.max(0, k - 6), k + 7), liscia = giro.reduce((a, b) => a + b, 0) / giro.length;
      for (let j = Math.floor((z - 12 - C.z0) / C.passo); j <= Math.ceil((z + 12 - C.z0) / C.passo); j++)
        for (let i = Math.floor((x - 12 - C.x0) / C.passo); i <= Math.ceil((x + 12 - C.x0) / C.passo); i++) {
          if (i < 0 || j < 0 || i >= C.nx || j >= C.nz) continue;
          const d = Math.hypot(C.x0 + i * C.passo - x, C.z0 + j * C.passo - z), n = j * C.nx + i;
          if (d < 11 && !(vicino.get(n)?.[0] <= d)) vicino.set(n, [d, liscia]);
        }
    });
  }
  for (const [n, [d, y]] of vicino) {
    const peso = Math.max(0, Math.min(1, (11 - d) / 5));
    q[n] = q[n] * (1 - peso) + y * peso;
  }
  return { ...C, q };
}

export function monumentiPrima(city) {
  // i contorni servono ancora dopo: si salta solo il disegno generico
  for (const i of SALTA[city.luogo] || []) city.buildings[i].skip = true;
  if (city.luogo === 'lauzacco') {
    city.prato = true;                                // campagna: attorno alle case è tutto verde
    selvuzzisPrima(city);                             // roggia e alberi di Selvuzzis
  }
  if (city.luogo === 'talmassons') {
    city.prato = true;                                     // campagna e risorgive
    // il sagrato di San Lorenzo, in lastre grigie, fino alla strada
    city.areas.push({ kind: 'paved', rings: [[14.1, 45.3, 28.9, 36.4, 34, 33.5, 43, 48, 23.3, 59.9]], box: [14.1, 33.5, 43, 59.9] });
    piazzaPrima(city);
    mulinoPrima(city);
    ariisPrima(city);
    principatoPrima(city);
  }
  if (city.luogo === 'palmanova') palmanovaPrima(city);
  if (city.luogo === 'aquileia') aquileiaPrima(city);
  // il mare di Grado e Trieste, dello stesso azzurro dello sfondo lontano
  if (city.luogo === 'grado' || city.luogo === 'trieste') city.mare = '#4f93b8';
  if (city.luogo === 'lignano') {
    city.prato = true;                                     // pinete e giardini
    city.mare = '#4f93b8';
    lignanoPrima(city);
  }
  if (city.luogo === 'costiera') {
    city.prato = true;
    city.mare = '#4f93b8';                             // lo stesso azzurro dello sfondo lontano
    miramarePrima(city);                               // il promontorio di Miramare
    costieraPrima(city);                               // Duino e i Topolini
  }
  if (city.luogo === 'trieste') terrenoFine(city, spianaStrade(city, colleTrieste));     // il colle di San Giusto
  if (city.luogo === 'gorizia') {                 // il colle del Castello e il suo prato
    terrenoFine(city, colleGorizia);
    const giro = Array.from({ length: 20 }, (_, k) => [368 + Math.cos(k / 10 * Math.PI) * 62, -33 + Math.sin(k / 10 * Math.PI) * 62]).flat();
    city.areas.push({ kind: 'green', rings: [giro], box: [306, -95, 430, 29] });
  }
}

export function wallSeg(city, a, b) {
  const s = [a.x, a.y, b.x, b.y];
  s.open = []; s.solid = true;
  city.walls.add(...s, s);
  return s;
}

// parete da a a b vista da fuori (a a sinistra): u lungo la parete, y in quota
export function sheet(M, a, b) {
  const len = a.distanceTo(b), d = b.clone().sub(a).divideScalar(len), n = P2(-d.y, d.x);
  const at = (u, y, off = 0) => [a.x + d.x * u + n.x * off, y, a.y + d.y * u + n.y * off];
  const quad = (mesh, u0, u1, y0, y1, off, c) => mesh.quad(at(u0, y0, off), at(u1, y0, off), at(u1, y1, off), at(u0, y1, off), rgb(c),
    [u0 / 2, y0 / 2, u1 / 2, y0 / 2, u1 / 2, y1 / 2, u0 / 2, y1 / 2]);
  const tri = (mesh, p, q, r, off, c) => mesh.tri(at(...p, off), at(...q, off), at(...r, off), rgb(c));
  // finestra o porta ad arco: k = 1 tondo, k > 1 a sesto acuto
  const arch = (u, y, w, h, off, c, k = 1) => {
    quad(M.plain, u - w, u + w, y, y + h, off, c);
    for (let i = 0; i < 10; i++) {
      const p = i => { const t = i / 10 * Math.PI, x = Math.cos(t); return [u + x * w, y + h + (k > 1 ? (1 - Math.abs(x)) * w * k : Math.sin(t) * w)]; };
      tri(M.plain, [u, y + h], p(i), p(i + 1), off, c);
    }
  };
  const disc = (u, y, r, off, c) => {
    for (let i = 0; i < 18; i++) {
      const p = i / 18 * Math.PI * 2, q = (i + 1) / 18 * Math.PI * 2;
      tri(M.plain, [u, y], [u + Math.cos(p) * r, y + Math.sin(p) * r], [u + Math.cos(q) * r, y + Math.sin(q) * r], off, c);
    }
  };
  return { len, at, quad, tri, arch, disc };
}

export const ringOf = (city, i) => oriented(city.buildings[i].rings[0], false);
export const centro = ring => ring.reduce((c, p) => c.addScaledVector(p, 1 / ring.length), P2(0, 0));
function inside(ring, x, z) {
  let n = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if (a.y > z !== b.y > z && x < (b.x - a.x) * (z - a.y) / (b.y - a.y) + a.x) n = !n;
  }
  return n;
}
// lati del contorno, ciascuno con il "fuori" dalla parte giusta
export function sides(ring) {
  return ring.map((p, k) => {
    const q = ring[(k + 1) % ring.length], d = q.clone().sub(p).normalize(), m = p.clone().add(q).multiplyScalar(0.5);
    return inside(ring, m.x - d.y * 0.2, m.y + d.x * 0.2) ? [q, p] : [p, q];
  });
}
export function shell(city, M, mesh, i, h, color, win) {
  const ring = ringOf(city, i), c = centro(ring), y = city.height(c.x, c.y);
  for (const [a, b] of sides(ring)) {
    const f = sheet(M, a, b);
    if (f.len < 0.05) continue;
    f.quad(mesh, 0, f.len, y - 2, y + h, 0, color);
    win?.(f, y);
    wallSeg(city, a, b);
  }
  return { ring, y };
}
const finestre = (from, passo, w, h, c = DARK, k = 1) => (f, y) => {
  if (f.len < 4) return;
  const n = Math.max(1, Math.floor(f.len / passo));
  for (let j = 0; j < n; j++) f.arch((j + 0.5) * f.len / n, y + from, w, h, 0.06, c, k);
};

// corpo a capanna: da p (facciata) lungo il verso e, mezza larghezza w
export function capanna(M, mesh, p, e, len, w, y, gronda, colmo, color, tetto = ROOF) {
  const s = P2(-e.y, e.x);
  const V = (u, v) => P2(p.x + e.x * u + s.x * v, p.y + e.y * u + s.y * v);
  const P = (u, v, h) => { const q = V(u, v); return [q.x, y + h, q.y]; };
  for (const v of [-w, w]) {
    const a = V(0, v), b = V(len, v);
    mesh.quad([a.x, y - 1, a.y], [b.x, y - 1, b.y], [b.x, y + gronda, b.y], [a.x, y + gronda, a.y], rgb(color), [0, 0, len / 2, 0, len / 2, gronda / 2, 0, gronda / 2]);
    M.tiles.quad(P(-0.3, v * 1.06, gronda - 0.1), P(len + 0.3, v * 1.06, gronda - 0.1), P(len + 0.3, 0, colmo), P(-0.3, 0, colmo), rgb(tetto), [0, 0, len / 2.4, 0, len / 2.4, 3, 0, 3]);
  }
  for (const u of [0, len]) {
    mesh.quad(P(u, -w, -1), P(u, w, -1), P(u, w, gronda), P(u, -w, gronda), rgb(color), [0, 0, w, 0, w, gronda / 2, 0, gronda / 2]);
    mesh.tri(P(u, -w, gronda), P(u, w, gronda), P(u, 0, colmo), rgb(color));
  }
  return V;
}
const quadrante = (M, f, u, y, r) => {
  f.disc(u, y, r * 1.18, 0.1, STONE); f.disc(u, y, r, 0.13, '#ece7d8');
  f.quad(M.plain, u - 0.07, u + 0.07, y, y + r * 0.8, 0.16, DARK);
  f.quad(M.plain, u, u + r * 0.55, y - 0.07, y + 0.07, 0.16, DARK);
};
// torre quadrata allineata a e, con una cella campanaria in cima
function torre(city, M, mesh, x, z, lato, h, color, e, { cella = true, ora = 0 } = {}) {
  const s = P2(-e.y, e.x), y = city.height(x, z), turn = Math.atan2(e.y, e.x);
  box(mesh, x, y - 2, z, lato, h + 2, lato, rgb(color), turn);
  box(M.stone, x, y + h, z, lato + 0.5, 0.45, lato + 0.5, rgb(STONE), turn);
  const c = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([i, j]) => P2(x + (e.x * i + s.x * j) * lato / 2, z + (e.y * i + s.y * j) * lato / 2));
  for (const [a, b] of sides(c)) {
    const f = sheet(M, a, b);
    if (cella) for (const u of [lato * 0.3, lato * 0.7]) f.arch(u, y + h - 5, lato * 0.11, 2.4, 0.07, DARK);
    if (ora) quadrante(M, f, lato / 2, y + ora, lato * 0.17);
    wallSeg(city, a, b);
  }
  return y + h + 0.45;
}

function pordenone(city, M) {
  const BRICK = '#b98261';
  // Duomo di San Marco: navata verso est, facciata sul lato ovest
  const { ring, y } = shell(city, M, M.brick, 2258, 10, BRICK, finestre(3, 5, 0.5, 2.4));
  roof(M.tiles, M.plain, ring, [], y + 10, rgb(ROOF), { depth: 4, slope: 0.4, eave: 0.4 });
  const e = P2(0.98, 0.2).normalize(), n = P2(10.7, 169.6), so = P2(7, 188.5);
  const p = n.clone().add(so).multiplyScalar(0.5);
  capanna(M, M.brick, p, e, 36, 6.4, y, 14, 18.5, BRICK);
  const s = P2(-e.y, e.x), o = p.clone().addScaledVector(e, -0.15);
  const f = sheet(M, o.clone().addScaledVector(s, -9.6), o.clone().addScaledVector(s, 9.6));
  f.quad(M.brick, 0, 19.2, y - 1, y + 10, 0, BRICK);
  f.tri(M.brick, [3.2, y + 14], [16, y + 14], [9.6, y + 18.5], 0.02, BRICK);
  f.quad(M.brick, 3.2, 16, y + 10, y + 14, 0.02, BRICK);
  for (const x of [0, 3.2, 16, 19.2]) f.quad(M.stone, x - 0.25, x + 0.25, y, y + (x % 19.2 ? 14 : 10), 0.12, '#c9b79a');
  f.quad(M.stone, 7.2, 12, y, y + 5, 0.1, STONE);
  f.arch(9.6, y + 5, 2.4, 0, 0.1, STONE);
  f.arch(9.6, y, 1.4, 3.6, 0.16, WOOD);
  f.disc(9.6, y + 11, 2, 0.1, STONE); f.disc(9.6, y + 11, 1.45, 0.14, DARK);
  // campanile di San Marco
  const c = centro(ringOf(city, 2257)), ec = P2(0.87, -0.5).normalize();
  const top = torre(city, M, M.brick, c.x, c.y, 7, 52, BRICK, ec, { ora: 38 });
  lathe(M.brick, c.x, c.y, top, [[3.2, 0], [3.2, 6], [3.6, 6.4]], rgb(BRICK), 8, Math.PI / 8);
  lathe(M.brick, c.x, c.y, top + 6.4, [[3.2, 0], [0.2, 15]], rgb('#a0603f'), 8, Math.PI / 8);
  lathe(M.plain, c.x, c.y, top + 21, [[0.15, 0], [0.45, 0.5], [0.05, 1], [0.05, 2.4]], rgb('#8a7a3a'), 8);
  municipio(city, M);
}

// il Municipio: loggia a sesti acuti verso il corso e torre dell'orologio
function municipio(city, M) {
  const BRICK = '#c08566';
  const { ring, y } = shell(city, M, M.brick, 2253, 10, BRICK, finestre(1, 4.5, 0.6, 1.8));
  roof(M.tiles, M.plain, ring, [], y + 10, rgb(ROOF), { depth: 4, slope: 0.35, eave: 0.3 });
  const f = sheet(M, P2(-23.6, 161.4), P2(-42.6, 161.4)), L = f.len;
  f.quad(M.brick, 0, L, y - 1, y + 11, 0, BRICK);
  for (const u of [L / 2 - 6, L / 2, L / 2 + 6]) { f.arch(u, y, 2.5, 2.6, 0.06, '#3a2b22', 1.45); }
  f.quad(M.stone, 0, L, y + 6.6, y + 7, 0.14, STONE);
  for (const u of [L / 2 - 6, L / 2 + 6]) for (const k of [-1.1, 0, 1.1]) f.arch(u + k, y + 7.6, 0.38, 1.4, 0.07, DARK, 1.6);
  for (let u = 0.2; u < L - 0.6; u += 1.3) f.quad(M.brick, u, u + 0.7, y + 11, y + 11.9, 0, BRICK);
  // la torre in mezzo, con l'orologio, la cella dei mori e le due torrette
  const t = sheet(M, P2(-29.9, 160.6), P2(-36.3, 160.6));
  t.quad(M.brick, 0, 6.4, y + 7, y + 17, 0, BRICK);
  for (const [a, b] of [[P2(-29.9, 164), P2(-29.9, 160.6)], [P2(-36.3, 160.6), P2(-36.3, 164)], [P2(-36.3, 164), P2(-29.9, 164)]]) {
    const g = sheet(M, a, b); g.quad(M.brick, 0, g.len, y + 7, y + 17, 0, BRICK);
  }
  quadrante(M, t, 3.2, y + 13, 1.7);
  t.quad(M.stone, 0, 6.4, y + 17, y + 17.4, 0.15, STONE);
  for (const u of [1.9, 4.5]) t.arch(u, y + 17.6, 0.8, 1.6, 0, DARK);
  lathe(M.tiles, -33.1, 162.3, y + 20.6, [[3.6, 0], [0.1, 3]], rgb(ROOF), 4, Math.PI / 4);
  for (const x of [-31, -35.2]) lathe(M.plain, x, 162.3, y + 19.6, [[0.14, 0], [0.14, 1.4], [0.4, 1.8], [0.05, 2.6]], rgb('#3f3a30'), 8);
  for (const x of [-29.9, -36.3]) {
    lathe(M.brick, x, 160.9, y + 11, [[0.75, 0], [0.75, 7.4]], rgb(BRICK), 8);
    lathe(M.tiles, x, 160.9, y + 18.4, [[0.95, 0], [0.05, 2.6]], rgb(ROOF), 8);
  }
}

function gorizia(city, M, scene) {
  castello(city, M);
  santIgnazio(city, M, scene);
  transalpina(city, M);
}

// Il Castello in cima al colle, ridisegnato guardando fotografie aeree (usate
// solo come riferimento). La pianta combacia col giro di mura di OpenStreetMap.
function castello(city, M) {
  const PIETRA = '#bfb6a3', CHIARO = '#cdc5b3', BIANCO = '#e4ddcc';
  // coordinate prese dalla vista dall'alto, portate sulla mappa del gioco
  const c = Math.cos(-143 * Math.PI / 180) * 0.177, s = Math.sin(-143 * Math.PI / 180) * 0.177;
  const W = (x, y) => P2(368.8 + (x - 265.4) * c - (y - 223.6) * s, -30.6 + (x - 265.4) * s + (y - 223.6) * c);
  const giro = ([x, y], r, n = 18) => {
    const o = W(x, y);
    return Array.from({ length: n }, (_, k) => P2(o.x + Math.cos(k / n * Math.PI * 2) * r, o.y + Math.sin(k / n * Math.PI * 2) * r));
  };
  // il cammino di ronda: sopra il terrapieno interno e almeno 7 m sopra l'esterno
  const quota = p => {
    const d = P2(368, -30).sub(p).setLength(5);
    return Math.min(78, Math.max(city.height(p.x + d.x, p.y + d.y) + 2.5, city.height(p.x, p.y) + 7));
  };
  const merli = (f, y0, y1) => {
    for (let u = 0.3; u + 0.8 < f.len; u += 1.7) {
      const y = y0 + (y1 - y0) * u / f.len;
      f.quad(M.stone, u, u + 0.9, y - 0.05, y + 1.1, 0, PIETRA);
    }
  };

  const mura = [[108, 147], [248, 78], [275, 85], [400, 180], [422, 195], [432, 230], [440, 340], [458, 380], [420, 395],
    [290, 375], [120, 360], [110, 335], [92, 290], [95, 175]].map(([x, y]) => W(x, y));
  for (const [a, b] of sides(mura)) {
    const f = sheet(M, a, b), qa = quota(a), qb = quota(b), g = Math.min(city.height(a.x, a.y), city.height(b.x, b.y));
    M.stone.quad(f.at(0, g - 3), f.at(f.len, g - 3), f.at(f.len, qb), f.at(0, qa), rgb(PIETRA), [0, 0, f.len / 2, 0, f.len / 2, 5, 0, 5]);
    merli(f, qa, qb);
    wallSeg(city, a, b);
  }

  // le torri rotonde: tre aperte e merlate, una col tetto a cono, una bassa
  const torre = (centro, r, alza, tipo) => {
    const o = W(...centro), top = alza > 30 ? alza : quota(o) + alza, g = city.height(o.x, o.y) - 4, ring = giro(centro, r);
    lathe(M.stone, o.x, o.y, g, [[r * 1.12, 0], [r, 7], [r, top - g]], rgb(PIETRA), 18);
    if (tipo === 'cono') {
      lathe(M.stone, o.x, o.y, top, [[r + 0.25, 0], [r + 0.25, 0.3]], rgb(CHIARO), 18);
      lathe(M.tiles, o.x, o.y, top + 0.3, [[r + 0.55, 0], [0.1, 2.8]], rgb(ROOF), 18);
    } else {
      for (const [a, b] of sides(ring)) merli(sheet(M, a, b), top, top);
      lathe(M.stone, o.x, o.y, top - 3, [[r - 1.1, 0], [r - 1.1, 3]], rgb(CHIARO), 18);
      lathe(M.plain, o.x, o.y, top - 3, [[r - 1.1, 0], [0.01, 0.02]], rgb('#8d8474'), 18);
      lathe(M.stone, o.x, o.y, top, [[r, 0], [r - 1.1, 0.02]], rgb(CHIARO), 18);
    }
    for (const [a, b] of sides(ring)) wallSeg(city, a, b);
  };
  torre([111, 149], 5.8, 3, 'aperta');
  torre([250, 80], 4.2, 1.5, 'aperta');
  torre([422, 195], 5.5, 74.5, 'cono');    // la torre dell'orologio, cima a 77
  torre([112, 332], 4.6, 2, 'aperta');
  torre([458, 380], 4, -2, 'aperta');

  // il palazzo: ali coi coppi attorno al cortile stretto
  const ala = (punti, gronda, color, { tetto = true, win = true } = {}) => {
    const ring = oriented(punti.flatMap(([x, y]) => { const p = W(x, y); return [p.x, p.y]; }), false);
    const base = Math.min(...ring.map(p => city.height(p.x, p.y)));
    for (const [a, b] of sides(ring)) {
      const f = sheet(M, a, b);
      f.quad(M.stone, 0, f.len, base - 2, gronda, 0, color);
      if (win && f.len > 4) {
        const n = Math.floor(f.len / 3.6);
        for (let j = 0; j < n; j++) for (const y of [gronda - 3, gronda - 6.6]) f.arch((j + 0.5) * f.len / n, y, 0.4, 1.1, 0.06, DARK);
      }
      if (!tetto) merli(f, gronda, gronda);
      wallSeg(city, a, b);
    }
    if (tetto) roof(M.tiles, M.plain, ring, [], gronda, rgb(ROOF), { depth: 4.5, slope: 0.42, eave: 0.4 });
    else roof(M.plain, M.plain, ring, [], gronda - 0.3, rgb('#8d8474'), { depth: 0.1, slope: 0, eave: 0 });
  };
  ala([[137, 188], [207, 101], [216, 128], [198, 222], [134, 215]], 81.5, CHIARO);
  ala([[134, 215], [198, 222], [300, 232], [340, 275], [345, 345], [230, 325], [128, 310]], 84, CHIARO);
  ala([[320, 268], [368, 243], [392, 262], [405, 292], [398, 320], [375, 340], [344, 344], [338, 275]], 84.5, PIETRA);
  ala([[264, 138], [285, 118], [388, 202], [392, 226], [340, 262], [320, 262], [257, 162]], 82.4, CHIARO);
  ala([[216, 128], [264, 138], [257, 162], [210, 158]], 82, BIANCO);
  ala([[172, 140], [206, 103], [216, 128], [200, 168]], 83, PIETRA, { tetto: false });

  // qualche cipresso sul pendio
  for (const [x, y] of [[478, 250], [486, 272], [480, 318], [50, 255], [42, 222], [150, 415], [178, 420]]) {
    const o = W(x, y);
    lathe(M.plain, o.x, o.y, city.height(o.x, o.y) - 0.5, [[0.5, 0], [1.3, 2], [1.1, 6], [0.05, 10]], rgb('#2f4a2c'), 8);
  }
}

// facciata con la foto: contorno [u, y] in metri appoggiato sul telo "f" a partire da u0
function foto(scene, f, u0, y0, W, H, punti, off, file) {
  const pos = [], uv = [], cont = punti.map(([u, v]) => P2(u, v));
  for (const t of THREE.ShapeUtils.triangulateShape(cont, []))
    for (const i of t) {
      pos.push(...f.at(u0 + cont[i].x, y0 + cont[i].y, off));
      uv.push(cont[i].x / W, cont[i].y / H);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const map = new THREE.TextureLoader().load(`assets/${file}.jpg`);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  scene.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.2, side: THREE.DoubleSide })));
}

// Sant'Ignazio in piazza della Vittoria: facciata da una foto, campanili a cipolla
function santIgnazio(city, M, scene) {
  const MURO = '#cfc8bd', a = P2(201.2, -198), b = P2(196.4, -152);
  const d = b.clone().sub(a).normalize(), n = P2(-d.y, d.x), L = a.distanceTo(b), y = city.height(198, -175);
  const at = (u, off) => a.clone().addScaledVector(d, u).addScaledVector(n, off);
  const f = sheet(M, a, b);
  foto(scene, f, L / 2 - 14, y, 28, 31.26,
    [[0, 0], [0, 30], [9.42, 31.26], [9.43, 22.92], [15.59, 27.12], [23.06, 22.04], [18.35, 28.57], [28, 30], [28, 0]], 0.8, 'gorizia/ignazio');
  f.quad(M.plain, L / 2 - 14, L / 2 + 14, y - 3, y, 0.8, '#b9b3a8');
  for (const u of [L / 2 - 9.3, L / 2 + 9.3]) {
    const c = at(u, -3.6), top = torre(city, M, M.plain, c.x, c.y, 8, 30.4, MURO, d, { ora: 27 });
    lathe(M.plain, c.x, c.y, top, [[3.4, 0], [3, 1], [4.2, 3], [3.6, 4.8], [1.2, 6.4], [0.8, 7.6], [1.5, 8.8], [1, 10], [0.15, 11], [0.1, 13]], rgb('#6f9a87'), 12);
  }
}

// la stazione Transalpina di Nova Gorica e il mosaico tondo sul confine
function transalpina(city, M) {
  const MURO = '#ead9bd', TETTO = '#5d5550';
  const f = sheet(M, P2(954.5, -1301), P2(928.5, -1192)), L = f.len, y = city.height(930, -1245);
  // il corpo dietro la facciata, al posto del contorno della mappa che la bucava
  const angolo = (u, o) => { const [x, , z] = f.at(u, 0, o); return P2(x, z); };
  const pianta = [angolo(0, 0.6), angolo(L, 0.6), angolo(L, -14), angolo(0, -14)];
  for (const [a, b] of sides(pianta)) wallSeg(city, a, b);
  for (const [a, b] of [[pianta[1], pianta[2]], [pianta[3], pianta[0]]]) sheet(M, a, b).quad(M.plain, 0, a.distanceTo(b), y - 1, y + 10, 0, MURO);
  const retro = sheet(M, pianta[2], pianta[3]);
  retro.quad(M.plain, 0, L, y - 1, y + 10, 0, MURO);
  for (let u = 2.4; u < L - 1; u += 4) { retro.arch(u, y + 0.3, 0.9, 2.6, 0.08, DARK); retro.arch(u, y + 6, 0.7, 2, 0.08, DARK); }
  M.plain.quad(...[[0, 0.6], [L, 0.6], [L, -14], [0, -14]].map(([u, o]) => f.at(u, y + 10, o)), rgb(TETTO));
  f.quad(M.plain, 0, L, y - 1, y + 10, 0.6, MURO);
  f.quad(M.stone, 0, L, y + 4.8, y + 5.3, 0.75, STONE);
  for (let u = 2.4; u < L - 1; u += 4) { f.arch(u, y + 0.3, 0.9, 2.6, 0.68, DARK); f.arch(u, y + 6, 0.7, 2, 0.68, DARK); }
  for (let u = 0; u < L; u += 2) f.quad(M.tiles, u, Math.min(u + 2, L), y + 10, y + 11.2, 0.6, TETTO);
  for (const [u0, u1, h] of [[0, 15, 13.5], [L / 2 - 12, L / 2 + 12, 15.5], [L - 15, L, 13.5]]) {
    f.quad(M.plain, u0, u1, y - 1, y + h, 1.4, MURO);
    for (const k of [u0 + 0.5, u1 - 0.5]) f.quad(M.stone, k - 0.5, k + 0.5, y, y + h, 1.5, STONE);
    f.quad(M.stone, u0, u1, y + h - 0.6, y + h, 1.6, STONE);
    for (let u = u0 + 3; u < u1 - 1; u += 4.5) { f.arch(u, y + 0.3, 1.1, 3, 1.48, DARK); f.arch(u, y + 6, 0.9, 2.6, 1.48, DARK); }
    f.tri(M.plain, [u0 + 1, y + h], [u1 - 1, y + h], [(u0 + u1) / 2, y + h + 4.2], 1.4, TETTO);
    // fianchi e copertura dell'avancorpo
    for (const u of [u0, u1]) M.plain.quad(f.at(u, y - 1, 0.6), f.at(u, y - 1, 1.4), f.at(u, y + h, 1.4), f.at(u, y + h, 0.6), rgb(MURO));
    M.plain.quad(f.at(u0, y + h, 1.4), f.at(u1, y + h, 1.4), f.at(u1, y + h, -3), f.at(u0, y + h, -3), rgb(TETTO));
    for (const u of [u0, u1]) M.plain.quad(f.at(u, y + 10, -3), f.at(u, y + 10, 0.6), f.at(u, y + h, 0.6), f.at(u, y + h, -3), rgb(MURO));
    M.plain.quad(f.at(u0, y + 10, -3), f.at(u1, y + 10, -3), f.at(u1, y + h, -3), f.at(u0, y + h, -3), rgb(MURO));
  }
  quadrante(M, { disc: (u, v, r, o, c) => f.disc(u, v, r, o + 1.45, c), quad: (m, a, b, c, d, o, col) => f.quad(m, a, b, c, d, o + 1.45, col) }, L / 2, y + 12.6, 1.3);
  // la piazza sul confine
  const [x, z] = [916, -1256], g = city.height(x, z) + 0.07;
  for (const [r, c] of [[5, '#b9b2a4'], [3.6, '#7f6f62'], [1.4, '#d8cfbb']]) {
    for (let i = 0; i < 28; i++) {
      const p = i / 28 * Math.PI * 2, q = (i + 1) / 28 * Math.PI * 2, h = g + (5 - r) * 0.004;
      M.plain.top([x, h, z], [x + Math.cos(p) * r, h, z + Math.sin(p) * r], [x + Math.cos(q) * r, h, z + Math.sin(q) * r], rgb(c));
    }
  }
}

// Duomo di San Martino: facciata neoclassica verso ovest
function tolmezzo(city, M) {
  const MURO = '#e9e0cc', y = city.height(-370, -662);
  shell(city, M, M.plain, 721, 9, MURO, finestre(3.5, 6, 0.6, 2.2));
  const e = P2(1, -0.15).normalize(), p = P2(-396.8, -657.6), s = P2(-e.y, e.x);
  capanna(M, M.plain, p, e, 57, 9.5, y, 12, 16, MURO);
  const o = p.clone().addScaledVector(e, -0.4);
  const f = sheet(M, o.clone().addScaledVector(s, -12), o.clone().addScaledVector(s, 12));
  f.quad(M.plain, 0, 24, y - 1, y + 12, 0, MURO);
  for (const x of [1, 6.2, 9, 15, 17.8, 23]) f.quad(M.stone, x - 0.55, x + 0.55, y + 0.8, y + 11, 0.2, STONE);
  f.quad(M.stone, 0, 24, y + 11, y + 12.4, 0.3, STONE);
  f.tri(M.plain, [4.6, y + 12.4], [19.4, y + 12.4], [12, y + 17], 0.1, MURO);
  for (const [a, b] of [[4.6, 12], [12, 19.4]]) {
    const hy = u => y + 12.4 + (1 - Math.abs(u - 12) / 7.4) * 4.6;
    f.tri(M.stone, [a, hy(a)], [b, hy(b)], [b, hy(b) + 0.5], 0.25, STONE);
    f.tri(M.stone, [a, hy(a)], [b, hy(b) + 0.5], [a, hy(a) + 0.5], 0.25, STONE);
  }
  f.quad(M.stone, 10.2, 13.8, y, y + 5.4, 0.15, STONE);
  f.quad(M.plain, 10.8, 13.2, y, y + 4.6, 0.25, WOOD);
  f.disc(12, y + 8.6, 1.4, 0.15, DARK);
  for (const x of [3.6, 20.4]) { f.arch(x, y, 0.9, 2.6, 0.12, WOOD); f.arch(x, y + 5.4, 0.8, 1.6, 0.12, '#bdb29c'); }
  for (const x of [4.6, 12, 19.4]) {
    const [px, , pz] = f.at(x, 0, -0.2);
    lathe(M.stone, px, pz, y + (x === 12 ? 17.3 : 12.4), [[0.4, 0], [0.3, 0.3], [0.45, 1.3], [0.2, 1.8], [0.28, 2.1], [0.02, 2.4]], rgb(STONE), 8);
  }
}

// Santi Pietro e Paolo a Tarvisio: tetto ripido, campanile a cipolla, torri
function tarvisio(city, M) {
  const MURO = '#ece6d6', TETTO = '#7d4636';
  const y = city.height(-248, 6);
  const e = P2(0.975, 0.222).normalize(), p = P2(-266.8, -0.4);
  const V = capanna(M, M.plain, p, e, 37, 7.1, y, 8.5, 16, MURO, TETTO);
  const f = sheet(M, V(-0.05, -7.1), V(-0.05, 7.1));
  f.arch(7.1, y, 1.4, 3, 0.1, WOOD, 1.3);
  f.disc(7.1, y + 7.6, 1.2, 0.1, STONE); f.disc(7.1, y + 7.6, 0.85, 0.14, DARK);
  for (const v of [-7.1, 7.1]) {
    const g = sheet(M, V(v < 0 ? 37 : 0, v), V(v < 0 ? 0 : 37, v));
    for (let u = 4; u < 35; u += 6) g.arch(u, y + 2.6, 0.7, 2.8, 0.06, DARK, 1.4);
  }
  const c = [V(0, -7.1), V(37, -7.1), V(37, 7.1), V(0, 7.1)];
  c.forEach((a, k) => wallSeg(city, a, c[(k + 1) % 4]));
  const t = centro(ringOf(city, 327)), top = torre(city, M, M.plain, t.x, t.y, 7.6, 25, MURO, e, { ora: 17 });
  lathe(M.plain, t.x, t.y, top, [[3.6, 0], [2.6, 1.2], [3.9, 3.2], [3.2, 5], [1, 6.6], [0.9, 8.2], [1.7, 9.4], [0.9, 10.8], [0.12, 12], [0.1, 14]], rgb('#7a2f28'), 12);
  // la pensilina sulla strada al vecchio valico di Coccau: ci si passa sotto
  const tetto = ringOf(city, 1647), mezzo = centro(tetto), gv = city.height(mezzo.x, mezzo.y);
  for (const [a, b] of sides(tetto)) {
    sheet(M, a, b).quad(M.plain, 0, a.distanceTo(b), gv + 4.6, gv + 5.3, 0, '#d9d4c8');
    box(M.plain, a.x, city.height(a.x, a.y), a.y, 0.45, gv + 4.6 - city.height(a.x, a.y), 0.45, rgb('#8a8d91'));
  }
  for (const i of [[0, 1, 2], [0, 2, 3]]) M.plain.top(...i.map(k => [tetto[k].x, gv + 5.3, tetto[k].y]), rgb('#b9b4a8'));
  // le torri rotonde della fortificazione
  for (const [i, h] of [[328, 9], [329, 6.5]]) {
    const ring = ringOf(city, i), o = centro(ring), r = ring.reduce((s, q) => s + q.distanceTo(o), 0) / ring.length, g = city.height(o.x, o.y);
    lathe(M.stone, o.x, o.y, g - 1, [[r, 0], [r, h + 1]], rgb('#c4b9a2'), 14);
    lathe(M.tiles, o.x, o.y, g + h, [[r + 0.5, 0], [0.1, r * 1.1]], rgb(TETTO), 14);
    for (const [a, b] of sides(ring)) wallSeg(city, a, b);
  }
}

const MONUMENTI = { palmanova, aquileia, pordenone, gorizia, tolmezzo, tarvisio, lauzacco, lignano, talmassons: (city, M, scene) => { talmassonsComune(city, M, scene); ariis(city, M, scene); principato(city, M, scene); }, costiera: (city, M) => { miramare(city, M); costiera(city, M); } };
export const monumenti = (city, M, scene) => MONUMENTI[city.luogo]?.(city, M, scene);
