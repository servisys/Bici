// Trieste: Piazza Unità d'Italia, il Canal Grande, San Giusto e il Molo Audace.
// Le facciate vengono da fotografie di Wikimedia Commons (autori e licenze in
// index.html), raddrizzate; il resto è modellato a occhio, non è un rilievo.
// Gli indici degli edifici valgono per il data/trieste.json attuale.
import * as THREE from '../vendor/three.module.min.js';
import { oriented, roof, lathe, box, rgb, hash } from './geom.js';

const MUNICIPIO = 153, STRATTI = 151, GOVERNO = 150, SANTANTONIO = 682, SPIRIDIONE = 735, CASTELLO = 714, CATTEDRALE = 795, MORI = 152;           // i mori stanno già nella foto della torre
const PROPRI = [MUNICIPIO, STRATTI, GOVERNO, SANTANTONIO, SPIRIDIONE, CASTELLO, CATTEDRALE, MORI];

export function triestePrima(city) {
  for (const i of PROPRI) city.buildings[i].skip = true;
}

const P2 = (x, z) => new THREE.Vector2(x, z);
const wallSeg = (city, ax, az, bx, bz) => {
  const s = [ax, az, bx, bz];
  s.open = []; s.solid = true;
  city.walls.add(...s, s);
};
const walls = (city, ring) => ring.forEach((a, k) => { const b = ring[(k + 1) % ring.length]; wallSeg(city, a.x, a.y, b.x, b.y); });
const ringOf = (city, i) => oriented(city.buildings[i].rings[0], false);
const floorOf = (city, pts) => Math.min(...pts.map(p => city.height(p.x, p.y)));

// una parete verticale da p a q vista da fuori (p a sinistra): u lungo la parete, y da terra, off verso fuori
function frame(p, q, y0) {
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], n = [-d[1], d[0]];
  const at = (u, y, off = 0) => [p[0] + d[0] * u + n[0] * off, y0 + y, p[1] + d[1] * u + n[1] * off];
  return { len, d, n, at, turn: Math.atan2(d[1], d[0]) };
}

// facciata da fotografia: profilo in metri (u, y) e immagine che lo copre
function photo(scene, M, file, F, o, shade) {
  const pts = o.p.map(([u, y]) => P2(u, y)), tris = THREE.ShapeUtils.triangulateShape(pts, []);
  const k = F.len / (o.u1 - o.u0), pos = [], uv = [];
  for (const t of tris)
    for (const i of t) {
      pos.push(...F.at((pts[i].x - o.u0) * k, pts[i].y, 0.35));
      uv.push((pts[i].x - o.u0) / (o.u1 - o.u0), pts[i].y / o.h);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const map = new THREE.TextureLoader().load(`assets/trieste/${file}.jpg`);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: shade ?? 0.2, side: THREE.DoubleSide }));
  mesh.castShadow = true;
  scene.add(mesh);
}

// il corpo dietro la facciata: muri sulla pianta vera (tranne dove c'è una foto) e tetto
function body(city, M, i, y0, h, color, fronts, roofColor = '#a5533a') {
  const ring = ringOf(city, i), c = rgb(color);
  const near = (x, z) => fronts.some(F => {
    const u = (x - F.at(0, 0)[0]) * F.d[0] + (z - F.at(0, 0)[2]) * F.d[1];
    const off = (x - F.at(0, 0)[0]) * F.n[0] + (z - F.at(0, 0)[2]) * F.n[1];
    return u > -1 && u < F.len + 1 && Math.abs(off) < 3.5;
  });
  ring.forEach((a, k) => {
    const b = ring[(k + 1) % ring.length], len = a.distanceTo(b);
    wallSeg(city, a.x, a.y, b.x, b.y);
    if (near((a.x + b.x) / 2, (a.y + b.y) / 2)) return;
    M.stone.wall(a, b, y0 - 2, y0 + h, c, 0, len / 3, 0, h / 3);
    const e = b.clone().sub(a).divideScalar(len), o = P2(e.y, -e.x).multiplyScalar(THREE.ShapeUtils.area(ring) > 0 ? 1 : -1);
    for (let t = 2.5; t < len - 1.5; t += 3.2)
      for (let y = 2; y + 2.4 < h; y += 3.8) {
        const W = (s, v) => [a.x + e.x * s + o.x * 0.06, y0 + v, a.y + e.y * s + o.y * 0.06];
        M.plain.quad(W(t - 0.6, y), W(t + 0.6, y), W(t + 0.6, y + 2.2), W(t - 0.6, y + 2.2), rgb('#39404a'));
      }
  });
  roof(M.tiles, M.plain, ring, [], y0 + h, rgb(roofColor), { depth: 3, slope: 0.3, eave: 0.3 });
}

