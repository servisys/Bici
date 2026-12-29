// I controlli sugli edifici di un tassello, come li disegna il gioco (dopo gli spostamenti di
// js/carreggiate.js). Ogni errore: tipo, x, z (metri), tassello, numero dell'edificio e misura.
import { difettiAnello } from './controlli.js';
import * as THREE from '../vendor/three.module.min.js';
import { oriented } from './geom.js';

// area coperta dai triangoli del tetto piatto contro quella della pianta
function triangolazione(rings) {
  const R = rings.map((r, i) => oriented(r, i > 0)), tutti = [].concat(...R);
  let coperta = 0;
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(R[0], R.slice(1)))
    coperta += Math.abs((tutti[b].x - tutti[a].x) * (tutti[c].y - tutti[a].y) - (tutti[b].y - tutti[a].y) * (tutti[c].x - tutti[a].x)) / 2;
  const vera = R.reduce((s, r, i) => s + Math.abs(THREE.ShapeUtils.area(r)) * (i ? -1 : 1), 0);
  return Math.abs(coperta - vera) > Math.max(2, vera * 0.02) ? coperta - vera : 0;
}

export function controllaEdificio(city, b, k, segna) {
  b.rings.forEach(r => {
    const d = difettiAnello(r);
    for (const tipo of ['areaNulla', 'doppi', 'incroci', 'sottili']) if (d[tipo]) segna(tipo, ...d.dove[tipo], k, d[tipo]);
    if (b.own || b.ownWalls) return;
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length, ax = r[i], az = r[i + 1], bx = r[j], bz = r[j + 1], len = Math.hypot(bx - ax, bz - az);
      const varchi = city.openings(ax, az, bx, bz);
      let da = 0;
      for (const [t0, t1] of varchi.length ? [...varchi, [1, 1]] : []) {
        const w = (t0 - da) * len;
        if (w > 0.001 && w < (da && t0 < 1 ? 0.6 : 0.25)) segna('moncone', ax + (bx - ax) * da, az + (bz - az) * da, k, w);
        da = t1;
      }
    }
  });
  const t = triangolazione(b.rings);
  if (t) segna('triangolazione', b.rings[0][0], b.rings[0][1], k, t);
}

export function controllaTassello(city, data) {
  const out = [];
  const segna = (tipo, x, z, id, v) => out.push({ tipo, x: +x.toFixed(1), z: +z.toFixed(1), tassello: `${data.i},${data.j}`, id, v: +v.toFixed(2) });
  for (const b of data.buildings) if (!b.skip && !b.landmark) controllaEdificio(city, b, b.i, segna);
  return out;
}
