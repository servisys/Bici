// La salita al Castello da Piazza Libertà. La maglia del terreno (LiDAR, 25 m) prende anche il pendio
// ai lati della strada: qui la carreggiata viene messa in piano di traverso, alla quota misurata
// lungo la mezzeria, e a sinistra dopo l'arco sale la scalinata in pietra del colle.
import { box, lathe, rgb } from './geom.js';
import { segmentDistance, bbox } from './data.js';
import { TOP, SHAPE } from './liberta.js';

// mezzeria della strada, da Piazza Libertà fin dove il pendio di traverso sparisce
const ASSE = [[-6, -50], [10, -68], [17, -76], [22, -80], [29, -80], [39, -82], [52, -87], [59, -91], [66, -98],
  [82, -116], [88, -126], [91, -131], [92, -139], [92, -146], [91, -152], [88, -157], [72, -178], [52, -199]];
const PIANO = 4.6, RACCORDO = 4.5;          // mezza larghezza in piano e fascia di raccordo col colle
// scalinata: piede, cima, mezza larghezza
export const SCALA = { a: [25.2, -85.6], b: [35.5, -99.5], half: 1.6 };
const LEN = Math.hypot(SCALA.b[0] - SCALA.a[0], SCALA.b[1] - SCALA.a[1]);
const U = [(SCALA.b[0] - SCALA.a[0]) / LEN, (SCALA.b[1] - SCALA.a[1]) / LEN], DESTRA = [-U[1], U[0]];
// punto della scalinata: s metri dal piede, off metri verso destra
export const sullaScala = (s, off) => [SCALA.a[0] + U[0] * s + DESTRA[0] * off, SCALA.a[1] + U[1] * s + DESTRA[1] * off];
// lo slargo davanti al piede, con la fontanella: niente muro sul ciglio della strada
export const inSlargo = (x, z) => Math.hypot(x - 23.6, z + 84.4) < 3.6;
export function inScala(x, z, margine = 0) {
  const dx = x - SCALA.a[0], dz = z - SCALA.a[1], s = dx * U[0] + dz * U[1], off = dx * DESTRA[0] + dz * DESTRA[1];
  return s > (margine > 0.9 ? 0 : -margine) && s < LEN + margine && Math.abs(off) < SCALA.half + margine;      // al piede nessun margine
}

const clamp = v => Math.max(0, Math.min(1, v));
function inPiazza(x, z) {
  let odd = false;
  for (let i = 0, j = SHAPE.length - 1; i < SHAPE.length; j = i++) {
    const [ax, az] = SHAPE[i], [bx, bz] = SHAPE[j];
    if ((az > z) !== (bz > z) && x < ax + (z - az) / (bz - az) * (bx - ax)) odd = !odd;
  }
  return odd;
}