// ---- Piazza Unità d'Italia
function piazza(city, M, scene) {
  const STONE = rgb('#d9d3c4'), DARK = rgb('#3a3d40'), GREEN = rgb('#4d7a63'), BRONZE = rgb('#4c5a4a'), GOLD = rgb('#c9a94a');
  // Municipio, in fondo alla piazza verso il mare
  const p = [27, 85], q = [-53, 146], y0 = floorOf(city, [P2(...p), P2(...q)]);
  const F = frame(p, q, y0);
  photo(scene, M, 'municipio', F, { u0: 0, u1: 100.6, h: 38.02, p: [[0, 0], [0, 17.7], [15.7, 17.9], [15.7, 22.3], [20.1, 22.5], [24.1, 23.9], [27.6, 22.5], [40.9, 22.3], [40.2, 29.2], [41.2, 29.7], [41.2, 32.5], [43.1, 36.7], [43.1, 38], [48.2, 38], [48.4, 36.7], [50.1, 32.5], [50.1, 29.7], [51.2, 29.2], [49.8, 22.3], [63.4, 22.3], [67.1, 23.9], [71, 22.5], [75.8, 22.3], [75.8, 17.9], [100.6, 17.9], [100.6, 0]] }, 0.3);
  body(city, M, MUNICIPIO, y0, 17.5, '#d6d0c0', [F]);
  const behind = (u0, u1, depth, y1, y2, c) => {          // volume dietro le parti alte della facciata
    const k = F.len / 100.6, [x, , z] = F.at((u0 + u1) / 2 * k, 0, -depth / 2 - 0.2);
    box(M.stone, x, y0 + y1, z, (u1 - u0) * k, y2 - y1, depth, c, F.turn);
  };
  behind(16, 75.6, 9, 17, 21.8, STONE);
  behind(41.4, 49.9, 7, 21, 29, STONE);
  const [tx, , tz] = F.at(45.6 * F.len / 100.6, 0, -3.8);
  lathe(M.plain, tx, tz, y0 + 29, [[5, 0], [3.4, 5], [1.6, 7.5], [0.1, 8]], GREEN, 4, F.turn + Math.PI / 4);

  // Palazzo Stratti e Palazzo del Governo, ai lati
  const lato = (i, file, a, b, o, h, color, shade) => {
    const y = floorOf(city, [P2(...a), P2(...b)]), G = frame(a, b, y);
    photo(scene, M, file, G, o, shade);
    return { G, y, done: () => body(city, M, i, y, h, color, [G]) };
  };
  lato(STRATTI, 'stratti', [-19, 32], [5, 64], { u0: 0, u1: 41.18, h: 22.94, p: [[0, 0], [0, 22.9], [41.2, 22.6], [40.4, 0]] }, 21.5, '#ded3bd').done();
  const g1 = lato(GOVERNO, 'governo', [-70, -38], [-28, 18], { u0: 0, u1: 70, h: 23.45, p: [[0, 0], [0, 22.2], [65.7, 23.45], [70, 22.4], [70, 0]] }, 21, '#d8d0bc');
  const g2 = lato(GOVERNO, 'governo-lato', [-28, 18], [-4, -1], { u0: 0, u1: 31, h: 22.4, p: [[0, 0], [0, 22.2], [31, 22.4], [31, 0]] }, 21, '#d8d0bc');
  body(city, M, GOVERNO, g1.y, 21, '#d8d0bc', [g1.G, g2.G]);

  // la Fontana dei Quattro Continenti davanti al Municipio
  const [fx, , fz] = F.at(F.len / 2, 0, 24), fy = city.height(fx, fz);
  lathe(M.stone, fx, fz, fy, [[6.2, 0], [6.2, 0.9], [5.8, 1]], STONE, 16);
  lathe(M.plain, fx, fz, fy + 0.95, [[5.7, 0], [0.1, 0.02]], rgb('#5d93a6'), 16);
  lathe(M.stone, fx, fz, fy + 0.9, [[3, 0], [2.4, 1.6], [2.8, 2], [1.5, 3], [1.9, 3.6], [0.7, 5], [0.5, 6], [0.05, 6.4]], STONE, 9);
  for (let k = 0; k < 4; k++) {                          // le quattro figure
    const a = k * Math.PI / 2 + 0.4, x = fx + Math.cos(a) * 3.3, z = fz + Math.sin(a) * 3.3;
    lathe(M.stone, x, z, fy + 1.4, [[0.6, 0], [0.45, 1.1], [0.55, 1.6], [0.2, 2], [0.28, 2.3], [0.03, 2.55]], STONE, 7);
  }
  wallSeg(city, fx - 6, fz, fx, fz - 6); wallSeg(city, fx, fz - 6, fx + 6, fz);
  wallSeg(city, fx + 6, fz, fx, fz + 6); wallSeg(city, fx, fz + 6, fx - 6, fz);

  // i due pili alti verso il mare e la colonna di Carlo VI
  for (const [x, z] of [[-107, -2], [-139, 27]]) {
    const y = city.height(x, z);
    lathe(M.stone, x, z, y, [[1.5, 0], [1.3, 0.8], [0.9, 1], [0.7, 2.6]], STONE, 10);
    lathe(M.plain, x, z, y + 2.6, [[0.3, 0], [0.16, 22], [0.05, 22.4]], rgb('#6a5a78'), 8);
    lathe(M.plain, x, z, y + 25, [[0.05, 0], [0.35, 0.4], [0.05, 0.9]], GOLD, 8);
    wallSeg(city, x - 1, z, x + 1, z);
  }
  const [cx, , cz] = F.at(F.len * 0.84, 0, 20), cy = city.height(cx, cz);
  lathe(M.stone, cx, cz, cy, [[1.5, 0], [1.3, 1.6], [0.7, 2], [0.55, 9], [0.85, 9.5]], STONE, 10);
  lathe(M.plain, cx, cz, cy + 9.5, [[0.45, 0], [0.35, 1], [0.45, 1.5], [0.15, 1.9], [0.22, 2.2], [0.02, 2.5]], BRONZE, 8);
  wallSeg(city, cx - 1.2, cz, cx + 1.2, cz);
}

