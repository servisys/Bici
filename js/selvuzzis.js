// Selvuzzis (Pavia di Udine): Villa Deciani, col muro, il cancello e il
// giardino. Disegnata guardando due fotografie di Wikimedia Commons (autore
// Udine2812, CC BY-SA 4.0), usate solo come riferimento. La pianta è quella
// della mappa: l'edificio da saltare è il 662 di data/lauzacco.json.
import * as THREE from '../vendor/three.module.min.js';
import { roof, lathe, box, rgb, oriented } from './geom.js';
import { sheet, wallSeg } from './monumenti.js';

// u corre lungo la villa (verso est-nord-est), v verso il giardino (sud-sud-est)
const O = [1727, -615], U = [0.823, -0.568], V = [0.557, 0.831];
const P = (u, v) => new THREE.Vector2(O[0] + u * U[0] + v * V[0], O[1] + u * U[1] + v * V[1]);
const ANGOLO = Math.atan2(U[1], U[0]);
const BIANCO = '#ece9e0', ROSA = '#c99c8c', PIETRA = '#c9c3b4', SCURO = '#2c333b', PERSIANA = '#4a3432', COPPI = '#a0523a';

// contorno antiorario visto da sopra, come serve a sheet() per guardare fuori
const fuori = punti => THREE.ShapeUtils.isClockWise(punti) ? punti : [...punti].reverse();

function finestra(M, f, u, y, h, persiane) {
  f.quad(M.plain, u - 0.72, u + 0.72, y - 0.14, y + h + 0.14, 0.04, PIETRA);
  f.quad(M.plain, u - 0.55, u + 0.55, y, y + h, 0.08, persiane === 2 ? PERSIANA : SCURO);
  if (persiane !== 2) f.quad(M.plain, u - 0.03, u + 0.03, y, y + h, 0.1, PIETRA);
  if (persiane === 1) for (const s of [-1, 1]) f.quad(M.plain, u + s * 0.62 - 0.28, u + s * 0.62 + 0.28, y, y + h, 0.12, PERSIANA);
}

function corpo(city, M, pianta, g, h, colore) {
  const punti = fuori(pianta);
  punti.forEach((a, i) => {
    const b = punti[(i + 1) % punti.length], f = sheet(M, a, b);
    wallSeg(city, a, b);
    f.quad(M.plain, 0, f.len, g - 1, g + h, 0, colore);
    f.quad(M.plain, -0.15, f.len + 0.15, g + h - 0.45, g + h, 0.18, '#b9b6ae');      // cornicione
  });
  roof(M.tiles, M.plain, oriented(punti.flatMap(p => [p.x, p.y]), false), [], g + h, rgb(COPPI), { depth: 7, slope: 0.34, eave: 0.6 });
  return punti;
}

// La mappa fa passare la roggia tra le case. Chi ci abita dice che gira a ovest
// della casa a L di via del Molino: scende lungo il margine del borgo, passa la
// strada lì accanto, la costeggia a sud e riprende il tracciato della mappa.
const DEVIA = [[1563, -750], [1561, -705], [1569, -662], [1584, -625], [1588, -598], [1587, -575], [1586, -563],
  [1587, -553], [1596, -552], [1625, -561], [1648, -567], [1663, -569], [1674, -567]];

