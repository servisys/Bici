// La Costiera triestina: i Topolini e il Faro della Vittoria a Barcola, le
// barche nei porticcioli, il Castello di Duino sullo sperone. Modellato
// guardando immagini usate solo come riferimento.
import * as THREE from '../vendor/three.module.min.js';
import { lathe, box, rgb, roof, oriented, hash } from './geom.js';
import { sheet, wallSeg, terrenoFine } from './monumenti.js';

const P = (x, z) => new THREE.Vector2(x, z);
const MARE_N = [-0.74, 0.67];                      // a Barcola il mare è a sud-ovest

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

function inAcqua(city, x, z) {
  // contano anche i buchi (moli e isolotti): dentro un numero dispari di anelli si è in acqua
  city.mari ??= city.areas.filter(a => a.kind === 'water').map(a => ({ box: a.box, p: a.rings.map(r => Array.from({ length: r.length / 2 }, (_, i) => [r[2 * i], r[2 * i + 1]])) }));
  return city.mari.some(a => x > a.box[0] && x < a.box[2] && z > a.box[1] && z < a.box[3] && a.p.filter(p => dentro(p, x, z)).length % 2 === 1);
}

// ---- Castello di Duino: il piano in cima allo sperone, a picco sul mare
const SPERONE = [[-8478, -7695], [-8478, -7640], [-8462, -7620], [-8445, -7604], [-8425, -7622], [-8413, -7642], [-8417, -7690], [-8435, -7702], [-8462, -7706]];
const A_PICCO = [1, 2, 3, 4];                      // i lati verso il mare
const ALTO = 32;                                   // quota stimata, sul mare

export function duinoPrima(city) {
  const base = city.terrain.base, x0 = -8540, z0 = -7760, passo = 4, nx = 42, nz = 48, q = [];
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * passo, z = z0 + j * passo, lato = k => distLato(x, z, SPERONE[k], SPERONE[(k + 1) % SPERONE.length]);
      let y = city.ground(x, z) + base;
      const mare = Math.min(...A_PICCO.map(lato)), terra = Math.min(...SPERONE.map((_, k) => lato(k)));
      if (dentro(SPERONE, x, z)) y = ALTO;
      else if (mare <= terra + 0.01) y = mare < 9 ? Math.min(y, 5) + (ALTO - Math.min(y, 5)) * Math.max(0, 1 - mare / 5) : y;
      else if (terra < 36) y += (ALTO - y) * (1 - terra / 36);
      q.push(y - base);
    }
  terrenoFine(city, { x0, z0, passo, nx, nz, q });
}