export function setSalita(city) {
  const ground = city.ground;
  // il vialetto a gradini lungo il muro della piazza nei dati: sul posto è selciato continuo
  city.roads = city.roads.filter(r => !(r.type === 6 && Math.hypot(r.pts[0] + 10, r.pts[1] + 38) < 3));
  // il sentiero che parte dall'arco è la scalinata: il nastro di selciato ricomincia in cima
  const inizia = (r, x, z) => Math.hypot(r.pts[0] - x, r.pts[1] - z) < 1.5;
  for (const r of city.roads) if (r.type === 6 && inizia(r, 22, -80)) { r.pts = r.pts.slice(2); r.box = bbox(r.pts); }
  // la salita è spezzata in due tratti: uniti, il bordo chiaro non attraversa più il selciato sotto l'arco
  const basso = city.roads.find(r => r.type === 4 && inizia(r, 10, -68) && r.pts.length === 4 && Math.hypot(r.pts[2] - 17, r.pts[3] + 76) < 1.5), alto = city.roads.find(r => r.type === 4 && inizia(r, 17, -76));
  if (basso && alto) {
    const tutti = [...basso.pts, ...alto.pts.slice(2)];
    alto.pts = Array.isArray(alto.pts) ? tutti : new alto.pts.constructor(tutti);
    alto.box = bbox(alto.pts);
    city.roads = city.roads.filter(r => r !== basso);
  }
  const len = [0];
  for (let i = 1; i < ASSE.length; i++) len.push(len[i - 1] + Math.hypot(ASSE[i][0] - ASSE[i - 1][0], ASSE[i][1] - ASSE[i - 1][1]));
  const total = len[len.length - 1];
  const punto = s => {
    let i = 1;
    while (i < ASSE.length - 1 && len[i] < s) i++;
    const t = clamp((s - len[i - 1]) / (len[i] - len[i - 1]));
    return [ASSE[i - 1][0] + (ASSE[i][0] - ASSE[i - 1][0]) * t, ASSE[i - 1][1] + (ASSE[i][1] - ASSE[i - 1][1]) * t];
  };
  // profilo: quote del rilievo sulla mezzeria, ogni 2 m. La strada sale sempre: le discese
  // (muri, arco, rumore) si mediano con i punti vicini, poi si ammorbidisce senza mai scendere
  const raw = [];
  for (let s = 0; s <= total + 2; s += 2) raw.push(city.slope0(...punto(Math.min(s, total))));
  const blocchi = [];
  for (const h of raw) {
    let b = { sum: h, n: 1 };
    while (blocchi.length && blocchi[blocchi.length - 1].sum / blocchi[blocchi.length - 1].n >= b.sum / b.n) {
      const a = blocchi.pop();
      b = { sum: a.sum + b.sum, n: a.n + b.n };
    }
    blocchi.push(b);
  }
  const crescente = blocchi.flatMap(b => Array(b.n).fill(b.sum / b.n));
  const R = 7, N = crescente.length;
  // oltre gli estremi il profilo si prolunga a specchio: la media resta crescente e gli estremi fermi
  const at = k => k < 0 ? 2 * crescente[0] - crescente[-k] : k >= N ? 2 * crescente[N - 1] - crescente[2 * (N - 1) - k] : crescente[k];
  const profilo = crescente.map((_, i) => {
    let sum = 0;
    for (let k = -R; k <= R; k++) sum += at(i + k) * (R + 1 - Math.abs(k));
    return sum / (R + 1) ** 2;
  });
  const quota = s => {
    const g = Math.max(0, Math.min(profilo.length - 1.001, s / 2)), i = Math.floor(g);
    return profilo[i] + (profilo[i + 1] - profilo[i]) * (g - i);
  };
  const strada = (x, z) => {
    const y = ground(x, z);
    if (x < -18 || x > 104 || z < -212 || z > -38) return y;
    let d = Infinity, s = 0;
    for (let i = 1; i < ASSE.length; i++) {
      const q = segmentDistance(x, z, ...ASSE[i - 1], ...ASSE[i]);
      if (q.d < d) { d = q.d; s = len[i - 1] + Math.hypot(q.x - ASSE[i - 1][0], q.z - ASSE[i - 1][1]); }
    }
    // davanti al piede della scalinata lo slargo resta in piano con la strada
    // agli estremi il raccordo è graduale ai lati, ma la carreggiata segue sempre il profilo
    const capi = Math.max(clamp((3.6 - d) / 0.6), clamp(s / 8) * clamp((total - s) / 14));
    let w = inSlargo(x, z) ? 1 : clamp((PIANO + RACCORDO - d) / RACCORDO) * capi;
    if (!w) return y;
    // sotto il piano della piazza il terreno resta nascosto dal pavimento
    if (inPiazza(x, z)) return d < PIANO ? Math.max(y, Math.min(quota(s), TOP - 0.1)) : y;
    return y + (quota(s) - y) * w;
  };
  // la scalinata: un piano inclinato tra la quota della strada e il terreno in cima
  const piede = strada(...SCALA.a), cima = Math.max(piede + 5, ground(...SCALA.b));
  Object.assign(SCALA, { piede, cima });
  city.ground = (x, z) => {
    if (!inScala(x, z, 1.2)) return strada(x, z);
    const s = (x - SCALA.a[0]) * U[0] + (z - SCALA.a[1]) * U[1];
    return piede + (cima - piede) * clamp((s - 1.2) / LEN) - 0.1;      // sempre sotto i gradini
  };
}

const STONE = rgb('#b5ac9a'), MURO = rgb('#d6d0c2'), GRADINO = rgb('#8f8a80'), PEDATA = rgb('#b9b4a8'), MARMO = rgb('#e8e3d6'), IRON = rgb('#17181a');

