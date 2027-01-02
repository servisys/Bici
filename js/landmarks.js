// Monumenti di Udine modellati a mano, nelle posizioni e piante reali.
// Sono ricostruzioni semplificate, fatte a occhio su fotografie: non rilievi.
import { portaTorriani } from './pecile.js';
import { facciataNord, davanti, piazzale, torretta } from './castello.js';
import { scalinata, inScala, inSlargo } from './salita.js';
import { giacomoPiazza, RISE } from './sangiacomo.js';
import { PARAPET, nearBelvedere } from './data.js';
import { terrace, TOP as PIAZZA } from './liberta.js';
import { sheet } from './sheet.js';
import { infittisci, tratti, liscia, fili, muroContinuo } from './muretti.js';
import * as THREE from '../vendor/three.module.min.js';
import { Mesh, oriented, roof, lathe, box, rgb } from './geom.js';

const WHITE = rgb('#f4efe4'), STONE = rgb('#ded6c6'), CREAM = rgb('#ecd9b4'), PINK = rgb('#d79383');
const TERRA = rgb('#b4603f'), RED = rgb('#a8502f'), LEAD = rgb('#4c525a'), GOLD = rgb('#f2c14e');
const BRONZE = rgb('#3f4a3c'), DARK = rgb('#2b2623'), NICHE = rgb('#b9623f');

// nome nei dati, oppure posizione (x, z in metri da Piazza Libertà)
const TARGETS = [
  { id: 'lionello', name: 'Loggia del Lionello' },
  { id: 'giovanni', name: 'Loggia di San Giovanni' },
  { id: 'orologio', name: 'Torre dell\'Orologio' },
  { id: 'castello', name: 'Castello di Udine' },
  { id: 'duomo', name: 'Cattedrale di Santa Maria Annunziata' },
  { id: 'tempio', name: 'Chiesa di San Nicolò al Tempio Ossario' },
  { id: 'contadinanza', name: 'Casa della Contadinanza' },
  { id: 'angelo', at: [108, -170] },
  { id: 'campanile', at: [135, 33] },
  { id: 'sangiacomo', name: 'Chiesa di San Giacomo' },
  { id: 'stellini', name: 'Liceo Classico Statale Jacopo Stellini' },
  { id: 'smcastello', name: 'Chiesa di Santa Maria di Castello' },
  { id: 'francesco', name: 'Chiesa di San Francesco' },
  { id: 'porta', name: 'Porta Villalta' },
  { id: 'porta', name: 'Porta Aquileia' },
  { id: 'porta', name: 'Porta Manin' },
  { id: 'porta', name: 'Torre Santa Maria o Porta Torriani' },
];

// Riconosce l'edificio dei dati che va sostituito da un modello
export function landmarkOf(b, name) {
  const cx = (b.box[0] + b.box[2]) / 2, cz = (b.box[1] + b.box[3]) / 2;
  for (const t of TARGETS)
    if (t.name ? name === t.name : Math.hypot(cx - t.at[0], cz - t.at[1]) < 7 && b.box[2] - b.box[0] < 25) return t.id;
  return null;
}

// Nella base nuova (prova-osm.html) colonne snelle e archi con lo spessore, che si vedono anche da sotto
// il portico. Il centro della colonna sta ARRETRO metri dentro il filo della facciata, così la base non
// sporge sulla via; js/portici.js mette lì anche l'urto
const NUOVE = !!globalThis.XPLORE_BASE, TELEFONO = !!globalThis.matchMedia?.('(pointer: coarse)').matches;
export const ARRETRO = 0.27;
function colonna(plain, x, z, y, alta, color, giro, pilastro) {
  if (pilastro) {                    // pilastro quadrato di pietra a bugne
    box(plain, x, y, z, 0.62, 0.16, 0.62, color, giro);
    box(plain, x, y + 0.16, z, 0.52, alta - 0.32, 0.52, color, giro);
    const giunto = color.clone().multiplyScalar(0.62);
    for (let h = 0.55; h < alta - 0.3; h += 0.4) box(plain, x, y + h, z, 0.525, 0.025, 0.525, giunto, giro);
    box(plain, x, y + alta - 0.16, z, 0.62, 0.16, 0.62, color, giro);
    return;
  }
  const lati = TELEFONO ? 10 : 16;
  box(plain, x, y, z, 0.48, 0.09, 0.48, color, giro);                                                   // plinto
  lathe(plain, x, z, y + 0.09, [[0.23, 0], [0.23, 0.05], [0.18, 0.11]], color, lati);                     // toro
  lathe(plain, x, z, y + 0.2, [[0.18, 0], [0.178, (alta - 0.5) * 0.35], [0.148, alta - 0.5]], color, lati);   // fusto
  lathe(plain, x, z, y + alta - 0.3, [[0.148, 0], [0.178, 0.04], [0.16, 0.07], [0.235, 0.19]], color, lati);  // capitello
  box(plain, x, y + alta - 0.11, z, 0.5, 0.11, 0.5, color, giro);                                       // abaco
}
function porticoNuovo(plain, stone, p, dir, len, n, y, height, colColor, archColor, pointed, pilastri, pende = 0) {
  const su = a => pende * a / len;                                    // il portico segue la strada
  const dentro = new THREE.Vector2(dir.y, -dir.x), giro = Math.atan2(dir.y, dir.x), passo = len / n;
  const alta = height * 0.63, imposta = y + alta, cima = y + height;
  const mezzo = pilastri ? 0.31 : 0.2;                               // mezza larghezza di ciò che porta l'arco
  const salita = Math.min(passo / 2 - mezzo, height * (pointed ? 0.32 : 0.3));
  const SPESSO = 0.5, sotto = archColor.clone().multiplyScalar(0.82), chiaro = colColor.clone().multiplyScalar(1.06);
  const P = (a, d) => new THREE.Vector2(p.x + dir.x * a + dentro.x * d, p.y + dir.y * a + dentro.y * d);
  const v = (a, d, h) => { const q = P(a, d); return [q.x, h + su(a), q.y]; };
  for (let k = 0; k <= n; k++) {
    const c = P(k * passo, ARRETRO);
    colonna(plain, c.x, c.y, y + su(k * passo), alta, colColor, giro, pilastri);
  }
  for (let k = 0; k < n; k++) {
    const inizio = k * passo;
    // la curva dell'arco: dritta sopra i sostegni, poi tonda (o a sesto acuto)
    const curva = a => {
      const u = Math.abs((a - passo / 2) / (passo / 2 - mezzo));
      if (u >= 1) return imposta;
      return imposta + salita * (pointed ? Math.pow(1 - Math.pow(u, 1.6), 0.75) : Math.sqrt(1 - u * u));
    };
    const tagli = [0];
    for (let i = 0; i <= 14; i++) tagli.push(passo / 2 - (passo / 2 - mezzo) * Math.cos(i / 14 * Math.PI));
    tagli.push(passo);
    for (let i = 0; i + 1 < tagli.length; i++) {
      const s0 = tagli[i], s1 = tagli[i + 1], a0 = inizio + s0, a1 = inizio + s1, h0 = curva(s0), h1 = curva(s1);
      const uv = [s0 / passo, (h0 - y) / height, s1 / passo, (h1 - y) / height, s1 / passo, 1, s0 / passo, 1];
      stone.quad(v(a0, 0, h0), v(a1, 0, h1), v(a1, 0, cima), v(a0, 0, cima), archColor, uv);             // fronte
      plain.quad(v(a1, SPESSO, h1), v(a0, SPESSO, h0), v(a0, SPESSO, cima), v(a1, SPESSO, cima), archColor);   // retro
      plain.quad(v(a0, 0, h0), v(a0, SPESSO, h0), v(a1, SPESSO, h1), v(a1, 0, h1), sotto);               // intradosso, nei due versi
      plain.quad(v(a1, 0, h1), v(a1, SPESSO, h1), v(a0, SPESSO, h0), v(a0, 0, h0), sotto);
      // la ghiera in pietra che disegna l'arco
      if (s0 >= mezzo - 1e-3 && s1 <= passo - mezzo + 1e-3)
        plain.quad(v(a0, -0.025, h0), v(a1, -0.025, h1), v(a1, -0.025, Math.min(cima, h1 + 0.16)), v(a0, -0.025, Math.min(cima, h0 + 0.16)), chiaro);
    }
  }
}

// Loggiato: colonne e archi lungo tutto il perimetro
function arcade(plain, stone, ring, y, height, bay, colColor, archColor, pointed) {
  for (let i = 0; i < ring.length; i++)
    arcadeRun(plain, stone, ring[i], ring[(i + 1) % ring.length], y, height, bay, colColor, archColor, pointed);
}

export function arcadeRun(plain, stone, p, q, y, height, bay, colColor, archColor, pointed, pilastri, altezzaQ, yQ = y) {
    const len = p.distanceTo(q);
    const n = Math.max(1, Math.round(len / bay)), dir = q.clone().sub(p).divideScalar(len);
    if (NUOVE) return porticoNuovo(plain, stone, p, dir, len, n, y, height, colColor, archColor, pointed, pilastri, yQ - y);
    for (let k = 0; k < n; k++) {
      const a = p.clone().addScaledVector(dir, k * len / n), b = p.clone().addScaledVector(dir, (k + 1) * len / n);
      lathe(plain, a.x, a.y, y, [[0.42, 0], [0.42, 0.3], [0.24, 0.45], [0.2, height * 0.58], [0.4, height * 0.63]], colColor, 8);
      // la parte piena sopra l'arco, a strisce verticali sottili
      const steps = 12, rise = height * (pointed ? 0.3 : 0.26), spring = y + height * 0.63;
      for (let s = 0; s < steps; s++) {
        const at = t => a.clone().lerp(b, t);
        const curve = t => {
          const u = Math.abs(t * 2 - 1);                 // 0 al centro, 1 sulle colonne
          return spring + rise * (pointed ? Math.pow(1 - Math.pow(u, 1.6), 0.75) : Math.sqrt(1 - u * u));
        };
        const t0 = s / steps, t1 = (s + 1) / steps, p0 = at(t0), p1 = at(t1);
        const h0 = curve(t0), h1 = curve(t1), top = y + height;
        const uv = [t0, (h0 - y) / height, t1, (h1 - y) / height, t1, 1, t0, 1];
        stone.quad([p0.x, h0, p0.y], [p1.x, h1, p1.y], [p1.x, top, p1.y], [p0.x, top, p0.y], archColor, uv);
      }
    }
}

function walls(mesh, ring, y0, y1, color, bay, storey, low) {
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], n = Math.max(1, Math.round(p.distanceTo(q) / bay));
    mesh.wall(p, q, y0, y1, color, 0, n, 0, (y1 - y0) / storey, low);
  }
}

// Statua stilizzata (usata per angelo, mori, Ercole e Caco, leone)
function figure(plain, x, z, y, h, color, wings) {
  lathe(plain, x, z, y, [[h * 0.14, 0], [h * 0.09, h * 0.35], [h * 0.15, h * 0.68], [h * 0.06, h * 0.76]], color, 8);
  lathe(plain, x, z, y + h * 0.76, [[0.01, 0], [h * 0.09, h * 0.07], [h * 0.07, h * 0.17], [0.01, h * 0.22]], color, 8);
  box(plain, x, y + h * 0.6, z, h * 0.62, h * 0.07, h * 0.07, color, 0.5);
  if (wings)
    for (const s of [-1, 1]) {
      const a = [x, y + h * 0.66, z], b = [x + s * h * 0.42, y + h * 0.98, z - h * 0.14], c = [x + s * h * 0.34, y + h * 0.55, z - h * 0.12];
      plain.tri(a, b, c, color); plain.tri(a, c, b, color);
    }
}

function disc(plain, x, y, z, nx, nz, r, color) {   // disco verticale (orologi, rosoni)
  const ux = -nz, uz = nx;
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2, b = (i + 1) / 20 * Math.PI * 2;
    const P = t => [x + ux * Math.cos(t) * r, y + Math.sin(t) * r, z + uz * Math.cos(t) * r];
    plain.tri([x, y, z], P(a), P(b), color); plain.tri([x, y, z], P(b), P(a), color);
  }
}

function tower(M, x, z, y, stages, turn) {
  // canne sovrapposte: [raggio, altezza, colore, tipo]
  let h = y;
  for (const [r, height, color, kind, mat = 'stone'] of stages) {
    lathe(M[mat], x, z, h, [[r, 0], [r, height]], color, 8, turn);
    lathe(M.plain, x, z, h + height - 0.35, [[r, 0], [r + 0.45, 0.2], [r + 0.45, 0.4], [r, 0.55]], STONE, 8, turn);
    if (kind)
      for (let i = 0; i < 8; i += kind === 'bells' ? 2 : 1) {
        const a = turn + (i + 0.5) / 8 * Math.PI * 2, d = r * 0.924 + 0.05;
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        const w = r * 0.3, ux = -Math.sin(a) * w, uz = Math.cos(a) * w;
        const col = kind === 'niche' ? NICHE : DARK, top = h + height * 0.68;
        M.plain.quad([px + ux, h + height * 0.14, pz + uz], [px - ux, h + height * 0.14, pz - uz], [px - ux, top, pz - uz], [px + ux, top, pz + uz], col);
        M.plain.tri([px + ux, top, pz + uz], [px - ux, top, pz - uz], [px, top + w, pz], col);
      }
    h += height;
  }
  return h;
}

