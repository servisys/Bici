// L'ospedale Santa Maria della Misericordia: parcheggio in basso, ingresso al
// primo livello su un viadotto, scalinata per chi va a piedi, facciata a
// griglia di finestre. Forme da foto viste solo come riferimento.
import * as THREE from '../vendor/three.module.min.js';
import { Mesh, rgb, box, roof, oriented, lathe } from './geom.js';
import { segmentDistance } from './data.js';
import { carShape } from './carshape.js';

const H = 4.6, HALF = 3.5, FRONT = 24.5, A0 = 5, A1 = 92;         // quota e misure del piano alto
// coordinate di facciata: "a" lungo il prospetto, "n" verso il parcheggio
const AX = [0.42, -0.9075], NX = [0.9075, 0.42], O = [-563, -1500];
const P = (a, n) => [O[0] + AX[0] * a + NX[0] * n, O[1] + AX[1] * a + NX[1] * n];
const AN = (x, z) => [(x - O[0]) * AX[0] + (z - O[1]) * AX[1], (x - O[0]) * NX[0] + (z - O[1]) * NX[1]];
// le due rampe: punti e quota (0 a terra, 1 in alto)
const RAMPS = [
  [P(-36, 21), P(A0, 21)],
  [P(A1 - 3, 21), [-497, -1574], [-484, -1578], [-470, -1577], [-445, -1567], [-421, -1556], [-409, -1549]],
];
const lengths = RAMPS.map(r => r.slice(1).reduce((l, p, i) => [...l, l[i] + Math.hypot(p[0] - r[i][0], p[1] - r[i][1])], [0]));

const onSlab = (a, n) => a >= A0 && a <= A1 && n >= -0.5 && n <= FRONT;

// Sul piazzale ci sono due piani: "upper" dice su quale si sta. Si decide
// fuori dal piazzale (rampe, scalinata, parcheggio) e lì dentro resta quello.
export function ospedaleTrack(city, ride) {
  const x = ride.x, z = ride.z;
  if (!ride.flies && onSlab(...AN(x, z))) return;
  city.upper = ride.y - city.ground(x, z) > (ride.flies ? 3 : 2.3);
}

// quota in più rispetto al terreno: piano alto e rampe
export function ospedaleRise(x, z, upper) {
  if (x < -620 || x > -395 || z < -1630 || z > -1420) return 0;
  const [a, n] = AN(x, z);
  if (onSlab(a, n)) return upper ? H : 0;
  for (let k = 0; k < RAMPS.length; k++) {
    const r = RAMPS[k], l = lengths[k], total = l[l.length - 1];
    for (let i = 0; i + 1 < r.length; i++) {
      const [ax, az] = r[i], dx = r[i + 1][0] - ax, dz = r[i + 1][1] - az, len = Math.hypot(dx, dz);
      const t = ((x - ax) * dx + (z - az) * dz) / (len * len);
      if (t < -0.02 || t > 1.02 || segmentDistance(x, z, ax, az, ax + dx, az + dz).d > HALF) continue;
      const along = l[i] + Math.max(0, Math.min(1, t)) * len;
      return H * (k ? 1 - along / total : along / total);
    }
  }
  return 0;
}

const UP = { level: 1 }, DOWN = { level: 0 };
const VIOLET = rgb('#8a5a86'), LINE = rgb('#eeeae0');
const WHITE = rgb('#ffffff'), PINK = rgb('#dcae98'), PINKDARK = rgb('#a9877a'), ASPHALT = rgb('#77787a'), PAVING = rgb('#b7b0a4');
const SHADE = rgb('#2c2725'), GLASS = rgb('#33424d'), METAL = rgb('#cfd2d4'), RUST = rgb('#8a4a30'), BLUE = rgb('#2f66b0'), STEP = rgb('#c4bcae');
// contorno del porfido (x, z, x, z …): sotto il viadotto e il parcheggio
export const PIAZZALE_OSPEDALE = [P(-3, 0), P(-6, 24), P(-8, 45), P(4, 68), P(60, 72), P(94, 56), P(96, 30), P(92, 0)].flat();

