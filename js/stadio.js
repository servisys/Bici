// Stadio di Udine (Bluenergy Stadium) e PalaCarnera. Piante dai dati (OpenStreetMap/Overture),
// forme dalle foto, quote dal rilievo. Coordinate locali: u lungo il campo verso sud, v verso est.
import * as THREE from '../vendor/three.module.min.js';
import { Mesh, box, lathe, rgb } from './geom.js';
import { luci } from './meteo.js';

const C = [-2746.75, -2044.25], L = [0.287, 0.958], E = [0.958, -0.287];
const W = (u, v) => [C[0] + L[0] * u + E[0] * v, C[1] + L[1] * u + E[1] * v];
const TURN = Math.atan2(L[1], L[0]);
const clamp = v => Math.max(0, Math.min(1, v));
export const PIAZZALE = [[-150, -142], [-150, 118], [150, 118], [150, -142]].flatMap(([u, v]) => W(u, v));
// i parcheggi a est (piazzale Repubblica Argentina) e a sud, in coordinate del gioco
export const PARCHEGGI = [
  [-2611, -2148, -2527, -2139, -2468, -2099, -2478, -2057, -2537, -1945, -2562, -1921, -2625, -1910, -2628, -1987, -2625, -2113],
  [-2765, -1857, -2688, -1903, -2559, -1913, -2530, -1875, -2562, -1833, -2660, -1770, -2716, -1770],
];
const dentro = (r, x, z) => {
  let si = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
    if (r[i + 1] > z !== r[j + 1] > z && x < r[i] + (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1])) si = !si;
  return si;
};
// le corsie: punti lungo le strade di servizio dentro i parcheggi, con direzione
function corsie(city, passo, fai) {
  for (const r of city.roads) for (let i = 0; i + 3 < r.pts.length; i += 2) {
    const [ax, az, bx, bz] = r.pts.slice(i, i + 4), l = Math.hypot(bx - ax, bz - az);
    if (l < 4) continue;
    const tx = (bx - ax) / l, tz = (bz - az) / l;
    for (let d = passo / 2; d < l; d += passo) {
      const x = ax + tx * d, z = az + tz * d;
      if (PARCHEGGI.some(p => dentro(p, x, z))) fai(x, z, tx, tz);
    }
  }
}
// i soli tratti di strada vicini ai parcheggi, cercati una volta: rifare il giro di tutta la
// città per ogni posto auto costava metà del tempo di avvio
const vicini = new WeakMap();
function tratti(city) {
  let t = vicini.get(city.roads);
  if (t) return t;
  const xs = PARCHEGGI.flatMap(p => p.filter((_, i) => !(i % 2))), zs = PARCHEGGI.flatMap(p => p.filter((_, i) => i % 2));
  const x0 = Math.min(...xs) - 10, x1 = Math.max(...xs) + 10, z0 = Math.min(...zs) - 10, z1 = Math.max(...zs) + 10;
  t = [];
  for (const { pts } of city.roads) for (let i = 0; i + 3 < pts.length; i += 2) {
    const [ax, az, bx, bz] = [pts[i], pts[i + 1], pts[i + 2], pts[i + 3]];
    if (Math.max(ax, bx) >= x0 && Math.min(ax, bx) <= x1 && Math.max(az, bz) >= z0 && Math.min(az, bz) <= z1) t.push([ax, az, bx, bz]);
  }
  vicini.set(city.roads, t);
  return t;
}
function libero(city, x, z, raggio) {
  return PARCHEGGI.some(p => dentro(p, x, z)) && !tratti(city).some(([ax, az, bx, bz]) => {
    const dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < raggio;
  });
}
export function alberiStadio(city) {
  const nuovi = [];
  // davanti al muro con la scritta niente alberi
  city.trees = city.trees.filter((v, i, a) => {
    const x = a[i - i % 2], z = a[i - i % 2 + 1], du = (x - C[0]) * L[0] + (z - C[1]) * L[1], dv = (x - C[0]) * E[0] + (z - C[1]) * E[1];
    return !(du > -40 && du < 34 && dv < -96 && dv > -135);
  });
  corsie(city, 10, (x, z, tx, tz) => {
    const px = x - tz * 8.3, pz = z + tx * 8.3;
    if (libero(city, px, pz, 5.5) && !nuovi.some(([a, b]) => Math.hypot(a - px, b - pz) < 8)) nuovi.push([px, pz]);
  });
  city.trees = [...city.trees, ...nuovi.flat()];
}

// distanza dal bordo del terreno di gioco e della prima fila (rettangolo stondato); <= 0 dentro
function fuoriCampo(x, z) {
  const dx = x - C[0], dz = z - C[1], u = dx * L[0] + dz * L[1], v = dx * E[0] + dz * E[1];
  const qu = Math.abs(u - 0.5) - (58.5 - 12), qv = Math.abs(v + 4) - (40 - 12);
  return Math.hypot(Math.max(qu, 0), Math.max(qv, 0)) + Math.min(Math.max(qu, qv), 0) - 12;
}

// Terreno dal rilievo (passo 2 m: fossato, rampe, terrapieni), con il campo ben in piano.
// Va chiamata prima di tutto il resto
export function setStadio(city, misure) {
  const G = misure, R = G.righe_lungo_z, P = G.passo;
  const x1 = G.x0 + (R[0].length - 1) * P, z1 = G.z0 + (R.length - 1) * P, base = city.ground;
  city.ground = (x, z) => {
    if (x <= G.x0 || x >= x1 || z <= G.z0 || z >= z1) return base(x, z);
    const gx = (x - G.x0) / P, gz = (z - G.z0) / P, i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
    const a = R[j][i], b = R[j][i + 1], c = R[j + 1][i], d = R[j + 1][i + 1];
    let y = fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
    const piano = clamp(fuoriCampo(x, z) / 6);
    if (piano < 1) y = city.stadio.campo + (y - city.stadio.campo) * piano;
    const peso = Math.min(x - G.x0, x1 - x, z - G.z0, z1 - z, 20) / 20;
    return base(x, z) * (1 - peso) + y * peso;
  };
  city.stadio = { campo: R[Math.round((C[1] - G.z0) / P)][Math.round((C[0] - G.x0) / P)], box: [G.x0, G.z0, x1, z1] };
}

