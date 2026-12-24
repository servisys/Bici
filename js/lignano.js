// Lignano Sabbiadoro: la Terrazza a Mare, il faro rosso di Punta Faro, gli
// ombrelloni sulla spiaggia, le barche in darsena e la fontana in piazza.
// Terrazza e faro da immagini usate solo come riferimento; gli edifici si cercano per
// posizione, così restano giusti anche se i dati vengono rigenerati.
import * as THREE from '../vendor/three.module.min.js';
import { box, lathe, rgb, hash } from './geom.js';
import { wallSeg } from './monumenti.js';
import { barche } from './costiera.js';

const P = (x, z) => new THREE.Vector2(x, z);
const caso = (a, b) => hash(a, b) % 100 / 100;          // a caso ma sempre uguale
const BIANCO = '#ece9e0', VETRO = '#4f6b78';
const FONTANA = [796, -1169.5];

// un riferimento locale: s lungo l'asse verso il mare, t di traverso
function asse(x0, z0, x1, z1) {
  const l = Math.hypot(x1 - x0, z1 - z0), u = (x1 - x0) / l, v = (z1 - z0) / l;
  return {
    l, angolo: Math.atan2(v, u),
    W: (s, t) => [x0 + u * s - v * t, z0 + v * s + u * t],
    L: (x, z) => [(x - x0) * u + (z - z0) * v, -(x - x0) * v + (z - z0) * u],
  };
}
const dentro = (poli, s, t) => poli.reduce((n, [a, b], i) => {
  const [c, d] = poli[(i + poli.length - 1) % poli.length];
  return b > t !== d > t && s < (c - a) * (t - b) / (d - b) + a ? !n : n;
}, false);

// La Terrazza a Mare ristrutturata: galleria bianca dalla spiaggia, le due conchiglie, la
// passerella stretta con la guglia e il pontile largo con la vasca in fondo (coordinate s, t).
const TER = asse(908.75, -1042, 985.5, -957.5), H = 4.1;        // quote dal rilievo LiDAR
const PONTE_T = [
  [[-8, -2.8], [105, -2.8], [105, 2.8], [-8, 2.8]],                              // galleria
  [[104.9, -0.8], [141, -0.8], [141, 3.6], [104.9, 3.6]],                                // fra le due conchiglie
  [[140.9, -3.2], [177.5, -3.2], [196, 8], [192, 12], [176, 1.8], [140.9, 1.8]],
  [[185, 7.2], [190, 10.6], [190, 37.1], [185, 37.1]],                              // passerella di collegamento
  [[34, 37], [196.1, 37], [196.1, 49], [34, 49]],                                // pontile largo
  [[196, 34], [222, 34], [222, 52], [196, 52]],                                  // testata con la vasca
];
const BORDI_T = [
  [[-8, -2.8], [105, -2.8], [105, -0.8], [141, -0.8], [141, -3.2], [177.5, -3.2], [196, 8], [192, 12], [190, 10.6], [190, 37], [196, 37], [196, 34], [222, 34], [222, 52], [196, 52], [196, 49], [34, 49]],
  [[34, 37], [185, 37], [185, 7.3], [176, 1.8], [141, 1.8], [141, 3.6], [105, 3.6], [105, 2.8], [-8, 2.8]],
  [[200, 37.5], [218, 37.5], [218, 48.5], [200, 48.5], [200, 37.5]],             // la vasca
];
const quotaTerrazza = (sotto, s, t) => {
  const [da, a] = t > 30 ? [34, 58] : [-8, 4];                                   // le due salite dalla spiaggia
  if (s >= a) return H;
  const [x, z] = TER.W(da, t), y = sotto(x, z);
  return y + (H - y) * Math.max(0, (s - da) / (a - da));
};