export function buildLandmark(id, b, city, M) {
  const ring = oriented(b.rings[0], false);
  let cx = 0, cz = 0, lo = Infinity, hi = -Infinity;
  for (const p of ring) {
    cx += p.x / ring.length; cz += p.y / ring.length;
    const y = city.height(p.x, p.y);
    lo = Math.min(lo, y); hi = Math.max(hi, y);
  }
  if (id === 'orologio') lo = PIAZZA;           // la torre parte dal terrapieno ma sale oltre
  const turn = Math.atan2(ring[1].y - ring[0].y, ring[1].x - ring[0].x);
  const low = c => c.clone().multiplyScalar(0.72);

  if (id === 'lionello') {
    (city.sheets ||= []).push(lionello(M, city, ring, lo));
  } else if (id === 'giovanni') {
    // niente modello: la loggia è tutta in sangiovanni.js, attorno alla foto
  } else if (id === 'orologio') {
    // Torre dell'Orologio: orologio verso la piazza e i due mori in cima
    const r = 3.4;
    box(M.stone, cx, lo, cz, r * 2, hi - lo + 23, r * 2, WHITE, turn);
    const y = hi + 23;
    box(M.plain, cx, y, cz, r * 2 + 0.8, 0.5, r * 2 + 0.8, STONE, turn);
    const dx = -cx, dz = -cz, d = Math.hypot(dx, dz), nx = dx / d, nz = dz / d;
    disc(M.plain, cx + nx * (r + 0.55), hi + 19.5, cz + nz * (r + 0.55), nx, nz, 1.7, GOLD);
    disc(M.plain, cx + nx * (r + 0.62), hi + 19.5, cz + nz * (r + 0.62), nx, nz, 1.35, rgb('#27456e'));
    box(M.stone, cx, y + 0.5, cz, r * 1.3, 2.2, r * 1.3, WHITE, turn);
    lathe(M.plain, cx, cz, y + 2.7, [[0.6, 0], [0.9, 0.5], [0.75, 1.4], [0.1, 2]], GOLD, 10);   // campana
    for (const s of [-1, 1]) figure(M.plain, cx - nz * s * 2, cz + nx * s * 2, y + 0.5, 3.2, BRONZE);
  } else if (id === 'angelo') {
    angel(M, cx, cz, lo - 0.3, hi, turn);
  } else if (id === 'smcastello') {
    walls(M.plaster, ring, lo - 0.3, hi + 10, rgb('#efebe0'), 4, 3, low(WHITE));
    roof(M.tiles, M.plain, ring, [], hi + 10, TERRA, { depth: 5, slope: 0.4 });
    santaMaria(M, city);
    lathe(M.plain, cx + 4, cz - 14, lo, [[1.2, 0], [2.6, 5], [2.2, 14], [1.1, 21], [0.01, 24]], rgb('#263d29'), 9);
  } else if (id === 'campanile') {
    // Campanile ottagonale del Duomo, in mattoni e mai completato
    // nella prova non c'è la foto che arrivava fino alla gronda vera (40 m): il fusto va alzato
    const manca = city.prova ? Math.max(0, 40 + 0.3 - (hi - lo + 13) - 19) : 0;
    const top = tower(M, cx, cz, lo - 0.3, [
      [8, hi - lo + 13, rgb('#ffffff'), null, 'brick'], [7.7, 11 + manca, rgb('#ffffff'), null, 'brick'],
      [7.4, 8, rgb('#ffffff'), 'bells', 'brick']], turn);
    if (!city.prova) lathe(M.tiles, cx, cz, top, [[8, 0], [0.2, 2.6]], RED, 8, turn);
  } else if (id === 'porta') {
    if (Math.hypot(cx - 206.7, cz + 117.1) < 8) { portaManin(M, city, ring, lo); return; }
    // Porte-torri medievali: mattoni, arco, tetto a quattro falde
    const h = Math.min(20, Math.max(14, b.h));
    if (Math.hypot(cx + 267, cz + 86) < 8) { portaTorriani(M, city, ring, lo, hi, h); return; }
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], len = p.distanceTo(q);
      const piece = (t0, t1, y) => {
        if (t1 - t0 > 0.001) M.brick.wall(p.clone().lerp(q, t0), p.clone().lerp(q, t1), y, hi + h, rgb('#ffffff'), t0 * len / 3, t1 * len / 3, 0, (hi + h - y) / 3);
      };
      let from = 0;
      for (const [a, b] of city.openings(p.x, p.y, q.x, q.y)) {
        piece(from, a, lo - 0.3); piece(a, b, hi + 4.5); from = b;
      }
      piece(from, 1, lo - 0.3);
    }
    roof(M.tiles, M.plain, ring, [], hi + h, RED, { depth: 6, slope: 0.6, eave: 0.8 });
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], len = p.distanceTo(q);
      if (len < 6 || city.openings(p.x, p.y, q.x, q.y).length) continue;
      const d = q.clone().sub(p).divideScalar(len), m = p.clone().lerp(q, 0.5);
      for (const s of [0.08, -0.08]) {
        const x = m.x + d.y * s, z = m.y - d.x * s, w = 2.1;
        M.plain.quad([x - d.x * w, lo, z - d.y * w], [x + d.x * w, lo, z + d.y * w], [x + d.x * w, hi + 3.4, z + d.y * w], [x - d.x * w, hi + 3.4, z - d.y * w], DARK);
        for (let k = 0; k < 8; k++) {
          const a = k / 8 * Math.PI, c = (k + 1) / 8 * Math.PI;
          const P = t => [x + d.x * Math.cos(t) * w, hi + 3.4 + Math.sin(t) * w, z + d.y * Math.cos(t) * w];
          M.plain.tri([x, hi + 3.4, z], P(a), P(c), DARK); M.plain.tri([x, hi + 3.4, z], P(c), P(a), DARK);
        }
      }
    }
  } else if (id === 'sangiacomo') {
    // La facciata è la foto: dietro, un corpo più basso del suo profilo
    walls(M.stone, ring, lo - 0.3, lo + 10.3, rgb('#f3e3c6'), 4, 3, low(CREAM));
    roof(M.tiles, M.plain, ring, [], lo + 10.3, RED, { depth: 2, slope: 0.3, eave: 0.2 });
  } else if (id === 'stellini') {
    stellini(M, city, ring, lo, hi);
  } else if (id === 'francesco') {
    sanFrancesco(M, city, ring, lo, hi);
  } else if (id === 'castello') {
    // Palazzo cinquecentesco chiaro: basamento in pietra e tre piani di finestre
    // la facciata sul piazzale ha il suo modello (js/castello.js): qui gli altri tre lati
    const y0 = facciataNord(city, M), [mx, mz] = davanti(35.3, 0);
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], n = Math.max(1, Math.round(p.distanceTo(q) / 4.4));
      if (Math.hypot((p.x + q.x) / 2 - mx, (p.y + q.y) / 2 - mz) < 6) return;
      city.walls.add(p.x, p.y, q.x, q.y, [p.x, p.y, q.x, q.y]);
      M.stone.wall(p, q, lo - 0.3, y0 + 5.5, STONE, 0, n, 0, (y0 + 5.8 - lo) / 2.7, low(STONE));
      M.palace.wall(p, q, y0 + 5.5, y0 + 21.4, rgb('#fbf6ea'), 0, n, 0, 3);
    });
    for (const y of [5.5, 21])
      walls(M.plain, inflate(ring, 0.3), y0 + y, y0 + y + 0.4, STONE, 4, 1);
    roof(M.tiles, M.plain, ring, [], y0 + 21.4, TERRA, { depth: 12, slope: 0.4, eave: 0.9 });
    castello(M, lo, y0);
  } else if (id === 'contadinanza') {
    contadinanza(M, city, lo);
  } else if (id === 'duomo') {
    duomo(M, city, ring, lo);
  } else if (id === 'tempio') {
    walls(M.stone, ring, lo - 0.3, hi + 17, rgb('#ffffff'), 5, 3, low(WHITE));
    roof(M.tiles, M.plain, ring, [], hi + 17, TERRA, { depth: 6 });
    lathe(M.stone, cx, cz, hi + 17, [[13, 0], [13, 11]], WHITE, 24);
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2;
      lathe(M.plain, cx + Math.cos(a) * 13.4, cz + Math.sin(a) * 13.4, hi + 18, [[0.55, 0], [0.45, 9]], STONE, 8);
    }
    lathe(M.plain, cx, cz, hi + 28, [[14, 0], [13.6, 1], [12.4, 1.2], [11.6, 5], [9.4, 9], [6, 12], [2.4, 13.6], [2.4, 16.5], [0.2, 18]], rgb('#7d8f8a'), 24);
  }
}

function inflate(ring, d) {
  const c = ring.reduce((s, p) => s.add(p), new THREE.Vector2()).divideScalar(ring.length);
  return ring.map(p => p.clone().add(p.clone().sub(c).normalize().multiplyScalar(d)));
}

// Colonne, statue e fontana di Piazza Libertà (posizioni approssimate)
export function piazza(city, M) {
  terrace(city, M, figure);
  primoMaggio(city, M);
  torreAronco(city, M);
  salita(city, M);
  scalinata(city, M, foliage);
  portico(city, M);
  arcoBollani(city, M);
  sanGiacomo(city, M);
  tettoCampanile(city, M);
  giardinoDuomo(city, M);
  colle(city, M);
  belvedere(city, M);
  piazzale(city, M, city.prato_castello);
  torretta(city, M, city.buildings[15222]);
  grazie(city, M);
}

// Liceo classico Stellini, sulla Piazza I Maggio: corpo centrale in pietra chiara
// con balcone e frontone curvo, ali gialline, finestre ad arco al piano terra.
function stellini(M, city, ring, lo, hi) {
  const PIETRA = rgb('#e6dfce'), GIALLO = rgb('#e3cf9c'), CORNICE = rgb('#f1ecde'), VETRO = rgb('#39424a'), LEGNO = rgb('#4a3526');
  roof(M.tiles, M.plain, ring, [], hi + 16, TERRA, { depth: 7, slope: 0.4, eave: 0.8 });
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], len = p.distanceTo(q);
    if (len < 0.5) continue;
    const d = q.clone().sub(p).divideScalar(len), out = { x: -d.y, y: d.x };
    const front = out.x * -0.83 + out.y * 0.56 > 0.8 && len > 10;       // lato verso la piazza
    const centre = front && len > 18;
    const P = (t, y, off) => [p.x + d.x * t + out.x * off, hi + y, p.y + d.y * t + out.y * off];
    const rect = (mesh, t0, t1, y0, y1, color, off) =>
      mesh.quad(P(t0, y0, off), P(t1, y0, off), P(t1, y1, off), P(t0, y1, off), color);
    // mezzo disco (o arco ribassato) sopra una finestra o per il frontone
    const arch = (mesh, t, y, r, rise, color, off) => {
      for (let k = 0; k < 10; k++) {
        const a = k / 10 * Math.PI, b = (k + 1) / 10 * Math.PI;
        mesh.tri(P(t, y, off), P(t + Math.cos(b) * r, y + Math.sin(b) * rise, off), P(t + Math.cos(a) * r, y + Math.sin(a) * rise, off), color);
        mesh.tri(P(t, y, off), P(t + Math.cos(a) * r, y + Math.sin(a) * rise, off), P(t + Math.cos(b) * r, y + Math.sin(b) * rise, off), color);
      }
    };
    rect(M.stone, 0, len, lo - hi - 0.3, 6.6, PIETRA, 0);                  // piano terra in pietra
    rect(centre ? M.stone : M.plaster, 0, len, 6.6, 16, centre ? CORNICE : GIALLO, 0);
    for (const [y, h, off] of [[1.2, 0.35, 0.2], [6.6, 0.55, 0.35], [11.9, 0.3, 0.25], [15.4, 0.6, 0.45]])
      rect(M.plain, 0, len, y, y + h, CORNICE, off);
    const bays = Math.max(1, centre ? 5 : front ? 3 : Math.round(len / 3.6)), step = len / bays;
    for (let k = 0; k < bays; k++) {
      const t = step * (k + 0.5), w = Math.min(0.75, step * 0.3);
      // piano terra: ad arco con cornice
      arch(M.plain, t, 4.6, w + 0.25, w + 0.25, CORNICE, 0.05);
      rect(M.plain, t - w - 0.25, t + w + 0.25, 2.1, 4.6, CORNICE, 0.05);
      arch(M.plain, t, 4.6, w, w, VETRO, 0.1);
      rect(M.plain, t - w, t + w, 2.3, 4.6, VETRO, 0.1);
      // primo piano: finestre alte con timpano
      rect(M.plain, t - w - 0.2, t + w + 0.2, 7.5, 10.9, CORNICE, 0.05);
      rect(M.plain, t - w, t + w, 7.6, 10.7, centre ? LEGNO : VETRO, 0.1);
      rect(M.plain, t - w - 0.35, t + w + 0.35, 11, 11.3, CORNICE, 0.25);
      // secondo piano
      rect(M.plain, t - w - 0.15, t + w + 0.15, 12.55, 14.75, CORNICE, 0.05);
      rect(M.plain, t - w * 0.85, t + w * 0.85, 12.7, 14.6, VETRO, 0.1);
      if (centre) arch(M.plain, t, 14.6, w * 0.85, w * 0.6, VETRO, 0.1);
      for (const x of [-0.05, 0.05]) rect(M.plain, t + x - 0.03, t + x + 0.03, 7.6, 10.7, CORNICE, 0.12);
    }
    if (!front) continue;
    for (let k = 0; k <= bays; k++) {                                     // lesene
      const t = Math.min(len - 0.25, Math.max(0.25, step * k));
      rect(M.plain, t - 0.22, t + 0.22, 7.15, 15.4, CORNICE, centre ? 0.3 : 0.15);
    }
    if (!centre) continue;
    // balcone con balaustra sopra l'ingresso
    const balaustra = (t0, t1, y, off) => {
      rect(M.plain, t0, t1, y, y + 0.18, CORNICE, off);
      rect(M.plain, t0, t1, y + 1, y + 1.18, CORNICE, off);
      for (let t = t0 + 0.2; t < t1; t += 0.45) rect(M.plain, t - 0.09, t + 0.09, y + 0.18, y + 1, CORNICE, off);
    };
    const slab = [P(2, 7.15, 0), P(len - 2, 7.15, 0), P(len - 2, 7.15, 1.3), P(2, 7.15, 1.3)];
    M.plain.quad(...slab, STONE);
    M.plain.quad(...[...slab].reverse(), STONE);
    balaustra(2, len - 2, 7.15, 1.3);
    // frontone curvo e, dietro, la copertura scura
    rect(M.stone, len * 0.2, len * 0.8, 16, 17.4, CORNICE, 0.3);
    arch(M.stone, len / 2, 17.4, len * 0.3, 2.9, CORNICE, 0.3);
    arch(M.plain, len / 2, 17.4, len * 0.22, 2, PIETRA, 0.36);
    arch(M.plain, len / 2, 17.4, len * 0.36, 4.2, LEAD, -1.5);
    // scalinata e balaustra davanti
    for (let s = 0; s < 5; s++) {
      const y = 0.26 * (5 - s), t0 = len / 2 - 3, t1 = len / 2 + 3, o0 = 1.4 + s * 0.45, o1 = o0 + 0.45;
      M.plain.quad(P(t0, y, o0), P(t1, y, o0), P(t1, y, o1), P(t0, y, o1), STONE);
      rect(M.plain, t0, t1, y - 0.26, y, STONE, o1);
    }
    balaustra(-12, len / 2 - 3.5, 0.3, 7);
    balaustra(len / 2 + 3.5, len + 12, 0.3, 7);
  }
}

