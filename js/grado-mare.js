// Grado, verso il mare: Largo della Vittoria, il municipio fra i pini, il lungomare con la diga e il
// palazzo dalla facciata a lamelle. A occhio da fotografie (usate solo come riferimento). Gli indici
// degli edifici valgono per il data/grado.json attuale.
import * as THREE from '../vendor/three.module.min.js';
import { oriented, lathe, box, rgb } from './geom.js';
import { parete, ostacolo } from './grado-piazza.js';

const PALAZZINA = 938, MUNICIPIO = 939, LAMELLE = 1931;
const RIVA = [[-763, 385], [-735, 394], [-718, 397], [-686, 399], [-482, 379], [-437, 375]];

const BIANCO = rgb('#e6e2d6'), PIETRA = rgb('#cfc8b8'), FERRO = rgb('#2c2f31'), ACCIAIO = rgb('#a9b0b3'), BUIO = rgb('#2a2b2e');
const lunghi = RIVA.slice(1).map((b, i) => Math.hypot(b[0] - RIVA[i][0], b[1] - RIVA[i][1]));
const TOT = lunghi.reduce((a, b) => a + b, 0);
function riva(s, v = 0) {                 // v positivo verso il mare
  let i = 0;
  while (i < lunghi.length - 1 && s > lunghi[i]) s -= lunghi[i++];
  const [ax, az] = RIVA[i], [bx, bz] = RIVA[i + 1], ux = (bx - ax) / lunghi[i], uz = (bz - az) / lunghi[i];
  return { x: ax + ux * s - uz * v, z: az + uz * s + ux * v, turn: Math.atan2(uz, ux) };
}
// La passeggiata sta a 3,2 m s.l.m. (LiDAR, data/misure/grado.json): y 2,6. Il terreno del gioco,
// a maglie di 25 m, ne contiene solo una parte: si alza fino a quella quota.
const PIANO = 2.6, TESTATA = 40;          // metri; agli estremi sale in 40 m
const morbido = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
// di quanto si alza un terreno a quota "terra", a s metri dall'inizio della riva
const salita = (s, terra) => Math.max(0, PIANO - terra) * morbido(Math.min(s, TOT - s) / TESTATA);
// di quanto è rialzato il punto: pieno fra v = -6 e il muretto, verso terra una scarpata dolce fino a -14
function rialzo(x, z, terra) {
  if (x < -790 || x > -420 || z < 350 || z > 430) return 0;
  let s0 = 0, best = 1e9, s = 0, v = 0;
  for (let i = 0; i < lunghi.length; s0 += lunghi[i++]) {
    const [ax, az] = RIVA[i], ux = (RIVA[i + 1][0] - ax) / lunghi[i], uz = (RIVA[i + 1][1] - az) / lunghi[i];
    const t = Math.max(0, Math.min(lunghi[i], (x - ax) * ux + (z - az) * uz)), d = Math.hypot(x - ax - ux * t, z - az - uz * t);
    if (d < best) { best = d; s = s0 + t; v = (z - az) * ux - (x - ax) * uz; }
  }
  return v > 8.6 || v < -14 ? 0 : salita(s, terra) * Math.min(1, (v + 14) / 8);
}
const caso = n => Math.abs(Math.sin(n * 12.9898) * 43758.5) % 1;

export function mareGradoPrima(city) {
  const terra = city.height;
  city.height = (x, z) => { const t = terra(x, z); return t + rialzo(x, z, t); };
  for (const i of [PALAZZINA, MUNICIPIO, LAMELLE]) city.buildings[i].skip = true;
  // gli alberi generici lasciano il posto a pini e olivi
  city.trees = city.trees.filter((_, i, a) => {
    const x = a[i - i % 2], z = a[i - i % 2 + 1];
    return !(x > -760 && x < -500 && z > 340 && z < 420);
  });
}

