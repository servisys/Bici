// Palmanova, la fortezza a stella: bastioni con il terrapieno dentro il fossato, le tre porte
// monumentali, Piazza Grande (stendardo, canaletto, statue, colonne, palme) e il Duomo Dogale.
// Contorni e fossato dai dati aperti; la piazza modellata guardando immagini, usate solo come riferimento.
import * as THREE from '../vendor/three.module.min.js';
import { box, lathe, rgb } from './geom.js';
import { sheet, shell, capanna, ringOf, centro, wallSeg } from './monumenti.js';

const P2 = (x, z) => new THREE.Vector2(x, z);
const BIANCO = '#f3f1ea', PIETRA = '#e6e0d1', OMBRA = '#3b3632', ERBA = '#6f8a45', MATTONE = '#a9765a', LEGNO = '#5c4330', TETTO = '#a5533a';

// il ciglio interno del fossato, rientrato di 13 m (calcolato dai dati)
const BASTIONI = [[560, 0], [493, 105], [486, 139], [503, 314], [500, 338], [480, 349], [331, 394], [299, 411], [259, 449], [167, 582], [37, 531], [0, 521], [-55, 520], [-72, 514], [-224, 554], [-247, 554], [-310, 427], [-345, 383], [-373, 360], [-539, 287], [-550, 268], [-514, 109], [-513, 54], [-597, -127], [-584, -145], [-444, -256], [-419, -304], [-413, -346], [-374, -479], [-354, -488], [-194, -480], [-157, -484], [-125, -500], [21, -606], [42, -601], [159, -490], [206, -462], [241, -454], [401, -445], [417, -431], [441, -255], [464, -207], [588, -83], [595, -63], [560, 0]];
const PORTE = [244, 734, 1852];          // Aquileia, Udine, Cividale
const DUOMO = 643;
const PIAZZA = [-5, 6];

export function palmanovaPrima(city) {
  city.prato = true;
  for (const i of [...PORTE, DUOMO]) city.buildings[i].skip = true;
  for (const i of [853, 1851, 1853]) city.buildings[i].skip = true;       // coperti dai modelli delle porte
  // in mezzo alla piazza i dati segnano dei piccoli volumi (casette provvisorie): si tolgono
  for (const b of city.buildings) {
    const w = b.box[2] - b.box[0], h = b.box[3] - b.box[1];
    if (w < 16 && h < 16 && Math.hypot((b.box[0] + b.box[2]) / 2 - PIAZZA[0], (b.box[1] + b.box[3]) / 2 - PIAZZA[1]) < 58) b.skip = true;
  }
  // le case attorno a Piazza Grande: rosse, gialle, ocra e qualcuna chiara
  const TINTE = ['#b4543f', '#e0b25a', '#cf8f4a', '#ead9b5', '#d9a45c', '#c97a5a', '#e8c878', '#efe6d2'];
  city.buildings.forEach((b, i) => {
    const x = (b.box[0] + b.box[2]) / 2, z = (b.box[1] + b.box[3]) / 2;
    if (Math.hypot(x - PIAZZA[0], z - PIAZZA[1]) < 140) b.tinta = TINTE[(i * 5) % TINTE.length];
  });
}

const strade = city => city.roads.flatMap(r => {
  const out = [];
  for (let i = 0; i + 3 < r.pts.length; i += 2) out.push([r.pts[i], r.pts[i + 1], r.pts[i + 2], r.pts[i + 3], r.w, r.type]);
  return out;
});
const vicina = (lista, x, z, margine) => lista.some(([ax, az, bx, bz, w]) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t) < w / 2 + margine;
});