function duino(city, M) {
  const base = city.terrain.base, g = ALTO - base, mare = -base;
  const i = city.buildings.findIndex((_, k) => city.landmarks.get(k)?.startsWith('Castello di Duino'));
  if (i < 0) return;
  const ring = oriented(city.buildings[i].rings[0], false);
  const punti = THREE.ShapeUtils.isClockWise(ring) ? ring : [...ring].reverse();
  const OCRA = '#dfbb62', CORNICE = '#efece2', SCURI = '#6a2a2c', GRIGIO = '#aaa699';
  const finestre = (f, da, piani, passo) => {
    const n = Math.floor(f.len / passo);
    for (let k = 0; k < n; k++)
      for (let p = 0; p < piani; p++) {
        const u = f.len / n * (k + 0.5), y = da + p * 3.6;
        f.quad(M.plain, u - 0.6, u + 0.6, y - 0.12, y + 1.72, 0.05, CORNICE);
        f.quad(M.plain, u - 0.45, u + 0.45, y, y + 1.6, 0.09, SCURI);
      }
  };
  punti.forEach((a, k) => {
    const b = punti[(k + 1) % punti.length], f = sheet(M, a, b);
    wallSeg(city, a, b);
    f.quad(M.plain, 0, f.len, g - 2, g + 15, 0, OCRA);
    f.quad(M.plain, -0.1, f.len + 0.1, g + 14.6, g + 15, 0.15, CORNICE);
    if (f.len > 3) finestre(f, g + 1.4, 4, 3.4);
  });
  roof(M.tiles, M.plain, ring, [], g + 15, rgb('#b5603c'), { depth: 6, slope: 0.36, eave: 0.6 });
  // le parti medievali in pietra grigia, merlate, verso terra
  const blocco = (cx, cz, lx, lz, h, finestrato) => {
    const c = [P(cx - lx / 2, cz - lz / 2), P(cx - lx / 2, cz + lz / 2), P(cx + lx / 2, cz + lz / 2), P(cx + lx / 2, cz - lz / 2)];
    const pti = THREE.ShapeUtils.isClockWise(c) ? c : [...c].reverse();
    pti.forEach((a, k) => {
      const b = pti[(k + 1) % 4], f = sheet(M, a, b), e = b.clone().sub(a).normalize();
      wallSeg(city, a, b);
      f.quad(M.stone, 0, f.len, g - 2, g + h, 0, GRIGIO);
      if (finestrato) finestre(f, g + h - 12, 3, 3.6);
      for (let t = 0.8; t < f.len - 0.4; t += 2.2) box(M.stone, a.x + e.x * t, g + h, a.y + e.y * t, 1.2, 1.3, 0.7, rgb('#c2beb0'), Math.atan2(e.y, e.x));
    });
    box(M.plain, cx, g + h - 0.3, cz, lx, 0.3, lz, rgb('#8f8b80'));
  };
  blocco(-8452, -7666, 17, 17, 21, true);
  blocco(-8437, -7674, 9, 9, 31, false);
  blocco(-8441, -7642, 6, 6, 23, false);
  box(M.plain, -8437, g + 31, -7674, 0.15, 7, 0.15, rgb('#cccccc'));
  box(M.plain, -8435.8, g + 36.4, -7674, 2.2, 1.3, 0.05, rgb('#c8102e'));
  for (const [x, z] of [[-8440, -7625], [-8433, -7655], [-8456, -7647]]) box(M.plain, x, g + 17, z, 1, 3.4, 0.8, rgb('#c9ad86'));
  // lo sperone: roccia chiara, irregolare, con la macchia
  A_PICCO.forEach(k => {
    const a = P(...SPERONE[k]), b = P(...SPERONE[(k + 1) % SPERONE.length]);
    const prova = sheet(M, a, b), m = prova.at(prova.len / 2, 0, 1);
    const f = dentro(SPERONE, m[0], m[2]) ? sheet(M, b, a) : prova;
    roccia(M, f, g, Math.max(mare + 3, g - 30), k);
    for (let u = 0.3; u < f.len; u += 2) f.quad(M.stone, u - 0.15, u + 0.15, g, g + 1, 0.6, '#c9c5b8');
    f.quad(M.stone, 0, f.len, g + 0.9, g + 1.1, 0.6, '#d8d4c8');
    wallSeg(city, a, b);
  });
  for (let k = 0; k < 9; k++) {                                        // cipressi sulla terrazza
    const x = -8476 + hash(k, 5) % 6, z = -7692 + k * 6;
    lathe(M.plain, x, z, city.ground(x, z), [[0.3, 0], [1.1, 1.5], [0.9, 6], [0.05, 9 + k % 3]], rgb('#27452c'), 7);
  }
}