// Campanile del castello, dalle foto: fusto quadrato con due specchiature rosse
// per lato, cella con bifore, balaustra, tamburo ottagonale con oculi, cupola e angelo.
function angel(M, x, z, base, hi, turn) {
  const PIETRA = rgb('#cfcabd'), CHIARO = rgb('#e6e1d4'), ROSSO = rgb('#a9604a');
  const sides = [0, 1, 2, 3].map(i => {
    const a = turn + i * Math.PI / 2;
    return { n: [Math.cos(a), Math.sin(a)], u: [-Math.sin(a), Math.cos(a)] };
  });
  const block = (y, h, half, color, mat = 'stone') => box(M[mat], x, y, z, half * 2, h, half * 2, color, turn);
  // finestra ad arco appoggiata su un lato
  const arched = (s, half, off, y0, y1, w, color) => {
    const P = (t, y) => [x + s.n[0] * half + s.u[0] * (off + t), y, z + s.n[1] * half + s.u[1] * (off + t)];
    const tri = (a, b, c) => { M.plain.tri(a, b, c, color); M.plain.tri(a, c, b, color); };
    tri(P(-w, y0), P(w, y0), P(w, y1)); tri(P(-w, y0), P(w, y1), P(-w, y1));
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI, b = (k + 1) / 8 * Math.PI;
      tri(P(0, y1), P(Math.cos(a) * w, y1 + Math.sin(a) * w), P(Math.cos(b) * w, y1 + Math.sin(b) * w));
    }
  };
  const cornice = (y, half) => { block(y, 0.35, half + 0.25, CHIARO, 'plain'); block(y + 0.35, 0.35, half + 0.55, CHIARO, 'plain'); };
  let y = base;
  const shaft = hi - base + 17;
  block(y, shaft, 3.4, PIETRA);
  for (const s of sides) for (const o of [-1.35, 1.35]) {
    arched(s, 3.43, o, y + shaft - 12, y + shaft - 2.4, 0.95, CHIARO);
    arched(s, 3.46, o, y + shaft - 11.8, y + shaft - 2.4, 0.7, ROSSO);
  }
  y += shaft;
  cornice(y, 3.4); y += 0.7;
  block(y, 7, 3.2, PIETRA);                                   // cella campanaria
  for (const s of sides) for (const o of [-1.15, 1.15]) {
    arched(s, 3.23, o, y + 0.8, y + 4.6, 1, CHIARO);
    arched(s, 3.26, o, y + 0.9, y + 4.6, 0.75, DARK);
  }
  y += 7;
  cornice(y, 3.2); y += 0.7;
  for (const s of sides) {                                    // balaustra
    const at = t => [x + s.n[0] * 3.55 + s.u[0] * t, z + s.n[1] * 3.55 + s.u[1] * t];
    for (let t = -3.4; t <= 3.41; t += 0.68) { const [px, pz] = at(t); box(M.plain, px, y, pz, 0.2, 1, 0.2, CHIARO, turn); }
    const [mx, mz] = at(0);
    box(M.plain, mx, y + 1, mz, 0.3, 0.25, 7.3, CHIARO, turn);
  }
  lathe(M.stone, x, z, y, [[2.6, 0], [2.6, 4.6], [3, 4.8], [2.5, 5.1]], PIETRA, 8, turn + Math.PI / 8);
  for (const s of sides) disc(M.plain, x + s.n[0] * 2.46, y + 2.6, z + s.n[1] * 2.46, s.n[0], s.n[1], 0.6, DARK);
  y += 5.1;
  lathe(M.plain, x, z, y, [[2.45, 0], [2.6, 1], [2.3, 2.2], [1.5, 3.1], [0.45, 3.6], [0.35, 4.3], [0.01, 4.4]], LEAD, 16);
  figure(M.plain, x, z, y + 4.3, 3.8, GOLD, true);
}

// Piazza I Maggio: vasca ovale con il bordo di sassi e la roccia al centro,
// collinetta erbosa e panchine di pietra
function primoMaggio(city, M) {
  const cx = 179, cz = -317, R = 10.5, SASSO = rgb('#8f8a7e'), ROCCIA = rgb('#4f4a41'), FONDO = rgb('#d8cfb4');
  const at = (x, z) => city.height(x, z), y = at(cx, cz);
  // il fondo segue il terreno punto per punto, altrimenti spunta l'acqua disegnata sotto
  const bed = (i, k) => {
    const d = R * i / 6, a = k / 40 * Math.PI * 2, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    return [x, at(x, z) + 0.12, z];
  };
  for (let i = 0; i < 6; i++)
    for (let k = 0; k < 40; k++) {
      M.plain.tri(bed(i, k), bed(i, k + 1), bed(i + 1, k + 1), FONDO);
      M.plain.tri(bed(i, k), bed(i + 1, k + 1), bed(i + 1, k), FONDO);
    }
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) {
    const a = i / 90 * Math.PI * 2, x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R;
    box(M.stone, x, at(x, z), z, 0.75, 0.35 + rnd() * 0.45, 0.55 + rnd() * 0.3, SASSO, a + rnd());
  }
  for (let i = 0; i < 14; i++) {
    const x = cx + (rnd() - 0.5) * 3, z = cz + (rnd() - 0.5) * 3, h = 0.5 + rnd() * 1.6;
    lathe(M.stone, x, z, y, [[0.8, 0], [0.55, h * 0.6], [0.25, h], [0.01, h + 0.15]], ROCCIA, 5, rnd() * 3);
  }
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + 0.3, x = cx + Math.cos(a) * 18, z = cz + Math.sin(a) * 18;
    box(M.stone, x, at(x, z) + 0.4, z, 0.6, 0.18, 2.2, rgb('#e3ddcd'), a);
    for (const s of [-0.8, 0.8])
      box(M.stone, x - Math.sin(a) * s, at(x, z), z + Math.cos(a) * s, 0.45, 0.4, 0.3, STONE, a);
  }
  // collinetta
  const m = city.mound, rings = 10, sides = 40;
  const P = (i, k) => {
    const d = m.r * i / rings, a = k / sides * Math.PI * 2, x = m.x + Math.cos(a) * d, z = m.z + Math.sin(a) * d;
    return [x, at(x, z) + 0.04, z];
  };
  const uv = (...v) => v.flatMap(p => [p[0] / 2.5, p[2] / 2.5]);
  for (let i = 0; m.r && i < rings; i++)
    for (let k = 0; k < sides; k++) {
      const a = P(i, k), b = P(i, k + 1), c = P(i + 1, k + 1), d = P(i + 1, k);
      M.lawn.tri(a, b, c, rgb('#ffffff'), uv(a, b, c));
      M.lawn.tri(a, c, d, rgb('#ffffff'), uv(a, c, d));
    }
}