// terrapieno: scarpa in mattoni verso il fossato, spalto erboso, pendio dolce verso la città
function bastioni(city, M, tutte) {
  const erba = rgb(ERBA), mattone = rgb(MATTONE), cordolo = rgb(PIETRA);
  const n = BASTIONI.length - 1;
  // la direzione "fuori" in ogni vertice, media dei due lati: i tratti si chiudono senza fessure
  const fuori = BASTIONI.slice(0, n).map((p, i) => {
    const a = BASTIONI[(i + n - 1) % n], b = BASTIONI[i + 1];
    const d = P2(b[0] - a[0], b[1] - a[1]).normalize(), o = P2(d.y, -d.x);
    return o.dot(P2(p[0], p[1])) < 0 ? o.negate() : o;
  });
  for (let i = 0; i < n; i++) {
    const [ax, az] = BASTIONI[i], [bx, bz] = BASTIONI[i + 1], len = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(len / 6));
    const punto = t => {
      const o = fuori[i].clone().lerp(fuori[(i + 1) % n], t).normalize();
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, o };
    };
    for (let k = 0; k < m; k++) {
      const a = punto(k / m), b = punto((k + 1) / m), c = punto((k + 0.5) / m);
      // dove passa una strada il bastione si apre
      if ([-14, -7, 0, 5].some(d => vicina(tutte, c.x + c.o.x * d, c.z + c.o.y * d, 3.5))) continue;
      const V = (p, d, h) => { const x = p.x + p.o.x * d, z = p.z + p.o.y * d; return [x, city.height(x, z) + h, z]; };
      const fascia = (mesh, d0, h0, d1, h1, col) => mesh.quad(V(a, d0, h0), V(b, d0, h0), V(b, d1, h1), V(a, d1, h1), col);
      fascia(M.brick, 5, -2, 2.5, 6, mattone);
      fascia(M.stone, 2.5, 6, 2.2, 6.4, cordolo);
      fascia(M.plain, 2.2, 6.4, -4, 6.4, erba);
      fascia(M.plain, -4, 6.4, -14, -0.3, erba);
      for (const p of [a, b]) {                    // testate
        M.brick.quad(V(p, 5, -2), V(p, 2.5, 6), V(p, -4, 6.4), V(p, -14, -0.3), mattone);
      }
      wallSeg(city, P2(a.x + a.o.x * 5, a.z + a.o.y * 5), P2(b.x + b.o.x * 5, b.z + b.o.y * 5));
      wallSeg(city, P2(a.x - a.o.x * 11, a.z - a.o.y * 11), P2(b.x - b.o.x * 11, b.z - b.o.y * 11));
    }
  }
}

// le tre porte monumentali: facciata in pietra con il fornice ad arco, ali in mattoni ai lati;
// ognuna col suo coronamento (torrette e obelischi a Udine, volute ad Aquileia, colonne a Cividale)
const TIPO = { 734: 'udine', 244: 'aquileia', 1852: 'cividale' };

function torretta(M, x, y, z) {
  lathe(M.stone, x, z, y, [[1.35, 0], [1.35, 2.6], [1.65, 2.8], [1.65, 3]], rgb(PIETRA), 8, Math.PI / 8);
  lathe(M.tiles, x, z, y + 3, [[1.6, 0], [0.9, 0.9], [0.1, 1.5]], rgb(TETTO), 8, Math.PI / 8);
  lathe(M.stone, x, z, y + 4.5, [[0.12, 0], [0.25, 0.3], [0.02, 0.6]], rgb(PIETRA), 6);
  lathe(M.plain, x, z, y + 1, [[1.37, 0], [1.37, 0.8]], rgb('#8d877a'), 8, Math.PI / 8);       // feritoie
}

