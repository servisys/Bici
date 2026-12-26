// Grado, piazza Duca d'Aosta: la strada pedonale in lastre, i lampioni a due bracci, le magnolie,
// i dehors, le rastrelliere e il palazzo bianco col portico. A occhio da una fotografia (usata solo
// come riferimento). Gli indici degli edifici valgono per il data/grado.json attuale.
import * as THREE from '../vendor/three.module.min.js';
import { oriented, lathe, box, rgb } from './geom.js';

const PALAZZO = 1183, ANGOLO = 1182;        // ANGOLO: le case fra la piazza e campiello Porta Grande
const VIA = [[-939, 65], [-920, 98], [-901, 124], [-842, 203], [-833, 212], [-816, 236], [-790, 278], [-770, 312]];
const TINTE = { 1177: '#e8dcc0', 1178: '#d8b48c', 1189: '#b49677', 1190: '#e9ddc2', 1192: '#c4a185', 1195: '#efe8d8', 1197: '#d6b084', 1199: '#e2c79c', 1014: '#ebe6d8', 1004: '#e4d3ad', 1005: '#d9c29a', 965: '#e9dfc4' };
const PIETRA_GRADENIGO = 1006, GIALLA = 1007;
const SAN_ROCCO = 1010, GIARDINO = 1011;

const lunghi = VIA.slice(1).map((b, i) => Math.hypot(b[0] - VIA[i][0], b[1] - VIA[i][1]));
const TOT = lunghi.reduce((a, b) => a + b, 0);

