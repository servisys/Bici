// Vie e case: nei dati le sagome sono prese dai tetti (con le gronde) e nelle vie strette finiscono
// sulla carreggiata. Qui i muri che invadono la via si tirano indietro, quel tanto che basta, e la
// larghezza disegnata della strada si adatta allo spazio che c'è davvero fra le case.
// Gli edifici restano gli stessi e nello stesso ordine: si spostano solo dei vertici.

import { riparaAnello } from './controlli.js';

// metà dello spazio minimo fra le facciate, per tipo di strada (principali, locali, pedonali)
const MEZZO = { 1: 4.2, 2: 3.1, 4: 2.6 };
const SPINTA = 2.5;          // un muro non si sposta più di così
const CELLA = 30;

function caselle() {
  const m = new Map();
  return {
    add(x0, z0, x1, z1, it) {
      for (let i = Math.floor(Math.min(x0, x1) / CELLA); i <= Math.floor(Math.max(x0, x1) / CELLA); i++)
        for (let j = Math.floor(Math.min(z0, z1) / CELLA); j <= Math.floor(Math.max(z0, z1) / CELLA); j++) {
          const k = i * 100000 + j;
          if (!m.has(k)) m.set(k, []);
          m.get(k).push(it);
        }
    },
    near(x0, z0, x1, z1) {
      const out = new Set();
      for (let i = Math.floor(x0 / CELLA); i <= Math.floor(x1 / CELLA); i++)
        for (let j = Math.floor(z0 / CELLA); j <= Math.floor(z1 / CELLA); j++)
          for (const it of m.get(i * 100000 + j) || []) out.add(it);
      return out;
    },
  };
}

// fermi: indici degli edifici da non toccare (foto sulle facciate, monumenti, modelli fatti a mano)
// spinte: [edificio, anello, vertice, dx, dz] in decimetri, i vertici che finivano sulla carreggiata vera
export function allargaVie(city, fermi = new Set(), spinte = []) {
  const fermo = k => { const b = city.buildings[k]; return b.skip || b.own || b.ownWalls || fermi.has(k) || city.landmarks.has(k); };
  // le sagome come sono nei dati, per tornare indietro dove lo spostamento le rovina
  const originali = city.buildings.map(b => b.rings.map(r => r.slice()));
  for (const [k, n, v, dx, dz] of spinte) {
    if (fermo(k)) continue;
    const r = city.buildings[k].rings[n];
    r[2 * v] += dx / 10; r[2 * v + 1] += dz / 10;
  }
  const vie = caselle();
  for (const road of city.roads) {
    if (!MEZZO[road.type] || road.bridge) continue;
    const p = road.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const len = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
      if (len < 0.5) continue;
      vie.add(p[i] - 5, p[i + 1] - 5, p[i + 2] + (p[i + 2] < p[i] ? -5 : 5), p[i + 3] + (p[i + 3] < p[i + 1] ? -5 : 5),
        { x: p[i], z: p[i + 1], ux: (p[i + 2] - p[i]) / len, uz: (p[i + 3] - p[i + 1]) / len, len, h: road.misurata ? road.w / 2 + 0.5 : MEZZO[road.type] });
    }
  }

  city.buildings.forEach((b, k) => {
    if (fermo(k)) return;
    const near = vie.near(b.box[0] - 5, b.box[1] - 5, b.box[2] + 5, b.box[3] + 5);
    if (!near.size) return;
    let cx = 0, cz = 0;
    const esterno = b.rings[0];
    for (let i = 0; i < esterno.length; i += 2) { cx += esterno[i]; cz += esterno[i + 1]; }
    cx /= esterno.length / 2; cz /= esterno.length / 2;
    const spinte = b.rings.map(r => new Float32Array(r.length));
    // il vertice deve arrivare ad almeno "quanto" metri in direzione (vx, vz)
    const spingi = (s, i, vx, vz, quanto) => {
      const manca = quanto - (s[i] * vx + s[i + 1] * vz);
      if (manca > 0) { s[i] += vx * manca; s[i + 1] += vz * manca; }
    };
    for (const v of near) {
      const lungo = (x, z) => (x - v.x) * v.ux + (z - v.z) * v.uz;
      const fianco = (x, z) => (z - v.z) * v.ux - (x - v.x) * v.uz;
      // la strada che entra di traverso nell'edificio è un passaggio: lì non si tocca niente
      const passa = b.rings.some(r => {
        for (let i = 0; i < r.length; i += 2) {
          const j = (i + 2) % r.length;
          const a = fianco(r[i], r[i + 1]), c = fianco(r[j], r[j + 1]);
          if (a * c >= 0) continue;
          const t = a / (a - c), x = r[i] + (r[j] - r[i]) * t, z = r[i + 1] + (r[j + 1] - r[i + 1]) * t, s = lungo(x, z);
          const l = Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]);
          if (s > 0 && s < v.len && Math.abs(c - a) / l > 0.7) return true;
        }
        return false;
      });
      if (passa) continue;
      const lato = Math.sign(fianco(cx, cz)) || 1;
      b.rings.forEach((r, n) => {
        for (let i = 0; i < r.length; i += 2) {
          const j = (i + 2) % r.length;
          const l = Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]) || 1;
          const s0 = lungo(r[i], r[i + 1]), s1 = lungo(r[j], r[j + 1]);
          const o0 = fianco(r[i], r[i + 1]), o1 = fianco(r[j], r[j + 1]);
          const parallelo = Math.abs(o1 - o0) / l < 0.57 && Math.min(Math.max(s0, s1), v.len) - Math.max(Math.min(s0, s1), 0) > 0.5;
          // il muro lungo la via va tutto dalla parte della sua casa
          const mezzo = (o0 + o1) / 2, da = parallelo ? (Math.abs(mezzo) > 1 ? Math.sign(mezzo) : lato) : 0;
          for (const [q, s, o] of [[i, s0, o0], [j, s1, o1]]) {
            const dentro = s > -0.5 && s < v.len + 0.5;
            const verso = da || (Math.abs(o) > 1 ? Math.sign(o) : lato);
            const manca = v.h - o * verso;
            if (manca <= 0 || manca > v.h + 1.5) continue;
            if (dentro || (parallelo && s > -3 && s < v.len + 3)) spingi(spinte[n], q, -v.uz * verso, v.ux * verso, manca);
          }
        }
      });
    }
    let mosso = false;
    b.rings.forEach((r, n) => {
      const s = spinte[n];
      for (let i = 0; i < r.length; i += 2) {
        const d = Math.hypot(s[i], s[i + 1]);
        if (d < 0.05) continue;
        const f = Math.min(1, SPINTA / d);
        r[i] += s[i] * f; r[i + 1] += s[i + 1] * f; mosso = true;
      }
    });
    if (mosso) b.box = bbox(b.rings[0]);
  });
  city.buildings.forEach((b, k) => {
    let rifatto = false;
    b.rings.forEach((r, n) => { if (riparaAnello(originali[k][n], r)) rifatto = true; });
    if (rifatto) b.box = bbox(b.rings[0]);
  });
  stringiStrade(city);
}

