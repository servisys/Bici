// Strade senza gobbe, per la prova (regola di Matteo): la quota lungo ogni via è quella dei profili
// LiDAR (data/profili/udine.json), senza i punti che si staccano dai vicini e con la pendenza limitata;
// vale da muro a muro, in piano di traverso, ed è il terreno attorno che si adatta. Fuori scalinate,
// vialetti e sentieri: lì il dislivello è vero
const PENDENZA = 0.16, PASSO = 3;
const limita = v => Math.max(0, Math.min(1, v));
// Piazza Libertà con l'attacco della salita è fatta a mano, coi suoi gradini e terrapieni: lì non si tocca
const FATTA_A_MANO = [-30, -95, 72, 14];
const fuori = (x, z) => { const [x0, z0, x1, z1] = FATTA_A_MANO; return limita(Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) / 6); };

export function stradeLisce(strade, punti, suolo, aMano = true) {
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
  // i nodi si numerano una volta sola (il confronto per testo, ripetuto a ogni passata, costava secondi)
  const numero = new Map();
  for (const v of vie) v.nodi = Int32Array.from(v.pts, p => {
    const k = `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
    let n = numero.get(k);
    if (n === undefined) numero.set(k, n = numero.size);
    return n;
  });
  const somma = new Float64Array(numero.size), quanti = new Int32Array(numero.size);
  // Vie diverse le cui carreggiate si toccano di fianco (in collina: tornanti, vie parallele) devono stare
  // alla stessa quota, sennò fra l'una e l'altra resta un gradino. A Udine non serve e non si tocca
  const fianco = [];
  if (!aMano) {
    const celle6 = new Map(), k6 = (i, j) => i * 100000 + j;
    for (const v of vie) v.pts.forEach(([x, z], i) => {
      const k = k6(Math.floor(x / 12), Math.floor(z / 12));
      if (!celle6.has(k)) celle6.set(k, []);
      celle6.get(k).push([v, i]);
    });
    for (const v of vie) v.pts.forEach(([x, z], i) => {
      const altri = [], ci = Math.floor(x / 12), cj = Math.floor(z / 12);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++)
        for (const [w, j] of celle6.get(k6(ci + a, cj + b)) ?? [])
          if (w !== v && Math.hypot(w.pts[j][0] - x, w.pts[j][1] - z) < v.mezza + w.mezza && Math.abs(w.h[j] - v.h[i]) < 6) altri.push([w, j]);
      if (altri.length) fianco.push([v, i, altri]);
    });
  }
  for (let giro = 0; giro < (aMano ? 6 : 14); giro++) {
    for (const [v, i, altri] of fianco) v.h[i] = (v.h[i] + altri.reduce((s, [w, j]) => s + w.h[j], 0) / altri.length) / 2;
    somma.fill(0); quanti.fill(0);
    for (const v of vie) for (let i = 0; i < v.h.length; i++) { somma[v.nodi[i]] += v.h[i]; quanti[v.nodi[i]]++; }
    for (const v of vie) {
      const h = v.h, prima = Float64Array.from(v.nodi, n => somma[n] / quanti[n]), fine = h.length - 1;
      for (let i = 0; i <= fine; i++) h[i] = i && i < fine ? (prima[i - 1] + 2 * prima[i] + prima[i + 1]) / 4 : prima[i];
      for (const verso of [1, -1])
        for (let i = verso > 0 ? 1 : h.length - 2; i >= 0 && i < h.length; i += verso) {
          const max = PENDENZA * Math.hypot(v.pts[i][0] - v.pts[i - verso][0], v.pts[i][1] - v.pts[i - verso][1]);
          h[i] = Math.max(h[i - verso] - max, Math.min(h[i - verso] + max, h[i]));
        }
    }
  }

  // In collina la pendenza limitata può lasciare due vie con quote diverse nello stesso incrocio, cioè un
  // gradino: la differenza si spalma lungo la via, fino agli incroci vicini o in 60 m
  if (!aMano) {
    somma.fill(0); quanti.fill(0);
    for (const v of vie) v.h.forEach((y, i) => { somma[v.nodi[i]] += y; quanti[v.nodi[i]]++; });
    for (const v of vie) {
      const lungo = [0];
      for (let i = 1; i < v.pts.length; i++) lungo.push(lungo[i - 1] + Math.hypot(v.pts[i][0] - v.pts[i - 1][0], v.pts[i][1] - v.pts[i - 1][1]));
      const fissi = v.h.flatMap((y, i) => quanti[v.nodi[i]] > 1 ? [[i, somma[v.nodi[i]] / quanti[v.nodi[i]] - y]] : []);
      if (!fissi.length) continue;
      let k = 0;
      v.h = v.h.map((y, i) => {
        while (k < fissi.length && fissi[k][0] < i) k++;
        const dopo = fissi[k], prima = fissi[k - 1];
        if (dopo && prima) return y + prima[1] + (dopo[1] - prima[1]) * (lungo[i] - lungo[prima[0]]) / (lungo[dopo[0]] - lungo[prima[0]] || 1);
        const [j, d] = dopo ?? prima;
        return y + d * limita(1 - Math.abs(lungo[i] - lungo[j]) / 60);
      });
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
      // in collina dove due carreggiate si sovrappongono a quote diverse comanda l'asse più vicino: ogni via resta continua
      const p = w / (Math.max(0, d - mezza) + 0.3) ** 4 / (aMano ? 1 : (d + 0.3) ** 2);
      somma += (ya + (yb - ya) * t) * p; pesi += p; forza = Math.max(forza, w);
    }
    if (aMano) forza *= fuori(x, z);
    return forza ? { y: somma / pesi, forza } : null;
  };
  return {
    vie,
    tocca: (x, z, r) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r]].some(([u, v]) => via(x + u, z + v)),
    quota: (x, z, y) => { const q = via(x, z); return q ? y + (q.y - y) * q.forza : y; },
  };
}
