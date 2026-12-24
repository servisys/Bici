// Municipio di Talmassons e Mulino Braida, modellati su immagini di riferimento
// (nel gioco non ci sono ritagli). L'edificio del municipio è il 714, il mulino il 2926.
import * as THREE from '../vendor/three.module.min.js';
import { box, lathe, roof, rgb } from './geom.js';
import { sheet, shell, sides, ringOf, wallSeg } from './monumenti.js';

const P2 = (x, z) => new THREE.Vector2(x, z);
const PIETRA = '#d9d1bf', TETTO = '#a5533a', SCURO = '#35302c', LEGNO = '#6b4a30';

// ---------------------------------------------------------------- municipio
const A = P2(-45.6, -74.3), D = P2(-0.371, -0.929), N = P2(0.929, -0.371), L = 39.1;
const M2 = (u, n) => P2(A.x + D.x * u + N.x * n, A.y + D.y * u + N.y * n);

// lettere a quadretti della scritta
const LETTERE = {
  M: ['10001', '11011', '10101', '10001', '10001'], U: ['10001', '10001', '10001', '10001', '01110'],
  N: ['10001', '11001', '10101', '10011', '10001'], I: ['01110', '00100', '00100', '00100', '01110'],
  C: ['01111', '10000', '10000', '10000', '01111'], P: ['11110', '10001', '11110', '10000', '10000'],
  O: ['01110', '10001', '10001', '10001', '01110'],
};

function finestra(M, f, u, y, w, h) {
  f.quad(M.stone, u - w / 2 - 0.2, u + w / 2 + 0.2, y - 0.2, y + h + 0.25, 0.04, '#d3d0c8');
  f.quad(M.plain, u - w / 2, u + w / 2, y, y + h, 0.08, '#27453a');
  for (const q of [-0.25, 0.25]) f.quad(M.plain, u + q * w - 0.12 * w, u + q * w + 0.12 * w, y + 0.1, y + h - 0.1, 0.11, '#4c5f66');
  f.quad(M.plain, u - w / 2, u + w / 2, y + h * 0.66, y + h * 0.66 + 0.07, 0.13, '#27453a');
  f.quad(M.stone, u - w / 2 - 0.25, u + w / 2 + 0.25, y - 0.35, y - 0.2, 0.14, PIETRA);
}