// Il faro rosso di Punta Faro: un lungo pontile di legno dal lungomare a una piattaforma a triangolo
const FAR = asse(1340, -1909.5, 1500.5, -2037.5), HF = 2;
const PONTE_F = (() => {
  const L = FAR.l, T = [[1506, -2055.5], [1517.5, -2041.75]].map(([x, z]) => FAR.L(x, z));
  return [[[0, -1.7], [L, -1.7], ...T, [L, 1.7], [0, 1.7]]];
})();
const quotaFaro = (sotto, s) => {
  if (s >= 34) return HF;
  const [x, z] = FAR.W(0, 0), y = sotto(x, z);
  return y + (HF - y) * Math.max(0, s / 34);
};

const sulPontile = (x, z, largo = 0) => {
  const [s, t] = TER.L(x, z), [a, b] = FAR.L(x, z);
  return (s > -12 - largo && s < 224 + largo && t > -26 - largo && t < 54 + largo) || (a > 2 - largo && a < FAR.l + 22 + largo && Math.abs(b) < 3 + largo);
};

export function lignanoPrima(city) {
  // il vecchio edificio sparisce e con lui i sentieri disegnati sul mare
  city.buildings.forEach(b => {
    const r = b.rings[0];
    let x = 0, z = 0;
    for (let i = 0; i < r.length; i += 2) { x += r[i] * 2 / r.length; z += r[i + 1] * 2 / r.length; }
    const [s, t] = TER.L(x, z);
    if (s > -5 && s < 170 && t > -25 && t < 40) b.skip = true;
  });
  city.roads = city.roads.filter(r => {
    for (let i = 0; i < r.pts.length; i += 2) {
      const [s, t] = TER.L(r.pts[i], r.pts[i + 1]), [a, b] = FAR.L(r.pts[i], r.pts[i + 1]);
      if ((s > 30 && s < 230 && t > -26 && t < 55) || (a > 2 && a < FAR.l + 30 && Math.abs(b) < 6)) return false;
    }
    return true;
  });
  const sotto = city.height;
  city.height = (x, z) => {
    const [s, t] = TER.L(x, z);
    if (s > -9 && s < 223 && t > -6 && t < 53 && PONTE_T.some(p => dentro(p, s, t))) return quotaTerrazza(sotto, s, t);
    const [a, b] = FAR.L(x, z);
    if (a > 0 && a < FAR.l + 22 && Math.abs(b) < 13 && PONTE_F.some(p => dentro(p, a, b))) return quotaFaro(sotto, a);
    return sotto(x, z);
  };
  city.sottoPontili = sotto;
}

// tavolato, fascia del bordo e pali sotto un poligono del pontile
function tavolato(city, M, F, poli, quota, colore, fascia, palo, passo, spesso) {
  const su = ([s, t], giu = 0) => { const [x, z] = F.W(s, t); return [x, quota(s, t) - giu, z]; };
  const ss = poli.map(p => p[0]), tt = poli.map(p => p[1]);
  const s0 = Math.min(...ss), s1 = Math.max(...ss), t0 = Math.min(...tt), t1 = Math.max(...tt);
  // il piano, a fette lungo s così segue anche le salite
  const forma = poli.map(([s, t]) => new THREE.Vector2(s, t)), tagli = [s0];
  for (let s = s0 + 4; s < s1; s += 4) tagli.push(s);
  tagli.push(s1);
  for (let i = 0; i + 1 < tagli.length; i++) {
    const a = tagli[i], b = tagli[i + 1];
    let r = poli;
    for (const [lim, verso] of [[a, 1], [b, -1]]) {
      const out = [];
      r.forEach((p, k) => {
        const q = r[(k + 1) % r.length], dp = (p[0] - lim) * verso, dq = (q[0] - lim) * verso;
        if (dp >= 0) out.push(p);
        if (dp * dq < 0) out.push([lim, p[1] + (q[1] - p[1]) * dp / (dp - dq)]);
      });
      r = out;
    }
    if (r.length < 3) continue;
    for (const [i0, i1, i2] of THREE.ShapeUtils.triangulateShape(r.map(([s, t]) => new THREE.Vector2(s, t)), []))
      M.plain.top(su(r[i0], -0.03), su(r[i1], -0.03), su(r[i2], -0.03), rgb(i % 2 ? colore[1] : colore[0]));
  }
  forma.forEach((p, k) => {
    const q = forma[(k + 1) % forma.length], a = [p.x, p.y], b = [q.x, q.y];
    M.plain.quad(su(a, spesso), su(b, spesso), su(b), su(a), rgb(fascia));
  });
  for (let s = s0 + 1.2; s < s1; s += passo)
    for (let t = t0 + 0.6; t <= t1; t += Math.max(2, t1 - t0 - 1.2)) {
      if (!dentro(poli, s, t)) continue;
      const [x, z] = F.W(s, t), top = quota(s, t) - spesso, base = city.sottoPontili(x, z) - 1;
      if (top - base > 1.3) lathe(M.plain, x, z, base, [[palo[0], 0], [palo[0], top - base]], rgb(palo[1]), 6);
    }
}