function porta(city, M, i, tutte) {
  const ring = ringOf(city, i), c = centro(ring), tipo = TIPO[i];
  // il verso di passaggio è quello della strada che attraversa la porta
  let via, d = 1e9;
  for (const [ax, az, bx, bz, , type] of tutte) {
    if (type > 4) continue;
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((c.x - ax) * dx + (c.y - az) * dz) / (dx * dx + dz * dz || 1)));
    const q = Math.hypot(c.x - ax - dx * t, c.y - az - dz * t);
    if (q < d) { d = q; via = { e: P2(dx, dz).normalize(), p: P2(ax + dx * t, az + dz * t) }; }
  }
  const e = via.e, s = P2(-e.y, e.x), o = d < 30 ? via.p : c;
  const y = city.height(o.x, o.y), turn = Math.atan2(e.y, e.x), LUCE = 3.6, IMPOSTA = 3.8, LARGO = 11, FONDO = 6, ALTO = 9.4;
  const V = (u, v) => P2(o.x + e.x * u + s.x * v, o.y + e.y * u + s.y * v);
  const pietra = tipo === 'cividale' ? '#cfccc3' : PIETRA;
  for (const k of [-1, 1]) {
    const m = V(0, k * (LUCE + LARGO) / 2);
    box(M.stone, m.x, y - 2, m.y, FONDO * 2, ALTO + 2, LARGO - LUCE, rgb(pietra), turn);
    const q = [V(-FONDO, k * LUCE), V(FONDO, k * LUCE), V(FONDO, k * LARGO), V(-FONDO, k * LARGO)];
    q.forEach((p, j) => wallSeg(city, p, q[(j + 1) % 4]));
    // le ali in mattoni, che scendono verso i bastioni
    const a = V(0, k * LARGO), b = V(0, k * (LARGO + 16));
    for (const lato of [-1.2, 1.2]) {
      const A = P2(a.x + e.x * lato, a.y + e.y * lato), B = P2(b.x + e.x * lato, b.y + e.y * lato), yb = city.height(B.x, B.y);
      M.brick.quad([A.x, y - 1, A.y], [B.x, yb - 1, B.y], [B.x, yb + 4, B.y], [A.x, y + 8, A.y], rgb(MATTONE));
    }
    M.plain.quad([a.x - e.x * 1.2, y + 8, a.y - e.y * 1.2], [b.x - e.x * 1.2, city.height(b.x, b.y) + 4, b.y - e.y * 1.2],
      [b.x + e.x * 1.2, city.height(b.x, b.y) + 4, b.y + e.y * 1.2], [a.x + e.x * 1.2, y + 8, a.y + e.y * 1.2], rgb(ERBA));
    wallSeg(city, a, b);
  }
  box(M.stone, o.x, y + IMPOSTA + LUCE, o.y, FONDO * 2, ALTO - IMPOSTA - LUCE, LUCE * 2, rgb(pietra), turn);   // sopra il fornice
  box(M.stone, o.x, y + ALTO, o.y, FONDO * 2 + 0.7, 0.7, LARGO * 2 + 0.7, rgb('#cfc8b6'), turn);               // cornicione
  for (const k of [-1, 1]) {                                                                                   // le due facciate
    const f = sheet(M, V(k * (FONDO + 0.02), k * LARGO), V(k * (FONDO + 0.02), -k * LARGO)), L = f.len, C = L / 2;
    for (let j = 0; j < 12; j++) {                            // pennacchi fra l'arco e il cornicione
      const a = Math.PI * j / 12, b = Math.PI * (j + 1) / 12, P = t => [C + Math.cos(t) * LUCE, y + IMPOSTA + Math.sin(t) * LUCE];
      const [ax, ay] = P(a), [bx, by] = P(b), su = y + ALTO;
      f.tri(M.stone, [ax, ay], [ax, su], [bx, su], 0.01, pietra); f.tri(M.stone, [ax, ay], [bx, su], [bx, by], 0.01, pietra);
      // conci dell'arco, a raggiera
      if (j % 2) f.tri(M.plain, [ax, ay], [C + Math.cos(a) * (LUCE + 1.1), y + IMPOSTA + Math.sin(a) * (LUCE + 1.1)],
        [C + Math.cos(b) * (LUCE + 1.1), y + IMPOSTA + Math.sin(b) * (LUCE + 1.1)], 0.08, '#bdb7a9'),
        f.tri(M.plain, [ax, ay], [C + Math.cos(b) * (LUCE + 1.1), y + IMPOSTA + Math.sin(b) * (LUCE + 1.1)], [bx, by], 0.08, '#bdb7a9');
    }
    for (let h = 0.8; h < (tipo === 'aquileia' ? 2 : 6.6); h += 0.8)        // bugnato
      for (const [u0, u1] of [[0, C - LUCE - 0.2], [C + LUCE + 0.2, L]]) f.quad(M.plain, u0, u1, y + h, y + h + 0.09, 0.05, '#a39d90');
    const colonne = tipo === 'aquileia' ? [] : [C - LUCE - 1.6, C - LUCE - 3.8, C + LUCE + 1.6, C + LUCE + 3.8];
    for (const u of tipo === 'udine' ? [colonne[0], colonne[2]] : colonne) {
      const [x, , z] = f.at(u, 0, 0.55);
      box(M.stone, x, y, z, 1.25, 2.2, 1.25, rgb('#b9b4a8'), turn);
      lathe(M.stone, x, z, y + 2.2, [[0.55, 0], [0.45, 6], [0.65, 6.3], [0.65, 6.6]], rgb('#efece3'), 10);
    }
    if (tipo === 'aquileia') {
      for (const du of [-LUCE - 0.7, LUCE + 0.7, -LUCE - 3.6, LUCE + 3.6, -LARGO + 0.6, LARGO - 0.6]) f.quad(M.stone, C + du - 0.4, C + du + 0.4, y, y + ALTO - 0.8, 0.25, '#d3ccbb');
      for (const du of [-LUCE - 2.2, LUCE + 2.2]) f.quad(M.plain, C + du - 0.7, C + du + 0.7, y, y + 2.6, 0.1, OMBRA);
      const t = y + ALTO + 0.7;                               // il timpano a volute
      f.quad(M.stone, C - 4, C + 4, t, t + 3, 0.02, PIETRA);
      for (const k2 of [-1, 1]) {
        f.tri(M.stone, [C + k2 * 4, t], [C + k2 * 9, t], [C + k2 * 4, t + 2.8], 0.02, PIETRA);
        f.disc(C + k2 * 8.3, t + 1, 1.1, 0.06, '#d3ccbb'); f.disc(C + k2 * 8.3, t + 1, 0.45, 0.09, '#a39d90');
        f.disc(C + k2 * 3.6, t + 3.2, 0.9, 0.06, '#d3ccbb'); f.disc(C + k2 * 3.6, t + 3.2, 0.35, 0.09, '#a39d90');
      }
      f.quad(M.stone, C - 2, C + 2, t + 3, t + 5.2, 0.03, PIETRA);
      f.quad(M.stone, C - 2.4, C + 2.4, t + 5.2, t + 5.7, 0.2, '#cfc8b6');
      f.quad(M.plain, C - 0.5, C + 0.5, t + 3.4, t + 4.6, 0.12, OMBRA);
    } else {
      f.quad(M.stone, C - 5, C + 5, y + ALTO - 1.6, y + ALTO - 0.2, 0.2, '#e9e5d8');   // l'iscrizione
      for (const h of [y + ALTO - 1.1, y + ALTO - 0.7]) f.quad(M.plain, C - 4.4, C + 4.4, h, h + 0.13, 0.24, '#8a8477');
      for (let du = -LARGO + 2.4; du <= LARGO - 2.4; du += 0.7) f.quad(M.stone, C + du - 0.12, C + du + 0.12, y + ALTO + 0.7, y + ALTO + 1.6, 0.05, PIETRA);
      f.quad(M.stone, C - LARGO + 2, C + LARGO - 2, y + ALTO + 1.6, y + ALTO + 1.85, 0.08, PIETRA);
      if (tipo === 'udine') for (const du of [-4.5, 4.5]) {                               // i due obelischi
        const [x, , z] = f.at(C + du, 0, -0.4);
        box(M.stone, x, y + ALTO + 0.7, z, 1, 1.4, 1, rgb(PIETRA), turn);
        lathe(M.stone, x, z, y + ALTO + 2.1, [[0.42, 0], [0.06, 3.6]], rgb(PIETRA), 4, turn);
      }
    }
  }
  if (tipo !== 'aquileia') for (const k of [-1, 1]) { const p = V(0, k * (LARGO - 1.6)); torretta(M, p.x, y + ALTO + 0.7, p.y); }
}

