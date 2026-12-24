// Ariis, borgo di Rivignano Teor accanto a Talmassons: Villa Ottelio Savorgnan,
// le barchesse, la chiesa, l'oratorio e il fiume Stella. Volumi e posizioni da
// vedute aeree: mancano le facciate viste da terra, i prospetti restano semplici.
import * as THREE from '../vendor/three.module.min.js';
import { box, lathe, roof, rgb, oriented } from './geom.js';
import { sheet, sides, wallSeg, terrenoFine } from './monumenti.js';

const P2 = (x, z) => new THREE.Vector2(x, z);
const PIETRA = '#ddd7c8', COPPI = '#a85b3f', SCURO = '#35302c', LEGNO = '#5c4330';
const punti = a => oriented(a.flat(), false);

// il corso dello Stella attorno alla villa, dai dati della mappa
const STELLA = [[-2559, 6388], [-2541, 6374], [-2521, 6346], [-2508, 6334], [-2495, 6330], [-2482, 6338], [-2480, 6363], [-2485, 6408], [-2478, 6431], [-2462, 6457], [-2435, 6490]];
const VILLA = [[-2455, 6311], [-2435, 6345], [-2426, 6340], [-2443, 6308], [-2449, 6302], [-2458, 6304]];
const ALA = [[-2449, 6302], [-2443, 6308], [-2421, 6295], [-2425, 6288], [-2441, 6298]];
const BARCHESSE = [[-2365, 6276], [-2368, 6264], [-2394, 6270], [-2397, 6271], [-2388, 6313], [-2371, 6310], [-2367, 6332], [-2352, 6329], [-2357, 6306], [-2361, 6291], [-2385, 6296], [-2373, 6293], [-2375, 6283]];
const ROVINA = [[-2367, 6332], [-2352, 6329], [-2348, 6350], [-2363, 6353]];
const ALBERI = [-2402, 6312];
// il fronte della villa sul fiume: A a nord-ovest, B a sud-est; D lungo la facciata, N verso l'acqua
const A = P2(-2455, 6311), B = P2(-2435, 6345), LUNGO = A.distanceTo(B), D = B.clone().sub(A).normalize(), N = P2(-D.y, D.x);
const VILLA_PT = (u, n) => [A.x + D.x * u + N.x * n, A.y + D.y * u + N.y * n];
const PONTILE = VILLA_PT(18.6, 50.6);
// lo specchio d'acqua fra il muro della villa e il pontile: [u, distanza dalla facciata]
const inAlveo = (x, z, orlo = 0) => {
  const u = (x - A.x) * D.x + (z - A.y) * D.y, n = (x - A.x) * N.x + (z - A.y) * N.y;
  return u > -8 - orlo && u < 45 + orlo && n > 24 - orlo && n < 50.5 + orlo;
};
const nelFiume = (x, z, semi = 10) => inAlveo(x, z) || STELLA.slice(1).some((b, i) => {
  const [ax, az] = STELLA[i], dx = b[0] - ax, dz = b[1] - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t) < semi;
});

// il terreno attorno alla villa è tutto a una quota, col letto del fiume poco più basso
function spianaRiva(city) {
  const passo = 2.5, x0 = -2550, z0 = 6275, nx = 61, nz = 75, riva = city.ground(-2444, 6326), q = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) q.push(nelFiume(x0 + i * passo, z0 + j * passo) ? riva - 0.45 : riva);
  terrenoFine(city, { x0, z0, nx, nz, passo, q });
  // il corso disegnato come canale qui lascia il posto allo specchio d'acqua
  const dentro = (x, z) => x > -2566 && x < -2428 && z > 6300 && z < 6496;
  city.waterways = city.waterways.flatMap(w => {
    const tratti = [[]];
    for (let i = 0; i < w.pts.length; i += 2) {
      if (dentro(w.pts[i], w.pts[i + 1])) { if (tratti.at(-1).length) tratti.push([]); } else tratti.at(-1).push(w.pts[i], w.pts[i + 1]);
    }
    return tratti.filter(t => t.length >= 4).map(t => {
      const x = t.filter((_, i) => !(i % 2)), z = t.filter((_, i) => i % 2);
      return { ...w, pts: t, box: [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)] };
    });
  });
}

const nastro = (pts, semi) => pts.slice(1).map((b, i) => {
  const a = P2(...pts[i]), c = P2(...b), d = c.clone().sub(a).normalize(), n = P2(-d.y, d.x).multiplyScalar(semi);
  a.addScaledVector(d, -semi * 0.5); c.addScaledVector(d, semi * 0.5);
  return [a.clone().add(n), c.clone().add(n), c.clone().sub(n), a.clone().sub(n)];
});
const area = (city, kind, anello) => {
  const x = anello.map(p => p[0]), z = anello.map(p => p[1]);
  city.areas.push({ kind, rings: [anello.flat()], box: [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)] });
};

