// Gemona del Friuli: il Duomo con la facciata (da una fotografia di Johann
// Jaritz, CC BY-SA 4.0), il campanile e il Castello sulla sua altura. Forme e
// misure sono a occhio su fotografie, non rilievi. Gli indici degli edifici
// valgono per il data/gemona.json attuale: se si rigenera, vanno ricontrollati.
import * as THREE from '../vendor/three.module.min.js';
import { oriented, roof, lathe, box, rgb, hash } from './geom.js';
import { segmentDistance } from './data.js';

const DUOMO = 2174, CAMPANILE = 2175, CASTELLO = 2594, TORRE = 2593;
const PROPRI = [DUOMO, CAMPANILE, CASTELLO, TORRE];
const HILL = { x: 65, z: 99, top: 27, foot: 55, h: 9 };       // l'altura del castello

const P2 = (x, z) => new THREE.Vector2(x, z);
const wallSeg = (city, ax, az, bx, bz) => {
  const s = [ax, az, bx, bz];
  s.open = []; s.solid = true;
  city.walls.add(...s, s);
};
const walls = (city, ring) => ring.forEach((a, k) => { const b = ring[(k + 1) % ring.length]; wallSeg(city, a.x, a.y, b.x, b.y); });
const centre = ring => ring.reduce((c, p) => c.addScaledVector(p, 1 / ring.length), P2(0, 0));

// Prima di costruire la città: il modello del terreno, a maglie di 25 m, smussa
// lo sperone del castello; gli si ridà un po' di altezza.
export function gemonaTerrain(city) {
  for (const i of PROPRI) city.buildings[i].skip = true;
  const dem = city.ground;
  city.ground = (x, z) => {
    const t = Math.max(0, Math.min(1, (HILL.foot - Math.hypot(x - HILL.x, z - HILL.z)) / (HILL.foot - HILL.top)));
    return dem(x, z) + HILL.h * t * t * (3 - 2 * t);
  };
  city.fine = { x0: HILL.x - HILL.foot, z0: HILL.z - HILL.foot, x1: HILL.x + HILL.foot, z1: HILL.z + HILL.foot };
}

// un pennello per una parete: F(a, y, fuori) con a lungo la parete
function face(M, F) {
  const quad = (mesh, a0, a1, y0, y1, off, c) => mesh.quad(F(a0, y0, off), F(a1, y0, off), F(a1, y1, off), F(a0, y1, off), c,
    [a0 / 3, y0 / 3, a1 / 3, y0 / 3, a1 / 3, y1 / 3, a0 / 3, y1 / 3]);
  const disc = (a, y, r, off, c, n = 20) => {
    for (let k = 0; k < n; k++) {
      const u = k / n * Math.PI * 2, v = (k + 1) / n * Math.PI * 2;
      M.plain.tri(F(a, y, off), F(a + Math.cos(u) * r, y + Math.sin(u) * r, off), F(a + Math.cos(v) * r, y + Math.sin(v) * r, off), c);
    }
  };
  // finestra con l'arco in cima
  const arch = (a, y, w, h, off, c) => {
    quad(M.plain, a - w, a + w, y, y + h, off, c);
    for (let k = 0; k < 8; k++) {
      const u = k / 8 * Math.PI, v = (k + 1) / 8 * Math.PI;
      M.plain.tri(F(a, y + h, off), F(a + Math.cos(u) * w, y + h + Math.sin(u) * w, off), F(a + Math.cos(v) * w, y + h + Math.sin(v) * w, off), c);
    }
  };
  return { quad, disc, arch };
}

// torre quadrata: centro, direzione di un lato, lato; restituisce le quattro facce
function square(M, c, d, side) {
  return [[d.x, d.y], [-d.x, -d.y], [-d.y, d.x], [d.y, -d.x]].map(([fx, fz]) => {
    const F = (a, y, off = 0) => [c.x + fx * (side / 2 + off) - fz * a, y, c.y + fz * (side / 2 + off) + fx * a];
    return { F, out: [fx, fz], ...face(M, F) };
  });
}
const longest = ring => {
  let best = P2(1, 0), len = 0;
  ring.forEach((a, k) => { const e = ring[(k + 1) % ring.length].clone().sub(a); if (e.length() > len) { len = e.length(); best = e.normalize(); } });
  return best;
};

