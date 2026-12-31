// Quanto sono alti davvero gli ostacoli. I muri delle collisioni sono righe senza altezza: fontane,
// muretti e arredi fermavano come palazzi, e dove non c'è disegnato niente ci si incastrava nell'aria.
// Appena il mondo è costruito (i triangoli sono ancora in memoria) si guarda che cosa si vede lungo
// ogni muro e fin dove arriva; e si tiene la quota delle superfici basse, per salirci sopra a piedi.
// Vale per tutte le città. Le case normali non si toccano.

const PASSO = 0.5, VICINO = 0.45, MAGLIA = 2, SALIBILE = 12;            // fin qui sopra il suolo si tengono le superfici (lo scalone del Castello)
export const GRADINO = 0.45;                 // fin qui si sale camminando
export const SOGLIA = 0.25;                  // un muro più basso di così non ferma i piedi (bordi e vasche invece sì)

const chiave = (i, j) => i * 200000 + j;

// distanza in pianta di un punto da un triangolo (0 se è dentro)
export function distanzaTriangolo(px, pz, ax, az, bx, bz, cx, cz) {
  const lato = (x0, z0, x1, z1) => (x1 - x0) * (pz - z0) - (z1 - z0) * (px - x0);
  const s1 = lato(ax, az, bx, bz), s2 = lato(bx, bz, cx, cz), s3 = lato(cx, cz, ax, az);
  const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  if (Math.abs(area) > 1e-6 && (s1 >= 0 && s2 >= 0 && s3 >= 0 || s1 <= 0 && s2 <= 0 && s3 <= 0)) return 0;
  const seg = (x0, z0, x1, z1) => {
    const dx = x1 - x0, dz = z1 - z0, l = dx * dx + dz * dz;
    const t = l ? Math.max(0, Math.min(1, ((px - x0) * dx + (pz - z0) * dz) / l)) : 0;
    return Math.hypot(px - x0 - dx * t, pz - z0 - dz * t);
  };
  return Math.min(seg(ax, az, bx, bz), seg(bx, bz, cx, cz), seg(cx, cz, ax, az));
}