// parete di roccia a blocchi sfalsati, con ciuffi di verde
function roccia(M, f, su, giu, seme) {
  const n = Math.max(2, Math.round(f.len / 3)), m = 6;
  const punto = (i, j) => {
    const sporge = j === 0 ? 0.6 : 1 + (hash(i + seme * 31, j) % 100) / 100 * 3 + j / m * 2;
    return f.at(f.len * i / n, su - (su - giu) * j / m + (j && j < m ? hash(j, i + seme) % 20 / 10 - 1 : 0), sporge);
  };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const c = ['#c9c6bb', '#b3afa3', '#d8d5ca', '#9d998d'][hash(i * 7 + seme, j * 3) % 4];
      M.stone.quad(punto(i, j + 1), punto(i + 1, j + 1), punto(i + 1, j), punto(i, j), rgb(c), [0, 0, 1, 0, 1, 1.5, 0, 1.5]);
      if (hash(i + 2, j + seme) % 3 === 0) {
        const [x, y, z] = punto(i, j);
        lathe(M.plain, x, z, y - 1, [[0.1, 0], [1.4, 0.7], [1, 1.6], [0.05, 2.1]], rgb('#3f5c30'), 6);
      }
    }
}

// ---- le falesie: dove la costa sale subito, roccia chiara dal mare in su
function falesie(city, M) {
  const mare = -city.terrain.base, sale = [];
  for (const a of city.areas) {
    if (a.kind !== 'water' || a.box[0] > -500 || a.box[2] < -8900) continue;
    const r = a.rings[0];
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length, ax = r[i], az = r[i + 1], bx = r[j], bz = r[j + 1], L = Math.hypot(bx - ax, bz - az);
      for (let t = 0; t < L; t += 7) {
        const u = t / L, v = Math.min(1, (t + 7) / L);
        sale.push([ax + (bx - ax) * u, az + (bz - az) * u, ax + (bx - ax) * v, az + (bz - az) * v, -(bz - az) / L, (bx - ax) / L]);
      }
    }
  }
  const quota = (x, z) => city.ground(x, z);
  for (const [ax, az, bx, bz, nx0, nz0] of sale) {
    if (ax < -8800 || ax > -1000 || az > -500) continue;          // dai pressi di Miramare in su
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, s = inAcqua(city, mx + nx0 * 3, mz + nz0 * 3) ? -1 : 1;
    const nx = nx0 * s, nz = nz0 * s;                              // verso terra
    if (inAcqua(city, mx + nx * 3, mz + nz * 3) || quota(mx + nx * 18, mz + nz * 18) - mare < 7) continue;
    if (mx > -100 && mx < 130 && mz > -80 && mz < 135) continue;   // Miramare ha le sue mura
    if ([0, 3, 7, 11, 15, 19].some(d => city.onRoad?.(mx + nx * d, mz + nz * d))) continue;   // mai sopra una strada
    const passi = [0, 5, 11, 18];
    const punto = (x, z, k) => {
      const h = hash(x, z + k), d = passi[k] + (k ? h % 30 / 10 - 1.5 : -1);
      const y = k === 0 ? mare - 0.5 : quota(x + nx * d, z + nz * d) + (k === 3 ? 0.2 : 1 + h % 18 / 10);
      return [x + nx * d, y, z + nz * d];
    };
    for (let k = 0; k < 3; k++) {
      const c = ['#cfccc1', '#b9b5a9', '#dedbd0', '#a5a195'][hash(mx + k, mz) % 4];
      M.stone.quad(punto(ax, az, k), punto(bx, bz, k), punto(bx, bz, k + 1), punto(ax, az, k + 1), rgb(c), [0, 0, 1, 0, 1, 1, 0, 1]);
    }
    for (let k = 1; k < 3; k++) {                                   // la macchia fra le rocce
      const h = hash(mx, mz + k * 17);
      if (h % 5 > 1) continue;
      const [x, y, z] = punto(ax, az, k), r = 1.2 + h % 14 / 10;
      lathe(M.plain, x, z, y - 0.6, [[0.1, 0], [r, r * 0.5], [r * 0.7, r * 1.1], [0.05, r * 1.5]], rgb(h % 2 ? '#3f5c30' : '#54703a'), 6);
    }
  }
  // la spiaggetta di ghiaia nell'insenatura sotto lo sperone
  for (let k = 0; k < 260; k++) {
    const x = -8532 + hash(k, 1) % 52, z = -7672 + hash(1, k) % 26;
    if (!inAcqua(city, x, z + 7) || inAcqua(city, x, z - 7)) continue;
    const r = 0.8 + hash(k, k) % 10 / 10;
    lathe(M.stone, x, z, Math.max(mare, quota(x, z)) - 0.2, [[r * 1.6, 0], [r, 0.35], [0.05, 0.45]], rgb(k % 2 ? '#d6d0bd' : '#c3bca8'), 6);
  }
}