export function ariisPrima(city) {
  spianaRiva(city);
  city.acqua = '#4a685c';                 // il verde dello Stella, come nella foto aerea
  area(city, 'water', [VILLA_PT(-8, 24), VILLA_PT(45, 24), VILLA_PT(45, 50.5), VILLA_PT(-8, 50.5)]);
  city.areas.at(-1).own = true;
  for (const q of nastro(STELLA, 10)) { area(city, 'water', q.map(p => [p.x, p.y])); city.areas.at(-1).own = true; }
  area(city, 'paved', [[-2444, 6286], [-2416, 6270], [-2402, 6288], [-2414, 6302], [-2432, 6296]]);
  const alberi = [];
  // il gruppo tondo di alberi alti in mezzo al prato
  for (let i = 0; i < 9; i++) alberi.push(ALBERI[0] + Math.cos(i / 9 * Math.PI * 2) * 8, ALBERI[1] + Math.sin(i / 9 * Math.PI * 2) * 8);
  for (let i = 0; i < 4; i++) alberi.push(ALBERI[0] + Math.cos(i * 1.6) * 3.5, ALBERI[1] + Math.sin(i * 1.6) * 3.5);
  // il bosco lungo il fiume, a ovest e a sud della villa
  const distanza = (pts, x, z) => Math.min(...pts.slice(1).map((b, i) => {
    const [ax, az] = pts[i], dx = b[0] - ax, dz = b[1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - ax - dx * t, z - az - dz * t);
  }));
  const vie = city.roads.filter(r => r.box[0] < -2400 && r.box[2] > -2640 && r.box[1] < 6520 && r.box[3] > 6220)
    .map(r => Array.from({ length: r.pts.length / 2 }, (_, i) => [r.pts[2 * i], r.pts[2 * i + 1]]));
  for (let i = 0; i < 26; i++) for (let j = 0; j < 36; j++) {
    const x = -2620 + i * 6.5 + Math.sin(i * 7.1 + j * 3.3) * 2.5, z = 6230 + j * 7.5 + Math.cos(i * 2.9 + j * 8.7) * 3;
    const d = distanza(STELLA, x, z);
    if (d < 13 || inAlveo(x, z, 3) || d > 70 || (x > -2476 && z < 6350) || (x > -2466 && z >= 6350)) continue;
    if (vie.some(v => distanza(v, x, z) < 5)) continue;
    if (distanza([[-2497, 6358], [-2445, 6328]], x, z) < 19) continue;       // la vista dalla riva
    alberi.push(x, z);
  }
  city.trees = [...city.trees, ...alberi];
}

// muri, finestre con la cornice chiara e tetto in coppi a padiglione
function casa(city, M, anello, h, muro, { piani = [1, 4.2], passo = 3.4, archi = null, tetto = true } = {}) {
  const ring = punti(anello), cx = ring.reduce((s, p) => s + p.x, 0) / ring.length, cz = ring.reduce((s, p) => s + p.y, 0) / ring.length;
  const y = city.height(cx, cz);
  for (const [a, b] of sides(ring)) {
    const f = sheet(M, a, b);
    if (f.len < 0.05) continue;
    f.quad(M.plain, 0, f.len, y - 1.5, y + h, 0, muro);
    wallSeg(city, a, b);
    if (f.len < 3.5) continue;
    const n = Math.max(1, Math.floor(f.len / passo));
    for (let j = 0; j < n; j++) {
      const u = (j + 0.5) * f.len / n;
      // portico ad archi solo sul lato richiesto
      const portico = archi && archi(a, b);
      if (portico) { f.arch(u, y, f.len / n * 0.36, 2.2, 0.07, PIETRA); f.arch(u, y, f.len / n * 0.28, 2.2, 0.11, '#3b352f'); }
      for (const q of piani) {
        if (portico && q < 3) continue;
        f.quad(M.stone, u - 0.68, u + 0.68, y + q - 0.18, y + q + 1.75, 0.05, PIETRA);
        f.quad(M.plain, u - 0.48, u + 0.48, y + q, y + q + 1.58, 0.1, SCURO);
        f.quad(M.plain, u - 0.04, u + 0.04, y + q, y + q + 1.58, 0.12, PIETRA);
      }
    }
    if (tetto) f.quad(M.stone, 0, f.len, y + h - 0.35, y + h, 0.14, PIETRA);
  }
  if (tetto) roof(M.tiles, M.plain, ring, [], y + h, rgb(COPPI), { depth: 4.5, slope: 0.42, eave: 0.6 });
  return y;
}

