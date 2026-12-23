// Caricamento dei dati di Udine e funzioni geometriche: quota, strade, muri.
// Coordinate in metri: x verso est, z verso sud, origine in Piazza Libertà.

function unpack(a) {
  const out = new Float32Array(a.length);
  let x = 0, z = 0;
  for (let i = 0; i < a.length; i += 2) {
    x += a[i]; z += a[i + 1];
    out[i] = x / 10; out[i + 1] = z / 10;
  }
  return out;
}

class Grid {
  constructor(size) { this.size = size; this.map = new Map(); }
  add(x0, z0, x1, z1, item) {
    const s = this.size;
    for (let i = Math.floor(Math.min(x0, x1) / s); i <= Math.floor(Math.max(x0, x1) / s); i++)
      for (let j = Math.floor(Math.min(z0, z1) / s); j <= Math.floor(Math.max(z0, z1) / s); j++) {
        const k = i * 100000 + j;
        let c = this.map.get(k);
        if (!c) this.map.set(k, c = []);
        c.push(item);
      }
  }
  near(x, z, r) {
    const s = this.size, out = new Set();
    for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i++)
      for (let j = Math.floor((z - r) / s); j <= Math.floor((z + r) / s); j++)
        for (const it of this.map.get(i * 100000 + j) || []) out.add(it);
    return out;
  }
}

function bbox(pts) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
    z0 = Math.min(z0, pts[i + 1]); z1 = Math.max(z1, pts[i + 1]);
  }
  return [x0, z0, x1, z1];
}

export function segmentDistance(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l)) : 0;
  const x = ax + dx * t, z = az + dz * t;
  return { d: Math.hypot(px - x, pz - z), x, z };
}

export async function loadCity(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Impossibile caricare ${url} (${res.status})`);
  const raw = await res.json();
  const T = raw.terrain;

  const city = {
    origin: raw.origin,
    names: raw.names,
    buildings: raw.buildings.map(([h, kind, ...rings]) => {
      const r = rings.map(unpack);
      return { h: h / 10, kind, rings: r, box: bbox(r[0]) };
    }),
    landmarks: new Map(Object.entries(raw.landmarks || {}).map(([i, n]) => [+i, n])),
    roads: raw.roads.map(([type, w, name, bridge, pts]) => {
      const p = unpack(pts);
      return { type, w: w / 10, name, bridge, pts: p, box: bbox(p) };
    }),
    rails: raw.rails.map(a => { const p = unpack(a); return { pts: p, box: bbox(p) }; }),
    waterways: raw.waterways.map(([w, a]) => { const p = unpack(a); return { w: w / 10, pts: p, box: bbox(p) }; }),
    areas: [],
    trees: unpack(raw.trees),
    boundary: raw.boundary.map(unpack),
  };
  for (const [kind, list] of Object.entries(raw.areas))
    for (const rings of list) {
      const r = rings.map(unpack);
      city.areas.push({ kind, rings: r, box: bbox(r[0]) });
    }

  city.height = (x, z) => {
    const gx = Math.max(0, Math.min(T.nx - 1.001, (x - T.x0) / T.cell));
    const gz = Math.max(0, Math.min(T.nz - 1.001, (z - T.z0) / T.cell));
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * T.nx + i;
    // Stessa triangolazione usata per disegnare il terreno
    const a = T.h[k], b = T.h[k + 1], c = T.h[k + T.nx], d = T.h[k + T.nx + 1];
    const v = fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz
                           : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
    return v / 10;
  };
  city.altitude = (x, z) => city.height(x, z) + T.base;
  city.terrain = T;

  const walls = new Grid(20);
  for (const b of city.buildings)
    for (const r of b.rings)
      for (let i = 0; i < r.length; i += 2) {
        const j = (i + 2) % r.length;
        const s = [r[i], r[i + 1], r[j], r[j + 1]];
        walls.add(...s, s);
      }
  const streets = new Grid(40);
  for (const road of city.roads) {
    const p = road.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const s = { a: [p[i], p[i + 1], p[i + 2], p[i + 3]], road };
      streets.add(...s.a, s);
    }
  }
  city.walls = walls;

  // Strada più vicina a un punto, entro "max" metri
  city.nearestRoad = (x, z, max = 30, filter) => {
    let best = null;
    for (const s of streets.near(x, z, max)) {
      if (filter && !filter(s.road)) continue;
      const q = segmentDistance(x, z, ...s.a);
      if (q.d <= max && (!best || q.d < best.d))
        best = { ...q, road: s.road, heading: Math.atan2(s.a[2] - s.a[0], s.a[3] - s.a[1]) };
    }
    return best;
  };

  // Vero se il punto è sulla carreggiata (così si passa sotto porte e portici)
  city.onRoad = (x, z) => {
    for (const s of streets.near(x, z, 8))
      if (segmentDistance(x, z, ...s.a).d < s.road.w / 2) return s.road;
    return null;
  };

  city.fromLonLat = (lon, lat) => [
    (lon - raw.origin[0]) * 111320 * Math.cos(raw.origin[1] * Math.PI / 180),
    (raw.origin[1] - lat) * 111132,
  ];
  return city;
}
