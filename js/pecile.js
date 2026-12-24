// Largo dei Pecile: il palazzo d'angolo su via dei Torriani, la Porta Torriani in mattoni e
// intonaco scrostato, strisce pedonali e semafori.
import * as THREE from '../vendor/three.module.min.js';
import { box, roof, oriented, rgb } from './geom.js';

const BEIGE = rgb('#d6c5a4'), BEIGE_OMBRA = rgb('#b7a789'), CHIARO = rgb('#cdbb9d'), CORSO = rgb('#b6a286'),
  VETRO = rgb('#2c3540'), TELAIO = rgb('#e9e4d8'), TAPPARELLA = rgb('#cfc6b4'), SCURO = rgb('#1b1a18'),
  SOTTOGRONDA = rgb('#8d8270'), TENDA = rgb('#e4ddcb'), VERDE = rgb('#5d7a42'), FERRO = rgb('#222325'),
  PIETRA = rgb('#cfc8b8'), GIALLO = rgb('#e0a21c'), COPPI = rgb('#b4634a');

const V = pts => oriented(pts.flat(), false);

// una facciata da p a q: s metri lungo il muro, d metri in fuori, y quota
function facciata(p, q) {
  const len = p.distanceTo(q), u = q.clone().sub(p).divideScalar(len), n = new THREE.Vector2(-u.y, u.x);
  const P = (s, y, d = 0) => [p.x + u.x * s + n.x * d, y, p.y + u.y * s + n.y * d];
  const punto = (s, d) => new THREE.Vector2(p.x + u.x * s + n.x * d, p.y + u.y * s + n.y * d);
  const rect = (mesh, s0, s1, y0, y1, d, color) => mesh.quad(P(s0, y0, d), P(s1, y0, d), P(s1, y1, d), P(s0, y1, d), color);
  // oggetto sporgente: cs centro lungo il muro, cd centro in fuori
  const cubo = (mesh, cs, y, cd, w, h, sp, color) => {
    const c = punto(cs, cd);
    box(mesh, c.x, y, c.y, w, h, sp, color, Math.atan2(u.y, u.x));
  };
  return { len, P, rect, cubo, punto };
}

function quote(city, ring) {
  let lo = Infinity, hi = -Infinity;
  for (const p of ring) { const y = city.height(p.x, p.y); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  return { lo, hi };
}

// finestra con tapparella, senza persiane
function finestra(F, M, s, y, i) {
  F.rect(M.plain, s - 0.62, s + 0.62, y - 0.1, y + 1.78, 0.03, TELAIO);
  F.rect(M.plain, s - 0.52, s + 0.52, y, y + 1.68, 0.05, VETRO);
  const giu = [0.35, 0.9, 0.15, 0.6, 1.3][i % 5];
  F.rect(M.plain, s - 0.52, s + 0.52, y + 1.68 - giu, y + 1.68, 0.07, TAPPARELLA);
  F.cubo(M.plain, s, y - 0.16, 0.07, 1.36, 0.08, 0.14, PIETRA);
}

function gronda(city, M, ring, top, aggetto) {
  ring.forEach((p, i) => {
    const F = facciata(p, ring[(i + 1) % ring.length]);
    F.cubo(M.plain, F.len / 2, top, aggetto / 2, F.len + aggetto * 2, 0.28, aggetto, SOTTOGRONDA);
  });
  roof(M.tiles, M.plain, ring, [], top + 0.28, COPPI, { depth: 2.5, slope: 0.25, eave: 0 });
}

function palazzoAngolo(city, M) {
  const ring = V([[-262.9, -109.1], [-265.2, -97], [-319.3, -106.7], [-319, -109], [-266.4, -109.4]]);
  const { lo, hi } = quote(city, ring), terra = 4.2, piano = 3.2, top = hi + terra + 4 * piano;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], F = facciata(p, q);
    M.plaster.wall(p, q, lo - 0.3, top, BEIGE, 0, F.len, 0, top - lo);
    if (F.len < 8 || (p.y < -108.7 && q.y < -108.7)) return;      // verso il palazzo dietro
    const n = Math.max(3, Math.round(F.len / 4)), passo = F.len / n;
    F.cubo(M.plain, F.len / 2, hi + terra - 0.15, 0.08, F.len, 0.28, 0.16, BEIGE_OMBRA);
    for (let k = 0; k < n; k++) {
      const s = (k + 0.5) * passo, w = passo - 0.7;
      for (let f = 0; f < 4; f++) finestra(F, M, s, hi + terra + 0.85 + f * piano, k * 3 + f);
      // negozio: vetrina scura con montanti e tenda da sole, senza insegne
      F.rect(M.plain, s - w / 2, s + w / 2, lo - 0.2, hi + 3.05, 0.04, SCURO);
      F.rect(M.plain, s - w / 2 + 0.12, s + w / 2 - 0.12, hi + 0.35, hi + 2.9, 0.05, VETRO);
      for (const t of [-w / 6, w / 6]) F.cubo(M.plain, s + t, lo - 0.2, 0.07, 0.07, hi + 3.1 - lo, 0.05, FERRO);
      const a = F.P(s - w / 2, hi + 3.45, 0.02), b = F.P(s + w / 2, hi + 3.45, 0.02), c = F.P(s + w / 2, hi + 2.75, 1.25), d = F.P(s - w / 2, hi + 2.75, 1.25);
      M.plain.quad(a, b, c, d, TENDA);
      F.rect(M.plain, s - w / 2, s + w / 2, hi + 2.55, hi + 2.75, 1.25, TENDA);
    }
  });
  gronda(city, M, ring, top, 1.1);
}