function municipio(city, M) {
  const MURO = '#eeeadf', GRIGIO = '#cfccc4';
  const y = city.height(...M2(19.5, 2).toArray());
  const { ring } = shell(city, M, M.plain, 714, 9.6, MURO, (f, g) => {
    if (f.len < 5) return;
    const n = Math.floor(f.len / 3.2);
    for (let j = 0; j < n; j++) for (const q of [1.3, 6]) finestra(M, f, (j + 0.5) * f.len / n, g + q, 1, 2.3);
  });
  roof(M.tiles, M.plain, ring, [], y + 9.6, rgb(TETTO), { depth: 4, slope: 0.3, eave: 0.45 });
  const corpi = [[0, 7, 0.45, 'lato'], [7, 15, -0.75, 'ala'], [15, 24.1, 1.25, 'centro'], [24.1, 32.1, -0.75, 'ala'], [32.1, L, 0.45, 'lato']];
  for (const [u0, u1, off, tipo] of corpi) {
    const w = u1 - u0, m = w / 2, a = M2(u0, off), b = M2(u1, off), f = sheet(M, a, b);
    f.quad(M.plain, 0, w, y - 1, y + 9.6, 0, MURO);
    wallSeg(city, a, b);
    if (off > 0) for (const [p, q] of [[M2(u0, -1), a], [b, M2(u1, -1)]]) sheet(M, p, q).quad(M.plain, 0, p.distanceTo(q), y - 1, y + 9.6, 0, MURO);
    // zoccolo, marcapiano a losanghe, cornicione
    f.quad(M.stone, 0, w, y, y + 0.7, 0.07, '#b9b5aa');
    f.quad(M.stone, 0, w, y + 4.55, y + 4.75, 0.2, PIETRA);
    f.quad(M.stone, 0, w, y + 5.6, y + 5.8, 0.2, PIETRA);
    if (tipo !== 'centro') for (let u = 0.5; u < w - 0.3; u += 0.9) {
      f.tri(M.plain, [u - 0.45, y + 5.17], [u, y + 4.75], [u + 0.45, y + 5.17], 0.06, '#c4c2bc');
      f.tri(M.plain, [u - 0.45, y + 5.17], [u + 0.45, y + 5.17], [u, y + 5.6], 0.06, '#c4c2bc');
    }
    f.quad(M.stone, -0.2, w + 0.2, y + 9.25, y + 9.7, 0.4, PIETRA);
    if (tipo !== 'ala') {
      for (const u of [0.35, w - 0.35]) for (let q = 0.7; q < 9; q += 0.62) f.quad(M.stone, u - 0.33, u + 0.33, y + q, y + q + 0.55, 0.11, GRIGIO);
      // attico con l'arco ribassato
      f.quad(M.plain, 0.1, w - 0.1, y + 9.7, y + 10.9, 0.05, MURO);
      f.quad(M.stone, 0, w, y + 10.9, y + 11.1, 0.2, PIETRA);
      const r = w * 0.22;
      for (let i = 0; i < 12; i++) {
        const p = k => [m + Math.cos(k / 12 * Math.PI) * r, y + 11.1 + Math.sin(k / 12 * Math.PI) * 0.95];
        f.tri(M.plain, [m, y + 11.1], p(i), p(i + 1), 0.08, MURO);
        const s = k => [p(k)[0], p(k)[1] + 0.16];
        f.tri(M.stone, p(i), s(i), s(i + 1), 0.2, PIETRA); f.tri(M.stone, p(i), s(i + 1), p(i + 1), 0.2, PIETRA);
      }
    }
    if (tipo === 'ala') for (const u of [1.6, m, w - 1.6]) { finestra(M, f, u, y + 1.3, 1.15, 2.4); finestra(M, f, u, y + 6.1, 1.15, 2.4); }
    if (tipo === 'lato') {
      for (const du of [-0.6, 0.6]) finestra(M, f, m + du, y + 6.1, 0.8, 2.5);
      f.quad(M.stone, m - 0.95, m + 0.95, y, y + 4, 0.06, '#d3d0c8');
      f.quad(M.plain, m - 0.75, m + 0.75, y + 0.4, y + 3.7, 0.1, '#27453a');
      f.quad(M.stone, m - 1.5, m + 1.5, y + 4, y + 4.22, 0.8, GRIGIO);
    }
    if (tipo === 'centro') {
      for (const du of [-2.6, 2.6]) finestra(M, f, m + du, y + 6.1, 1.15, 2.4);
      f.quad(M.stone, m - 1.3, m + 1.3, y + 6, y + 8.8, 0.05, '#e6e2d8');
      // la scritta
      const testo = 'MUNICIPIO', passo = 0.72, lato = 0.09;
      [...testo].forEach((c, k) => LETTERE[c].forEach((riga, j) => [...riga].forEach((v, i) => {
        const u = m - testo.length * passo / 2 + k * passo + i * lato + 0.13, q = y + 5.42 - j * lato;
        if (v === '1') f.quad(M.plain, u, u + lato, q - lato, q, 0.24, '#55585a');
      })));
      // atrio vetrato con la pensilina
      f.quad(M.plain, m - 3.9, m + 3.9, y + 0.5, y + 4.3, 0.07, '#2c3f3c');
      for (let du = -3.9; du <= 3.95; du += 1.3) f.quad(M.plain, m + du - 0.07, m + du + 0.07, y + 0.5, y + 4.3, 0.12, '#1d2b28');
      f.quad(M.plain, m - 3.9, m + 3.9, y + 3.35, y + 3.45, 0.13, '#1d2b28');
      f.quad(M.stone, m - 2, m + 2, y + 4.35, y + 4.55, 1.1, GRIGIO);
    }
  }
  const turn = Math.atan2(D.y, D.x);
  const cubo = (mesh, u, n, q, w, h, d, colore) => { const p = M2(u, n); box(mesh, p.x, city.height(p.x, p.y) + q, p.y, w, h, d, rgb(colore), turn); };
  // gradini e rampe con la ringhiera
  for (const [n, q] of [[1.6, 0.36], [2, 0.24], [2.4, 0.12]]) cubo(M.stone, 19.55, n, 0, 5.4, q, 0.45, '#bdb9ae');
  for (const [u0, u1] of [[8.5, 16.4], [30, 37]]) {
    for (let u = u0; u <= u1; u += 1.4) cubo(M.plain, u, 1.4, 0, 0.07, 1.05, 0.07, '#8d9096');
    for (const q of [0.6, 1.02]) cubo(M.plain, (u0 + u1) / 2, 1.4, q, u1 - u0, 0.06, 0.06, '#8d9096');
  }
  // bandiere in facciata e i tre pennoni a destra
  const drappo = (u, n, q, colori) => colori.forEach((c, i) => cubo(M.plain, u + 0.2 + i * 0.28, n, q, 0.28, 0.75, 0.04, c));
  for (const [u, c] of [[17.6, ['#b23a3a', '#e8e4da']], [21.6, ['#2a4f9e', '#2a4f9e', '#d9b23a']]]) { cubo(M.plain, u, 1.55, 6.3, 0.06, 2.6, 0.06, '#9a9da0'); drappo(u, 1.55, 8, c); }
  for (const [u, c] of [[25.6, ['#2e8b57', '#f2f0ea', '#c23b33']], [27.4, ['#23408f', '#23408f', '#23408f']], [29.2, ['#2a5fb0', '#2a5fb0', '#2a5fb0']]]) {
    cubo(M.plain, u, 3.6, 0, 0.1, 7.6, 0.1, '#b9bcc0'); drappo(u, 3.6, u === 25.6 ? 6.7 : 5.6, c);
  }
  // la piazza: riquadri in pietra bianca sul porfido
  const riga = (u0, u1, n0, n1) => {
    const p = [[u0, n0], [u1, n0], [u1, n1], [u0, n1]].map(([u, n]) => { const q = M2(u, n); return [q.x, city.height(q.x, q.y) + 0.09, q.y]; });
    M.stone.top(p[0], p[1], p[2], rgb('#e4e0d5')); M.stone.top(p[0], p[2], p[3], rgb('#e4e0d5'));
  };
  for (const u of [13.5, 16.5, 19.5, 22.5, 25.5]) for (let n = 3; n < 21; n += 3) riga(u - 0.14, u + 0.14, n, n + 3);
  for (let n = 3; n <= 21; n += 3) for (let u = 13.5; u < 25.4; u += 3) riga(u, u + 3, n - 0.14, n + 0.14);
  for (const u of [0.5, 7, 32, 38.5]) for (let n = 3; n < 21; n += 3) riga(u - 0.14, u + 0.14, n, n + 3);
  for (const n of [6, 15]) for (const [u0, u1] of [[0.5, 13.5], [25.5, 38.5]]) for (let u = u0; u < u1 - 0.1; u += 3.25) riga(u, u + 3.25, n - 0.14, n + 0.14);
  // lampioni neri e fioriere tonde
  for (const [u, n] of [[10.5, 9], [31, 6.5], [39.5, 8], [-0.5, 5]]) {
    cubo(M.stone, u, n, 0, 0.6, 0.4, 0.6, '#c9c5ba'); cubo(M.plain, u, n, 0.4, 0.14, 3.9, 0.14, '#22262a');
    cubo(M.plain, u, n, 4.3, 0.45, 0.55, 0.45, '#2b3034'); cubo(M.plain, u, n, 4.4, 0.47, 0.32, 0.25, '#f3e7b8'); cubo(M.plain, u, n, 4.85, 0.62, 0.12, 0.62, '#22262a');
  }
  for (const [u, n] of [[10, 4], [29.5, 5.5], [34, 9]]) {
    const p = M2(u, n), g = city.height(p.x, p.y);
    lathe(M.stone, p.x, p.y, g, [[0.55, 0], [0.8, 0.55], [0.82, 0.7], [0.65, 0.7]], rgb('#b5b0a4'), 12);
    lathe(M.plain, p.x, p.y, g + 0.65, [[0.65, 0], [0.45, 0.35], [0.02, 0.5]], rgb('#4f6e37'), 10);
  }
}