function chioma(M, x, y, z, r, alto, c, k = 0) {
  lathe(M.plain, x, z, y, [[0.2, 0], [r * 0.85, alto * 0.25], [r, alto * 0.5], [r * 0.65, alto * 0.82], [0.05, alto]], c, 9, k);
}
// pino marittimo: tronco inclinato e chioma piatta e larga
function pino(city, M, x, z, dx, dz, H = 8) {
  const y = city.height(x, z), LEGNO = rgb('#5d4a3c');
  const P = t => [x + dx * t * t, y + H * t, z + dz * t * t];
  for (let k = 0; k < 6; k++) {
    const a = P(k / 6), b = P((k + 1) / 6), r = 0.32 - k * 0.025;
    for (const [ox, oz] of [[r, 0], [0, r]]) M.plain.quad([a[0] - ox, a[1], a[2] - oz], [a[0] + ox, a[1], a[2] + oz], [b[0] + ox, b[1], b[2] + oz], [b[0] - ox, b[1], b[2] - oz], LEGNO);
  }
  const [cx, cy, cz] = P(1);
  [[0, 0, 0, 3.6], [2.4, -0.4, 1, 2.4], [-2.2, -0.2, -1.2, 2.6], [0.4, 0.8, -1.8, 2.2]].forEach(([a, h, b, r], k) =>
    chioma(M, cx + a, cy - 0.6 + h, cz + b, r, 2.2, rgb(['#3d5526', '#4a652b', '#56702f'][k % 3]), k));
  ostacolo(city, x - 0.3, z, x + 0.3, z);
}
function olivo(city, M, x, z) {
  const y = city.height(x, z);
  lathe(M.plain, x, z, y, [[0.45, 0], [0.22, 0.8], [0.3, 1.8]], rgb('#7a6b58'), 7);
  [[0, 1.6, 0, 1.6], [1.1, 2, 0.5, 1.1], [-1, 2.1, -0.4, 1.2]].forEach(([a, h, b, r], k) => chioma(M, x + a, y + h, z + b, r, 1.7, rgb(k ? '#8a9a72' : '#7c8c68'), k));
  chioma(M, x, y - 0.2, z, 1.5, 0.9, rgb('#44592f'), 1);
  ostacolo(city, x - 0.5, z, x + 0.5, z);
}

// muro con finestre ad arco e ghiera
function arco(M, f, u, h, w, alto, ghiera, off = 0.06) {
  const mezza = (r, c, o) => {
    f.quad(M.plain, u - r, u + r, h, h + alto, o, c);
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI, b = (k + 1) / 8 * Math.PI;
      M.plain.tri(f.at(u, h + alto, o), f.at(u + Math.cos(a) * r, h + alto + Math.sin(a) * r, o), f.at(u + Math.cos(b) * r, h + alto + Math.sin(b) * r, o), c);
    }
  };
  if (ghiera) mezza(w + 0.3, ghiera, off);
  mezza(w, BUIO, off + 0.03);
}

// muri di un contorno (ognuno disegnato da `disegna`), tetto piatto e collisioni
function casa(city, M, ring, H, tetto, disegna) {
  const y = Math.min(...ring.map(p => city.height(p.x, p.y)));
  ring.forEach((a, k) => {
    const b = ring[(k + 1) % ring.length];
    ostacolo(city, a.x, a.y, b.x, b.y);
    if (a.distanceTo(b) > 0.3) disegna(parete([a.x, a.y], [b.x, b.y], y), a, b);
  });
  for (const t of THREE.ShapeUtils.triangulateShape(ring, []))
    M.tiles.top(...t.map(j => [ring[j].x, y + H, ring[j].y]), tetto, [0, 0, 4, 0, 4, 4]);
  return y;
}

