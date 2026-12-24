// Ariis, borgo di Rivignano Teor accanto a Talmassons: Villa Ottelio Savorgnan,
// le barchesse, la chiesa, l'oratorio e il fiume Stella. Volumi e posizioni da
// vedute aeree: mancano le facciate viste da terra, i prospetti restano semplici.
import * as THREE from '../vendor/three.module.min.js';
import { box, lathe, roof, rgb, oriented } from './geom.js';
import { sheet, sides, wallSeg } from './monumenti.js';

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
    if (d < 13 || d > 70 || (x > -2476 && z < 6350) || (x > -2466 && z >= 6350)) continue;
    if (vie.some(v => distanza(v, x, z) < 5)) continue;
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

export function ariis(city, M) {
  // la villa: intonaco rosso mattone, l'ala chiara più bassa, il fronte verso il fiume
  const ROSSO = '#b25a45', CHIARO = '#e4dccb';
  const y = casa(city, M, VILLA, 10.5, ROSSO, { piani: [1.1, 4.4, 7.7] });
  casa(city, M, ALA, 6.8, CHIARO, { piani: [1, 4] });
  const a = P2(-2435, 6345), b = P2(-2455, 6311), d = b.clone().sub(a).normalize(), n = P2(d.y, -d.x);   // n verso il fiume
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const porta = sheet(M, mid.clone().addScaledVector(d, n.y * d.x - n.x * d.y > 0 ? 1.6 : -1.6).addScaledVector(n, 0.2), mid.clone().addScaledVector(d, n.y * d.x - n.x * d.y > 0 ? -1.6 : 1.6).addScaledVector(n, 0.2));
  porta.arch(1.6, y, 1.15, 2.5, 0.05, PIETRA); porta.arch(1.6, y, 0.9, 2.4, 0.09, LEGNO);
  // muretti dei terrazzamenti davanti, con un varco al centro
  for (const [q, h] of [[7, 0.9], [15, 0.7]]) for (const [s0, s1] of [[-22, -3], [3, 22]]) {
    const p = mid.clone().addScaledVector(n, q).addScaledVector(d, s0), r = mid.clone().addScaledVector(n, q).addScaledVector(d, s1);
    muretto(city, M, p, r, h, '#cbc2ae');
  }

  // le barchesse a L, col portico sul prato, e l'ala senza tetto
  casa(city, M, BARCHESSE, 9, '#e6ddc8', { piani: [1, 3.7, 6.4], archi: (p, q) => Math.min(p.x, q.x) < -2352 && Math.abs(q.y - p.y) > Math.abs(q.x - p.x) * 2 && p.x + q.x < -4718 && p.y + q.y > 12570 });
  casa(city, M, ROVINA, 6, '#d5ccb8', { piani: [1.2, 3.6], tetto: false });
  // i muri della rovina visti anche da dentro
  for (const [p, q] of sides(punti(ROVINA))) sheet(M, q, p).quad(M.plain, 0, p.distanceTo(q), city.height(p.x, p.y), city.height(p.x, p.y) + 5.9, -0.05, '#c3b9a4');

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
  box(M.plain, t.x, yc + 7, t.y, 2.7, 4.6, 2.7, rgb(BIANCO), turn);
  box(M.stone, t.x, yc + 11.6, t.y, 3.1, 0.3, 3.1, rgb(PIETRA), turn);
  const angoli = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([i, j]) => {
    const c = Math.cos(turn), s = Math.sin(turn);
    return P2(t.x + (i * c - j * s) * 1.35, t.y + (i * s + j * c) * 1.35);
  });
  for (const [p, q] of sides(angoli)) sheet(M, p, q).arch(1.35, yc + 9.5, 0.45, 1.1, 0.06, SCURO);
  lathe(M.tiles, t.x, t.y, yc + 11.9, [[2.2, 0], [0.05, 1.9]], rgb(COPPI), 4, turn + Math.PI / 4);
  box(M.plain, t.x, yc + 13.7, t.y, 0.08, 1, 0.08, rgb(SCURO), turn);
  box(M.plain, t.x, yc + 14.3, t.y, 0.6, 0.08, 0.08, rgb(SCURO), turn);

  // il muro di cinta con la siepe lungo via Chiesa
  for (const [p, q] of [[[-2437, 6364], [-2405, 6358]], [[-2397, 6357], [-2372, 6351]]]) muretto(city, M, P2(...p), P2(...q), 1.7, '#d3c9b2', true);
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

function muretto(city, M, a, b, h, colore, siepe = false) {
  const n = Math.ceil(a.distanceTo(b) / 4), turn = Math.atan2(b.y - a.y, b.x - a.x);
  for (let i = 0; i < n; i++) {
    const p = a.clone().lerp(b, (i + 0.5) / n), g = city.height(p.x, p.y), len = a.distanceTo(b) / n + 0.05;
    box(M.stone, p.x, g - 0.2, p.y, len, h + 0.2, 0.45, rgb(colore), turn);
    if (siepe) box(M.plain, p.x, g + h, p.y, len, 0.7, 0.75, rgb(i % 2 ? '#41602f' : '#486a34'), turn);
  }
  wallSeg(city, a, b);
}
