// Ritocchi alle strade buoni per tutti i luoghi, dopo che le larghezze sono quelle definitive.
const CELLA = 30;
const BUCO = 2.5;       // metri: un capo così vicino a un'altra via è un attacco mancato, non un vicolo cieco

function caselle(roads) {
  const m = new Map();
  for (const r of roads) {
    if (r.type > 4) continue;
    const p = r.pts;
    for (let i = 0; i + 3 < p.length; i += 2)
      for (let a = Math.floor((Math.min(p[i], p[i + 2]) - 12) / CELLA); a <= Math.floor((Math.max(p[i], p[i + 2]) + 12) / CELLA); a++)
        for (let b = Math.floor((Math.min(p[i + 1], p[i + 3]) - 12) / CELLA); b <= Math.floor((Math.max(p[i + 1], p[i + 3]) + 12) / CELLA); b++) {
          const k = a * 100000 + b;
          if (!m.has(k)) m.set(k, []);
          m.get(k).push([p[i], p[i + 1], p[i + 2], p[i + 3], r]);
        }
  }
  return (x, z) => m.get(Math.floor(x / CELLA) * 100000 + Math.floor(z / CELLA)) ?? [];
}

const vicino = (x, z, ax, az, bx, bz) => {
  const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
  return [ax + ex * t, az + ez * t];
};

// le vie che si fermano a un passo da quella in cui dovrebbero entrare si allungano fin lì
export function unisciCapi(roads) {
  const qui = caselle(roads), aggiunte = [];
  for (const r of roads) {
    if (r.type > 3 || r.bridge || r.pts.length < 4) continue;
    for (const inizio of [true, false]) {
      const p = r.pts, n = p.length, i = inizio ? 0 : n - 2, j = inizio ? 2 : n - 4;
      const x = p[i], z = p[i + 1], dx = x - p[j], dz = z - p[j + 1], l = Math.hypot(dx, dz) || 1;
      let meta = null, buco = BUCO;
      for (const [ax, az, bx, bz, altra] of qui(x, z)) {
        if (altra === r || altra.type > 3 || altra.bridge) continue;
        const [qx, qz] = vicino(x, z, ax, az, bx, bz), d = Math.hypot(x - qx, z - qz);
        if (d < altra.w / 2 + 0.6) { meta = null; break; }
        if ((qx - x) * dx / l + (qz - z) * dz / l > 0.7 * d && d - altra.w / 2 < buco) { buco = d - altra.w / 2; meta = [qx, qz]; }
      }
      if (meta) aggiunte.push([r, inizio, meta]);
    }
  }
  for (const [r, inizio, [x, z]] of aggiunte) {
    r.pts = inizio ? [x, z, ...r.pts] : [...r.pts, x, z];
    r.box = [Math.min(r.box[0], x), Math.min(r.box[1], z), Math.max(r.box[2], x), Math.max(r.box[3], z)];
  }
}

// niente alberi in mezzo alla carreggiata
export function liberaDagliAlberi(city) {
  const qui = caselle(city.roads), tengo = [];
  for (let k = 0; k < city.trees.length; k += 2) {
    const x = city.trees[k], z = city.trees[k + 1];
    const addosso = qui(x, z).some(([ax, az, bx, bz, r]) => {
      if (r.bridge) return false;
      const [qx, qz] = vicino(x, z, ax, az, bx, bz);
      return Math.hypot(x - qx, z - qz) < r.w / 2 + 0.3;
    });
    if (!addosso) tengo.push(x, z);
  }
  city.trees = tengo;
}

// Le vie che proseguono oltre il riquadro dei dati, dove di là il gioco disegna il mare: si fermano
// al bordo (l'ordine delle strade non cambia)
export function taglia(roads, xMax) {
  for (const r of roads) {
    if (r.box[2] <= xMax) continue;
    const p = r.pts, fuori = [];
    for (let i = 0; i < p.length; i += 2) {
      const dentro = p[i] <= xMax;
      if (i && dentro !== p[i - 2] <= xMax) {
        const t = (xMax - p[i - 2]) / (p[i] - p[i - 2]);
        fuori.push(xMax, p[i - 1] + (p[i + 1] - p[i - 1]) * t);
      }
      if (dentro) fuori.push(p[i], p[i + 1]);
    }
    r.pts = fuori.length >= 4 ? fuori : [];
    r.box = fuori.length >= 4 ? r.box.map((v, k) => k === 2 ? xMax : v) : [0, 0, 0, 0];
  }
}
