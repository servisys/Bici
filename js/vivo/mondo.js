// Domande sul mondo vero della città: dove si può stare in piedi, dove si apre una portiera.
// Usa solo i dati già caricati (muri, edifici, strade): niente coordinate inventate.
import { segmentDistance } from '../data.js';

function nelPoligono(r, x, z) {
  let dentro = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
    if ((r[i + 1] > z) !== (r[j + 1] > z) && x < r[i] + (z - r[i + 1]) / (r[j + 1] - r[i + 1]) * (r[j] - r[i])) dentro = !dentro;
  return dentro;
}

export function inCasa(city, x, z) {
  for (const b of city.buildings) {
    if (b.skip || b.ownWalls) continue;
    const [x0, z0, x1, z1] = b.box;
    if (x < x0 || x > x1 || z < z0 || z > z1) continue;
    if (nelPoligono(b.rings[0], x, z) && !b.rings.slice(1).some(r => nelPoligono(r, x, z))) return !city.inPortico?.(x, z);
  }
  return false;
}

export function libero(city, x, z, r = 0.5) {
  for (const w of city.walls.near(x, z, r)) if (!w.step && segmentDistance(x, z, ...w).d < r) return false;
  return !inCasa(city, x, z);
}

// fra a e b non c'è un muro di mezzo
export function diretto(city, ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az);
  for (let s = 0; s <= d; s += 0.35) {
    const k = d ? s / d : 0;
    if (!libero(city, ax + (bx - ax) * k, az + (bz - az) * k, 0.25)) return false;
  }
  return true;
}

// il punto percorribile più vicino a (x, z), cercato a cerchi
// sulla carreggiata dove passano le auto
export function inCarreggiata(city, x, z, margine = 0.8) {
  const q = city.nearestRoad(x, z, 12, r => r.type <= 2);
  return !!q && q.d < q.road.w / 2 + margine;
}

export function percorribile(city, x, z, r = 0.6, fino = 60) {
  const buono = (x, z) => libero(city, x, z, r) && !inCarreggiata(city, x, z);
  if (buono(x, z)) return { x, z };
  for (let d = 1; d <= fino; d++)
    for (let a = 0; a < 6.283; a += Math.min(0.5, 1.2 / d)) {
      const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
      if (buono(px, pz)) return { x: px, z: pz };
    }
  return null;
}

const CARRAIA = r => r.type === 1 || r.type === 2 || r.type === 4;

// un punto dell'area (config.js) nelle coordinate della città, con la direzione della via
export function posa(city, p) {
  let [x, z] = city.fromLonLat(p.lon, p.lat);
  if (p.tipo === 'strada') {
    const q = city.nearestRoad(x, z, 120, CARRAIA);
    if (!q) return null;
    return { x: q.x, z: q.z, h: q.heading };
  }
  if (p.scarto) {                          // accanto alla sosta, non in mezzo
    const q = city.nearestRoad(x, z, 120, CARRAIA);
    if (q) {
      const lato = (q.road.w / 2 + 1.5);
      x = q.x - Math.cos(q.heading) * lato + Math.sin(q.heading) * p.scarto;
      z = q.z + Math.sin(q.heading) * lato + Math.cos(q.heading) * p.scarto;
    }
  }
  const s = percorribile(city, x, z, 0.8);
  return s && { ...s, h: 0 };
}

// dove si scende da un mezzo: a sinistra, poi a destra, poi dietro. null se è murato
export function portiera(city, x, z, h, largo = 1.75) {
  const fx = Math.sin(h), fz = Math.cos(h);
  for (const [lato, avanti] of [[1, 0], [-1, 0], [1, -1.4], [-1, -1.4], [0, -3], [0, 3]]) {
    const px = x + fz * largo * lato + fx * avanti, pz = z - fx * largo * lato + fz * avanti;
    if (libero(city, px, pz, 0.4) && diretto(city, x, z, px, pz)) return { x: px, z: pz };
  }
  return null;
}