export function ariis(city, M, scene) {
  villa(city, M);
  barchesse(city, M);
  riva(city, M, scene);
  cinta(city, M, scene);

  // l'oratorio, lungo e col tetto rosso
  casa(city, M, [[-2365, 6357], [-2359, 6401], [-2350, 6400], [-2354, 6368], [-2347, 6367], [-2347, 6355]], 6, '#e2d9c4', { piani: [1, 3.6] });

  // la chiesa di San Giacomo: navata chiara, volumi bassi e il campanile a torretta
  const BIANCO = '#ece7da';
  const yc = casa(city, M, [[-2386, 6366], [-2394, 6368], [-2384, 6393], [-2376, 6390], [-2374, 6387], [-2382, 6370]], 8, BIANCO, { piani: [3.6], passo: 6 });
  casa(city, M, [[-2382, 6372], [-2378, 6376], [-2374, 6382], [-2378, 6388], [-2383, 6378]], 4.6, BIANCO, { piani: [1.2], passo: 4 });
  const nord = sheet(M, P2(-2386, 6366).add(P2(-0.4, -0.2)), P2(-2394, 6368).add(P2(-0.2, -0.45)));
  nord.arch(nord.len / 2, yc, 1.05, 2.5, 0.2, PIETRA); nord.arch(nord.len / 2, yc, 0.82, 2.4, 0.24, LEGNO);
  nord.disc(nord.len / 2, yc + 5.6, 0.8, 0.2, PIETRA); nord.disc(nord.len / 2, yc + 5.6, 0.55, 0.24, SCURO);
  const t = P2(-2385.5, 6369), turn = Math.atan2(2, -8);
  box(M.plain, t.x, yc + 7, t.y, 2.8, 7.6, 2.8, rgb(BIANCO), turn);
  box(M.stone, t.x, yc + 10.6, t.y, 3.2, 0.3, 3.2, rgb(PIETRA), turn);
  box(M.stone, t.x, yc + 14.5, t.y, 3.3, 0.35, 3.3, rgb(PIETRA), turn);
  const angoli = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([i, j]) => {
    const c = Math.cos(turn), s = Math.sin(turn);
    return P2(t.x + (i * c - j * s) * 1.4, t.y + (i * s + j * c) * 1.4);
  });
  for (const [p, q] of sides(angoli)) {
    const f = sheet(M, p, q);
    for (const u of [0.95, 1.85]) f.arch(u, yc + 11.6, 0.33, 1.6, 0.06, SCURO);
    f.quad(M.stone, 1.35, 1.45, yc + 11.4, yc + 13.4, 0.1, PIETRA);
  }
  box(M.plain, t.x, yc + 14.85, t.y, 2.4, 0.8, 2.4, rgb(BIANCO), turn);
  lathe(M.tiles, t.x, t.y, yc + 15.65, [[2, 0], [0.05, 1]], rgb(COPPI), 4, turn + Math.PI / 4);
  box(M.plain, t.x, yc + 16.6, t.y, 0.08, 1.2, 0.08, rgb(SCURO), turn);
  box(M.plain, t.x, yc + 17.35, t.y, 0.65, 0.08, 0.08, rgb(SCURO), turn);

  // i pilastrini in fila nel prato
  for (let i = 0; i < 6; i++) {
    const x = -2384 + i * 4.3, z = 6342 - i * 0.9, g = city.height(x, z);
    box(M.stone, x, g, z, 0.6, 1.9, 0.6, rgb(PIETRA)); box(M.stone, x, g + 1.9, z, 0.85, 0.2, 0.85, rgb(PIETRA));
  }
  // le vasche dell'acquario, oltre il ponte
  for (let i = 0; i < 4; i++) {
    const x = -2500 + i * 6.5, z = 6458 + i * 3, g = city.height(x, z), turnV = 0.45;
    box(M.stone, x, g, z, 4.6, 0.45, 11, rgb('#a9a498'), turnV);
    box(M.plain, x, g + 0.3, z, 3.9, 0.18, 10.3, rgb('#3f6f70'), turnV);
  }
}

// finestra con la cornice; "denti" per la pietra dentata, "ferri" per l'inferriata
function fin(M, f, u, y, w, h, { denti = false, ferri = false, vetro = '#a9b4b8', cornice = '#e9dfc4' } = {}) {
  f.quad(M.stone, u - w / 2 - 0.22, u + w / 2 + 0.22, y - 0.2, y + h + 0.22, 0.05, cornice);
  if (denti) for (let q = y - 0.2; q < y + h; q += 0.5) for (const s of [-1, 1]) f.quad(M.stone, u + s * (w / 2 + 0.3) - 0.14, u + s * (w / 2 + 0.3) + 0.14, q, q + 0.26, 0.05, cornice);
  f.quad(M.plain, u - w / 2, u + w / 2, y, y + h, 0.1, vetro);
  f.quad(M.plain, u - 0.03, u + 0.03, y, y + h, 0.12, '#e8e4d8');
  if (ferri) {
    for (let q = -w / 2 + 0.16; q < w / 2; q += 0.24) f.quad(M.plain, u + q - 0.02, u + q + 0.02, y, y + h, 0.16, '#24211f');
    for (let q = 0.3; q < h; q += 0.45) f.quad(M.plain, u - w / 2, u + w / 2, y + q - 0.02, y + q + 0.02, 0.17, '#24211f');
  }
}

