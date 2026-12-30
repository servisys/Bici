// Il Castello di Miramare: bianco, a picco sul mare, con la torre, la terrazza,
// il piazzale con la fontana e la darsena col molo. Modellato guardando
// immagini usate solo come riferimento; pianta dalla mappa.
import * as THREE from '../vendor/three.module.min.js';
import { lathe, box, rgb, oriented, hash } from './geom.js';
import { sheet, wallSeg, terrenoFine, spianaStrade } from './monumenti.js';
import MISURE from './misure-miramare.js';

const P = (x, z) => new THREE.Vector2(x, z);
const BIANCO = '#e8e4d8', ORLO = '#f4f1e8', SCURO = '#38302c', BASTIONE = '#a39a87', COPPI = '#a0523a';
const TERRA = 11, MOLO = 2;                        // quote sul mare, dal rilievo LiDAR
// il ripiano su cui stanno castello, terrazza e piazzale; dal mare finisce a picco
const RIPIANO = [[-41, 34], [-8, 33], [8, -2], [-2, -22], [22, -24], [62, 5], [46, 60], [22, 75], [3, 79], [-30, 77], [-42, 71]];
const MARE = [6, 7, 8, 9, 10, 0, 1];                  // i lati a picco sul mare
const BRACCIO = [[-57, -23], [-50, -23], [-43, 34], [-41, 38], [-47, 40], [-50, 34]];

function dentro(pti, x, z) {
  let n = false;
  for (let i = 0, j = pti.length - 1; i < pti.length; j = i++) {
    const [ax, az] = pti[i], [bx, bz] = pti[j];
    if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) n = !n;
  }
  return n;
}
const distLato = (x, z, [ax, az], [bx, bz]) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};

export function miramarePrima(city) {
  // terreno misurato (LiDAR regionale, IODL 2.0): maglia di 2 m attorno al castello
  const base = city.terrain.base, T = MISURE.terreno_dtm, r = T.righe_lungo_z;
  const x0 = T.x0, z0 = T.z0, passo = T.passo, nx = r[0].length, nz = r.length, q = [];
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * passo, z = z0 + j * passo;
      let y = r[j][i] ?? -base;
      if (dentro(RIPIANO, x, z)) y = TERRA - base;                     // piazzale e terrazza in piano
      else if (dentro(BRACCIO, x, z)) y = MOLO - 0.7 - base;           // sotto il piano del molo
      q.push(y);
    }
  const C = spianaStrade(city, { x0, z0, passo, nx, nz, q });             // i vialetti in piano
  // dove è mare niente terra che sale (i vialetti spianati la allargavano oltre la riva)
  C.q = C.q.map((y, k) => {
    const x = x0 + k % nx * passo, z = z0 + Math.floor(k / nx) * passo;
    return city.riva?.bagnato(x, z) && !dentro(RIPIANO, x, z) && !dentro(BRACCIO, x, z) ? -base : y;
  });
  terrenoFine(city, C);
  // il mare è grande e la sua lastra d'acqua farebbe onde oblique: basta il
  // colore sul terreno
  for (const a of city.areas) if (a.kind === 'water') a.own = true;
}

export function miramare(city, M) {
  const base = city.terrain.base, g = TERRA - base, mare = -base;
  castello(city, M, g);
  torre(city, M, g);
  ripiano(city, M, g, mare);
  molo(city, M, mare);
  piazzale(city, M, g);
  parco(city);
}

// merli a coda bassa lungo il bordo alto di una parete
function merli(M, a, b, y, colore = ORLO, passo = 1.5) {
  const len = a.distanceTo(b), e = b.clone().sub(a).divideScalar(len), ang = Math.atan2(e.y, e.x);
  for (let t = passo / 2; t < len; t += passo)
    box(M.stone, a.x + e.x * t, y, a.y + e.y * t, passo * 0.55, 0.9, 0.5, rgb(colore), ang);
}