// ---------------------------------------------------------------- Mulino Braida
const WN = P2(-3041.7, 1590), WS = P2(-3049.7, 1615.3), EN = P2(-3028, 1594.6), ES = P2(-3036.5, 1619.5);
const MW = WN.clone().lerp(WS, 0.42), ME = EN.clone().lerp(ES, 0.42);
const CORTE = [[-3029, 1593], [-3012, 1588], [-2999, 1590], [-3002, 1606], [-3017, 1612], [-3031, 1610]];

// una ruota ad acqua: cerchio grigio, razze e pale in legno, asse verso il muro
function ruota(R) {
  const pos = [], col = [];
  const aggiungi = (geo, colore) => {
    const g = geo.toNonIndexed(), c = new THREE.Color(colore);
    pos.push(...g.attributes.position.array);
    for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
  };
  const giro = (n, f) => { for (let i = 0; i < n; i++) f(i / n * Math.PI * 2); };
  const pezzo = (w, h, d, r, t, z, colore) => aggiungi(new THREE.BoxGeometry(w, h, d).translate(0, r, z).rotateZ(t), colore);
  for (const z of [-0.4, 0.4]) {
    giro(20, t => pezzo(2 * Math.PI * R * 0.78 / 20 + 0.05, 0.2, 0.12, R * 0.78, t, z, '#9b9a90'));
    giro(8, t => pezzo(0.13, R * 0.95, 0.1, R * 0.475, t, z, '#8a7a62'));
  }
  giro(18, t => { pezzo(0.12, R * 0.3, 0.12, R * 0.88, t, -0.3, '#6b4a30'); pezzo(0.12, R * 0.3, 0.12, R * 0.88, t, 0.3, '#6b4a30'); pezzo(0.1, R * 0.2, 0.95, R * 0.98, t, 0, '#7d5530'); });
  aggiungi(new THREE.CylinderGeometry(0.16, 0.16, 2.3, 8).rotateX(Math.PI / 2).translate(0, 0, -0.6), '#4a3626');
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
}