// il Duomo Dogale: facciata bianca a due ordini, nicchie con statue, timpano; a sinistra il campanile basso
function duomo(city, M) {
  const { ring, y } = shell(city, M, M.plain, DUOMO, 13, BIANCO);
  const fondo = Math.max(...ring.map(p => p.y)), sx = -32.9, dx = -7.5, LESENA = '#cdc6b5';
  capanna(M, M.plain, P2((sx + dx) / 2, fondo - 0.5), P2(0, -1), 46, 10, y, 14, 19, BIANCO, TETTO);
  const f = sheet(M, P2(sx, fondo + 0.15), P2(dx, fondo + 0.15)), L = f.len, C = L / 2;
  f.quad(M.plain, 0, L, y - 1, y + 17, 0, BIANCO);
  for (const u of [0.7, 6.3, 8.6, L - 8.6, L - 6.3, L - 0.7]) {
    f.quad(M.plain, u - 0.45, u + 0.45, y + 0.6, y + 8.2, 0.3, LESENA);
    f.quad(M.plain, u - 0.4, u + 0.4, y + 9.6, y + 16, 0.3, LESENA);
  }
  for (const h of [8.2, 16]) f.quad(M.plain, 0, L, y + h, y + h + 1, 0.45, LESENA);
  f.tri(M.plain, [0, y + 17], [L, y + 17], [C, y + 22.5], 0.02, BIANCO);
  for (const [a, b] of [[0, C], [C, L]]) {
    const hy = u => y + 17 + (1 - Math.abs(u - C) / C) * 5.5;
    f.tri(M.plain, [a, hy(a)], [b, hy(b)], [b, hy(b) + 0.5], 0.4, LESENA);
    f.tri(M.plain, [a, hy(a)], [b, hy(b) + 0.5], [a, hy(a) + 0.5], 0.4, LESENA);
  }
  f.disc(C, y + 19, 1.35, 0.1, LESENA); f.disc(C, y + 19, 0.95, 0.14, OMBRA);
  // portale ad arco e porte laterali col loro timpano
  f.quad(M.plain, C - 2.4, C + 2.4, y, y + 5.6, 0.2, LESENA);
  f.arch(C, y, 1.5, 3.6, 0.3, LEGNO);
  for (const u of [3.5, L - 3.5]) {
    f.quad(M.plain, u - 0.95, u + 0.95, y, y + 3.6, 0.25, LEGNO);
    f.tri(M.plain, [u - 1.7, y + 4.1], [u + 1.7, y + 4.1], [u, y + 5.3], 0.3, LESENA);
  }
  for (const u of [3.5, C, L - 3.5]) {                        // nicchie con le statue
    f.arch(u, y + 10.4, 1.05, 2.8, 0.1, '#a9a293');
    const [x, h, z] = f.at(u, y + 10.4, 0.45);
    lathe(M.plain, x, z, h, [[0.45, 0], [0.3, 1.6], [0.42, 2.3], [0.14, 2.6], [0.24, 2.85], [0.02, 3.15]], rgb('#f1ede2'), 8);
  }
  const [cx, , cz] = f.at(C, 0, 0);
  box(M.plain, cx, y + 22.5, cz, 0.16, 2, 0.16, rgb(OMBRA)); box(M.plain, cx, y + 23.6, cz, 0.9, 0.14, 0.14, rgb(OMBRA));
  // campanile, con l'orologio verso la piazza
  const x = sx - 3.2, z = fondo - 3.4, q = [[-3, -3], [-3, 3], [3, 3], [3, -3]].map(([a, b]) => P2(x + a, z + b));
  box(M.plain, x, y - 2, z, 6, 23, 6, rgb(BIANCO));
  box(M.plain, x, y + 21, z, 6.5, 0.5, 6.5, rgb(LESENA));
  box(M.plain, x, y + 21.5, z, 5, 4.6, 5, rgb(BIANCO));
  box(M.plain, x, y + 26.1, z, 5.6, 0.4, 5.6, rgb(LESENA));
  lathe(M.tiles, x, z, y + 26.5, [[3.9, 0], [0.05, 2.6]], rgb(TETTO), 4, Math.PI / 4);
  for (const k of [-1, 1]) {
    const c = sheet(M, P2(x - 2.5 * k, z + 2.52 * k), P2(x + 2.5 * k, z + 2.52 * k));
    for (const u of [1.5, 3.5]) c.arch(u, y + 22.3, 0.6, 2, 0.05, OMBRA);
  }
  const o = sheet(M, P2(x - 3, z + 3.02), P2(x + 3, z + 3.02));
  o.disc(3, y + 14.5, 1.5, 0.05, LESENA); o.disc(3, y + 14.5, 1.2, 0.08, '#2c2a28');
  o.quad(M.plain, 2.93, 3.07, y + 14.5, y + 15.5, 0.12, '#e8e2cc'); o.quad(M.plain, 3, 3.7, y + 14.45, y + 14.57, 0.12, '#e8e2cc');
  q.forEach((p, i) => wallSeg(city, p, q[(i + 1) % 4]));
}