// parapetto lungo una spezzata (e muro, per non cadere giù)
function parapetto(city, M, F, linea, quota, colore, passo = 2.4, pieno = false) {
  for (let i = 0; i + 1 < linea.length; i++) {
    const [s0, t0] = linea[i], [s1, t1] = linea[i + 1], l = Math.hypot(s1 - s0, t1 - t0), n = Math.max(1, Math.round(l / passo));
    let prima = null;
    for (let k = 0; k <= n; k++) {
      const s = s0 + (s1 - s0) * k / n, t = t0 + (t1 - t0) * k / n, [x, z] = F.W(s, t), y = quota(s, t);
      box(M.plain, x, y, z, 0.13, 1.1, 0.13, rgb(colore), F.angolo);
      if (prima)
        for (const [h, g] of pieno ? [[0, 0.9]] : [[1, 0.13], [0.55, 0.07]])
          M.plain.quad([prima[0], prima[1] + h, prima[2]], [x, y + h, z], [x, y + h + g, z], [prima[0], prima[1] + h + g, prima[2]], rgb(colore));
      prima = [x, y, z];
    }
    wallSeg(city, P(...F.W(s0, t0)), P(...F.W(s1, t1)));
  }
}

// la galleria: due pareti bianche con le grandi aperture ovali e il tetto piatto
function galleria(M, sotto) {
  const Q = (s, t, y) => { const [x, z] = TER.W(s, t); return [x, y, z]; };
  const bianco = rgb(BIANCO), ombra = rgb('#d3d0c6'), campata = 6.2;
  for (let s = 6; s + campata <= 104.5; s += campata) {
    for (const t of [-2.85, 2.85]) {
      M.plain.quad(Q(s, t, H), Q(s + 0.5, t, H), Q(s + 0.5, t, H + 2.65), Q(s, t, H + 2.65), bianco);
      M.plain.quad(Q(s + campata - 0.5, t, H), Q(s + campata, t, H), Q(s + campata, t, H + 2.65), Q(s + campata - 0.5, t, H + 2.65), bianco);
      const n = 10, ovale = k => {
        const f = k / n * 2 - 1, mezzo = 0.85 * Math.sqrt(Math.max(0, 1 - f * f));
        return [s + 0.5 + (campata - 1) * k / n, H + 1.4 - mezzo, H + 1.4 + mezzo];
      };
      for (let k = 0; k < n; k++) {
        const [a, a0, a1] = ovale(k), [b, b0, b1] = ovale(k + 1);
        M.plain.quad(Q(a, t, H - 0.35), Q(b, t, H - 0.35), Q(b, t, b0), Q(a, t, a0), bianco);
        M.plain.quad(Q(a, t, a1), Q(b, t, b1), Q(b, t, H + 2.65), Q(a, t, H + 2.65), bianco);
      }
    }
  }
  M.plain.quad(Q(6, -3.1, H + 2.67), Q(104.5, -3.1, H + 2.67), Q(104.5, 3.1, H + 2.67), Q(6, 3.1, H + 2.67), ombra);
  M.plain.quad(Q(6, -3.1, H + 2.9), Q(104.5, -3.1, H + 2.9), Q(104.5, 3.1, H + 2.9), Q(6, 3.1, H + 2.9), bianco);
  for (const t of [-3.1, 3.1]) M.plain.quad(Q(6, t, H + 2.65), Q(104.5, t, H + 2.65), Q(104.5, t, H + 2.9), Q(6, t, H + 2.9), bianco);
  // i negozi sul lato di levante, con le volticine e i pannelli solari sul tetto
  for (let k = 0; k < 5; k++) {
    const a = 80 + k * 5.4, b = a + 5.1, m = (a + b) / 2;
    M.plain.quad(Q(a, -8, H - 0.4), Q(b, -8, H - 0.4), Q(b, -8, H + 2.3), Q(a, -8, H + 2.3), bianco);
    M.plain.quad(Q(a + 0.6, -8.04, H + 0.1), Q(b - 0.6, -8.04, H + 0.1), Q(b - 0.6, -8.04, H + 1.95), Q(a + 0.6, -8.04, H + 1.95), rgb(VETRO));
    for (const e of [a, b]) M.plain.quad(Q(e, -8, H - 0.4), Q(e, -3.1, H - 0.4), Q(e, -3.1, H + 2.3), Q(e, -8, H + 2.3), ombra);
    M.plain.tri(Q(a, -8, H + 2.3), Q(b, -8, H + 2.3), Q(m, -8, H + 2.85), bianco);
    M.plain.quad(Q(a, -8, H + 2.3), Q(m, -8, H + 2.85), Q(m, -3.1, H + 2.85), Q(a, -3.1, H + 2.3), bianco);
    M.plain.quad(Q(m, -8, H + 2.85), Q(b, -8, H + 2.3), Q(b, -3.1, H + 2.3), Q(m, -3.1, H + 2.85), ombra);
    M.plain.quad(Q(a + 0.3, -7, H + 2.95), Q(b - 0.3, -7, H + 2.95), Q(b - 0.3, -3.8, H + 3.2), Q(a + 0.3, -3.8, H + 3.2), rgb('#26303f'));
  }
  M.plain.quad(Q(80, -8, H - 0.4), Q(106.7, -8, H - 0.4), Q(106.7, -2.8, H - 0.4), Q(80, -2.8, H - 0.4), ombra);
  for (let s = 5; s < 106; s += 9)
    for (const t of s > 80 ? [-6.5, 0] : [0]) {
      const [x, z] = TER.W(s, t), base = sotto(x, z) - 1;
      lathe(M.plain, x, z, base, [[0.75, 0], [0.75, H - 0.35 - base]], rgb('#3b3a38'), 8);
    }
}