// angelo di pietra, in cima alla facciata e al campanile
function angel(M, x, y, z) {
  const STONE = rgb('#d9d4c6'), WING = rgb('#7f9a8c');
  lathe(M.plain, x, z, y, [[0.3, 0], [0.22, 0.8], [0.26, 1.2], [0.1, 1.4], [0.16, 1.6], [0.14, 1.75], [0.02, 1.85]], STONE, 8);
  box(M.plain, x, y + 0.6, z, 0.9, 0.8, 0.12, WING, 0.6);
}

// ---- il Duomo
function duomo(city, M, scene) {
  // facciata: da nord (p) a sud (q), come nella foto vista da fuori
  const p = [215.7, 114.1], q = [206.9, 134.9], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const d = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], n = [-d[1], d[0]];
  if (n[0] > 0) { n[0] = -n[0]; n[1] = -n[1]; }
  // il piazzale è in pendenza: la facciata parte dal punto più alto e davanti
  // una gradinata scende fino al terreno
  const suolo = [0, 0.25, 0.5, 0.75, 1].map(t => city.height(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t));
  const y0 = Math.max(...suolo), sotto = Math.min(...suolo);
  const at = (u, y, off = 0) => [p[0] + d[0] * u + n[0] * off, y0 + y, p[1] + d[1] * u + n[1] * off];
  const STONE = rgb('#d8d3c6'), TRIM = rgb('#c4beae'), ROOF = rgb('#a5533a'), DARK = rgb('#33302e');

  // profilo della facciata in metri (dalla foto raddrizzata) e la sua immagine
  const PHOTO = { w: 23.09, h: 27.96 };
  const outline = [[0, -0.05], [0.12, 16.35], [1.36, 16.36], [6.3, 20.64], [6.35, 23.88], [7.66, 23.89], [11.56, 27.96], [15.45, 23.91], [16.81, 23.92], [16.8, 20.69], [21.69, 16.49], [23.09, 16.5], [22.99, -0.05]];
  const k = L / PHOTO.w, pts = outline.map(([x, y]) => P2(x, y));
  const tris = THREE.ShapeUtils.triangulateShape(pts, []);
  const pos = [], uv = [];
  for (const t of tris)
    for (const i of t) {
      pos.push(...at(pts[i].x * k, pts[i].y, 0.35));
      uv.push(pts[i].x / PHOTO.w, pts[i].y / PHOTO.h);
    }
  // il piede scende fino al terreno, se è in pendenza
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const map = new THREE.TextureLoader().load('assets/gemona/duomo.jpg');
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const front = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.18, side: THREE.DoubleSide }));
  front.castShadow = true;
  scene.add(front);
  // la gradinata: dove il terreno è più alto resta nascosta
  const gradini = Math.ceil((y0 - sotto) / 0.32) + 1, PEDATA = 0.42, fondo = sotto - y0 - 1;
  for (let i = 0; i < gradini; i++) {
    const y = -0.32 * i, v0 = 0.35 + i * PEDATA + (i ? 0.8 : 0), v1 = 0.35 + (i + 1) * PEDATA + 0.8;
    M.stone.quad(at(0, y, v0), at(L, y, v0), at(L, y, v1), at(0, y, v1), TRIM, [0, 0, L / 3, 0, L / 3, 0.3, 0, 0.3]);
    M.stone.quad(at(0, y - 0.32, v1), at(L, y - 0.32, v1), at(L, y, v1), at(0, y, v1), STONE, [0, 0, L / 3, 0, L / 3, 0.1, 0, 0.1]);
    for (const u of [0, L]) M.stone.quad(at(u, fondo, v0), at(u, fondo, v1), at(u, y, v1), at(u, y, v0), STONE, [0, 0, 0.2, 0, 0.2, 1, 0, 1]);
  }
  const [ax, , az] = at(0, 0, 1.2), [bx, , bz] = at(L, 0, 1.15 + gradini * PEDATA), [cx0, , cz0] = at(L, 0, 0.35);
  wallSeg(city, ax, az, bx, bz);
  wallSeg(city, bx, bz, cx0, cz0);
  // retro e spessore del profilo
  for (const t of tris) M.stone.tri(...t.map(i => at(pts[i].x * k, pts[i].y, -0.5)), STONE);
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    M.stone.quad(at(a.x * k, a.y, -0.5), at(b.x * k, b.y, -0.5), at(b.x * k, b.y, 0.35), at(a.x * k, a.y, 0.35), TRIM);
  });
  for (const [u, y] of [[1, 16.3], [6.9, 23.85], [16.1, 23.9], [22.2, 16.45]]) angel(M, ...at(u * k, y, 0));
  const [cx, cy, cz] = at(11.56 * k, 27.9, 0);                   // la croce
  box(M.plain, cx, cy, cz, 0.14, 2, 0.14, DARK);
  box(M.plain, cx, cy + 1.3, cz, 0.14, 0.14, 1.1, DARK, Math.atan2(d[1], d[0]) + Math.PI / 2);

  // corpo: la pianta vera fino ai tetti bassi, poi le tre navate in asse
  const ring = oriented(city.buildings[DUOMO].rings[0], false), area = THREE.ShapeUtils.area(ring);
  const base = sotto - 3;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    wallSeg(city, a.x, a.y, b.x, b.y);
    if (segmentDistance((a.x + b.x) / 2, (a.y + b.y) / 2, ...p, ...q).d < 1.5) return;      // lì c'è la facciata
    M.stone.wall(a, b, base, y0 + 11, STONE, 0, a.distanceTo(b) / 3, 0, 4);
    const len = a.distanceTo(b);
    if (len < 7) return;
    const e = b.clone().sub(a).divideScalar(len), o = P2(e.y, -e.x).multiplyScalar(area > 0 ? 1 : -1);
    const f = face(M, (t, y, off) => [a.x + e.x * t + o.x * off, y0 + y, a.y + e.y * t + o.y * off]);
    f.quad(M.stone, 0, len, 10.5, 11, 0.25, TRIM);
    for (let t = 4; t < len - 2; t += 7) f.arch(t, 3.5, 0.5, 4, 0.07, DARK);
  });
  roof(M.tiles, M.plain, ring, [], y0 + 11, ROOF, { depth: 3, slope: 0.28, eave: 0.4 });

  const back = [-n[0], -n[1]], D = 40;
  const R = (u, v, y) => [p[0] + d[0] * u * k + back[0] * v, y0 + y, p[1] + d[1] * u * k + back[1] * v];
  const side = (u, y1) => {
    M.stone.quad(R(u, 0.4, 10), R(u, D, 10), R(u, D, y1), R(u, 0.4, y1), STONE, [0, 3, D / 3, 3, D / 3, y1 / 3, 0, y1 / 3]);
  };
  const slope = (u0, y1, u1, y2) => M.tiles.quad(R(u0, 0.4, y1), R(u0, D, y1), R(u1, D, y2), R(u1, 0.4, y2), ROOF, [0, 0, D / 2.4, 0, D / 2.4, 3, 0, 3]);
  side(0.3, 15.6); side(22.8, 15.6);
  side(6.9, 22.6); side(16.2, 22.6);
  slope(0, 15.5, 6.9, 20.2); slope(23.1, 15.5, 16.2, 20.2);
  slope(6.6, 22.5, 11.56, 26.6); slope(16.5, 22.5, 11.56, 26.6);
  M.stone.tri(R(6.9, D, 22.6), R(16.2, D, 22.6), R(11.56, D, 26.6), STONE);
  for (const [a, b, h] of [[0.3, 6.9, 20], [16.2, 22.8, 20]])
    M.stone.quad(R(a, D, 10), R(b, D, 10), R(b, D, b > 12 ? h : 20), R(a, D, b > 12 ? 15.6 : 15.6), STONE);
  M.stone.quad(R(6.9, D, 10), R(16.2, D, 10), R(16.2, D, 22.6), R(6.9, D, 22.6), STONE);
}

