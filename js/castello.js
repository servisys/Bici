// Il Castello di Udine verso il piazzale (facciata nord con lo scalone e il portico), il piazzale
// e la torretta in mattoni sul fianco del colle. Forme dalle foto, altezze dal rilievo LiDAR.
import * as THREE from '../vendor/three.module.min.js';
import { box, lathe, roof, oriented, rgb } from './geom.js';

const INTONACO = rgb('#f4f2ea'), GRIGIO = rgb('#a9a69d'), CHIARO = rgb('#cfccc2'), BUGNA = rgb('#9d9b94'),
  VETRO = rgb('#28313a'), SCURO = rgb('#2b2723'), LEGNO = rgb('#6b4226'), FERRO = rgb('#1d1e20'),
  PIETRA = rgb('#ddd8ca'), ROSSO = rgb('#8e3b34'), MATTONE = rgb('#8a4a38');

// la facciata sul piazzale, da sinistra (nord-est) a destra guardandola
const A = [71.1, -176.2], B = [10.7, -138.6];
export const LUNGA = Math.hypot(B[0] - A[0], B[1] - A[1]);
const U = [(B[0] - A[0]) / LUNGA, (B[1] - A[1]) / LUNGA], N = [U[1], -U[0]];
const FUORI = (N[0] * (A[0] - 48) + N[1] * (A[1] + 146)) < 0 ? [-N[0], -N[1]] : N;
// punto davanti alla facciata: s metri da sinistra, o metri verso il prato
export const davanti = (s, o) => [A[0] + U[0] * s + FUORI[0] * o, A[1] + U[1] * s + FUORI[1] * o];
const TURN = Math.atan2(U[1], U[0]), MEZZO = 35.3;