// Porticato del Lippomano: sul lato destro salendo, a tratti separati da
// pilastri, archi trilobati in mattoni su colonnine, sopra un muretto in pietra
function portico(city, M) {
  const line = [[29, -80], [39, -82], [52, -87], [59, -91], [66, -98], [82, -116], [88, -126], [91, -131], [92, -139]];
  const len = [0];
  for (let i = 1; i < line.length; i++) len.push(len[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const total = len[len.length - 1];
  // punto a s metri lungo la strada, spostato di off verso destra
  const at = (s, off) => {
    let i = 1;
    while (i < line.length - 1 && len[i] < s) i++;
    const [ax, az] = line[i - 1], [bx, bz] = line[i], l = len[i] - len[i - 1], t = (s - len[i - 1]) / l;
    return [ax + (bx - ax) * t - (bz - az) / l * off, az + (bz - az) * t + (bx - ax) / l * off];
  };
  const FRONT = 3.5, BACK = 7.4, MURETTO = 0.7, BRICK = rgb('#e9c4a8'), PIETRA = rgb('#cfcabd'), CALCE = rgb('#f3ead2'), ROSSO = rgb('#8e2f28');
  const TRATTI = 5, L = total / TRATTI;
  const V = (p, y) => [p[0], y, p[1]];
  // muri pieni che valgono anche accanto ai gradini (keep)
  const wall = (p, q, extra) => {
    const seg = Object.assign([p[0], p[1], q[0], q[1]], { open: [], solid: true, keep: true }, extra);
    city.walls.add(...seg, seg);
  };
  // dove a piedi si cammina sopra il terreno: rettangolo da a verso b, largo quanto il portico
  const piano = (a, b, ya, yb) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    (city.stairs ||= []).push({ a: [a[0] - u[0] * 0.15, a[1] - u[1] * 0.15], u, out: [-u[1], u[0]], len: l + 0.3, reach: BACK - FRONT,
      y: s => ya + (yb - ya) * Math.max(0, Math.min(1, (s - 0.15) / l)) });
  };
  for (let k = 0; k < TRATTI; k++) {
    const s0 = k * L, s1 = s0 + L, road = s => city.height(...at(s, 0));
    const r0 = road(s0), r1 = road(s1);
    const floor = s => r0 + (r1 - r0) * (s - s0) / L + 1.1, H = k % 2 ? 4.1 : 3.7;
    const bays = Math.round(L / 2.3), w = (L - 0.8) / bays, steps = Math.ceil(L / 1.5);
    for (let j = 0; j < steps; j++) {                    // muretto, pavimento, fondo, soffitto e tetto
      const a = s0 + j * L / steps, b = s0 + (j + 1) * L / steps;
      const fa = at(a, FRONT), fb = at(b, FRONT), ba = at(a, BACK), bb = at(b, BACK);
      const ya = floor(a), yb = floor(b);
      piano(fa, fb, ya, yb);
      M.stone.quad(V(fa, city.height(...fa) - 0.5), V(fb, city.height(...fb) - 0.5), V(fb, yb), V(fa, ya), rgb('#8f897c'));
      M.stone.quad(V(fa, ya), V(fb, yb), V(bb, yb), V(ba, ya), PIETRA);
      M.plaster.quad(V(ba, city.height(...ba) - 0.5), V(bb, city.height(...bb) - 0.5), V(bb, yb + H), V(ba, ya + H), CALCE);
      M.plain.quad(V(fa, ya + H), V(fb, yb + H), V(bb, yb + H), V(ba, ya + H), rgb('#7a5c42'));
      const ma = at(a, (FRONT + BACK) / 2), mb = at(b, (FRONT + BACK) / 2), ea = at(a, FRONT - 0.45), eb = at(b, FRONT - 0.45);
      const ga = at(a, BACK + 0.45), gb = at(b, BACK + 0.45), u = (b - a) / 2.4;
      M.tiles.quad(V(ea, ya + H - 0.1), V(eb, yb + H - 0.1), V(mb, yb + H + 1.2), V(ma, ya + H + 1.2), TERRA, [0, 0, u, 0, u, 1.2, 0, 1.2]);
      M.tiles.quad(V(ga, ya + H - 0.1), V(gb, yb + H - 0.1), V(mb, yb + H + 1.2), V(ma, ya + H + 1.2), TERRA, [0, 0, u, 0, u, 1.2, 0, 1.2]);
    }
    for (let j = 0; j <= bays; j++) {                    // colonnine
      const s = s0 + 0.4 + j * w, [x, z] = at(s, FRONT + 0.18);
      const m = city.prova ? MURETTO : 0;                // le colonne stanno sopra il muretto
      lathe(M.plain, x, z, floor(s) + m, [[0.22, 0], [0.22, 0.15], [0.13, 0.25], [0.11, H * 0.52 - m], [0.26, H * 0.58 - m], [0.26, H * 0.62 - m]], PIETRA, 10);
    }
    if (city.prova)
      for (let j = 0; j < steps; j++) {                  // muretto fra le colonne, con la copertina
        const a = s0 + j * L / steps, b = s0 + (j + 1) * L / steps, p = at(a, FRONT + 0.18), q = at(b, FRONT + 0.18);
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]), turn = Math.atan2(q[1] - p[1], q[0] - p[0]), y = (floor(a) + floor(b)) / 2;
        box(M.stone, (p[0] + q[0]) / 2, y - 0.08, (p[1] + q[1]) / 2, l + 0.03, MURETTO, 0.36, rgb('#8f897c'), turn);
        box(M.plain, (p[0] + q[0]) / 2, y + MURETTO - 0.08, (p[1] + q[1]) / 2, l + 0.04, 0.08, 0.46, PIETRA, turn);
      }
    for (let j = 0; j < bays; j++) {                     // archi trilobati, con spessore
      const n = 20, pts = [];
      for (let m = 0; m <= n; m++) {
        const t = m / n, u = Math.abs(t * 2 - 1), v = (u - 0.72) / 0.28;
        let lobe = u < 0.45 ? 0.6 + 0.4 * (1 - Math.pow(u / 0.45, 1.4)) : 0.25 + 0.45 * Math.sqrt(Math.max(0, 1 - v * v));
        if (city.prova && u > 0.86) lobe *= (1 - u) / 0.14;                // l'arco posa sul capitello
        const s = s0 + 0.4 + (j + t) * w;
        pts.push({ s, y: floor(s) + H * 0.62 + H * 0.26 * lobe, top: floor(s) + H });
      }
      for (let m = 0; m < n; m++) {
        const a = pts[m], b = pts[m + 1];
        for (const off of [FRONT, FRONT + 0.36])
          M.brick.quad(V(at(a.s, off), a.y), V(at(b.s, off), b.y), V(at(b.s, off), b.top), V(at(a.s, off), a.top), BRICK);
        M.plain.quad(V(at(a.s, FRONT), a.y), V(at(b.s, FRONT), b.y), V(at(b.s, FRONT + 0.36), b.y), V(at(a.s, FRONT + 0.36), a.y), rgb('#b5775a'));
      }
    }
    // pilastri di testa, lanterna e panchine rosse
    for (const s of [s0 + 0.2, s1 - 0.2]) {
      const [x, z] = at(s, FRONT + 0.2), [x2, z2] = at(s + 0.3, FRONT + 0.2), y = city.height(x, z) - 0.5;
      box(M.brick, x, y, z, 0.5, floor(s) + H - y, 0.6, BRICK, Math.atan2(z2 - z, x2 - x));
    }
    for (const t of [0.3, 0.7]) {
      const s = s0 + L * t, dal = city.prova ? 0.55 : 0.35, [x, z] = at(s, BACK - dal), [x2, z2] = at(s + 0.3, BACK - dal), turn = Math.atan2(z2 - z, x2 - x);
      box(M.plain, x, floor(s) + 0.45, z, 1.6, 0.08, 0.45, ROSSO, turn);
      if (!city.prova) { box(M.plain, x, floor(s) + 0.6, z, 1.6, 0.4, 0.07, ROSSO, turn); continue; }
      const [sx, sz] = at(s, BACK - dal + 0.2);                          // schienale dietro, e le gambe
      box(M.plain, sx, floor(s) + 0.6, sz, 1.6, 0.4, 0.07, ROSSO, turn);
      for (const k of [-0.65, 0.65]) {
        const [gx, gz] = at(s + k, BACK - dal);
        box(M.plain, gx, floor(s) - 0.05, gz, 0.08, 0.5, 0.4, DARK, turn);
      }
    }
    const [lx, lz] = at(s0 + 0.2, FRONT - 0.55), ly = floor(s0) + H - 0.5;
    box(M.plain, lx, ly, lz, 0.28, 0.42, 0.28, DARK);
    box(M.plain, lx, ly + 0.42, lz, 0.4, 0.1, 0.4, DARK);
    wall(at(s0, FRONT), at((s0 + s1) / 2, FRONT)); wall(at((s0 + s1) / 2, FRONT), at(s1, FRONT));
    wall(at(s0, BACK), at((s0 + s1) / 2, BACK)); wall(at((s0 + s1) / 2, BACK), at(s1, BACK));
  }
  // in fondo, verso Piazza Libertà, i gradini per salire: senza, il pavimento restava sospeso sul vuoto.
  // Il bordo in cima ferma bici e mezzi, a piedi si passa
  {
    const y1 = city.height(...at(0, 0)) + 1.1, mezzo = (FRONT + BACK) / 2;
    let n = 7;
    for (let giro = 0; giro < 2; giro++) n = Math.max(1, Math.ceil((y1 - city.height(...at(-n * 0.32, mezzo))) / 0.17));
    const D = n * 0.32, y0 = city.height(...at(-D, mezzo)), alzata = (y1 - y0) / n;
    const turn = Math.atan2(line[1][1] - line[0][1], line[1][0] - line[0][0]);
    for (let j = 0; j < n; j++) {
      const [x, z] = at(-D + (j + 0.5) * 0.32, mezzo), top = y0 + (j + 1) * alzata;
      box(M.stone, x, y0 - 0.6, z, 0.32, top - y0 + 0.54, BACK - FRONT, rgb('#8f897c'), turn);
      box(M.plain, x, top - 0.06, z, 0.36, 0.06, BACK - FRONT, PIETRA, turn);
    }
    piano(at(-D, FRONT), at(0, FRONT), y0, y1);
    wall(at(-D, FRONT), at(0, FRONT)); wall(at(-D, BACK), at(0, BACK));
    wall(at(0, FRONT), at(0, BACK), { step: true, keep: false });
    // in cima al portico il pavimento si chiude fino a terra
    if (!city.prova) {
    const a = at(total, FRONT), b = at(total, BACK), y = city.height(...at(total, 0)) + 1.1;
    M.stone.quad(V(a, city.height(...a) - 0.5), V(b, city.height(...b) - 0.5), V(b, y), V(a, y), rgb('#8f897c'));
    M.stone.quad(V(a, y), V(b, y), V(b, city.height(...b) - 0.5), V(a, city.height(...a) - 0.5), rgb('#8f897c'));
    wall(a, b);
    }
  }
  // in cima, il corpo in mattoni con l'arco acuto e lo stemma
  const p = at(total, FRONT), q = at(total + 3.6, FRONT), turn = Math.atan2(q[1] - p[1], q[0] - p[0]);
  const c = at(total + 1.8, FRONT + 1.6), y = city.height(...at(total, 0)) - 0.3;
  if (!city.prova) box(M.brick, c[0], y, c[1], 3.6, 7, 3, BRICK, turn);
  else {
    // il corpo è passante: due spalle, il volume sopra, il pavimento che continua e i gradini per scendere
    const fine = total + 3.6, piano0 = city.height(...at(total, 0)) + 1.1, mezzo = (FRONT + BACK) / 2;
    for (const [o, sp] of [[FRONT + 0.35, 0.5], [BACK - 0.25, 0.5]]) {
      const [x, z] = at(total + 1.8, o);
      box(M.brick, x, y, z, 3.6, piano0 + 3.2 - y, sp, BRICK, turn);
    }
    const [hx, hz] = at(total + 1.8, mezzo + 0.05);
    box(M.brick, hx, piano0 + 3.2, hz, 3.6, y + 7 - piano0 - 3.2, BACK - FRONT - 0.1, BRICK, turn);
    const [px, pz] = at(total + 1.8, mezzo);
    box(M.stone, px, y - 0.3, pz, 3.6, piano0 - y + 0.3, BACK - FRONT, PIETRA, turn);
    piano(at(total, FRONT), at(fine, FRONT), piano0, piano0);
    let n = 7;
    for (let giro = 0; giro < 2; giro++) n = Math.max(1, Math.ceil((piano0 - city.height(...at(fine + n * 0.32, mezzo))) / 0.17));
    const D = n * 0.32, y0 = city.height(...at(fine + D, mezzo)), alzata = (piano0 - y0) / n;
    for (let j = 0; j < n; j++) {
      const [x, z] = at(fine + D - (j + 0.5) * 0.32, mezzo), top = y0 + (j + 1) * alzata;
      box(M.stone, x, y0 - 0.6, z, 0.34, top - y0 + 0.6, BACK - FRONT, rgb('#8f897c'), turn);
    }
    piano(at(fine, FRONT), at(fine + D, FRONT), piano0, y0);
    wall(at(total, FRONT), at(fine + D, FRONT)); wall(at(total, BACK), at(fine + D, BACK));
  }
  roof(M.tiles, M.plain, oriented([at(total, FRONT + 0.1), at(total + 3.6, FRONT + 0.1), at(total + 3.6, FRONT + 3.1), at(total, FRONT + 3.1)].flat(), false), [], y + 7, TERRA, { depth: 1.6, slope: 0.6, eave: 0.4 });
  const f = off => [at(total + 1.8 - off, FRONT - 0.15), at(total + 1.8 + off, FRONT - 0.15)];
  const [a0, a1] = f(0.8), apex = at(total + 1.8, FRONT - 0.15);
  M.plain.quad(V(a0, y + 0.3), V(a1, y + 0.3), V(a1, y + 2.7), V(a0, y + 2.7), rgb('#2a2420'));
  M.plain.tri(V(a0, y + 2.7), V(a1, y + 2.7), V(apex, y + 4), rgb('#2a2420'));
  const [e0, e1] = f(0.35);
  M.plain.quad(V(e0, y + 4.8), V(e1, y + 4.8), V(e1, y + 5.9), V(e0, y + 5.9), WHITE);
  if (!city.prova) for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0]]) {
    const corners = [at(total, FRONT), at(total + 3.6, FRONT), at(total + 3.6, FRONT + 3.1), at(total, FRONT + 3.1)];
    wall(corners[i], corners[j]);
  }

  // pavimento: fascia di cubetti rossastri, ciottoli ai lati, cordoli in pietra
  const whole = [[22, -80], ...line, [92, -146], [91, -152], [88, -157], [72, -178]];
  for (let i = 0; i + 1 < whole.length; i++) {
    const [ax, az] = whole[i], [bx, bz] = whole[i + 1], l = Math.hypot(bx - ax, bz - az), steps = Math.ceil(l);
    const nx = -(bz - az) / l, nz = (bx - ax) / l;
    for (let j = 0; j < steps; j++) {
      const t0 = j / steps - 0.02, t1 = (j + 1) / steps + 0.02;
      const P = (t, off) => { const x = ax + (bx - ax) * t + nx * off, z = az + (bz - az) * t + nz * off; return [x, city.height(x, z) + 0.11, z]; };
      const strip = (mesh, o0, o1, color) => mesh.quad(P(t0, o0), P(t1, o0), P(t1, o1), P(t0, o1), color);
      strip(M.stone, -1.6, 1.6, rgb('#c98d7c'));
      for (const s of [-1, 1]) { strip(M.stone, s * 1.75, s * 3, rgb('#9a9a8c')); strip(M.plain, s * 1.6, s * 1.75, rgb('#c9c4b6')); }
    }
  }
}

// Salita al Castello: dal lato del colle, muro in pietra con la siepe
function salita(city, M) {
  let seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const linee = [];
  for (const r of city.roads) {
    if (city.names[r.name] !== 'Salita al Castello') continue;
    const p = r.pts;
    let linea = [];
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], len = Math.hypot(bx - ax, bz - az);
      if (len < 1.5) continue;
      if (Math.hypot((ax + bx) / 2 - 55, (az + bz) / 2 + 110) > 70) { if (linea.length) linee.push(linea); linea = []; continue; }
      let nx = -(bz - az) / len, nz = (bx - ax) / len;
      if (nx * (48 - ax) + nz * (-146 - az) < 0) { nx = -nx; nz = -nz; }      // verso il Castello
      const off = r.w / 2 + 0.7, q = [ax + nx * off, az + nz * off], fine = [bx + nx * off, bz + nz * off];
      // in curva i due tratti si incontrano in un punto solo
      const prima = linea[linea.length - 1];
      if (prima && Math.hypot(prima[0] - q[0], prima[1] - q[1]) < 3) linea[linea.length - 1] = [(prima[0] + q[0]) / 2, (prima[1] + q[1]) / 2];
      else { if (linea.length) linee.push(linea); linea = [q]; }
      linea.push(fine);
    }
    if (linea.length) linee.push(linea);
  }
  // le strade della salita sono più d'una: i muri che si toccano diventano uno solo
  const vicini = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 3;
  for (let i = 0; i < linee.length; i++)
    for (let j = 0; j < linee.length; j++) {
      const a = linee[i], b = linee[j];
      if (i === j || !vicini(a[a.length - 1], b[0])) continue;
      const [u, v] = [a[a.length - 1], b[0]];
      a.splice(a.length - 1, 1, [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2], ...b.slice(1));
      linee.splice(j, 1); i = -1; break;
    }
  // lascia liberi gli incroci e la scalinata
  const libero = (x, z) => !city.onRoad(x, z) && !inScala(x, z, 0.9) && !inSlargo(x, z);
  for (const linea of linee)
    for (const t of tratti(infittisci(linea), libero)) {
      const lati = fili(t, 0.5);
      const basso = t.map((p, i) => Math.min(city.height(...p), city.height(...lati[i][0]), city.height(...lati[i][1])) - 0.6);
      // il muro regge il colle: alto quanto il terreno subito dietro
      const alto = liscia(t.map(([x, z]) => {
        const nx = 48 - x, nz = -146 - z, l = Math.hypot(nx, nz), y = city.height(x, z) - 0.3;
        return y + Math.max(1.7, Math.min(4.5, city.slope0(x + nx / l * 2.5, z + nz / l * 2.5) - y + 0.3));
      }), 8);
      muroContinuo(M.stone, t, 0.5, basso, alto, rgb('#9a9384'));
      muroContinuo(M.lawn, t, 0.8, alto, alto.map(y => y + 0.25), rgb('#ffffff'));   // erba in cima
      for (let k = 0; k + 1 < t.length; k++) {
        const [x0, z0] = t[k], [x1, z1] = t[k + 1];
        if (k % 4 < 2) foliage(M.plain, x0, z0, x1, z1, (alto[k] + alto[k + 1]) / 2 - 0.25, rnd);
        city.walls.add(x0, z0, x1, z1, [x0, z0, x1, z1]);
      }
    }
}

// fogliame: tanti piccoli rombi di verdi diversi, visibili da entrambi i lati
function foliage(mesh, x0, z0, x1, z1, y, rnd) {
  const greens = ['#35501f', '#47662a', '#5a7a33', '#2c441c', '#6b8a3c'].map(rgb);
  const count = Math.ceil(Math.hypot(x1 - x0, z1 - z0) * 220);
  for (let k = 0; k < count; k++) {
    const t = rnd(), cx = x0 + (x1 - x0) * t + (rnd() - 0.5) * 0.65, cz = z0 + (z1 - z0) * t + (rnd() - 0.5) * 0.65;
    const cy = y + rnd() * 0.85, a = rnd() * Math.PI, r = 0.045 + rnd() * 0.05, dx = Math.cos(a) * r, dz = Math.sin(a) * r;
    const q = [[cx - dx, cy, cz - dz], [cx, cy - r, cz], [cx + dx, cy, cz + dz], [cx, cy + r, cz]];
    const col = greens[Math.floor(rnd() * greens.length)];
    mesh.quad(q[0], q[1], q[2], q[3], col);
    mesh.quad(q[3], q[2], q[1], q[0], col);
  }
}