// ---- il campanile: conci di pietra, trifore e cuspide di cotto
function campanile(city, M) {
  const ring = oriented(city.buildings[CAMPANILE].rings[0], false), c = centre(ring), dir = longest(ring);
  const y0 = city.height(c.x, c.y), S = 9, H = 36;
  const STONE = rgb('#b9b1a2'), LIGHT = rgb('#d3cdbf'), DARK = rgb('#2b2927'), BRICK = rgb('#8d5540');
  const turn = Math.atan2(dir.y, dir.x);
  box(M.stone, c.x, y0 - 3, c.y, S, H + 3, S, STONE, turn);
  for (const h of [6, 15, 24, 28.5, H - 0.6]) box(M.stone, c.x, y0 + h, c.y, S + 0.45, 0.45, S + 0.45, LIGHT, turn);
  for (const f of square(M, c, dir, S)) {
    f.quad(M.stone, -2.9, 2.9, y0 + 29.4, y0 + 34.2, 0.1, LIGHT);
    for (const a of [-1.55, 0, 1.55]) f.arch(a, y0 + 30, 0.6, 2.8, 0.14, DARK);
    for (const a of [-0.78, 0.78]) f.quad(M.stone, a - 0.12, a + 0.12, y0 + 30, y0 + 32.8, 0.2, LIGHT);
    f.quad(M.stone, -2.6, 2.6, y0 + 30, y0 + 30.9, 0.24, LIGHT);
    f.arch(0, y0 + 19, 0.25, 1, 0.06, DARK);
    for (let a = -S / 2 + 0.4; a < S / 2; a += 1.1) f.quad(M.stone, a - 0.3, a + 0.3, y0 + H, y0 + H + 0.8, -0.05, LIGHT);
  }
  lathe(M.stone, c.x, c.y, y0 + H, [[3.6, 0], [3.3, 1.2]], STONE, 16);
  lathe(M.tiles, c.x, c.y, y0 + H + 1.2, [[3.4, 0], [1.7, 6], [0.12, 11.5]], BRICK, 16);
  for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const u = (S / 2 - 0.4);
    angel(M, c.x + dir.x * u * i - dir.y * u * j, y0 + H + 0.2, c.y + dir.y * u * i + dir.x * u * j);
  }
  walls(city, ring);
}