function municipio(city, M) {
  const OCRA = rgb('#c29862'), MATTONE = rgb('#b9794f'), GIALLO = rgb('#d8ac68'), CORNICE = rgb('#d9cdb4');
  const ring = oriented(city.buildings[MUNICIPIO].rings[0], false);
  const y = casa(city, M, ring, 14, rgb('#8f5038'), (f, a, b) => {
    f.quad(M.plain, 0, f.len, -1, 11, 0, OCRA);
    f.quad(M.brick, 0, f.len, 11, 13.6, 0.02, MATTONE);
    f.quad(M.plain, 0, f.len, 10.8, 11.05, 0.18, CORNICE);
    f.quad(M.plain, 0, f.len, 13.6, 14, 0.45, CORNICE);
    const n = Math.floor(f.len / 2.6);
    for (let k = 0; k < n; k++) {
      const u = f.len * (k + 0.5) / n;
      f.quad(M.plain, u - 0.62, u + 0.62, 11.4, 13.1, 0.07, CORNICE);
      f.quad(M.plain, u - 0.48, u + 0.48, 11.5, 13, 0.1, BUIO);
      for (const h of [1.2, 4.6, 7.8]) arco(M, f, u, h, 0.55, 1.4, MATTONE);
    }
    for (const u of [0.25, f.len - 0.25]) f.quad(M.brick, u - 0.25, u + 0.25, -1, 13.6, 0.1, MATTONE);
  });
  // l'avancorpo verso il mare: quattro portefinestre ad arco a coppie e la terrazza col parapetto forato
  const A = [-668.6, 383], B = [-658.6, 382], f = parete(A, B, y).at(0.1, 0, 1)[2] > A[1] ? parete(A, B, y) : parete(B, A, y);
  f.quad(M.plain, 0, f.len, -1, 5.2, 0, GIALLO);
  for (const u of [1.6, 3.4, 6.6, 8.4]) {
    arco(M, f, u, 0, 0.62, 2.9, MATTONE);
    f.quad(M.plain, u - 0.6, u + 0.6, 0, 0.8, 0.12, rgb('#8a5a38'));
  }
  f.quad(M.plain, -0.2, f.len + 0.2, 5.2, 5.55, 0.25, CORNICE);
  f.quad(M.plain, 0, f.len, 5.55, 6.6, 0.05, BIANCO);
  for (let u = 0.4; u < f.len - 0.2; u += 0.42) for (const h of [5.8, 6.2]) f.quad(M.plain, u - 0.11, u + 0.11, h - 0.11, h + 0.11, 0.08, BUIO);
  for (const u of [0.2, f.len / 2, f.len - 0.2]) f.quad(M.brick, u - 0.3, u + 0.3, 5.55, 6.75, 0.1, MATTONE);
  const dietro = (p, q) => { M.plain.quad([p[0], y - 1, p[2]], [q[0], y - 1, q[2]], [q[0], y + 5.2, q[2]], [p[0], y + 5.2, p[2]], GIALLO); ostacolo(city, p[0], p[2], q[0], q[2]); };
  dietro(f.at(0, 0), f.at(0, 0, -5)); dietro(f.at(f.len, 0), f.at(f.len, 0, -5));
  M.plain.quad(f.at(0, 5.2), f.at(f.len, 5.2), f.at(f.len, 5.2, -5), f.at(0, 5.2, -5), PIETRA);
  ostacolo(city, A[0], A[1], B[0], B[1]);
  // ringhiere scure a X ai lati del terrazzo davanti
  for (const u of [-1.2, f.len + 1.2]) {
    for (let k = 0; k < 5; k++) {
      const a = 0.4 + k * 1.2, b = a + 1.2;
      for (const [h0, h1] of [[0.1, 1], [1, 0.1], [1, 1]]) M.plain.quad(f.at(u, h0, a), f.at(u, h1, b), f.at(u, h1 + 0.07, b), f.at(u, h0 + 0.07, a), FERRO);
      M.plain.quad(f.at(u - 0.04, 0, a), f.at(u + 0.04, 0, a), f.at(u + 0.04, 1.1, a), f.at(u - 0.04, 1.1, a), FERRO);
    }
    const p = f.at(u, 0, 0.4), q = f.at(u, 0, 6.4);
    ostacolo(city, p[0], p[2], q[0], q[2]);
  }
  for (const [x, z, dx, dz] of [[-676, 383, -1.5, 1.5], [-673, 388, 2, -0.5], [-652, 384, 1.5, 1.5], [-645, 379, -1.5, 2], [-640, 385, 1, 0.5]])
    pino(city, M, x, z, dx, dz);
}

function palazzina(city, M) {
  const ROSA = rgb('#dfa585'), ferro = rgb('#4a3a34');
  const H = city.buildings[PALAZZINA].h;
  casa(city, M, oriented(city.buildings[PALAZZINA].rings[0], false), H, rgb('#9a5139'), f => {
    f.quad(M.plain, 0, f.len, -1, H, 0, ROSA);
    f.quad(M.plain, 0, f.len, H - 0.2, H + 0.15, 0.6, BIANCO);
    const n = Math.floor(f.len / 3.6);
    for (let k = 0; k < n; k++) {
      const u = f.len * (k + 0.5) / n;
      f.quad(M.plain, u - 1, u + 1, 0, 2.3, 0.05, rgb('#8d6a58'));
      for (let h = 3.6; h + 2.6 < H; h += 3.6) {
        f.quad(M.plain, u - 0.8, u + 0.8, h, h + 2.2, 0.05, BIANCO);
        f.quad(M.plain, u - 0.65, u + 0.65, h, h + 2.05, 0.08, rgb('#8a5230'));
        M.plain.quad(f.at(u - 1.5, h, 0), f.at(u + 1.5, h, 0), f.at(u + 1.5, h, 1.1), f.at(u - 1.5, h, 1.1), BIANCO);
        f.quad(M.plain, u - 1.5, u + 1.5, h - 0.35, h, 1.1, BIANCO);
        f.quad(M.plain, u - 1.5, u + 1.5, h + 1, h + 1.06, 1.12, ferro);
        for (let g = -1.5; g <= 1.51; g += 0.3) f.quad(M.plain, u + g - 0.02, u + g + 0.02, h, h + 1.03, 1.11, ferro);
      }
    }
  });
}