// ---- Sant'Antonio Nuovo: pronao di sei colonne, timpano e cupola
function santantonio(city, M) {
  const STONE = rgb('#c9cbb9'), LIGHT = rgb('#e6e3d6'), DARK = rgb('#33322f'), DOME = rgb('#6f8f7b');
  const W = 27, y0 = city.height(475, -113);
  const a = [0.93, 0.368], s = [-0.368, 0.93], o = [473, -113.5];
  const P = (u, v, y) => [o[0] + a[0] * u + s[0] * v, y0 + y, o[1] + a[1] * u + s[1] * v];
  const turn = Math.atan2(a[1], a[0]);
  const block = (u0, u1, w, y1, y2, c) => { const [x, , z] = P((u0 + u1) / 2, 0, 0); box(M.stone, x, y0 + y1, z, u1 - u0, y2 - y1, w, c, turn); };
  block(6, 78, W, -2, 17, STONE);
  block(6, 78, W + 0.8, 16.2, 17, LIGHT);
  block(10, 62, W - 4, 17, 21.5, STONE);
  block(10, 62, W - 3.4, 21.5, 22.2, LIGHT);
  // pronao: gradini, colonne, trabeazione, timpano
  block(-1.5, 6, W - 3, 0, 0.6, LIGHT);
  for (let k = 0; k < 6; k++) {
    const [x, , z] = P(1, -10 + k * 4, 0);
    lathe(M.stone, x, z, y0 + 0.6, [[0.95, 0], [0.8, 0.4], [0.68, 11], [1, 11.4]], LIGHT, 12);
    wallSeg(city, x - 0.7, z, x + 0.7, z);
  }
  block(0, 6, W - 4.6, 12, 13.8, LIGHT);
  M.stone.tri(P(0, -12, 13.8), P(0, 12, 13.8), P(0, 0, 18), STONE);
  for (const v of [-12, 12]) M.stone.quad(P(0, v, 13.8), P(6, v, 13.8), P(6, 0, 18), P(0, 0, 18), LIGHT);
  M.plain.quad(P(5.9, -2, 0.6), P(5.9, 2, 0.6), P(5.9, 2, 7.5), P(5.9, -2, 7.5), DARK);
  // tamburo e cupola
  const [dx, , dz] = P(36, 0, 0);
  lathe(M.stone, dx, dz, y0 + 21, [[11.5, 0], [11.5, 1], [10.6, 1.2], [10.6, 7], [11.2, 7.4], [10.4, 7.8]], STONE, 24);
  lathe(M.plain, dx, dz, y0 + 28.8, [[10.4, 0], [9.3, 3], [7, 5.4], [3.8, 7], [1.6, 7.6], [1.6, 9], [0.1, 9.6]], DOME, 24);
  for (const v of [-11, 11]) {                            // le due croci ai lati della fronte
    block(9, 11, 2, 0, 0, STONE);
    const [x, , z] = P(10, v, 0);
    box(M.stone, x, y0 + 22, z, 2.2, 3, 2.2, STONE, turn);
    box(M.plain, x, y0 + 25, z, 0.16, 2.4, 0.16, DARK);
    box(M.plain, x, y0 + 26.6, z, 0.16, 0.16, 1.3, DARK, turn);
  }
  walls(city, [[6, -W / 2], [78, -W / 2], [78, W / 2], [6, W / 2]].map(([u, v]) => { const [x, , z] = P(u, v, 0); return P2(x, z); }));
}