// ---- il castello: cortina merlata, il palazzo a ovest e la torre dell'orologio
function castle(city, M) {
  const STONE = rgb('#b3a48b'), LIGHT = rgb('#c9bca3'), DARK = rgb('#2b2723'), ROOF = rgb('#55453d'), WHITE = rgb('#ece7d8');
  const ring = oriented(city.buildings[CASTELLO].rings[0], false);
  let hi = -Infinity, lo = Infinity;
  for (const p of ring) { const y = city.height(p.x, p.y); hi = Math.max(hi, y); lo = Math.min(lo, y); }
  const top = hi + 6.5;
  // muri di pietra con la loro copertina e i merli
  const wall = (a, b, y1, merli) => {
    const len = a.distanceTo(b);
    M.stone.wall(a, b, lo - 2, y1, STONE, 0, len / 2.5, (lo - 2) / 2.5, y1 / 2.5);
    if (!merli) return;
    const e = b.clone().sub(a).divideScalar(len);
    for (let t = 0.5; t < len - 0.3; t += 1.7) box(M.stone, a.x + e.x * t, y1, a.y + e.y * t, 0.9, 0.9, 0.55, LIGHT, Math.atan2(e.y, e.x));
  };
  ring.forEach((a, k) => {
    const b = ring[(k + 1) % ring.length];
    wall(a, b, top, a.distanceTo(b) > 4);
    wallSeg(city, a.x, a.y, b.x, b.y);
  });
  for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) M.stone.top(...t.map(i => [ring[i].x, top, ring[i].y]), LIGHT);

  // il corpo alto, col tetto scuro
  const hall = oriented([58, 87.2, 68.7, 95.9, 72.8, 90.1, 61.3, 81.2, 59.8, 83.5], false);
  const H = hi + 12.5;
  hall.forEach((a, k) => {
    const b = hall[(k + 1) % hall.length], len = a.distanceTo(b);
    M.stone.wall(a, b, top - 0.5, H, STONE, 0, len / 2.5, (top - 0.5) / 2.5, H / 2.5);
    if (len < 6) return;
    const e = b.clone().sub(a).divideScalar(len), o = P2(e.y, -e.x).multiplyScalar(THREE.ShapeUtils.area(hall) > 0 ? 1 : -1);
    const f = face(M, (t, y, off) => [a.x + e.x * t + o.x * off, y, a.y + e.y * t + o.y * off]);
    for (let t = 2.5; t < len - 1.5; t += 3.4) f.arch(t, hi + 8.5, 0.35, 1.4, 0.07, DARK);
  });
  roof(M.tiles, M.plain, hall, [], H, ROOF, { depth: 4, slope: 0.3, eave: 0.5 });

  // la torre: orologio verso il paese e dall'altra parte, merli in cima
  const t = oriented(city.buildings[TORRE].rings[0], false), c = centre(t), dir = longest(t);
  const g = city.height(c.x, c.y), S = 7.6, TH = 29;
  const turn = Math.atan2(dir.y, dir.x);
  box(M.stone, c.x, g - 3, c.y, S, TH + 3, S, STONE, turn);
  box(M.stone, c.x, g + TH - 0.3, c.y, S + 0.4, 0.5, S + 0.4, LIGHT, turn);
  box(M.stone, c.x, g + 9, c.y, S + 0.25, 0.3, S + 0.25, LIGHT, turn);
  for (const f of square(M, c, dir, S)) {
    for (const a of [-1.5, 1.5]) f.arch(a, g + TH - 3.4, 0.7, 1.4, 0.07, DARK);
    for (const [y, w] of [[g + 11, 0.45], [g + 15, 0.3]]) f.arch(0, y, w, 1.3, 0.07, DARK);
    for (let a = -S / 2 + 0.5; a < S / 2; a += 1.32) f.quad(M.stone, a - 0.38, a + 0.38, g + TH + 0.2, g + TH + 1.2, -0.05, LIGHT);
    // l'orologio sulle facce a est e a ovest
    if (Math.abs(f.out[0]) < 0.7) continue;
    const y = g + TH - 7;
    f.disc(0, y, 2.05, 0.08, DARK, 28);
    f.disc(0, y, 1.8, 0.11, WHITE, 28);
    for (let h = 0; h < 12; h++) f.disc(Math.cos(h * Math.PI / 6) * 1.5, y + Math.sin(h * Math.PI / 6) * 1.5, 0.11, 0.14, DARK, 6);
    f.quad(M.plain, -0.09, 0.09, y, y + 1.3, 0.16, DARK);
    f.quad(M.plain, 0, 1, y - 0.08, y + 0.08, 0.16, DARK);
  }
  walls(city, t);
}