export function facciataNord(city, M) {
  const y0 = city.height(...davanti(MEZZO, 6)), lo = y0 - 6.5;
  const P = (s, h, o = 0) => { const [x, z] = davanti(s, o); return [x, y0 + h, z]; };
  // rettangolo girato verso il prato
  const rect = (mesh, s0, s1, h0, h1, o, color) => mesh.quad(P(s0, h0, o), P(s1, h0, o), P(s1, h1, o), P(s0, h1, o), color);
  const cubo = (mesh, s, h, o, w, alt, sp, color) => { const [x, z] = davanti(s, o); box(mesh, x, y0 + h, z, w, alt, sp, color, TURN); };
  const muro = (s0, s1, o0, o1, extra) => { const q = [...davanti(s0, o0), ...davanti(s1, o1)]; city.walls.add(...q, Object.assign(q, extra)); };
  const ovale = (s, h, rx, ry, o, color) => {
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, b = (k + 1) / 16 * Math.PI * 2;
      M.plain.tri(P(s, h, o), P(s + Math.cos(a) * rx, h + Math.sin(a) * ry, o), P(s + Math.cos(b) * rx, h + Math.sin(b) * ry, o), color);
    }
  };
  const finestra = (s, h, w, alt, o = 0.03) => {
    rect(M.plain, s - w / 2 - 0.18, s + w / 2 + 0.18, h - 0.18, h + alt + 0.18, o, GRIGIO);
    rect(M.plain, s - w / 2, s + w / 2, h, h + alt, o + 0.02, VETRO);
  };
  const grata = (s, h, w, alt, o) => {
    for (let t = -w / 2 + 0.22; t < w / 2; t += 0.3) cubo(M.plain, s + t, h, o, 0.04, alt, 0.04, FERRO);
    for (let t = 0.4; t < alt; t += 0.55) cubo(M.plain, s, h + t, o, w, 0.04, 0.04, FERRO);
  };

  // piano terra: pieno agli estremi, portico vuoto con un arco grande e tre piccoli per ala
  const TERRA = 8.85, FONDO = -4.2, IMPOSTA = 4.6;
  const ARCHI = [[9.9, 16, 7.6], [17.8, 20.6, 6], [21.05, 23.75, 6], [24.15, 26.8, 6]];
  const tutti = [...ARCHI, ...ARCHI.map(([a, b, h]) => [2 * MEZZO - b, 2 * MEZZO - a, h])].sort((a, b) => a[0] - b[0]);
  const pieni = [[0, tutti[0][0]], [tutti[3][1], tutti[4][0]], [tutti[7][1], LUNGA]];
  for (const [a, b] of pieni) {
    M.plaster.quad(P(a, lo - y0), P(b, lo - y0), P(b, TERRA), P(a, TERRA), INTONACO);
    muro(a, b, 0, 0);
  }
  tutti.forEach(([a, b, alto], i) => {
    const c = (a + b) / 2, r = (b - a) / 2, freccia = alto - IMPOSTA;
    const Y = s => IMPOSTA + freccia * Math.sqrt(Math.max(0, 1 - ((s - c) / r) ** 2));
    for (let k = 0; k < 10; k++) {
      const s = a + (b - a) * k / 10, t = a + (b - a) * (k + 1) / 10;
      M.plaster.quad(P(s, Y(s)), P(t, Y(t)), P(t, TERRA), P(s, TERRA), INTONACO);
      M.plain.quad(P(s, Y(s), 0.05), P(t, Y(t), 0.05), P(t, Y(t) + 0.3, 0.05), P(s, Y(s) + 0.3, 0.05), GRIGIO);      // ghiera
      M.plain.quad(P(s, Y(s), 0), P(t, Y(t), 0), P(t, Y(t), -0.8), P(s, Y(s), -0.8), CHIARO);                      // intradosso
    }
    const prossimo = tutti[i + 1];
    if (prossimo && prossimo[0] - b < 1) {       // fra due archi piccoli: colonna in pietra
      const m = (b + prossimo[0]) / 2, [x, z] = davanti(m, -0.35);
      lathe(M.plain, x, z, y0, [[0.34, 0], [0.34, 0.5], [0.22, 0.65], [0.19, 3.9], [0.3, 4.15], [0.34, 4.6]], PIETRA, 10);
      M.plaster.quad(P(b, IMPOSTA), P(prossimo[0], IMPOSTA), P(prossimo[0], TERRA), P(b, TERRA), INTONACO);
      muro(m - 0.3, m + 0.3, -0.3, -0.3);
    } else if (prossimo && prossimo[0] - b < 5) {      // pilastro pieno fra l'arco grande e i piccoli
      M.plaster.quad(P(b, 0), P(prossimo[0], 0), P(prossimo[0], TERRA), P(b, TERRA), INTONACO);
      muro(b, prossimo[0], 0, 0);
    }
  });
  // lo zoccolo sotto la soglia, dove il terreno scende
  M.stone.quad(P(0, lo - y0), P(LUNGA, lo - y0), P(LUNGA, 0.02), P(0, 0.02), BUGNA);
  // portico: fondo, soffitto, pavimento, finestre con grata e testate
  for (const [s0, s1] of [[tutti[0][0], tutti[3][1]], [tutti[4][0], tutti[7][1]]]) {
    rect(M.stone, s0, s1, 0, TERRA, FONDO, rgb('#cdbfa8'));
    M.plain.quad(P(s0, 7.9, 0), P(s1, 7.9, 0), P(s1, 7.9, FONDO), P(s0, 7.9, FONDO), rgb('#b9a98f'));
    for (const s of [s0, s1]) {
      M.plaster.quad(P(s, 0, 0), P(s, 0, FONDO), P(s, 7.9, FONDO), P(s, 7.9, 0), INTONACO);
      muro(s, s, 0, FONDO);
    }
    muro(s0, s1, FONDO, FONDO);
    for (let s = s0 + 2.4; s < s1 - 1; s += 4.4) {
      finestra(s, 2, 1.5, 2.2, FONDO + 0.03);
      grata(s, 2, 1.5, 2.2, FONDO + 0.1);
    }
    for (let s = s0 + 7; s < s1; s += 0.35) cubo(M.plain, s, 0, -0.35, 0.05, 1.05, 0.05, FERRO);      // ringhiera fra le colonne
    cubo(M.plain, (s0 + 7 + s1) / 2, 1.05, -0.35, s1 - s0 - 7, 0.07, 0.07, FERRO);
    muro(s0 + 6.9, s1, -0.35, -0.35);
  }
  rect(M.plain, 6.5, 7.8, 0, 2.9, 0.04, GRIGIO);
  rect(M.plain, 6.7, 7.6, 0, 2.7, 0.06, LEGNO);

  // i tre piani sopra, fasce marcapiano, lesene e cornicione
  M.plaster.quad(P(0, TERRA), P(LUNGA, TERRA), P(LUNGA, 21.4), P(0, 21.4), INTONACO);
  for (const [h, sp] of [[TERRA - 0.1, 0.35], [14, 0.2], [16.6, 0.14], [20.9, 0.5]]) cubo(M.plain, LUNGA / 2, h, 0.12, LUNGA, sp, 0.25, GRIGIO);
  for (const s of [0.5, LUNGA - 0.5]) cubo(M.stone, s, 0, 0.1, 0.9, 21.2, 0.2, GRIGIO);
  for (const s of [8.4, LUNGA - 8.4]) cubo(M.plain, s, 0, 0.08, 0.12, 21, 0.1, rgb('#6e6c66'));
  const ALA = [2.6, 7.4, 10.7, 14.7, 19.1, 25.4];
  for (const s of ALA) for (const x of [s, 2 * MEZZO - s])
    for (const [h, alt] of [[9.9, 2], [14.5, 1.5], [17.6, 1.5]]) finestra(x, h, 1.1, alt);

  // corpo centrale, di poco sporgente
  const SP = 0.45;
  M.plaster.quad(P(MEZZO - 8.3, TERRA, SP), P(MEZZO + 8.3, TERRA, SP), P(MEZZO + 8.3, 21.4, SP), P(MEZZO - 8.3, 21.4, SP), INTONACO);
  M.plaster.quad(P(MEZZO - 8.3, lo - y0, SP), P(MEZZO + 8.3, lo - y0, SP), P(MEZZO + 8.3, TERRA, SP), P(MEZZO - 8.3, TERRA, SP), INTONACO);
  for (const s of [-8.3, 8.3]) {
    M.plaster.quad(P(MEZZO + s, lo - y0, 0), P(MEZZO + s, lo - y0, SP), P(MEZZO + s, 21.4, SP), P(MEZZO + s, 21.4, 0), INTONACO);
    cubo(M.stone, MEZZO + s * 0.95, 0, SP + 0.06, 1, 21.2, 0.2, GRIGIO);
  }
  for (const h of [TERRA - 0.1, 16.6, 20.9]) cubo(M.plain, MEZZO, h, SP + 0.14, 16.8, 0.3, 0.25, GRIGIO);
  muro(MEZZO - 8.3, MEZZO + 8.3, SP, SP);
  for (const s of [-5, 5]) {
    ovale(MEZZO + s, 17.9, 1.3, 0.95, SP + 0.03, GRIGIO);
    ovale(MEZZO + s, 17.9, 1.02, 0.72, SP + 0.05, VETRO);
    ovale(MEZZO + s, 15.1, 1.05, 0.45, SP + 0.03, GRIGIO);
    ovale(MEZZO + s, 15.1, 0.82, 0.28, SP + 0.05, VETRO);
    finestra(MEZZO + s, 9.8, 1.8, 3.3, SP + 0.03);
    grata(MEZZO + s, 9.8, 1.8, 3.3, SP + 0.12);
    cubo(M.plain, MEZZO + s, 13.4, SP + 0.1, 2.6, 0.22, 0.2, GRIGIO);
    ovale(MEZZO + s * 1.45, 12.8, 0.45, 0.65, SP + 0.04, CHIARO);       // scudetti
  }
  finestra(MEZZO, 17.2, 2.4, 1.4, SP + 0.03);
  rect(M.stone, MEZZO - 1.6, MEZZO + 1.6, 8.9, 13.2, SP + 0.04, CHIARO);
  rect(M.plain, MEZZO - 1.05, MEZZO + 1.05, 8.9, 12.6, SP + 0.06, LEGNO);
  cubo(M.stone, MEZZO, 13.2, SP + 0.16, 3.7, 0.3, 0.32, CHIARO);
  ovale(MEZZO, 14.9, 0.7, 0.9, SP + 0.05, CHIARO);                      // stemma
  ovale(MEZZO, 14.9, 0.4, 0.55, SP + 0.07, GRIGIO);

  scalone(city, M, P, cubo, muro, rect, y0, SP);
  torreBianca(M, y0);
  return y0;
}