// una statua sul suo piedistallo
function statua(city, M, x, z) {
  const y = city.height(x, z);
  box(M.stone, x, y, z, 1.9, 0.35, 1.9, rgb('#bdb6a6'));
  box(M.stone, x, y + 0.35, z, 1.3, 0.4, 1.3, rgb(PIETRA));
  box(M.stone, x, y + 0.75, z, 0.95, 1.5, 0.95, rgb(PIETRA));
  box(M.stone, x, y + 2.25, z, 1.25, 0.25, 1.25, rgb(PIETRA));
  lathe(M.stone, x, z, y + 2.5, [[0.42, 0], [0.26, 1], [0.38, 1.6], [0.13, 1.85], [0.21, 2.1], [0.02, 2.35]], rgb('#efebdf'), 8);
  quadrato(city, x, z, 0.8);
}
const quadrato = (city, x, z, r) => {
  const q = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([a, b]) => P2(x + a, z + b));
  q.forEach((p, i) => wallSeg(city, p, q[(i + 1) % 4]));
};

// colonna con figura alata, all'ingresso della piazza
function colonna(city, M, x, z) {
  const y = city.height(x, z), oro = rgb('#4d4a3e');
  box(M.stone, x, y, z, 2.2, 0.4, 2.2, rgb('#bdb6a6'));
  box(M.stone, x, y + 0.4, z, 1.5, 2, 1.5, rgb(PIETRA));
  lathe(M.stone, x, z, y + 2.4, [[0.62, 0], [0.5, 0.4], [0.42, 6.6], [0.7, 7], [0.7, 7.3]], rgb('#c9c3b4'), 12);
  lathe(M.plain, x, z, y + 9.7, [[0.3, 0], [0.18, 0.9], [0.28, 1.3], [0.1, 1.5], [0.16, 1.75], [0.02, 1.95]], oro, 8);
  for (const k of [-1, 1]) M.plain.tri([x, y + 10.8, z], [x + k * 1.5, y + 11.9, z], [x + k * 0.6, y + 10.4, z], oro);
  quadrato(city, x, z, 0.9);
}