export function selvuzzisPrima(city) {
  for (const w of city.waterways) {
    const punti = [];
    for (let i = 0; i < w.pts.length; i += 2) punti.push([w.pts[i], w.pts[i + 1]]);
    const vicino = q => punti.findIndex(p => Math.hypot(p[0] - q[0], p[1] - q[1]) < 3);
    const a = vicino(DEVIA[0]), b = vicino(DEVIA.at(-1));
    if (a < 0 || b <= a) continue;
    w.pts = [...punti.slice(0, a), ...DEVIA, ...punti.slice(b + 1)].flat();
    const x = w.pts.filter((_, i) => !(i % 2)), z = w.pts.filter((_, i) => i % 2);
    w.box = [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)];
  }
  const alberi = [];
  // gli alberi: il filare fitto lungo l'acqua e il parco a sud della villa
  const filare = (punti, passo, lato, largo) => {
    for (let i = 0; i + 1 < punti.length; i++) {
      const [ax, az] = punti[i], [bx, bz] = punti[i + 1], L = Math.hypot(bx - ax, bz - az);
      for (let t = passo / 2; t < L; t += passo) {
        const o = lato + Math.sin(t * 7.3 + i) * largo, x = ax + (bx - ax) * t / L - (bz - az) / L * o, z = az + (bz - az) * t / L + (bx - ax) / L * o;
        if (!city.roads.some(r => x > r.box[0] - 8 && x < r.box[2] + 8 && z > r.box[1] - 8 && z < r.box[3] + 8 && vicinoStrada(r, x, z)))
          alberi.push(x, z);
      }
    }
  };
  const vicinoStrada = (r, x, z) => {
    for (let i = 0; i + 3 < r.pts.length; i += 2) {
      const [ax, az, bx, bz] = r.pts.slice(i, i + 4), dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < r.w / 2 + 2.5) return true;
    }
    return false;
  };
  const bordo = [[1529, -860], [1552, -777], ...DEVIA.slice(0, 6)];
  for (const lato of [-4.5, 4.5]) filare(bordo, 7, lato, 1.5);
  filare(bordo, 9, -11, 3);                                       // dal lato dei campi il bosco è più largo
  filare([[1674, -567], [1769, -432]], 8, 4, 1.5);
  for (let v = 16; v < 40; v += 7)
    for (let u = 20; u < 48; u += 7) {
      const p = P(u + Math.sin(u * v) * 2, v + Math.cos(u + v) * 2);
      if (!city.buildings.some(b => p.x > b.box[0] - 3 && p.x < b.box[2] + 3 && p.y > b.box[1] - 3 && p.y < b.box[3] + 3)) alberi.push(p.x, p.y);
    }
  city.trees = [...city.trees, ...alberi];
}

// i pannelli solari sui due capannoni a est e la striscia d'erba dove si vola
function campagna(city, M) {
  for (const [a, b, h] of [[[1810, -603], [1853, -640], 0], [[1800, -630], [1832, -657], 0]]) {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
    const y = Math.max(city.height(...a), city.height(...b));
    for (let t = 3; t < L - 2; t += 4.2)
      for (const s of [-2.2, 2.2]) {
        const x = a[0] + dx * t / L - dz / L * s, z = a[1] + dz * t / L + dx / L * s;
        const i = city.buildings.findIndex(o => x > o.box[0] && x < o.box[2] && z > o.box[1] && z < o.box[3]);
        if (i >= 0) box(M.plain, x, y + city.buildings[i].h + 1.4 + h, z, 3.8, 0.15, 3.2, rgb('#2a3646'), Math.atan2(dz, dx));
      }
  }
  // pista in erba, da via Peraria verso sud-est
  const A = [1872, -632], B = [2000, -452], dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz), n = Math.ceil(L / 5);
  const Q = (t, s) => { const x = A[0] + dx * t - dz / L * s, z = A[1] + dz * t + dx / L * s; return [x, city.height(x, z) + 0.25, z]; };
  for (let i = 0; i < n; i++) {
    const t = i / n, u = (i + 1) / n;
    M.plain.top(Q(t, -8), Q(t, 8), Q(u, 8), rgb('#7fa055'));
    M.plain.top(Q(t, -8), Q(u, 8), Q(u, -8), rgb('#7fa055'));
  }
}

export function selvuzzis(city, M) {
  campagna(city, M);
  const c = P(31, 0), g = city.height(c.x, c.y);
  villa(city, M, g);
  ala(city, M);
  giardino(city, M);
}