// Scalone in bugnato: gradini a semicerchio, due rampe che escono verso i lati e due che tornano
// al portone, con l'arco sotto il pianerottolo
function scalone(city, M, P, cubo, muro, rect, y0, SP) {
  const H1 = 1.9, H2 = 5.45, H3 = 8.9, AV = 5, IN = 2.7;
  const balaustra = (s0, h0, s1, h1, o) => {
    const n = Math.max(2, Math.round(Math.abs(s1 - s0) / 0.42));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      cubo(M.plain, s0 + (s1 - s0) * t, h0 + (h1 - h0) * t, o, 0.14, 0.9, 0.14, PIETRA);
    }
    for (const [dy, sp] of [[0.9, 0.16]]) {
      M.plain.quad(P(s0, h0 + dy, o + 0.14), P(s1, h1 + dy, o + 0.14), P(s1, h1 + dy + sp, o + 0.14), P(s0, h0 + dy + sp, o + 0.14), PIETRA);
      M.plain.quad(P(s0, h0 + dy + sp, o - 0.14), P(s1, h1 + dy + sp, o - 0.14), P(s1, h1 + dy + sp, o + 0.14), P(s0, h0 + dy + sp, o + 0.14), PIETRA);
    }
  };
  // rampa di gradini pieni da s0 (quota h0) a s1 (quota h1), fra le profondità o0 e o1
  const rampa = (s0, h0, s1, h1, o0, o1) => {
    const n = Math.round((h1 - h0) / 0.17), w = (s1 - s0) / n;
    for (let k = 0; k < n; k++) cubo(M.stone, s0 + w * (k + 0.5), -0.2, (o0 + o1) / 2, Math.abs(w) + 0.02, h0 + (h1 - h0) * (k + 1) / n + 0.2, o1 - o0, BUGNA);
    balaustra(s0, h0 + 0.1, s1, h1, o1 - 0.16);
  };
  for (const d of [-1, 1]) {
    const s = x => MEZZO + d * x;
    rampa(s(1.7), H1, s(7.2), H2, IN, AV);                                  // verso il lato
    cubo(M.stone, s(8), -0.2, (SP + AV) / 2, 1.6, H2 + 0.2, AV - SP, BUGNA);      // pianerottolo di lato
    balaustra(s(7.2), H2, s(8.75), H2, AV - 0.16);
    rampa(s(7.2), H2, s(1.9), H3, SP, IN);                                  // ritorno al portone
    muro(s(8.8), s(8.8), SP, AV);
    muro(s(8.8), s(1.7), AV, AV);
  }
  cubo(M.stone, MEZZO, -0.2, (SP + AV) / 2, 3.5, H1 + 0.2, AV - SP, BUGNA);        // ripiano basso
  // muro con l'arco sotto il pianerottolo alto
  rect(M.stone, MEZZO - 2, MEZZO + 2, H1, H3 - 0.4, IN - 0.02, BUGNA);
  rect(M.plain, MEZZO - 1.25, MEZZO + 1.25, H1, 5, IN + 0.01, SCURO);
  for (let k = 0; k < 10; k++) {
    const a = k / 10 * Math.PI, b = (k + 1) / 10 * Math.PI;
    M.plain.tri(P(MEZZO, 5, IN + 0.01), P(MEZZO + Math.cos(a) * 1.25, 5 + Math.sin(a) * 1.25, IN + 0.01), P(MEZZO + Math.cos(b) * 1.25, 5 + Math.sin(b) * 1.25, IN + 0.01), SCURO);
  }
  cubo(M.stone, MEZZO, H3 - 0.4, (SP + IN) / 2, 4.2, 0.4, IN - SP + 0.1, CHIARO);
  balaustra(MEZZO - 2, H3, MEZZO + 2, H3, IN - 0.14);
  // gradini a semicerchio davanti
  for (let k = 0; k < 11; k++) {
    const R = 1.7 + (10 - k) * 0.27, h = (k + 1) * H1 / 11;
    for (let j = 0; j < 20; j++) {
      const a = j / 20 * Math.PI, b = (j + 1) / 20 * Math.PI;
      const Q = (t, y) => P(MEZZO + Math.cos(t) * R, y, AV + Math.sin(t) * R);
      M.plain.top(P(MEZZO, h, AV), Q(a, h), Q(b, h), PIETRA);
      M.plain.quad(Q(a, h - H1 / 11), Q(b, h - H1 / 11), Q(b, h), Q(a, h), BUGNA);
    }
  }
  for (let j = 0; j < 8; j++) {
    const a = j / 8 * Math.PI, b = (j + 1) / 8 * Math.PI;
    muro(MEZZO + Math.cos(a) * 4.4, MEZZO + Math.cos(b) * 4.4, AV + Math.sin(a) * 4.4, AV + Math.sin(b) * 4.4, { step: true });    // a piedi si sale
  }
}