export function scalinata(city, M, foliage) {
  const { piede, cima, half } = SCALA;
  const turn = Math.atan2(U[1], U[0]), rise = cima - piede, n = Math.ceil(rise / 0.18), passo = LEN / n;
  for (let k = 0; k < n; k++) {
    const [x, z] = sullaScala((k + 0.5) * passo, 0), top = piede + rise * (k + 1) / n;
    box(M.stone, x, top - 0.75, z, passo + 0.02, 0.69, half * 2, GRADINO, turn);
    box(M.plain, x - U[0] * 0.03, top - 0.06, z - U[1] * 0.03, passo + 0.06, 0.06, half * 2, PEDATA, turn);
  }
  let seed = 23;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const quota = s => piede + rise * clamp(s / LEN);
  const muro = (s0, s1, off) => {
    const seg = [...sullaScala(s0, off), ...sullaScala(s1, off)];
    city.walls.add(...seg, seg);
  };
  for (let s = 0; s < LEN - 0.1; s += 1.5) {
    const s1 = Math.min(LEN, s + 1.5), m = (s + s1) / 2, l = s1 - s + 0.04;
    // a sinistra il muro alto in sassi, con la vegetazione che ricade
    let [x, z] = sullaScala(m, -half - 0.3);
    const alto = Math.max(quota(s1) + 2.6, city.slope0(...sullaScala(m, -half - 3)) + 0.4);
    box(M.stone, x, quota(s) - 1.2, z, l, alto - quota(s) + 1.2, 0.5, MURO, turn);
    foliage(M.plain, ...sullaScala(s, -half - 0.2), ...sullaScala(s1, -half - 0.2), alto - 0.7, rnd);
    foliage(M.plain, ...sullaScala(s, -half - 0.15), ...sullaScala(s1, -half - 0.15), alto - 0.1, rnd);
    // a destra il muretto con la siepe
    [x, z] = sullaScala(m, half + 0.25);
    box(M.stone, x, quota(s) - 2.6, z, l, quota(s1) - quota(s) + 3.35, 0.4, STONE, turn);
    box(M.lawn, x, quota(s1) + 0.75, z, l, 0.55, 0.55, rgb('#8fae7a'), turn);
    muro(s, s1, -half); muro(s, s1, half);
  }
  // corrimano in ferro sul muro di sinistra
  for (let s = 0.4; s < LEN; s += 1.4) {
    const [x, z] = sullaScala(s, -half + 0.08), [x2, z2] = sullaScala(Math.min(LEN, s + 1.4), -half + 0.08), y = quota(s) + 0.95, y2 = quota(s + 1.4) + 0.95;
    M.plain.quad([x, y, z], [x2, y2, z2], [x2, y2 + 0.05, z2], [x, y + 0.05, z], IRON);
    M.plain.quad([x, y + 0.05, z], [x2, y2 + 0.05, z2], [x2, y2, z2], [x, y, z], IRON);
  }
  // al piede: si sale solo a piedi
  const foot = [...sullaScala(0, -half), ...sullaScala(0, half)];
  const barriera = Object.assign([...foot], { step: true });
  city.walls.add(...foot, barriera);
  // il muro continua fino all'arco, un poco arretrato: davanti ci sta la fontanella
  {
    const off = -half - 1.55, [x, z] = sullaScala(-2, off), y0 = city.height(x, z);
    box(M.stone, x, y0 - 1, z, 4, piede + 4.2 - y0 + 1, 0.5, MURO, turn);
    const [jx, jz] = sullaScala(0, -half - 0.95);
    box(M.stone, jx, piede - 1.2, jz, 0.5, 5.4, 1.5, MURO, turn);
    foliage(M.plain, ...sullaScala(-4, off + 0.1), ...sullaScala(0, off + 0.1), piede + 3.6, rnd);
    muro(-4, 0, off);
  }
  // fontanella in pietra con la vasca, a sinistra del piede
  const [fx, fz] = sullaScala(-0.9, -half - 0.55), y = city.height(fx, fz) - 0.05;
  box(M.plain, fx - U[0] * 0, y, fz, 0.55, 0.18, 1.5, MARMO, turn);
  const [px, pz] = sullaScala(-0.9, -half - 0.8);
  box(M.plain, px, y, pz, 0.28, 1.55, 0.55, MARMO, turn);
  box(M.plain, px, y + 1.55, pz, 0.36, 0.12, 0.68, MARMO, turn);
  const [vx, vz] = sullaScala(-0.9, -half - 0.3);
  lathe(M.plain, vx, vz, y + 0.18, [[0.22, 0], [0.48, 0.25], [0.5, 0.42], [0.42, 0.42], [0.3, 0.3], [0.01, 0.3]], MARMO, 16);
  box(M.plain, ...[sullaScala(-0.9, -half - 0.6)[0], y + 0.95, sullaScala(-0.9, -half - 0.6)[1]], 0.3, 0.06, 0.06, IRON, Math.atan2(DESTRA[1], DESTRA[0]));
  for (const s of [-1.9, -0.1]) muro(s, s + 0.1, -half - 0.1);
}