function villa(city, M) {
  const ROSSO = '#cf684b', CHIARO = '#e6d6c0', H = 12.6, anello = punti(VILLA);
  const y = city.height(-2444, 6326);
  casa(city, M, ALA, 7, '#e4dccb', { piani: [1, 4] });
  for (const [p, q] of sides(anello)) {
    const f = sheet(M, p, q);
    f.quad(M.plain, 0, f.len, y - 1.5, y + H, 0, ROSSO);
    f.quad(M.plain, 0, f.len, y - 0.2, y + 0.55, 0.08, '#e9e5da');           // zoccolo bianco
    wallSeg(city, p, q);
    // gronda molto sporgente con i travetti in legno
    const turn = Math.atan2(q.y - p.y, q.x - p.x);
    for (let u = 0.4; u < f.len; u += 1.05) { const [x, , z] = f.at(u, 0, 0.55); box(M.plain, x, y + H - 0.28, z, 0.18, 0.24, 1.15, rgb('#3f2b20'), turn); }
  }
  roof(M.tiles, M.plain, anello, [], y + H, rgb('#8f5a44'), { depth: 5.2, slope: 0.3, eave: 1.25 });

  // ---- il fronte sul fiume, u da nord-ovest
  const f = sheet(M, A, B), m = 22;                                             // mezzo del portale ad arco
  for (const u of [3.2, 6.6, 10, 13.4, 16.8, 21.2, 24.2, 26.8, 28.4, 31.2, 33.6, 37]) fin(M, f, u, y + 9.7, 1.15, 1.8);
  for (const u of [5, 11, 16]) fin(M, f, u, y + 5.9, 1.15, 2.1, { denti: true });
  for (const u of [28.4, 33.7]) fin(M, f, u, y + 5.9, 1.15, 2.1, { denti: true });
  for (const u of [4.5, 9.5, 15.5]) fin(M, f, u, y + 1.4, 1.5, 2.4, { ferri: true, vetro: '#2e2a28' });
  // il grande riquadro chiaro col portale ad arco, le due porte-finestre e lo stemma
  f.quad(M.stone, m - 2.5, m + 2.5, y, y + 4.9, 0.07, CHIARO);
  f.arch(m, y + 0.45, 0.95, 2.35, 0.12, '#cdbb9f'); f.arch(m, y + 0.45, 0.8, 2.3, 0.16, '#6a4327');
  for (const du of [-1.55, 1.55]) {
    f.quad(M.stone, m + du - 0.85, m + du + 0.85, y + 4.9, y + 8.2, 0.07, CHIARO);
    f.quad(M.plain, m + du - 0.38, m + du + 0.38, y + 4.95, y + 7.6, 0.12, '#2e2a28');
    f.quad(M.plain, m + du - 0.45, m + du + 0.45, y + 5.9, y + 5.97, 0.3, '#24211f');
    for (let q = -0.4; q <= 0.41; q += 0.16) f.quad(M.plain, m + du + q - 0.015, m + du + q + 0.015, y + 4.95, y + 5.95, 0.3, '#24211f');
  }
  f.quad(M.stone, m - 0.55, m + 0.55, y + 5.9, y + 7.4, 0.1, '#efeadc');
  f.disc(m, y + 6.65, 0.36, 0.14, '#c9c1ad'); f.quad(M.plain, m - 0.16, m + 0.16, y + 6.4, y + 6.9, 0.18, '#b4ab96');
  for (let i = 0; i < 3; i++) {                                                 // gradini
    const [x, , z] = f.at(m, 0, 0.35 + (2 - i) * 0.32);
    box(M.stone, x, y + i * 0.15 - 0.02, z, 3.4 - i * 0.4, 0.16, 0.7, rgb('#d8d4c8'), Math.atan2(D.y, D.x));
  }
  // il portale rettangolare in bugnato, l'oculo ottagonale, qualche rappezzo chiaro
  f.quad(M.stone, 27.4, 31.4, y, y + 5.1, 0.07, CHIARO);
  for (let q = 0.5; q < 5; q += 0.55) f.quad(M.plain, 27.4, 31.4, y + q, y + q + 0.04, 0.09, '#c3ae92');
  f.quad(M.plain, 28.55, 30.25, y + 0.2, y + 3.35, 0.14, '#6a4327'); f.quad(M.plain, 29.37, 29.43, y + 0.2, y + 3.35, 0.16, '#3f2b1c');
  for (let i = 0; i < 8; i++) {
    const p = k => [25.8 + Math.cos((k + 0.5) * Math.PI / 4) * 0.52, y + 2 + Math.sin((k + 0.5) * Math.PI / 4) * 0.52];
    f.tri(M.stone, [25.8, y + 2], p(i), p(i + 1), 0.09, CHIARO);
  }
  f.disc(25.8, y + 2, 0.3, 0.13, '#2e2a28');
  fin(M, f, 34.4, y + 1.6, 1.6, 2.6, { ferri: true, vetro: '#2e2a28' });
  for (const [u, q, w, h] of [[30.6, 8.3, 1.3, 0.7], [28.9, 8.8, 0.5, 0.4], [27.6, 4.6, 0.7, 0.4], [29.4, 5.4, 0.8, 0.5], [31.6, 5.1, 0.4, 0.5], [33, 5.3, 0.5, 0.6]])
    f.quad(M.stone, u - w / 2, u + w / 2, y + q, y + q + h, 0.04, '#d9b99a');
  // camino merlato e abbaino
  const [cx, cz] = VILLA_PT(21.5, -1.6), turn = Math.atan2(D.y, D.x);
  box(M.brick, cx, y + H, cz, 0.95, 3.6, 0.95, rgb('#c05a3e'), turn);
  box(M.brick, cx, y + H + 3.6, cz, 1.3, 0.45, 1.3, rgb('#b14f36'), turn);
  for (const q of [-0.45, 0, 0.45]) box(M.brick, cx + D.x * q, y + H + 4.05, cz + D.y * q, 0.25, 0.3, 1.3, rgb('#b14f36'), turn);
  const [ax, az] = VILLA_PT(18.5, -1.4);
  box(M.plain, ax, y + H + 0.4, az, 1.5, 1.1, 1.2, rgb(ROSSO), turn);
  box(M.tiles, ax, y + H + 1.5, az, 1.9, 0.25, 1.7, rgb('#8f5a44'), turn);

  // ---- il lato corto a sud-est e l'avancorpo con la terrazza
  const E = P2(-2426, 6340), g = sheet(M, B, E);
  for (const u of [1.9, 5.1, 8.3]) fin(M, g, u, y + 9.7, 1.1, 1.8);
  fin(M, g, 5.1, y + 5.9, 1.1, 2.6, { vetro: '#6a4327' });
  const avanti = D.clone().multiplyScalar(5), C1 = B.clone().add(avanti), C2 = E.clone().add(avanti);
  for (const [p, q] of sides(oriented([B, E, C2, C1].flatMap(v => [v.x, v.y]), false))) {
    const h = sheet(M, p, q), n = h.len > 7 ? 4 : 2;
    h.quad(M.plain, 0, h.len, y - 1, y + 4.9, 0, '#cf6e54');
    for (let j = 0; j < n; j++) {
      const u = (j + 0.5) * h.len / n, w = h.len / n * 0.34;
      h.arch(u, y + 0.5, w + 0.16, 2.6, 0.05, '#c96d52'); h.arch(u, y + 0.5, w, 2.55, 0.09, '#33302e');
      for (let k = -w + 0.2; k < w; k += 0.3) h.quad(M.plain, u + k - 0.02, u + k + 0.02, y + 0.5, y + 3.1, 0.12, '#6d6a62');
    }
    h.quad(M.stone, -0.15, h.len + 0.15, y + 4.6, y + 4.95, 0.22, '#d88a6c');
    for (let u = 0.2; u < h.len; u += 0.42) h.quad(M.stone, u - 0.09, u + 0.09, y + 4.95, y + 5.7, 0.05, '#d88a6c');
    h.quad(M.stone, -0.1, h.len + 0.1, y + 5.7, y + 5.9, 0.12, '#d88a6c');
    wallSeg(city, p, q);
  }
  M.stone.top([B.x, y + 4.9, B.y], [E.x, y + 4.9, E.y], [C2.x, y + 4.9, C2.y], rgb('#c9b9a2'));
  M.stone.top([B.x, y + 4.9, B.y], [C2.x, y + 4.9, C2.y], [C1.x, y + 4.9, C1.y], rgb('#c9b9a2'));
  // da lì il muretto di mattoni ad arcate verso il fiume
  const fine = C1.clone().addScaledVector(N, 11), w = sheet(M, C1, fine), w2 = sheet(M, fine, C1);
  for (const h of [w, w2]) {
    h.quad(M.brick, 0, h.len, y - 0.5, y + 2.3, 0.12, '#b8735a');
    for (const u of [1.9, 5.5, 9.1]) { h.arch(u, y + 0.5, 1.45, 0.35, 0.14, '#a34a35'); h.arch(u, y + 0.5, 1.22, 0.3, 0.16, '#5f6b45'); }
    h.quad(M.stone, -0.1, h.len + 0.1, y + 2.3, y + 2.5, 0.2, '#c98a6e');
  }
  wallSeg(city, C1, fine);
  // muretti bassi in mattoni nel prato, col varco davanti al portale
  for (const [n, h] of [[6, 0.8], [13, 0.6]]) for (const [u0, u1] of [[0, 19.5], [24.5, 40]]) muretto(city, M, P2(...VILLA_PT(u0, n)), P2(...VILLA_PT(u1, n)), h, '#c9a183');
}