// il corpo più alto alle spalle, in mattoncini chiari con i balconi (quota del rilievo)
function palazzoDietro(city, M, h) {
  const ring = V([[-263.7, -110], [-273.9, -146.8], [-315.4, -134.6], [-315.2, -133.4], [-331.6, -128], [-325, -109.5], [-319, -109], [-266.4, -109.4]]);
  const { lo, hi } = quote(city, ring), top = hi + h - 1;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], F = facciata(p, q);
    M.plain.wall(p, q, lo - 0.3, top, CHIARO);
    if (F.len < 8) return;
    for (let y = hi + 4.2; y < top - 0.5; y += 0.8) F.rect(M.plain, 0, F.len, y, y + 0.04, 0.012, CORSO);
    const n = Math.round(F.len / 4.2), passo = F.len / n;
    for (let y = hi + 4.2, f = 0; y < top - 2.6; y += 3.2, f++)
      for (let k = 0; k < n; k++) {
        const s = (k + 0.5) * passo;
        finestra(F, M, s, y + 0.7, k + f * 2);
        if (k % 2) continue;
        F.cubo(M.plain, s, y, 0.55, passo * 0.9, 0.18, 1.1, PIETRA);
        F.cubo(M.plain, s, y + 1.05, 1.06, passo * 0.9, 0.07, 0.07, FERRO);
        for (let t = -passo * 0.44; t <= passo * 0.45; t += 0.28) F.cubo(M.plain, s + t, y + 0.18, 1.06, 0.035, 0.9, 0.035, FERRO);
        if ((k + f) % 4 === 0) F.cubo(M.plain, s - 0.8, y + 0.18, 0.75, 0.7, 0.65, 0.45, VERDE);
      }
    for (let k = 0; k < n; k++) F.rect(M.plain, (k + 0.15) * passo, (k + 0.85) * passo, lo - 0.2, hi + 3.1, 0.04, SCURO);
  });
  gronda(city, M, ring, top, 0.8);
}

// arco: fascia di raggio sagitta "freccia" sopra l'imposta
function arco(F, mesh, cs, y, mezza, freccia, d, color) {
  for (let k = 0; k < 12; k++) {
    const a = -1 + k / 6, b = -1 + (k + 1) / 6, Y = t => y + freccia * Math.sqrt(Math.max(0, 1 - t * t));
    mesh.quad(F.P(cs + a * mezza, y, d), F.P(cs + b * mezza, y, d), F.P(cs + b * mezza, Y(b), d), F.P(cs + a * mezza, Y(a), d), color);
  }
}