// prima di costruire il mondo: il bosco fitto attorno, lasciando libera la vista sulle ruote
export function mulinoPrima(city) {
  const alberi = [];
  const lontano = (pts, x, z, d) => {
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const ax = pts[i], az = pts[i + 1], dx = pts[i + 2] - ax, dz = pts[i + 3] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < d) return false;
    }
    return true;
  };
  const vicini = city.buildings.filter(b => Math.hypot(b.box[0] + 3035, b.box[1] - 1610) < 220);
  for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) {
    const x = -3035 + i * 5.5 + Math.sin(i * 12.9 + j * 4.1) * 2.2, z = 1610 + j * 5.5 + Math.cos(i * 3.7 + j * 9.3) * 2.2;
    if (Math.hypot(x + 3035, z - 1610) > 105) continue;
    if (Math.hypot(x + 3056, z - 1598) < 22 || (x > -3036 && x < -2994 && z > 1583 && z < 1616)) continue;   // sponda delle ruote e corte
    if (vicini.some(b => x > b.box[0] - 6 && x < b.box[2] + 6 && z > b.box[1] - 6 && z < b.box[3] + 6)) continue;
    if (!city.roads.every(r => lontano(r.pts, x, z, r.w / 2 + 2)) || !city.waterways.every(w => lontano(w.pts, x, z, 4.5))) continue;
    alberi.push(x, z);
  }
  city.trees = [...city.trees, ...alberi];
}

function blocco(city, M, angoli, h, piani, y) {
  const MURO = '#c6b698';
  for (const [a, b] of sides(angoli)) {
    const f = sheet(M, a, b);
    f.quad(M.stone, 0, f.len, y - 2, y + h, 0, MURO);
    const n = Math.floor(f.len / 3.4);
    for (let j = 0; j < n; j++) {
      const u = (j + 0.5) * f.len / n;
      for (const q of piani) {
        // rappezzi in mattone attorno a qualche finestra
        if ((j * 7 + Math.round(q * 3)) % 4 === 0) f.quad(M.brick, u - 1.1, u + 0.9, y + q - 0.5, y + q + 1.9, 0.02, '#c49a62');
        f.quad(M.stone, u - 0.58, u + 0.58, y + q - 0.15, y + q + 1.3, 0.05, '#a9a59a');
        f.quad(M.plain, u - 0.42, u + 0.42, y + q, y + q + 1.12, 0.09, '#2e2421');
        f.quad(M.plain, u - 0.03, u + 0.03, y + q, y + q + 1.12, 0.11, '#7a3b2c');
        f.quad(M.plain, u - 0.42, u + 0.42, y + q + 0.55, y + q + 0.6, 0.11, '#7a3b2c');
      }
    }
    wallSeg(city, a, b);
  }
  roof(M.tiles, M.plain, angoli, [], y + h, rgb('#9a563b'), { depth: 5, slope: 0.42, eave: 0.9 });
}