function palma(city, M, x, z) {
  const y = city.height(x, z), verde = rgb('#4e6b32');
  lathe(M.plain, x, z, y, [[0.32, 0], [0.22, 7.5]], rgb('#6e5a41'), 8);
  for (let k = 0; k < 11; k++) {
    const a = k / 11 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), giu = k % 2 ? 0.9 : -0.3;
    M.plain.tri([x, y + 7.5, z], [x + c * 1.6 - s * 0.7, y + 8.3, z + s * 1.6 + c * 0.7], [x + c * 2.8, y + 7.6 - giu, z + s * 2.8], verde);
    M.plain.tri([x, y + 7.5, z], [x + c * 2.8, y + 7.6 - giu, z + s * 2.8], [x + c * 1.6 + s * 0.7, y + 8.3, z + s * 1.6 - c * 0.7], verde);
  }
  quadrato(city, x, z, 0.35);
}

// il canaletto attorno all'esagono, con le balaustre bianche e i paracarri; aperto a metà di ogni lato
const ESAGONO = [[28, -46], [-33, -48], [-64, 3], [-40, 57], [23, 60], [54, 8]];
function canaletto(city, M, tutte) {
  const acqua = rgb('#4a6d70'), bianco = rgb('#eeeae0'), selciato = rgb('#9b948a');
  ESAGONO.forEach(([ax, az], i) => {
    const [bx, bz] = ESAGONO[(i + 1) % 6], len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
    let nx = -uz, nz = ux;
    if (nx * (PIAZZA[0] - ax) + nz * (PIAZZA[1] - az) < 0) { nx = -nx; nz = -nz; }        // verso il centro
    for (const [da, a] of [[1.5, len / 2 - 6], [len / 2 + 6, len - 1.5]]) {
      const P = (d, o, h) => { const x = ax + ux * d + nx * o, z = az + uz * d + nz * o; return [x, city.height(x, z) + h, z]; };
      const m = Math.ceil((a - da) / 4);
      for (let k = 0; k < m; k++) {
        const d0 = da + (a - da) * k / m, d1 = da + (a - da) * (k + 1) / m;
        M.plain.quad(P(d0, 0.2, 0.06), P(d1, 0.2, 0.06), P(d1, 1.7, 0.06), P(d0, 1.7, 0.06), acqua);
        for (const o of [0, 1.7]) {
          M.stone.quad(P(d0, o, 0.55), P(d1, o, 0.55), P(d1, o + 0.2, 0.55), P(d0, o + 0.2, 0.55), bianco);
          M.stone.quad(P(d0, o + 0.1, 0.4), P(d1, o + 0.1, 0.4), P(d1, o + 0.1, 0.55), P(d0, o + 0.1, 0.55), bianco);
          for (let p = 0; p < 4; p++) { const [x, h, z] = P(d0 + (d1 - d0) * p / 4, o + 0.1, 0); box(M.stone, x, h, z, 0.14, 0.45, 0.14, bianco); }
        }
        const [x, h, z] = P(d0, -2.2, 0);
        box(M.stone, x, h, z, 0.5, 0.55, 0.5, selciato);
      }
      for (const o of [-0.1, 1.9]) {
        const A = P(da, o, 0), B = P(a, o, 0);
        wallSeg(city, P2(A[0], A[2]), P2(B[0], B[2]));
      }
    }
    const x = ax + (PIAZZA[0] - ax) * 0.1, z = az + (PIAZZA[1] - az) * 0.1;
    palma(city, M, x, z);
  });
}

