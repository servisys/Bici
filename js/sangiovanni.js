// Loggia di San Giovanni: la facciata è la foto, in piedi sul suo pavimento
// rialzato; dietro ci sono gradini, volte e una sola parete di fondo veri.
import * as THREE from '../vendor/three.module.min.js';
import { fotoMateriale } from './photos.js';
import { rgb, lathe } from './geom.js';
import { sheet } from './sheet.js';
const PIAZZA = 3.1;                        // il piano del terrapieno (TOP in liberta.js)

// estremi della facciata a terra (p a sinistra guardando dalla piazza), come in facciate.json
export const P0 = [14.0, -69.2], Q0 = [54.4, -36.7];
export const LEN = Math.hypot(Q0[0] - P0[0], Q0[1] - P0[1]);
const DX = (Q0[0] - P0[0]) / LEN, DZ = (Q0[1] - P0[1]) / LEN, NX = DZ, NZ = -DX;      // N: verso l'interno
export const FLOOR = PIAZZA + 1.14;
const FRONT = -0.6, BACK = 3.4, REACH = 1.92;                                          // distanze dalla linea p-q
const at = (a, d) => [P0[0] + DX * a + NX * d, P0[1] + DZ * a + NZ * d];

// il pavimento, fra le due testate, dalla linea delle colonne alla parete di fondo
export function sulPavimento(x, z, margine = 0) {
  const a = (x - P0[0]) * DX + (z - P0[1]) * DZ, d = (x - P0[0]) * NX + (z - P0[1]) * NZ;
  return a > margine && a < LEN - margine && d > FRONT + margine && d < BACK - margine;
}

// l'ingombro, gradini compresi: lì il terreno del colle va spianato
export function inLoggia(x, z) {
  const a = (x - P0[0]) * DX + (z - P0[1]) * DZ, d = (x - P0[0]) * NX + (z - P0[1]) * NZ;
  return a > -0.5 && a < LEN + 0.3 && d > FRONT - REACH && d < BACK + 1;
}

const STONE = rgb('#d5cfc0'), STEP = rgb('#e3ded0'), RISER = rgb('#a49c8b'), PLASTER = rgb('#d6c3a0'), VAULT = rgb('#c4ae88'), ROOF = rgb('#a8553c');
const SPRING = 4.45, RISE = 1.85;          // imposta e freccia degli archi della foto, dal pavimento
const PX = { h: 450, base: 421, fondo: 200 };      // righe delle immagini: pavimento e cima del fondo

