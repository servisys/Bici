// Il chiosco di street food in Piazza I Maggio, tra lo Stellini e le Grazie: casetta verde
// lunga il marciapiede col tetto di lamiera e i comignoli, tenda verde verso il prato, tre
// gazebo bianchi col recinto, ombrelloni verdi e tavoli sulle botti. Disegnato dalle foto
// (misure stimate); i colori sono tutti nella geometria, di immagine c'è solo il cartello.
import * as THREE from '../vendor/three.module.min.js';
import { Mesh, box, lathe, rgb } from './geom.js';

const VERDE = rgb('#1f3d2c'), VERDE2 = rgb('#2b5240'), TENDA = rgb('#1d6b52'), OMBRELLO = rgb('#3d6e50');
const BIANCO = rgb('#eceade'), TELO = rgb('#f1efe6'), LAMIERA = rgb('#7d8b86'), GIUNTO = rgb('#5d6965');
const VETRO = rgb('#1b2a2c'), LUCE = rgb('#d8b374'), ORO = rgb('#c9a24a');
const NERO = rgb('#1c1c1e'), ACCIAIO = rgb('#b9bdc0'), PANNELLO = rgb('#8d9396');
const LEGNO = rgb('#6b4226'), PIANO = rgb('#3f2a1c'), CERCHIO = rgb('#33312f'), GHIAIA = rgb('#b9b0a0');

// Il filo del marciapiede: s corre lungo la strada verso nord-ovest, d entra verso il prato
const O = [229.2, -369.4], U = [-0.77, -0.638], N = [-0.638, 0.77];
const ANGOLO = Math.atan2(U[1], U[0]);
const xz = (s, d) => [O[0] + U[0] * s + N[0] * d, O[1] + U[1] * s + N[1] * d];
export const CENTRO_CHIOSCO = xz(12, 4);