// punto a s metri dall'inizio (lato nord-ovest) e v metri di lato (positivo = nord-est)
function lungo(s, v = 0) {
  let i = 0;
  while (i < lunghi.length - 1 && s > lunghi[i]) s -= lunghi[i++];
  const [ax, az] = VIA[i], [bx, bz] = VIA[i + 1], ux = (bx - ax) / lunghi[i], uz = (bz - az) / lunghi[i];
  return { x: ax + ux * s + uz * v, z: az + uz * s - ux * v, ux, uz, turn: Math.atan2(uz, ux) };
}
const distanza = (x, z) => Math.min(...VIA.slice(1).map((b, i) => {
  const a = VIA[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}));

export function piazzaDucaPrima(city) {
  for (const i of [PALAZZO, ANGOLO, PIETRA_GRADENIGO, GIALLA, SAN_ROCCO, GIARDINO]) city.buildings[i].skip = true;
  for (const [i, c] of Object.entries(TINTE)) city.buildings[i].tinta = c;
  for (const r of city.roads) if (["Piazza Duca d'Aosta", "Via Gradenigo"].includes(city.names[r.name])) r.type = 4;      // pedonale: niente traffico
  city.trees = city.trees.filter((_, i, a) => distanza(a[i - i % 2], a[i - i % 2 + 1]) > 10);
}

export function ostacolo(city, ax, az, bx, bz) {
  const s = [ax, az, bx, bz];
  s.open = []; s.solid = true;
  city.walls.add(...s, s);
}

// lastre grigie a corsi, due fasce chiare con la canaletta, ai lati lastre più grandi
function pavimento(city, M) {
  const GRIGI = ['#85878a', '#8d8f91', '#7d8083', '#929395'].map(rgb), LATO = ['#9a9893', '#a29f99'].map(rgb);
  const chiaro = rgb('#c9c5bb'), scuro = rgb('#4c4d4f');
  const pezzo = (s0, s1, v0, v1, c, su = 0.04) => {
    const P = (s, v) => { const p = lungo(s, v); return [p.x, city.height(p.x, p.z) + su, p.z]; };
    M.plain.quad(P(s0, v0), P(s0, v1), P(s1, v1), P(s1, v0), c);
  };
  let n = 0;
  for (let s = 0; s < TOT - 0.5; s += 0.62, n++) {
    const s1 = Math.min(TOT, s + 0.6);
    for (let k = 0, v = -4 - (n % 2) * 0.62; v < 4; k++, v += 1.25) pezzo(s, s1, Math.max(-4, v), Math.min(4, v + 1.22), GRIGI[(n * 7 + k * 3) % GRIGI.length], 0.045);
  }
  for (let s = 0; s < TOT - 0.5; s += 2) {
    const s1 = Math.min(TOT, s + 1.98);
    for (const l of [-1, 1]) {
      pezzo(s, s1, l * 4, l * 4.45, chiaro, 0.05);
      pezzo(s, s1, l * 4.45, l * 4.57, scuro, 0.05);
      pezzo(s, s1, l * 4.57, l * 8.2, LATO[Math.floor(s / 2 + l + 2) % 2]);
    }
  }
}

const FERRO = rgb('#2e3133'), VETRO = rgb('#eceee8'), PIETRA = rgb('#cfc9bc'), FOGLIE = [rgb('#2c4527'), rgb('#38552f'), rgb('#44613a')];

// lampione scuro: due bracci curvi di traverso alla strada, con le lanterne a goccia
function lampione(city, M, s, v) {
  const p = lungo(s, v), y = city.height(p.x, p.z), nx = p.uz, nz = -p.ux;
  lathe(M.plain, p.x, p.z, y, [[0.22, 0], [0.13, 0.9], [0.08, 1.1], [0.07, 5.6], [0.02, 6.4]], FERRO, 8);
  for (const l of [-1, 1]) {
    const punti = [[0, 4.9], [0.15, 5.55], [0.45, 5.85], [0.8, 5.75], [0.95, 5.3]].map(([d, h]) => [p.x + nx * d * l, y + h, p.z + nz * d * l]);
    for (let i = 0; i + 1 < punti.length; i++) {
      const a = punti[i], b = punti[i + 1];
      M.plain.quad(a, b, [b[0], b[1] + 0.08, b[2]], [a[0], a[1] + 0.08, a[2]], FERRO);
    }
    const x = p.x + nx * 0.95 * l, z = p.z + nz * 0.95 * l;
    lathe(M.plain, x, z, y + 4.85, [[0.2, 0], [0.12, 0.45], [0.02, 0.5]], FERRO, 8);
    lathe(M.plain, x, z, y + 4.4, [[0.02, 0], [0.17, 0.18], [0.19, 0.45]], VETRO, 8);
  }
  ostacolo(city, p.x - 0.15, p.z, p.x + 0.15, p.z);
}

function magnolia(city, M, s, v) {
  const p = lungo(s, v), y = city.height(p.x, p.z);
  lathe(M.plain, p.x, p.z, y, [[0.18, 0], [0.13, 2.4]], rgb('#6a5a48'), 7);
  [[0, 2.1, 0, 2, 2.6], [0.9, 2.6, 0.4, 1.3, 1.9], [-0.8, 2.5, -0.5, 1.4, 1.8], [0.1, 3.6, -0.1, 1.4, 2.1]].forEach(([dx, h, dz, r, alto], k) =>
    lathe(M.plain, p.x + dx, p.z + dz, y + h, [[0.2, 0], [r * 0.85, alto * 0.22], [r, alto * 0.5], [r * 0.7, alto * 0.82], [0.05, alto]], FOGLIE[k % 3], 9, k));
  ostacolo(city, p.x - 0.2, p.z, p.x + 0.2, p.z);
}

// dehors: telaio scuro con la copertura, tavolini, e accanto un ombrellone chiaro
function dehors(city, M, s) {
  const c = lungo(s, 6.6), y = city.height(c.x, c.z), t = c.turn;
  const P = (d, v) => lungo(s + d, 6.6 + v);
  for (const d of [-2.4, 0, 2.4]) for (const v of [-1.3, 1.3]) { const q = P(d, v); box(M.plain, q.x, y, q.z, 0.12, 2.6, 0.12, FERRO, t); }
  for (const v of [-1.3, 1.3]) {
    const q = P(0, v);
    box(M.plain, q.x, y + 2.55, q.z, 5, 0.22, 0.14, FERRO, t);
    box(M.plain, q.x, y, q.z, 4.9, 0.75, 0.06, FERRO, t);
  }
  box(M.plain, c.x, y + 2.77, c.z, 5.1, 0.08, 2.8, rgb('#3c4042'), t);
  for (const d of [-1.3, 1.3]) { const q = P(d, 0); box(M.plain, q.x, y, q.z, 0.08, 0.72, 0.08, FERRO, t); box(M.plain, q.x, y + 0.72, q.z, 0.8, 0.05, 0.8, rgb('#b9b4a8'), t); }
  const o = P(4, 0);
  lathe(M.plain, o.x, o.z, y, [[0.04, 0], [0.04, 2.3]], FERRO, 6);
  lathe(M.plain, o.x, o.z, y + 2.2, [[1.5, 0], [0.04, 0.6]], rgb('#e9e4d6'), 8);
  const a = P(-2.5, -1.35), b = P(2.5, -1.35);
  ostacolo(city, a.x, a.z, b.x, b.z);
}

function bici(M, x, y, z, ux, uz, c) {
  const P = (d, h) => [x + ux * d, y + h, z + uz * d];
  const asta = (a, b, col, g = 0.035) => M.plain.quad(P(...a), P(...b), P(b[0], b[1] + g), P(a[0], a[1] + g), col);
  for (const w of [-0.52, 0.52]) for (let k = 0; k < 10; k++) {
    const a = k / 10 * Math.PI * 2, b = (k + 1) / 10 * Math.PI * 2;
    asta([w + Math.cos(a) * 0.32, 0.33 + Math.sin(a) * 0.32], [w + Math.cos(b) * 0.32, 0.33 + Math.sin(b) * 0.32], FERRO, 0.045);
  }
  for (const [a, b] of [[[-0.52, 0.33], [-0.1, 0.33]], [[-0.1, 0.33], [-0.28, 0.82]], [[-0.52, 0.33], [-0.28, 0.75]], [[-0.1, 0.33], [0.4, 0.75]], [[-0.28, 0.75], [0.4, 0.75]], [[0.52, 0.33], [0.36, 0.98]]]) asta(a, b, c);
  asta([-0.38, 0.84], [-0.18, 0.84], FERRO, 0.06);
  asta([0.3, 0.98], [0.46, 0.98], FERRO, 0.05);
}

function vasca(city, M, s, v) {
  const p = lungo(s, v), y = city.height(p.x, p.z);
  lathe(M.plain, p.x, p.z, y, [[0.3, 0], [0.55, 0.28], [0.68, 0.55]], rgb('#3d3f40'), 10);
  lathe(M.plain, p.x, p.z, y + 0.5, [[0.62, 0], [0.4, 0.22], [0.03, 0.3]], FOGLIE[1], 10);
  ostacolo(city, p.x - 0.5, p.z, p.x + 0.5, p.z);
}

// il palazzo bianco: portico al piano terra, logge ad arco, balconi tondi in mattoni, cornicione
function palazzo(city, M) {
  const ring = oriented(city.buildings[PALAZZO].rings[0], false);
  const y = Math.min(...ring.map(p => city.height(p.x, p.y))), H = 12.6;
  const BIANCO = rgb('#f1ece0'), SCURO = rgb('#3b3734'), ARANCIO = rgb('#b4553a'), MATTONE = rgb('#a96650');
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const s = [a.x, a.y, b.x, b.y];
    s.open = []; s.solid = true;
    city.walls.add(...s, s);
    // il verso giusto lo dice il contorno: n punta fuori
    let p = a, q = b;
    const len = p.distanceTo(q);
    if (len < 0.4) return;
    let ux = (q.x - p.x) / len, uz = (q.y - p.y) / len, nx = -uz, nz = ux;
    const at = (u, h, off = 0) => [p.x + ux * u + nx * off, y + h, p.y + uz * u + nz * off];
    const quad = (mesh, u0, u1, h0, h1, off, c) => mesh.quad(at(u0, h0, off), at(u1, h0, off), at(u1, h1, off), at(u0, h1, off), c);
    quad(M.plain, 0, len, -1, H, 0, BIANCO);
    quad(M.plain, 0, len, H, H + 0.5, 0.35, BIANCO);                        // cornicione
    quad(M.plain, 0, len, H + 0.5, H + 0.75, 0.75, SCURO);
    M.plain.quad(at(0, H, 0), at(len, H, 0), at(len, H + 0.5, 0.75), at(0, H + 0.5, 0.75), BIANCO);
    const arco = (u, h, w, alto, off, c) => {
      quad(M.plain, u - w, u + w, h, h + alto, off, c);
      for (let k = 0; k < 8; k++) {
        const t = k / 8 * Math.PI, v = (k + 1) / 8 * Math.PI;
        M.plain.tri(at(u, h + alto, off), at(u + Math.cos(t) * w, h + alto + Math.sin(t) * w, off), at(u + Math.cos(v) * w, h + alto + Math.sin(v) * w, off), c);
      }
    };
    const n = Math.floor(len / 3.6);
    for (let k = 0; k < n; k++) {
      const u = len * (k + 0.5) / n;
      quad(M.plain, u - 1.45, u + 1.45, 0, 3.3, 0.04, SCURO);                  // il portico in ombra
      for (const h of [4.5, 8.3]) {
        arco(u, h, 1.05, 1.7, 0.05, ARANCIO);
        arco(u, h, 0.65, 1.55, 0.08, SCURO);
      }
    }
    for (let k = 0; k <= n && n; k++) {                                        // colonne
      const u = len * k / n, c = at(Math.max(0.3, Math.min(len - 0.3, u)), 0, 0.45);
      lathe(M.stone, c[0], c[2], y, [[0.3, 0], [0.24, 0.3], [0.22, 3.2], [0.34, 3.5]], PIETRA, 8);
    }
    quad(M.plain, 0, len, 3.5, 4.1, 0.5, BIANCO);
    M.plain.quad(at(0, 4.1, 0), at(len, 4.1, 0), at(len, 4.1, 0.5), at(0, 4.1, 0.5), BIANCO);
    for (let k = 1; k < n; k += 3)                                             // balconi tondi
      for (const h of [4.1, 7.9]) {
        const u = len * (k + 0.5) / n, curva = j => [u + Math.cos(Math.PI * j / 8) * 1.8, Math.sin(Math.PI * j / 8) * 1.1];
        for (let j = 0; j < 8; j++) {
          const [u0, o0] = curva(j), [u1, o1] = curva(j + 1);
          M.brick.quad(at(u0, h - 0.2, o0), at(u1, h - 0.2, o1), at(u1, h + 0.55, o1), at(u0, h + 0.55, o0), MATTONE);
          M.plain.tri(at(u, h - 0.2), at(u0, h - 0.2, o0), at(u1, h - 0.2, o1), BIANCO);
          M.plain.quad(at(u0, h + 1.05, o0), at(u1, h + 1.05, o1), at(u1, h + 1.12, o1), at(u0, h + 1.12, o0), SCURO);
          M.plain.quad(at(u0, h + 0.55, o0), at(u0 + 0.05, h + 0.55, o0), at(u0 + 0.05, h + 1.05, o0), at(u0, h + 1.05, o0), SCURO);
        }
      }
  });
  for (const t of THREE.ShapeUtils.triangulateShape(ring, []))
    M.tiles.top(...t.map(i => [ring[i].x, y + H + 0.7, ring[i].y]), rgb('#9a5139'), [0, 0, 4, 0, 4, 4]);
}