// lo spiazzo: grandi lastre grigie con fasce rosate, panca, olivi, masso, pennone e la scultura
function largo(city, M) {
  const P = (x, z, h = 0.05) => [x, city.height(x, z) + h, z];
  const X = z => -717 + (z - 351) * 0.52;            // il filo della palazzina
  for (let z = 352, r = 0; z < 390; z += 1.6, r++) {
    const da = X(z) + 1, a = -680.5;
    for (let x = da, k = 0; x < a; x += 2.2, k++) {
      const x1 = Math.min(a, x + 2.15);
      M.plain.quad(P(x, z), P(x, z + 1.55), P(x1, z + 1.55), P(x1, z), rgb(r % 5 === 2 || (k % 6 === 3) ? '#bda59a' : ['#aeaca6', '#b5b3ad', '#a7a59f'][(r + k * 2) % 3]));
    }
  }
  for (let z = 360; z < 384; z += 4.2) {             // la lunga panca bassa, verso il prato
    for (const d of [-1.7, 1.7]) box(M.stone, -681, city.height(-681, z), z + d, 0.45, 0.4, 0.3, PIETRA);
    box(M.stone, -681, city.height(-681, z) + 0.4, z, 0.65, 0.16, 4, PIETRA);
    ostacolo(city, -681, z - 2, -681, z + 2);
  }
  lathe(M.stone, -678.5, 378, city.height(-678.5, 378), [[0.9, 0], [1.1, 0.4], [0.5, 1], [0.05, 1.1]], BIANCO, 6, 0.7);
  for (const [x, z] of [[-708, 362], [-705, 368], [-702, 373]]) olivo(city, M, x, z);
  lathe(M.plain, -686, 357, city.height(-686, 357), [[0.09, 0], [0.04, 11]], ACCIAIO, 8);
  const x = -694, z = 351, y = city.height(x, z), VERDE = rgb('#2f4a40');
  box(M.stone, x, y, z, 1.4, 1.6, 1.4, PIETRA);
  lathe(M.plain, x, z, y + 1.6, [[0.45, 0], [0.2, 1.4], [0.55, 2.6], [0.18, 3.6], [0.35, 4.4], [0.06, 6.5]], VERDE, 6);
  box(M.plain, x, y + 6.6, z, 0.9, 0.1, 0.1, VERDE);
  ostacolo(city, x - 0.7, z, x + 0.7, z);
}