// ---- Sistiana: i pontili galleggianti con le barche ai due lati
function pontili(city, M) {
  const mare = -city.terrain.base;
  for (let z = -7470; z <= -7340; z += 26) {
    let x = -6480;
    while (x < -6200 && inAcqua(city, x + 4, z)) x += 4;           // la riva a est
    if (x >= -6200 || !inAcqua(city, x - 40, z)) continue;
    const L = 55, cx = x - L / 2 + 3;
    box(M.stone, cx, mare - 0.2, z, L, 0.7, 2.4, rgb('#b9ad96'));
    for (let px = x - L + 4; px < x - 4; px += 4.2)
      for (const s of [-1, 1]) {
        const h = hash(px, z * s);
        if (h % 5 === 0 || !inAcqua(city, px, z + s * 6)) continue;
        box(M.plain, px, mare + 0.1, z + s * 4.2, 1.7, 0.8, 5 + h % 3, rgb(['#f0eee8', '#f0eee8', '#2f5f9e', '#b23b32'][h % 4]));
        if (h % 2) box(M.plain, px, mare + 0.8, z + s * 4.2, 0.12, 8, 0.12, rgb('#cfd2d6'));
      }
  }
}

// ---- i Topolini: terrazze a mezzaluna sul mare
function topolini(city) {
  const base = city.terrain.base, out = [];
  city.landmarks.forEach((n, i) => {
    if (!n.includes('Topolino')) return;
    const r = city.buildings[i].rings[0], k = r.length / 2;
    let x = 0, z = 0;
    for (let j = 0; j < r.length; j += 2) { x += r[j] / k; z += r[j + 1] / k; }
    out.push({ x: x + MARE_N[0] * 7, z: z + MARE_N[1] * 7, y: Math.max(city.ground(x, z), 1.4 - base), r: 13 });
  });
  return out;
}
const sulTopolino = (t, x, z) => (x - t.x) ** 2 + (z - t.z) ** 2 < t.r * t.r && (x - t.x) * MARE_N[0] + (z - t.z) * MARE_N[1] > -5;

function barcola(city, M) {
  const mare = -city.terrain.base;
  for (const t of city.topolini) {
    const a0 = Math.atan2(MARE_N[1], MARE_N[0]), bordo = [];
    for (let k = 0; k <= 14; k++) {
      const a = a0 - Math.PI / 2 + k / 14 * Math.PI;
      bordo.push(P(t.x + Math.cos(a) * t.r, t.z + Math.sin(a) * t.r));
    }
    for (let k = 0; k < 14; k++) {
      const a = bordo[k], b = bordo[k + 1];
      M.stone.top([t.x, t.y + 0.06, t.z], [a.x, t.y + 0.06, a.y], [b.x, t.y + 0.06, b.y], rgb('#d9d3c4'));
      M.stone.wall(a, b, mare - 1, t.y + 0.06, rgb('#b4ac9a'), 0, a.distanceTo(b) / 3, 0, 1);
      const e = b.clone().sub(a).normalize(), ang = Math.atan2(e.y, e.x), len = a.distanceTo(b);
      box(M.plain, (a.x + b.x) / 2, t.y + 1, (a.y + b.y) / 2, len, 0.08, 0.08, rgb('#e8e8e4'), ang);
      box(M.plain, a.x, t.y, a.y, 0.1, 1.05, 0.1, rgb('#e8e8e4'), ang);
      wallSeg(city, a, b);
    }
  }
}