function bbox(r) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < r.length; i += 2) {
    x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]);
  }
  return [x0, z0, x1, z1];
}

// Dove le case sono più vicine della larghezza "di classe", la carreggiata si stringe: resta un
// margine per parte, e mai sotto i 3,5 metri.
function stringiStrade(city) {
  const muri = caselle();
  for (const b of city.buildings) {
    if (b.skip) continue;
    for (const r of b.rings)
      for (let i = 0; i < r.length; i += 2) {
        const j = (i + 2) % r.length;
        muri.add(r[i], r[i + 1], r[j], r[j + 1], [r[i], r[i + 1], r[j], r[j + 1]]);
      }
  }
  const PORTATA = 12;
  // distanza del primo muro lungo (nx, nz)
  const raggio = (walls, x, z, nx, nz) => {
    let best = PORTATA;
    for (const [ax, az, bx, bz] of walls) {
      const ex = bx - ax, ez = bz - az, den = nx * ez - nz * ex;
      if (Math.abs(den) < 1e-6) continue;
      const t = ((ax - x) * ez - (az - z) * ex) / den, u = ((ax - x) * nz - (az - z) * nx) / den;
      if (t >= 0 && t < best && u >= 0 && u <= 1) best = t;
    }
    return best;
  };
  for (const road of city.roads) {
    if (!road.type || road.type > 4 || road.bridge || road.misurata || road.w <= 3.5) continue;
    const p = road.pts, spazi = [];
    let campioni = 0;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], len = Math.hypot(dx, dz);
      for (let d = Math.min(2, len / 2); d < len; d += 5) {
        const x = p[i] + dx * d / len, z = p[i + 1] + dz * d / len;
        campioni++;
        const walls = muri.near(x - PORTATA, z - PORTATA, x + PORTATA, z + PORTATA);
        const a = raggio(walls, x, z, -dz / len, dx / len), c = raggio(walls, x, z, dz / len, -dx / len);
        // la carreggiata sta in mezzo alla linea dei dati: conta il lato più vicino
        if (a < PORTATA && c < PORTATA) spazi.push(2 * Math.min(a, c));
      }
    }
    if (spazi.length < 2 || spazi.length < campioni * 0.4) continue;
    spazi.sort((a, b) => a - b);
    const libero = spazi[Math.floor(spazi.length * 0.4)] - 0.8;
    if (libero < road.w) road.w = Math.max(3.5, Math.round(libero * 10) / 10);
  }
}