function canvasTexture(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export function ospedale(city, M, scene) {
  const g0 = (x, z) => city.ground(x, z);
  const base = Math.max(g0(...P(20, 21)), g0(...P(70, 21)), g0(...P(45, 5)));
  const top = base + H;                                     // calpestio del piano alto
  const facade = new Mesh();
  const map = canvasTexture(128, 128, g => {                // una finestra quadrata, grande e incassata
    g.fillStyle = '#d9b5a0'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#eccdb9'; g.fillRect(0, 0, 128, 7); g.fillRect(0, 0, 7, 128);
    g.fillStyle = '#6e4e41'; g.fillRect(14, 12, 106, 104);       // vano in ombra
    g.fillStyle = '#b48a76'; g.beginPath(); g.moveTo(120, 12); g.lineTo(108, 24); g.lineTo(108, 104); g.lineTo(120, 116); g.fill();
    g.fillStyle = '#efd8c6'; g.fillRect(14, 104, 106, 12);       // davanzale
    g.fillStyle = '#2f3b46'; g.fillRect(26, 24, 82, 80);
    g.fillStyle = '#efe2c0'; g.fillRect(26, 24, 82, 46);         // tenda crema
    g.fillStyle = '#d9c99f'; for (let y = 32; y < 70; y += 9) g.fillRect(26, y, 82, 2);
    g.fillStyle = '#cfc8b6'; g.fillRect(65, 24, 4, 80);
  }, true);
  const material = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, emissiveMap: map, emissive: '#5a5a5a' });

  const solid = (p, q, extra) => {
    const seg = [p[0], p[1], q[0], q[1]];
    Object.assign(seg, { open: [], solid: true, keep: true }, extra);
    city.walls.add(...seg, seg);
  };
  const both = (mesh, pts, color) => mesh.quad(...pts, color);      // "plain" si vede dai due lati
  const at3 = (p, y) => [p[0], y, p[1]];
  const wall = (p, q, y0, y1, color, y0q = y0, y1q = y1) => both(M.plain, [at3(p, y0), at3(q, y0q), at3(q, y1q), at3(p, y1)], color);
  const flat = (a0, a1, n0, n1, y, color) => M.plain.quad(at3(P(a0, n0), y), at3(P(a1, n0), y), at3(P(a1, n1), y), at3(P(a0, n1), y), color),
    deck = (a0, a1, n0, n1, y, color) => both(M.plain, [at3(P(a0, n0), y), at3(P(a1, n0), y), at3(P(a1, n1), y), at3(P(a0, n1), y)], color);
  const turn = Math.atan2(AX[1], AX[0]);
  // cubetti di porfido grigio-marrone, a misura di metro
  let cs = 5;
  const crnd = () => (cs = (cs * 16807) % 2147483647) / 2147483647;
  const porfido = canvasTexture(256, 256, g => {
    g.fillStyle = '#6d645c'; g.fillRect(0, 0, 256, 256);
    for (let j = 0; j < 20; j++)
      for (let i = 0; i < 20; i++) {
        const c = 108 + crnd() * 45, warm = crnd() * 16;
        g.fillStyle = `rgb(${c + warm},${c + warm * 0.4},${c - 2})`;
        g.fillRect((i + (j % 2) / 2) * 12.8 % 256, j * 12.8, 11.2, 11.2);
      }
  }, true);
  const stones = new Mesh();
  const cubes = (a, ya, b, yb, c, yc, d, yd) => stones.quad(at3(a, ya), at3(b, yb), at3(c, yc), at3(d, yd), WHITE,
    [a, b, c, d].flatMap(p => [p[0] / 2.2, p[1] / 2.2]));

  // ---- il corpo principale: sopra l'ingresso quattro file di finestre
  const ring = oriented(city.buildings[5890].rings[0], false);
  const low = Math.min(...ring.map(p => g0(p.x, p.y))) - 0.3, rows = top + 4.2, eaves = rows + 4 * 3.4 + 0.8;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], bays = Math.max(1, Math.round(p.distanceTo(q) / 3.6));
    facade.wall(p, q, rows, rows + 4 * 3.4, WHITE, 0, bays, 0, 4);
    M.plain.wall(p, q, rows + 4 * 3.4, eaves, PINK);
    M.plain.wall(p, q, low, top, PINKDARK);
    M.plain.wall(p, q, top, top + 3.4, GLASS);
    M.plain.wall(p, q, top + 3.4, rows, PINK);
    const n = Math.round(p.distanceTo(q) / 3.6);
    for (let k = 0; k <= n; k++) { const s = p.clone().lerp(q, k / (n || 1)); box(M.plain, s.x, top, s.y, 0.45, 3.4, 0.45, PINK, turn); }
    solid([p.x, p.y], [q.x, q.y]);
  });
  roof(M.flat, M.plain, ring, [], eaves, rgb('#8d8a85'), { depth: 0, eave: 0 });
  for (let k = 0; k < 3; k++) {                              // bandiere sul tetto
    const [x, z] = P(50 + k * 4, -3);
    box(M.plain, x, eaves, z, 0.12, 6, 0.12, METAL);
    box(M.plain, x + 0.6, eaves + 4.6, z - 0.3, 1.5, 1, 0.04, rgb(['#2f9e5b', '#f4f4f0', '#2a5cb0'][k]), turn);
  }
  // pensilina continua sopra l'ingresso
  deck(A0 + 3, A1 - 3, -0.2, 7, top + 3.5, PINK); deck(A0 + 3, A1 - 3, -0.2, 7, top + 4.1, PINK);
  wall(P(A0 + 3, 7), P(A1 - 3, 7), top + 3.5, top + 4.1, PINK);
  for (const a of [A0 + 3, A1 - 3]) wall(P(a, -0.2), P(a, 7), top + 3.5, top + 4.1, PINK);

  // ---- piano alto: marciapiede, corsia, parapetti rosa
  flat(A0, A1, 0, 17.5, top + 0.02, PAVING);
  cubes(P(A0, 17.5), top + 0.03, P(A1, 17.5), top + 0.03, P(A1, FRONT), top + 0.03, P(A0, FRONT), top + 0.03);
  flat(A0, A1, 18.1, 18.25, top + 0.05, LINE);
  wall(P(A0, 17.5), P(A1, 17.5), top, top + 0.14, METAL);
  // muretto rosa con il corrimano viola
  const rail = (p, q, y0, y1) => {
    wall(p, q, y0 + 1.12, y0 + 1.2, VIOLET, y1 + 1.12, y1 + 1.2);
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2.5));
    for (let k = 0; k <= n; k++) box(M.plain, p[0] + (q[0] - p[0]) * k / n, y0 + (y1 - y0) * k / n + 0.95, p[1] + (q[1] - p[1]) * k / n, 0.06, 0.22, 0.06, VIOLET);
  };
  const parapet = (p, q, y0, y1, extra) => { wall(p, q, y0 - 0.5, y0 + 0.95, PINK, y1 - 0.5, y1 + 0.95); rail(p, q, y0, y1); solid(p, q, extra); };
  parapet(P(A0, FRONT), P(A1, FRONT), top, top, UP);
  parapet(P(A1, 0), P(A1, 17.5), top, top, UP);
  parapet(P(A0, 0), P(A0, 8), top, top, UP);
  parapet(P(A0, 15), P(A0, 17.5), top, top, UP);
  wall(P(A0, 0), P(A0, 8), low, top, PINKDARK); wall(P(A0, 15), P(A0, 17.5), low, top, PINKDARK); wall(P(A1, 0), P(A1, FRONT), low, top, PINKDARK);
  // sotto le testate si passa solo dal lato lungo
  solid(P(A0, 0), P(A0, 8), DOWN); solid(P(A0, 15), P(A0, FRONT), DOWN); solid(P(A1, 0), P(A1, FRONT), DOWN);
  // sotto si passa: soffitto, bordo e due file di pilastri a fungo
  deck(A0, A1, 0, FRONT, top - 0.45, PINKDARK);
  wall(P(A0, FRONT), P(A1, FRONT), top - 0.9, top - 0.45, PINK);
  for (let a = A0 + 2; a < A1; a += 6.5)
    for (const n of [11, FRONT - 0.9]) {
      const [x, z] = P(a, n), y = g0(x, z), h = top - y;
      lathe(M.plain, x, z, y, [[0.45, 0], [0.4, h * 0.55], [1.4, h - 0.65], [1.5, h - 0.45]], PINK, 14);
      solid([x - 0.35, z], [x + 0.35, z], DOWN); solid([x, z - 0.35], [x, z + 0.35], DOWN);
    }
  // ---- le rampe
  RAMPS.forEach((r, k) => {
    const l = lengths[k], total = l[l.length - 1];
    const pts = [];
    for (let i = 0; i + 1 < r.length; i++) {
      const steps = Math.ceil((l[i + 1] - l[i]) / 3);
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        pts.push({ x: r[i][0] + (r[i + 1][0] - r[i][0]) * t, z: r[i][1] + (r[i + 1][1] - r[i][1]) * t, d: l[i] + (l[i + 1] - l[i]) * t });
      }
    }
    pts.push({ x: r.at(-1)[0], z: r.at(-1)[1], d: total });
    for (const p of pts) p.y = g0(p.x, p.z) + H * (k ? 1 - p.d / total : p.d / total) + 0.05;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], len = Math.hypot(b.x - a.x, b.z - a.z);
      p.l = [p.x + (b.z - a.z) / len * HALF, p.z - (b.x - a.x) / len * HALF];
      p.r = [p.x - (b.z - a.z) / len * HALF, p.z + (b.x - a.x) / len * HALF];
    });
    pts.slice(1).forEach((q, i) => {
      const p = pts[i];
      cubes(p.l, p.y, q.l, q.y, q.r, q.y, p.r, p.y);
      for (const [t0, t1] of [[0.06, 0.09], [0.91, 0.94]]) {
        const lerp = (s, t) => [s.l[0] + (s.r[0] - s.l[0]) * t, s.l[1] + (s.r[1] - s.l[1]) * t];
        both(M.plain, [at3(lerp(p, t0), p.y + 0.03), at3(lerp(q, t0), q.y + 0.03), at3(lerp(q, t1), q.y + 0.03), at3(lerp(p, t1), p.y + 0.03)], LINE);
      }
      // sul piano alto la corsia continua nel piazzale: lì niente parapetto
      for (const side of ['l', 'r']) {
        const [a, n] = AN((p[side][0] + q[side][0]) / 2, (p[side][1] + q[side][1]) / 2);
        if (a >= A0 - 1 && a <= A1 + 1 && n <= FRONT + 0.3) continue;
        wall(p[side], q[side], g0(...p[side]) - 0.3, p.y + 0.9, PINK, g0(...q[side]) - 0.3, q.y + 0.9);
        rail(p[side], q[side], p.y - 0.05, q.y - 0.05);
        solid(p[side], q[side]);
      }
    });
  });

  // ---- scalinata per i pedoni, con la pensilina a fungo in cima
  {
    const bottom = g0(...P(A0 - 10, 11.5));
    for (let k = 0; k < 24; k++) {
      const a = A0 - 10 + k * 0.4 + (k >= 12 ? 0.6 : 0), y = bottom + (k + 1) * (top - bottom) / 24;
      const len = k === 11 ? 1 : 0.4;
      deck(a, a + len, 8, 15, y, STEP);
      wall(P(a, 8), P(a, 15), y - (top - bottom) / 24, y, rgb('#8f887c'));
      wall(P(a - 0.01, 8), P(a - 0.01, 15), y - 0.05, y + 0.01, rgb('#f4efe2'));      // il filo chiaro del gradino
    }
    for (const n of [8, 15]) {
      wall(P(A0 - 10.6, n), P(A0, n), bottom - 0.3, bottom + 1.1, PINK, top - 0.3, top + 1.1);
      solid(P(A0 - 10.6, n), P(A0, n));
    }
    solid(P(A0 - 10, 8), P(A0 - 10, 15), { step: true, keep: false });
    (city.stairs ||= []).push({ a: P(A0, 8), u: NX, out: [-AX[0], -AX[1]], len: 7, reach: 10, deep: 0.3, top, low: bottom });
    const [x, z] = P(A0 + 3, 11.5);
    lathe(M.plain, x, z, top, [[0.35, 0], [0.3, 2.6], [3.2, 3.6], [3.3, 3.8], [0.1, 4]], PINKDARK, 8);
    solid([x - 0.3, z], [x + 0.3, z]); solid([x, z - 0.3], [x, z + 0.3]);
  }

  // ---- parcheggio basso: strisce blu e auto in file (il porfido è nel suolo)
  const yard = (a, n, lift = 0.07) => { const p = P(a, n); return [p[0], g0(...p) + lift, p[1]]; };
  const stripe = (a0, n0, a1, n1) => {
    const w = a0 === a1 ? [0.06, 0] : [0, 0.06];
    both(M.plain, [yard(a0 - w[0], n0 - w[1], 0.11), yard(a1 - w[0], n1 - w[1], 0.11), yard(a1 + w[0], n1 + w[1], 0.11), yard(a0 + w[0], n0 + w[1], 0.11)], BLUE);
  };
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const cars = ['#e8e9ea', '#1d2127', '#9aa0a6', '#7b1f24', '#214a78'].map(c => { const m = new Mesh(); carShape(m, rgb(c)); return m.build(paint).geometry; });
  let seed = 3;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const heading = Math.atan2(NX[0], NX[1]);
  const posti = cars.map(() => []), auto = new THREE.Object3D();
  for (const n of [30, 41, 47, 58, 64]) {
    for (let a = 2; a <= 84; a += 2.6) {
      if (Math.abs(a - 40) < 4) continue;                    // il corsello centrale
      stripe(a - 1.3, n - 2.5, a - 1.3, n + 2.5);
      stripe(a - 1.3, n - 2.5, a + 1.3, n - 2.5);
      if (rnd() < 0.7) {
        const [x, z] = P(a, n), colore = Math.floor(rnd() * 5);
        auto.position.set(x, g0(x, z) + 0.02, z);
        auto.rotation.y = heading + (n === 47 || n === 64 ? Math.PI : 0);
        auto.updateMatrix();
        posti[colore].push(auto.matrix.clone());
        solid(P(a, n - 1.8), P(a, n + 1.8));
      }
    }
  }
  // un disegno per colore, non uno per auto; volando alti si spengono come le altre auto ferme
  posti.forEach((dove, c) => {
    if (!dove.length) return;
    const mesh = new THREE.InstancedMesh(cars[c], paint, dove.length);
    dove.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = true;
    mesh.userData.minuto = true;
    scene.add(mesh);
  });
  // alberelli e cartelli di settore
  const label = (text, bg, fg, w, h, size) => new THREE.MeshBasicMaterial({ map: canvasTexture(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    text.forEach(([t, s = size], i) => { g.font = `bold ${s}px Arial, sans-serif`; g.fillText(t, w / 2, h * (i + 0.62) / (text.length + 0.25)); });
  }), side: THREE.DoubleSide });
  const panel = (mat, p, y, w, h) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(p[0], y, p[1]);
    mesh.rotation.y = Math.atan2(-AX[0], -AX[1]);           // rivolto a chi arriva
    scene.add(mesh);
  };
  ['A', 'B', 'C', 'D'].forEach((s, i) => {
    const p = P(10 + i * 22, 44), y = g0(...p);
    box(M.plain, p[0], y, p[1], 0.12, 2.6, 0.12, METAL);
    panel(label([[s]], '#2f66b0', '#ffffff', 96, 96, 70), p, y + 3, 0.9, 0.9);
  });
  for (let a = 7.2; a <= 82; a += 13) for (const n of [44, 61]) {
    const [x, z] = P(a, n), y = g0(x, z);
    box(M.plain, x, y, z, 0.2, 2, 0.2, rgb('#6b5340'));
    lathe(M.plain, x, z, y + 1.8, [[0.2, 0], [1.3, 0.8], [1.4, 1.8], [0.8, 2.8], [0.05, 3.2]], rgb('#557f36'), 9);
    solid([x - 0.2, z], [x + 0.2, z]); solid([x, z - 0.2], [x, z + 0.2]);
  }
  // lampioni a due bracci
  for (const a of [12, 44, 76]) {
    const [x, z] = P(a, 71), y = g0(x, z);
    box(M.plain, x, y, z, 0.2, 10, 0.2, METAL);
    box(M.plain, x, y + 10, z, 3.4, 0.14, 0.14, METAL, turn);
    for (const s of [-1.7, 1.7]) box(M.plain, x + AX[0] * s, y + 9.85, z + AX[1] * s, 0.8, 0.22, 0.4, rgb('#5c6066'), turn);
  }

  // ---- portale con le indicazioni sopra la rampa d'ingresso
  {
    const a = -30, y = g0(...P(a, 21)) + ospedaleRise(...P(a, 21)), clear = 3.9;
    for (const n of [17.2, 24.8]) { const p = P(a, n); box(M.plain, p[0], y - 1.5, p[1], 0.3, clear + 3.6, 0.3, RUST, turn); solid(p, [p[0] + 0.2, p[1]]); }
    panel(label([['Ospedale S. Maria della Misericordia', 46], ['↑ Ingresso Principale', 66], ['Accettazione  Ambulatori  Amministrazione', 34]], '#f2c21c', '#111111', 1024, 256, 46), P(a, 21), y + clear + 1, 7.3, 1.9);
    panel(label([['↓ Parcheggio', 60], ['6.00-21.30', 40]], '#1f5fae', '#ffffff', 448, 192, 60), P(a, 14.6), y + clear + 1, 4.6, 1.9);
    panel(label([['+ Pronto Soccorso', 56], ['↓ Emergenza', 64]], '#c8221c', '#ffffff', 512, 192, 60), P(a, 27.6), y + clear + 1, 5, 1.9);
    for (const n of [17.2, 24.8]) panel(label([['3,60 m', 30]], '#ffffff', '#b01818', 128, 128, 30), P(a - 0.3, n), y + 2.8, 0.8, 0.8);
  }

  if (!facade.empty) scene.add(facade.build(material));
  const paving = stones.build(new THREE.MeshLambertMaterial({ map: porfido, vertexColors: true, side: THREE.DoubleSide }));
  scene.add(paving);
}