function barchesse(city, M) {
  const CREMA = '#d9d0bb', H = 11.6, F = '#2b2522';
  const blocco = [[-2365, 6276], [-2368, 6264], [-2394, 6270], [-2397, 6271], [-2388, 6313], [-2371, 6310], [-2357, 6306], [-2361, 6291], [-2385, 6296], [-2373, 6293], [-2375, 6283]];
  const anello = punti(blocco), y = city.height(-2380, 6305);
  for (const [p, q] of sides(anello)) {
    const f = sheet(M, p, q);
    f.quad(M.plain, 0, f.len, y - 1.5, y + H, 0, CREMA);
    wallSeg(city, p, q);
    if (f.len < 4) continue;
    const n = Math.max(1, Math.round(f.len / 3.5));
    f.quad(M.stone, 0, f.len, y + 4.1, y + 4.35, 0.12, PIETRA);
    f.quad(M.stone, 0, f.len, y + 8.3, y + 8.5, 0.1, PIETRA);
    f.quad(M.stone, 0, f.len, y + H - 0.45, y + H, 0.45, '#cfc6b0');
    for (let u = 0.35; u < f.len; u += 0.8) f.quad(M.stone, u - 0.13, u + 0.13, y + H - 0.95, y + H - 0.45, 0.3, '#cfc6b0');
    for (let j = 0; j < n; j++) {
      const u = (j + 0.5) * f.len / n, w = Math.min(1.15, f.len / n * 0.34);
      f.arch(u, y, w + 0.25, 2.3, 0.06, PIETRA); f.arch(u, y, w, 2.25, 0.1, '#38322c');
      f.quad(M.stone, u - w - 0.45, u - w + 0.05, y + 2.2, y + 2.45, 0.15, PIETRA);
      fin(M, f, u, y + 5.1, 0.95, 2.5, { ferri: true, vetro: F, cornice: PIETRA });
      fin(M, f, u, y + 9.15, 0.95, 0.95, { ferri: true, vetro: F, cornice: PIETRA });
    }
  }
  roof(M.tiles, M.plain, anello, [], y + H, rgb(COPPI), { depth: 5.5, slope: 0.38, eave: 0.7 });
  // il portale in mattoni merlato sull'angolo, col cancello
  const s = sheet(M, P2(-2388, 6313), P2(-2371, 6310));
  for (const u of [0.6, 4.6]) s.quad(M.brick, u - 0.45, u + 0.45, y, y + 3.4, 0.55, '#b5604a');
  for (let i = 0; i < 12; i++) {
    const p = (k, r) => [2.6 + Math.cos(k / 12 * Math.PI) * r, y + 2.6 + Math.sin(k / 12 * Math.PI) * r];
    s.tri(M.brick, p(i, 1.6), p(i + 1, 1.6), p(i + 1, 2.1), 0.55, '#b5604a'); s.tri(M.brick, p(i, 1.6), p(i + 1, 2.1), p(i, 2.1), 0.55, '#b5604a');
  }
  s.quad(M.brick, 0.15, 5.05, y + 4.55, y + 5.05, 0.6, '#b5604a');
  for (let u = 0.35; u < 5; u += 0.7) s.quad(M.brick, u - 0.18, u + 0.18, y + 5.05, y + 5.5, 0.6, '#b5604a');
  for (let u = 1.2; u < 4.1; u += 0.28) s.quad(M.plain, u - 0.025, u + 0.025, y + 0.15, y + 2.9, 0.62, F);
  for (const q of [0.3, 1.6, 2.75]) s.quad(M.plain, 1.1, 4.1, y + q, y + q + 0.07, 0.63, F);

  // l'ala in mattone rosso, con le lesene e tre piani di finestre piccole
  const rossa = punti([[-2371, 6310], [-2357, 6306], [-2352, 6329], [-2367, 6332]]), yr = city.height(-2362, 6320), Hr = 10.4;
  for (const [p, q] of sides(rossa)) {
    const f = sheet(M, p, q);
    f.quad(M.brick, 0, f.len, yr - 1.5, yr + Hr, 0, '#e09478');
    wallSeg(city, p, q);
    if (f.len < 4) continue;
    const n = Math.max(1, Math.round(f.len / 4.4));
    for (let j = 0; j <= n; j++) f.quad(M.brick, j * f.len / n - 0.28, j * f.len / n + 0.28, yr, yr + Hr, 0.16, '#b5644b');
    for (let j = 0; j < n; j++) for (const h of [1.5, 4.8, 7.9]) fin(M, f, (j + 0.5) * f.len / n, yr + h, 1, 1.35, { vetro: '#3a302a', cornice: '#d0a98c' });
  }
  roof(M.tiles, M.plain, rossa, [], yr + Hr, rgb(COPPI), { depth: 5, slope: 0.36, eave: 0.6 });

  // il corpo senza tetto: restano i muri con le vetrate a riquadri, e davanti i pilastri
  const muri = punti(ROVINA), yv = city.height(-2358, 6342);
  for (const [p, q] of sides(muri)) {
    const f = sheet(M, p, q), dentro = sheet(M, q, p);
    f.quad(M.brick, 0, f.len, yv - 1.5, yv + 7.2, 0, '#d9b594');
    dentro.quad(M.brick, 0, f.len, yv - 0.5, yv + 7.2, -0.06, '#c9a383');
    wallSeg(city, p, q);
    if (f.len < 6) continue;
    for (let u = 2; u < f.len - 1; u += 3.6) for (const h of [2.6, 5.2]) {
      fin(M, f, u, yv + h, 1.3, 1.25, { vetro: '#8fb5d8', cornice: '#cdb9a0' });
      for (const k of [-0.33, 0.33]) f.quad(M.plain, u + k - 0.02, u + k + 0.02, yv + h, yv + h + 1.25, 0.13, '#46525c');
      f.quad(M.plain, u - 0.65, u + 0.65, yv + h + 0.6, yv + h + 0.65, 0.14, '#46525c');
    }
  }
  const o = sheet(M, P2(-2363, 6353), P2(-2367, 6332));
  for (let u = 1; u < o.len; u += 5) { const [x, , z] = o.at(u, 0, 0.9); box(M.brick, x, yv - 0.3, z, 0.9, 4.6, 0.9, rgb('#bd7a5c'), Math.atan2(-21, -4)); }
  o.arch(o.len * 0.62, yv, 0.9, 1.9, 0.1, '#6a4327');
}