// ---- San Spiridione: le cupole azzurre
function spiridione(city, M) {
  const ring = ringOf(city, SPIRIDIONE), y0 = floorOf(city, ring);
  const STONE = rgb('#e3ded0'), BLUE = rgb('#8fb3c4'), GOLD = rgb('#c9a94a'), DARK = rgb('#3c3a38');
  ring.forEach((a, k) => {
    const b = ring[(k + 1) % ring.length], len = a.distanceTo(b);
    M.stone.wall(a, b, y0 - 2, y0 + 17, STONE, 0, len / 3, 0, 6);
    wallSeg(city, a.x, a.y, b.x, b.y);
  });
  for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) M.stone.top(...t.map(i => [ring[i].x, y0 + 17, ring[i].y]), STONE);
  const dome = (x, z, r, base, drum) => {
    lathe(M.stone, x, z, y0 + base, [[r * 1.04, 0], [r, 0.4], [r, drum], [r * 1.08, drum + 0.3]], STONE, 16);
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      box(M.plain, x + Math.cos(a) * r, y0 + base + 1, z + Math.sin(a) * r, 0.3, drum - 1.8, r * 0.28, DARK, a);
    }
    lathe(M.plain, x, z, y0 + base + drum + 0.3, [[r * 1.02, 0], [r * 0.93, r * 0.45], [r * 0.65, r * 0.82], [r * 0.25, r * 0.98], [0.08, r * 1.02]], BLUE, 16);
    box(M.plain, x, y0 + base + drum + r * 1.3, z, 0.14, 1.4, 0.14, GOLD);
    box(M.plain, x, y0 + base + drum + r * 1.3 + 0.8, z, 0.8, 0.14, 0.14, GOLD);
  };
  dome(378, -107, 7, 17, 6);
  for (const [x, z] of [[370, -118], [390, -110], [366, -103], [385, -95]]) dome(x, z, 2.6, 17, 2.4);
}

// ---- le barche ormeggiate nel Canal Grande
function boats(city, M) {
  const HULL = ['#e9e9e4', '#d8dde0', '#2f5f9e', '#b23b32', '#2f7a5e'].map(rgb), COVER = ['#2b64b0', '#3d8a70', '#c9c4b4', '#7a2f2a'].map(rgb);
  // le due sponde, da ovest a est
  const sides = [[[110, -268], [272, -178], 1], [[103, -253], [268, -163], -1], [[298, -167], [349, -146], 1], [[298, -192], [352, -169], -1]];
  for (const [p, q] of sides) {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
    for (let t = 3; t < len - 2; t += 3.1) {
      const h = hash(p[0] + t * 7, p[1] + t * 3);
      if (h % 7 === 0) continue;
      const x = p[0] + d[0] * t, z = p[1] + d[1] * t, y = city.height(x, z) + 0.1;
      // di traverso rispetto alla sponda
      const along = [-d[1], d[0]], L = 2.1 + (h % 9) / 10;
      const B = (l, w, v) => [x + along[0] * l + d[0] * w, y + v, z + along[1] * l + d[1] * w];
      const hull = HULL[h % HULL.length], low = [[-L, -0.8], [L * 0.45, -0.95], [L, 0], [L * 0.45, 0.95], [-L, 0.8]];
      low.forEach(([l, w], k) => { const [l2, w2] = low[(k + 1) % low.length]; M.plain.quad(B(l, w * 0.7, 0), B(l2, w2 * 0.7, 0), B(l2, w2, 0.6), B(l, w, 0.6), hull); });
      for (let k = 1; k + 1 < low.length; k++) M.plain.top(B(...low[0], 0.55), B(...low[k], 0.55), B(...low[k + 1], 0.55), COVER[(h >> 3) % COVER.length]);
    }
  }
}