// la conchiglia grande: sei spicchi a volta aperti a ventaglio sopra due piani di vetrate
// (perno, raggio, angoli e quote di creste e gole dal LiDAR; quote assolute sul mare)
function conchigliaGrande(city, M) {
  const F = (phi, r, y) => { const [x, z] = TER.W(127.5 + Math.cos(phi) * r, 4 + Math.sin(phi) * r); return [x, y, z]; };
  const rad = Math.PI / 180, da = 46 * rad, a = 138 * rad, n = 6, passo = (a - da) / n, bianco = rgb(BIANCO), legno = rgb('#b9a98c');
  const GRONDA = 11, R = 30;
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < 6; j++) {
      const f = [j / 6, (j + 1) / 6], phi = f.map(v => da + passo * (k + v)), g = f.map(v => Math.sin(Math.PI * v));
      const anelli = [i => [4, 11.25 + 0.25 * g[i]], i => [10, 11.2 + 0.4 * g[i]], i => [19, 11.6 + 0.8 * g[i]], i => [28, 12.3 + 1.1 * g[i]], i => [34 + 1.5 * g[i], 12.7 + 1.3 * g[i]]];
      for (let r = 0; r < 4; r++)
        M.plain.quad(F(phi[0], ...anelli[r](0)), F(phi[1], ...anelli[r](1)), F(phi[1], ...anelli[r + 1](1)), F(phi[0], ...anelli[r + 1](0)), j < 3 ? bianco : rgb('#dad7cd'));
      const orlo = i => anelli[4](i);
      M.plain.quad(F(phi[0], orlo(0)[0], orlo(0)[1] - 0.45), F(phi[1], orlo(1)[0], orlo(1)[1] - 0.45), F(phi[1], ...orlo(1)), F(phi[0], ...orlo(0)), bianco);
      // le vetrate: due piani e la lunetta sotto l'arco
      const vetro = rgb((k + j) % 2 ? VETRO : '#5d7b88'), mezzo = (H + GRONDA) / 2;
      const fascia = (y0, y1, c, r = R) => M.plain.quad(F(phi[0], r, y0), F(phi[1], r, y0), F(phi[1], r, y1), F(phi[0], r, y1), c);
      fascia(H, mezzo - 0.3, vetro); fascia(mezzo - 0.3, mezzo + 0.2, legno, R + 0.6); fascia(mezzo + 0.2, GRONDA - 0.5, vetro); fascia(GRONDA - 0.5, GRONDA, legno, R + 0.3);
      M.plain.quad(F(phi[0], R, GRONDA), F(phi[1], R, GRONDA), F(phi[1], R, 12.35 + 1.15 * g[1]), F(phi[0], R, 12.35 + 1.15 * g[0]), vetro);
      M.plain.tri(F(0, 0, H + 0.02), F(phi[0], R + 0.8, H + 0.02), F(phi[1], R + 0.8, H + 0.02), legno);
      fascia(H - 0.6, H + 0.02, rgb('#8f8472'), R + 0.8);
      if (j % 2 === 0) M.plain.quad(F(phi[0], R + 0.1, H), F(phi[0] + 0.008, R + 0.1, H), F(phi[0] + 0.008, R + 0.1, GRONDA), F(phi[0], R + 0.1, GRONDA), bianco);
    }
    for (const r of [14, 27]) {
      const [x, , z] = F(da + passo * (k + 0.5), r, 0), base = city.sottoPontili(x, z) - 1;
      lathe(M.plain, x, z, base, [[0.6, 0], [0.6, H - 0.5 - base]], rgb('#3b3a38'), 7);
    }
    const [x, , z] = F(da + passo * k, 30.6, 0);
    lathe(M.plain, x, z, H, [[0.42, 0], [0.42, GRONDA - H]], legno, 6);
  }
  // le due falde di fianco, che scendono, e le pareti a vetri sotto
  for (const [phi, fuori] of [[da, 41 * rad], [a, 141 * rad]]) {
    M.plain.quad(F(phi, 4, 11.25), F(phi, 34, 12.7), F(fuori, 33, 9), F(fuori, 4, 10.6), bianco);
    M.plain.quad(F(phi, 0, H), F(phi, R, H), F(phi, R, GRONDA), F(phi, 0, GRONDA), rgb('#5d7b88'));
    M.plain.quad(F(phi, 0, 7.25), F(phi, R + 0.3, 7.25), F(phi, R + 0.3, 7.75), F(phi, 0, 7.75), legno);
    M.plain.quad(F(phi, 0, GRONDA), F(phi, R, GRONDA), F(phi, R, 12.35), F(phi, 0, 11.25), bianco);
  }
}