export function addChiosco(city, scene) {
  const plain = new Mesh();
  const base = city.height(...xz(11, 3));
  const at = (s, d, h) => { const [x, z] = xz(s, d); return [x, base + h, z]; };
  const terra = (s, d, h) => { const [x, z] = xz(s, d); return [x, city.height(x, z) + h, z]; };
  // parallelepipedo allineato al marciapiede: da s0 a s1, da d0 a d1, da h0 a h1
  const blocco = (s0, s1, d0, d1, h0, h1, colore) => {
    const [x, z] = xz((s0 + s1) / 2, (d0 + d1) / 2);
    box(plain, x, base + h0, z, s1 - s0, h1 - h0, d1 - d0, colore, ANGOLO);
  };
  const solido = (s0, s1, d0, d1) => {
    const p = [xz(s0, d0), xz(s1, d0), xz(s1, d1), xz(s0, d1)];
    p.forEach((a, i) => {
      const seg = [...a, ...p[(i + 1) % 4]];
      city.walls.add(...seg, seg);
    });
  };
  // mantovana: fascia col bordo smerlato fra due punti (s,d), appesa alla quota h
  const smerlo = (a, b, h, colore, orlo = BIANCO, alta = 0.2) => {
    const lungo = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(lungo / 0.36));
    const p = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    plain.quad(at(...a, h), at(...b, h), at(...b, h + 0.05), at(...a, h + 0.05), orlo);
    for (let i = 0; i < n; i++) {
      const giro = [0, 0.2, 0.5, 0.8, 1].map((t, k) => [p((i + t) / n), h - alta * [0.55, 0.9, 1, 0.9, 0.55][k]]);
      for (let k = 0; k < 4; k++) {
        const [q, y0] = giro[k], [r, y1] = giro[k + 1];
        plain.quad(at(...q, y0), at(...r, y1), at(...r, h), at(...q, h), colore);
        plain.quad(at(...q, y0 - 0.035), at(...r, y1 - 0.035), at(...r, y1), at(...q, y0), orlo);
      }
    }
  };

  // ghiaia e foglie secche fra il marciapiede e il prato
  for (let s = 0; s < 25; s += 2.5)
    for (let d = 0.3; d < 9; d += 1.74) plain.quad(terra(s, d, 0.07), terra(s + 2.5, d, 0.07), terra(s + 2.5, d + 1.74, 0.07), terra(s, d + 1.74, 0.07), GHIAIA);
  let seme = 5;
  const caso = () => (seme = seme * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 500; k++) {
    const s = caso() * 25, d = 0.3 + caso() * 8.6, a = caso() * 6.3, r = 0.07 + caso() * 0.07;
    plain.tri(terra(s + Math.cos(a) * r, d + Math.sin(a) * r, 0.09), terra(s + Math.cos(a + 2.3) * r, d + Math.sin(a + 2.3) * r, 0.09),
      terra(s + Math.cos(a + 4) * r, d + Math.sin(a + 4) * r, 0.09), rgb(['#8a5a2b', '#a9763a', '#6e4a2a'][k % 3]));
  }

  // ---- la casetta: 7 m per 3, da s=4 a s=11 ----
  const S0 = 4, S1 = 11, D0 = 0.9, D1 = 3.9;
  blocco(S0 - 0.06, S1 + 0.06, D0 - 0.06, D1 + 0.06, -0.3, 0.25, rgb('#8c887f'));   // zoccolo
  blocco(S0, S1, D0, D1, 0.25, 2.75, VERDE);
  blocco(S0 - 0.18, S1 + 0.18, D0 - 0.18, D1 + 0.18, 2.75, 2.98, VERDE2);          // cornicione
  blocco(S0 - 0.22, S1 + 0.22, D0 - 0.22, D1 + 0.22, 2.98, 3.03, ORO);
  // le due pareti lunghe (d = D0 strada, D1 prato) e le due teste: specchiature, vetri, colonnine
  const parete = (a, b, fuori, vani) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const p = (q, h, e) => at(a[0] + t[0] * q + fuori[0] * e, a[1] + t[1] * q + fuori[1] * e, h);
    const riquadro = (q0, q1, h0, h1, colore, e = 0.015) => plain.quad(p(q0, h0, e), p(q1, h0, e), p(q1, h1, e), p(q0, h1, e), colore);
    const passo = L / vani.length;
    vani.forEach((tipo, i) => {
      const q0 = i * passo + 0.14, q1 = (i + 1) * passo - 0.14;
      riquadro(q0, q1, 0.4, tipo === 'porta' ? 2.45 : 0.95, VERDE2);
      if (tipo === 'porta') {
        riquadro(q0 + 0.12, q1 - 0.12, 0.95, 2.3, VETRO, 0.025);
        riquadro(q1 - 0.24, q1 - 0.18, 1.2, 1.35, ORO, 0.035);
        return;
      }
      riquadro(q0 - 0.04, q1 + 0.04, 1.04, 2.46, BIANCO, 0.012);                    // cornice chiara sottile
      riquadro(q0, q1, 1.08, 2.42, VERDE2, 0.02);
      if (tipo === 'scuro') return;
      riquadro(q0 + 0.08, q1 - 0.08, 1.15, 2.35, VETRO, 0.03);
      for (let k = 0; k < 3; k++) riquadro(q0 + 0.18 + k * 0.28, q0 + 0.3 + k * 0.28, 1.2, 1.5, k % 2 ? LUCE : ACCIAIO, 0.04);
      if (tipo === 'banco') riquadro(q0 + 0.16, q1 - 0.16, 1.9, 2.22, LUCE, 0.04);  // lavagna illuminata
      riquadro((q0 + q1) / 2 - 0.025, (q0 + q1) / 2 + 0.025, 1.15, 2.35, VERDE2, 0.045);
    });
    for (let i = 0; i <= vani.length; i++) {
      const [x, , z] = p(i * passo, 0, 0.04);
      lathe(plain, x, z, base + 0.25, [[0.09, 0], [0.06, 0.12], [0.055, 2.25], [0.09, 2.38], [0.09, 2.5]], VERDE2, 6);
      lathe(plain, x, z, base + 2.45, [[0.06, 0], [0.1, 0.07], [0.06, 0.14]], ORO, 6);
    }
  };
  parete([S0, D0], [S1, D0], [0, -1], ['scuro', 'vetro', 'vetro', 'porta']);
  parete([S0, D1], [S1, D1], [0, 1], ['banco', 'banco', 'banco', 'porta']);
  parete([S0, D0], [S0, D1], [-1, 0], ['scuro', 'vetro']);
  parete([S1, D0], [S1, D1], [1, 0], ['vetro', 'porta']);
  // cartello bianco del menu accanto alle vetrine, verso strada
  plain.quad(at(7.45, D0 - 0.07, 1.15), at(7.85, D0 - 0.07, 1.15), at(7.85, D0 - 0.07, 2.4), at(7.45, D0 - 0.07, 2.4), BIANCO);
  solido(S0, S1, D0, D1);

  // tetto di lamiera a falde basse, con le giunzioni
  const g = [[S0 - 0.15, D0 - 0.15], [S1 + 0.15, D0 - 0.15], [S1 + 0.15, D1 + 0.15], [S0 - 0.15, D1 + 0.15]];
  const mezzo = (D0 + D1) / 2, c0 = [S0 + 0.9, mezzo], c1 = [S1 - 0.9, mezzo];
  plain.quad(at(...g[0], 3.03), at(...g[1], 3.03), at(...c1, 3.55), at(...c0, 3.55), LAMIERA);
  plain.quad(at(...g[2], 3.03), at(...g[3], 3.03), at(...c0, 3.55), at(...c1, 3.55), LAMIERA);
  plain.tri(at(...g[1], 3.03), at(...g[2], 3.03), at(...c1, 3.55), LAMIERA);
  plain.tri(at(...g[3], 3.03), at(...g[0], 3.03), at(...c0, 3.55), LAMIERA);
  for (let s = S0 + 1.2; s < S1 - 1; s += 0.95)
    for (const d of [D0 - 0.15, D1 + 0.15])
      plain.quad(at(s, d, 3.045), at(s + 0.07, d, 3.045), at(s + 0.07, mezzo, 3.565), at(s, mezzo, 3.565), GIUNTO);
  blocco(c0[0], c1[0], mezzo - 0.1, mezzo + 0.1, 3.52, 3.62, GIUNTO);
  for (const s of [5.6, 9.4]) {                                                     // comignoli
    blocco(s - 0.18, s + 0.18, mezzo - 0.18, mezzo + 0.18, 3.4, 4.05, VERDE);
    blocco(s - 0.3, s + 0.3, mezzo - 0.3, mezzo + 0.3, 4.12, 4.2, NERO);
    blocco(s - 0.2, s + 0.2, mezzo - 0.2, mezzo + 0.2, 4.2, 4.3, NERO);
  }
  for (const s of [S0 + 0.1, S1 - 0.1]) {                                           // globi neri
    const [x, z] = xz(s, D1 + 0.1);
    lathe(plain, x, z, base + 3.03, [[0.02, 0], [0.02, 0.45]], NERO, 5);
    lathe(plain, x, z, base + 3.45, [[0.02, 0], [0.14, 0.06], [0.18, 0.17], [0.14, 0.28], [0.01, 0.34]], NERO, 8);
  }
  // tenda verde verso il prato, a righe di piega, con la mantovana
  plain.quad(at(S0, D1 + 0.02, 2.72), at(S1, D1 + 0.02, 2.72), at(S1, D1 + 1.25, 2.3), at(S0, D1 + 1.25, 2.3), TENDA);
  for (const s of [S0, S1]) plain.tri(at(s, D1, 2.72), at(s, D1 + 1.25, 2.3), at(s, D1, 2.3), TENDA);
  smerlo([S0, D1 + 1.25], [S1, D1 + 1.25], 2.27, TENDA);
  // mensola del banco
  blocco(S0 + 0.1, S1 - 1.85, D1, D1 + 0.35, 1.05, 1.11, LEGNO);

  // ---- tre gazebo bianchi a piramide, con la mantovana verde sotto verso il prato ----
  const G0 = 0.9, G1 = 4.3;
  [11.1, 14.2, 17.3].forEach((s, i) => {
    const P = [[s, G0], [s + 3, G0], [s + 3, G1], [s, G1]], punta = at(s + 1.5, (G0 + G1) / 2, 3.55 + (i === 1 ? 0.12 : 0));
    P.forEach((a, k) => {
      const b = P[(k + 1) % 4];
      plain.tri(at(...a, 2.62), at(...b, 2.62), punta, TELO);
      smerlo(a, b, 2.6, TELO, BIANCO, 0.16);
    });
    smerlo([s, G1 + 0.02], [s + 3, G1 + 0.02], 2.32, TENDA, BIANCO, 0.18);
    plain.quad(at(s, G1 + 0.02, 2.37), at(s + 3, G1 + 0.02, 2.37), at(s + 3, G1 + 0.02, 2.5), at(s, G1 + 0.02, 2.5), TENDA);
    for (const [a, b] of P) blocco(a - 0.035, a + 0.035, b - 0.035, b + 0.035, 0, 2.62, ACCIAIO);
  });
  // il fregio a lira in cima al gazebo di mezzo
  {
    const [x, z] = xz(15.7, (G0 + G1) / 2);
    lathe(plain, x, z, base + 3.65, [[0.04, 0], [0.1, 0.08], [0.03, 0.14], [0.02, 0.7], [0.05, 0.74], [0.005, 0.85]], VERDE2, 6);
    for (const u of [-1, 1]) blocco(15.7 + u * 0.14 - 0.02, 15.7 + u * 0.14 + 0.02, (G0 + G1) / 2 - 0.02, (G0 + G1) / 2 + 0.02, 3.85, 4.2, VERDE2);
    blocco(15.54, 15.86, (G0 + G1) / 2 - 0.02, (G0 + G1) / 2 + 0.02, 3.85, 3.9, VERDE2);
  }
  // recinto grigio verso strada e in fondo: zoccolo scuro, pannelli, montanti
  const recinto = (s0, s1, d0, d1) => {
    blocco(s0, s1, d0, d1, -0.2, 0.2, CERCHIO);
    blocco(s0, s1, d0, d1, 0.2, 1.1, PANNELLO);
    blocco(s0, s1, d0, d1, 1.1, 1.16, ACCIAIO);
    solido(s0, s1, d0, d1);
  };
  recinto(11.5, 20.3, 0.78, 0.86);
  recinto(20.3, 20.38, 0.78, G1);
  for (let s = 11.5; s <= 20.3; s += 1.46) blocco(s - 0.02, s + 0.02, 0.75, 0.78, 0.2, 1.1, ACCIAIO);
  // bancone interno
  blocco(11.6, 13.4, 1.2, 1.8, 0, 1.1, VERDE);
  blocco(11.55, 13.45, 1.15, 1.85, 1.1, 1.16, LEGNO);

  // ---- botti coi tavoli, sgabelli alti, ombrelloni ----
  const botte = (s, d) => {
    const [x, , z] = terra(s, d, 0), y = city.height(x, z) + 0.05;
    lathe(plain, x, z, y, [[0.01, 0], [0.3, 0], [0.37, 0.25], [0.4, 0.5], [0.37, 0.75], [0.3, 1]], LEGNO, 10);
    for (const h of [0.08, 0.3, 0.68, 0.9]) {
      const r = h < 0.2 || h > 0.8 ? 0.335 : 0.39;
      lathe(plain, x, z, y + h, [[r, 0], [r + 0.008, 0.05]], CERCHIO, 10);
    }
    lathe(plain, x, z, y + 1, [[0.01, 0], [0.56, 0], [0.56, 0.05], [0.01, 0.05]], PIANO, 14);
    solido(s - 0.45, s + 0.45, d - 0.45, d + 0.45);
  };
  const sgabello = (s, d, ds, dd, colore) => {
    const y = city.height(...xz(s + ds, d + dd)) + 0.05 - base;
    const pezzo = (u, v, lu, lv, h0, h1) => blocco(s + ds + u - lu / 2, s + ds + u + lu / 2, d + dd + v - lv / 2, d + dd + v + lv / 2, y + h0, y + h1, colore);
    for (const u of [-0.16, 0.16]) for (const v of [-0.16, 0.16]) pezzo(u, v, 0.035, 0.035, 0, 0.74);
    pezzo(0, 0, 0.4, 0.4, 0.74, 0.79);
    pezzo(0, 0.19 * Math.sign(dd), 0.035, 0.035, 0.28, 0.31);
    // schienale dalla parte opposta al tavolo, lungo il lato da cui si sta seduti
    const su = Math.abs(ds) > Math.abs(dd), lato = su ? Math.sign(ds) : Math.sign(dd);
    for (const k of [-0.16, 0.16]) pezzo(su ? lato * 0.18 : k, su ? k : lato * 0.18, 0.035, 0.035, 0.79, 1.12);
    pezzo(su ? lato * 0.18 : 0, su ? 0 : lato * 0.18, su ? 0.04 : 0.38, su ? 0.38 : 0.04, 0.98, 1.12);
  };
  const tavolo = (s, d, k) => {
    botte(s, d);
    [[0.75, 0], [-0.75, 0], [0, 0.75], [0, -0.75]].forEach(([ds, dd], i) => sgabello(s, d, ds, dd, (i + k) % 5 ? NERO : ACCIAIO));
  };
  const ombrellone = (s, d) => {
    const y = city.height(...xz(s, d)) - base, n = 8, R = 1.35;
    const giro = Array.from({ length: n }, (_, i) => [s + Math.cos((i + 0.5) / n * Math.PI * 2) * R, d + Math.sin((i + 0.5) / n * Math.PI * 2) * R]);
    const [x, z] = xz(s, d);
    lathe(plain, x, z, base + y, [[0.025, 0], [0.025, 2.55], [0.05, 2.58], [0.005, 2.66]], BIANCO, 6);
    giro.forEach((a, i) => {
      const b = giro[(i + 1) % n];
      plain.tri(at(...a, y + 2.16), at(...b, y + 2.16), at(s, d, y + 2.54), OMBRELLO);
      smerlo(a, b, y + 2.15, OMBRELLO, OMBRELLO, 0.13);
    });
  };
  // sotto l'ombrellone verso il prato
  [[2.6, 6.2], [6.4, 6.6], [10.2, 6.3], [14, 6.7], [17.8, 6.3], [22.2, 3.2]].forEach(([s, d], k) => { tavolo(s, d, k); ombrellone(s, d); });
  tavolo(22.6, 6.6, 2);
  tavolo(14.8, 2.7, 3);                                                             // sotto i gazebo
  tavolo(18, 2.5, 1);

  // bidoni e scala sul fianco, dalla parte delle strisce
  for (const [s, d, colore] of [[3.3, 1.3, rgb('#6f767a')], [3.3, 2.1, rgb('#2b4f86')], [2.5, 1.3, rgb('#54585a')]]) {
    blocco(s - 0.3, s + 0.3, d - 0.33, d + 0.33, 0, 0.95, colore);
    blocco(s - 0.33, s + 0.33, d - 0.36, d + 0.36, 0.95, 1.02, CERCHIO);
  }
  solido(2.2, 3.6, 1, 2.45);
  for (const u of [3.45, 3.85]) plain.quad(at(u, 0.5, 0), at(u + 0.05, 0.5, 0), at(u + 0.05, 0.88, 1.9), at(u, 0.88, 1.9), ACCIAIO);
  for (let k = 1; k < 7; k++) blocco(3.45, 3.9, 0.5 + k * 0.054, 0.53 + k * 0.054, k * 0.27, k * 0.27 + 0.03, ACCIAIO);

  // cartello "love FOOD street", in piedi davanti al banco e rivolto al prato
  for (const u of [3.45, 4.45]) blocco(u - 0.025, u + 0.025, 5.18, 5.23, 0, 1.95, NERO);
  blocco(3.45, 4.45, 5.17, 5.2, 0.55, 1.9, BIANCO);
  if (!city.prova) new THREE.TextureLoader().load('assets/chiosco/insegna-love-food-street.jpg', map => {    // la prova non attacca foto
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const m = new Mesh();
    // visto dal prato, s cresce verso sinistra
    m.quad(at(4.42, 5.24, 0.6), at(3.48, 5.24, 0.6), at(3.48, 5.24, 1.86), at(4.42, 5.24, 1.86), rgb('#ffffff'));
    scene.add(m.build(new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide })));
  });

  scene.add(plain.build(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
}
