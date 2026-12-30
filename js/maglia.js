// Sui versanti la griglia del terreno (25 m) non basta: la carreggiata, che è dipinta sul suolo,
// pende di traverso o sale a strappi. Dove succede, e solo lì, la cella da 25 m si divide in 8×8 e
// la strada si mette in piano sul suo profilo (quello del LiDAR dove c'è; dove manca si regolarizza
// soltanto: non è una quota vera). Al bordo delle celle divise il suolo resta quello della griglia,
// così il resto non cambia e da lontano basta la maglia rada.
export const LATO = 25, DIVISE = 8;
const SUB = LATO / DIVISE, PIANA = 3, RACCORDO = 10, PASSO = 4;
// dove manca il rilievo il profilo si regolarizza di più: media più lunga e pendenza limitata
const MEDIA = 3, MEDIA_STIMA = 6, PENDENZA = 0.16, SOGLIA = 0.05;
const SPONDA = 0.8;                       // la terra sulla riva sta almeno tanto sopra il mare
export const chiave = (i, j) => i * 100000 + j;

export function infittisci(city, profili = []) {
  if (city.gorge) return;                                    // le forre hanno già la loro maglia
  const base = city.ground;
  const misure = new Map();
  for (const [x, z, y] of profili) {
    const k = chiave(Math.floor(x / 100), Math.floor(z / 100));
    if (!misure.has(k)) misure.set(k, []);
    misure.get(k).push([x / 10, z / 10, y / 10]);
  }
  const misurata = (x, z) => {
    let vicino = 8, y;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++)
      for (const [u, v, q] of misure.get(chiave(Math.floor(x / 10) + a, Math.floor(z / 10) + b)) ?? []) {
        const d = Math.hypot(u - x, v - z);
        if (d < vicino) { vicino = d; y = q; }
      }
    return y;
  };
  // il colle del Castello, i piazzali rialzati e simili hanno un terreno rifatto a mano
  const fatta = (x, z) => (city.fitte ?? []).some(f => x > f.x0 - LATO && x < f.x1 + LATO && z > f.z0 - LATO && z < f.z1 + LATO)
    || city.raised?.(x, z) != null || city.piani?.vicino(x, z, 20);

  // i campioni di ogni via, col profilo voluto
  const campioni = [], divise = new Set();
  for (const r of city.roads) {
    if (r.type > 3 || r.bridge || r.pts.length < 4) continue;
    const s = [];
    for (let i = 0; i + 3 < r.pts.length; i += 2) {
      const [ax, az, bx, bz] = r.pts.slice(i, i + 4), l = Math.hypot(bx - ax, bz - az);
      for (let t = 0; t < l; t += PASSO) s.push({ x: ax + (bx - ax) * t / l, z: az + (bz - az) * t / l, ux: (bx - ax) / l, uz: (bz - az) / l });
    }
    if (!s.length) continue;
    const grezza = s.map(p => misurata(p.x, p.z) ?? base(p.x, p.z));
    const stimata = s.map(p => misurata(p.x, p.z) === undefined);
    for (const verso of [1, -1]) for (let k = verso > 0 ? 1 : s.length - 2; k >= 0 && k < s.length; k += verso)
      if (stimata[k]) grezza[k] = Math.max(grezza[k - verso] - PENDENZA * PASSO, Math.min(grezza[k - verso] + PENDENZA * PASSO, grezza[k]));
    s.forEach((p, k) => {
      const n = Math.min(stimata[k] ? MEDIA_STIMA : MEDIA, k, s.length - 1 - k);
      let somma = 0;
      for (let a = k - n; a <= k + n; a++) somma += grezza[a];
      p.y = somma / (2 * n + 1);
      p.mezza = r.w / 2;
      p.peso = r.type < 2 ? 6 : r.type === 2 ? 2 : 1;
      campioni.push(p);
      const storto = Math.abs(base(p.x - p.uz * p.mezza, p.z + p.ux * p.mezza) - base(p.x + p.uz * p.mezza, p.z - p.ux * p.mezza)) / r.w;
      if ((storto > SOGLIA || Math.abs(base(p.x, p.z) - p.y) > 0.5) && !fatta(p.x, p.z)) {
        const m = p.mezza + SUB + 2;              // i nodi del bordo restano alla griglia rada: la via ci stia dentro
        for (let i = Math.floor((p.x - m) / LATO); i <= Math.floor((p.x + m) / LATO); i++)
          for (let j = Math.floor((p.z - m) / LATO); j <= Math.floor((p.z + m) / LATO); j++) divise.add(chiave(i, j));
      }
    });
  }
  misure.clear();
  // le celle attraversate dalla costa (o in mare ma col terreno alzato) si dividono anche senza vie
  const riva = city.riva;
  if (riva) {
    const visti = new Set();
    for (const a of riva.acque)
      for (const r of a.rings)
        for (let n = 0; n < r.length; n += 2) {
          const ax = r[n], az = r[n + 1], bx = r[(n + 2) % r.length], bz = r[(n + 3) % r.length], l = Math.hypot(bx - ax, bz - az);
          for (let t = 0; t <= l; t += 6) {
            const x = ax + (bx - ax) * (t / (l || 1)), z = az + (bz - az) * (t / (l || 1));
            for (const [u, v] of [[0, 0], [4, 4], [-4, 4], [4, -4], [-4, -4]]) {
              const i = Math.floor((x + u) / LATO), j = Math.floor((z + v) / LATO), k = chiave(i, j);
              if (visti.has(k)) continue;
              visti.add(k);
              // servono solo le celle con acqua e terra insieme, o di mare col terreno alzato
              let acqua = 0;
              for (let a = 0.1; a < 1; a += 0.4) for (let b = 0.1; b < 1; b += 0.4) acqua += riva.bagnato((i + a) * LATO, (j + b) * LATO) ? 1 : 0;
              const alta = [[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => base((i + a) * LATO, (j + b) * LATO) > riva.mare + 0.05);
              if ((acqua && acqua < 9 || acqua === 9 && alta) && !fatta((i + 0.5) * LATO, (j + 0.5) * LATO)) divise.add(k);
            }
          }
        }
  }
  if (riva) {
    // anche le celle lontane dalla linea di costa, se da un angolo alto il terreno scende in mare:
    // senza, restava una gobba d'acqua ferma davanti alla riva
    const T = city.terrain;
    for (let i = Math.floor(T.x0 / LATO); i < Math.floor((T.x0 + (T.nx - 1) * T.cell) / LATO); i++)
      for (let j = Math.floor(T.z0 / LATO); j < Math.floor((T.z0 + (T.nz - 1) * T.cell) / LATO); j++) {
        if (divise.has(chiave(i, j)) || ![[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => base((i + a) * LATO, (j + b) * LATO) > riva.mare + 0.05)) continue;
        let acqua = false;
        for (let a = 0.1; a < 1 && !acqua; a += 0.4) for (let b = 0.1; b < 1 && !acqua; b += 0.4) acqua = riva.bagnato((i + a) * LATO, (j + b) * LATO);
        if (acqua && !fatta((i + 0.5) * LATO, (j + 0.5) * LATO)) divise.add(chiave(i, j));
      }
  }
  if (!divise.size) return;
  // si tengono solo i campioni accanto a una cella divisa: su iPhone la memoria conta
  const accanto = new Set();
  for (const k of divise) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) accanto.add(k + chiave(i, j));
  const vicini = new Map();
  for (const p of campioni) {
    const k = chiave(Math.floor(p.x / LATO), Math.floor(p.z / LATO));
    if (!accanto.has(k)) continue;
    if (!vicini.has(k)) vicini.set(k, []);
    vicini.get(k).push(p);
  }
  campioni.length = 0;

  const case_ = new Map();                      // riquadri delle case sulla riva, per celle di 25 m
  if (riva) for (const b of city.buildings)
    for (let i = Math.floor((b.box[0] - 7) / LATO); i <= Math.floor((b.box[2] + 7) / LATO); i++)
      for (let j = Math.floor((b.box[1] - 7) / LATO); j <= Math.floor((b.box[3] + 7) / LATO); j++) {
        const k = chiave(i, j);
        if (!divise.has(k)) continue;
        if (!case_.has(k)) case_.set(k, []);
        case_.get(k).push(b.box);
      }
  const casa = (x, z, m) => [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([a, b]) =>
    case_.get(chiave(Math.floor((x + a * 0.01) / LATO), Math.floor((z + b * 0.01) / LATO)))?.some(q => x > q[0] - m && x < q[2] + m && z > q[1] - m && z < q[3] + m));

  // il suolo della griglia rada: i due triangoli della cella, come li disegna js/world.js
  const rada = (x, z) => {
    const i = Math.floor(x / LATO), j = Math.floor(z / LATO), x0 = i * LATO, z0 = j * LATO, fx = (x - x0) / LATO, fz = (z - z0) / LATO;
    if (fx + fz <= 1) { const a = base(x0, z0); return a + (base(x0 + LATO, z0) - a) * fx + (base(x0, z0 + LATO) - a) * fz; }
    const d = base(x0 + LATO, z0 + LATO);
    return d + (base(x0, z0 + LATO) - d) * (1 - fx) + (base(x0 + LATO, z0) - d) * (1 - fz);
  };
  // quanto ogni nodo fitto si scosta dalla griglia rada
  const scarti = new Map();
  const scarto = (a, b) => {
    const k = chiave(a, b);
    let v = scarti.get(k);
    if (v !== undefined) return v;
    // sul bordo di una cella non divisa: zero, per combaciare
    const ci = Math.floor(a / DIVISE), cj = Math.floor(b / DIVISE), orloX = a === ci * DIVISE, orloZ = b === cj * DIVISE;
    const tutte = (orloX ? [ci - 1, ci] : [ci]).every(i => (orloZ ? [cj - 1, cj] : [cj]).every(j => divise.has(chiave(i, j))));
    v = 0;
    if (tutte) {
      const x = a * SUB, z = b * SUB;
      let somma = 0, peso = 0, forza = 0, grado = 0;
      for (let i = ci - 1; i <= ci + 1; i++)
        for (let j = cj - 1; j <= cj + 1; j++)
          for (const p of vicini.get(chiave(i, j)) ?? []) {
            const d = Math.hypot(x - p.x, z - p.z), fuori = d - p.mezza - PIANA;
            if (fuori >= RACCORDO) continue;
            const t = Math.max(0, Math.min(1, 1 - fuori / RACCORDO)), w = t * t / (d + 1) ** 4;
            forza = Math.max(forza, t);
            // sotto la carreggiata comanda la via più importante: le altre si adattano
            const g = fuori <= 0 && p.peso > 2 ? 1 : 0;
            if (g < grado) continue;
            if (g > grado) { grado = g; somma = 0; peso = 0; }
            somma += w * p.y; peso += w;
          }
      if (peso) v = (somma / peso - rada(x, z)) * forza;
      const bagnata = riva && forza < 0.8 && riva.bagnato(x, z);   // fuori dalla carreggiata l'acqua è piana
      if (riva && (bagnata || forza < 0.6) && !casa(x, z, bagnata ? 1 : 7)) {       // sotto le case il suolo resta dov'è
        // l'acqua in piano, la terra un gradino sopra: la riva si vede
        const qui = rada(x, z) + v;
        // sulle rive basse la discesa all'acqua sta tutta dietro la linea di costa, sotto il piano
        // del muro (js/costiera.js): davanti non spuntano denti
        const orlo = qui < riva.mare + 4.5 && [[SUB, 0], [-SUB, 0], [0, SUB], [0, -SUB]].some(([a, b]) => riva.bagnato(x + a, z + b));
        if (bagnata || orlo) v = riva.mare - rada(x, z);
        else if (qui < riva.mare + SPONDA) v = riva.mare + SPONDA - rada(x, z);
      }
    }
    scarti.set(k, v);
    return v;
  };

  city.ground = (x, z) => {
    const i = Math.floor(x / LATO), j = Math.floor(z / LATO);
    if (!divise.has(chiave(i, j))) return base(x, z);
    const gx = x / SUB, gz = z / SUB, a = Math.floor(gx), b = Math.floor(gz), fx = gx - a, fz = gz - b;
    const d = fx + fz <= 1
      ? scarto(a, b) * (1 - fx - fz) + scarto(a + 1, b) * fx + scarto(a, b + 1) * fz
      : scarto(a + 1, b + 1) * (fx + fz - 1) + scarto(a, b + 1) * (1 - fx) + scarto(a + 1, b) * (1 - fz);
    return rada(x, z) + d;
  };
  city.divise = divise;
}