// la conchiglia piccola: una volta a botte che si allarga e si alza verso il mare, con il fronte a vetri
function conchigliaPiccola(city, M) {
  const n = 12, S0 = 112, S1 = 141, BORDO = 6.8;
  const sezione = f => { const fuori = -10 - 9 * f; return { s: S0 + (S1 - S0) * f, t: (fuori - 1) / 2, w: (-1 - fuori) / 2 }; };
  const Q = (s, t, y) => { const [x, z] = TER.W(s, t); return [x, y, z]; };
  const punto = (f, j, k = 1) => {
    const { s, t, w } = sezione(f), th = Math.PI * j / n;
    return Q(s, t - Math.cos(th) * w * k, BORDO + Math.pow(Math.sin(th), 0.8) * (8.5 + 4.3 * f - BORDO) * k);
  };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < 4; i++) M.plain.quad(punto(i / 4, j), punto((i + 1) / 4, j), punto((i + 1) / 4, j + 1), punto(i / 4, j + 1), rgb(j < n / 2 ? BIANCO : '#dad7cd'));
    const centro = f => Q(sezione(f).s, sezione(f).t, BORDO);
    M.plain.tri(centro(0), punto(0, j), punto(0, j + 1), rgb('#d3d0c6'));
    M.plain.tri(centro(0.96), punto(0.96, j, 0.93), punto(0.96, j + 1, 0.93), rgb(j % 2 ? VETRO : '#5d7b88'));
    const a = punto(0.965, j, 0.93), c = centro(0.965);
    M.plain.quad(c, [c[0], c[1] + 0.12, c[2]], [a[0], a[1] + 0.12, a[2]], a, rgb(BIANCO));
    M.plain.quad(punto(1, j), punto(1, j + 1), punto(1, j + 1, 0.93), punto(1, j, 0.93), rgb(BIANCO));
  }
  // le pareti fra il piano e l'imposta della volta: vetri di fronte, bianche attorno
  const angoli = [[0, 0], [1, 0], [1, n], [0, n]].map(([f, j]) => punto(f, j));
  angoli.forEach((p, i) => {
    const q = angoli[(i + 1) % 4];
    M.plain.quad([p[0], H, p[2]], [q[0], H, q[2]], q, p, rgb(i === 1 ? VETRO : BIANCO));
    M.plain.quad([p[0], H - 0.5, p[2]], [q[0], H - 0.5, q[2]], [q[0], H, q[2]], [p[0], H, p[2]], rgb('#8f8472'));
  });
  M.plain.quad(...angoli.map(p => [p[0], H, p[2]]), rgb('#b9a98c'));
  for (const f of [0.15, 0.55, 0.92])
    for (const k of [-0.8, 0.8]) {
      const { s, t, w } = sezione(f), [x, z] = TER.W(s, t + k * w), base = city.sottoPontili(x, z) - 1;
      lathe(M.plain, x, z, base, [[0.65, 0], [0.65, H - 0.4 - base]], rgb('#3b3a38'), 7);
    }
}