// La torre-porta: mattone con intonaco scrostato, un portone ad arco ribassato con la
// cancellata e finestre ad arco con cornici in pietra e inferriate
export function portaTorriani(M, city, ring, lo, hi, h) {
  const top = hi + h;
  let seed = 41;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const facce = ring.map((p, i) => ({ p, q: ring[(i + 1) % ring.length], F: facciata(p, ring[(i + 1) % ring.length]) }));
  // il portone sta sulla faccia verso il largo (quella che guarda più a est)
  const est = facce.reduce((a, b) => (b.p.x + b.q.x > a.p.x + a.q.x ? b : a));
  for (const f of facce) {
    const { p, q, F } = f;
    M.brick.wall(p, q, lo - 0.3, top, rgb('#ffffff'), 0, F.len / 3, 0, (top - lo) / 3);
    // lembi d'intonaco rimasti sul mattone
    for (let k = 0; k < 26; k++) {
      const cs = 0.9 + rnd() * (F.len - 1.8), cy = hi + 1 + rnd() * (h - 2.5), rs = 0.4 + rnd() * 1.1, ry = 0.3 + rnd() * 1.2;
      const col = rgb('#d9cdb4').multiplyScalar(0.82 + rnd() * 0.22), d = 0.012 + k * 0.0008;
      const giro = Array.from({ length: 8 }, (_, j) => {
        const a = j / 8 * Math.PI * 2, r = 0.6 + rnd() * 0.4;
        return F.P(Math.max(0, Math.min(F.len, cs + Math.cos(a) * rs * r)), cy + Math.sin(a) * ry * r, d);
      });
      for (let j = 0; j < 8; j++) M.plain.tri(F.P(cs, cy, d), giro[j], giro[(j + 1) % 8], col);
    }
    const porta = f === est;
    if (porta) {
      const cs = F.len / 2, mezza = 2.5, imposta = hi + 3.3;
      F.rect(M.plain, cs - mezza - 0.45, cs + mezza + 0.45, lo - 0.2, imposta, 0.04, PIETRA);
      arco(F, M.plain, cs, imposta, mezza + 0.45, 1.55, 0.04, PIETRA);
      F.rect(M.plain, cs - mezza, cs + mezza, lo - 0.2, imposta, 0.07, SCURO);
      arco(F, M.plain, cs, imposta, mezza, 1.1, 0.07, SCURO);
      for (let t = -mezza + 0.2; t < mezza; t += 0.24)
        F.cubo(M.plain, cs + t, lo, 0.11, 0.045, imposta + 1.1 * Math.sqrt(1 - (t / mezza) ** 2) - lo - 0.05, 0.045, FERRO);
      for (const y of [hi + 0.3, hi + 2.2, imposta]) F.cubo(M.plain, cs, y, 0.12, mezza * 2, 0.08, 0.05, FERRO);
    }
    if (F.len < 6) continue;
    for (const [y, grata] of [[porta ? hi + 6.2 : hi + 2.2, true], [hi + 10, false], [hi + 13.8, false]]) {
      if (y + 2.2 > top) continue;
      for (const t of porta ? [0.22, 0.5, 0.78] : [0.3, 0.7]) {
        if (grata && porta && t !== 0.5 && rnd() < 0) continue;
        const cs = F.len * t;
        F.rect(M.plain, cs - 0.7, cs + 0.7, y - 0.12, y + 1.45, 0.05, PIETRA);
        arco(F, M.plain, cs, y + 1.45, 0.7, 0.7, 0.05, PIETRA);
        F.rect(M.plain, cs - 0.5, cs + 0.5, y, y + 1.45, 0.07, VETRO);
        arco(F, M.plain, cs, y + 1.45, 0.5, 0.5, 0.07, VETRO);
        F.cubo(M.plain, cs, y - 0.22, 0.12, 1.55, 0.12, 0.22, PIETRA);
        if (!grata) continue;
        for (let g = -0.4; g <= 0.41; g += 0.2) F.cubo(M.plain, cs + g, y, 0.2, 0.03, 1.6, 0.03, FERRO);
        for (const g of [0.3, 0.8, 1.3]) F.cubo(M.plain, cs, y + g, 0.2, 1.05, 0.03, 0.03, FERRO);
      }
    }
  }
  roof(M.tiles, M.plain, ring, [], top, rgb('#b4563f'), { depth: 6, slope: 0.6, eave: 0.8 });
}

export function pecile(city, M) {
  palazzoAngolo(city, M);
  palazzoDietro(city, M, city.buildings[15179].h);
  // semafori gialli agli angoli, con il braccio sul largo
  for (const [x, z, dx, dz] of [[-262.6, -96.3, 3.2, -1], [-252.3, -96.5, -2.8, 0.6], [-252.5, -83.6, -2.5, -1.5]]) {
    const y = city.height(x, z), turn = Math.atan2(dz, dx), len = Math.hypot(dx, dz);
    box(M.plain, x, y, z, 0.14, 4.6, 0.14, GIALLO);
    box(M.plain, x + dx / 2, y + 4.5, z + dz / 2, len, 0.1, 0.1, GIALLO, turn);
    for (const [px, pz, py] of [[x, z, 2.5], [x + dx, z + dz, 3.8]]) {
      box(M.plain, px, y + py, pz, 0.34, 0.92, 0.34, GIALLO);
      for (const [k, c] of ['#c8362b', '#d99a1c', '#2f9d55'].entries())
        for (const s of [0.18, -0.18]) box(M.plain, px + s, y + py + 0.64 - k * 0.26, pz, 0.02, 0.18, 0.18, rgb(c));
    }
  }
}

// strisce pedonali: centro, direzione in cui si cammina, lunghezza dell'attraversamento
export const STRISCE = [[-255.6, -101, 1, 0.15, 6.4], [-263.5, -93.2, -0.17, 1, 6], [-250.8, -86.8, -0.13, 1, 5.4]].map(([x, z, dx, dz, lungo]) => {
  const l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
  const bande = [];
  for (let s = -lungo / 2; s < lungo / 2 - 0.3; s += 1) {
    const P = (a, b) => [x + ux * (s + a) - uz * b, z + uz * (s + a) + ux * b];
    bande.push([P(0, -1.5), P(0.5, -1.5), P(0.5, 1.5), P(0, 1.5)].flat());
  }
  return bande;
}).flat();