function faro(city, M) {
  const i = city.buildings.findIndex((_, k) => city.landmarks.get(k) === 'Faro della Vittoria');
  if (i < 0) return;
  const r = city.buildings[i].rings[0], k = r.length / 2;
  let x = 0, z = 0;
  for (let j = 0; j < r.length; j += 2) { x += r[j] / k; z += r[j + 1] / k; }
  const y = city.ground(x, z), PIETRA = rgb('#d8d4c6'), CHIARO = rgb('#ebe8dc');
  // il rilievo LiDAR dà 43 m di altezza: il modello si schiaccia in proporzione
  const V = 0.75;
  const giro = (mesh, fondo, profilo, colore, lati) => lathe(mesh, x, z, y + fondo * V, profilo.map(([r, h]) => [r, h * V]), colore, lati);
  giro(M.stone, -3, [[12, 0], [11, 13], [11.6, 13.4], [11.6, 14.4], [6, 14.4]], PIETRA, 12);
  giro(M.stone, 11, [[5.4, 0], [3.9, 36], [5, 37], [5, 38.4], [3.2, 38.4]], CHIARO, 16);
  giro(M.plain, 49.4, [[3, 0], [3, 3.4]], rgb('#4a6472'), 10);
  giro(M.plain, 52.8, [[3.6, 0], [3, 1.4], [1.4, 2.8], [0.3, 3.3]], rgb('#8a6b35'), 12);
  // la Vittoria con le ali aperte
  const oro = rgb('#7a6a3a'), alto = y + 56 * V;
  giro(M.plain, 56, [[0.7, 0], [0.45, 2.4], [0.55, 3.2], [0.3, 3.6], [0.4, 4.2], [0.05, 4.6]], oro, 8);
  for (const s of [-1, 1]) M.plain.tri([x, alto + 1.5, z], [x + s * 4, alto + 4.5, z + s], [x + s * 0.8, alto + 2.6, z], oro);
  wallSeg(city, P(x - 12, z), P(x, z - 12)); wallSeg(city, P(x, z - 12), P(x + 12, z));
  wallSeg(city, P(x + 12, z), P(x, z + 12)); wallSeg(city, P(x, z + 12), P(x - 12, z));
}

// barche ormeggiate: in acqua, ma a pochi metri da riva
export function barche(city, M, cx, cz, raggio) {
  const mare = -city.terrain.base;
  for (let x = cx - raggio; x < cx + raggio; x += 7)
    for (let z = cz - raggio; z < cz + raggio; z += 7) {
      const h = hash(x, z), px = x + h % 20 / 10, pz = z + h % 30 / 10;
      if (h % 3 === 0 || !inAcqua(city, px, pz)) continue;
      const riva = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !inAcqua(city, px + a * 16, pz + b * 16));
      if (!riva || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !inAcqua(city, px + a * 3, pz + b * 3))) continue;
      const ang = h % 2 ? 0.6 : 0.75, col = rgb(['#eceae4', '#eceae4', '#2f5f9e', '#b23b32', '#2f7a5e'][h % 5]);
      box(M.plain, px, mare + 0.15, pz, 5, 0.8, 1.7, col, ang);
      box(M.plain, px, mare + 0.95, pz, 1.6, 0.6, 1.1, rgb('#d8d8d2'), ang);
      if (h % 4 === 1) box(M.plain, px, mare + 0.9, pz, 0.12, 7, 0.12, rgb('#c9ccd0'));
    }
}

// gli edifici che qui hanno un modello loro (il disegno generico va saltato)
const PROPRI = ['Castello di Miramare', 'Castello di Duino', 'Faro della Vittoria'];

export function costieraPrima(city) {
  city.landmarks.forEach((n, i) => { if (PROPRI.some(p => n.startsWith(p))) city.buildings[i].skip = true; });
  duinoPrima(city);
  city.topolini = topolini(city);
  const sotto = city.ground;
  city.ground = (x, z) => city.topolini.find(t => sulTopolino(t, x, z))?.y ?? sotto(x, z);
}