function terrazza(city, M) {
  const quota = (s, t) => quotaTerrazza(city.sottoPontili, s, t);
  PONTE_T.forEach((p, i) => tavolato(city, M, TER, p, quota, ['#cbb590', '#c5ae88'], '#8f8472', [0.34, '#33312e'], i === 0 ? 1000 : 6, 0.55));
  for (const b of BORDI_T) parapetto(city, M, TER, b, b.length === 5 ? () => H : quota, '#dcd8cc');
  galleria(M, city.sottoPontili);
  conchigliaGrande(city, M);
  conchigliaPiccola(city, M);
  // la vasca in fondo al pontile largo
  const Q = (s, t, y) => { const [x, z] = TER.W(s, t); return [x, y, z]; };
  M.plain.quad(Q(200, 37.5, H + 0.2), Q(218, 37.5, H + 0.2), Q(218, 48.5, H + 0.2), Q(200, 48.5, H + 0.2), rgb('#57c4c0'));
  for (const [a, b] of [[[200, 37.5], [218, 37.5]], [[218, 37.5], [218, 48.5]], [[218, 48.5], [200, 48.5]], [[200, 48.5], [200, 37.5]]])
    M.plain.quad(Q(...a, H), Q(...b, H), Q(...b, H + 0.55), Q(...a, H + 0.55), rgb(BIANCO));
  // la guglia sulla passerella stretta
  const [x, z] = TER.W(192, 6), base = city.sottoPontili(x, z) - 1;
  lathe(M.plain, x, z, base, [[1.5, 0], [1.5, H - base], [2.1, H + 0.3 - base], [2.1, H + 0.9 - base]], rgb('#3b3a38'), 10);
  lathe(M.plain, x, z, H + 0.9, [[1, 0], [0.7, 1], [0.55, 6], [0.8, 6.3], [0.35, 6.8], [0.18, 12], [0.02, 16]], rgb('#2e3136'), 8);
  wallSeg(city, P(...TER.W(190.6, 6)), P(...TER.W(193.4, 6)));
}