// la torretta bianca sul tetto con la ringhiera e il tricolore
function torreBianca(M, y0) {
  const x = 30.7, z = -135.6, BIANCO = rgb('#efece2');
  box(M.plaster, x, y0 + 21.4, z, 4.3, 6.4, 4.3, BIANCO, TURN);
  box(M.plain, x, y0 + 27.8, z, 5, 0.35, 5, GRIGIO, TURN);
  lathe(M.plain, x, z, y0 + 28.1, [[1.85, 0], [1.85, 3.6], [2.3, 3.8], [2.3, 4.1], [0.01, 4.2]], BIANCO, 8);
  box(M.plain, x, y0 + 28.8, z, 1, 1.7, 3.75, VETRO, TURN);
  for (const [h, r] of [[27.9 + 0.25, 2.45], [32.2, 2.2]]) for (let k = 0; k < 16; k++) {
    const a = k / 16 * Math.PI * 2, b = (k + 1) / 16 * Math.PI * 2;
    box(M.plain, x + Math.cos(a) * r, y0 + h, z + Math.sin(a) * r, 0.07, 0.9, 0.07, FERRO);
    const p = [x + Math.cos(a) * r, y0 + h + 0.9, z + Math.sin(a) * r], q = [x + Math.cos(b) * r, y0 + h + 0.9, z + Math.sin(b) * r];
    M.plain.quad(p, q, [q[0], q[1] + 0.08, q[2]], [p[0], p[1] + 0.08, p[2]], FERRO);
  }
  box(M.plain, x, y0 + 32.2, z, 0.12, 6.2, 0.12, FERRO);
  ['#2f8f4e', '#f2f2ee', '#c4353a'].forEach((c, k) =>
    box(M.plain, x + U[0] * (0.45 + k * 0.7), y0 + 36.9, z + U[1] * (0.45 + k * 0.7), 0.7, 1.4, 0.05, rgb(c), TURN));
}

