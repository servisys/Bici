// La salita a piedi al Castello, dopo la scalinata del gioco: dalla cima si gira a sinistra e si sale
// fino al piazzale, e a metà si stacca il ramo a destra verso l'ingresso. Il percorso è quello di
// OpenStreetMap, le quote quelle del rilievo. Lì OpenStreetMap segna gradini: rampe dritte fra un
// ripiano piano e l'altro (a ogni svolta e al bivio), così non si compenetrano. Per ora solo nella prova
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

// mezza lunghezza dei ripiani lungo la via: più grande al bivio, niente in fondo
const RIPIANO = 1.7, BIVIO = 2.4, ALZATA = 0.16;

// l'inviluppo convesso dei punti di un ripiano
function inviluppo(punti) {
  const p = [...punti].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const giro = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const meta = q => q.reduce((h, v) => { while (h.length > 1 && giro(h.at(-2), h.at(-1), v) <= 0) h.pop(); h.push(v); return h; }, []).slice(0, -1);
  return [...meta(p), ...meta([...p].reverse())];
}
const dentro = (poli, x, z) => poli.every(([ax, az], i) => {
  const [bx, bz] = poli[(i + 1) % poli.length];
  return (bx - ax) * (z - az) - (bz - az) * (x - ax) >= -1e-6;
});

// Rampe e ripiani delle due vie: le quote dei ripiani vengono dal profilo del rilievo
function gradinate(vie) {
  const ripiani = new Map(), rampe = [];
  const nodo = (p, y, mezzo) => {
    const k = p.join();
    if (!ripiani.has(k)) ripiani.set(k, { p, y, mezzo, punti: [p] });
    return ripiani.get(k);
  };
  for (const v of vie) for (let i = 1; i < v.pts.length; i++) {
    const [ax, az] = v.pts[i - 1], [bx, bz] = v.pts[i], l = Math.hypot(bx - ax, bz - az);
    const mezzo = (p, s) => String(p) === String(vie[1].pts[0]) ? BIVIO : s ? RIPIANO : 0;
    const a = nodo(v.pts[i - 1], v.quota(v.len[i - 1]), mezzo(v.pts[i - 1], true));
    const b = nodo(v.pts[i], v.quota(v.len[i]), mezzo(v.pts[i], i < v.pts.length - 1));
    // se i due ripiani sono vicini si accorciano: alle pedate serve il loro spazio (almeno 28 cm l'una)
    const posto = l - Math.ceil(Math.abs(b.y - a.y) / ALZATA) * 0.28;
    const k = Math.min(1, Math.max(0.8, posto) / (a.mezzo + b.mezzo || 1));
    const ux = (bx - ax) / l, uz = (bz - az) / l, da = a.mezzo * k, fino = l - b.mezzo * k;
    const qui = (s, lato) => [ax + ux * s - uz * lato, az + uz * s + ux * lato];
    for (const lato of [-MEZZA, MEZZA]) { a.punti.push(qui(da, lato)); b.punti.push(qui(fino, lato)); }
    const salto = b.y - a.y, lungo = fino - da;
    if (lungo > 0.05) rampe.push({ a: a.y, salto, da, lungo, ux, uz, ax, az, qui,
      n: Math.abs(salto) < 0.08 ? 1 : Math.max(1, Math.min(Math.round(Math.abs(salto) / ALZATA), Math.floor(lungo / 0.28))) });
  }
  // il primo ripiano comincia dove finiscono i gradini del gioco
  const fine = Math.hypot(SCALA.b[0] - SCALA.a[0], SCALA.b[1] - SCALA.a[1]) - 0.15;
  ripiani.get(vie[0].pts[0].join()).punti.push(sullaScala(fine, -MEZZA), sullaScala(fine, MEZZA));
  for (const r of ripiani.values()) r.poli = inviluppo(r.punti);
  // quota del gradino k (1..n): l'ultimo è alla pari col ripiano di arrivo
  const alto = (r, k) => r.a + r.salto * k / r.n;
  const quota = (x, z) => {
    for (const r of ripiani.values()) if (dentro(r.poli, x, z)) return r.y;
    for (const r of rampe) {
      const s = (x - r.ax) * r.ux + (z - r.az) * r.uz - r.da, lato = -(x - r.ax) * r.uz + (z - r.az) * r.ux;
      if (s >= 0 && s <= r.lungo && Math.abs(lato) <= MEZZA) return alto(r, Math.min(r.n, Math.floor(s / r.lungo * r.n) + 1));
    }
    return null;
  };
  return { ripiani: [...ripiani.values()], rampe, quota, alto };
}