// la torretta quadrata rossa: base larga, cornici, tetto a pagoda e lanterna
function faro(city, M) {
  const quota = (s) => quotaFaro(city.sottoPontili, s);
  for (const p of PONTE_F) tavolato(city, M, FAR, p, quota, ['#8d7058', '#856950'], '#5c4434', [0.17, '#cfc8b6'], 5.5, 0.3);
  const orlo = PONTE_F[0];
  parapetto(city, M, FAR, orlo, quota, '#7c4430', 2);
  const [x, z] = [1512, -2044], K = 0.71, ang = FAR.angolo, rosso = rgb('#c22c22'), scuro = rgb('#8e1f19');
  const spigolo = (k, r, y) => { const th = ang + Math.PI / 4 + k * Math.PI / 2; return [x + Math.cos(th) * r * 1.08 * Math.SQRT2, HF + y * K, z + Math.sin(th) * r * 1.08 * Math.SQRT2]; };
  const profilo = [[1.75, 0], [1.75, 0.55], [1.45, 0.65], [1.3, 3.7], [1.55, 3.8], [1.6, 4.1], [1.35, 4.2], [1.55, 4.3], [1, 4.75], [0.6, 5.3], [0.45, 5.9], [0.01, 6]];
  for (let i = 0; i + 1 < profilo.length; i++)
    for (let k = 0; k < 4; k++) M.plain.quad(spigolo(k, ...profilo[i]), spigolo(k + 1, ...profilo[i]), spigolo(k + 1, ...profilo[i + 1]), spigolo(k, ...profilo[i + 1]), i === 4 || i === 6 ? scuro : rosso);
  // la porta verso il pontile, la lanterna e il traliccio di fianco
  const Q = (s, t, y) => [x + Math.cos(ang) * s - Math.sin(ang) * t, HF + y * K, z + Math.sin(ang) * s + Math.cos(ang) * t];
  M.plain.quad(Q(-1.47, -0.45, 0.65), Q(-1.47, 0.45, 0.65), Q(-1.36, 0.45, 2.6), Q(-1.36, -0.45, 2.6), scuro);
  lathe(M.plain, x, z, HF + 5.9 * K, [[0.3, 0], [0.3, 0.5], [0.4, 0.55], [0.05, 0.85]], rgb('#e8ecec'), 10);
  for (const t of [-2.1, -1.7]) box(M.plain, ...Q(0, t, 1.2), 0.07, 4.2 * K, 0.07, rgb('#d8d8d4'), ang);
  for (let y = 1.6; y < 5.4; y += 0.6) box(M.plain, ...Q(0, -1.9, y), 0.06, 0.06, 0.4, rgb('#d8d8d4'), ang);
  for (let k = 0; k < 4; k++) wallSeg(city, P(spigolo(k, 1.8, 0)[0], spigolo(k, 1.8, 0)[2]), P(spigolo(k + 1, 1.8, 0)[0], spigolo(k + 1, 1.8, 0)[2]));
  // le bricole bianche attorno alla piattaforma
  for (const [dx, dz] of [[-8, -12], [-2, -12.5], [8, -8], [11, 3], [15, -1], [2, 9]]) {
    lathe(M.plain, x + dx, z + dz, -1, [[0.18, 0], [0.18, 4.2], [0.02, 4.3]], rgb('#e6e3d8'), 6);
    lathe(M.plain, x + dx, z + dz, 2.6, [[0.2, 0], [0.2, 0.25]], rgb('#2d2d2d'), 6);
  }
}