// bosco e roccette sui fianchi dell'altura
function wood(city, M) {
  const LEAF = ['#4a6630', '#5d7a39', '#3b552a', '#6f7f3c'].map(rgb), TRUNK = rgb('#5b4632');
  const near = city.buildings.filter(b => Math.hypot(b.rings[0][0] - HILL.x, b.rings[0][1] - HILL.z) < HILL.foot + 45);
  const inside = (r, x, z) => {
    let odd = false;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
      if ((r[i + 1] > z) !== (r[j + 1] > z) && x < r[i] + (z - r[i + 1]) / (r[j + 1] - r[i + 1]) * (r[j] - r[i])) odd = !odd;
    return odd;
  };
  const clear = (x, z) => !near.some(b => {
    const r = b.rings[0];
    if (inside(r, x, z)) return true;
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length;
      if (segmentDistance(x, z, r[i], r[i + 1], r[j], r[j + 1]).d < 2.5) return true;
    }
    return false;
  }) && !city.nearestRoad(x, z, 5.5);
  const crown = (x, y, z, r, c) => {
    const g = new THREE.IcosahedronGeometry(r, 0), p = g.attributes.position;
    for (let i = 0; i < p.count; i += 3) M.plain.tri(...[0, 1, 2].map(j => [x + p.getX(i + j), y + p.getY(i + j) * 0.85, z + p.getZ(i + j)]), c);
    g.dispose();
  };
  for (let i = -20; i <= 20; i++)
    for (let j = -20; j <= 20; j++) {
      const h = hash(i * 7.1 + 300, j * 3.3 + 300);
      const x = HILL.x + i * 2.8 + (h % 23) / 12, z = HILL.z + j * 2.8 + (h % 31) / 16;
      const dist = Math.hypot(x - HILL.x, z - HILL.z);
      if (dist < 24 || dist > HILL.foot + 2 || !clear(x, z)) continue;
      const y = city.height(x, z), r = 1.1 + (h % 10) / 10;
      if (h % 5 === 0) lathe(M.plain, x, z, y - 0.3, [[0.18, 0], [0.12, r]], TRUNK, 5);
      crown(x, y + (h % 5 === 0 ? r + 0.8 : r * 0.55), z, r, LEAF[h % 4]);
    }
}