function villa(city, M, g) {
  const punti = corpo(city, M, [P(20.9, -8), P(40.9, -8), P(40.9, 8), P(20.9, 8)], g, 16, BIANCO);
  punti.forEach((a, i) => {
    const b = punti[(i + 1) % punti.length], f = sheet(M, a, b), L = f.len;
    const m = a.clone().add(b).multiplyScalar(0.5), c = P(30.9, 0);
    const lungo = L > 18, strada = lungo && (m.x - c.x) * V[0] + (m.y - c.y) * V[1] < 0;
    const ovest = !lungo && (m.x - c.x) * U[0] + (m.y - c.y) * U[1] < 0;
    f.quad(M.stone, 0, L, g - 0.2, g + 1.5, 0.05, '#a49c8c');                        // zoccolo
    const n = lungo ? 7 : 4, passo = L / n;
    for (let k = 0; k < n; k++) {
      const u = passo * (k + 0.5);
      if (ovest && (u - L / 2) === 0) continue;
      f.quad(M.plain, u - 0.45, u + 0.45, g + 0.35, g + 1.15, 0.09, SCURO);
      for (const [y, h, riga] of [[g + 2.5, 1.9, 0], [g + 6, 1.9, 1], [g + 9.5, 1.9, 2], [g + 13, 1.3, 3]]) {
        if (lungo && k === 3 && (riga === 1 || (riga === 0 && !strada))) continue;   // lì porte e balcone
        if (lungo && strada && k === 3 && riga === 0) continue;
        finestra(M, f, u, y, h, (k * 3 + riga * 5 + i) % 4 === 0 ? 2 : riga === 3 && k % 2 ? 0 : 1);
      }
    }
    if (!lungo) return;
    const u = L / 2;
    // porta del piano nobile e, verso strada, il balcone in ferro
    f.quad(M.plain, u - 0.95, u + 0.95, g + 5.9, g + 8.5, 0.05, PIETRA);
    f.quad(M.plain, u - 0.75, u + 0.75, g + 5.9, g + 8.3, 0.09, PERSIANA);
    if (strada) {
      f.quad(M.plain, u - 0.9, u + 0.9, g, g + 3.6, 0.06, PIETRA);
      f.quad(M.plain, u - 0.7, u + 0.7, g, g + 3.4, 0.1, PERSIANA);
      M.plain.quad(f.at(u - 1.7, g + 5.85, 0), f.at(u + 1.7, g + 5.85, 0), f.at(u + 1.7, g + 5.85, 1), f.at(u - 1.7, g + 5.85, 1), rgb(PIETRA));
      f.quad(M.plain, u - 1.7, u + 1.7, g + 5.65, g + 5.85, 1, PIETRA);
      f.quad(M.plain, u - 1.7, u + 1.7, g + 6.85, g + 6.92, 1, '#22252a');
      for (let x = -1.7; x <= 1.7; x += 0.2) f.quad(M.plain, u + x - 0.015, u + x + 0.015, g + 5.85, g + 6.9, 1, '#22252a');
    } else scalone(city, M, f, u, g);
    // l'abbaino col timpano, in mezzo al tetto
    f.quad(M.plain, u - 1.5, u + 1.5, g + 16, g + 18.2, -0.4, BIANCO);
    f.quad(M.plain, u - 0.8, u + 0.8, g + 16.6, g + 17.8, -0.34, SCURO);
    f.tri(M.plain, [u - 1.8, g + 18.2], [u + 1.8, g + 18.2], [u, g + 19.4], -0.4, BIANCO);
    for (const s of [-1, 1])
      M.plain.quad(f.at(u + s * 1.8, g + 18.2, -0.4), f.at(u, g + 19.4, -0.4), f.at(u, g + 19.4, -4), f.at(u + s * 1.8, g + 18.2, -4), rgb(COPPI));
  });
  for (const u of [25.4, 36.4]) {                                                    // i due camini bianchi
    const p = P(u, -3.5);
    box(M.plain, p.x, g + 17, p.y, 1.3, 3, 1, rgb(BIANCO), ANGOLO);
    box(M.plain, p.x, g + 20, p.y, 1.6, 0.35, 1.3, rgb(COPPI), ANGOLO);
  }
}