// Prepara il suolo: sotto i gradini il colle si abbassa e ci si raccorda; si cammina sulla quota
// del gradino o del ripiano. Va chiamata prima di costruire i monumenti
export function pianoScalone(G) {
  const [su, ramo] = VIE();
  const vie = [profilo(su, SCALA.cima, G.slope0)];
  const bivio = vie[0].quota(vie[0].len[3]);                   // il quarto punto è il bivio
  vie.push(profilo(ramo, bivio, G.slope0));
  const scale = gradinate(vie);

  const vicino = (x, z) => {
    const da = vie.map(v => {
      let d = Infinity, y = 0;
      for (let i = 1; i < v.pts.length; i++) {
        const q = segmentDistance(x, z, ...v.pts[i - 1], ...v.pts[i]);
        if (q.d < d) { d = q.d; y = v.quota(v.len[i - 1] + Math.hypot(q.x - v.pts[i - 1][0], q.z - v.pts[i - 1][1])); }
      }
      return { d, y };
    });
    da.push({ d: Math.max(0, Math.hypot(x - su[0][0], z - su[0][1]) - 1), y: SCALA.cima });
    let somma = 0, pesi = 0;
    for (const { d, y } of da) { const w = 1 / (d + 0.4) ** 4; somma += y * w; pesi += w; }
    return { d: Math.min(...da.map(c => c.d)), y: somma / pesi };
  };
  const fuori = (x, z) => x < -2 || x > 62 || z < -148 || z > -92 || inScala(x, z);
  const rifai = (f, cammina) => (x, z) => {
    const y = f(x, z);
    if (fuori(x, z)) return y;
    const gradino = scale.quota(x, z);
    if (cammina && gradino !== null) return gradino;
    const q = vicino(x, z), w = Math.max(0, Math.min(1, (MEZZA + 3.2 - q.d) / 2.4));
    return w ? y + (q.y - (gradino === null ? 0 : 0.35) - y) * w : y;
  };
  G.ground = rifai(G.ground, false);
  G.height = rifai(G.height, true);
  // qui non stanno muri, alberi e cespugli
  G.sentiero = (x, z, largo = 0.6) => x > -2 && x < 62 && z > -148 && z < -92 && vicino(x, z).d < MEZZA + largo;
  return scale;
}

// Gradini e ripiani come li si cammina
export function disegnaScalone({ ripiani, rampe, alto }, M) {
  const ALZA = rgb('#8f8a80');
  const fianco = (p, q, y) => {                                 // dalla pedata fin sotto il colle, nei due versi
    M.stone.quad([p[0], y - 0.9, p[1]], [q[0], y - 0.9, q[1]], [q[0], y, q[1]], [p[0], y, p[1]], ALZA);
    M.stone.quad([q[0], y - 0.9, q[1]], [p[0], y - 0.9, p[1]], [p[0], y, p[1]], [q[0], y, q[1]], ALZA);
  };
  const piano = (punti, y, colore) => {
    const p = punti.map(([x, z]) => [x, y, z]);
    for (let i = 1; i < p.length - 1; i++) { M.stone.tri(p[0], p[i], p[i + 1], colore); M.stone.tri(p[0], p[i + 1], p[i], colore); }
  };
  for (const r of rampe) for (let k = 1; k <= r.n; k++) {
    const s = r.da + r.lungo * (k - 1) / r.n, t = r.da + r.lungo * k / r.n, y = alto(r, k);
    const a = r.qui(s, -MEZZA), b = r.qui(s, MEZZA), c = r.qui(t, MEZZA), d = r.qui(t, -MEZZA);
    piano([a, b, c, d], y, PAVIMENTO);
    fianco(a, b, y); fianco(b, c, y); fianco(d, a, y);
  }
  for (const r of ripiani) {
    piano(r.poli, r.y + 0.005, PAVIMENTO);
    r.poli.forEach((p, i) => fianco(p, r.poli[(i + 1) % r.poli.length], r.y));
  }
}