// Il piazzale: pozzo sul prato, lampioni in ghisa, panchine rosse, siepe e cipressi oltre il muretto
export function piazzale(city, M, prato) {
  // nella prova le posizioni vengono dai dati (data/prova-oggetti.json): il pozzo si vede
  // sull'ortofoto 17 m più in là di dove il gioco l'aveva messo a occhio
  const [px, pz] = city.oggetti?.pozzo ?? davanti(48, 19), y = city.height(px, pz);
  for (const [k, l] of [3.6, 2.8, 2].entries()) box(M.stone, px, y - 0.1 + k * 0.22, pz, l, 0.32, l, PIETRA, TURN);
  lathe(M.stone, px, pz, y + 0.55, [[0.85, 0], [0.75, 0.15], [0.75, 0.8], [0.95, 0.9], [0.95, 1.05], [0.01, 1.05]], PIETRA, 8);
  for (const s of [-0.8, 0.8]) box(M.plain, px + U[0] * s, y + 1.5, pz + U[1] * s, 0.07, 2, 0.07, FERRO);
  for (let k = 0; k < 10; k++) {
    const a = k / 10 * Math.PI, b = (k + 1) / 10 * Math.PI;
    const P = t => [px + U[0] * Math.cos(t) * 0.8, y + 3.5 + Math.sin(t) * 0.7, pz + U[1] * Math.cos(t) * 0.8];
    const p = P(a), q = P(b);
    M.plain.quad(p, q, [q[0], q[1] + 0.07, q[2]], [p[0], p[1] + 0.07, p[2]], FERRO);
  }
  box(M.plain, px, y + 3.5, pz, 0.25, 0.25, 0.25, FERRO);
  const colpo = (x, z, r) => { const s = [x - r, z, x + r, z]; city.walls.add(...s, s); };
  colpo(px, pz, 1.6);
  if (!prato) return;
  // il cordolo in mattoni: geometria, non disegnato sul suolo, così il bordo resta netto
  const punto = (x, z) => [x, city.height(x, z) + 0.05, z];
  for (let i = 0; i < prato.length; i += 2) {
    const ax = prato[i], az = prato[i + 1], bx = prato[(i + 2) % prato.length], bz = prato[(i + 3) % prato.length], l = Math.hypot(bx - ax, bz - az);
    if (!l) continue;
    const nx = -(bz - az) / l * 0.12, nz = (bx - ax) / l * 0.12, ux = (bx - ax) / l, uz = (bz - az) / l, n = Math.ceil(l);
    for (let k = 0; k < n; k++) {
      const s = l * k / n, t = l * (k + 1) / n - 0.02, x0 = ax + ux * s, z0 = az + uz * s, x1 = ax + ux * t, z1 = az + uz * t;
      const a = punto(x0 + nx, z0 + nz), b = punto(x1 + nx, z1 + nz), c = punto(x1 - nx, z1 - nz), d = punto(x0 - nx, z0 - nz);
      const colore = rgb(k % 2 ? '#8f4a3a' : '#9d5443');
      M.plain.top(a, b, c, colore); M.plain.top(a, c, d, colore);
    }
  }
  const lampione = (lx, lz) => {
    const ly = city.height(lx, lz);
    box(M.stone, lx, ly, lz, 0.6, 0.55, 0.6, PIETRA);
    lathe(M.plain, lx, lz, ly + 0.55, [[0.24, 0], [0.2, 0.5], [0.09, 0.8], [0.06, 3.3], [0.12, 3.4], [0.01, 3.45]], FERRO, 8);
    lathe(M.plain, lx, lz, ly + 3.9, [[0.16, 0], [0.32, 0.55], [0.38, 0.6], [0.08, 0.85], [0.01, 0.95]], rgb('#3a3d3c'), 6);
    lathe(M.plain, lx, lz, ly + 3.95, [[0.14, 0], [0.27, 0.45]], rgb('#e9e3c8'), 6);
    colpo(lx, lz, 0.25);
  };
  const panchina = (bx, bz, fuori) => {                 // lo schienale dalla parte di "fuori"
    const by = city.height(bx, bz), turn = Math.atan2(fuori[0], -fuori[1]);
    box(M.plain, bx, by + 0.42, bz, 1.9, 0.07, 0.5, ROSSO, turn);
    box(M.plain, bx + fuori[0] * 0.28, by + 0.62, bz + fuori[1] * 0.28, 1.9, 0.34, 0.06, ROSSO, turn);
    for (const t of [-0.8, 0.8]) box(M.plain, bx + Math.cos(turn) * t, by, bz + Math.sin(turn) * t, 0.08, 0.45, 0.5, FERRO, turn);
    colpo(bx, bz, 0.9);
  };
  // lungo il bordo del prato: un lampione ogni tanto e una panchina fra l'uno e l'altro (nella prova
  // solo quelli che OpenStreetMap segna; il verso delle panchine lì non c'è: guardano il prato)
  const c = [0, 0];
  for (let i = 0; i < prato.length; i += 2) { c[0] += prato[i] * 2 / prato.length; c[1] += prato[i + 1] * 2 / prato.length; }
  const dati = city.oggetti;
  if (dati) {
    for (const [x, z] of dati.lampioni) lampione(x, z);
    for (const [x, z] of dati.panchine) {
      const d = Math.hypot(x - c[0], z - c[1]);
      panchina(x, z, [(x - c[0]) / d, (z - c[1]) / d]);
    }
  }
  let s = 4, n = 0;
  for (let i = 0; !dati && i < prato.length; i += 2) {
    const ax = prato[i], az = prato[i + 1], bx = prato[(i + 2) % prato.length], bz = prato[(i + 3) % prato.length], l = Math.hypot(bx - ax, bz - az);
    for (; s < l; s += 11, n++) {
      const x = ax + (bx - ax) * s / l, z = az + (bz - az) * s / l, d = Math.hypot(x - c[0], z - c[1]);
      const fuori = [(x - c[0]) / d, (z - c[1]) / d];
      if (n % 2 === 0) lampione(x - fuori[0] * 0.7, z - fuori[1] * 0.7);
      else {
        const bxp = x + fuori[0] * 4.6, bzp = z + fuori[1] * 4.6;
        if (city.buildings.some(b => !b.skip && bxp > b.box[0] - 3 && bxp < b.box[2] + 3 && bzp > b.box[1] - 3 && bzp < b.box[3] + 3)) continue;
        if (fuori[1] > 0.55) continue;                  // verso il Castello niente panchine
        panchina(bxp, bzp, fuori);
      }
    }
    s -= l;
  }
  // la siepe appena oltre il muretto, nella metà a nord
  for (const [ax, az, bx, bz] of [[-16.8, -195, -20.8, -202], [-20.8, -202, -15.8, -211.5], [-15.8, -211.5, -11.8, -219.5], [-11.8, -219.5, -7.8, -228.5]]) {
    const l = Math.hypot(bx - ax, bz - az), x = (ax + bx) / 2, z = (az + bz) / 2;
    box(M.lawn, x, Math.min(city.height(ax, az), city.height(bx, bz)) - 0.6, z, l, 1.7, 0.6, rgb('#6f8a5a'), Math.atan2(bz - az, bx - ax));
  }
  for (const [x, z, h] of [[-22.5, -176, 15], [-21, -193, 12], [-19, -214, 14], [-10, -231, 11]])
    lathe(M.plain, x, z, city.height(x, z) - 0.5, [[0.5, 0], [1.5, h * 0.2], [1.3, h * 0.65], [0.01, h]], rgb('#24382a'), 9);
}

