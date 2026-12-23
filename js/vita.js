// La vita della via, come nelle foto: ombrelloni, tavolini, fioriere e le
// luminarie tese tra le facciate di via Mercatovecchio.
import { Mesh, box, lathe, rgb, hash } from './geom.js';

const CANVAS = ['#efe8d6', '#d9cdb4', '#3b3d40', '#efe8d6', '#8e3b32'].map(rgb);
const WOOD = rgb('#5a3f2c'), IRON = rgb('#2b2d30'), POT = rgb('#3b3a37'), LEAF = ['#2f4a2a', '#3d5c31'].map(rgb), LIGHT = rgb('#fff1c4');

function umbrella(M, x, y, z, color) {
  box(M, x, y, z, 0.07, 2.4, 0.07, IRON);
  lathe(M, x, z, y + 2.15, [[1.35, 0], [1.32, 0.06], [0.04, 0.55]], color, 8);
}
function table(M, x, y, z, turn) {
  box(M, x, y, z, 0.06, 0.72, 0.06, IRON);
  lathe(M, x, z, y + 0.72, [[0.38, 0], [0.38, 0.04], [0.01, 0.05]], WOOD, 10);
  for (const s of [-1, 1]) {
    const cx = x + Math.cos(turn) * s * 0.65, cz = z + Math.sin(turn) * s * 0.65;
    box(M, cx, y + 0.44, cz, 0.4, 0.05, 0.4, IRON, turn);
    box(M, cx + Math.cos(turn) * s * 0.18, y + 0.47, cz + Math.sin(turn) * s * 0.18, 0.04, 0.42, 0.4, IRON, turn);
    box(M, cx, y, cz, 0.3, 0.44, 0.05, IRON, turn);
  }
}
function planter(M, x, y, z, turn) {
  box(M, x, y, z, 1.1, 0.55, 0.4, POT, turn);
  for (let k = -1; k <= 1; k++)
    lathe(M, x + Math.cos(turn) * k * 0.34, z + Math.sin(turn) * k * 0.34, y + 0.5, [[0.14, 0], [0.26, 0.28], [0.18, 0.55], [0.01, 0.68]], LEAF[k & 1], 7, k);
}

export function streetLife(city, scene, material) {
  const M = new Mesh();
  // libero se non c'è un muro (né un edificio) entro m metri
  const free = (x, z, m) => ![...city.walls.near(x, z, m)].some(([ax, az, bx, bz]) => {
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
    return Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) < m;
  });
  for (const road of city.roads) {
    if (city.names[road.name] !== 'Via Mercatovecchio') continue;
    const p = road.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], len = Math.hypot(dx, dz);
      if (len < 2) continue;
      const ux = dx / len, uz = dz / len, turn = Math.atan2(uz, ux);
      for (let d = 1; d < len; d += 3.4) {
        const bx = p[i] + ux * d, bz = p[i + 1] + uz * d, h = hash(bx, bz);
        const side = h % 7 < 4 ? 1 : -1, off = road.w / 2 + 0.9;
        const x = bx - uz * off * side, z = bz + ux * off * side;
        if (!free(x, z, 0.9) || city.onRoad(x, z) && city.onRoad(x, z) !== road) continue;
        const y = city.height(x, z);
        if (h % 5 < 2) {                                    // un tavolo sotto l'ombrellone
          umbrella(M, x, y, z, CANVAS[h % CANVAS.length]);
          table(M, x + ux * 0.45, y, z + uz * 0.45, turn);
        } else if (h % 5 === 2) planter(M, x, y, z, turn);
        else continue;
        city.walls.add(x - ux * 0.5, z - uz * 0.5, x + ux * 0.5, z + uz * 0.5, [x - ux * 0.5, z - uz * 0.5, x + ux * 0.5, z + uz * 0.5]);
      }
      // luminarie: un filo che cala al centro, con le lampadine
      for (let d = 2; d < len; d += 7) {
        const bx = p[i] + ux * d, bz = p[i + 1] + uz * d, half = road.w / 2 + 2.2, base = city.height(bx, bz) + 6.2;
        for (let k = 0; k <= 22; k++) {
          const t = k / 11 - 1, x = bx - uz * half * t, z = bz + ux * half * t, y = base - (1 - t * t) * 0.8;
          box(M, x, y, z, 0.07, 0.1, 0.07, LIGHT);
          if (k < 22) {
            const t2 = (k + 1) / 11 - 1;
            M.quad([x, y + 0.1, z], [bx - uz * half * t2, base - (1 - t2 * t2) * 0.8 + 0.1, bz + ux * half * t2],
              [bx - uz * half * t2, base - (1 - t2 * t2) * 0.8 + 0.115, bz + ux * half * t2], [x, y + 0.115, z], IRON);
          }
        }
      }
    }
  }
  if (!M.empty) scene.add(M.build(material));
}