// San Francesco: corpo basso sulla pianta, navata alta dietro la facciata e
// campanile in mattoni. Tutto resta sotto il profilo della foto di Piazza Venerio.
function sanFrancesco(M, city, ring, lo, hi) {
  const p = [51.6, 249.6], q = [41.2, 231.1], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], n = [d[1], -d[0]];   // lungo la facciata, verso l'interno
  const at = (u, v, y) => [p[0] + d[0] * u + n[0] * v, y, p[1] + d[1] * u + n[1] * v];
  const y0 = Math.min(city.height(...p), city.height(...q)), turn = Math.atan2(d[1], d[0]);
  const GREY = rgb('#a9a398'), BRICK = rgb('#d9a68c');
  const block = (mesh, u0, u1, v0, v1, a, b, color) => {
    const [x, , z] = at((u0 + u1) / 2, (v0 + v1) / 2, 0);
    box(mesh, x, a, z, u1 - u0, b - a, v1 - v0, color, turn);
  };
  walls(M.stone, ring, lo - 0.3, hi + 9.3, GREY, 5, 3);
  roof(M.tiles, M.plain, ring, [], hi + 9.3, TERRA, { depth: 1.8, slope: 0.25, eave: 0.2 });
  block(M.stone, 0.8, 6.4, 2.4, 23, y0 + 9, y0 + 12.5, GREY);                // navata laterale sinistra
  block(M.stone, 6.5, 15.9, 0.4, 53, y0 + 9, y0 + 14.6, GREY);               // navata centrale
  const eave = y0 + 14.6, top = y0 + 17.2;
  for (const u of [6.5, 15.9]) {
    M.tiles.quad(at(u, 0.4, eave), at(u, 53, eave), at(11.2, 53, top), at(11.2, 0.4, top), TERRA, [0, 0, 22, 0, 22, 2.2, 0, 2.2]);
  }
  for (const v of [0.4, 53]) M.stone.quad(at(6.5, v, eave), at(15.9, v, eave), at(11.2, v, top), at(11.2, v, top), GREY);

  // campanile: circa 7 m di lato, 31 di altezza, a destra del corpo centrale
  block(M.brick, 16.2, 23.2, 10, 17, y0, y0 + 25, BRICK);
  block(M.stone, 16, 23.4, 9.8, 17.2, y0 + 25, y0 + 25.5, STONE);
  block(M.brick, 16.4, 23, 10.2, 16.8, y0 + 25.5, y0 + 30, BRICK);
  block(M.stone, 16, 23.4, 9.8, 17.2, y0 + 30, y0 + 30.4, STONE);
  for (const c of [-0.75, 0.75]) {                                            // bifora su ogni lato
    block(M.plain, 19.2 + c, 20.2 + c, 10.1, 16.9, y0 + 26.2, y0 + 29, DARK);
    block(M.plain, 16.3, 23.1, 13 + c, 14 + c, y0 + 26.2, y0 + 29, DARK);
  }
  const apex = at(19.7, 13.5, y0 + 32.2);
  const corner = [[16, 9.8], [23.4, 9.8], [23.4, 17.2], [16, 17.2]].map(([u, v]) => at(u, v, y0 + 30.4));
  corner.forEach((a, i) => M.tiles.quad(a, corner[(i + 1) % 4], apex, apex, TERRA, [0, 0, 3, 0, 1.5, 1.8, 1.5, 1.8]));

  city.walls.add(p[0], p[1], q[0], q[1], [p[0], p[1], q[0], q[1]]);           // non si attraversa la facciata
}

// Loggia del Lionello: i tre lati verso fuori sono foto con gli archi bucati.
// Qui c'è quello che si vede attraverso: pavimento in pietra alla quota della
// balaustra, soffitto a travi, colonne in fila con quelle della facciata e, sul
// fondo, il muro a fasce chiare.
function lionello(M, city, ring, lo) {
  // angoli della pianta: A e B sul retro, D e C sulla fronte
  const near = (x, z) => ring.reduce((m, p) => Math.hypot(p.x - x, p.y - z) < Math.hypot(m.x - x, m.y - z) ? p : m);
  const A = near(-26.3, -17.9), B = near(6.6, -2.3), D = near(-17.7, -35.8);
  const at = (u, v) => new THREE.Vector2(A.x + (B.x - A.x) * u + (D.x - A.x) * v, A.y + (B.y - A.y) * u + (D.y - A.y) * v);
  const inner = sheet(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const V = (u, v, y) => { const p = at(u, v); return [p.x, y, p.y]; };
  const flat = (u0, u1, v0, v1, y, color) => inner.quad(V(u0, v0, y), V(u1, v0, y), V(u1, v1, y), V(u0, v1, y), color);
  const side = (u0, v0, u1, v1, y0, y1, color) => inner.quad(V(u0, v0, y0), V(u1, v1, y0), V(u1, v1, y1), V(u0, v0, y1), color);
  const floor = lo + 1.6, ceil = lo + 6.7, top = lo + 14.8;

  const PIETRA = [rgb('#bdb3a4'), rgb('#b2a899')];
  for (let i = 0; i < 30; i++)
    for (let j = 0; j < 16; j++) flat(i / 30, (i + 1) / 30, j / 16, (j + 1) / 16, floor, PIETRA[(i + j) % 2]);
  flat(0, 1, 0, 1, ceil, rgb('#7d6248'));
  for (let i = 1; i < 30; i++) {                                     // travi
    flat(i / 30 - 0.004, i / 30 + 0.004, 0, 1, ceil - 0.25, rgb('#54402f'));
    side(i / 30 - 0.004, 0, i / 30 - 0.004, 1, ceil - 0.25, ceil, rgb('#634c39'));
    side(i / 30 + 0.004, 0, i / 30 + 0.004, 1, ceil - 0.25, ceil, rgb('#634c39'));
  }
  // muro di fondo a fasce bianche e rosa, con le porte
  const BANDS = [rgb('#cfc6b6'), rgb('#bfa593')], BACK = 0.1;
  for (let k = 0, y = floor; y < ceil - 0.01; k++, y += 0.34) side(0, BACK, 1, BACK, y, Math.min(ceil, y + 0.34), BANDS[k % 2]);
  for (const u of [0.18, 0.39, 0.61, 0.82]) {
    side(u - 0.025, BACK + 0.004, u + 0.025, BACK + 0.004, floor, floor + 2.7, rgb('#d8d0c0'));
    side(u - 0.018, BACK + 0.008, u + 0.018, BACK + 0.008, floor, floor + 2.5, rgb('#3d3128'));
  }
  // colonne interne, allineate a quelle della facciata lunga
  const column = p => lathe(M.plain, p.x, p.y, floor,
    [[0.34, 0], [0.34, 0.2], [0.2, 0.35], [0.17, ceil - floor - 0.7], [0.34, ceil - floor - 0.35], [0.36, ceil - floor]], rgb('#d9d3c6'), 12);
  for (let k = 1; k < 10; k++) column(at(k / 10, 0.52));

  // zoccolo fino a terra, retro e tetto
  const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
  corners.forEach(([u, v], i) => {
    const [u1, v1] = corners[(i + 1) % 4], a = at(u, v), b = at(u1, v1);
    M.stone.wall(a, b, lo - 1.2, floor, STONE);
  });
  gradinataLionello(M, city, at, floor, lo);
  walls(M.stripes, [A, B], floor, top, rgb('#e8e2d6'), 4, 4);
  const roofAt = p => [p.x, top, p.y];
  M.stone.quad(roofAt(at(0, 0)), roofAt(at(1, 0)), roofAt(at(1, 1)), roofAt(at(0, 1)), STONE);
  // nella prova non ci sono le foto: i tre fronti aperti sono modellati
  if (city.prova) {
    const centro = at(0.5, 0.5);
    for (const [a, b, campate, fronte] of [[at(0, 1), at(1, 1), 9, true], [at(0, 0), at(0, 1), 5], [at(1, 1), at(1, 0), 5]])
      fronteLionello(M, a, b, centro, campate, fronte, floor, ceil, top);
  }
  return inner;
}

// Un fronte della Loggia: archi acuti su colonne, fasce bianche e rosa, finestre gotiche (al centro
// del fronte lungo il gruppo di cinque col poggiolo), cornice; le proporzioni sono lette dalle foto
function fronteLionello(M, a, b, centro, campate, lungo, floor, ceil, top) {
  const len = a.distanceTo(b), ux = (b.x - a.x) / len, uz = (b.y - a.y) / len;
  let nx = uz, nz = -ux;
  if ((a.x + b.x - 2 * centro.x) * nx + (a.y + b.y - 2 * centro.y) * nz < 0) { nx = -nx; nz = -nz; }   // verso fuori
  const BIANCO = rgb('#ddd7ca'), ROSA = rgb('#c39584'), CHIARO = rgb('#e9e4d8'), VETRO = rgb('#2e3136');
  const P = (s, y, o = 0) => [a.x + ux * s + nx * o, y, a.y + uz * s + nz * o];
  const pezzo = (s0, s1, b0, b1, t0, t1, colore, o = 0) => M.plain.quad(P(s0, b0, o), P(s1, b1, o), P(s1, t1, o), P(s0, t0, o), colore);
  const acuto = t => Math.sqrt(Math.max(0, 1 - ((Math.abs(t) + 0.5) / 1.5) ** 2) / (8 / 9));      // 0 ai lati, 1 in chiave
  const campata = len / campate, imposta = ceil - 1.9, alto = 1.6, piede = ceil + 0.3;
  for (let i = 0; i < campate; i++)
    for (let k = 0; k < 10; k++) {
      const s = i * campata + k * campata / 10, t = s + campata / 10;
      const ya = imposta + alto * acuto(k / 5 - 1), yb = imposta + alto * acuto((k + 1) / 5 - 1);
      pezzo(s, t, ya, yb, piede, piede, BIANCO);
      pezzo(s, t, ya, yb, ya + 0.2, yb + 0.2, CHIARO, 0.04);
    }
  for (let i = 0; i <= campate; i++) {
    const [x, , z] = P(i * campata, 0, -0.1);
    lathe(M.plain, x, z, floor, [[0.34, 0], [0.34, 0.2], [0.2, 0.35], [0.17, imposta - floor - 0.5], [0.34, imposta - floor - 0.12], [0.36, imposta - floor]], CHIARO, 12);
  }
  // parapetto a colonnine, aperto al centro del fronte lungo, dove arriva la scalinata
  for (let i = 0; i < campate; i++) {
    if (lungo && Math.abs(i - (campate - 1) / 2) <= 1) continue;
    pezzo(i * campata + 0.3, (i + 1) * campata - 0.3, floor + 0.85, floor + 0.85, floor + 1, floor + 1, CHIARO, -0.1);
    for (let s = i * campata + 0.45; s < (i + 1) * campata - 0.4; s += 0.35) pezzo(s, s + 0.1, floor, floor, floor + 0.85, floor + 0.85, CHIARO, -0.1);
  }
  for (let k = 0, y = piede; y < top - 0.01; k++, y += 0.34) pezzo(0, len, y, y, Math.min(top, y + 0.34), Math.min(top, y + 0.34), k % 2 ? ROSA : BIANCO);
  const finestra = (s, w, y0, y1) => {
    for (let k = 0; k < 6; k++) {
      const l = s - w / 2 + k * w / 6, r = l + w / 6, h = acuto(k / 3 - 1), j = acuto((k + 1) / 3 - 1);
      pezzo(l - 0.06, r + 0.06, y0 - 0.12, y0 - 0.12, y1 + h * w + 0.14, y1 + j * w + 0.14, CHIARO, 0.03);
      pezzo(l, r, y0, y0, y1 + h * w, y1 + j * w, VETRO, 0.06);
    }
  };
  const davanzale = ceil + 2.4, architrave = ceil + 4.6;
  if (lungo) {
    for (let k = -2; k <= 2; k++) finestra(len / 2 + k * 0.95, 0.7, davanzale, architrave);
    pezzo(len / 2 - 2.9, len / 2 + 2.9, davanzale - 0.35, davanzale - 0.35, davanzale - 0.1, davanzale - 0.1, CHIARO, 0.5);
    for (let s = len / 2 - 2.8; s < len / 2 + 2.9; s += 0.35) pezzo(s, s + 0.1, davanzale - 0.1, davanzale - 0.1, davanzale + 0.65, davanzale + 0.65, CHIARO, 0.48);
    for (const q of [0.14, 0.86]) for (const o of [-0.5, 0.5]) finestra(len * q + o, 0.75, davanzale, architrave);
  } else for (const o of [-1.3, -0.43, 0.43, 1.3]) finestra(len / 2 + o, 0.65, davanzale, architrave);
  pezzo(0, len, top - 0.2, top - 0.2, top + 0.25, top + 0.25, CHIARO, 0.18);
}

// La scalinata centrale della Loggia del Lionello, quella che nella foto della fronte è dipinta:
// si sale fra le due arcate di mezzo e si gira sotto il portico
function gradinataLionello(M, city, at, floor, lo) {
  // lungo la fronte: u va da 0 a 1, la gradinata sta al centro, fra le colonne
  const lunga = at(1, 1).distanceTo(at(0, 1)), meta = 3.25 / lunga, C = 0.489, u0 = C - meta, u1 = C + meta;
  const P = at(u0, 1), Q = at(u1, 1), dentro = at(C, 0.5), fronte = at(C, 1);
  const larga = P.distanceTo(Q), u = [(Q.x - P.x) / larga, (Q.y - P.y) / larga];
  let out = [-u[1], u[0]];
  if ((fronte.x - dentro.x) * out[0] + (fronte.y - dentro.y) * out[1] < 0) out = [u[1], -u[0]];
  const PASSI = 10, PEDATA = 0.3, REACH = PASSI * PEDATA, alzata = (floor - lo) / PASSI;
  const fuori = (p, d) => new THREE.Vector2(p.x + out[0] * d, p.y + out[1] * d), turn = Math.atan2(u[1], u[0]);
  const m = at(C, 1);
  // ogni gradino sporge anche ai lati: si sale di fronte e di fianco, e la quota la dà quel che si vede
  for (let k = 0; k < PASSI; k++) {
    const fondo = REACH - k * PEDATA, c = fuori(m, fondo / 2), y = lo + (k + 1) * alzata;
    box(M.stone, c.x, lo - 0.4, c.y, larga + 2 * (fondo - PEDATA), y - lo + 0.4, fondo, k % 2 ? STONE : rgb('#c9c1b2'), turn);
  }
  // muri: nessuno si salta (dentro si cammina in alto, di là c'è il vuoto). "step" = a piedi si passa
  const muro = (a, b, step) => {
    const seg = [a.x, a.y, b.x, b.y];
    Object.assign(seg, { open: [], solid: true, keep: !step, step, gradino: step, pigro: true });   // gradino: ci salgono anche i mezzi
    city.walls.add(...seg, seg);
  };
  muro(at(0, 0), at(1, 0));
  muro(at(1, 0), at(1, 1));
  muro(at(0, 0), at(0, 1));
  muro(at(0, 1), P);
  muro(Q, at(1, 1));
  muro(at(0, 0.11), at(1, 0.11));                               // il muro di fondo, a fasce
  for (let k = 1; k < 10; k++) {                                // le colonne non si attraversano
    const c = at(k / 10, 0.52), R = 0.27;
    const q = [[-R, -R], [R, -R], [R, R], [-R, R]].map(([x, z]) => new THREE.Vector2(c.x + x, c.y + z));
    q.forEach((p, i) => muro(p, q[(i + 1) % 4]));
  }
  // attorno al piede: a piedi e coi mezzi si sale
  const fianco = (p, s) => new THREE.Vector2(p.x + u[0] * s * REACH, p.y + u[1] * s * REACH);
  const S = fianco(P, -1), T = fianco(Q, 1);
  muro(S, fuori(S, REACH), true);
  muro(fuori(S, REACH), fuori(T, REACH), true);
  muro(fuori(T, REACH), T, true);
  // la quota dei piedi sul pavimento della loggia
  const D = at(0, 1), lato = at(1, 1), v = [(lato.x - D.x) / lunga, (lato.y - D.y) / lunga];
  (city.stairs ||= []).push({ a: [D.x, D.y], u: v, out, len: lunga, reach: 0.01, deep: at(0.5, 1).distanceTo(at(0.5, 0.11)), top: floor, low: floor });
}

// La torre d'angolo di Palazzo D'Aronco, dietro la foto, con la campana
function torreAronco(city, M) {
  const p = [8.8, 13.8], q = [-4.7, 1.1], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], n = [d[1], -d[0]];
  const at = (u, v) => [p[0] + d[0] * u + n[0] * v, p[1] + d[1] * u + n[1] * v];
  const y0 = Math.min(city.height(...p), city.height(...q)), turn = Math.atan2(d[1], d[0]);
  const PIETRA = rgb('#bdb6a6'), [x, z] = at(3.7, 3.7);
  box(M.stone, x, y0, z, 7, 21, 7, PIETRA, turn);
  for (const [u, v] of [[2.6, 2.6], [4.8, 2.6], [2.6, 4.8], [4.8, 4.8]]) {
    const [px, pz] = at(u, v);
    box(M.plain, px, y0 + 21, pz, 0.14, 4.6, 0.14, DARK, turn);
  }
  box(M.plain, x, y0 + 25.6, z, 2.5, 0.15, 2.5, DARK, turn);
  lathe(M.plain, x, z, y0 + 23.6, [[0.75, 0], [0.55, 0.25], [0.4, 1], [0.05, 1.3]], BRONZE, 12);
}