// torrino rotondo di spigolo, merlato
function torrino(M, x, z, y, r = 1) {
  lathe(M.stone, x, z, y - 2.4, [[r * 0.3, 0], [r, 1.2], [r, 4.2], [r * 1.3, 4.5], [r * 1.3, 5.1], [0.05, 5.1]], rgb(BIANCO), 8);
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * Math.PI * 2;
    box(M.stone, x + Math.cos(a) * r * 1.1, y + 2.7, z + Math.sin(a) * r * 1.1, 0.5, 0.6, 0.35, rgb(ORLO), a + Math.PI / 2);
  }
}

const archetto = (M, f, u, y, w, h) => {
  f.arch(u, y - 0.15, w + 0.18, h, 0.05, ORLO);
  f.arch(u, y, w, h, 0.09, SCURO);
};

function facciata(M, a, b, g, alto) {
  const f = sheet(M, a, b);
  f.quad(M.plain, 0, f.len, g - 1, g + alto, 0, BIANCO);
  for (const y of [5, 9.9, alto - 0.5]) f.quad(M.plain, -0.1, f.len + 0.1, g + y, g + y + 0.35, 0.14, ORLO);
  merli(M, a, b, g + alto);
  const n = Math.floor((f.len - 0.8) / 4.2);
  for (let k = 0; k < n; k++) {
    const u = f.len / n * (k + 0.5);
    for (const s of [-0.6, 0.6]) { archetto(M, f, u + s, g + 1.4, 0.4, 2.1); archetto(M, f, u + s, g + 6.1, 0.4, 2.2); }
    f.quad(M.plain, u - 1.35, u + 1.35, g + 11, g + 12.9, 0.05, ORLO);
    for (const s of [-0.85, -0.28, 0.28, 0.85]) f.quad(M.plain, u + s - 0.2, u + s + 0.2, g + 11.2, g + 12.7, 0.09, SCURO);
    f.quad(M.plain, u - 1.5, u + 1.5, g + 10.6, g + 10.95, 0.45, ORLO);
  }
  if (!n && f.len > 2.4) {                                       // nelle rientranze un oculo e due finestre
    f.disc(f.len / 2, g + 12, 0.65, 0.05, ORLO); f.disc(f.len / 2, g + 12, 0.45, 0.09, SCURO);
    archetto(M, f, f.len / 2, g + 6.1, 0.5, 2.2); archetto(M, f, f.len / 2, g + 1.4, 0.5, 2.1);
  }
}

function castello(city, M, g) {
  const b = city.buildings.find((_, i) => city.landmarks.get(i) === 'Castello di Miramare');
  if (!b) return;
  const ring = oriented(b.rings[0], false), ALTO = 17;
  // sheet() guarda fuori se il contorno gira in senso antiorario visto da sopra
  const punti = THREE.ShapeUtils.isClockWise(ring) ? ring : [...ring].reverse();
  const torrini = [];
  punti.forEach((a, i) => {
    const c = punti[(i + 1) % punti.length], p = punti[(i + punti.length - 1) % punti.length];
    wallSeg(city, a, c);
    facciata(M, a, c, g, ALTO);
    const u = a.clone().sub(p).normalize(), v = c.clone().sub(a).normalize();
    if (u.cross(v) > 0.5 === (THREE.ShapeUtils.area(punti) > 0) && Math.abs(u.cross(v)) > 0.5 && torrini.every(t => t.distanceTo(a) > 7)) torrini.push(a);
  });
  for (const t of THREE.ShapeUtils.triangulateShape(punti, []))
    M.plain.top(...t.map(i => [punti[i].x, g + ALTO - 0.05, punti[i].y]), rgb('#b9b6ad'));
  for (const t of torrini) torrino(M, t.x, t.y, g + ALTO, 0.9);
  // l'ingresso verso terra: il portico ad arco col balcone
  const est = P(punti.reduce((m, p) => Math.max(m, p.x), -1e9), 60);
  const f = sheet(M, P(est.x + 0.4, 63), P(est.x + 0.4, 56));
  f.quad(M.stone, 0, f.len, g, g + 5.2, 1.6, BIANCO);
  f.arch(f.len / 2, g, 1.5, 2.6, 1.66, SCURO);
  f.quad(M.plain, -0.2, f.len + 0.2, g + 5.2, g + 5.5, 1.9, ORLO);
  merli(M, P(est.x + 2.2, 63), P(est.x + 2.2, 56), g + 5.5, ORLO, 0.8);
  // una terrazza chiude il corpo alto
  box(M.stone, -2, g + ALTO - 0.1, 52, 10, 1.6, 9, rgb(BIANCO));
  for (const [x, z] of [[-7, 47.5], [3, 47.5], [-7, 56.5], [3, 56.5]]) torrino(M, x, z, g + ALTO + 1.5, 0.6);
}