// muro da a a b visto da fuori (a a sinistra): u lungo il muro, h da terra, off in fuori
export function parete(a, b, y) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, nx = -uz, nz = ux;
  const at = (u, h, off = 0) => [a[0] + ux * u + nx * off, y + h, a[1] + uz * u + nz * off];
  const quad = (mesh, u0, u1, h0, h1, off, c) => mesh.quad(at(u0, h0, off), at(u1, h0, off), at(u1, h1, off), at(u0, h1, off), c,
    [u0 / 2, h0 / 2, u1 / 2, h0 / 2, u1 / 2, h1 / 2, u0 / 2, h1 / 2]);
  return { len, at, quad, turn: Math.atan2(uz, ux) };
}

// pietre e mattoni a vista: un fondo di malta e tanti conci di colore diverso
const CONCI = ['#b9a183', '#a89071', '#c6b394', '#96806a', '#b07a58', '#d3c8b2', '#a96b4c', '#bba98c'].map(rgb);
function pietre(M, f, H, da = 0) {
  f.quad(M.plain, 0, f.len, da - 1, H, 0, rgb('#c0ab8e'));
  let n = 0;
  for (let h = da; h < H - 0.05; h += 0.24)
    for (let u = 0, k = 0; u < f.len - 0.05; k++, n++) {
      const w = 0.22 + ((n * 37 + k * 11) % 7) * 0.055, u1 = Math.min(f.len, u + w);
      f.quad(M.plain, u + 0.02, u1 - 0.02, h + 0.02, Math.min(H, h + 0.22), 0.035, CONCI[Math.floor(Math.abs(Math.sin(n * 12.9898) * 43758.5)) % CONCI.length]);
      u = u1;
    }
}

const LEGNO = rgb('#4a362a'), BUIO = rgb('#2b2a2c');
// finestra con cornice e due imposte, chiuse o aperte
function finestra(M, f, u, h, cornice, imposte, aperte) {
  f.quad(M.plain, u - 0.62, u + 0.62, h - 0.12, h + 1.62, 0.07, cornice);
  f.quad(M.plain, u - 0.5, u + 0.5, h, h + 1.5, 0.09, BUIO);
  if (!imposte) return;
  for (const l of [-1, 1]) {
    const c = aperte ? u + l * 0.9 : u + l * 0.25;
    f.quad(M.plain, c - 0.24, c + 0.24, h, h + 1.5, 0.13, imposte);
  }
}

// tenda inclinata con la mantovana
function tenda(M, f, u0, u1, h, sporto, c) {
  M.plain.quad(f.at(u0, h, 0.05), f.at(u1, h, 0.05), f.at(u1, h - 0.55, sporto), f.at(u0, h - 0.55, sporto), c);
  f.quad(M.plain, u0, u1, h - 0.8, h - 0.55, sporto, c);
}

function vaso(M, x, y, z) {
  box(M.plain, x, y, z, 0.6, 0.6, 0.6, rgb('#a85f40'), 0.6);
  lathe(M.plain, x, z, y + 0.55, [[0.25, 0], [0.45, 0.35], [0.3, 0.8], [0.03, 1]], FOGLIE[2], 7);
}