// muri: segmenti [x0, z0, x1, z1]; suolo(x, z): quota del terreno. Torna { tri, fine }:
// tri(...) va chiamata con ogni triangolo disegnato, fine() scrive il risultato sui muri
export function misuratore(muri, suolo) {
  const campioni = new Map(), piani = new Map(), cella = v => Math.floor(v / MAGLIA);
  for (const w of muri) {
    const [ax, az, bx, bz] = w, len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len / PASSO));
    const nx = len ? -(bz - az) / len : 1, nz = len ? (bx - ax) / len : 0;
    w.cime = new Float32Array(n + 1).fill(-Infinity);
    w.dislivello = false;
    for (let k = 0; k <= n; k++) {
      const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
      const g1 = suolo(x + nx * 0.8, z + nz * 0.8), g2 = suolo(x - nx * 0.8, z - nz * 0.8);
      // bordo di un terrapieno o di un salto: resta com'è, anche se visto da sopra non sporge
      if (Math.abs(g1 - g2) > 0.6) w.dislivello = true;
      const c = chiave(cella(x), cella(z));
      let l = campioni.get(c);
      if (!l) campioni.set(c, l = []);
      l.push({ w, k, x, z, basso: Math.min(g1, g2), alto: Math.max(g1, g2) });
    }
  }

  function tri(ax, ay, az, bx, by, bz, cx, cy, cz) {
    const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz);
    const y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy);
    for (let i = cella(x0 - VICINO), i1 = cella(x1 + VICINO); i <= i1; i++)
      for (let j = cella(z0 - VICINO), j1 = cella(z1 + VICINO); j <= j1; j++) {
        const l = campioni.get(chiave(i, j));
        if (l) for (const s of l) {
          // quello che sta sopra la testa (archi, tettoie) o sotto il suolo non ingombra
          if (y0 > s.alto + 2 || y1 < s.basso + 0.15 || y1 <= s.w.cime[s.k]) continue;
          if (distanzaTriangolo(s.x, s.z, ax, az, bx, bz, cx, cz) < VICINO) s.w.cime[s.k] = y1;
        }
      }
    // superfici piane e basse su cui si può stare: gradini, basamenti, vasche, panche. Si tengono da
    // parte e si guardano solo dove si cammina
    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az),
      nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (ny * ny < 0.64 * (nx * nx + ny * ny + nz * nz)) return;
    const g = suolo((ax + bx + cx) / 3, (az + bz + cz) / 3);
    if (y0 > g + SALIBILE || y1 < g - 1) return;
    // in alto servono solo pedate e pianerottoli: tetti e solai grandi occuperebbero memoria per niente
    if (y0 > g + 3 && (x1 - x0 > 6 || z1 - z0 > 6)) return;
    const t = [ax, ay, az, bx, by, bz, cx, cy, cz, nx / ny, nz / ny];
    for (let i = cella(x0), i1 = cella(x1); i <= i1; i++)
      for (let j = cella(z0), j1 = cella(z1); j <= j1; j++) {
        const c = chiave(i, j);
        let l = piani.get(c);
        if (!l) piani.set(c, l = []);
        l.push(t);
      }
  }

  // la superficie più alta sotto (x, z) che non passa "fino": chi cammina ci arriva un gradino alla volta
  function quota(x, z, fino = Infinity) {
    const l = piani.get(chiave(cella(x), cella(z)));
    if (!l) return undefined;
    const g = suolo(x, z);
    let meglio;
    for (const [ax, ay, az, bx, , bz, cx, , cz, px, pz] of l) {
      if (distanzaTriangolo(x, z, ax, az, bx, bz, cx, cz) > 0) continue;
      const y = ay - px * (x - ax) - pz * (z - az);
      if (y > g + 0.06 && y <= fino && !(meglio >= y)) meglio = y;
    }
    return meglio;
  }

  return { tri, fine: () => ({ quota, celle: piani.size }) };
}

// cima di quello che si vede del muro nel punto (x, z): -Infinity se non c'è niente, Infinity se ignota
export function cima(w, x, z) {
  if (!w.cime || w.dislivello) return Infinity;
  const [ax, az, bx, bz] = w, dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0, k = t * (w.cime.length - 1);
  return Math.max(w.cime[Math.floor(k)], w.cime[Math.ceil(k)]);
}

// Misura il mondo disegnato: radice è la scena della città, suolo la quota di chi cammina
export function misuraIngombri(city, radice, suolo) {
  const muri = [];
  for (const lista of city.walls.map.values()) for (const w of lista) if (!w.cime && (!w.casa || w.casa.own) && (!w.step || w.salta) && !w.pigro && w.level === undefined && !w.quota) { w.cime = true; muri.push(w); }
  const m = misuratore(muri, suolo);
  radice.updateMatrixWorld(true);
  const da = radice.matrixWorld.clone().invert();
  radice.traverseVisible(o => {
    const a = o.isMesh && o.geometry.attributes.position;
    if (!a?.array) return;
    const idx = o.geometry.index?.array, n = idx ? idx.length : a.count, pezzi = o.isInstancedMesh ? o.count : 1;
    if (n * pezzi > 3e6) return;
    const base = da.clone().multiply(o.matrixWorld), mat = base.clone(), v = new Float64Array(9);
    for (let p = 0; p < pezzi; p++) {
      if (o.isInstancedMesh) { o.getMatrixAt(p, mat); mat.premultiply(base); }
      const e = mat.elements;
      for (let t = 0; t + 2 < n; t += 3) {
        for (let k = 0; k < 3; k++) {
          const i = idx ? idx[t + k] : t + k, x = a.getX(i), y = a.getY(i), z = a.getZ(i);
          v[k * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
          v[k * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
          v[k * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        }
        m.tri(...v);
      }
    }
  });
  city.ingombri = { ...m.fine(), muri: muri.length };
}