// la torre quadrata verso il mare, con gli orologi e il tricolore
function torre(city, M, g) {
  const cx = -29.5, cz = 43.5, L = 4, ALTO = 28;
  const c = [P(cx - L, cz - L), P(cx - L, cz + L), P(cx + L, cz + L), P(cx + L, cz - L)];
  const punti = THREE.ShapeUtils.isClockWise(c) ? c : [...c].reverse();
  punti.forEach((a, i) => {
    const b = punti[(i + 1) % 4], f = sheet(M, a, b);
    wallSeg(city, a, b);
    f.quad(M.plain, 0, f.len, g - 1, g + ALTO, 0, BIANCO);
    for (const y of [14.6, 24.5]) f.quad(M.plain, -0.2, f.len + 0.2, g + y, g + y + 0.4, 0.2, ORLO);
    for (const y of [3, 8, 16]) archetto(M, f, f.len / 2, g + y, 0.45, 2);
    f.disc(f.len / 2, g + 22, 1.3, 0.08, ORLO); f.disc(f.len / 2, g + 22, 1, 0.12, '#2a3540');
    f.quad(M.plain, f.len / 2 - 0.06, f.len / 2 + 0.06, g + 22, g + 22.8, 0.16, ORLO);
    f.quad(M.plain, f.len / 2, f.len / 2 + 0.6, g + 21.95, g + 22.07, 0.16, ORLO);
    merli(M, a, b, g + ALTO, ORLO, 1.3);
    torrino(M, a.x, a.y, g + ALTO, 0.8);
  });
  box(M.plain, cx, g + ALTO - 0.3, cz, L * 2, 0.3, L * 2, rgb('#b9b6ad'));
  box(M.plain, cx, g + ALTO, cz, 0.15, 8, 0.15, rgb('#cccccc'));
  ['#1f8a4c', '#f4f4f0', '#c8102e'].forEach((col, k) => box(M.plain, cx + 0.5 + k * 0.75, g + ALTO + 6.4, cz, 0.75, 1.4, 0.05, rgb(col)));
}