function mulino(city, M, scene) {
  const y = city.height(-3040, 1604);
  const orientato = pts => THREE.ShapeUtils.isClockWise(pts) ? [...pts].reverse() : pts;
  blocco(city, M, orientato([WN, EN, ME, MW]), 7.6, [0.9, 3.3, 5.6], y);
  blocco(city, M, orientato([MW, ME, ES, WS]), 10.2, [0.9, 4.2, 7.4], y);
  // il muro sull'acqua: porticina in legno e le tre ruote in fila
  const d = WS.clone().sub(WN).normalize(), n = P2(-d.y, d.x), lungo = WN.distanceTo(WS), turn = Math.atan2(d.y, d.x);
  const su = (u, off) => P2(WN.x + d.x * u + n.x * off, WN.y + d.y * u + n.y * off);
  const muro = sheet(M, WN, WS);
  muro.quad(M.stone, 9.3, 10.7, y + 2.4, y + 4.7, 0.13, '#a9a59a');
  muro.quad(M.plain, 9.45, 10.55, y + 2.4, y + 4.55, 0.17, LEGNO);
  const cubo = (mesh, u, off, q, w, h, p, colore) => { const c = su(u, off); box(mesh, c.x, y + q, c.y, w, h, p, rgb(colore), turn); };
  const meshes = [13.2, 18.2, 23.2].map((u, k) => {
    const r = ruota(1.85), c = su(u, 1.35);
    r.position.set(c.x, y + 1.55, c.y);
    r.rotation.order = 'YXZ';
    r.rotation.y = Math.atan2(n.x, n.y);
    r.onBeforeRender = () => { r.rotation.z = performance.now() * 0.00045 + k; r.updateMatrixWorld(); };
    scene.add(r);
    // l'acqua e le spalle di pietra scura col muschio
    cubo(M.plain, u, 1.35, -0.55, 4.2, 0.62, 1.3, '#2f5752');
    for (const q of [-2.45, 2.45]) { cubo(M.stone, u + q, 1.35, -1, 0.45, 1.75, 2.1, '#5d5a52'); cubo(M.plain, u + q, 1.35, 0.72, 0.5, 0.12, 2.15, '#5b6e2c'); }
    return r;
  });
  cubo(M.stone, 18.2, 2.55, -1, 15.4, 1.35, 0.4, '#56534c');
  cubo(M.plain, 18.2, 2.56, 0.3, 15.4, 0.14, 0.44, '#5b6e2c');
  // la passerella a monte delle ruote, con la ringhiera in metallo
  cubo(M.stone, 9.2, 2.6, 0.75, 1.5, 0.25, 5.2, '#77736a');
  for (const q of [-0.7, 0.7]) {
    for (let off = 0.2; off < 5.2; off += 1) cubo(M.plain, 9.2 + q, off, 1, 0.06, 1.05, 0.06, '#aeb2b6');
    for (const h of [1.5, 2]) cubo(M.plain, 9.2 + q, 2.6, h, 0.05, 0.05, 5.2, '#aeb2b6');
  }
  // tettuccio del piccolo corpo accanto e la corte in ghiaia
  const p = CORTE.map(([x, z]) => [x, city.height(x, z) + 0.1, z]);
  for (let i = 1; i + 1 < p.length; i++) M.plain.top(p[0], p[i], p[i + 1], rgb('#cdc2a6'));
  return meshes;
}

export function municipioEMulino(city, M, scene) {
  municipio(city, M);
  mulino(city, M, scene);
}

// la piazza in porfido davanti al municipio
export function piazzaPrima(city) {
  const p = [M2(-2, -0.5), M2(L + 2, -0.5), M2(L + 2, 22.5), M2(-2, 22.5)];
  const x = p.map(q => q.x), z = p.map(q => q.y);
  city.areas.push({ kind: 'paved', rings: [p.flatMap(q => [q.x, q.y])], box: [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)] });
}
