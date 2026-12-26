// L'isola di Barbana, nella laguna di Grado: il santuario neoromanico con la cupola, il campanile
// e il pontile. Modellati sulle piante della mappa e su fotografie, non rilievi.
// Il terreno, l'acqua, gli alberi e gli altri edifici li mette tools/add_barbana.py in data/grado.json.
import * as THREE from '../vendor/three.module.min.js';
import { oriented, lathe, box, rgb } from './geom.js';

// il pontile: dalla riva alla testata, dove attracca il battello
const PONTILE = [[2158, -2824], [2129, -2815], [2094, -2804]];
const LARGO = 3.6, PIANO = 0.55;

const nome = (city, n) => [...city.landmarks].find(([, v]) => v === n)?.[0];

function suPontile(x, z) {
  return PONTILE.some(([ax, az], i) => {
    const b = PONTILE[i + 1];
    if (!b) return false;
    const dx = b[0] - ax, dz = b[1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < LARGO / 2;
  });
}

export function barbanaPrima(city) {
  for (const n of ['Santuario di Santa Maria di Barbana', 'Campanile di Barbana']) {
    const i = nome(city, n);
    if (i !== undefined) city.buildings[i].skip = true;
  }
  // il convento è il grande edificio senza nome accanto alla chiesa: lo si ridisegna coi suoi tetti
  const grande = city.buildings.find(b => b.box && b.box[0] > 2150 && b.box[2] < 2260 && b.box[1] < -2760 && b.box[3] > -2720);
  if (grande) { grande.skip = true; grande.own = 'convento'; }
  city.molo = suPontile;                 // le barche non ci passano attraverso
  const terra = city.height;
  city.height = (x, z) => (x > 2085 && x < 2165 && z < -2795 && suPontile(x, z) ? Math.max(terra(x, z), PIANO) : terra(x, z));
}

const MURO = '#d6c4a2', COTTO = '#a9684c', PIETRA = '#e2dac8', TETTO = '#a5533a', PIOMBO = '#7d8a8e', SCURO = '#352f2a', LEGNO = '#7a6247';

const muro = (city, ax, az, bx, bz) => {
  const s = [ax, az, bx, bz];
  s.open = []; s.solid = true;
  city.walls.add(...s, s);
};

// parete da a a b (vista da fuori, a a sinistra) con finestre ad arco
function parete(M, a, b, y0) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
  const at = (u, y, off = 0) => [a[0] + dx * u - dz * off, y0 + y, a[1] + dz * u + dx * off];
  const quad = (mesh, u0, u1, h0, h1, off, c) => mesh.quad(at(u0, h0, off), at(u1, h0, off), at(u1, h1, off), at(u0, h1, off), c,
    [u0 / 2, h0 / 2, u1 / 2, h0 / 2, u1 / 2, h1 / 2, u0 / 2, h1 / 2]);
  const mezzo = (u, h, w, off, c) => {
    for (let k = 0; k < 10; k++) {
      const s = k / 10 * Math.PI, t = (k + 1) / 10 * Math.PI;
      M.plain.tri(at(u, h, off), at(u + Math.cos(s) * w, h + Math.sin(s) * w, off), at(u + Math.cos(t) * w, h + Math.sin(t) * w, off), c);
    }
  };
  const arco = (u, h, w, alto, off, c) => { quad(M.plain, u - w, u + w, h, h + alto, off, c); mezzo(u, h + alto, w, off, c); };
  const tondo = (u, h, r, off, c) => {
    for (let k = 0; k < 20; k++) {
      const s = k / 10 * Math.PI, t = (k + 1) / 10 * Math.PI;
      M.plain.tri(at(u, h, off), at(u + Math.cos(s) * r, h + Math.sin(s) * r, off), at(u + Math.cos(t) * r, h + Math.sin(t) * r, off), c);
    }
  };
  return { len, at, quad, arco, tondo };
}