// Arco Bollani: lo spessore in pietra dietro la foto; si passa solo dal vano
function arcoBollani(city, M) {
  const p = [20.6, -84.3], q = [23.4, -75.7], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const at = u => [p[0] + (q[0] - p[0]) * u / len, p[1] + (q[1] - p[1]) * u / len];
  const turn = Math.atan2(q[1] - p[1], q[0] - p[0]), y0 = Math.min(city.height(...p), city.height(...q));
  const block = (u0, u1, a, b) => {
    const [x, z] = at((u0 + u1) / 2);
    box(M.stone, x, a, z, u1 - u0, b - a, 0.8, STONE, turn);
  };
  block(0.35, 2.45, y0 - 0.3, y0 + 10.2);
  block(6.5, 8.65, y0 - 0.3, y0 + 10.2);
  block(2.45, 6.5, y0 + 6.4, y0 + 10.2);
  // l'anta in ferro nero, aperta contro lo stipite di destra
  const dir = [(q[1] - p[1]) / len, -(q[0] - p[0]) / len], hinge = at(6.42);
  const lungo = t => [hinge[0] + dir[0] * (0.45 + t), hinge[1] + dir[1] * (0.45 + t)];
  for (let t = 0; t <= 1.9; t += 0.16) { const [x, z] = lungo(t); box(M.plain, x, y0, z, 0.04, 3.5, 0.04, DARK); }
  for (const h of [0.2, 1.5, 3.2]) { const [x, z] = lungo(0.95); box(M.plain, x, y0 + h, z, 1.95, 0.08, 0.05, DARK, Math.atan2(dir[1], dir[0])); }
  for (const [u0, u1] of [[0, 2.5], [6.45, len]]) {                     // pilastri
    const s = [...at(u0), ...at(u1)];
    city.walls.add(...s, s);
  }
}

// Piazza San Giacomo (Matteotti): selciato, colonna con la Vergine, pozzo,
// lampioni, rialzo nell'angolo nord-ovest e cella campanaria sopra l'orologio
function sanGiacomo(city, M) {
  const at = (x, z) => city.height(x, z);
  const solid = (x, z, r) => {
    for (const [ax, az, bx, bz] of [[-r, -r, r, -r], [r, -r, r, r], [r, r, -r, r], [-r, r, -r, -r]]) {
      const s = [x + ax, z + az, x + bx, z + bz];
      city.walls.add(...s, s);
    }
  };

  // selciato a lastroni, a quadretti che seguono il terreno
  const area = [[-134.5, -35.8], [-173.4, -16.4], [-182.5, -10.5], [-192.4, -8.2], [-185.5, 11.4], [-177, 10],
    [-171.2, 26.4], [-161.4, 33], [-108, -2], [-114.1, -4.7], [-131.4, -35.5]].map(([x, z]) => new THREE.Vector2(x, z));
  const inside = (x, z) => area.reduce((c, a, i) => {
    const b = area[(i + area.length - 1) % area.length];
    return (a.y > z) !== (b.y > z) && x < (b.x - a.x) * (z - a.y) / (b.y - a.y) + a.x ? !c : c;
  }, false);
  const STEP = 1.5, P = (x, z) => [x, at(x, z) + 0.06, z];
  for (let x = -193; x < -106; x += STEP)
    for (let z = -43; z < 34; z += STEP)
      if (inside(x + STEP / 2, z + STEP / 2))
        M.piazza.quad(P(x, z), P(x, z + STEP), P(x + STEP, z + STEP), P(x + STEP, z), rgb('#ffffff'));

  giacomoPiazza(city, M, figure);

  // lampioni neri a due globi
  for (const [lx, lz] of [[-173, -19], [-159, 28], [-134, -39], [-112, -8], [-139, 17]]) {
    lampione(M, city, lx, lz);
    solid(lx, lz, 0.2);
  }

  // rialzo con due gradini e parapetto in vetro, angolo nord-ovest
  const turn = Math.atan2(-10, 20), c = Math.cos(turn), s = Math.sin(turn);
  let x = -169, z = -15, y = at(x, z) + RISE;
  box(M.stone, x, y - 0.6, z, 12, 0.8, 6, STONE, turn);
  box(M.stone, x - s * 0.4, y - 0.6, z + c * 0.4, 12, 0.65, 6, STONE, turn);
  for (const [dx, dz, len] of [[0, 3, 12]]) {
    const gx = x + dx * c - dz * s, gz = z + dx * s + dz * c;
    box(M.plain, gx, y + 0.2, gz, len, 0.9, 0.04, rgb('#9fc0c8'), turn);
    box(M.plain, gx, y + 1.1, gz, len, 0.07, 0.1, DARK, turn);
  }
  for (const [ax, az, bx, bz] of [[-6, -3, 6, -3], [6, -3, 6, 3.4], [6, 3.4, -6, 3.4], [-6, 3.4, -6, -3]]) {
    const seg = [x + ax * c - az * s, z + ax * s + az * c, x + bx * c - bz * s, z + bx * s + bz * c];
    city.walls.add(...seg, seg);
  }

  // cella con bifora e cupolino sopra l'orologio della chiesa
  const p = [-185.5, 11.3], q = [-192.5, -8.3], face = Math.atan2(q[1] - p[1], q[0] - p[0]);
  x = p[0] + (q[0] - p[0]) * 0.27 - 1; z = p[1] + (q[1] - p[1]) * 0.27 + 0.36;
  y = Math.min(at(...p), at(...q)) + 14.2;
  box(M.stone, x, y - 4, z, 4, 4, 1.6, STONE, face);
  for (const off of [-1.3, 0, 1.3])
    box(M.stone, x + Math.cos(face) * off, y, z + Math.sin(face) * off, 0.35, 2.2, 0.8, WHITE, face);
  box(M.plain, x, y + 1, z, 0.9, 0.9, 0.5, BRONZE, face);
  box(M.stone, x, y + 2.2, z, 3.2, 0.4, 1.1, WHITE, face);
  lathe(M.plain, x, z, y + 2.6, [[0.9, 0], [0.85, 0.5], [0.4, 1], [0.08, 1.2], [0.05, 2]], LEAD, 12);
}

// Il tetto basso a otto falde del campanile del Duomo
function tettoCampanile(city, M) {
  const ring = city.buildings[15332].rings[0], pts = [];
  for (let i = 0; i < ring.length; i += 2) pts.push([ring[i], ring[i + 1]]);
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const y = Math.min(...pts.map(p => city.height(...p))) + 40;
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    M.tiles.quad([a[0], y, a[1]], [b[0], y, b[1]], [cx, y + 3, cz], [cx, y + 3, cz], TERRA, [0, 0, 2, 0, 1, 2, 1, 2]);
  });
}

function lampione(M, city, x, z) {
  const y = city.height(x, z);
  lathe(M.plain, x, z, y, [[0.22, 0], [0.09, 0.5], [0.07, 4.2], [0.01, 4.3]], DARK, 8);
  box(M.plain, x, y + 3.9, z, 1.2, 0.07, 0.07, DARK, 0.5);
  for (const s of [-0.55, 0.55])
    lathe(M.plain, x + Math.cos(0.5) * s, z + Math.sin(0.5) * s, y + 3.5,
      [[0.01, 0], [0.2, 0.08], [0.25, 0.26], [0.2, 0.44], [0.01, 0.5]], rgb('#f4eedc'), 10);
}

// Duomo: corpo basso giallo sulla pianta, navatelle, navata alta e transetto in
// mattoni. Davanti restano le foto: tutto sta sotto il loro profilo.
function duomo(M, city, ring, lo) {
  const p = [99.7, 69.8], q = [128.3, 102], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], n = [d[1], -d[0]];   // lungo la facciata, verso l'interno
  const at = (u, v, y) => [p[0] + d[0] * u + n[0] * v, y, p[1] + d[1] * u + n[1] * v];
  const y0 = Math.min(city.height(...p), city.height(...q)), turn = Math.atan2(d[1], d[0]);
  const BRICK = rgb('#f2ddc8'), GIALLO = rgb('#e6cd92');
  const block = (mesh, u0, u1, v0, v1, a, b, color) => {
    const [x, , z] = at((u0 + u1) / 2, (v0 + v1) / 2, 0);
    box(mesh, x, a, z, u1 - u0, b - a, v1 - v0, color, turn);
  };
  const tiles = (a, b, c, e) => M.tiles.quad(a, b, c, e, TERRA, [0, 0, 16, 0, 16, 3, 0, 3]);
  walls(M.plain, ring, lo - 0.3, y0 + 8.7, GIALLO, 5, 4);
  roof(M.tiles, M.plain, ring, [], y0 + 8.7, TERRA, { depth: 1.5, slope: 0.3, eave: 0.3 });

  const V0 = 0.4, V1 = 44, side = y0 + 13, join = y0 + 16.6, eave = y0 + 21.8, top = y0 + 23.4;
  for (const [out, inner] of [[7.8, 16.9], [35.3, 26.6]]) {               // navatelle
    block(M.brick, Math.min(out, out + 0.4 * Math.sign(inner - out)), Math.max(out, out + 0.4 * Math.sign(inner - out)), V0, V1, y0 + 8.7, side, BRICK);
    tiles(at(out, V0, side), at(out, V1, side), at(inner, V1, join), at(inner, V0, join));
    M.brick.quad(at(out, V1, side), at(inner, V1, side), at(inner, V1, join), at(out, V1, side), BRICK);
  }
  block(M.brick, 16.9, 26.6, V0, V1, y0 + 8.7, eave, BRICK);              // navata
  const mid = 21.75;
  for (const u of [16.9, 26.6]) tiles(at(u, V0, eave), at(u, V1, eave), at(mid, V1, top), at(mid, V0, top));
  for (const v of [V0, V1]) M.brick.quad(at(16.9, v, eave), at(26.6, v, eave), at(mid, v, top), at(mid, v, top), BRICK);

  // transetto alto, con il finestrone a semicerchio sulle due testate
  const T0 = 44, T1 = 56, tEave = y0 + 19, tTop = y0 + 22.5, tMid = (T0 + T1) / 2, U0 = 1, U1 = 44;
  block(M.brick, U0, U1, T0, T1, y0 + 8.7, tEave, BRICK);
  for (const v of [T0, T1]) tiles(at(U0, v, tEave), at(U1, v, tEave), at(U1, tMid, tTop), at(U0, tMid, tTop));
  for (const [u, out] of [[U0, -0.08], [U1, 0.08]]) {
    M.brick.quad(at(u, T0, tEave), at(u, T1, tEave), at(u, tMid, tTop), at(u, tMid, tTop), BRICK);
    for (const [r, color, o] of [[4, STONE, out], [3.3, DARK, out * 2]])
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * Math.PI, c = (k + 1) / 12 * Math.PI, y = y0 + 12.5;
        M.plain.tri(at(u + o, tMid, y), at(u + o, tMid + Math.cos(a) * r, y + Math.sin(a) * r),
          at(u + o, tMid + Math.cos(c) * r, y + Math.sin(c) * r), color);
      }
  }

  for (const [v0, v1, h] of [[-2.4, 0, 0.15], [-1.7, 0, 0.3], [-1, 0, 0.45]])   // gradinata
    block(M.stone, 12, 31, v0, v1, y0 - 0.4, y0 + h, STONE);
}

