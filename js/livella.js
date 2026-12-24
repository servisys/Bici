// Strade e binari senza gradini: il terreno (maglia di 25 m) viene ritoccato sotto
// le carreggiate finché il loro profilo sale e scende in modo continuo. Serve
// soprattutto a ponti, sottopassi e scarpate, che nel rilievo diventano buche e dossi.
const PASSO = 5;

export function livella(T, roads, rails) {
  const h = Float64Array.from(T.h), partenza = Float64Array.from(T.h);
  // il triangolo di terreno sotto un punto: tre nodi coi loro pesi (come city.ground)
  const sotto = (x, z) => {
    const gx = Math.max(0, Math.min(T.nx - 1.001, (x - T.x0) / T.cell));
    const gz = Math.max(0, Math.min(T.nz - 1.001, (z - T.z0) / T.cell));
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * T.nx + i;
    return fx + fz <= 1 ? [k, 1 - fx - fz, k + 1, fx, k + T.nx, fz]
                        : [k + T.nx + 1, fx + fz - 1, k + T.nx, 1 - fx, k + 1, 1 - fz];
  };
  const linee = [];
  const aggiungi = (p, mezza, ponte) => {
    const s = [];
    for (let i = 0; i + 3 < p.length; i += 2) {
      const d = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
      for (let t = 0; t < d; t += PASSO) s.push(sotto(p[i] + (p[i + 2] - p[i]) * t / d, p[i + 1] + (p[i + 3] - p[i + 1]) * t / d));
    }
    s.push(sotto(p[p.length - 2], p[p.length - 1]));
    if (s.length > 2) linee.push({ s, mezza, ponte });
  };
  for (const r of roads) if (r.type <= 3) aggiungi(r.pts, 8, r.bridge);
  for (const r of rails) aggiungi(r.pts, 16, false);

  const somma = new Float64Array(h.length), peso = new Float64Array(h.length);
  for (let giro = 0; giro < 16; giro++) {
    somma.fill(0); peso.fill(0);
    for (const { s, mezza, ponte } of linee) {
      const q = s.map(([a, u, b, v, c, w]) => h[a] * u + h[b] * v + h[c] * w), n = q.length;
      const fin = [0];
      for (const y of q) fin.push(fin[fin.length - 1] + y);
      for (let i = 0; i < n; i++) {
        const r = Math.min(mezza, i, n - 1 - i);
        // un ponte va dritto da una sponda all’altra; il resto è la media di quello che c’è attorno
        const meta = ponte ? q[0] + (q[n - 1] - q[0]) * i / (n - 1) : (fin[i + r + 1] - fin[i - r]) / (2 * r + 1);
        const d = meta - q[i], t = s[i];
        for (let k = 0; k < 6; k += 2) { somma[t[k]] += t[k + 1] * d; peso[t[k]] += t[k + 1]; }
      }
    }
    for (let k = 0; k < h.length; k++)
      if (peso[k]) h[k] = Math.max(partenza[k] - 80, Math.min(partenza[k] + 80, h[k] + somma[k] / Math.max(peso[k], 0.5)));   // al più 8 m
  }
  return h;
}
