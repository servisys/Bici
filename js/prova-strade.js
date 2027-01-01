// Strade senza gobbe, per la prova (regola di Matteo): la quota lungo ogni via è quella dei profili
// LiDAR (data/profili/udine.json), senza i punti che si staccano dai vicini e con la pendenza limitata;
// vale da muro a muro, in piano di traverso, ed è il terreno attorno che si adatta. Fuori scalinate,
// vialetti e sentieri: lì il dislivello è vero
const PENDENZA = 0.16, PASSO = 3;
const limita = v => Math.max(0, Math.min(1, v));
// Piazza Libertà con l'attacco della salita è fatta a mano, coi suoi gradini e terrapieni: lì non si tocca
const FATTA_A_MANO = [-30, -95, 72, 14];
const fuori = (x, z) => { const [x0, z0, x1, z1] = FATTA_A_MANO; return limita(Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) / 6); };

export function stradeLisce(strade, punti, suolo) {
  // i punti del rilievo in una griglia di 10 m
  const celle = new Map(), chiave = (x, z) => `${Math.floor(x / 10)},${Math.floor(z / 10)}`;
  for (const [x, z, y] of punti) {
    const k = chiave(x / 10, z / 10);
    if (!celle.has(k)) celle.set(k, []);
    celle.get(k).push([x / 10, z / 10, y / 10]);
  }
  const rilievo = (x, z) => {
    let somma = 0, pesi = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
      for (const [px, pz, y] of celle.get(chiave(x + i * 10, z + j * 10)) ?? []) {
        const d = Math.hypot(px - x, pz - z);
        if (d < 8) { const w = 1 / (d * d + 1); somma += y * w; pesi += w; }
      }
    return pesi ? somma / pesi : null;
  };

  // i profili: un campione ogni 3 m; gli estremi in comune fra due vie hanno una quota sola
  const vie = strade.filter(s => s.type <= 4).map(s => {
    const pts = [s.p[0]];
    for (let i = 1; i < s.p.length; i++) {
      const [ax, az] = s.p[i - 1], [bx, bz] = s.p[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / PASSO));
      for (let k = 1; k <= n; k++) pts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
    }
    let h = pts.map(p => rilievo(...p) ?? suolo(...p));
    // via i picchi: la mediana dei 20 m attorno
    h = h.map((v, i) => {
      const k = Math.min(3, i, h.length - 1 - i), f = h.slice(i - k, i + k + 1).sort((a, b) => a - b);
      return Math.abs(v - f[k]) > 0.4 ? f[k] : v;
    });
    return { mezza: s.w / 2, pts, h };
  });
  const nodo = p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  for (let giro = 0; giro < 6; giro++) {
    const nodi = new Map();
    for (const v of vie) v.pts.forEach((p, i) => {
      const n = nodi.get(nodo(p)) ?? [0, 0];
      n[0] += v.h[i]; n[1]++; nodi.set(nodo(p), n);
    });
    for (const v of vie) {
      v.h = v.pts.map((p, i) => { const [s, n] = nodi.get(nodo(p)); return s / n; });
      v.h = v.h.map((q, i) => i && i < v.h.length - 1 ? (v.h[i - 1] + 2 * q + v.h[i + 1]) / 4 : q);
      for (const verso of [1, -1])
        for (let i = verso > 0 ? 1 : v.h.length - 2; i >= 0 && i < v.h.length; i += verso) {
          const max = PENDENZA * Math.hypot(v.pts[i][0] - v.pts[i - verso][0], v.pts[i][1] - v.pts[i - verso][1]);
          v.h[i] = Math.max(v.h[i - verso] - max, Math.min(v.h[i - verso] + max, v.h[i]));
        }
    }
  }

  // i tratti in una griglia, per trovare quelli vicini a un punto
  const tratti = new Map(), LARGO = 20;
  for (const v of vie) for (let i = 1; i < v.pts.length; i++) {
    const t = { a: v.pts[i - 1], b: v.pts[i], ya: v.h[i - 1], yb: v.h[i], mezza: v.mezza }, r = v.mezza + 10;
    for (let x = Math.floor((Math.min(t.a[0], t.b[0]) - r) / LARGO); x <= Math.floor((Math.max(t.a[0], t.b[0]) + r) / LARGO); x++)
      for (let z = Math.floor((Math.min(t.a[1], t.b[1]) - r) / LARGO); z <= Math.floor((Math.max(t.a[1], t.b[1]) + r) / LARGO); z++) {
        const k = x * 100000 + z;
        if (!tratti.has(k)) tratti.set(k, []);
        tratti.get(k).push(t);
      }
  }
  // quota della via nel punto e quanto conta: tutto fino a 3,5 m dal bordo, niente oltre 10
  const via = (x, z) => {
    let somma = 0, pesi = 0, forza = 0;
    for (const { a, b, ya, yb, mezza } of tratti.get(Math.floor(x / LARGO) * 100000 + Math.floor(z / LARGO)) ?? []) {
      const dx = b[0] - a[0], dz = b[1] - a[1], t = limita(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1));
      const d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), w = limita((mezza + 10 - d) / 6.5);
      if (!w) continue;
      const p = w / (Math.max(0, d - mezza) + 0.3) ** 4;
      somma += (ya + (yb - ya) * t) * p; pesi += p; forza = Math.max(forza, w);
    }
    forza *= fuori(x, z);
    return forza ? { y: somma / pesi, forza } : null;
  };
  return {
    vie,
    tocca: (x, z, r) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r]].some(([u, v]) => via(x + u, z + v)),
    quota: (x, z, y) => { const q = via(x, z); return q ? y + (q.y - y) * q.forza : y; },
  };
}
