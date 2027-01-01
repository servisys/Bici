// La salita a piedi al Castello, dopo la scalinata del gioco: dalla cima si gira a sinistra e si sale
// fino al piazzale, e a metà si stacca il ramo a destra verso l'ingresso. Il percorso è quello dei
// gradini e vialetti di OpenStreetMap, le quote quelle del rilievo. Per ora solo nella prova
import { box, lathe, rgb } from './geom.js';
import { segmentDistance } from './data.js';
import { SCALA, sullaScala, inScala } from './salita.js';

const MEZZA = 1.5;                                              // mezza larghezza delle rampe
const GRADINO = rgb('#8f8a80'), PEDATA = rgb('#b9b4a8'), CORDOLO = rgb('#b5ac9a');

// il pianerottolo in cima alla prima scalinata
function capo() {
  const lungo = Math.hypot(SCALA.b[0] - SCALA.a[0], SCALA.b[1] - SCALA.a[1]);
  return sullaScala(lungo + 1.4, 0);
}
const VIE = () => [
  [capo(), [30.8, -103], [25.3, -106.5], [22.3, -109.6], [20.4, -113.8], [15.1, -116.9], [10.7, -123.8], [8.9, -130.1], [8.9, -135.8], [5.5, -142]],
  [[22.3, -109.6], [31.8, -115.5], [53.8, -129.4], [52.6, -131.6]],      // il ramo verso l'ingresso
];

// quota lungo la via: il rilievo, senza mai scendere, fra le due quote date agli estremi
function profilo(pts, y0, rilievo) {
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const tutta = len.at(-1);
  const punto = s => {
    let i = 1;
    while (i < pts.length - 1 && len[i] < s) i++;
    const t = Math.max(0, Math.min(1, (s - len[i - 1]) / (len[i] - len[i - 1])));
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
  };
  const n = Math.ceil(tutta), fine = Math.max(y0, rilievo(...pts.at(-1)));
  let q = Array.from({ length: n + 1 }, (_, k) => Math.max(y0, Math.min(fine, rilievo(...punto(k * tutta / n)))));
  q[0] = y0; q[n] = fine;
  for (let k = 1; k <= n; k++) q[k] = Math.max(q[k], q[k - 1]);
  for (let giro = 0; giro < 12; giro++) q = q.map((v, k) => k && k < n ? (q[k - 1] + 2 * v + q[k + 1]) / 4 : v);
  const quota = s => {
    const g = Math.max(0, Math.min(n - 0.001, s / tutta * n)), i = Math.floor(g);
    return q[i] + (q[i + 1] - q[i]) * (g - i);
  };
  return { pts, len, tutta, punto, quota };
}

// Prepara il suolo: in piano di traverso lungo le rampe, raccordato al colle. Va chiamata prima
// di costruire i monumenti
export function pianoScalone(G) {
  const [su, ramo] = VIE();
  const vie = [profilo(su, SCALA.cima, G.slope0)];
  const bivio = vie[0].quota(vie[0].len[3]);                   // il quarto punto è il bivio
  vie.push(profilo(ramo, bivio, G.slope0));

  const vicino = (x, z) => {                                    // distanza dalle rampe e quota lì
    let d = Infinity, y = 0;
    for (const v of vie)
      for (let i = 1; i < v.pts.length; i++) {
        const q = segmentDistance(x, z, ...v.pts[i - 1], ...v.pts[i]);
        if (q.d < d) { d = q.d; y = v.quota(v.len[i - 1] + Math.hypot(q.x - v.pts[i - 1][0], q.z - v.pts[i - 1][1])); }
      }
    const c = Math.hypot(x - su[0][0], z - su[0][1]) - 1;       // il pianerottolo è più largo
    return c < d ? { d: Math.max(0, c), y: SCALA.cima } : { d, y };
  };
  const rifai = (f, sotto) => (x, z) => {
    const y = f(x, z);
    if (x < -2 || x > 62 || z < -148 || z > -92 || inScala(x, z, 0.3)) return y;
    const q = vicino(x, z), w = Math.max(0, Math.min(1, (MEZZA + 3.2 - q.d) / 2.4));
    return w ? y + (q.y - sotto - y) * w : y;
  };
  G.ground = rifai(G.ground, 0.15);
  G.height = rifai(G.height, 0);
  // qui non stanno muri, alberi e cespugli
  G.sentiero = (x, z, largo = 0.6) => x > -2 && x < 62 && z > -148 && z < -92 && vicino(x, z).d < MEZZA + largo;
  return vie;
}

export function disegnaScalone(vie, M) {
  const [su] = vie.map(v => v.pts);
  const fuori = (x, z, quale) => vie.every((v, k) => k === quale || v.pts.every((p, i) => !i || segmentDistance(x, z, ...v.pts[i - 1], ...p).d > MEZZA + 0.1))
    && Math.hypot(x - su[0][0], z - su[0][1]) > 2.6;
  const disco = (x, z, y, r) => {
    lathe(M.stone, x, z, y - 1.2, [[r, 0], [r, 1.17], [0.01, 1.17]], GRADINO, 14);
    lathe(M.plain, x, z, y - 0.04, [[r, 0], [r, 0.035], [0.01, 0.035]], PEDATA, 14);
  };
  disco(...su[0], SCALA.cima, 1.4);       // comincia dove finiscono i gradini: più largo li copriva
  vie.forEach((v, quale) => {
    for (let i = 1; i < v.pts.length; i++) {
      const [ax, az] = v.pts[i - 1], [bx, bz] = v.pts[i], l = v.len[i] - v.len[i - 1];
      const ux = (bx - ax) / l, uz = (bz - az) / l, turn = Math.atan2(uz, ux), n = Math.ceil(l / 0.45), passo = l / n;
      for (let k = 0; k < n; k++) {
        const s = (k + 0.5) * passo, x = ax + ux * s, z = az + uz * s, y = v.quota(v.len[i - 1] + s + passo / 2);
        box(M.stone, x, y - 1.2, z, passo + 0.02, 1.14, MEZZA * 2, GRADINO, turn);
        box(M.plain, x - ux * 0.03, y - 0.06, z - uz * 0.03, passo + 0.05, 0.06, MEZZA * 2, PEDATA, turn);
        for (const lato of [-1, 1]) {
          const cx = x - uz * lato * (MEZZA + 0.12), cz = z + ux * lato * (MEZZA + 0.12);
          if (fuori(cx, cz, quale)) box(M.stone, cx, y - 1.2, cz, passo + 0.03, 1.38, 0.24, CORDOLO, turn);
        }
      }
      if (i < v.pts.length - 1) disco(bx, bz, v.quota(v.len[i]), MEZZA);     // le curve restano piene
    }
  });
}