// la casa d'angolo in pietra e mattoni, quella intonacata accanto e i dehors sul campiello
// (dalle fotografie: senza insegne né nomi)
function angolo(city, M) {
  const ring = oriented(city.buildings[ANGOLO].rings[0], false);
  const y = Math.min(...ring.map(p => city.height(p.x, p.y)));
  const INTONACO = rgb('#e7dfcd'), CREMA = rgb('#e9e2d2'), BIANCO = rgb('#dedbd2'), ROSSO = rgb('#9a4f3d'), COPPI = rgb('#9a5a42'), COTTO = rgb('#b06a4a');
  const muro = (a, b) => { const s = [a[0], a[1], b[0], b[1]]; s.open = []; s.solid = true; city.walls.add(...s, s); };
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    if (a.distanceTo(b) < 0.3) return;
    const f = parete([a.x, a.y], [b.x, b.y], y);
    f.quad(M.brick, 0, f.len, -1, 8.4, 0, INTONACO);
    for (let u = 2; u < f.len - 1.2; u += 3.4) for (const h of [1.2, 4.2, 6.6]) finestra(M, f, u, h, ROSSO, null);
    muro([a.x, a.y], [b.x, b.y]);
  });
  for (const t of THREE.ShapeUtils.triangulateShape(ring, []))
    M.tiles.top(...t.map(i => [ring[i].x, y + 8.4, ring[i].y]), COPPI, [0, 0, 4, 0, 4, 4]);

  // la casa in pietra: A-B guarda la piazza, B-C il campiello
  const A = [-908.3, 100.2], B = [-900.2, 111.2], C = [-893.9, 106.8], D = [-901.8, 95.6], H = 10.6;
  const lati = [[A, B], [B, C], [C, D], [D, A]].map(([a, b]) => {
    const fuori = parete(a, b, y);
    // il verso: la normale deve allontanarsi dal centro della casa
    const m = fuori.at(fuori.len / 2, 0, 1), c = [-901.1, 103.5];
    const giusto = Math.hypot(m[0] - c[0], m[2] - c[1]) > Math.hypot((a[0] + b[0]) / 2 - c[0], (a[1] + b[1]) / 2 - c[1]);
    return giusto ? fuori : parete(b, a, y);
  });
  for (const f of lati) pietre(M, f, H);
  const [piazzaF, campF] = lati;
  for (const u of [2.6, 6.4, 10.6]) finestra(M, piazzaF, u, 4.1, COTTO, null);
  for (const [u, aperte] of [[4.2, true], [9, false]]) finestra(M, piazzaF, u, 7.5, COTTO, BIANCO, aperte);
  finestra(M, campF, campF.len / 2, 7.4, BIANCO, BIANCO);
  for (const u of [2.4, 6.2, 9.8]) {                      // le porte del locale
    piazzaF.quad(M.stone, u - 0.85, u + 0.85, 0, 2.95, 0.07, PIETRA);
    piazzaF.quad(M.plain, u - 0.65, u + 0.65, 0, 2.75, 0.09, rgb('#5a2f28'));
    piazzaF.quad(M.plain, u - 0.45, u + 0.45, 0.9, 2.5, 0.11, BUIO);
  }
  piazzaF.quad(M.plain, 4.9, 7.5, 2.95, 3.25, 0.1, LEGNO);
  tenda(M, piazzaF, 0.6, piazzaF.len - 1.2, 3.95, 1.4, CREMA);
  M.tiles.quad(piazzaF.at(0, 3.95, 0.45), piazzaF.at(piazzaF.len, 3.95, 0.45), piazzaF.at(piazzaF.len, 4.05, 0), piazzaF.at(0, 4.05, 0), COPPI);
  for (const f of [piazzaF, campF]) f.quad(M.plain, f.len - 0.25, f.len - 0.13, 0, H, 0.14, LEGNO);   // pluviali
  // tetto a padiglione con lo sporto in legno
  const cx = (A[0] + B[0] + C[0] + D[0]) / 4, cz = (A[1] + B[1] + C[1] + D[1]) / 4;
  const orlo = [A, B, C, D].map(([x, z]) => { const d = Math.hypot(x - cx, z - cz); return [x + (x - cx) / d * 0.95, y + H, z + (z - cz) / d * 0.95]; });
  orlo.forEach((a, k) => {
    const b = orlo[(k + 1) % 4], su = p => [p[0], p[1] + 0.22, p[2]];
    M.plain.quad(a, b, su(b), su(a), LEGNO);
    M.plain.tri(a, b, [cx, y + H, cz], LEGNO);
    M.tiles.tri(su(a), su(b), [cx, y + H + 2.3, cz], COPPI, [0, 0, 6, 0, 3, 3]);
  });
  // camino e campaniletto ad arco sul tetto
  const P = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const [mx, mz] = P(A, [cx, cz], 0.45), [qx, qz] = P(C, [cx, cz], 0.3), turn = campF.turn;
  box(M.brick, mx, y + H, mz, 0.6, 2.4, 0.6, COTTO, turn);
  box(M.plain, mx, y + H + 2.4, mz, 0.85, 0.3, 0.85, COPPI, turn);
  const e = [Math.cos(turn), Math.sin(turn)];
  for (const d of [-0.55, 0.55]) box(M.brick, qx + e[0] * d, y + H, qz + e[1] * d, 0.45, 2.7, 0.55, COTTO, turn);
  box(M.brick, qx, y + H + 2.5, qz, 1.55, 0.45, 0.55, COTTO, turn);
  box(M.plain, qx, y + H + 2.95, qz, 1.75, 0.14, 0.75, COPPI, turn);
  lati.forEach((f, k) => muro([A, B, C, D][k], [B, C, D, A][k]));

  // il corpo basso in pietra davanti, con i coppi e il leone scolpito
  const n = campF.at(0, 0, 1), o = campF.at(0, 0, 0), nx = n[0] - o[0], nz = n[2] - o[2];
  const sp = p => [p[0] + nx * 1.6, p[1] + nz * 1.6];
  const b0 = [campF.at(0, 0)[0], campF.at(0, 0)[2]], b1 = [campF.at(3.6, 0)[0], campF.at(3.6, 0)[2]];
  const davanti = parete(sp(b0), sp(b1), y), fianco0 = parete(b0, sp(b0), y), fianco1 = parete(sp(b1), b1, y);
  for (const f of [davanti, fianco0, fianco1]) pietre(M, f, 4.5);
  davanti.quad(M.plain, 1.3, 2.3, 1.2, 2.6, 0.05, BUIO);
  davanti.quad(M.plain, 0.5, 1.15, 3.2, 3.75, 0.05, rgb('#e6e3da'));            // la targa del campiello, senza scritte
  M.tiles.quad(davanti.at(0, 4.5, 0.25), davanti.at(3.6, 4.5, 0.25), davanti.at(3.6, 5, -1.6), davanti.at(0, 5, -1.6), COPPI);
  const leone = davanti.at(2.6, 0, -0.9);
  box(M.stone, leone[0], y + 4.8, leone[2], 0.9, 0.55, 0.3, PIETRA, turn);
  box(M.stone, leone[0] - e[0] * 0.4, y + 5.3, leone[2] - e[1] * 0.4, 0.35, 0.4, 0.32, PIETRA, turn);
  muro(sp(b0), sp(b1));

  // la casa intonacata chiara, con le imposte rosso mattone e la canna fumaria di fuori
  const chiara = parete([C[0], C[1]], [-889.2, 113.8], y);
  chiara.quad(M.brick, 0, chiara.len, -1, 9.8, 0.05, CREMA);
  for (const u of [1.7, chiara.len - 1.7]) { finestra(M, chiara, u, 4.3, ROSSO, null); finestra(M, chiara, u, 7.3, ROSSO, ROSSO); }
  chiara.quad(M.brick, chiara.len / 2 - 0.2, chiara.len / 2 + 0.2, 4.8, 10.6, 0.3, COTTO);
  M.tiles.quad(chiara.at(0, 9.8, 0.5), chiara.at(chiara.len, 9.8, 0.5), chiara.at(chiara.len, 10.4, -0.5), chiara.at(0, 10.4, -0.5), COPPI);
  muro(C, [-889.2, 113.8]);

  // i dehors sul campiello: tenda, montanti in legno, vetri bassi e tavolini
  const fronte = parete(sp(b0), [sp(b0)[0] + campF.at(1, 0)[0] - b0[0], sp(b0)[1] + campF.at(1, 0)[2] - b0[1]], y);
  tenda(M, fronte, 0.2, 10.5, 3.4, 2.6, CREMA);
  for (let u = 0.4; u <= 10.4; u += 2) {
    const q = fronte.at(u, 0, 2.55);
    box(M.plain, q[0], y, q[2], 0.1, 2.75, 0.1, LEGNO, turn);
  }
  for (let u = 1.4; u < 10; u += 2.6) {
    const q = fronte.at(u, 0, 1.3);
    box(M.plain, q[0], y, q[2], 0.08, 0.72, 0.08, FERRO, turn);
    box(M.plain, q[0], y + 0.72, q[2], 0.75, 0.05, 0.75, rgb('#b9b4a8'), turn);
  }
  fronte.quad(M.plain, 0.4, 10.4, 0, 0.45, 2.55, FERRO);
  const [r, t] = [fronte.at(0.4, 0, 2.55), fronte.at(10.4, 0, 2.55)];
  muro([r[0], r[2]], [t[0], t[2]]);
  for (const u of [3, 6.5, 9.5]) { const q = fronte.at(u, 0, 3); vaso(M, q[0], y, q[2]); }
  for (const u of [0.9, 11.8]) { const q = piazzaF.at(u, 0, 0.6); vaso(M, q[0], y, q[2]); }
  const q = piazzaF.at(4.2, 0, 0.9), r2 = piazzaF.at(5.2, 0, 0.9), L = Math.hypot(r2[0] - q[0], r2[2] - q[2]);
  bici(M, q[0], y, q[2], (r2[0] - q[0]) / L, (r2[2] - q[2]) / L, rgb('#dcdcd6'));
}