// ---- disegni
function tela(w, h, disegna, ripeti = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  disegna(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  if (ripeti) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const mat = (map, extra = {}) => new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, ...extra });

// seggiolini a mosaico, con una scala gialla ogni tanto: un disegno solo, pesa poco sul telefono
function seggiolini(colori) {
  return tela(256, 256, g => {
    g.fillStyle = '#7d8085'; g.fillRect(0, 0, 256, 256);
    let seed = 5;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 14; x++) {
      g.fillStyle = colori[Math.floor(rnd() * colori.length)];
      g.fillRect(x * 16.5 + 2, y * 16 + 4, 12, 9);
    }
    g.fillStyle = '#e2b31f'; g.fillRect(234, 0, 22, 256);
    g.fillStyle = '#8a6d14'; for (let y = 0; y < 256; y += 16) g.fillRect(234, y, 22, 3);
  });
}

function campo() {
  return tela(1024, 640, g => {
    const k = 1024 / 111, w = 640;
    for (let i = 0; i < 14; i++) { g.fillStyle = i % 2 ? '#3f7a35' : '#4a8a3c'; g.fillRect(i * 1024 / 14, 0, 1024 / 14 + 1, w); }
    g.strokeStyle = '#eef2ea'; g.lineWidth = 2.5;
    const X = m => 3 * k + m * k, Y = m => (w - 68 * k) / 2 + m * k;
    g.strokeRect(X(0), Y(0), 105 * k, 68 * k);
    g.beginPath(); g.moveTo(X(52.5), Y(0)); g.lineTo(X(52.5), Y(68)); g.stroke();
    g.beginPath(); g.arc(X(52.5), Y(34), 9.15 * k, 0, 7); g.stroke();
    for (const [a, d] of [[0, 1], [105, -1]]) {
      g.strokeRect(Math.min(X(a), X(a + d * 16.5)), Y(13.85), 16.5 * k, 40.3 * k);
      g.strokeRect(Math.min(X(a), X(a + d * 5.5)), Y(24.85), 5.5 * k, 18.3 * k);
    }
  }, false);
}

const scaglie = () => tela(128, 128, g => {
  g.fillStyle = '#c3c8ce'; g.fillRect(0, 0, 128, 128);
  let seed = 11;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let y = 0; y < 8; y++) for (let x = -1; x < 8; x++) {
    const px = x * 16 + (y % 2) * 8, py = y * 16, luce = rnd();
    const tono = v => { const c = Math.round(v + (luce - 0.5) * 50); return `rgb(${c},${c + 3},${c + 8})`; };
    for (const [c, p] of [[tono(228), [[0, 8], [8, 0], [16, 8]]], [tono(132), [[0, 8], [8, 16], [16, 8]]]]) {
      g.fillStyle = c; g.beginPath(); p.forEach(([a, b], i) => i ? g.lineTo(px + a, py + b) : g.moveTo(px + a, py + b)); g.fill();
    }
  }
  g.fillStyle = 'rgba(70,76,88,0.45)'; for (let y = 0; y < 128; y += 16) g.fillRect(0, y, 128, 2);
});

const pannelli = () => tela(64, 64, g => {
  g.fillStyle = '#1c2a44'; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = '#7d8aa3'; g.lineWidth = 1.5;
  for (let k = 0; k <= 64; k += 8) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 64); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(64, k); g.stroke(); }
});

const RIFLESSI = ['#b4ac9e', '#dcd8cf', '#ffffff', '#f3f8ff', '#d6e4fa', '#f0f6ff'];

// ---- l'anello: punti corrispondenti della prima fila e della facciata, da nord-ovest a sud-ovest
const COPPIE = [
  [-58, -44, -99.5, -42], [-58, -10, -100.7, 0], [-58, 25, -100.2, 39], [-57, 31.5, -94, 58], [-55, 34.5, -86, 68],
  [-52, 36, -74, 76], [-46, 36.5, -61, 80], [-16, 36.6, -20, 80.4], [16, 36.7, 20, 80.4], [46, 36.8, 51.5, 80.4],
  [52, 36.5, 66, 79], [56, 35, 80, 72], [58, 31.5, 91, 60], [58.6, 25, 98, 43], [59, -10, 99.5, 0], [59, -45, 99.5, -42],
];
function stazioni() {
  const out = [], at = k => COPPIE[Math.max(0, Math.min(COPPIE.length - 1, k))];
  for (let i = 0; i < COPPIE.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const n = Math.max(1, Math.round(Math.hypot(c[2] - b[2], c[3] - b[3]) / 6));
    for (let k = i ? 1 : 0; k <= n; k++) {
      const t = k / n, P = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      out.push({ i: [P(0), P(1)], o: [P(2), P(3)] });
    }
  }
  return out;
}