function lungomare(city, M) {
  // h è sopra il piano della passeggiata; giu = quanta parte del rialzo si è già scesa (1 = a terra)
  const P = (s, v, h = 0, giu = 0) => {
    const p = riva(s, v), c = riva(s), t = city.ground(c.x, c.z);
    return [p.x, (t + salita(s, t)) * (1 - giu) + city.ground(p.x, p.z) * giu + h, p.z];
  };
  const striscia = (s0, s1, v0, v1, h0, h1, c, g0 = 0, g1 = 0) => M.plain.quad(P(s0, v0, h0, g0), P(s0, v1, h1, g1), P(s1, v1, h1, g1), P(s1, v0, h0, g0), c);
  let n = 0;
  for (let s = 0; s < TOT - 1; s += 2.4) {
    const s1 = Math.min(TOT, s + 2.36);
    striscia(s, s1, -14, -5.5, 0.03, 0.03, rgb(n % 2 ? '#bcb6a8' : '#b4ae9f'), 1, 0);       // la scarpata verso terra
    for (let v = -5.5; v < 2.9; v += 1.4) striscia(s, s1, v, Math.min(3, v + 1.37), 0.05, 0.05, rgb(['#d9d5ca', '#d2cdc1', '#dedad0'][n++ % 3]));
    for (let v = 3; v < 7.9; v += 0.5) striscia(s, s1, v, v + 0.45, 0.07, 0.07, rgb(['#5e4a3b', '#6a5443', '#544234'][n++ % 3]));
    // muretto, piano inclinato di pietre a file e massi al piede
    striscia(s, s1, 8, 8.5, 0.5, 0.5, PIETRA);
    striscia(s, s1, 8, 8, 0.05, 0.5, PIETRA);
    for (let k = 0; k < 8; k++) {
      const v = 8.5 + k * 0.6;
      striscia(s + (k % 2) * 0.3, s1, v, v + 0.57, 0.48 - k * 0.07, 0.41 - k * 0.07, rgb(['#a79d8a', '#968d7c', '#b3a996'][(n++ + k) % 3]), k / 8, (k + 1) / 8);
    }
  }
  for (let s = 0.5, k = 0; s < TOT; s += 0.85, k++) {
    const p = riva(s, 13.8 + caso(k) * 2.6), d = 0.7 + caso(k + 9) * 0.9;
    box(M.stone, p.x, city.ground(p.x, p.z) - 0.2, p.z, d, 0.6 + caso(k + 3) * 0.8, d * 0.8, rgb(['#8f8a80', '#a29c90', '#777269'][k % 3]), caso(k + 5) * 3);
  }
  const massi = [];
  city.scoglio = (x, z) => massi.some(([mx, mz]) => Math.abs(x - mx) < 4 && Math.abs(z - mz) < 4);      // lì l'onda si spegne
  for (const s of [70, 190]) for (let v = 17, k = 0; v < 75; v += 1.3, k++) {          // i pennelli di scogli
    const p = riva(s, v);
    massi.push([p.x, p.z]);
    box(M.stone, p.x + caso(k) - 0.5, city.ground(p.x, p.z) - 0.3, p.z, 1.6, 0.6 + caso(k + 2) * 0.6, 1.4, rgb(k % 2 ? '#8f8a80' : '#77736a'), caso(k) * 3);
  }
  // parapetto a cavi, lampioni ad ala, panche di pietra
  for (let s = 0; s < TOT - 2; s += 2) {
    const [a, b] = [riva(s, 8.2), riva(s + 2, 8.2)], y = city.height(a.x, a.z) + 0.5;
    box(M.plain, a.x, y, a.z, 0.07, 0.95, 0.07, ACCIAIO, a.turn);
    for (const h of [0.35, 0.6, 0.93]) M.plain.quad([a.x, y + h, a.z], [b.x, y + h, b.z], [b.x, y + h + 0.035, b.z], [a.x, y + h + 0.035, a.z], ACCIAIO);
    ostacolo(city, a.x, a.z, b.x, b.z);
  }
  for (let s = 12; s < TOT; s += 16) {
    const p = riva(s, 2.7), y = city.height(p.x, p.z);
    lathe(M.plain, p.x, p.z, y, [[0.17, 0], [0.07, 6]], ACCIAIO, 8);
    box(M.plain, p.x, y + 6, p.z, 0.35, 0.09, 1.5, ACCIAIO, p.turn);
    box(M.plain, p.x, y + 5.92, p.z, 0.25, 0.07, 0.9, rgb('#e8e6da'), p.turn);
    ostacolo(city, p.x - 0.2, p.z, p.x + 0.2, p.z);
  }
  for (let s = 20; s < TOT - 6; s += 14) {
    const p = riva(s, -5), y = city.height(p.x, p.z);
    for (const d of [-1.3, 1.3]) { const q = riva(s + d, -5); box(M.stone, q.x, city.height(q.x, q.z), q.z, 0.3, 0.4, 0.45, BIANCO, p.turn); }
    box(M.stone, p.x, y + 0.4, p.z, 3.4, 0.15, 0.6, BIANCO, p.turn);
    const [a, b] = [riva(s - 1.7, -5), riva(s + 1.7, -5)];
    ostacolo(city, a.x, a.z, b.x, b.z);
  }
}