// via Gradenigo: la casa in pietra con le imposte scure, quella gialla coi balconi bombati, il
// grande albero e i tavolini
function gradenigo(city, M) {
  const VERDONE = rgb('#22332c'), GIALLO = rgb('#e3d58b'), BASE = rgb('#d9d5c8'), FERRONERO = rgb('#232426');
  const casa = (i, H, disegna) => {
    const ring = oriented(city.buildings[i].rings[0], false), y = Math.min(...ring.map(p => city.height(p.x, p.y)));
    ring.forEach((a, k) => {
      const b = ring[(k + 1) % ring.length];
      ostacolo(city, a.x, a.y, b.x, b.y);
      if (a.distanceTo(b) > 0.3) disegna(parete([a.x, a.y], [b.x, b.y], y));
    });
    for (const t of THREE.ShapeUtils.triangulateShape(ring, []))
      M.tiles.top(...t.map(j => [ring[j].x, y + H, ring[j].y]), rgb('#97573f'), [0, 0, 4, 0, 4, 4]);
  };
  casa(PIETRA_GRADENIGO, 10.4, f => {
    pietre(M, f, 10.4);
    for (let u = 2; u < f.len - 1.3; u += 3.2) {
      f.quad(M.stone, u - 0.8, u + 0.8, 2.45, 2.7, 0.1, BASE);                   // architrave bianco
      f.quad(M.plain, u - 0.6, u + 0.6, 0.7, 2.45, 0.08, VERDONE);
      for (let g = -0.5; g <= 0.5; g += 0.25) f.quad(M.plain, u + g - 0.02, u + g + 0.02, 0.7, 2.45, 0.12, FERRONERO);
      for (const h of [4.2, 7.4]) f.quad(M.plain, u - 0.65, u + 0.65, h, h + 1.7, 0.09, VERDONE);
    }
    if (f.len > 7) f.quad(M.brick, f.len / 2 + 1.3, f.len / 2 + 2.1, 0, 11.6, 0.3, rgb('#b06a4a'));   // canna fumaria
  });
  casa(GIALLA, 11.6, f => {
    f.quad(M.plain, 0, f.len, -1, 11.6, 0, GIALLO);
    f.quad(M.stone, 0, f.len, -1, 3.4, 0.05, BASE);
    f.quad(M.plain, 0, f.len, 11.3, 11.6, 0.3, BASE);
    for (let u = 2.2, k = 0; u < f.len - 1.6; u += 3.6, k++) {
      for (const [h, alto] of [[0, 2.5], [4.4, 1.9], [7.9, 1.9]]) {
        f.quad(M.plain, u - 0.75, u + 0.75, h, h + alto, 0.08, h ? rgb('#6a3f2e') : rgb('#3a3d3c'));
        for (let j = 0; j < 8; j++) {
          const a = j / 8 * Math.PI, b = (j + 1) / 8 * Math.PI, P = t => f.at(u + Math.cos(t) * 0.75, h + alto + Math.sin(t) * 0.55, 0.08);
          M.plain.tri(f.at(u, h + alto, 0.08), P(a), P(b), rgb('#33302e'));
        }
      }
      if (k % 2 === 0) for (const h of [4.2, 7.7]) {                              // balconi bombati
        M.plain.quad(f.at(u - 1.2, h, 0), f.at(u + 1.2, h, 0), f.at(u + 1.2, h, 0.95), f.at(u - 1.2, h, 0.95), BASE);
        f.quad(M.stone, u - 1.2, u + 1.2, h - 0.22, h, 0.95, BASE);
        for (let g = -1.15; g <= 1.16; g += 0.23) {
          const p = [[0.95, 0], [1.15, 0.3], [0.92, 0.75], [0.97, 1]];
          for (let j = 0; j + 1 < p.length; j++) M.plain.quad(f.at(u + g, h + p[j][1], p[j][0]), f.at(u + g + 0.04, h + p[j][1], p[j][0]),
            f.at(u + g + 0.04, h + p[j + 1][1], p[j + 1][0]), f.at(u + g, h + p[j + 1][1], p[j + 1][0]), FERRONERO);
        }
        f.quad(M.plain, u - 1.2, u + 1.2, h + 1, h + 1.07, 0.98, FERRONERO);
      }
    }
  });
  // il grande albero sempreverde oltre la casa in pietra, coi tavolini
  const x = -802.5, z = 246, y = city.height(x, z);
  lathe(M.plain, x, z, y, [[0.35, 0], [0.25, 3.2]], rgb('#55473a'), 8);
  [[0, 2.8, 0, 3.4, 3.6], [1.6, 3.8, 1, 2.4, 2.8], [-1.4, 3.6, -1.2, 2.5, 2.6], [0, 5.4, 0, 2.3, 2.6]].forEach(([dx, h, dz, r, alto], k) =>
    lathe(M.plain, x + dx, z + dz, y + h, [[0.3, 0], [r * 0.85, alto * 0.22], [r, alto * 0.5], [r * 0.7, alto * 0.82], [0.05, alto]], FOGLIE[k % 3], 10, k));
  ostacolo(city, x - 0.35, z, x + 0.35, z);
  for (const [tx, tz] of [[-801, 250], [-798.5, 254], [-796.5, 258], [-794.5, 261]]) {
    const h = city.height(tx, tz);
    box(M.plain, tx, h, tz, 0.08, 0.72, 0.08, FERRONERO, 0.9);
    box(M.plain, tx, h + 0.72, tz, 0.75, 0.05, 0.75, rgb('#b9b4a8'), 0.9);
    for (const d of [-0.6, 0.6]) box(M.plain, tx + d, h, tz, 0.4, 0.46, 0.4, FERRONERO, 0.9);
    ostacolo(city, tx - 0.6, tz, tx + 0.6, tz);
  }
}