// ---- San Giusto: la cattedrale col rosone, il campanile e il castello
function sangiusto(city, M, scene) {
  const STONE = rgb('#a9906f'), LIGHT = rgb('#cbbda0'), ROOF = rgb('#9c5a3c');
  const p = [289.5, 436], q = [288.5, 460], y0 = floorOf(city, [P2(...p), P2(...q)]);
  const F = frame(p, q, y0);
  photo(scene, M, 'sangiusto', F, { u0: 0, u1: 24.02, h: 18.75, p: [[0, 0], [0, 15], [8.6, 18.75], [21.3, 13], [21.3, 8.4], [24, 6.5], [24, 0]] }, 0.22);
  body(city, M, CATTEDRALE, y0, 12.5, '#a9906f', [F], '#9c5a3c');
  // il campanile, con la stessa pietra sui quattro lati
  const c = [292, 430], S = 11, H = 24, ty = city.height(286.5, 430);
  const corner = [[c[0] - S / 2, c[1] - S / 2], [c[0] - S / 2, c[1] + S / 2], [c[0] + S / 2, c[1] + S / 2], [c[0] + S / 2, c[1] - S / 2]];
  corner.forEach((a, k) => {
    const b = corner[(k + 1) % 4];
    photo(scene, M, 'sangiusto-torre', frame(a, b, ty), { u0: 0, u1: 11, h: 24, p: [[0, 0], [0, 24], [11, 24], [11, 0]] }, 0.22);
    wallSeg(city, a[0], a[1], b[0], b[1]);
  });
  box(M.stone, c[0], ty - 2, c[1], S, H + 2, S, STONE);
  box(M.stone, c[0], ty + H, c[1], S + 1.2, 0.5, S + 1.2, LIGHT);
  lathe(M.tiles, c[0], c[1], ty + H + 0.5, [[S * 0.8, 0], [0.1, 3.4]], ROOF, 4, Math.PI / 4);

  // il castello: mura di pietra con i merli sulla pianta vera
  const ring = ringOf(city, CASTELLO);
  let hi = -Infinity, lo = Infinity;
  for (const r of ring) { const y = city.height(r.x, r.y); hi = Math.max(hi, y); lo = Math.min(lo, y); }
  const top = hi + 9, WALL = rgb('#b5a68a');
  ring.forEach((a, k) => {
    const b = ring[(k + 1) % ring.length], len = a.distanceTo(b);
    M.stone.wall(a, b, lo - 2, top, WALL, 0, len / 3, lo / 3, top / 3);
    wallSeg(city, a.x, a.y, b.x, b.y);
    if (len < 0.5) return;
    const e = b.clone().sub(a).divideScalar(len);
    box(M.stone, (a.x + b.x) / 2, top - 1.6, (a.y + b.y) / 2, len + 0.2, 0.5, 0.9, LIGHT, Math.atan2(e.y, e.x));
    for (let t = 0.8; t < len - 0.5; t += 2.4) box(M.stone, a.x + e.x * t, top, a.y + e.y * t, 1.3, 1.2, 0.8, LIGHT, Math.atan2(e.y, e.x));
  });
  for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) M.stone.top(...t.map(i => [ring[i].x, top - 0.05, ring[i].y]), rgb('#8f877a'));
}

// ---- il Molo Audace: bitte lungo i fianchi e la rosa dei venti in punta
function molo(city, M) {
  const STONE = rgb('#d3cec2'), BRONZE = rgb('#4f5f4e'), IRON = rgb('#33363a');
  const p = [-54, -90], q = [-248, -247], len = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
  for (let t = 18; t < len - 6; t += 11)
    for (const side of [-1, 1]) {
      const x = p[0] + d[0] * t - d[1] * 4.2 * side, z = p[1] + d[1] * t + d[0] * 4.2 * side;
      lathe(M.plain, x, z, city.height(x, z), [[0.3, 0], [0.22, 0.45], [0.34, 0.6], [0.05, 0.75]], IRON, 8);
    }
  const x = q[0] - d[0] * 5, z = q[1] - d[1] * 5, y = city.height(x, z);
  lathe(M.stone, x, z, y, [[1.3, 0], [1.1, 0.3], [0.5, 0.5], [0.4, 1.3], [0.8, 1.5]], STONE, 12);
  lathe(M.plain, x, z, y + 1.5, [[0.85, 0], [0.85, 0.14], [0.1, 0.2]], BRONZE, 16);
  for (let k = 0; k < 8; k++) box(M.plain, x, y + 1.68, z, k % 2 ? 1 : 1.55, 0.05, 0.09, rgb('#c9a94a'), k * Math.PI / 8);
  wallSeg(city, x - 0.8, z, x + 0.8, z);
}

export function trieste(city, M, scene) {
  piazza(city, M, scene);
  santantonio(city, M);
  spiridione(city, M);
  boats(city, M);
  sangiusto(city, M, scene);
  molo(city, M);
}