export function stadio(city, scene) {
  const F = city.stadio.campo;
  const M = Object.fromEntries(['liscio', 'posti', 'scuri', 'scaglie', 'fv', 'erba', 'fari', 'prospetto', 'cartelli', 'rete', 'telo', 'fasce', 'tende', 'stalli'].map(k => [k, new Mesh()]));
  const bianco = rgb('#ffffff');
  const P = (u, v, y) => { const [x, z] = W(u, v); return [x, y, z]; };
  const muro = (a, b) => { const s = [...W(...a), ...W(...b)]; s.open = []; s.solid = true; city.walls.add(...s, s); };
  const suolo = (u, v) => city.height(...W(u, v));
  const aloni = [];
  const faro = (u, v, y, alone = false) => { const [x, z] = W(u, v); box(M.fari, x, y, z, 0.7, 0.45, 0.7, bianco, TURN); if (alone) aloni.push(x, y + 0.2, z); };
  const piazzale = Math.max(F + 4, ...[[-150, 0], [0, 122], [150, 0], [-100, 122], [100, 122]].map(([u, v]) => suolo(u, v)));
  const tetto = F + 24.5, gronda = tetto - 4.8, base = F + 4.5;      // tetto più alto verso il campo

  // campo, porte
  const Q = [[-55.5, -34], [55.5, -34], [55.5, 34], [-55.5, 34]];
  M.erba.quad(...[Q[0], Q[1], Q[2], Q[3]].map(([u, v]) => P(u, v, F + 0.15)), bianco, [0, 0, 1, 0, 1, 1, 0, 1]);
  for (const u of [-52.5, 52.5]) {
    for (const v of [-3.66, 3.66]) box(M.liscio, ...P(u, v, F), 0.14, 2.44, 0.14, bianco);
    box(M.liscio, ...P(u, 0, F + 2.44), 0.14, 0.14, 7.46, bianco, TURN);
    const d = u + Math.sign(u) * 1.9, rete = (a, b, c, e) => M.rete.quad(a, b, c, e, bianco, [0, 0, 5, 0, 5, 2, 0, 2]);
    rete(P(d, -3.66, F), P(d, 3.66, F), P(d, 3.66, F + 1.7), P(d, -3.66, F + 1.7));
    rete(P(d, -3.66, F + 1.7), P(d, 3.66, F + 1.7), P(u, 3.66, F + 2.44), P(u, -3.66, F + 2.44));
    for (const v of [-3.66, 3.66]) rete(P(u, v, F), P(d, v, F), P(d, v, F + 1.7), P(u, v, F + 2.44));
    muro([u, -3.7], [u, 3.7]);
    for (const v of [-34, 34]) {
      box(M.liscio, ...P(u, v, F), 0.06, 1.5, 0.06, bianco);
      M.liscio.tri(P(u, v, F + 1.5), P(u, v, F + 1.15), P(u - Math.sign(u) * 0.5, v, F + 1.3), rgb('#f2c21b'));
    }
  }
  // cartelloni del gioco lungo il campo, con un varco all'ingresso nord-est
  const bordo = [[[-56.5, -36], [56.5, -36]], [[56.5, -34], [56.5, 34]], [[50, 35.5], [-24, 35.5]], [[-56.5, 22], [-56.5, -34]]];
  for (const [a, b] of bordo) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    M.cartelli.quad(P(...a, F + 0.05), P(...b, F + 0.05), P(...b, F + 0.95), P(...a, F + 0.95), bianco, [l / 12, 0, 0, 0, 0, 1, l / 12, 1]);
    muro(a, b);
  }
  // panchine
  for (const u of [-14, 14]) {
    M.liscio.quad(P(u - 4, -37, F + 1.8), P(u + 4, -37, F + 1.8), P(u + 4, -39.4, F + 2.1), P(u - 4, -39.4, F + 2.1), rgb('#cfe0ea'));
    box(M.liscio, ...P(u, -38.8, F), 0.8, 0.9, 7.6, rgb('#22262e'), TURN);
  }

  // anello: gradinate, tetto con i pannelli, facciata bombata a scaglie
  const S = stazioni(), meta = Math.round(S.length * 0.22);
  let s = 0;
  const lerp = (st, t) => [st.i[0] + (st.o[0] - st.i[0]) * t, st.i[1] + (st.o[1] - st.i[1]) * t];
  const fuori = st => { const du = st.o[0] - st.i[0], dv = st.o[1] - st.i[1], l = Math.hypot(du, dv); return [du / l, dv / l]; };
  const PROFILO = [[-2.6, 0], [0, 0.15], [1.5, 0.43], [1.7, 0.68], [0.6, 0.89], [-1.6, 1]];       // sporgenza, frazione dell'altezza
  for (let k = 0; k + 1 < S.length; k++) {
    const a = S[k], b = S[k + 1], passaggio = k >= meta && k < meta + 2;           // l'ingresso al campo, nell'angolo nord-est
    const la = Math.hypot(b.i[0] - a.i[0], b.i[1] - a.i[1]), lo = Math.hypot(b.o[0] - a.o[0], b.o[1] - a.o[1]);
    const q = (t0, y0, t1, y1, mesh, color, uv) => mesh.quad(P(...lerp(a, t0), y0), P(...lerp(b, t0), y0), P(...lerp(b, t1), y1), P(...lerp(a, t1), y1), color, uv);
    const t0 = passaggio ? 0.3 : 0, h0 = passaggio ? F + 8 : F + 1.3;
    q(t0, h0, 0.66, F + 15.5, M.posti, bianco, [s / 7, 0, (s + la) / 7, 0, (s + la) / 7, (1 - t0) * 3.4, s / 7, (1 - t0) * 3.4]);
    q(0.66, F + 15.5, 0.7, F + 17, M.liscio, rgb('#55585e'));
    if (!passaggio) q(0, F - 0.3, 0, F + 1.3, M.liscio, rgb('#3c4b63'));
    q(0.16, tetto - 0.3, 0.36, tetto, M.liscio, rgb('#b9cdd6'));                   // fascia traslucida
    q(0.36, tetto, 0.985, tetto - 4.5, M.liscio, rgb('#eceeef'));                  // copertura bianca
    M.liscio.quad(P(...lerp(a, 0.2), tetto - 0.9), P(...lerp(b, 0.2), tetto - 0.9), P(...lerp(b, 0.97), tetto - 5.2), P(...lerp(a, 0.97), tetto - 5.2), rgb('#7c828a'));
    M.liscio.quad(P(...lerp(a, 0.16), tetto - 0.9), P(...lerp(a, 0.72), tetto - 3.6), P(...lerp(a, 0.72), tetto - 5.2), P(...lerp(a, 0.16), tetto - 1.3), rgb('#eef0f0'));
    faro(...lerp(a, 0.17), tetto - 1.4, k % 4 === 0);
    for (const [p0, p1] of [[0.53, 0.68], [0.75, 0.9]]) {
      const ya = tetto - 4.5 * (p0 - 0.36) / 0.625 + 0.12, yb = tetto - 4.5 * (p1 - 0.36) / 0.625 + 0.12, m = 0.07;
      const A = (t, y, f) => P(lerp(a, t)[0] + (lerp(b, t)[0] - lerp(a, t)[0]) * f, lerp(a, t)[1] + (lerp(b, t)[1] - lerp(a, t)[1]) * f, y);
      M.fv.quad(A(p0, ya, m), A(p0, ya, 1 - m), A(p1, yb, 1 - m), A(p1, yb, m), bianco, [0, 0, lo / 3, 0, lo / 3, 2, 0, 2]);
    }
    // facciata
    const na = fuori(a), nb = fuori(b), F2 = (st, n, [d, h]) => P(st.o[0] + n[0] * d, st.o[1] + n[1] * d, base + h * (gronda - base));
    for (let j = passaggio ? 1 : 0; j + 1 < PROFILO.length; j++)
    {
      // il metallo riflette il terreno in basso e il cielo in alto, con bagliori lungo la curva
      const tinta = (x, q) => rgb(RIFLESSI[q]).multiplyScalar(1 + 0.16 * Math.sin(x / 11 + q * 0.9) + 0.08 * Math.sin(x / 3.7 - q));
      const A = F2(a, na, PROFILO[j]), B = F2(b, nb, PROFILO[j]), Cb = F2(b, nb, PROFILO[j + 1]), D = F2(a, na, PROFILO[j + 1]);
      const u0 = s / 6, u1 = (s + lo) / 6, v0 = PROFILO[j][1] * 2.6, v1 = PROFILO[j + 1][1] * 2.6;
      M.scaglie.tri(A, B, Cb, bianco, [u0, v0, u1, v0, u1, v1], [tinta(s, j), tinta(s + lo, j), tinta(s + lo, j + 1)]);
      M.scaglie.tri(A, Cb, D, bianco, [u0, v0, u1, v1, u0, v1], [tinta(s, j), tinta(s + lo, j + 1), tinta(s, j + 1)]);
    }
    M.liscio.quad(F2(a, na, PROFILO[5]), F2(b, nb, PROFILO[5]), P(...lerp(b, 0.985), tetto - 4.5), P(...lerp(a, 0.985), tetto - 4.5), rgb('#dfe2e4'));
    const sotto = st => { const n = fuori(st); return [st.o[0] - n[0] * 2.6, st.o[1] - n[1] * 2.6]; };
    if (!passaggio) {                                                              // base scura rientrante
      M.liscio.quad(P(...sotto(a), F - 0.5), P(...sotto(b), F - 0.5), P(...sotto(b), base + 0.1), P(...sotto(a), base + 0.1), rgb('#3d424a'));
      muro(sotto(a), sotto(b));
      muro(a.i, b.i);
    }
    s += lo;
  }
  {                                                                                // dove sta l'ingresso al campo
    const punto = new THREE.Object3D(), st = S[meta + 1];
    punto.name = 'stadio-passo';
    punto.userData = { fuori: lerp(st, 1.25), dentro: lerp(st, -0.12) };
    scene.add(punto);
  }
  for (const k of [meta, meta + 2]) {                                              // fianchi del passaggio
    const st = S[k];
    M.liscio.quad(P(...lerp(st, 0), F - 0.3), P(...lerp(st, 0.93), piazzale - 0.3), P(...lerp(st, 0.93), F + 10), P(...lerp(st, 0), F + 8), rgb('#5a5e66'));
    muro(st.i, lerp(st, 0.93));
  }
  for (const st of [S[0], S[S.length - 1]]) {                                      // testate verso la tribuna
    M.liscio.quad(P(...st.i, F - 0.3), P(...st.o, F - 0.3), P(...st.o, tetto - 4.5), P(...st.i, F + 1.3), rgb('#c9cccf'));
    muro(st.i, st.o);
  }

  // tribuna ovest: gradinata scura, corpo posteriore, copertura ad arco retta da un grande arco in cemento
  const U0 = -62, U1 = 64, CRESTA = F + 32, mezzo = (U0 + U1) / 2, semi = (U1 - U0) / 2 + 4;
  const arco = u => F + (CRESTA - F) * Math.sqrt(Math.max(0, 1 - ((u - mezzo) / semi) ** 4));
  const N = 24;
  for (let k = 0; k < N; k++) {
    const a = U0 + (U1 - U0) * k / N, b = U0 + (U1 - U0) * (k + 1) / N, la = b - a;
    const sa = (a - U0) / 7, sb = (b - U0) / 7;
    M.scuri.quad(P(a, -40, F + 1.3), P(b, -40, F + 1.3), P(b, -68, F + 14), P(a, -68, F + 14), bianco, [sa, 0, sb, 0, sb, 3, sa, 3]);
    M.liscio.quad(P(a, -40, F - 0.3), P(b, -40, F - 0.3), P(b, -40, F + 1.3), P(a, -40, F + 1.3), rgb('#3c4b63'));
    M.liscio.quad(P(a, -68, F + 14), P(b, -68, F + 14), P(b, -68, F + 18), P(a, -68, F + 18), rgb('#3a3d43'));
    const su = u => arco(u) - 5.3, V0 = F - 1;                                    // il prospetto su viale Candolini
    const t = u => (u - U0) / (U1 - U0) * 2, h = y => (y - V0) / (CRESTA - V0);
    M.prospetto.quad(P(a, -92, V0), P(b, -92, V0), P(b, -92, su(b)), P(a, -92, su(a)), bianco, [t(a), 0, t(b), 0, t(b), h(su(b)), t(a), h(su(a))]);
    M.liscio.quad(P(a, -93.1, arco(a) - 5.4), P(b, -93.1, arco(b) - 5.4), P(b, -93.1, arco(b) - 4.8), P(a, -93.1, arco(a) - 4.8), rgb('#c65a2e'));
    const y0 = suolo((a + b) / 2, -95), dentro = Math.abs((a + b) / 2 - 8) > 19;      // non sul blocco centrale
    if (dentro) {
      const ma = a + 0.5, mb = b - 0.5, cima = Math.min(su(a), su(b)) - 0.5;
      if (cima - y0 > 12) for (let y = Math.max(y0 + 11, cima - 7); y < cima; y += 0.9)      // pannelli a lamelle
        M.liscio.quad(P(ma, -92.3, y), P(mb, -92.3, y), P(mb, -92.3, Math.min(cima, y + 0.7)), P(ma, -92.3, Math.min(cima, y + 0.7)), rgb('#f1f2ee'));
      for (const q of [6.5, 11.5]) if (y0 + q + 2 < Math.min(su(a), su(b)) - 7)
        M.tende.quad(P(ma, -92.2, y0 + q + 1.5), P(mb, -92.2, y0 + q + 1.5), P(mb, -94.6, y0 + q), P(ma, -94.6, y0 + q), bianco);
    }
    // travi rosse sotto la copertura
    if (k % 2) M.liscio.quad(P(a, -42, arco(a) - 0.4), P(a, -90, arco(a) - 5.4), P(a, -90, arco(a) - 6.4), P(a, -42, arco(a) - 1.9), rgb('#8e2f2a'));
    for (const u of [a, a + la / 2]) faro(u, -44, arco(u) - 1.8, k % 4 === 1 && u === a);
    M.liscio.top(P(a, -68, F + 18), P(b, -68, F + 18), P(b, -92, piazzale + 13), rgb('#8d9298'));
    M.liscio.top(P(a, -68, F + 18), P(b, -92, piazzale + 13), P(a, -92, piazzale + 13), rgb('#8d9298'));
    // copertura a fasce
    const col = rgb(k % 2 ? '#8b9198' : '#9aa0a6');
    M.liscio.quad(P(a, -40, arco(a)), P(b, -40, arco(b)), P(b, -93, arco(b) - 5), P(a, -93, arco(a) - 5), col);
    M.liscio.quad(P(a, -40, arco(a) - 0.3), P(a, -93, arco(a) - 5.3), P(b, -93, arco(b) - 5.3), P(b, -40, arco(b) - 0.3), rgb('#5d6167'));
    if (k % 3 === 1) box(M.liscio, ...P(a, -66, F + 13), 0.9, arco(a) - 5 - F - 13 + 2.4, 0.9, rgb('#d99a1f'), TURN);
    muro([a, -40], [b, -40]); muro([a, -92], [b, -92]);
  }
  // il grande arco bianco, largo, che tocca terra ai due estremi, con i fori tondi e la fila di fari
  const M2 = 40, CEM = rgb('#e6e2d8');
  const spesso = u => 1.3 + 1.5 * Math.pow(Math.abs(u - mezzo) / semi, 3);
  for (let k = 0; k < M2; k++) {
    const a = mezzo - semi + 2 * semi * k / M2, b = mezzo - semi + 2 * semi * (k + 1) / M2;
    const ya = arco(a), yb = arco(b), sa = spesso(a), sb = spesso(b);
    for (const v of [-37.6, -42.4]) M.liscio.quad(P(a, v, ya - sa), P(b, v, yb - sb), P(b, v, yb + 1.4), P(a, v, ya + 1.4), CEM);
    M.liscio.quad(P(a, -37.6, ya + 1.4), P(b, -37.6, yb + 1.4), P(b, -42.4, yb + 1.4), P(a, -42.4, ya + 1.4), CEM);
    M.liscio.quad(P(a, -42.4, ya - sa), P(b, -42.4, yb - sb), P(b, -37.6, yb - sb), P(a, -37.6, ya - sa), rgb('#c3bfb4'));
    const m = (a + b) / 2, y = arco(m);
    if (k > 1 && k < M2 - 2) {
      for (const v of [-37.55, -42.45]) M.liscio.quad(P(m - 0.4, v, y - 0.1), P(m, v, y - 0.5), P(m + 0.4, v, y - 0.1), P(m, v, y + 0.3), rgb('#4a4d52'));
      faro(m, -38.2, y + 1.6, k % 5 === 0);
    }
    for (const c of [a, b]) if (Math.abs(c - mezzo) > semi - 3) muro([c, -37.6], [c, -42.4]);
  }
  // blocco centrale con le finestre a nastro, e la torretta con la sfera bianca
  const yW = suolo(-2, -97);
  box(M.liscio, ...P(-2, -95, yW - 0.5), 22, CRESTA - yW - 6, 4, rgb('#8b8d91'), TURN);
  for (const y of [5, 9, 13]) box(M.liscio, ...P(-2, -97.05, yW + 3 + y), 19, 1.3, 0.2, rgb('#b9c9d6'), TURN);
  box(M.liscio, ...P(22, -95.5, yW - 0.5), 6, CRESTA - yW + 1, 5, rgb('#7d7f83'), TURN);
  box(M.liscio, ...P(22, -98.6, CRESTA - 7), 6.5, 3.2, 2, rgb('#d8d9d6'), TURN);
  box(M.liscio, ...P(22, -95.5, CRESTA + 0.5), 0.3, 2.4, 0.3, rgb('#8c9096'));
  const sfera = new THREE.Mesh(new THREE.SphereGeometry(1.7, 14, 10), new THREE.MeshLambertMaterial({ color: '#f4f5f2', emissive: '#44443f' }));
  sfera.position.set(...P(22, -95.5, CRESTA + 4.4));
  scene.add(sfera);
  muro([-13, -97], [9, -97]); muro([19, -98], [25, -98]);
  // il muro chiaro davanti, con la scritta e il cancello aperto
  const yM = Math.max(...[-30, -22, -15, -8, -2, 12, 26].map(u => suolo(u, -108)));
  for (const [a, b] of [[-30, -8], [-2, 26]]) {
    const y0 = Math.min(suolo(a, -108), suolo(b, -108)) - 0.5;
    M.liscio.quad(P(a, -108, y0), P(b, -108, y0), P(b, -108, yM + 2.8), P(a, -108, yM + 2.8), rgb('#d4d5d1'));
    muro([a, -108], [b, -108]);
  }
  for (let k = 0; k < 8; k++) box(M.liscio, ...P(-30 + k * 8 + (k > 3 ? 4 : 0), -110, yM), 0.14, 11, 0.14, rgb('#dfe2e4'));
  for (const u of [U0, U1]) {
    M.liscio.quad(P(u, -40, F - 0.3), P(u, -92, F - 0.3), P(u, -92, piazzale + 13), P(u, -40, F + 1.3), rgb('#b9bdc1'));
    muro([u, -40], [u, -92]);
  }

  // maxischermo appeso sotto il tetto della curva nord
  {
    const y = tetto - 7;
    box(M.liscio, ...P(-84, -2, y), 0.8, 5, 13, rgb('#14161a'), TURN);
    const [a, b] = [P(-83.5, -8, y + 0.4), P(-83.5, 4, y + 0.4)];
    M.cartelli.quad(a, b, [b[0], y + 4.6, b[2]], [a[0], y + 4.6, a[2]], bianco, [1, 0, 0, 0, 0, 1, 1, 1]);
    for (const v of [-7, 3]) box(M.liscio, ...P(-84, v, y + 5), 0.2, 2, 0.2, rgb('#8c9096'));
  }

  // quattro torri faro
  for (const [u, v] of [[-106, 60], [106, 60], [-76, -100], [78, -100]]) {
    const y = suolo(u, v), [x, z] = W(u, v), alto = tetto + 16 - y;
    lathe(M.liscio, x, z, y, [[0.9, 0], [0.55, alto]], rgb('#8c9096'), 8);
    box(M.liscio, x, y + alto - 0.5, z, 1.2, 7, 6, rgb('#5d6167'), TURN - Math.atan2(v, u));
    for (let k = 0; k < 4; k++) box(M.fari, x, y + alto + k * 1.6, z, 1.4, 0.8, 5.6, bianco, TURN - Math.atan2(v, u));
    aloni.push(x, y + alto + 3, z);
    const c = [x - 0.9, z, x + 0.9, z]; city.walls.add(...c, c);
  }
  palaCarnera(city, M);
  // le scarpate del fossato a fasce bianche e verdi, erba sui terrapieni: stessa maglia del terreno
  const PAS = 2.5, giu = x => Math.floor(x / PAS) * PAS, [mx, mz] = W(0, 0);
  for (let x = giu(mx - 215); x < mx + 215; x += PAS) for (let z = giu(mz - 215); z < mz + 215; z += PAS) {
    const du = (x - C[0]) * L[0] + (z - C[1]) * L[1], dv = (x - C[0]) * E[0] + (z - C[1]) * E[1];
    if (du < -162 || du > 158 || dv < -138 || dv > 122 || fuoriCampo(x, z) < 34 || city.onRoad(x + PAS / 2, z + PAS / 2)) continue;
    const c = [[x, z], [x + PAS, z], [x, z + PAS], [x + PAS, z + PAS]].map(([a, b]) => [a, city.ground(a, b) + 0.07, b]);
    const h = c.map(p => p[1]);
    if (Math.max(...h) - Math.min(...h) < 0.45 || Math.min(...h) > piazzale - 0.6) continue;
    const erba = dv < -70, dove = erba ? M.liscio : M.fasce, colore = erba ? rgb('#6f8a3a') : bianco;
    const uv = p => [(p[0] * L[0] + p[2] * L[1]) / 6, (p[0] * E[0] + p[2] * E[1]) / 6];
    for (const t of [[c[0], c[1], c[2]], [c[1], c[3], c[2]]]) dove.top(...t, colore, t.flatMap(uv));
  }
  // gli stalli, ai due lati di ogni corsia
  corsie(city, 2.6, (x, z, tx, tz) => {
    for (const lato of [-1, 1]) {
      const P = (d, s) => { const a = x - tz * d * lato + tx * s, b = z + tx * d * lato + tz * s; return [a, city.height(a, b) + 0.07, b]; };
      if (!libero(city, x - tz * 5.6 * lato, z + tx * 5.6 * lato, 4.5)) continue;
      M.stalli.top(P(3.4, -0.07), P(8, -0.07), P(8, 0.07), bianco); M.stalli.top(P(3.4, -0.07), P(8, 0.07), P(3.4, 0.07), bianco);
    }
  });
  // le palazzine a ovest, basse e grigie
  for (const [i, alto] of [[7863, 5], [7864, 3.5], [7837, 3.5]]) {
    const r = city.buildings[i].rings[0], n = r.length / 2, y = Math.min(...Array.from({ length: n }, (_, k) => city.height(r[2 * k], r[2 * k + 1])));
    const cima = y + alto, p = k => [r[2 * (k % n)], r[2 * (k % n) + 1]];
    for (let k = 0; k < n; k++) {
      const [a, b] = [p(k), p(k + 1)];
      M.liscio.quad([a[0], y - 0.5, a[1]], [b[0], y - 0.5, b[1]], [b[0], cima, b[1]], [a[0], cima, a[1]], rgb('#c4c6c4'));
      M.liscio.quad([a[0], cima - 1.9, a[1]], [b[0], cima - 1.9, b[1]], [b[0], cima - 0.9, b[1]], [a[0], cima - 0.9, a[1]], rgb('#4a5560'));
      const s = [...a, ...b]; city.walls.add(...s, s);
    }
    const pts = Array.from({ length: n }, (_, k) => new THREE.Vector2(...p(k)));
    for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) M.liscio.top(...t.map(k => [pts[k].x, cima, pts[k].y]), rgb('#a7a9ab'));
  }
  recinzione(city, M, P, muro);

  const materiali = {
    liscio: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    posti: mat(seggiolini(['#e8e8e4', '#e8e8e4', '#2d5fa8', '#1d1f24', '#c9363a', '#e2b31f', '#7aa0c8'])),
    scuri: mat(seggiolini(['#2b2e35', '#2b2e35', '#44484f', '#1d3a66', '#8a8d93'])),
    scaglie: new THREE.MeshPhongMaterial({ map: scaglie(), vertexColors: true, side: THREE.DoubleSide, specular: '#dfe6f0', shininess: 16, emissive: '#474b50' }), fv: mat(pannelli()), erba: mat(campo()),
    fasce: mat(tela(64, 64, g => { g.fillStyle = '#d9d8cf'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#5f8340'; for (let k = 0; k < 64; k += 32) g.fillRect(k, 0, 18, 64); })),
    tende: new THREE.MeshLambertMaterial({ color: '#f4f4f0', emissive: '#6a6a66', side: THREE.DoubleSide }),
    stalli: new THREE.MeshLambertMaterial({ color: '#dcdcd6', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }),
    fari: new THREE.MeshLambertMaterial({ color: '#d9dcd6', emissive: '#4a3d18' }),
    prospetto: mat(prospetto(), { emissive: '#55565a' }), cartelli: mat(cartelloni()),
    rete: mat(tela(32, 32, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 8, 32); g.fillRect(16, 0, 8, 32); g.fillRect(0, 0, 32, 2); }), { alphaTest: 0.5 }),
    telo: mat(tela(64, 64, g => { g.fillStyle = '#2c6b3f'; for (let k = 0; k < 64; k += 8) { g.fillRect(k, 0, 3, 64); g.fillRect(0, k, 64, 1); } g.fillRect(0, 0, 64, 6); }), { alphaTest: 0.5 }),
  };
  // di sera si accendono i fari, e campo e spalti restano illuminati
  luci.lampioni.push(materiali.fari);
  for (const k of ['erba', 'posti', 'scuri']) { materiali[k].emissiveMap = materiali[k].map; luci.finestre.push(materiali[k]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(aloni, 3));
  const alone = new THREE.PointsMaterial({ map: tela(64, 64, c => {
    const s = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    s.addColorStop(0, 'rgba(255,250,225,1)'); s.addColorStop(0.3, 'rgba(255,240,200,0.45)'); s.addColorStop(1, 'rgba(255,240,200,0)');
    c.fillStyle = s; c.fillRect(0, 0, 64, 64);
  }, false), size: 7, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  alone.visible = false;
  scene.add(new THREE.Points(g, alone));
  luci.aloni.push(alone);
  for (const k of ['erba', 'fasce']) Object.assign(materiali[k], { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  for (const [k, m] of Object.entries(M)) if (!m.empty) scene.add(m.build(materiali[k]));
  scritta(city, scene, S, gronda);
  const muroOvest = Math.max(...[-30, -22, -15, -8, -2, 12, 26].map(u => suolo(u, -108)));
  const ins = new THREE.Mesh(new THREE.PlaneGeometry(17, 1.7), new THREE.MeshLambertMaterial({ transparent: true, map: tela(640, 64, g => {
    g.fillStyle = '#3f434a'; g.font = 'bold 54px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('STADIO FRIULI', 320, 34, 630);
  }, false) }));
  ins.position.set(...P(-15, -108.1, muroOvest + 1.5));
  ins.lookAt(...P(-15, -130, muroOvest + 1.5));
  scene.add(ins);
}

// il prospetto ovest: campate grigio scuro, pannelli bianchi in alto, tende inclinate su due livelli
function prospetto() {
  return tela(512, 256, g => {
    g.fillStyle = '#85878b'; g.fillRect(0, 0, 512, 256);
    for (let k = 0; k < 8; k++) {
      const x = k * 64;
      g.fillStyle = k % 2 ? '#74767b' : '#7d7f84'; g.fillRect(x + 6, 0, 52, 256);
      for (const y of [96, 150, 204]) { g.fillStyle = '#3d444f'; g.fillRect(x + 9, y, 46, 17); g.fillStyle = '#9aa7b6'; g.fillRect(x + 31, y, 2, 17); }
      g.fillStyle = '#b2b3b4'; g.fillRect(x, 0, 6, 256);
    }
  });
}

const cartelloni = () => tela(512, 48, g => {
  for (const [x, fondo, testo, colore] of [[0, '#1746b8', 'Xplore', '#fff'], [256, '#f4f4f0', 'Layer 3', '#10161f']]) {
    g.fillStyle = fondo; g.fillRect(x, 0, 256, 48);
    g.fillStyle = colore; g.font = 'bold 36px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(testo, x + 128, 26);
  }
});

// rete verde su new jersey attorno al piazzale, con i cancelli gialli aperti: si entra in bici
function recinzione(city, M, P, muro) {
  const giro = [[-150, -142], [-150, 118], [150, 118], [150, -142]];
  const libero = (u, v) => { const [x, , z] = P(u, v, 0); return !city.onRoad(x, z); };
  giro.forEach(([u0, v0], i) => {
    const [u1, v1] = giro[(i + 1) % giro.length], l = Math.hypot(u1 - u0, v1 - v0), n = Math.round(l / 4);
    const at = t => [u0 + (u1 - u0) * t, v0 + (v1 - v0) * t];
    for (let k = 0; k < n; k++) {
      const a = at(k / n), b = at((k + 1) / n), m = at((k + 0.5) / n);
      if (!libero(...a) || !libero(...b) || !libero(...m)) continue;
      const ya = city.height(P(...a, 0)[0], P(...a, 0)[2]), yb = city.height(P(...b, 0)[0], P(...b, 0)[2]);
      if (k % 12 === 6 || k % 12 === 7) {                                          // cancello: due ante spalancate
        if (k % 12 === 6) continue;
        for (const [p, y] of [[b, yb], [at((k - 1) / n), ya]]) {
          const d = [-(v1 - v0) / l * 3.6, (u1 - u0) / l * 3.6], q = [p[0] + d[0], p[1] + d[1]];
          M.telo.quad(P(...p, y), P(...q, y), P(...q, y + 2.2), P(...p, y + 2.2), rgb('#ffd21f').multiplyScalar(3), [0, 0, 4, 0, 4, 2, 0, 2]);
          for (const e of [p, q]) box(M.liscio, ...P(...e, y), 0.16, 2.4, 0.16, rgb('#e3b71c'));
        }
        continue;
      }
      M.liscio.quad(P(...a, ya - 0.2), P(...b, yb - 0.2), P(...b, yb + 0.55), P(...a, ya + 0.55), rgb('#b9bcbb'));
      M.telo.quad(P(...a, ya + 0.55), P(...b, yb + 0.55), P(...b, yb + 2.2), P(...a, ya + 2.2), rgb('#ffffff'), [0, 0, 4, 0, 4, 1.5, 0, 1.5]);
      muro(a, b);
    }
  });
}

// la scritta blu sulla facciata nord, appoggiata al profilo bombato
function scritta(city, scene, S, gronda) {
  const t = tela(1024, 96, g => {
    g.fillStyle = '#0b2fb0'; g.font = 'bold 76px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('BLUENERGY STADIUM', 512, 52, 1010);
  }, false);
  const nord = S.filter(st => st.o[0] < -90 && Math.abs(st.o[1]) < 55).sort((a, b) => a.o[1] - b.o[1]);
  const uDi = v => { let k = 0; while (k < nord.length - 2 && nord[k + 1].o[1] < v) k++; const [a, b] = [nord[k].o, nord[k + 1].o]; return a[0] + (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1]); };
  const M = new Mesh(), base = city.stadio.campo + 4.5, H = gronda - base, N = 24, mezzo = -4, largo = 36;
  const P = (v, f, d) => { const [x, z] = W(uDi(v) - d, v); return [x, base + f * H, z]; };
  for (let k = 0; k < N; k++) {                                        // vista da nord si legge da est verso ovest
    const va = mezzo + largo / 2 - largo * k / N, vb = va - largo / N;
    for (const [f0, f1, d0, d1] of [[0.43, 0.56, 1.75, 1.95], [0.56, 0.68, 1.95, 1.95]])
      M.quad(P(va, f0, d0), P(vb, f0, d0), P(vb, f1, d1), P(va, f1, d1), rgb('#ffffff'),
        [k / N, (f0 - 0.43) * 4, (k + 1) / N, (f0 - 0.43) * 4, (k + 1) / N, (f1 - 0.43) * 4, k / N, (f1 - 0.43) * 4]);
  }
  const insegna = new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, vertexColors: true, transparent: true, side: THREE.DoubleSide });
  luci.finestre.push(insegna);                                        // di sera la scritta resta leggibile
  scene.add(M.build(insegna));
}

// Palazzetto "Primo Carnera": pianta quasi tonda, contrafforti in cemento, tetto chiaro a spicchi
function palaCarnera(city, M) {
  const b = city.buildings[7849], r = b.rings[0];
  const pts = [];
  for (let i = 0; i < r.length; i += 2) pts.push([r[i], r[i + 1]]);
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const suolo = Math.max(...pts.map(p => city.height(...p))), basso = Math.min(...pts.map(p => city.height(...p))) - 1;
  const gronda = suolo + b.h - 3.8, CEM = rgb('#cfcabd');
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length], V = (s, y, fuori = 0) => {
      const x = p[0] + (q[0] - p[0]) * s, z = p[1] + (q[1] - p[1]) * s, d = Math.hypot(x - cx, z - cz);
      return [x + (x - cx) / d * fuori, y, z + (z - cz) / d * fuori];
    };
    const fascia = (y0, y1, c, f = 0) => M.liscio.quad(V(0, y0, f), V(1, y0, f), V(1, y1, f), V(0, y1, f), c);
    fascia(basso, suolo + 3.5, rgb('#8f8b82'));
    fascia(suolo + 3.5, gronda, rgb('#e2ded3'));
    fascia(suolo + 5, suolo + 7.4, rgb('#2e3a48'), 0.04);
    for (let k = 1; k < 8; k++) {                                                 // lamelle verticali e pannelli rosati
      M.liscio.quad(V(k / 8 - 0.012, suolo + 3.5, 0.5), V(k / 8 + 0.012, suolo + 3.5, 0.5), V(k / 8 + 0.012, gronda - 0.4, 0.5), V(k / 8 - 0.012, gronda - 0.4, 0.5), CEM);
      if (k % 2) M.liscio.quad(V(k / 8, suolo + 8, 0.06), V((k + 1) / 8, suolo + 8, 0.06), V((k + 1) / 8, suolo + 9.6, 0.06), V(k / 8, suolo + 9.6, 0.06), rgb('#c8a79c'));
    }
    if (i === 3 || i === 9) {                                                     // scala a chiocciola esterna
      const [x, , z] = V(0.25, 0, 3.6);
      lathe(M.liscio, x, z, basso, [[0.45, 0], [0.45, gronda - basso]], CEM, 8);
      for (let k = 0; k < 40; k++) {
        const t = k * 0.55, y = suolo + k * (gronda - suolo) / 40;
        M.liscio.top([x, y, z], [x + Math.cos(t) * 2.4, y, z + Math.sin(t) * 2.4], [x + Math.cos(t + 0.6) * 2.4, y, z + Math.sin(t + 0.6) * 2.4], rgb('#b4b0a6'));
      }
      const c = [x - 2, z, x + 2, z]; city.walls.add(...c, c);
    }
    fascia(gronda - 0.4, gronda + 0.5, CEM, 0.9);
    for (const s of [0, 0.5]) {                                                   // contrafforti
      const piede = V(s, suolo, 3.2), alto = V(s, gronda, 0.9), dietro = V(s, suolo, 0), su = V(s, gronda, 0);
      M.liscio.quad(dietro, piede, alto, su, CEM);
      M.liscio.quad(su, alto, piede, dietro, CEM);
      box(M.liscio, piede[0], basso, piede[2], 0.9, suolo - basso + 0.5, 0.9, CEM);
    }
    // spicchio del tetto
    M.liscio.top(V(0, gronda + 0.5, 0.9), V(1, gronda + 0.5, 0.9), [cx, suolo + b.h + 0.4, cz], rgb(i % 2 ? '#d5d8da' : '#c6cacd'));
    const s = [p[0], p[1], q[0], q[1]];
    city.walls.add(...s, s);
  });
}