// le pareti di roccia del monte sopra il paese: dove il pendio è ripido
// affiora la pietra, a chiazze, con qualche ciuffo di bosco
function cliffs(city, M) {
  const ROCK = ['#9b9a8b', '#93937f', '#a3a192', '#8d8f7a'].map(rgb), T = city.terrain, S = T.cell / 4;
  const noise = (x, z) => Math.sin(x * 0.043 + Math.sin(z * 0.031) * 2.3) + Math.sin(z * 0.057 - x * 0.019) * 0.8 + (hash(x, z) % 100) / 140 - 0.35;
  const P = (x, z) => {                  // un po' mossa, per non sembrare un lenzuolo
    const h = hash(x * 3 + 7, z * 5 + 11);
    return [x + (h % 29) / 12 - 1.2, city.ground(x, z) + 0.7 + (h % 23) / 32, z + (h % 31) / 12 - 1.3];
  };
  for (let z = T.z0; z < T.z0 + (T.nz - 1) * T.cell; z += S)
    for (let x = T.x0; x < T.x0 + (T.nx - 1) * T.cell; x += S) {
      const cx = x + S / 2, cz = z + S / 2;
      if (Math.hypot(cx - HILL.x, cz - HILL.z) < 150) continue;
      const slope = Math.hypot(city.ground(cx + 12, cz) - city.ground(cx - 12, cz), city.ground(cx, cz + 12) - city.ground(cx, cz - 12)) / 24;
      // più è ripido, più roccia: le chiazze si chiudono
      if (slope < 0.62 || noise(cx, cz) > (slope - 0.7) * 4 || city.nearestRoad(cx, cz, 6)) continue;
      const a = P(x, z), b = P(x + S, z), c = P(x + S, z + S), d = P(x, z + S), k = hash(x, z);
      M.stone.top(a, b, c, ROCK[k % 4], [0, 0, 1, 0, 1, 1]);
      M.stone.top(a, c, d, ROCK[(k >> 3) % 4], [0, 0, 1, 1, 0, 1]);
    }
}

export function gemona(city, M, scene) {
  duomo(city, M, scene);
  campanile(city, M);
  castle(city, M);
  wood(city, M);
  cliffs(city, M);
}