// Davanti ai fianchi del Duomo: tassi in vaso, magnolie, lampioni e aiuola
function giardinoDuomo(city, M) {
  let seed = 11;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const along = (p, q, off) => t => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [p[0] + (q[0] - p[0]) * t - (q[1] - p[1]) / len * off, p[1] + (q[1] - p[1]) * t + (q[0] - p[0]) / len * off];
  };
  const solid = (x, z) => {
    const s = [x - 0.4, z, x + 0.4, z];
    city.walls.add(...s, s);
  };
  const se = along([158.8, 81.5], [182, 61.6], 3);                     // fianco sud-est
  for (let k = 0; k <= 6; k++) {
    const [x, z] = se(k / 6);
    if (city.onRoad(x, z)) continue;
    const y = city.height(x, z);
    if (k % 3 === 1) lampione(M, city, x, z);
    else {
      lathe(M.plain, x, z, y, [[0.3, 0], [0.48, 0.75], [0.52, 0.8], [0.01, 0.8]], DARK, 10);
      lathe(M.plain, x, z, y + 0.8, [[0.3, 0], [0.4, 0.3], [0.33, 2], [0.01, 2.5]], rgb('#2f4a24'), 8);
    }
    solid(x, z);
  }
  for (const t of [0.3, 0.75]) {                                       // magnolie
    const [x, z] = along([158.8, 81.5], [182, 61.6], 5.5)(t);
    if (city.onRoad(x, z)) continue;
    lathe(M.plain, x, z, city.height(x, z), [[0.2, 0], [0.14, 2], [0.01, 2.2]], rgb('#4a3a2c'), 8);
    lathe(M.plain, x, z, city.height(x, z) + 1.8, [[0.1, 0], [1.8, 1], [2, 2.2], [1.3, 3.4], [0.01, 4]], rgb('#2e4b27'), 10);
    solid(x, z);
  }
  const ne = along([182, 61.6], [169.9, 48.9], 1.6);                   // aiuola su via Vittorio Veneto
  for (let k = 0; k < 7; k++) {
    const [x0, z0] = ne(k / 7), [x1, z1] = ne((k + 1) / 7);
    if (city.onRoad((x0 + x1) / 2, (z0 + z1) / 2)) continue;
    foliage(M.plain, x0, z0, x1, z1, city.height(x0, z0) + 0.1, rnd);
  }
}

// Porta Manin: torre di 23 m con l'arco passante; le due facce sono le foto
function portaManin(M, city, ring, lo) {
  const p = [199.9, -119.9], q = [204.2, -110.4], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], n = [d[1], -d[0]];    // lungo la faccia, attraverso
  const at = (w, v, y) => [p[0] + d[0] * w + n[0] * v, y, p[1] + d[1] * w + n[1] * v];
  const W0 = 2.9, W1 = 7.2, DEPTH = 10.4, spring = lo + 4.3, crown = lo + 6.5, top = lo + 23;
  const c = [0, 0];
  for (const r of ring) { c[0] += r.x / ring.length; c[1] += r.y / ring.length; }
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const mx = (a.x + b.x) / 2 - c[0], mz = (a.y + b.y) / 2 - c[1];
    const front = Math.abs(mx * n[0] + mz * n[1]) > Math.abs(mx * d[0] + mz * d[1]);   // faccia con l'arco
    if (!front) { M.brick.wall(a, b, lo - 0.3, top, rgb('#ffffff'), 0, len / 3, 0, 8); continue; }
    const wa = (a.x - p[0]) * d[0] + (a.y - p[1]) * d[1], wb = (b.x - p[0]) * d[0] + (b.y - p[1]) * d[1];
    const point = w => a.clone().lerp(b, (w - wa) / (wb - wa));
    const lowW = Math.min(wa, wb), highW = Math.max(wa, wb);
    const piece = (w0, w1, y) => {
      const [s, e] = wa < wb ? [w0, w1] : [w1, w0];
      M.brick.wall(point(s), point(e), y, top, rgb('#ffffff'), 0, (w1 - w0) / 3, 0, (top - y) / 3);
    };
    piece(lowW, W0, lo - 0.3);
    piece(W0, W1, crown);
    piece(W1, highW, lo - 0.3);
  }
  // spalle e volta del passaggio
  const mid = (W0 + W1) / 2, r = (W1 - W0) / 2, IN = rgb('#b3a692');
  const arc = t => [mid - Math.cos(t) * r, spring + Math.sin(t) * (crown - spring)];
  for (const w of [W0, W1]) M.plain.quad(at(w, 0, lo - 0.3), at(w, DEPTH, lo - 0.3), at(w, DEPTH, spring), at(w, 0, spring), IN);
  for (let k = 0; k < 10; k++) {
    const [w0, y0] = arc(k / 10 * Math.PI), [w1, y1] = arc((k + 1) / 10 * Math.PI);
    M.plain.quad(at(w0, 0, y0), at(w0, DEPTH, y0), at(w1, DEPTH, y1), at(w1, 0, y1), IN);
    for (const v of [0, DEPTH]) M.brick.quad(at(w0, v, y0), at(w1, v, y1), at(w1, v, crown), at(w0, v, crown), rgb('#ffffff'));
  }
  roof(M.tiles, M.plain, ring, [], top, RED, { depth: 6, slope: 0.6, eave: 0.8 });
}

// Santuario delle Grazie: gradini davanti al pronao e due statue su pilastri
function grazie(city, M) {
  const p = [244.7, -450.7], q = [253, -435.6], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], n = [-d[1], d[0]];    // n: verso la piazza
  const at = (u, v) => [p[0] + d[0] * u + n[0] * v, p[1] + d[1] * u + n[1] * v];
  const turn = Math.atan2(d[1], d[0]), y = Math.min(city.height(...p), city.height(...q));
  for (const [depth, h] of [[3.2, 0.15], [2.4, 0.3], [1.6, 0.45]]) {
    const [x, z] = at(len / 2, depth / 2);
    box(M.stone, x, y - 1, z, len - 3, 1 + h, depth, STONE, turn);
  }
  for (const u of [-1.2, len + 1.2]) {
    const [x, z] = at(u, 2.6), base = city.height(x, z);
    box(M.stone, x, base, z, 1.3, 3, 1.3, STONE, turn);
    figure(M.plain, x, z, base + 3, 2.3, WHITE, false);
    const s = [x - 0.7, z, x + 0.7, z];
    city.walls.add(...s, s);
  }
}

// Il Castello: tre arcate e balcone verso la città, portico e scalone a due
// rampe verso il prato, torretta con terrazzino verso un'estremità
function castello(M, lo, hi) {
  const face = (p, q) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
    let n = [d[1], -d[0]];
    if (n[0] * (p[0] - 48) + n[1] * (p[1] + 146) < 0) n = [-n[0], -n[1]];   // verso fuori
    const P = (u, y, off) => [p[0] + d[0] * u + n[0] * off, y, p[1] + d[1] * u + n[1] * off];
    const arch = (u, w, y0, ys, color, off) => {
      M.plain.quad(P(u - w, y0, off), P(u + w, y0, off), P(u + w, ys, off), P(u - w, ys, off), color);
      for (let k = 0; k < 10; k++) {
        const a = k / 10 * Math.PI, b = (k + 1) / 10 * Math.PI;
        M.plain.tri(P(u, ys, off), P(u + Math.cos(a) * w, ys + Math.sin(a) * w, off), P(u + Math.cos(b) * w, ys + Math.sin(b) * w, off), color);
      }
    };
    return { len, P, arch, turn: Math.atan2(d[1], d[0]) };
  };

  const city = face([25.2, -115.4], [85.2, -152.4]);
  for (const du of [-4.2, 0, 4.2]) {
    city.arch(city.len / 2 + du, 1.9, lo, hi + 3.4, STONE, 0.15);
    city.arch(city.len / 2 + du, 1.35, lo, hi + 3.4, DARK, 0.2);
    city.arch(city.len / 2 + du, 1.15, hi + 10, du ? hi + 13 : hi + 14, STONE, 0.45);
    city.arch(city.len / 2 + du, 0.8, hi + 10, du ? hi + 13 : hi + 14, DARK, 0.5);
  }
  const b = city.P(city.len / 2, 0, 0.8);
  box(M.stone, b[0], hi + 9, b[2], 15, 0.4, 1.6, STONE, city.turn);
  const rail = city.P(city.len / 2, 0, 1.5);
  box(M.plain, rail[0], hi + 10.3, rail[2], 15, 0.18, 0.2, STONE, city.turn);
  for (let k = -10; k <= 10; k++) {
    const c = city.P(city.len / 2 + k * 0.72, 0, 1.5);
    box(M.plain, c[0], hi + 9.4, c[2], 0.2, 0.9, 0.2, STONE, city.turn);
  }

}

// Il colle: muri di sostegno con l'edera verso la città, cipressi e cedri, il
// pozzo sul prato
function colle(city, M) {
  let seed = 23;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const free = (x, z, m) => !city.sentiero?.(x, z) && !city.onRoad(x, z) && !city.onRoad(x + m, z) && !city.onRoad(x - m, z) && !city.onRoad(x, z + m) && !city.onRoad(x, z - m)
    && !city.buildings.some(b => !b.skip && x > b.box[0] - m && x < b.box[2] + m && z > b.box[1] - m && z < b.box[3] + m);
  // punto a distanza r dall'asse del piazzale, angolo a (lato città: a tra 0 e PI)
  const around = (a, r) => [55 + Math.cos(a) * (r + 20), -159 + Math.sin(a) * r];
  for (const r of [42, 58]) {                                            // terrazze
    const linea = infittisci(Array.from({ length: 71 }, (_, k) => around(-0.3 + k * 0.053, r)));
    for (const t of tratti(linea, (x, z) => free(x, z, 2.5) && city.height(x, z) <= 29.5)) {      // non sul piazzale
      const lati = fili(t, 0.7);
      const suolo = t.map((p, i) => [city.height(...p), city.height(...lati[i][0]), city.height(...lati[i][1])]);
      const basso = suolo.map(h => Math.min(...h) - 0.8);
      const alto = liscia(suolo.map(h => h[0] + 2.4), 8);
      muroContinuo(M.stone, t, 0.7, basso, alto, rgb('#b9b2a2'));
      for (let k = 0; k + 1 < t.length; k++) {
        const [x0, z0] = t[k], [x1, z1] = t[k + 1];
        if (k % 6 < 2) foliage(M.plain, x0, z0, x1, z1, (alto[k] + alto[k + 1]) / 2 - 0.6, rnd);
        city.walls.add(x0, z0, x1, z1, [x0, z0, x1, z1]);
      }
    }
  }
  seed = 181178090;      // il punto della sequenza di sempre: alberi dove sono sempre stati
  for (let k = 0; k < 55; k++) {                                         // cipressi e cedri
    const [x, z] = around(-0.4 + rnd() * 3.9, 45 + rnd() * 28);
    if (!free(x, z, 2.5) || nearBelvedere(x, z) || city.height(x, z) > 29.5) continue;
    const y = city.height(x, z) - 0.3, h = 9 + rnd() * 6;
    if (k % 3) lathe(M.plain, x, z, y, [[0.5, 0], [1.5, h * 0.25], [1.2, h * 0.6], [0.5, h * 0.85], [0.01, h]], rgb(k % 2 ? '#263d29' : '#31472c'), 8);
    else for (let t = 0; t < 4; t++)                                     // cedro a palchi
      lathe(M.plain, x, z, y + 2 + t * h * 0.17, [[0.01, 0], [4.2 - t * 0.8, 0.4], [0.01, h * 0.24]], rgb('#3d5540'), 9);
  }
}

// Parapetto in pietra del piazzale: ci si affaccia senza cadere dal colle
function belvedere(city, M) {
  for (let i = 1; i < PARAPET.length; i++) {
    const [ax, az] = PARAPET[i - 1], [bx, bz] = PARAPET[i];
    const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / (city.sentiero ? 1 : 3)), turn = Math.atan2(bz - az, bx - ax);
    for (let k = 0; k < n; k++) {
      const x0 = ax + (bx - ax) * k / n, z0 = az + (bz - az) * k / n, x1 = ax + (bx - ax) * (k + 1) / n, z1 = az + (bz - az) * (k + 1) / n;
      const x = (x0 + x1) / 2, z = (z0 + z1) / 2, y = Math.min(city.height(x0, z0), city.height(x1, z1)) - 0.6;
      const top = Math.max(city.height(x0, z0), city.height(x1, z1)) + 0.75;
      if (city.sentiero?.(x, z, 0.4)) continue;         // il varco dove arriva il percorso
      box(M.stone, x, y, z, len / n + 0.05, top - y, 0.45, rgb('#b9b2a2'), turn);
      box(M.stone, x, top, z, len / n + 0.15, 0.14, 0.6, rgb('#ddd7c8'), turn);
      city.walls.add(x0, z0, x1, z1, [x0, z0, x1, z1]);
    }
  }
}