// la doppia rampa verso il giardino, con le balaustre
function scalone(city, M, f, u, g) {
  const ALTO = 2.4, GRADINI = 10, PEDATA = 0.34;
  M.plain.quad(f.at(u - 1.3, g + ALTO, 0), f.at(u + 1.3, g + ALTO, 0), f.at(u + 1.3, g + ALTO, 2.2), f.at(u - 1.3, g + ALTO, 2.2), rgb(PIETRA));
  f.quad(M.stone, u - 1.3, u + 1.3, g - 0.2, g + ALTO, 2.2, '#b3ac9c');
  f.quad(M.plain, u - 0.8, u + 0.8, g + ALTO, g + 5, 0.1, PERSIANA);
  const sbarra = (a, b) => {                                                         // colonnini e corrimano
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(2, Math.round(len / 0.35));
    for (let k = 0; k <= n; k++) {
      const t = k / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
      box(M.plain, x, y, z, 0.1, 0.75, 0.1, rgb(PIETRA), ANGOLO);
    }
    M.plain.quad([a[0], a[1] + 0.72, a[2]], [b[0], b[1] + 0.72, b[2]], [b[0], b[1] + 0.9, b[2]], [a[0], a[1] + 0.9, a[2]], rgb(PIETRA));
  };
  sbarra(f.at(u - 1.3, g + ALTO, 2.2), f.at(u + 1.3, g + ALTO, 2.2));
  for (const s of [-1, 1]) {
    for (let k = 0; k < GRADINI; k++) {
      const a = u + s * (1.3 + k * PEDATA), b = a + s * PEDATA, y = g + ALTO * (1 - (k + 1) / (GRADINI + 1));
      M.stone.quad(f.at(a, y, 0), f.at(b, y, 0), f.at(b, y, 2.2), f.at(a, y, 2.2), rgb(PIETRA), [0, 0, 1, 0, 1, 1, 0, 1]);
      M.stone.quad(f.at(a, g - 0.2, 2.2), f.at(b, g - 0.2, 2.2), f.at(b, y, 2.2), f.at(a, y, 2.2), rgb('#b3ac9c'), [0, 0, 1, 0, 1, 1, 0, 1]);
    }
    const piede = u + s * (1.3 + GRADINI * PEDATA);
    sbarra(f.at(u + s * 1.3, g + ALTO, 2.2), f.at(piede, g, 2.2));
    const [x0, , z0] = f.at(piede, 0, 0), [x1, , z1] = f.at(piede, 0, 2.3), [x2, , z2] = f.at(u, 0, 2.3);
    wallSeg(city, new THREE.Vector2(x0, z0), new THREE.Vector2(x1, z1));
    wallSeg(city, new THREE.Vector2(x1, z1), new THREE.Vector2(x2, z2));
  }
}

// l'ala bassa rosata, con gli oculi, e la barchessa che va verso la strada
function ala(city, M) {
  const c = P(5, -10), g = city.height(c.x, c.y);
  const punti = corpo(city, M, [P(0, 0), P(20.9, -0.3), P(20.9, -7.7), P(10, -7.7), P(9.9, -37.2), P(0.4, -37.5)], g, 7.2, ROSA);
  punti.forEach((a, i) => {
    const f = sheet(M, a, punti[(i + 1) % punti.length]), n = Math.floor(f.len / 3.4);
    if (f.len < 6 || n < 1) return;
    for (let k = 0; k < n; k++) {
      const u = f.len / n * (k + 0.5);
      f.disc(u, g + 5.4, 0.55, 0.05, PIETRA);
      f.disc(u, g + 5.4, 0.42, 0.09, SCURO);
      if (k % 3 === 1) f.arch(u, g, 0.9, 1.8, 0.07, PERSIANA);
      else finestra(M, f, u, g + 1.2, 1.7, k % 2 ? 2 : 1);
    }
  });
}

