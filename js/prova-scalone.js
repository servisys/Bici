// La salita a piedi al Castello, dopo la scalinata del gioco: dalla cima si gira a sinistra e si sale
// fino al piazzale, e a metà si stacca il ramo a destra verso l'ingresso. Il percorso è quello di
// OpenStreetMap, le quote quelle del rilievo. OpenStreetMap lì segna gradini, ma disegnati come
// rampe di scale si compenetravano: sono vialetti in pendenza. Per ora solo nella prova
import { rgb } from './geom.js';
import { segmentDistance } from './data.js';
import { SCALA, sullaScala, inScala } from './salita.js';

const MEZZA = 1.5;                                              // mezza larghezza delle rampe
const PAVIMENTO = rgb('#b9b4a8');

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

  // distanza in pianta dalle rampe e quota lì. Dove due rampe (o il pianerottolo) sono vicine le quote
  // si mediano: scegliendo solo la più vicina, al bivio il suolo faceva punte e scalini
  const vicino = (x, z) => {
    const da = vie.map(v => {
      let d = Infinity, y = 0;
      for (let i = 1; i < v.pts.length; i++) {
        const q = segmentDistance(x, z, ...v.pts[i - 1], ...v.pts[i]);
        if (q.d < d) { d = q.d; y = v.quota(v.len[i - 1] + Math.hypot(q.x - v.pts[i - 1][0], q.z - v.pts[i - 1][1])); }
      }
      return { d, y };
    });
    da.push({ d: Math.max(0, Math.hypot(x - su[0][0], z - su[0][1]) - 1), y: SCALA.cima });      // il pianerottolo è più largo
    let somma = 0, pesi = 0;
    for (const { d, y } of da) { const w = 1 / (d + 0.4) ** 4; somma += y * w; pesi += w; }
    return { d: Math.min(...da.map(c => c.d)), y: somma / pesi };
  };
  const rifai = (f, sotto) => (x, z) => {
    const y = f(x, z);
    if (x < -2 || x > 62 || z < -148 || z > -92 || inScala(x, z)) return y;
    const q = vicino(x, z), w = Math.max(0, Math.min(1, (MEZZA + 3.2 - q.d) / 2.4));
    return w ? y + (q.y - sotto - y) * w : y;
  };
  G.ground = rifai(G.ground, 0);
  G.height = rifai(G.height, 0);
  // qui non stanno muri, alberi e cespugli
  G.sentiero = (x, z, largo = 0.6) => x > -2 && x < 62 && z > -148 && z < -92 && vicino(x, z).d < MEZZA + largo;
  return vie;
}

// Vialetti lastricati che seguono il suolo, senza gradini: il percorso è quello che si cammina
export function disegnaScalone(vie, M, G) {
  const su = (x, z, alza) => [x, G.height(x, z) + alza, z];
  vie.forEach((v, quale) => {
    const alza = 0.1 + quale * 0.006;                           // al bivio le due fasce non sfarfallano
    // il primo comincia dove finiscono i gradini del gioco
    const pts = quale ? v.pts : [sullaScala(Math.hypot(SCALA.b[0] - SCALA.a[0], SCALA.b[1] - SCALA.a[1]) - 0.15, 0), ...v.pts];
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az);
      const nx = -(bz - az) / l, nz = (bx - ax) / l, n = Math.ceil(l / 0.5), larghi = 4;
      const P = (k, j) => {
        const off = (j / larghi - 0.5) * 2 * MEZZA;
        const p = su(ax + (bx - ax) * k / n + nx * off, az + (bz - az) * k / n + nz * off, alza);
        // il pianerottolo è in piano e si sovrappone all'ultimo gradino: senza fessure in cui cadere
        if (!quale && i === 1) p[1] = SCALA.cima + alza;
        return p;
      };
      for (let k = 0; k < n; k++)
        for (let j = 0; j < larghi; j++)
          M.stone.quad(P(k, j), P(k + 1, j), P(k + 1, j + 1), P(k, j + 1), PAVIMENTO);
      // le svolte restano piene
      if (i < pts.length - 1)
        for (let k = 0; k < 16; k++) {
          const t = k / 16 * Math.PI * 2, u = (k + 1) / 16 * Math.PI * 2;
          M.stone.tri(su(bx, bz, alza - 0.003), su(bx + Math.cos(t) * MEZZA, bz + Math.sin(t) * MEZZA, alza - 0.003),
            su(bx + Math.cos(u) * MEZZA, bz + Math.sin(u) * MEZZA, alza - 0.003), PAVIMENTO);
        }
    }
  });
}