// colori dalle fotografie: intonaco bianco, cantonali di pietra scura, coppi, rame verde
const BIANCO = '#e8e4d8', CANTONALE = '#857560', FUSTO = '#cbc3b0', RAME = '#7fb2a0', COSTOLA = '#5f8f80', VETRO = '#3f5a78';

function santuario(city, M) {
  const o = [2150.85, -2732.45], e = [0.802, -0.597], s = [0.597, 0.802];   // e verso l'abside, s verso destra entrando
  const y0 = city.height(...o);
  const V = (u, v) => [o[0] + e[0] * u + s[0] * v, o[1] + e[1] * u + s[1] * v];
  const P = (u, v, y) => { const p = V(u, v); return [p[0], y0 + y, p[1]]; };
  const bianco = rgb(BIANCO), pietra = rgb(CANTONALE), cornice = rgb(PIETRA), tetto = rgb(TETTO), scuro = rgb(SCURO), vetro = rgb(VETRO);
  const L = 30, W = 11, N = 6.5, BASSO = 8.5, ALTO = 13.5, COLMO = 16.6;
  const falda = (a, b, c, d) => {
    M.tiles.quad(a, b, c, d, tetto, [0, 0, 12, 0, 12, 3, 0, 3]);
    M.tiles.quad(d, c, b, a, tetto, [0, 3, 12, 3, 12, 0, 0, 0]);
  };
  // gli archetti pensili sotto la gronda
  const archetti = (g, u0, u1, h) => {
    for (let u = u0 + 0.5; u < u1 - 0.3; u += 0.8) g.arco(u, h - 0.75, 0.24, 0.25, 0.04, rgb('#bdb7a8'));
    g.quad(M.plain, u0, u1, h - 0.22, h, 0.12, cornice);
  };
  const lesena = (g, u, h) => g.quad(M.stone, u - 0.45, u + 0.45, -1, h, 0.2, pietra);

  // la facciata a capanna col rosone (vista da fuori il lato -v sta a sinistra)
  const f = parete(M, V(0, -W), V(0, W), y0), m = W;
  f.quad(M.plain, 0, 2 * W, -1, BASSO, 0, bianco);
  f.quad(M.plain, m - N, m + N, BASSO, ALTO, 0, bianco);
  M.plain.tri(f.at(m - N, ALTO), f.at(m + N, ALTO), f.at(m, COLMO), bianco);
  for (const u of [0.45, 2 * W - 0.45]) lesena(f, u, BASSO);
  for (const u of [m - N, m + N]) lesena(f, u, ALTO);
  for (const [u, w, alto] of [[m, 1.5, 3.2], [m - 8.6, 0.8, 2.4], [m + 8.6, 0.8, 2.4]]) {
    f.arco(u, 0, w + 0.45, alto, 0.05, cornice);
    f.arco(u, 0, w, alto, 0.09, rgb('#5a4636'));
  }
  f.tondo(m, 9.6, 2.7, 0.05, cornice); f.tondo(m, 9.6, 2.25, 0.08, vetro); f.tondo(m, 9.6, 0.55, 0.14, cornice);
  for (let k = 0; k < 12; k++) {
    const t = k / 12 * Math.PI * 2;
    M.plain.quad(f.at(m, 9.6, 0.11), f.at(m + Math.cos(t - 0.03) * 2.25, 9.6 + Math.sin(t - 0.03) * 2.25, 0.11),
      f.at(m + Math.cos(t + 0.03) * 2.25, 9.6 + Math.sin(t + 0.03) * 2.25, 0.11), f.at(m, 9.6, 0.11), cornice);
  }
  for (let k = -8; k <= 8; k++) { const d = k * 0.72, h = ALTO + (1 - Math.abs(d) / N) * (COLMO - ALTO); f.arco(m + d, h - 0.9, 0.2, 0.25, 0.06, rgb('#bdb7a8')); }
  const spiovente = (g, a, ha, b, hb) => M.stone.quad(g.at(a, ha, 0.3), g.at(b, hb, 0.3), g.at(b, hb + 0.35, 0.3), g.at(a, ha + 0.35, 0.3), cornice);
  spiovente(f, m - N, ALTO, m, COLMO); spiovente(f, m, COLMO, m + N, ALTO);
  spiovente(f, 0, BASSO, m - N, 10.3); spiovente(f, m + N, 10.3, 2 * W, BASSO);
  const cima = V(-0.1, 0);
  box(M.plain, cima[0], y0 + COLMO + 0.3, cima[1], 0.16, 1.7, 0.16, scuro);
  box(M.plain, cima[0], y0 + COLMO + 1.3, cima[1], 0.16, 0.16, 0.9, scuro, Math.atan2(e[1], e[0]));

  // navatelle cieche e navata alta con le quattro lunette
  for (const side of [-1, 1]) {
    const g = parete(M, V(side > 0 ? 0 : L, side * W), V(side > 0 ? L : 0, side * W), y0);
    g.quad(M.plain, 0, L, -1, BASSO, 0, bianco);
    g.quad(M.plain, 0, L, -1, 0.9, 0.1, rgb('#aaa59a'));
    archetti(g, 0, L, BASSO);
    for (const u of [0.45, L / 2, L - 0.45]) g.quad(M.plain, u - 0.09, u + 0.09, 0, BASSO, 0.15, rgb('#77706a'));   // i pluviali
    const h = parete(M, V(side > 0 ? 0 : L, side * N), V(side > 0 ? L : 0, side * N), y0);
    h.quad(M.plain, 0, L, BASSO, ALTO, 0, bianco);
    archetti(h, 0, L, ALTO);
    for (let k = 0; k < 4; k++) {
      const u = side > 0 ? 2.8 + k * 4.2 : L - 2.8 - k * 4.2;
      for (const [r, c, off] of [[1.55, cornice, 0.05], [1.3, vetro, 0.09]]) for (let j = 0; j < 10; j++) {
        const a = j / 10 * Math.PI, b = (j + 1) / 10 * Math.PI;
        M.plain.tri(h.at(u, 10.9, off), h.at(u + Math.cos(a) * r, 10.9 + Math.sin(a) * r, off), h.at(u + Math.cos(b) * r, 10.9 + Math.sin(b) * r, off), c);
      }
    }
    falda(P(0.2, side * (W + 0.4), BASSO), P(L, side * (W + 0.4), BASSO), P(L, side * N, 10.4), P(0.2, side * N, 10.4));
    M.plain.tri(P(0, side * W, BASSO), P(0, side * N, BASSO), P(0, side * N, 10.4), bianco);
    falda(P(0.2, side * (N + 0.4), ALTO), P(L, side * (N + 0.4), ALTO), P(L, 0, COLMO), P(0.2, 0, COLMO));
    // il braccio del transetto, col timpano e l'oculo
    const T0 = 17.5, T1 = 27.5, TV = 12.2, TH = 12.6;
    const t = parete(M, V(side > 0 ? T0 : T1, side * TV), V(side > 0 ? T1 : T0, side * TV), y0), l = T1 - T0;
    t.quad(M.plain, 0, l, -1, TH, 0, bianco);
    M.plain.tri(t.at(0, TH), t.at(l, TH), t.at(l / 2, TH + 2.6), bianco);
    lesena(t, 0.45, TH); lesena(t, l - 0.45, TH);
    spiovente(t, 0, TH, l / 2, TH + 2.6); spiovente(t, l / 2, TH + 2.6, l, TH);
    t.tondo(l / 2, 10.2, 1.25, 0.05, cornice); t.tondo(l / 2, 10.2, 0.95, 0.09, vetro);
    t.tondo(l / 2, 4.4, 0.6, 0.05, cornice); t.tondo(l / 2, 4.4, 0.42, 0.09, scuro);
    archetti(t, 0.9, l - 0.9, 7.4);
    for (const u of [T0, T1]) {
      const fianco = parete(M, V(u, side * (u === T0 ? (side > 0 ? N : TV) : (side > 0 ? TV : N))), V(u, side * (u === T0 ? (side > 0 ? TV : N) : (side > 0 ? N : TV))), y0);
      fianco.quad(M.plain, 0, fianco.len, 8.4, TH, 0, bianco);
      M.plain.quad(P(u, side * W, -1), P(u, side * TV, -1), P(u, side * TV, TH), P(u, side * W, TH), bianco);
      M.plain.quad(P(u, side * W, TH), P(u, side * TV, TH), P(u, side * TV, -1), P(u, side * W, -1), bianco);
    }
    falda(P(T0, side * N, TH), P(T0, side * (TV + 0.3), TH), P((T0 + T1) / 2, side * (TV + 0.3), TH + 2.6), P((T0 + T1) / 2, side * N, TH + 2.6));
    falda(P(T1, side * (TV + 0.3), TH), P(T1, side * N, TH), P((T0 + T1) / 2, side * N, TH + 2.6), P((T0 + T1) / 2, side * (TV + 0.3), TH + 2.6));
  }
  // il fondo con l'abside
  const t = parete(M, V(L, W), V(L, -W), y0);
  t.quad(M.plain, 0, 2 * W, -1, BASSO, 0, bianco);
  t.quad(M.plain, W - N, W + N, BASSO, ALTO, 0, bianco);
  M.plain.tri(t.at(W - N, ALTO), t.at(W + N, ALTO), t.at(W, COLMO), bianco);
  for (let k = 0; k < 6; k++) {
    const a = -Math.PI / 2 + k / 6 * Math.PI, b = -Math.PI / 2 + (k + 1) / 6 * Math.PI, R = 5;
    const p = V(L + Math.cos(a) * R, Math.sin(a) * R), q = V(L + Math.cos(b) * R, Math.sin(b) * R), g = parete(M, q, p, y0);
    g.quad(M.plain, 0, g.len, -1, 9.5, 0, bianco);
    archetti(g, 0, g.len, 9.5);
    g.arco(g.len / 2, 4.5, 0.55, 2, 0.05, vetro);
    falda([p[0], y0 + 9.5, p[1]], [q[0], y0 + 9.5, q[1]], P(L, 0, 12.5), P(L, 0, 12.5));
    muro(city, ...p, ...q);
  }

  // la cupola: tamburo a otto lati, ognuno col finestrone e il timpano tondo, calotta di rame e lanterna
  const [cx, cz] = V(22.5, 0), R = 6.3, ap = R * Math.cos(Math.PI / 8), lato = R * Math.sin(Math.PI / 8);
  const otto = (r, k) => [cx + Math.cos(k / 8 * Math.PI * 2) * r, cz + Math.sin(k / 8 * Math.PI * 2) * r];
  lathe(M.plain, cx, cz, y0 + 13, [[R, 0], [R, 7]], bianco, 8);
  for (let k = 0; k < 8; k++) {
    const a = (k + 0.5) / 8 * Math.PI * 2, c = [cx + Math.cos(a) * (ap + 0.06), cz + Math.sin(a) * (ap + 0.06)];
    const tx = -Math.sin(a) * lato, tz = Math.cos(a) * lato;
    const g = parete(M, [c[0] + tx, c[1] + tz], [c[0] - tx, c[1] - tz], y0), l = g.len / 2;
    g.arco(l, 16.3, 1.15, 2.2, 0.02, cornice);
    g.arco(l, 16.45, 0.9, 2.05, 0.06, vetro);
    g.quad(M.plain, l - 0.06, l + 0.06, 16.45, 19.4, 0.08, cornice);
    for (let j = 0; j < 10; j++) {                          // il timpano ad arco sopra la cornice
      const p = j / 10 * Math.PI, q = (j + 1) / 10 * Math.PI;
      M.plain.tri(g.at(l, 20, 0.05), g.at(l + Math.cos(p) * l, 20 + Math.sin(p) * 1.7, 0.05), g.at(l + Math.cos(q) * l, 20 + Math.sin(q) * 1.7, 0.05), bianco);
      M.stone.quad(g.at(l + Math.cos(p) * l, 20 + Math.sin(p) * 1.7, 0.2), g.at(l + Math.cos(q) * l, 20 + Math.sin(q) * 1.7, 0.2),
        g.at(l + Math.cos(q) * l, 20.3 + Math.sin(q) * 1.7, 0.2), g.at(l + Math.cos(p) * l, 20.3 + Math.sin(p) * 1.7, 0.2), cornice);
    }
    const p = otto(R + 0.05, k);
    box(M.stone, p[0], y0 + 13, p[1], 0.5, 7.4, 0.5, cornice, a);
  }
  const profilo = [[6.2, 20.2], [5.95, 22], [5.1, 23.8], [3.6, 25.3], [1.9, 26.1]];
  lathe(M.plain, cx, cz, y0, profilo, rgb(RAME), 16);
  for (let k = 0; k < 8; k++) for (let i = 0; i + 1 < profilo.length; i++) {
    const [ra, ha] = profilo[i], [rb, hb] = profilo[i + 1], d = 0.035;
    const at = (r, h, t) => [cx + Math.cos(t) * (r + 0.08), y0 + h + 0.05, cz + Math.sin(t) * (r + 0.08)], t = k / 8 * Math.PI * 2;
    M.plain.quad(at(ra, ha, t - d), at(ra, ha, t + d), at(rb, hb, t + d), at(rb, hb, t - d), rgb(COSTOLA));
    M.plain.quad(at(rb, hb, t - d), at(rb, hb, t + d), at(ra, ha, t + d), at(ra, ha, t - d), rgb(COSTOLA));
  }
  lathe(M.plain, cx, cz, y0 + 26, [[2, 0], [2, 0.4], [1.6, 0.4], [1.6, 3], [2, 3.3]], bianco, 8);
  for (let k = 0; k < 8; k++) {
    const a = (k + 0.5) / 8 * Math.PI * 2;
    box(M.plain, cx + Math.cos(a) * 1.49, y0 + 26.8, cz + Math.sin(a) * 1.49, 0.55, 1.7, 0.08, vetro, a + Math.PI / 2);
  }
  lathe(M.plain, cx, cz, y0 + 29.3, [[1.85, 0], [1.5, 0.8], [0.8, 1.4], [0.15, 1.8], [0.25, 2.1], [0.05, 2.4]], rgb(RAME), 8);
  box(M.plain, cx, y0 + 31.6, cz, 0.14, 1.5, 0.14, scuro);
  box(M.plain, cx, y0 + 32.5, cz, 0.14, 0.14, 0.8, scuro, Math.atan2(e[1], e[0]));

  for (const [a, b] of [[V(0, -W), V(0, W)], [V(0, W), V(L, W)], [V(L, -W), V(0, -W)]]) muro(city, ...a, ...b);
}