// il muro sul fiume con le sfere, la riva opposta col pontile e il riflesso
function riva(city, M, scene) {
  const turn = Math.atan2(D.y, D.x), mezzo = 20;
  const fila = (n, u0, u1, h, colore) => muretto(city, M, P2(...VILLA_PT(u0, n)), P2(...VILLA_PT(u1, n)), h, colore);
  fila(22, -2, 42, 1.3, '#cdc3ab');
  for (let u = 0; u <= 42; u += 6) {
    const [x, z] = VILLA_PT(u, 22), g = city.height(x, z);
    lathe(M.stone, x, z, g + 1.3, [[0.16, 0], [0.12, 0.15], [0.36, 0.45], [0.36, 0.55], [0.12, 0.85], [0.02, 0.9]], rgb('#d8d4c8'), 10);
  }
  // pontile in legno, due panchine di pietra e il ceppo
  const [px, pz] = PONTILE, gp = city.height(px, pz);
  for (let i = -12; i <= 12; i++) box(M.plain, px + D.x * i * 0.42, gp + 0.12, pz + D.y * i * 0.42, 0.38, 0.12, 2.6, rgb(i % 2 ? '#8a6a4a' : '#7d5f42'), turn);
  for (const u of [-2.6, 2.6]) {
    const x = px + D.x * u - N.x * -0.6, z = pz + D.y * u - N.y * -0.6;
    for (const k of [-0.8, 0.8]) box(M.stone, x + D.x * k, gp + 0.2, z + D.y * k, 0.25, 0.45, 0.4, rgb('#bdb8aa'), turn);
    box(M.stone, x, gp + 0.65, z, 2.2, 0.14, 0.55, rgb('#d5d0c2'), turn);
  }
  lathe(M.plain, px + N.x * 2.4 - D.x * 5.5, pz + N.y * 2.4 - D.y * 5.5, gp - 0.2, [[0.42, 0], [0.36, 1], [0.34, 1.05], [0.02, 1.06]], rgb('#8b7a63'), 9);

  // il riflesso: la facciata ribaltata, trasparente, stesa sull'acqua
  const pos = [], col = [];
  const pezzo = (u0, u1, y0, y1, colore) => {
    const c = new THREE.Color(colore), P = (u, h) => { const [x, z] = VILLA_PT(u + Math.sin(h * 5) * 0.14, 25.5 + h * 1.7); return [x, city.height(x, z) + 0.14, z]; };
    const passi = Math.max(1, Math.round((y1 - y0) / 0.7)), larghi = Math.max(1, Math.round((u1 - u0) / 1.5));
    for (let k = 0; k < passi; k++) for (let j = 0; j < larghi; j++) {
      const a = y0 + (y1 - y0) * k / passi, b = y0 + (y1 - y0) * (k + 1) / passi - 0.04;
      const s = u0 + (u1 - u0) * j / larghi, t = u0 + (u1 - u0) * (j + 1) / larghi;
      const q = [P(s, a), P(t, b), P(t, a), P(s, a), P(s, b), P(t, b)];
      if (!q.every(p => nelFiume(p[0], p[2], 9.6))) continue;              // solo sull'acqua, non sul prato
      for (const p of q) { pos.push(...p); col.push(c.r, c.g, c.b); }
    }
  };
  pezzo(0, LUNGO, 0, 12.6, '#b5523c');
  pezzo(-1, LUNGO + 1, 12.6, 14.4, '#4a3328');
  const luce = [];
  for (const u of [3.2, 6.6, 10, 13.4, 16.8, 21.2, 24.2, 26.8, 28.4, 31.2, 33.6, 37]) luce.push([u, 9.7, 11.5]);
  for (const u of [5, 11, 16, 28.4, 33.7]) luce.push([u, 5.9, 8]);
  for (const [u, a, b] of luce) pezzo(u - 0.55, u + 0.55, a, b, '#b9ad98');
  pezzo(mezzo - 0.5, mezzo + 4.5, 0.3, 4.9, '#c4ac94');
  pezzo(27.4, 31.4, 0.3, 5.1, '#c4ac94');
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const acqua = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.36, depthWrite: false, side: THREE.DoubleSide }));
  // è un trucco che regge solo visto da vicino al pelo dell'acqua: salendo si spegne
  const pelo = city.height(...PONTILE);
  acqua.onBeforeRender = (r, s, camera) => { acqua.material.opacity = 0.36 * Math.max(0, Math.min(1, 1 - (camera.position.y - pelo - 4) / 10)); };
  scene.add(acqua);
}