function fontana(city, M) {
  const [x, z] = FONTANA, y = city.height(x, z);
  lathe(M.stone, x, z, y, [[6.2, 0], [6.2, 0.55], [5.6, 0.6], [5.6, 0.3]], rgb('#d5d1c4'), 24);
  lathe(M.plain, x, z, y + 0.3, [[5.6, 0], [0.1, 0.02]], rgb('#5fa8c4'), 24);
  lathe(M.stone, x, z, y + 0.3, [[1, 0], [0.45, 0.4], [0.35, 1.5], [1.5, 1.8], [0.2, 2], [0.15, 2.8], [0.02, 2.9]], rgb('#d5d1c4'), 14);
}

// file di ombrelloni sulle spiagge grandi, un colore per ogni stabilimento;
// divisi a riquadri, così la scheda disegna solo quelli inquadrati
function ombrelloni(city, scene) {
  const colori = ['#2f6fb5', '#d8483c', '#f0c33c', '#3f9a66', '#e8822f', '#e9e6dc'];
  const riquadri = new Map();
  for (const a of city.areas) {
    if (a.kind !== 'sand') continue;
    const [x0, z0, x1, z1] = a.box;
    if ((x1 - x0) * (z1 - z0) < 6000) continue;                  // le buche del golf restano vuote
    const anelli = a.rings, nella = (x, z) => anelli.reduce((n, r) => {
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
        if (r[i + 1] > z !== r[j + 1] > z && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) n = !n;
      return n;
    }, false);
    for (let x = Math.ceil(x0 / 7) * 7; x < x1; x += 7)
      for (let z = Math.ceil(z0 / 7) * 7; z < z1; z += 7) {
        if (sulPontile(x, z, 3) || !nella(x, z) || !nella(x + 3, z + 3) || !nella(x - 3, z - 3)) continue;
        const k = `${Math.floor(x / 280)},${Math.floor(z / 280)}`;
        if (!riquadri.has(k)) riquadri.set(k, new Map());
        riquadri.get(k).set(`${x},${z}`, [x, z]);
      }
  }
  const telo = new THREE.ConeGeometry(1.45, 0.6, 8, 1, true).translate(0, 2.25, 0);
  const palo = new THREE.CylinderGeometry(0.04, 0.04, 2.2, 3, 1, true).translate(0, 1.1, 0);
  const stoffa = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading: true }), legno = new THREE.MeshLambertMaterial({ color: '#d9d5cc' });
  const posa = new THREE.Object3D(), tinta = new THREE.Color();
  for (const posti of riquadri.values()) {
    const tetti = new THREE.InstancedMesh(telo, stoffa, posti.size), pali = new THREE.InstancedMesh(palo, legno, posti.size);
    let n = 0;
    for (const [x, z] of posti.values()) {
      posa.position.set(x, city.height(x, z), z); posa.updateMatrix();
      tetti.setMatrixAt(n, posa.matrix); pali.setMatrixAt(n, posa.matrix);
      tetti.setColorAt(n, tinta.set(colori[Math.abs(Math.floor((x - z) / 190)) % colori.length]));
      n++;
    }
    for (const m of [tetti, pali]) { m.computeBoundingSphere(); scene.add(m); }
  }
}

export function lignano(city, M, scene) {
  terrazza(city, M);
  faro(city, M);
  fontana(city, M);
  ombrelloni(city, scene);
  for (const [x, z, r] of [[770, -1760, 130], [1330, -1930, 120]]) barche(city, M, x, z, r);
}