// Il muro del lungomare: dove lungo il mare corre una via bassa (Barcola, viale Miramare) la riva
// è un muro in pietra col suo cordolo, non il terreno che entra in acqua. Falesie, spiagge e
// Miramare (che ha il suo bastione) restano come sono.
function lungomare(city, M) {
  const mare = -city.terrain.base;
  for (const a of city.areas) {
    if (a.kind !== 'water') continue;
    for (const r of a.rings)
      for (let i = 0; i < r.length; i += 2) {
        const ax = r[i], az = r[i + 1], bx = r[(i + 2) % r.length], bz = r[(i + 3) % r.length];
        const lungo = Math.hypot(bx - ax, bz - az), n = Math.ceil(lungo / 6);
        if (lungo < 0.5) continue;
        const nx = -(bz - az) / lungo, nz = (bx - ax) / lungo;
        for (let k = 0; k < n; k++) {
          const px = ax + (bx - ax) * k / n, pz = az + (bz - az) * k / n, qx = ax + (bx - ax) * (k + 1) / n, qz = az + (bz - az) * (k + 1) / n;
          const x = (px + qx) / 2, z = (pz + qz) / 2;
          if (Math.hypot(x, z) < 330) continue;                               // Miramare
          const bagnato = inAcqua(city, x + nx * 2, z + nz * 2);
          if (bagnato === inAcqua(city, x - nx * 2, z - nz * 2)) continue;
          const verso = bagnato ? 1 : -1;                                     // da che parte sta il mare
          if (!inAcqua(city, x + nx * verso * 14, z + nz * verso * 14)) continue;
          // una diga o un molo: di terra ce n'è poca, e di là c'è ancora acqua; il piano va fatto, se no il mare la copre
          let largo = 0;
          for (let d = 2; d <= 16 && !largo; d += 2) if (inAcqua(city, x - nx * verso * d, z - nz * verso * d)) largo = d;
          if (city.height(x - nx * verso * 7, z - nz * verso * 7) > mare + 4.5 || !(largo || city.nearestRoad(x, z, 40, s => s.type <= 3))) continue;
          if (city.topolini.some(t => sulTopolino(t, x, z))) continue;
          // il piano del muro è quello della terra poco dentro, così corre liscio; verso terra copre la
          // discesa del terreno, senza arrivare sulla carreggiata
          const cima = (u, v) => Math.max(mare + 1, city.height(u - nx * verso * 7, v - nz * verso * 7) + 0.08);
          const p = P(px, pz), q = P(qx, qz), alto = Math.max(cima(px, pz), cima(qx, qz));
          M.stone.wall(verso > 0 ? p : q, verso > 0 ? q : p, mare - 1, alto, rgb('#a59d8c'), 0, p.distanceTo(q) / 3, 0, 1);
          const via = city.nearestRoad(x, z, 14, s => s.type <= 3);
          const piano = largo ? largo / 2 + 0.5 : Math.max(0.7, Math.min(6.5, via ? via.d - via.road.w / 2 : 6.5));
          box(M.plain, x - nx * verso * (piano / 2 - 0.25), alto - 0.12, z - nz * verso * (piano / 2 - 0.25), p.distanceTo(q) + 0.1, 0.18, piano, rgb('#b9b2a2'), Math.atan2(qz - pz, qx - px));
          box(M.plain, x, alto - 0.05, z, p.distanceTo(q) + 0.1, 0.18, 0.6, rgb('#d9d3c4'), Math.atan2(qz - pz, qx - px));
        }
      }
  }
}

export function costiera(city, M) {
  falesie(city, M);
  lungomare(city, M);
  pontili(city, M);
  barcola(city, M);
  faro(city, M);
  duino(city, M);
  for (const [x, z, r] of [[3190, 2850, 110], [-150, -1150, 90], [-6420, -7420, 170], [-8750, -7750, 90]]) barche(city, M, x, z, r);
}