// bastione a scarpa, balaustra con gli inserti in cotto, pergola rossa
function ripiano(city, M, g, mare) {
  MARE.forEach(k => {
    const a = P(...RIPIANO[k]), b = P(...RIPIANO[(k + 1) % RIPIANO.length]);
    const f = sheet(M, b, a), L = f.len;
    const dentroVerso = sheet(M, b, a).at(L / 2, 0, 1);
    const fuori = dentro(RIPIANO, dentroVerso[0], dentroVerso[2]) ? sheet(M, a, b) : f;
    // il muro pende: in basso sporge di due metri
    M.stone.quad(fuori.at(-1, mare - 0.5, 3.2), fuori.at(L + 1, mare - 0.5, 3.2), fuori.at(L, g, 1.2), fuori.at(0, g, 1.2), rgb(BASTIONE), [0, 0, L / 3, 0, L / 3, 4, 0, 4]);
    M.plain.quad(fuori.at(0, g + 0.02, -1), fuori.at(L, g + 0.02, -1), fuori.at(L, g + 0.02, 1.2), fuori.at(0, g + 0.02, 1.2), rgb('#d5d0c2'));
    for (let u = 0.3; u < L; u += 2.2) fuori.quad(M.plain, u - 0.15, u + 0.15, g, g + 1.1, 1, ORLO);
    fuori.quad(M.plain, 0, L, g + 1, g + 1.2, 1, ORLO);
    fuori.quad(M.plain, 0, L, g + 0.25, g + 0.75, 0.98, '#b5694a');
    const pendio = y => 1.2 + 2 * (g - y) / (g - mare + 0.5) + 0.06;   // la sporgenza del muro a quota y
    for (let y = mare + 0.3, riga = 0; y < g - 0.5; y += 0.8, riga++)        // conci di pietra
      for (let u = riga % 2; u < L - 1; u += 2) {
        const c = ['#aaa18d', '#978e7c', '#b7ae99', '#8d8575'][hash(u * 7, riga + k) % 4];
        M.stone.quad(fuori.at(u, y, pendio(y)), fuori.at(u + 1.8, y, pendio(y)), fuori.at(u + 1.8, y + 0.7, pendio(y + 0.7)), fuori.at(u, y + 0.7, pendio(y + 0.7)), rgb(c), [0, 0, 1, 0, 1, 0.5, 0, 0.5]);
      }
    for (let u = 1.5; u < L - 1; u += 3 + hash(u, L) % 6) {                     // i rampicanti, a macchie
      const rosso = hash(u, 1) % 2, giu = 2 + hash(L, u) % 4;
      for (let n = 0; n < 40; n++) {
        const du = (hash(n, u) % 100 / 100 - 0.5) * 3.4, dy = (hash(u + n, 9) % 100 / 100) ** 1.6 * giu, r = 0.22 + hash(n, L) % 20 / 100;
        const y = g - 0.1 - dy, o = pendio(y) + 0.05 + n * 0.001;
        M.plain.tri(fuori.at(u + du - r, y - r, o), fuori.at(u + du + r, y - r * 0.4, o), fuori.at(u + du, y + r, o),
          rgb(rosso ? (n % 3 ? '#8e3a28' : '#a8602c') : (n % 3 ? '#4d6b32' : '#64803a')));
      }
    }
    for (let u = 0; u < L; u += 2.6) {                                          // gli scogli al piede
      const [x, , z] = fuori.at(u, 0, 3.6 + hash(u, 5) % 20 / 10), r = 1 + hash(L, u) % 14 / 10;
      lathe(M.stone, x, z, mare - 0.4, [[r, 0], [r * 0.85, r * 0.55], [r * 0.4, r * 0.9], [0.05, r]], rgb(hash(u, 2) % 2 ? '#8b8678' : '#a39d8e'), 6, hash(u, 3) % 10 / 10);
    }
    wallSeg(city, a, b);
  });
  // la pergola sul lato sud
  const pa = P(2, 76), pb = P(36, 63), L = pa.distanceTo(pb), e = pb.clone().sub(pa).divideScalar(L), ang = Math.atan2(e.y, e.x);
  for (let t = 0; t <= L; t += 3.4)
    for (const s of [-2.2, 1]) {
      const x = pa.x + e.x * t - e.y * s, z = pa.y + e.y * t + e.x * s;
      box(M.stone, x, g, z, 0.35, 3, 0.35, rgb(ORLO), ang);
    }
  const mx = pa.x + e.x * L / 2 + e.y * 0.6, mz = pa.y + e.y * L / 2 - e.x * 0.6;
  for (let s = -1.9; s <= 1.9; s += 0.95) box(M.plain, mx - e.y * s, g + 3.1, mz + e.x * s, L + 1, 0.12, 0.18, rgb('#a5322a'), ang);
  for (let t = 0; t <= L; t += 1.6) box(M.plain, pa.x + e.x * t + e.y * 0.6, g + 3, pa.y + e.y * t - e.x * 0.6, 0.16, 0.12, 4.2, rgb('#a5322a'), ang);
}