// il campanile: fusto chiaro coi cantonali scuri, orologio, cella a due archi per lato,
// balaustra, tamburo a otto lati e cupolino di rame
function campanile(city, M) {
  const x = 2174, z = -2732, y = city.height(x, z), giro = Math.atan2(-0.597, 0.802);
  const chiaro = rgb(FUSTO), scura = rgb(CANTONALE), pietra = rgb(PIETRA), scuro = rgb(SCURO), c = Math.cos(giro), t = Math.sin(giro);
  const lati = [[c, t], [-c, -t], [-t, c], [t, -c]];
  const su = (nx, nz, r, d) => [x + nx * r - nz * d, z + nz * r + nx * d];
  box(M.plain, x, y - 1, z, 5.6, 32, 5.6, chiaro, giro);
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) box(M.stone, x + (a * c - b * t) * 2.6, y - 1, z + (a * t + b * c) * 2.6, 1, 32, 1, scura, giro);
  lati.forEach(([nx, nz], i) => {
    const gira = Math.atan2(nx, -nz);
    for (const h of [7, 14, 21]) { const p = su(nx, nz, 2.83, 0); box(M.plain, p[0], y + h, p[1], 0.5, 1.1, 0.06, scuro, gira); }
    const q = su(nx, nz, 2.86, 0);
    if (i === 1) {                                          // l'orologio guarda dalla parte della facciata
      lathe(M.plain, q[0], q[1], y + 26.1, [[0.05, 0], [1.1, 0.35], [1.35, 1.2], [1.1, 2.05], [0.05, 2.4]], pietra, 16);
      const r = su(nx, nz, 4.24, 0);
      box(M.plain, r[0], y + 27.3, r[1], 0.12, 0.85, 0.05, scuro, gira);
      box(M.plain, r[0], y + 27.3, r[1], 0.65, 0.12, 0.05, scuro, gira);
    }
  });
  box(M.stone, x, y + 31, z, 6.8, 0.8, 6.8, pietra, giro);
  box(M.plain, x, y + 31.8, z, 5.5, 6.4, 5.5, chiaro, giro);
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) box(M.stone, x + (a * c - b * t) * 2.55, y + 31.8, z + (a * t + b * c) * 2.55, 0.8, 6.4, 0.8, pietra, giro);
  for (const [nx, nz] of lati) {
    const g = parete(M, su(nx, nz, 2.8, 2.75), su(nx, nz, 2.8, -2.75), y);
    const h = parete(M, su(nx, nz, 2.8, -2.75), su(nx, nz, 2.8, 2.75), y);
    const fuori = (g.at(0, 0, 1)[0] - g.at(0, 0, 0)[0]) * nx + (g.at(0, 0, 1)[2] - g.at(0, 0, 0)[2]) * nz > 0 ? g : h;
    for (const u of [1.65, 3.85]) { fuori.arco(u, 32.8, 0.85, 3.2, 0.02, pietra); fuori.arco(u, 32.8, 0.65, 3.15, 0.05, scuro); }
    for (let d = -2.8; d <= 2.8; d += 0.56) { const p = su(nx, nz, 3.35, d); box(M.plain, p[0], y + 39, p[1], 0.18, 0.9, 0.18, pietra, giro); }
    const p = su(nx, nz, 3.35, 0);
    box(M.stone, p[0], y + 39.9, p[1], 0.3, 0.22, 7, pietra, Math.atan2(nz, nx));
  }
  box(M.stone, x, y + 38.2, z, 7.2, 0.8, 7.2, pietra, giro);
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) lathe(M.stone, x + (a * c - b * t) * 3.35, z + (a * t + b * c) * 3.35, y + 39, [[0.3, 0], [0.3, 1.2], [0.45, 1.45], [0.05, 2]], pietra, 6);
  lathe(M.plain, x, z, y + 39, [[2.3, 0], [2.3, 4.2], [2.65, 4.5]], pietra, 8);
  for (let k = 0; k < 8; k++) {
    const a = (k + 0.5) / 8 * Math.PI * 2;
    box(M.plain, x + Math.cos(a) * 2.15, y + 40.2, z + Math.sin(a) * 2.15, 0.7, 2.4, 0.08, scuro, a + Math.PI / 2);
  }
  lathe(M.plain, x, z, y + 43.5, [[2.55, 0], [2.4, 0.9], [1.7, 2], [0.7, 2.7], [0.2, 3.2], [0.38, 3.6], [0.05, 4]], rgb(RAME), 8);
  box(M.plain, x, y + 47.4, z, 0.14, 1.8, 0.14, scuro);
  box(M.plain, x, y + 48.5, z, 0.14, 0.14, 0.9, scuro, giro);
}