// davanti al palazzo: la vela bianca su archi con l'antenna, i pini e la mezzaluna
function vela(city, M) {
  const s0 = 188;                          // metri dall'inizio della riva: all'altezza del palazzo
  const P = (s, v, h) => { const p = riva(s0 + s, v); return [p.x, city.height(p.x, p.z) + h, p.z]; };
  for (let k = 0; k < 12; k++) {
    const t0 = k / 12, t1 = (k + 1) / 12, H = t => 3.6 + Math.sin(t * Math.PI) * 1.4;
    M.plain.quad(P(t0 * 22, -6, H(t0)), P(t1 * 22, -6, H(t1)), P(t1 * 22, 0, H(t1) + 0.6), P(t0 * 22, 0, H(t0) + 0.6), rgb('#f2f1ec'));
  }
  for (const s of [1, 8, 15, 21]) {
    let prima = null;
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, q = [s + t * 1.5, -6.5 + Math.sin(t * Math.PI / 2) * 5, t * 4.6];
      if (prima) M.plain.quad(P(prima[0], prima[1], prima[2]), P(q[0], q[1], q[2]), P(q[0] + 0.45, q[1], q[2]), P(prima[0] + 0.45, prima[1], prima[2]), rgb('#f2f1ec'));
      prima = q;
    }
    const a = riva(s0 + s, -6.5);
    ostacolo(city, a.x - 0.3, a.z, a.x + 0.3, a.z);
  }
  const m = riva(s0 + 3, 1.2), y = city.height(m.x, m.z);
  lathe(M.plain, m.x, m.z, y, [[0.28, 0], [0.06, 19]], rgb('#f2f1ec'), 8);
  for (const d of [-5, 5]) M.plain.quad([m.x, y + 18, m.z], P(3 + d, 1.2, 0), P(3 + d + 0.08, 1.2, 0), [m.x + 0.08, y + 18, m.z], BIANCO);
  ostacolo(city, m.x - 0.3, m.z, m.x + 0.3, m.z);
  const c = riva(s0 - 14, -7), yc = city.height(c.x, c.z);                             // la mezzaluna
  for (let k = 0; k < 10; k++) {
    const a = 0.6 + k * 0.4, b = a + 0.4, Q = (t, r) => [c.x + Math.cos(t) * r, yc + 1.5 + Math.sin(t) * r, c.z];
    M.plain.quad(Q(a, 1.5), Q(b, 1.5), Q(b, 1.5 - Math.sin(k / 10 * Math.PI) * 0.8 - 0.1), Q(a, 1.5 - Math.sin(k / 10 * Math.PI) * 0.8 - 0.1), BIANCO);
  }
  for (const s of [-34, -27, -8]) { const p = riva(s0 + s, -8); pino(city, M, p.x, p.z, 0.8, 2.4, 7.5); }
}

// il palazzo con la facciata ondulata a lamelle verso il mare
function lamelle(city, M) {
  const BEIGE = rgb('#b9b4a0'), LAMA = rgb('#d8d3bf');
  casa(city, M, oriented(city.buildings[LAMELLE].rings[0], false), 30, rgb('#8d877a'), (f, a, b) => {
    f.quad(M.plain, 0, f.len, -1, 30, 0, BEIGE);
    f.quad(M.plain, 0, f.len, 29.6, 30.4, 0.3, LAMA);
    const mare = f.at(f.len / 2, 0, 1)[2] > (a.y + b.y) / 2 + 0.5;
    if (f.len > 25 && mare) {                       // la facciata lunga: lamelle che si gonfiano
      for (let u = 0.6; u < f.len; u += 1.15) {
        const gonfia = v => 0.25 + 1.9 * Math.pow(1 - v, 2) + 0.5 * Math.sin(u / f.len * Math.PI * 3) ** 2;
        for (let k = 0; k < 6; k++) {
          const h0 = 4 + k * 4.25, h1 = h0 + 4.25, o0 = gonfia(k / 6), o1 = gonfia((k + 1) / 6);
          M.plain.quad(f.at(u, h0, o0), f.at(u + 0.3, h0, o0), f.at(u + 0.3, h1, o1), f.at(u, h1, o1), LAMA);
        }
      }
      for (let h = 5; h < 29; h += 3.1) for (let u = 2; u < f.len - 2; u += 2.3) f.quad(M.plain, u - 0.6, u + 0.6, h, h + 1.3, 0.04, BUIO);
    } else for (let h = 1.2; h < 28; h += 3.1) for (let u = 1.8; u < f.len - 1.4; u += 3) f.quad(M.plain, u - 0.9, u + 0.9, h, h + 1.5, 0.05, BUIO);
  });
}

export function mareGrado(city, M) {
  municipio(city, M);
  palazzina(city, M);
  largo(city, M);
  lungomare(city, M);
  vela(city, M);
  lamelle(city, M);
}