// La torretta medievale sul fianco del colle, verso la città (l'edificio dei dati è la sua pianta)
export function torretta(city, M, b) {
  const x = (b.box[0] + b.box[2]) / 2, z = (b.box[1] + b.box[3]) / 2, suolo = city.height(x, z);
  const L = 5.4, top = Math.max(suolo + b.h, 31.6), base = Math.min(suolo, city.height(x - 3, z), city.height(x + 3, z)) - 1;
  const est = x + L / 2;                                         // la porta guarda il piazzale (est)
  box(M.brick, x, base, z, L, top - 2.6 - base, L, rgb('#d9b0a0'));
  for (const [dx, dz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]])
    for (let y = base; y < top - 4; y += 0.9) box(M.plain, x + dx * L / 2, y, z + dz * L / 2, (y * 10 | 0) % 2 ? 0.55 : 0.35, 0.42, (y * 10 | 0) % 2 ? 0.35 : 0.55, PIETRA);
  // archetti pensili e cornice
  for (let k = -3; k <= 3; k++) for (const s of [-1, 1]) {
    box(M.brick, x + s * (L / 2 + 0.2), top - 3.3, z + k * 0.78, 0.4, 0.75, 0.32, rgb('#c99a88'));
    box(M.brick, x + k * 0.78, top - 3.3, z + s * (L / 2 + 0.2), 0.32, 0.75, 0.4, rgb('#c99a88'));
  }
  box(M.plain, x, top - 2.6, z, L + 0.9, 0.25, L + 0.9, GRIGIO);
  box(M.brick, x, top - 2.35, z, L + 0.7, 1.55, L + 0.7, rgb('#d9b0a0'));
  const merli = (cx, cz, lx, lz, y) => {
    for (let k = 0; k <= 3; k++) for (const s of [-1, 1]) {
      box(M.brick, cx - lx / 2 + 0.3 + k * (lx - 0.6) / 3, y, cz + s * (lz / 2 - 0.18), 0.55, 0.8, 0.36, rgb('#d9b0a0'));
      box(M.brick, cx + s * (lx / 2 - 0.18), y, cz - lz / 2 + 0.3 + k * (lz - 0.6) / 3, 0.36, 0.8, 0.55, rgb('#d9b0a0'));
    }
  };
  merli(x, z, L + 0.7, L + 0.7, top - 0.8);
  // la parte alta è a sinistra di chi guarda dal piazzale (a sud), con due feritoie
  box(M.brick, x, top - 0.8, z + 1.6, L + 0.7, 3, 2.85, rgb('#d9b0a0'));
  merli(x, z + 1.6, L + 0.7, 2.85, top + 2.2);
  for (const s of [-0.5, 0.5]) box(M.plain, x + (L + 0.7) / 2, top - 0.3, z + 1.6 + s, 0.06, 1.8, 0.16, SCURO);
  // porta ad arco acuto, soglia in pietra, scaletta e catene
  const porta = top - 8, faccia = (dz, y, color, off) => [est + off, y, z + dz];
  const rett = (z0, z1, y0, y1, color, off) => M.plain.quad(faccia(z0, y0, color, off), faccia(z1, y0, color, off), faccia(z1, y1, color, off), faccia(z0, y1, color, off), color);
  const punta = (w, y, h, color, off) => M.plain.tri(faccia(-w, y, color, off), faccia(w, y, color, off), faccia(0, y + h, color, off), color);
  rett(-0.95, 0.95, porta, porta + 2.5, MATTONE, 0.03);
  punta(0.95, porta + 2.5, 1.35, MATTONE, 0.03);
  rett(-0.65, 0.65, porta, porta + 2.4, LEGNO, 0.05);
  punta(0.65, porta + 2.4, 0.95, LEGNO, 0.05);
  box(M.plain, est + 0.2, porta - 0.3, z, 0.5, 0.3, 2.6, PIETRA);
  for (let k = 0; k < 8; k++) box(M.plain, est + 0.35 + k * 0.22, porta - 0.55 - k * 0.3, z, 0.3, 0.08, 1.2, rgb('#5a4432'));
  for (const s of [-0.85, 0.85]) box(M.plain, est + 0.14, porta - 1.6, z + s, 0.05, 3.4, 0.05, FERRO);
  box(M.plain, est + 0.08, porta + 1.8, z - 1.9, 0.1, 0.8, 0.6, rgb('#b6b2a6'));       // stemma
  // aste: banderuola sulla parte alta, leone rampante a destra
  box(M.plain, x + 1.6, top + 3, z + 2.2, 0.07, 3.6, 0.07, FERRO);
  box(M.plain, x + 2.6, top, z - 2.6, 0.08, 4.4, 0.08, FERRO);
  const Q = (dz, y) => [x + 2.6, top + 3 + y, z - 2.6 + dz], ORO = rgb('#6d5a2c');
  const tri = (a, b2, c) => M.plain.tri(Q(...a), Q(...b2), Q(...c), ORO);
  tri([0.05, -0.6], [0.55, -0.2], [0.35, 0.5]);
  tri([0.35, 0.5], [0.55, -0.2], [0.9, 0.9]);
  tri([0.3, 0.45], [0.9, 0.9], [0.45, 1.05]);
  tri([0.1, -0.65], [0.3, -0.45], [0.85, -0.75]);
  tri([0.55, 0.2], [1.1, 0.35], [0.65, 0.45]);
  for (const [a, c] of [[[-L / 2, -L / 2], [L / 2, -L / 2]], [[L / 2, -L / 2], [L / 2, L / 2]], [[L / 2, L / 2], [-L / 2, L / 2]], [[-L / 2, L / 2], [-L / 2, -L / 2]]]) {
    const s = [x + a[0], z + a[1], x + c[0], z + c[1]];
    city.walls.add(...s, s);
  }
}