// Casa della Contadinanza: due logge sovrapposte di sette arcate verso il
// Castello, scala esterna sul lato corto, abbaino, ombrelloni e cipressi
function contadinanza(M, city, lo) {
  const p = [21.1, -231.1], q = [41.5, -216.9], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], n = [-d[1], d[0]];     // n: fuori dalla loggia
  const DEPTH = 19, IN = 3.4, y0 = Math.max(lo, city.height(31 + n[0] * 3, -224 + n[1] * 3)), mid = y0 + 4.4, top = y0 + 8.8;
  const turn = Math.atan2(d[1], d[0]);
  const xz = (u, v) => new THREE.Vector2(p[0] + d[0] * u + n[0] * v, p[1] + d[1] * u + n[1] * v);   // v > 0 fuori
  const at = (u, v, y) => { const c = xz(u, v); return [c.x, y, c.y]; };
  const OCRA = rgb('#c4664a'), PIETRA = rgb('#ddd5c4'), GRONDA = rgb('#3e2d22'), SCURO = rgb('#3a2c22');
  const wall = (mesh, u0, v0, u1, v1, a, b, color) => mesh.quad(at(u0, v0, a), at(u1, v1, a), at(u1, v1, b), at(u0, v0, b), color);
  const win = (u, v, y, w, h) => {
    M.plain.quad(at(u - w / 2 - 0.12, v, y - 0.12), at(u + w / 2 + 0.12, v, y - 0.12), at(u + w / 2 + 0.12, v, y + h + 0.12), at(u - w / 2 - 0.12, v, y + h + 0.12), PIETRA);
    M.plain.quad(at(u - w / 2, v + Math.sign(v + IN / 2) * 0.03, y), at(u + w / 2, v + Math.sign(v + IN / 2) * 0.03, y),
      at(u + w / 2, v + Math.sign(v + IN / 2) * 0.03, y + h), at(u - w / 2, v + Math.sign(v + IN / 2) * 0.03, y + h), SCURO);
  };
  wall(M.plaster, 0, -DEPTH, len, -DEPTH, y0 - 0.3, top, OCRA);
  for (const u of [0, len]) wall(M.plaster, u, -DEPTH, u, -IN, y0 - 0.3, top, OCRA);
  wall(M.plaster, 0, -IN, len, -IN, y0 - 0.3, top, OCRA);                        // fondo delle logge
  for (let k = 0; k < 7; k++) {
    const u = (k + 0.5) * len / 7;
    for (const y of [y0 + 1.1, mid + 1]) win(u, -IN + 0.05, y, 1, 1.5);
  }
  for (const u of [0, len]) {
    const line = [xz(u, -IN), xz(u, 0)];
    for (const [a, h] of [[y0, 4.4], [mid, 4.4]]) arcadeRun(M.plaster, M.plaster, line[0], line[1], a, h, IN, PIETRA, OCRA, false);
  }
  for (const [a, h] of [[y0, 4.4], [mid, 4.4]]) {
    arcadeRun(M.plain, M.plaster, xz(0, 0), xz(len, 0), a, h, len / 7, PIETRA, OCRA, false);
    const c = xz(len, 0);
    lathe(M.plain, c.x, c.y, a, [[0.42, 0], [0.42, 0.3], [0.24, 0.45], [0.2, h * 0.58], [0.4, h * 0.63]], PIETRA, 8);
  }
  for (const y of [mid, top]) M.plain.quad(at(0, -IN, y), at(len, -IN, y), at(len, 0, y), at(0, 0, y), rgb('#8a6a4c'));
  wall(M.plain, 0, 0.12, len, 0.12, mid, mid + 0.25, PIETRA);
  for (let k = 0; k <= 3; k++) for (const u of [0, len]) if (k) for (const y of [y0 + 1.2, mid + 1]) {
    const v = -IN - k * 4.2;                                                     // finestre sui lati corti
    const off = u ? 0.04 : -0.04;
    M.plain.quad(at(u + off, v - 0.6, y), at(u + off, v + 0.6, y), at(u + off, v + 0.6, y + 1.6), at(u + off, v - 0.6, y + 1.6), SCURO);
  }
  const ring = [xz(0, 0), xz(len, 0), xz(len, -DEPTH), xz(0, -DEPTH)];
  roof(M.tiles, M.plain, oriented(ring.flatMap(c => [c.x, c.y]), false), [], top, rgb('#b4603f'), { depth: 6, slope: 0.42, eave: 1.1 });
  const eaves = [at(-1.1, 1.1, top), at(len + 1.1, 1.1, top), at(len + 1.1, -DEPTH - 1.1, top), at(-1.1, -DEPTH - 1.1, top)];
  eaves.forEach((a, i) => {
    const b = eaves[(i + 1) % 4];
    M.plain.quad([a[0], top - 0.25, a[2]], [b[0], top - 0.25, b[2]], b, a, GRONDA);
  });
  let c = xz(len * 0.45, -5);                                                    // abbaino e comignolo
  box(M.plaster, c.x, top + 1, c.y, 1.8, 1.6, 1.6, OCRA, turn);
  box(M.tiles, c.x, top + 2.6, c.y, 2.3, 0.25, 2.1, rgb('#b4603f'), turn);
  c = xz(len - 3, -DEPTH + 5);
  box(M.plaster, c.x, top, c.y, 0.8, 3.6, 0.6, rgb('#efe6d4'), turn);

  for (let k = 0; k < 16; k++) {                                                 // scala esterna sul lato est
    const v = -13 + k * 0.6, y = y0 + (k + 1) * 0.275;
    c = xz(len + 0.8, v);
    box(M.plaster, c.x, y0 - 0.3, c.y, 1.5, y - y0 + 0.3, 0.62, OCRA, turn);
    box(M.plain, c.x + d[0] * 0.75, y + 0.9, c.y + d[1] * 0.75, 0.15, 0.15, 0.62, PIETRA, turn);
  }
  c = xz(len + 0.8, -2.2);
  box(M.stone, c.x, mid - 0.35, c.y, 1.7, 0.35, 2.4, PIETRA, turn);              // pianerottolo su mensole
  for (const v of [-2.9, -1.5]) { c = xz(len + 0.35, v); box(M.stone, c.x, mid - 1.3, c.y, 0.7, 0.95, 0.3, PIETRA, turn); }
  for (const [a, b] of [[xz(0, 0), xz(0, -DEPTH)], [xz(len + 1.6, -13), xz(len + 1.6, -1)], [xz(len, -13), xz(len + 1.6, -13)]]) {
    const s = [a.x, a.y, b.x, b.y];
    city.walls.add(...s, s);
  }

  for (const [u, v] of [[3, 5], [9, 6], [15, 5]]) {                              // ombrelloni e tavolini
    c = xz(u, v);
    const y = city.height(c.x, c.y);
    lathe(M.plain, c.x, c.y, y, [[0.05, 0], [0.04, 2.7], [0.01, 2.75]], GRONDA, 6);
    lathe(M.plain, c.x, c.y, y + 2.3, [[1.8, 0], [0.9, 0.35], [0.05, 0.6]], rgb('#eee6d2'), 8);
    lathe(M.plain, c.x, c.y, y, [[0.05, 0.7], [0.55, 0.72], [0.55, 0.77], [0.01, 0.78]], PIETRA, 10);
    const s = [c.x - 0.5, c.y, c.x + 0.5, c.y];
    city.walls.add(...s, s);
  }
  for (let k = 0; k < 8; k++) {                                                  // vasi davanti alla loggia
    c = xz(1.5 + k * 3.1, 1.7);
    const y = city.height(c.x, c.y);
    lathe(M.plain, c.x, c.y, y, [[0.2, 0], [0.34, 0.5], [0.01, 0.5]], rgb('#a5573a'), 8);
    lathe(M.plain, c.x, c.y, y + 0.5, [[0.1, 0], [0.4, 0.4], [0.3, 0.8], [0.01, 1]], rgb('#566b3a'), 7);
  }
  for (const [u, v, h] of [[-4, -8, 17], [-5, -13, 14], [-2, -21, 15], [3, -23, 12]]) {   // cipressi dietro
    c = xz(u, v);
    lathe(M.plain, c.x, c.y, city.height(c.x, c.y) - 0.3, [[0.5, 0], [1.6, h * 0.25], [1.2, h * 0.65], [0.01, h]], rgb('#263d29'), 8);
  }
}

// Santa Maria di Castello: facciata bianca a due ordini verso il Castello, e
// l'arco in mattoni che porta al sagrato
function santaMaria(M, city) {
  const p = [80.5, -176.3], q = [86.1, -166.3], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
  let n = [-d[1], d[0]];
  if (n[0] > 0) n = [-n[0], -n[1]];
  const y = Math.min(city.height(...p), city.height(...q)), mid = len / 2;
  const at = (u, h, o) => [p[0] + d[0] * u + n[0] * o, y + h, p[1] + d[1] * u + n[1] * o];
  const BIANCO = rgb('#f3f1ea'), GRIGIO = rgb('#b9b6ac'), VERDE = rgb('#56705c'), SCURO = rgb('#33363a');
  const rect = (u0, u1, h0, h1, color, o) => M.plain.quad(at(u0, h0, o), at(u1, h0, o), at(u1, h1, o), at(u0, h1, o), color);
  const tri = (a, b, c, color, o) => M.plain.tri(at(a[0], a[1], o), at(b[0], b[1], o), at(c[0], c[1], o), color);
  rect(-0.8, len + 0.8, -0.3, 8, BIANCO, 0.3);
  for (const u of [-0.5, 2.6, len - 2.6, len + 0.5]) {                           // paraste su piedistalli
    rect(u - 0.35, u + 0.35, -0.3, 8, GRIGIO, 0.45);
    rect(u - 0.5, u + 0.5, -0.3, 1.3, GRIGIO, 0.55);
    rect(u - 0.5, u + 0.5, 7.2, 7.9, GRIGIO, 0.55);
  }
  rect(-1.2, len + 1.2, 8, 8.8, GRIGIO, 0.6);
  rect(mid - 1.35, mid + 1.35, 0, 4.4, GRIGIO, 0.45);                            // portale
  rect(mid - 0.95, mid + 0.95, 0, 3.7, VERDE, 0.5);
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * Math.PI, b = (k + 1) / 8 * Math.PI;
    tri([mid, 4.4], [mid + Math.cos(a) * 1.5, 4.4 + Math.sin(a) * 0.8], [mid + Math.cos(b) * 1.5, 4.4 + Math.sin(b) * 0.8], GRIGIO, 0.55);
  }
  rect(mid - 0.07, mid + 0.07, 5.6, 7, SCURO, 0.5);
  rect(mid - 0.45, mid + 0.45, 6.4, 6.54, SCURO, 0.5);
  for (const u of [1.1, len - 1.1]) { rect(u - 0.65, u + 0.65, 1.9, 4.8, GRIGIO, 0.45); rect(u - 0.45, u + 0.45, 2.1, 4.6, SCURO, 0.5); }
  rect(1.8, len - 1.8, 8.8, 13, BIANCO, 0.3);                                    // ordine alto, oculo, timpano
  for (const u of [2.1, len - 2.1]) rect(u - 0.3, u + 0.3, 8.8, 13, GRIGIO, 0.45);
  for (const [r, color, o] of [[1.15, GRIGIO, 0.45], [0.85, SCURO, 0.5]])
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, b = (k + 1) / 16 * Math.PI * 2;
      tri([mid, 10.9], [mid + Math.cos(a) * r, 10.9 + Math.sin(a) * r], [mid + Math.cos(b) * r, 10.9 + Math.sin(b) * r], color, o);
    }
  for (const [u, s] of [[1.8, -1], [len - 1.8, 1]]) {                            // raccordi curvi
    let prev = [u, 12.2];
    for (let k = 1; k <= 8; k++) {
      const t = k / 8, next = [u + s * 2.6 * t, 8.8 + 3.4 * (1 - t) * (1 - t)];
      tri([u, 8.8], prev, next, BIANCO, 0.3);
      prev = next;
    }
  }
  rect(1.3, len - 1.3, 13, 13.6, GRIGIO, 0.6);
  tri([1.3, 13.6], [len - 1.3, 13.6], [mid, 15.9], GRIGIO, 0.45);
  tri([2, 13.75], [len - 2, 13.75], [mid, 15.4], BIANCO, 0.5);
  rect(mid - 0.06, mid + 0.06, 15.9, 17.3, SCURO, 0.4);
  rect(mid - 0.4, mid + 0.4, 16.7, 16.82, SCURO, 0.4);

  const a = [73.5, -183.5], turn = Math.atan2(7, 3.6);                           // arco d'accesso al sagrato
  if (!city.onRoad(...a)) {
    const g = city.height(...a), c = Math.cos(turn), s = Math.sin(turn), BRICK = rgb('#e2bda4');
    for (const off of [-2, 2]) box(M.brick, a[0] + c * off, g - 0.5, a[1] + s * off, 1, 4.3, 0.8, BRICK, turn);
    box(M.brick, a[0], g + 3.8, a[1], 5, 1.1, 0.8, BRICK, turn);
    for (const [w, h] of [[3.6, 0], [2.4, 0.4], [1.2, 0.8]]) box(M.brick, a[0], g + 4.9 + h, a[1], w, 0.4, 0.8, BRICK, turn);
  }
}