export function loggiaSanGiovanni(city, e, M, scene, senzaFoto) {
  const V = (a, d, y) => { const [x, z] = at(a, d); return [x, y, z]; };
  const quad = (mesh, a0, d0, a1, d1, y0, y1, color) =>       // parete verticale
    mesh.quad(V(a0, d0, y0), V(a1, d1, y0), V(a1, d1, y1), V(a0, d0, y1), color);
  const flat = (mesh, a0, a1, d0, d1, y, color) =>            // piano orizzontale
    mesh.quad(V(a0, d0, y), V(a1, d0, y), V(a1, d1, y), V(a0, d1, y), color);
  const wall = (a0, d0, a1, d1, step) => {
    const seg = [...at(a0, d0), ...at(a1, d1)];
    Object.assign(seg, { open: [], solid: true, step, keep: !step });
    city.walls.add(...seg, seg);
  };
  const luci = e.portico.luci, low = PIAZZA - 0.4;
  const inner = sheet(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
  const outer = sheet(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));

  // ---- pavimento, zoccolo e gradinata in pietra
  flat(M.stone, 0, LEN, FRONT - 0.05, BACK, FLOOR, STONE);
  quad(M.stone, 0, FRONT, LEN, FRONT, low - 3, FLOOR, RISER);
  const rise = (FLOOR - PIAZZA) / 6, tread = REACH / 6;
  for (let k = 0; k < 6; k++) {
    const out = FRONT - REACH + k * tread, y = PIAZZA + (k + 1) * rise;
    quad(M.stone, 0, out, LEN, out, k ? y - rise : low, y - 0.04, RISER);
    quad(M.plain, 0, out - 0.03, LEN, out - 0.03, y - 0.05, y, STEP);
    flat(M.stone, 0, LEN, out - 0.03, out + tread, y, STEP);
    for (const a of [0, LEN]) quad(M.stone, a, out, a, FRONT, low, y, STONE);
  }
  wall(0, FRONT - REACH, LEN, FRONT - REACH, true);                     // la bici e l'auto si fermano qui
  (city.stairs ||= []).push({                                          // a piedi si sale fin sotto le volte
    a: at(0, FRONT), u: [DX, DZ], out: [-NX, -NZ], len: LEN, reach: REACH, deep: BACK - FRONT, top: FLOOR, low: PIAZZA });

  // ---- volte a botte, una per arco, e fasce piane sopra le colonne
  const front = FRONT + (senzaFoto ? 0.45 : 0.08), spring = FLOOR + SPRING;
  let from = 0;
  for (const [s0, s1] of luci) {
    const m = (s0 + s1) / 2, r = (s1 - s0) / 2;
    for (let k = 0; k < 12; k++) {
      const t = k / 12 * Math.PI, u = (k + 1) / 12 * Math.PI, P = (v, d) => V(m - Math.cos(v) * r, d, spring + Math.sin(v) * RISE);
      inner.quad(P(t, front), P(u, front), P(u, BACK), P(t, BACK), VAULT.clone().multiplyScalar(0.5 + 0.28 * Math.sin((t + u) / 2)));
    }
    if (s0 - from > 1.5) {                                             // il corpo centrale della cappella
      for (const a of [from, s0]) quad(inner, a, front, a, BACK, FLOOR, FLOOR + SPRING + RISE, VAULT);
      wall(from, FRONT, s0, FRONT);
    } else flat(inner, from, s0, front, BACK, spring, VAULT);
    from = s1;
  }
  flat(inner, from, LEN, front, BACK, spring, VAULT);

  // colonne della foto: solide dove stanno
  let edge = 0;
  for (const [s0, s1] of [...luci, [LEN, LEN]]) {
    if (s0 - edge > 0.05 && s0 - edge < 1.5) wall(edge, FRONT, s0, FRONT);
    edge = s1;
  }
  wall(0, BACK, LEN, BACK);
  for (const a of [0, LEN]) {
    wall(a, FRONT, a, BACK);
    if (!senzaFoto) quad(inner, a, front, a, BACK, FLOOR - 0.1, FLOOR + 8.1, VAULT);
    else for (const [d0, d1] of [[front, BACK], [BACK, front]]) quad(M.stone, a, d0, a, d1, low - 3, FLOOR + 8.1, STONE);
  }

  // ---- il volume dietro: la pianta vera, tagliata alla parete di fondo
  const ring = city.buildings[e.edificio].rings[0], pts = [];
  for (let i = 0; i < ring.length; i += 2) pts.push([(ring[i] - P0[0]) * DX + (ring[i + 1] - P0[1]) * DZ, (ring[i] - P0[0]) * NX + (ring[i + 1] - P0[1]) * NZ]);
  const rear = [];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length], inP = p[1] >= BACK, inQ = q[1] >= BACK;
    if (inP) rear.push(p);
    if (inP !== inQ) rear.push([p[0] + (q[0] - p[0]) * (BACK - p[1]) / (q[1] - p[1]), BACK]);
  });
  const roofY = FLOOR + 9;
  rear.forEach((p, i) => {
    const q = rear[(i + 1) % rear.length];
    if (p[1] <= BACK + 0.01 && q[1] <= BACK + 0.01) return;
    // in pietra, visibile da tutti e due i lati
    quad(M.stone, p[0], p[1], q[0], q[1], low - 3, roofY, STONE);
    quad(M.stone, q[0], q[1], p[0], p[1], low - 3, roofY, STONE);
  });
  if (rear.length > 2)
    for (const t of THREE.ShapeUtils.triangulateShape(rear.map(p => new THREE.Vector2(...p)), []))
      { const [a, b, c] = t.map(i => V(rear[i][0], rear[i][1], roofY));
      (b[2] - a[2]) * (c[0] - a[0]) < (b[0] - a[0]) * (c[2] - a[2]) ? outer.tri(a, c, b, ROOF) : outer.tri(a, b, c, ROOF); }
  quad(outer, 0, BACK + 0.05, LEN, BACK + 0.05, FLOOR + 7.9, roofY, PLASTER);
  // il corpo della cappella, dietro la parte alta della foto
  const c0 = 24, c1 = 33.5, top = FLOOR + 12;
  for (const [a0, d0, a1, d1] of [[c0, 0, c0, BACK], [c1, 0, c1, BACK], [c0, BACK, c1, BACK]]) quad(outer, a0, d0, a1, d1, FLOOR + 8, top, PLASTER);
  flat(outer, c0, c1, 0, BACK, top, ROOF);
  inner.add(scene);
  outer.add(scene);

  if (senzaFoto) {
    // la parete di fondo: senza, sotto gli archi si vedeva il colle dietro
    for (const [a0, a1] of [[0, LEN], [LEN, 0]]) quad(M.stone, a0, BACK, a1, BACK, low - 3, FLOOR + 8, STONE);
    fronte3d(M, V, luci);
    return;
  }

  // ---- le due foto: facciata (con gli archi bucati) e parete di fondo
  const loader = new THREE.TextureLoader();
  const picture = (file, d, height, v0, extra, span) => loader.load(file, map => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...V(0, d, FLOOR), ...V(LEN, d, FLOOR), ...V(LEN, d, FLOOR + height), ...V(0, d, FLOOR + height)], 3));
    const v1 = span ? v0 + span : 1;
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, v0, 1, v0, 1, v1, 0, v1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    scene.add(new THREE.Mesh(g, fotoMateriale(new THREE.MeshBasicMaterial({ map, toneMapped: false, side: THREE.DoubleSide, ...extra }))));
  });
  const perPx = e.h / PX.h, v0 = 1 - PX.base / PX.h;
  picture(e.file, FRONT - 0.02, PX.base * perPx, v0, { alphaTest: 0.5 });
  // copie in ombra subito dietro: archi e colonne hanno spessore
  for (let k = 1; k <= 3; k++) picture(e.file, FRONT - 0.02 + k * 0.09, SPRING + RISE + 0.6, v0, { alphaTest: 0.5, color: '#b4aa9a' }, (SPRING + RISE + 0.6) / perPx / PX.h);
  picture('assets/portici/san-giovanni-fondo.webp', BACK - 0.03, (PX.base - PX.fondo) * perPx, 0, { color: '#d8d0c4' });
}