// Campo dei Patriarchi: selciato a lastre irregolari e la colonna con la croce a tre bracci
const CAMPO = [[-800, 206], [-792, 214], [-785, 210], [-779, 206], [-764, 196], [-762, 201], [-781, 220], [-777, 227], [-790, 231], [-802, 218]];
const dentro = (x, z) => CAMPO.reduce((d, a, i) => {
  const b = CAMPO[(i + 1) % CAMPO.length];
  return (a[1] > z) !== (b[1] > z) && x < a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) ? !d : d;
}, false);

function patriarchi(city, M) {
  const ARENARIA = ['#7d7a72', '#8b877d', '#6f6d68', '#99948a', '#83807a'].map(rgb);
  const e = [0.84, -0.543], s = [0.543, 0.84], P = (u, v) => [-786 + e[0] * u + s[0] * v, 214 + e[1] * u + s[1] * v];
  let n = 0;
  for (let v = -20; v < 20; v += 0.62) {
    for (let u = -24 + (Math.abs(Math.round(v * 7)) % 3) * 0.3; u < 24; n++) {
      const w = 0.6 + (Math.abs(Math.sin(n * 7.13)) * 0.6), c = P(u + w / 2, v + 0.3);
      if (dentro(...c)) {
        const q = [[u, v], [u, v + 0.58], [u + w - 0.04, v + 0.58], [u + w - 0.04, v]].map(([a, b]) => { const p = P(a, b); return [p[0], city.height(...p) + 0.05, p[1]]; });
        M.plain.quad(...q, ARENARIA[Math.floor(Math.abs(Math.sin(n * 12.9898) * 43758.5)) % ARENARIA.length]);
      }
      u += w;
    }
  }
  const x = -789.5, z = 218, y = city.height(x, z), turn = Math.atan2(e[1], e[0]);
  [[3.6, 0], [2.7, 0.36], [1.85, 0.72]].forEach(([l, h]) => box(M.stone, x, y + h, z, l, 0.36, l, PIETRA, turn));
  box(M.stone, x, y + 1.08, z, 1.05, 1.15, 1.05, PIETRA, turn);
  lathe(M.stone, x, z, y + 2.23, [[0.48, 0], [0.36, 0.22], [0.33, 0.4], [0.28, 4.7], [0.34, 4.85], [0.42, 5], [0.02, 5.45]], rgb('#a9b0b6'), 12);
  const BRONZO = rgb('#26302b'), croce = y + 7.6;
  box(M.plain, x, croce, z, 0.12, 2, 0.12, BRONZO, turn);
  for (const [h, l] of [[0.55, 1.05], [1.05, 0.9], [1.55, 0.65]]) box(M.plain, x, croce + h, z, 0.1, 0.12, l, BRONZO, turn);
  for (const [a, b] of [[-1.8, -1.8], [1.8, -1.8], [1.8, 1.8], [-1.8, 1.8]].map((c, i, l) => [c, l[(i + 1) % 4]]))
    ostacolo(city, x + e[0] * a[0] + s[0] * a[1], z + e[1] * a[0] + s[1] * a[1], x + e[0] * b[0] + s[0] * b[1], z + e[1] * b[0] + s[1] * b[1]);
}

// palma a ventaglio: tronco sottile con la barba di foglie secche e la corona verde
function palma(city, M, x, z, H) {
  const y = city.height(x, z), TRONCO = rgb('#5b4a39'), SECCHE = rgb('#8b7452'), VERDI = [rgb('#3f5a30'), rgb('#587244')];
  lathe(M.plain, x, z, y, [[0.22, 0], [0.17, H]], TRONCO, 8);
  lathe(M.plain, x, z, y + H - 1.8, [[0.2, 0], [0.55, 0.6], [0.4, 1.8]], SECCHE, 10);
  for (let k = 0; k < 18; k++) {
    const a = k * 2.4, su = (k % 3) * 0.45 - 0.3, dx = Math.cos(a), dz = Math.sin(a), c = [x + dx * 0.55, y + H + 0.1 + su * 0.6, z + dz * 0.55];
    M.plain.tri([x, y + H, z], c, [c[0] - dz * 0.1, c[1], c[2] + dx * 0.1], VERDI[0]);
    for (let j = -3; j <= 3; j++) {                      // il ventaglio
      const b = a + j * 0.17, tip = [c[0] + Math.cos(b) * 1.15, c[1] + su - Math.abs(j) * 0.08 - 0.25, c[2] + Math.sin(b) * 1.15];
      M.plain.tri(c, [tip[0] - Math.sin(b) * 0.07, tip[1], tip[2] + Math.cos(b) * 0.07], [tip[0] + Math.sin(b) * 0.07, tip[1], tip[2] - Math.cos(b) * 0.07], VERDI[k % 2]);
    }
  }
  ostacolo(city, x - 0.25, z, x + 0.25, z);
}