// il molo di pietra che chiude la darsena, e la riva
function molo(city, M, mare) {
  const y = MOLO + mare, pti = BRACCIO.map(p => P(...p));
  for (const t of THREE.ShapeUtils.triangulateShape(pti, []))
    M.stone.top(...t.map(i => [pti[i].x, y + 0.04, pti[i].y]), rgb('#bdb4a0'));
  pti.forEach((a, i) => {
    const b = pti[(i + 1) % pti.length];
    M.stone.wall(a, b, mare - 1, y + 0.04, rgb('#9d9483'), 0, a.distanceTo(b) / 3, 0, 1);
  });
  for (const [a, b] of [[[-57, -23], [-50, 34]], [[-57, -23], [-50, -23]]]) wallSeg(city, P(...a), P(...b));
  // barche nella darsena
  for (let k = 0; k < 7; k++) {
    const x = -40 + hash(k, 3) % 18, z = -12 + k * 6;
    box(M.plain, x, mare + 0.1, z, 4, 0.7, 1.6, rgb(['#e9e9e4', '#2f5f9e', '#b23b32'][k % 3]), 0.5);
  }
}

function piazzale(city, M, g) {
  const cx = 33, cz = 30;
  const ovale = (rx, rz, y, colore, mesh = M.plain) => {
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2, b = (k + 1) / 24 * Math.PI * 2;
      mesh.top([cx, y, cz], [cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz], [cx + Math.cos(b) * rx, y, cz + Math.sin(b) * rz], rgb(colore));
    }
  };
  ovale(20, 24, g + 0.04, '#d8d3c6');                             // ghiaia chiara
  ovale(8, 6, g + 0.08, '#8f2f35');                               // aiuole
  ovale(7, 5, g + 0.1, '#5d8a3c');
  lathe(M.stone, cx, cz, g, [[4.2, 0], [4.2, 0.55], [3.8, 0.6]], rgb(ORLO), 24);
  ovale(3.9, 3.9, g + 0.5, '#4f8a86');
  for (const [dx, dz, h] of [[0, 0, 3.4], [-2, 0, 1.8], [2, 0, 1.8], [0, 2, 1.8], [0, -2, 1.8]])
    lathe(M.plain, cx + dx, cz + dz, g + 0.5, [[0.14, 0], [0.07, h * 0.8], [0.22, h], [0.02, h + 0.2]], rgb('#e4f0f4'), 6);
  wallSeg(city, P(cx - 4.2, cz), P(cx, cz - 4.2)); wallSeg(city, P(cx, cz - 4.2), P(cx + 4.2, cz));
  wallSeg(city, P(cx + 4.2, cz), P(cx, cz + 4.2)); wallSeg(city, P(cx, cz + 4.2), P(cx - 4.2, cz));
  for (const [x, z] of [[20, 14], [48, 30], [22, 48], [44, 14]]) {
    box(M.plain, x, g, z, 0.14, 3.6, 0.14, rgb('#2a2d30'));
    box(M.plain, x, g + 3.6, z, 0.45, 0.6, 0.45, rgb('#f3e3b0'));
  }
}

// il parco fitto di lecci, pini e cipressi
function parco(city) {
  const nuovi = [];
  const libero = (x, z) => !(dentro(RIPIANO, x, z) || city.buildings.some(b => x > b.box[0] - 4 && x < b.box[2] + 4 && z > b.box[1] - 4 && z < b.box[3] + 4)
    || city.roads.some(r => x > r.box[0] - 4 && x < r.box[2] + 4 && z > r.box[1] - 4 && z < r.box[3] + 4 && r.pts.some((_, i) => !(i % 2) && i + 3 < r.pts.length
      && distLato(x, z, [r.pts[i], r.pts[i + 1]], [r.pts[i + 2], r.pts[i + 3]]) < r.w / 2 + 2)));
  const boschi = city.areas.filter(a => (a.kind === 'wood' || a.kind === 'green') && a.box[2] > -150 && a.box[0] < 450 && a.box[3] > -550 && a.box[1] < 250);
  for (let x = -120; x < 420; x += 9)
    for (let z = -500; z < 220; z += 9) {
      const px = x + hash(x, z) % 60 / 10, pz = z + hash(z, x) % 60 / 10;
      if (city.ground(px, pz) + city.terrain.base < 1) continue;
      if (boschi.some(a => px > a.box[0] && px < a.box[2] && pz > a.box[1] && pz < a.box[3] && dentro(coppie(a.rings[0]), px, pz)) && libero(px, pz)) nuovi.push(px, pz);
    }
  city.trees = [...city.trees, ...nuovi];
}
const coppie = r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; };