// il convento e le case dei pellegrini: muri bianchi con le finestre e tetti di coppi a due falde.
// Le ali sono date nel riferimento della chiesa: gli angoli, con il colmo dal lato 0-3 al lato 1-2
const ALI = [
  [[30, -31], [30, -7], [45, -7], [45, -31]], [[45, -18], [104, -18], [104, -4], [45, -4]], [[71, -28], [86, -27], [86, -18], [71, -18]],
  [[93, -12], [93, 7], [106, 7], [105, -12]], [[32, 5], [22, 34], [46, 35], [47, 5]], [[40, -4], [40, 6], [53, 6], [53, -4]],
  [[46, 22], [76, 31], [64, 42], [46, 35]], [[62, 33], [49, 74], [67, 76], [76, 31]],
];

function convento(city, M) {
  const i = city.buildings.findIndex(b => b.own === 'convento');
  if (i < 0) return;
  const o = [2150.85, -2732.45], e = [0.802, -0.597], s = [0.597, 0.802];
  const V = (u, v) => [o[0] + e[0] * u + s[0] * v, o[1] + e[1] * u + s[1] * v];
  const ring = city.buildings[i].rings[0], pts = [];
  for (let k = 0; k < ring.length; k += 2) pts.push([ring[k], ring[k + 1]]);
  const area = pts.reduce((a, p, k) => { const q = pts[(k + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
  const y = city.height(...V(60, -10)), H = 7.6, bianco = rgb(BIANCO), scuro = rgb('#55463a'), tetto = rgb(TETTO);
  pts.forEach((p, k) => {
    const q = pts[(k + 1) % pts.length], [a, b] = area > 0 ? [q, p] : [p, q], g = parete(M, a, b, y);
    if (g.len < 0.4) return;
    g.quad(M.plain, 0, g.len, -1, H, 0, bianco);
    g.quad(M.plain, 0, g.len, H - 0.2, H, 0.15, rgb(PIETRA));
    const n = Math.floor(g.len / 3);
    for (let j = 0; j < n; j++) {
      const u = (j + 0.5) * g.len / n;
      for (const h of [1.1, 4.3]) { g.quad(M.plain, u - 0.5, u + 0.5, h, h + 1.6, 0.04, scuro); g.quad(M.plain, u - 0.85, u - 0.52, h, h + 1.6, 0.05, rgb('#5d6b4c')); g.quad(M.plain, u + 0.52, u + 0.85, h, h + 1.6, 0.05, rgb('#5d6b4c')); }
    }
    muro(city, ...p, ...q);
  });
  const shape = pts.map(p => new THREE.Vector2(...p));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(shape, [])) {
    const P = j => [pts[j][0], y + H, pts[j][1]];
    M.plain.tri(P(a), P(b), P(c), rgb('#96503a')); M.plain.tri(P(c), P(b), P(a), rgb('#96503a'));
  }
  ALI.forEach((ala, n) => {
    const q = ala.map(p => V(...p)), P = (p, h) => [p[0], y + h, p[1]];
    const mezzo = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], larga = Math.hypot(q[0][0] - q[3][0], q[0][1] - q[3][1]);
    // il colmo corre sempre per il lato lungo
    const lungo = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) >= larga;
    const [a, b, c, d] = lungo ? q : [q[1], q[2], q[3], q[0]];
    const su = H + Math.min(2.8, Math.hypot(a[0] - d[0], a[1] - d[1]) * 0.19) + n * 0.03;
    const r0 = mezzo(a, d), r1 = mezzo(b, c), falda = (p0, p1, p2, p3) => {
      M.tiles.quad(p0, p1, p2, p3, tetto, [0, 0, 8, 0, 8, 3, 0, 3]);
      M.tiles.quad(p3, p2, p1, p0, tetto, [0, 3, 8, 3, 8, 0, 0, 0]);
    };
    falda(P(a, H), P(b, H), P(r1, su), P(r0, su));
    falda(P(c, H), P(d, H), P(r0, su), P(r1, su));
    for (const [p, t, m] of [[a, r0, d], [b, r1, c]]) { M.plain.tri(P(p, H), P(t, su), P(m, H), bianco); M.plain.tri(P(m, H), P(t, su), P(p, H), bianco); }
  });
}

// i cipressi attorno al campanile e la scogliera di pietre lungo tutta la riva
function verde(city, M) {
  const o = [2150.85, -2732.45], e = [0.802, -0.597], s = [0.597, 0.802];
  for (const [u, v, h] of [[6, 17, 13], [9, 20, 15], [13, 19, 11], [3, -17, 10]]) {
    const x = o[0] + e[0] * u + s[0] * v, z = o[1] + e[1] * u + s[1] * v;
    lathe(M.plain, x, z, city.height(x, z), [[0.25, 0], [0.3, 1], [1.25, 2.6], [1.05, h * 0.6], [0.05, h]], rgb('#2f4a34'), 8);
  }
  const riva = city.areas.find(a => a.kind === 'green' && a.box[0] < 2130 && a.box[2] > 2250 && a.box[1] < -2800 && a.box[3] > -2700)?.rings[0];
  if (!riva) return;
  const n = riva.length / 2;
  let area = 0;
  for (let k = 0; k < n; k++) area += riva[2 * k] * riva[2 * ((k + 1) % n) + 1] - riva[2 * ((k + 1) % n)] * riva[2 * k + 1];
  for (let k = 0; k < n; k++) {
    const ax = riva[2 * k], az = riva[2 * k + 1], bx = riva[2 * ((k + 1) % n)], bz = riva[2 * ((k + 1) % n) + 1];
    const len = Math.hypot(bx - ax, bz - az), passi = Math.ceil(len / 1.3);
    for (let j = 0; j < passi; j++) {
      const t = (j + 0.5) / passi, caso = Math.abs(Math.sin(k * 91.7 + j * 12.9)), verso = area > 0 ? 1 : -1;
      const x = ax + (bx - ax) * t + (bz - az) / len * verso * (caso - 0.3), z = az + (bz - az) * t - (bx - ax) / len * verso * (caso - 0.3);
      if (suPontile(x, z)) continue;
      const tono = 0.4 + 0.2 * Math.abs(Math.sin(k * 7.3 + j * 3.1));
      box(M.stone, x, -0.9, z, 1 + caso * 0.6, 0.6 + caso * 0.5, 0.9 + caso * 0.5, new THREE.Color(tono, tono * 0.96, tono * 0.88), caso * 6);
    }
  }
}

function pontile(city, M) {
  const legno = rgb(LEGNO), scuro = rgb('#4d3f30');
  for (let i = 0; i + 1 < PONTILE.length; i++) {
    const [a, b] = [PONTILE[i], PONTILE[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, nx = -dz * LARGO / 2, nz = dx * LARGO / 2;
    for (let u = 0; u < len; u += 0.6) {
      const p = [a[0] + dx * u, a[1] + dz * u], q = [a[0] + dx * Math.min(len, u + 0.55), a[1] + dz * Math.min(len, u + 0.55)];
      M.plain.quad([p[0] - nx, PIANO, p[1] - nz], [p[0] + nx, PIANO, p[1] + nz], [q[0] + nx, PIANO, q[1] + nz], [q[0] - nx, PIANO, q[1] - nz], legno);
      M.plain.quad([q[0] - nx, PIANO, q[1] - nz], [q[0] + nx, PIANO, q[1] + nz], [p[0] + nx, PIANO, p[1] + nz], [p[0] - nx, PIANO, p[1] - nz], legno);
    }
    for (let u = 1; u < len; u += 4) for (const k of [-1, 1]) {
      lathe(M.plain, a[0] + dx * u + nx * k, a[1] + dz * u + nz * k, -1.4, [[0.18, 0], [0.18, 2.7], [0.05, 2.8]], scuro, 6);
    }
  }
}

export function barbana(city, M) {
  if (nome(city, 'Campanile di Barbana') === undefined) return;
  santuario(city, M);
  campanile(city, M);
  convento(city, M);
  verde(city, M);
  pontile(city, M);
}