// Campo San Rocco: la chiesetta con la facciata barocca annerita, il campaniletto a lanterna e le
// due palme nel recinto curvo
function sanRocco(city, M) {
  const INTONACO = rgb('#c4baa2'), NERA = rgb('#8d877a'), SCURA = rgb('#605b52'), RUGGINE = rgb('#5e4638'), COPPI = rgb('#8e5a44');
  const A = [-831, 221], B = [-823.6, 232.8], C = [-830.8, 237.2], D = [-838.2, 225.4];      // A-B il fianco, D-A la facciata
  const centro = [-830.9, 229.1], y = Math.min(...[A, B, C, D].map(p => city.height(...p))), H = 6.6;
  const fuori = (a, b) => {
    const f = parete(a, b, y), m = f.at(f.len / 2, 0, 1);
    return Math.hypot(m[0] - centro[0], m[2] - centro[1]) > Math.hypot((a[0] + b[0]) / 2 - centro[0], (a[1] + b[1]) / 2 - centro[1]) ? f : parete(b, a, y);
  };
  const lati = [fuori(A, B), fuori(B, C), fuori(C, D)], fronte = fuori(D, A);
  for (const f of lati) {
    f.quad(M.plain, 0, f.len, -1, H, 0, INTONACO);
    f.quad(M.plain, 0, f.len, H - 0.25, H, 0.2, NERA);
  }
  const fianco = lati[0];
  for (const u of [fianco.len * 0.28, fianco.len * 0.74]) {
    for (const [w, c, o] of [[0.85, NERA, 0.05], [0.65, BUIO, 0.09]]) {
      fianco.quad(M.plain, u - w, u + w, 1.5, 3.9, o, c);
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * Math.PI, b = (k + 1) / 8 * Math.PI;
        M.plain.tri(fianco.at(u, 3.9, o), fianco.at(u + Math.cos(a) * w, 3.9 + Math.sin(a) * w, o), fianco.at(u + Math.cos(b) * w, 3.9 + Math.sin(b) * w, o), c);
      }
    }
  }
  // tetto a due falde, dalla facciata al fondo
  const col = (p, q) => [(p[0] + q[0]) / 2, y + H + 1.7, (p[1] + q[1]) / 2], P = p => [p[0], y + H, p[1]];
  const testa = col(D, A), coda = col(B, C);
  M.tiles.quad(P(A), P(B), coda, testa, COPPI, [0, 0, 8, 0, 8, 3, 0, 3]);
  M.tiles.quad(P(C), P(D), testa, coda, COPPI, [0, 0, 8, 0, 8, 3, 0, 3]);
  M.plain.tri(P(B), P(C), coda, INTONACO);
  // la facciata: lesene, cornicione, porta, coronamento con le volute
  const L = fronte.len, m = L / 2;
  fronte.quad(M.plain, 0, L, -1, 7.2, 0.05, rgb('#a9a290'));
  for (const [u, w, h0, h1] of [[1, 0.35, 2.2, 6.4], [2.6, 0.2, 3.8, 6.4], [L - 1, 0.3, 1.6, 6.4], [L - 2.7, 0.22, 4.4, 6.4]]) fronte.quad(M.plain, u - w, u + w, h0, h1, 0.07, rgb('#837d6e'));   // le colature
  for (let k = 0; k < 16; k++) {                          // l'oculo sopra la porta
    const a = k / 16 * Math.PI * 2, b = (k + 1) / 16 * Math.PI * 2;
    for (const [r, c, o] of [[0.75, NERA, 0.14], [0.55, BUIO, 0.17]]) M.plain.tri(fronte.at(m, 4.8, o), fronte.at(m + Math.cos(a) * r, 4.8 + Math.sin(a) * r, o), fronte.at(m + Math.cos(b) * r, 4.8 + Math.sin(b) * r, o), c);
  }
  fianco.quad(M.plain, fianco.len - 0.6, fianco.len - 0.48, 0, H - 0.2, 0.12, rgb('#4e3d35'));      // il pluviale
  for (const u of [0.4, 1.7, L - 1.7, L - 0.4]) {
    fronte.quad(M.stone, u - 0.32, u + 0.32, 0, 6.4, 0.25, SCURA);
    fronte.quad(M.stone, u - 0.45, u + 0.45, 6.1, 6.55, 0.35, NERA);
  }
  for (const [h0, h1, o] of [[6.55, 7, 0.45], [7, 7.25, 0.65]]) {
    fronte.quad(M.stone, -0.2, L + 0.2, h0, h1, o, NERA);
    M.stone.quad(fronte.at(-0.2, h1, 0), fronte.at(L + 0.2, h1, 0), fronte.at(L + 0.2, h1, o), fronte.at(-0.2, h1, o), SCURA);
  }
  fronte.quad(M.stone, m - 1.15, m + 1.15, 0, 3.2, 0.12, PIETRA);
  fronte.quad(M.plain, m - 0.75, m + 0.75, 0, 2.75, 0.16, rgb('#5c4330'));
  fronte.quad(M.stone, m - 1.35, m + 1.35, 3.2, 3.5, 0.3, NERA);
  const profilo = [[0.5, 7.25], [0.9, 8.1], [1.9, 8.4], [2.3, 9.4], [m, 10.1]];
  for (let k = 0; k + 1 < profilo.length; k++) for (const [u0, h0, u1, h1] of [[profilo[k][0], profilo[k][1], profilo[k + 1][0], profilo[k + 1][1]], [L - profilo[k + 1][0], profilo[k + 1][1], L - profilo[k][0], profilo[k][1]]]) {
    M.stone.quad(fronte.at(u0, 7.2, 0.1), fronte.at(u1, 7.2, 0.1), fronte.at(u1, h1, 0.1), fronte.at(u0, h0, 0.1), NERA);
    M.stone.quad(fronte.at(u0, h0, -0.3), fronte.at(u1, h1, -0.3), fronte.at(u1, h1, 0.2), fronte.at(u0, h0, 0.2), SCURA);
  }
  for (const u of [0.45, L - 0.45]) { const q = fronte.at(u, 0, 0.1); lathe(M.stone, q[0], q[2], y + 7.25, [[0.2, 0], [0.42, 0.35], [0.3, 0.7], [0.05, 0.85]], SCURA, 8); }
  const cima = fronte.at(m, 0, 0);
  box(M.stone, cima[0], y + 10.05, cima[2], 0.8, 0.8, 0.4, SCURA, fronte.turn);
  [[A, B], [B, C], [C, D], [D, A]].forEach(([a, b]) => ostacolo(city, ...a, ...b));
  // il campaniletto: dado, cella con gli archetti, lanterna rotonda, cupolino e croce
  const cx = -828.2, cz = 232.6, giro = fianco.turn;
  box(M.stone, cx, y + H - 0.5, cz, 2.3, 4.6, 2.3, PIETRA, giro);
  box(M.stone, cx, y + H + 4.1, cz, 2.7, 0.25, 2.7, NERA, giro);
  const c = Math.cos(giro), t = Math.sin(giro);
  for (const [nx, nz] of [[c, t], [-c, -t], [-t, c], [t, -c]]) for (const d of [-0.45, 0.45]) {
    const q = [cx + nx * 1.17 - nz * d, cz + nz * 1.17 + nx * d];
    box(M.plain, q[0], y + H + 2.7, q[1], 0.45, 1, 0.06, BUIO, Math.atan2(nx, -nz));
  }
  lathe(M.stone, cx, cz, y + H + 4.35, [[0.95, 0], [0.9, 1.5], [1.12, 1.65]], PIETRA, 8);
  lathe(M.tiles, cx, cz, y + H + 6, [[1.15, 0], [0.7, 0.55], [0.08, 0.8]], COPPI, 8);
  box(M.plain, cx, y + H + 6.8, cz, 0.06, 0.9, 0.06, BUIO);
  box(M.plain, cx, y + H + 7.3, cz, 0.45, 0.06, 0.06, BUIO, giro);
  // il recinto curvo davanti alla facciata, con il muretto, la rete arrugginita e le due palme
  const arco = [[-830.6, 220.6], [-831.6, 218.4], [-834.3, 217.4], [-837.6, 218], [-841.2, 220.4], [-843.6, 223.6], [-838.4, 225.6]];
  for (let k = 0; k + 1 < arco.length; k++) {
    const f = parete(arco[k], arco[k + 1], city.height(...arco[k])), m2 = f.at(f.len / 2, 0, 0);
    f.quad(M.stone, 0, f.len, -0.5, 0.55, 0, rgb('#8f8d7f'));
    M.stone.quad(f.at(0, 0.55, -0.15), f.at(f.len, 0.55, -0.15), f.at(f.len, 0.55, 0.15), f.at(0, 0.55, 0.15), rgb('#9c9a8c'));
    for (let u = 0; u <= f.len + 0.01; u += f.len / Math.ceil(f.len / 0.28)) f.quad(M.plain, u - 0.012, u + 0.012, 0.55, 1.75, 0, RUGGINE);
    for (const h of [0.75, 1.15, 1.7]) f.quad(M.plain, 0, f.len, h, h + 0.05, 0.01, RUGGINE);
    ostacolo(city, ...arco[k], ...arco[k + 1]);
  }
  palma(city, M, -833.4, 219.8, 6.6);
  palma(city, M, -838.6, 221.4, 7.4);
  // la fascia chiara curva nel selciato, il lampione e la rastrelliera sul fianco
  const fascia = [[-827, 216], [-831, 214.6], [-836, 214.4], [-841, 216.6], [-846, 221]];
  for (let k = 0; k + 1 < fascia.length; k++) {
    const [a, b] = [fascia[k], fascia[k + 1]], q = (p, d) => [p[0], city.height(...p) + 0.08, p[1] + d];
    M.plain.quad(q(a, 0), q(a, 0.45), q(b, 0.45), q(b, 0), rgb('#c9c5bb'));
  }
  lampione(city, M, 184, -3.2);
  for (let k = 0; k < 2; k++) {
    const p = lungo(189 + k * 0.5, -3.5 - k * 0.1);
    bici(M, p.x, city.height(p.x, p.z), p.z, p.ux, p.uz, rgb(k ? '#2f3032' : '#a62f2a'));
  }
}