// la trama del cancello in ferro battuto: sfondo trasparente
function ferroBattuto() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 192;
  const x = c.getContext('2d');
  x.strokeStyle = '#141414'; x.lineCap = 'round';
  x.lineWidth = 8; x.strokeRect(4, 4, 248, 184);
  x.lineWidth = 5; for (const q of [128, 140]) { x.beginPath(); x.moveTo(0, q); x.lineTo(256, q); x.stroke(); }
  x.lineWidth = 4;
  const ricciolo = (cx, cy, r, verso, da) => {
    x.beginPath();
    for (let t = 0; t <= 1.001; t += 0.04) {
      const a = da + verso * t * Math.PI * 3, k = r * (1 - 0.75 * t);
      x[t ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * k, cy + Math.sin(a) * k);
    }
    x.stroke();
  };
  for (const [cx, cy, r] of [[64, 45, 38], [192, 45, 38], [128, 82, 34], [40, 100, 24], [216, 100, 24], [70, 165, 22], [186, 165, 22]]) { ricciolo(cx, cy, r, 1, 0); ricciolo(cx, cy, r, -1, Math.PI); }
  for (let cx = 12; cx < 256; cx += 26) ricciolo(cx, 134, 11, 1, Math.PI / 2);
  for (const cx of [4, 128, 252]) { x.lineWidth = 6; x.beginPath(); x.moveTo(cx, 0); x.lineTo(cx, 192); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// il muro di cinta lungo via Chiesa: mattone chiaro, fascia a losanghe, merli a coda di rondine
function cinta(city, M, scene) {
  const tratti = [[[-2437, 6364], [-2405.5, 6358]], [[-2396.5, 6356.5], [-2368, 6350.5]]];
  for (const [p, q] of tratti) {
    const a = P2(...p), b = P2(...q), turn = Math.atan2(b.y - a.y, b.x - a.x), d = b.clone().sub(a).normalize();
    muretto(city, M, a, b, 2.3, '#dcc7a2');
    const fronte = sheet(M, a, b), dietro = sheet(M, b, a);
    for (const f of [fronte, dietro]) {
      for (let u = 0; u < f.len; u += 4) {
        const k = Math.min(4, f.len - u), g = city.height(...(([x, , z]) => [x, z])(f.at(u + k / 2, 0, 0)));
        f.quad(M.brick, u, u + k, g + 1.85, g + 2.3, 0.25, '#e0bda0');
        f.quad(M.brick, u, u + k, g - 0.1, g + 0.25, 0.25, '#a9553f');
        for (let v = u + 0.25; v < u + k; v += 0.42) {
          f.tri(M.plain, [v - 0.2, g + 2.07], [v, g + 1.86], [v + 0.2, g + 2.07], 0.27, '#a94b37');
          f.tri(M.plain, [v - 0.2, g + 2.07], [v + 0.2, g + 2.07], [v, g + 2.28], 0.27, '#a94b37');
        }
      }
    }
    for (let u = 0.6; u < a.distanceTo(b); u += 1.3) {
      const c = a.clone().addScaledVector(d, u), g = city.height(c.x, c.y);
      box(M.brick, c.x, g + 2.3, c.y, 0.62, 0.3, 0.5, rgb('#b5604a'), turn);
      for (const s of [-0.21, 0.21]) box(M.brick, c.x + d.x * s, g + 2.6, c.y + d.y * s, 0.2, 0.28, 0.5, rgb('#b5604a'), turn);
    }
  }
  // i pilastri in bugnato con la sfera e il cancello, aperto verso il prato
  const trama = new THREE.MeshBasicMaterial({ map: ferroBattuto(), alphaTest: 0.4, side: THREE.DoubleSide });
  const P = P2(-2405.5, 6358), Q = P2(-2396.5, 6356.5), lungo = Q.clone().sub(P).normalize(), su = P2(lungo.y, -lungo.x);
  const turn = Math.atan2(lungo.y, lungo.x);
  for (const [c, verso] of [[P, 1], [Q, -1]]) {
    const g = city.height(c.x, c.y);
    for (let i = 0; i < 8; i++) box(M.stone, c.x, g + i * 0.45, c.y, i % 2 ? 0.92 : 1, 0.43, i % 2 ? 0.92 : 1, rgb(i % 2 ? '#c4c0b4' : '#b5b1a5'), turn);
    box(M.stone, c.x, g + 3.6, c.y, 1.25, 0.2, 1.25, rgb(PIETRA), turn);
    lathe(M.stone, c.x, c.y, g + 3.8, [[0.34, 0], [0.16, 0.25], [0.3, 0.42], [0.1, 0.55], [0.3, 0.8], [0.3, 0.92], [0.02, 1.12]], rgb('#9d9a92'), 12);
    const piede = c.clone().addScaledVector(lungo, verso * 0.55), anta = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3), trama);
    const dir = lungo.clone().multiplyScalar(verso * 0.45).addScaledVector(su, 0.89);
    anta.position.set(piede.x + dir.x * 1.8, g + 1.55, piede.y + dir.y * 1.8);
    anta.rotation.y = Math.atan2(-dir.y, dir.x);
    scene.add(anta);
  }
}

function muretto(city, M, a, b, h, colore, siepe = false) {
  const n = Math.ceil(a.distanceTo(b) / 4), turn = Math.atan2(b.y - a.y, b.x - a.x);
  for (let i = 0; i < n; i++) {
    const p = a.clone().lerp(b, (i + 0.5) / n), g = city.height(p.x, p.y), len = a.distanceTo(b) / n + 0.05;
    box(M.stone, p.x, g - 0.2, p.y, len, h + 0.2, 0.45, rgb(colore), turn);
    if (siepe) box(M.plain, p.x, g + h, p.y, len, 0.7, 0.75, rgb(i % 2 ? '#41602f' : '#486a34'), turn);
  }
  wallSeg(city, a, b);
}