// La facciata in pietra, modellata sulle misure della foto (per la prova, che non attacca immagini):
// colonne e archi dove la foto li ha aperti, cornice e parapetto, e al centro la cappella più alta con
// il grande arco e il frontone
function fronte3d(M, V, luci) {
  const CHIARA = rgb('#e6e1d3'), OMBRA = rgb('#b9b19d'), VUOTO = rgb('#4a4034'), LEGNO = rgb('#5a3d28');
  const spring = FLOOR + SPRING, cima = FLOOR + 8.1, D = FRONT, SP = 0.45;
  const muro = (a0, a1, b0, b1, t0, t1, d = D, colore = CHIARA) =>     // lastra fra due quote, anche inclinate
    M.stone.quad(V(a0, d, b0), V(a1, d, b1), V(a1, d, t1), V(a0, d, t0), colore);
  const fascia = (a0, a1, y0, y1, fuori, colore = CHIARA) => {
    muro(a0, a1, y0, y0, y1, y1, D - fuori, colore);
    M.stone.quad(V(a0, D - fuori, y1), V(a1, D - fuori, y1), V(a1, D + SP, y1), V(a0, D + SP, y1), colore);
    M.stone.quad(V(a0, D - fuori, y0), V(a1, D - fuori, y0), V(a1, D + SP, y0), V(a0, D + SP, y0), OMBRA);
  };
  const colonna = a => {
    const [x, , z] = V(a, D + SP / 2, 0), h = spring - FLOOR;
    lathe(M.stone, x, z, FLOOR, [[0.3, 0], [0.3, 0.18], [0.2, 0.3], [0.18, h - 0.4], [0.28, h - 0.18], [0.3, h]], CHIARA, 10);
  };
  const c0 = 23.15, c1 = 34.39;                                        // il corpo centrale
  let prima = 0;
  for (const [s0, s1] of [...luci, [LEN, LEN]]) {
    const dentro = prima >= c0 - 0.1 && s0 <= c1 + 0.1;
    if (!dentro && s0 - prima > 0.02) {                                // il pieno fra due archi
      colonna((prima + s0) / 2);
      muro(prima, s0, spring, spring, cima, cima);
    }
    if (s1 > s0) {
      const m = (s0 + s1) / 2, r = (s1 - s0) / 2;
      for (let k = 0; k < 12; k++) {
        const t = k / 12 * Math.PI, u = (k + 1) / 12 * Math.PI;
        const a = m - Math.cos(t) * r, b = m - Math.cos(u) * r, ya = spring + Math.sin(t) * RISE, yb = spring + Math.sin(u) * RISE;
        muro(a, b, ya, yb, cima, cima);
        muro(a, b, ya, yb, ya + 0.22, yb + 0.22, D - 0.05, OMBRA);     // la ghiera
        M.stone.quad(V(a, D, ya), V(b, D, yb), V(b, D + SP, yb), V(a, D + SP, ya), OMBRA);
      }
    }
    prima = s1;
  }
  for (const [a0, a1] of [[0, c0], [c1, LEN]]) {
    fascia(a0, a1, cima, cima + 0.35, 0.3);                            // cornicione
    fascia(a0, a1, cima + 1.05, cima + 1.2, 0.1);                      // parapetto a balaustri
    for (let a = a0 + 0.3; a < a1; a += 0.6) {
      const [x, , z] = V(a, D + 0.15, 0);
      lathe(M.stone, x, z, cima + 0.35, [[0.07, 0], [0.13, 0.25], [0.05, 0.7]], CHIARA, 6);
    }
  }
  // la cappella: due pilastri, il grande arco, il portale e il frontone
  const alto = FLOOR + 11, m = (c0 + c1) / 2, r = (c1 - c0) / 2 - 2.2, imp = FLOOR + 6;
  for (const [a0, a1] of [[c0, m - r], [m + r, c1]]) {
    fascia(a0, a1, FLOOR, alto, 0.05);
    for (const a of [a0 + 0.35, a1 - 0.35]) fascia(a - 0.22, a + 0.22, FLOOR, alto, 0.22);
  }
  for (let k = 0; k < 16; k++) {
    const t = k / 16 * Math.PI, u = (k + 1) / 16 * Math.PI;
    const a = m - Math.cos(t) * r, b = m - Math.cos(u) * r, ya = imp + Math.sin(t) * r * 0.9, yb = imp + Math.sin(u) * r * 0.9;
    muro(a, b, ya, yb, alto, alto);
    M.stone.quad(V(a, D, ya), V(b, D, yb), V(b, D + 1.4, yb), V(a, D + 1.4, ya), OMBRA);
    muro(a, b, imp, imp, ya, yb, D + 1.4, OMBRA);                      // lunetta in fondo
  }
  muro(m - r, m + r, FLOOR, FLOOR, imp, imp, D + 1.4, OMBRA);
  muro(m - 1, m + 1, FLOOR, FLOOR, FLOOR + 3.4, FLOOR + 3.4, D + 1.36, LEGNO);      // portale
  muro(m - 1.25, m + 1.25, FLOOR + 3.4, FLOOR + 3.4, FLOOR + 3.75, FLOOR + 3.75, D + 1.34);
  for (const o of [-0.55, 0.55]) muro(m + o - 0.35, m + o + 0.35, FLOOR + 4.6, FLOOR + 4.6, FLOOR + 6, FLOOR + 6, D + 1.36, VUOTO);
  fascia(c0, c1, alto, alto + 0.5, 0.4);
  M.stone.tri(V(c0, D - 0.2, alto + 0.5), V(c1, D - 0.2, alto + 0.5), V(m, D - 0.2, alto + 2.6), CHIARA);
  for (const [a, b] of [[c0, m], [m, c1]])
    M.stone.quad(V(a, D - 0.45, a === c0 ? alto + 0.5 : alto + 2.6), V(b, D - 0.45, b === m ? alto + 2.6 : alto + 0.5), V(b, D + SP, b === m ? alto + 2.6 : alto + 0.5), V(a, D + SP, a === c0 ? alto + 0.5 : alto + 2.6), OMBRA);
}