export function piazzaDuca(city, M) {
  pavimento(city, M);
  gradenigo(city, M);
  patriarchi(city, M);
  sanRocco(city, M);
  palazzo(city, M);
  angolo(city, M);
  for (const s of [30, 52, 74, 96, 118, 140, 162]) lampione(city, M, s, 5.1);
  for (const s of [41, 85, 129, 170]) lampione(city, M, s, -5.1);
  for (const s of [36, 45, 58, 67, 76, 91, 112, 135]) magnolia(city, M, s, -5.9);
  for (const s of [24, 101, 157]) magnolia(city, M, s, 5.9);
  for (const s of [84, 108, 148]) dehors(city, M, s);
  for (const s of [34, 48, 92, 124]) vasca(city, M, s, 4.9);
  const COLORI = ['#2d4a7a', '#7a2d2d', '#2f3032', '#c9c9c4', '#2f5c46'].map(rgb);
  for (let k = 0; k < 11; k++) {                        // le biciclette nella rastrelliera
    const p = lungo(48 + k * 0.62, -7);
    bici(M, p.x, city.height(p.x, p.z), p.z, p.uz, -p.ux, COLORI[k % 5]);
  }
  const [a, b] = [lungo(47.6, -6.6), lungo(54.6, -6.6)];
  ostacolo(city, a.x, a.z, b.x, b.z);
  for (const s of [40, 70, 116]) {                      // panchine in pietra
    const p = lungo(s, -5), y = city.height(p.x, p.z);
    for (const d of [-0.8, 0.8]) { const q = lungo(s + d, -5); box(M.stone, q.x, y, q.z, 0.25, 0.4, 0.5, PIETRA, p.turn); }
    box(M.stone, p.x, y + 0.4, p.z, 2.2, 0.14, 0.62, PIETRA, p.turn);
    const [c, e] = [lungo(s - 1, -5), lungo(s + 1, -5)];
    ostacolo(city, c.x, c.z, e.x, e.z);
  }
}