// ghiaia, siepi, muro coi pilastrini, cancello aperto e alberi
function giardino(city, M) {
  const suolo = p => city.height(p.x, p.y);
  const stendi = (u0, v0, u1, v1, colore, su) => {
    const n = Math.ceil(Math.max(Math.abs(u1 - u0), Math.abs(v1 - v0)) / 4);
    const Q = (u, v) => { const p = P(u, v); return [p.x, suolo(p) + su, p.y]; };
    for (let i = 0; i < n; i++) {
      const va = v0 + (v1 - v0) * i / n, vb = v0 + (v1 - v0) * (i + 1) / n;
      M.plain.top(Q(u0, va), Q(u1, va), Q(u1, vb), rgb(colore));
      M.plain.top(Q(u0, va), Q(u1, vb), Q(u0, vb), rgb(colore));
    }
  };
  const GHIAIA = '#cbc4b2', MURO = -48, CENTRO = 30.9;
  stendi(17, -12, 45, 14, GHIAIA, 0.05);                          // lo spiazzo attorno alla villa
  stendi(CENTRO - 1.8, MURO - 5, CENTRO + 1.8, -12, GHIAIA, 0.07);  // il viale dal cancello
  const verde = rgb('#3f5a2c');
  for (const s of [-1, 1])
    for (let v = MURO + 3; v < -16; v += 4) {
      const p = P(CENTRO + s * 2.6, v + 2);
      box(M.plain, p.x, suolo(p), p.y, 0.9, 0.85, 4, verde, ANGOLO);
    }
  const d = P(CENTRO, -11.5);
  lathe(M.plain, d.x, d.y, suolo(d), [[1.7, 0], [1.6, 0.8], [0.8, 1.5], [0.05, 1.8]], verde, 12);
  // il muro di sassi, coi pilastrini merlati
  const muro = (a, b) => {
    const pa = P(a, MURO), pb = P(b, MURO), n = Math.ceil(pa.distanceTo(pb) / 4);
    for (let i = 0; i < n; i++) {
      const p = P(a + (b - a) * (i + 0.5) / n, MURO), y = suolo(p);
      box(M.stone, p.x, y - 0.3, p.y, Math.abs(b - a) / n + 0.02, 2.9, 0.5, rgb('#7d7a70'), ANGOLO);
      const q = P(a + (b - a) * (i + 1) / n, MURO);
      box(M.stone, q.x, suolo(q), q.y, 0.85, 3.6, 0.75, rgb('#77746b'), ANGOLO);
      box(M.stone, q.x, suolo(q) + 3.6, q.y, 1.05, 0.2, 0.95, rgb(PIETRA), ANGOLO);
    }
    wallSeg(city, pa, pb);
  };
  muro(CENTRO - 22, CENTRO - 3);
  muro(CENTRO + 3, CENTRO + 17);
  const ferro = rgb('#1d2025');
  for (const s of [-1, 1]) {
    for (const [du, h] of [[2.3, 4.2], [3, 3.7]]) {
      const p = P(CENTRO + s * du, MURO), y = suolo(p);
      box(M.stone, p.x, y, p.y, 0.6, h, 0.6, rgb('#8c887d'), ANGOLO);
      lathe(M.plain, p.x, p.y, y + h, [[0.34, 0], [0.12, 0.2], [0.32, 0.45], [0.22, 0.65], [0.04, 0.9]], rgb('#9a968b'), 10);
    }
    // i battenti, spalancati verso il giardino
    for (let k = 0; k <= 8; k++) {
      const p = P(CENTRO + s * 2.05, MURO + 0.3 + k * 0.24), y = suolo(p);
      box(M.plain, p.x, y, p.y, 0.05, 3 + Math.sin(k / 8 * Math.PI / 2) * 0.6, 0.05, ferro, ANGOLO);
    }
    for (const h of [0.3, 2.6]) {
      const p = P(CENTRO + s * 2.05, MURO + 1.26);
      box(M.plain, p.x, suolo(p) + h, p.y, 0.06, 0.08, 2, ferro, ANGOLO);
    }
    wallSeg(city, P(CENTRO + s * 2, MURO), P(CENTRO + s * 3, MURO));
  }
  // i due pioppi capitozzati ai lati del viale, spogli
  const legno = rgb('#6b5d50');
  const spoglio = (u, v, alto, raggio) => {
    const p = P(u, v), y = suolo(p);
    lathe(M.plain, p.x, p.y, y, [[raggio, 0], [raggio * 0.7, alto * 0.45], [raggio * 0.55, alto * 0.5]], legno, 8);
    for (let k = 0; k < 46; k++) {
      const a = k * 2.4, r = 0.3 + (k % 7) * 0.33, y0 = y + alto * (0.38 + (k % 5) * 0.03), y1 = y + alto * (0.72 + (k % 9) * 0.033);
      const x0 = p.x + Math.cos(a) * 0.3, z0 = p.y + Math.sin(a) * 0.3, x1 = p.x + Math.cos(a) * r, z1 = p.y + Math.sin(a) * r;
      M.plain.tri([x0 - 0.07, y0, z0], [x0 + 0.07, y0, z0], [x1, y1, z1], legno);
      M.plain.tri([x0, y0, z0 - 0.07], [x0, y0, z0 + 0.07], [x1, y1, z1], legno);
    }
  };
  spoglio(CENTRO - 8, -39, 17, 0.55);
  spoglio(CENTRO + 8, -39, 16, 0.5);
  spoglio(45, 13, 13, 0.4);
  for (const [u, v, h] of [[CENTRO - 19, -42, 9], [CENTRO + 14, -43, 11], [50, 6, 10], [47, 22, 12], [16, 22, 8]]) {
    const p = P(u, v), y = suolo(p);
    lathe(M.plain, p.x, p.y, y, [[0.25, 0], [h * 0.22, h * 0.2], [h * 0.18, h * 0.55], [0.05, h]], rgb('#2f4a2a'), 9);
  }
}