// il basamento dello stendardo, con le nicchie, su gradini esagonali
function stendardo(city, M) {
  const [x, z] = PIAZZA, y = city.height(x, z), pietra = rgb(PIETRA);
  lathe(M.stone, x, z, y, [[5.2, 0], [5.2, 0.3], [4, 0.3], [4, 0.6], [2.6, 0.6], [2.6, 1], [0.1, 1]], rgb('#cdc7b8'), 6);
  lathe(M.stone, x, z, y + 1, [[2.1, 0], [2.1, 1], [1.75, 1.15], [1.75, 4], [2.2, 4.25], [2.2, 4.6], [0.1, 4.7]], pietra, 8, Math.PI / 8);
  for (let k = 0; k < 4; k++) {                               // le nicchie
    const a = k * Math.PI / 2, r = 1.75 * Math.cos(Math.PI / 8) + 0.03;
    const f = sheet(M, P2(x + Math.cos(a) * r + Math.sin(a) * 0.6, z + Math.sin(a) * r - Math.cos(a) * 0.6), P2(x + Math.cos(a) * r - Math.sin(a) * 0.6, z + Math.sin(a) * r + Math.cos(a) * 0.6));
    f.arch(0.6, y + 2.5, 0.42, 1.2, 0.02, '#8f897b'); f.arch(0.6, y + 2.5, 0.42, 1.2, -0.02, '#8f897b');
  }
  lathe(M.plain, x, z, y + 5.6, [[0.34, 0], [0.16, 28], [0.3, 28.3], [0.02, 29]], rgb('#8e3f2c'), 10);
  [['#2f8a4c', 0], ['#f2f0ea', 1], ['#c0392f', 2]].forEach(([c, k]) => {
    const u = 0.2 + k * 1.2;
    M.plain.quad([x + u, y + 30.4, z], [x + u + 1.2, y + 30.2, z], [x + u + 1.2, y + 32.7, z], [x + u, y + 32.9, z], rgb(c));
  });
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * Math.PI * 2, b = (k + 1) / 6 * Math.PI * 2;
    wallSeg(city, P2(x + Math.cos(a) * 3, z + Math.sin(a) * 3), P2(x + Math.cos(b) * 3, z + Math.sin(b) * 3));
  }
}

export function palmanova(city, M) {
  const tutte = strade(city);
  bastioni(city, M, tutte);
  for (const i of PORTE) porta(city, M, i, tutte);
  duomo(city, M);
  stendardo(city, M);
  canaletto(city, M, tutte);
  // le statue dei provveditori, sull'anello esterno, lontane dalle strade
  for (let k = 0; k < 18; k++) {
    const a = (k + 0.5) / 18 * Math.PI * 2, px = PIAZZA[0] + Math.cos(a) * 68, pz = PIAZZA[1] + Math.sin(a) * 68;
    if (!vicina(tutte, px, pz, 1.5)) statua(city, M, px, pz);
  }
  for (const x of [-22, 4]) colonna(city, M, x, 72);
}
