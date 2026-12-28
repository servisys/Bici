// I laghi in piano alla quota giusta: quella del LiDAR; dove manca, poco sotto il punto più basso delle vie che li
// costeggiano (come le fa il gioco, dopo livella()). Scrive data.laghi = [{q: dm sopra terrain.base, a: indice in areas.water, n: [nodi del terreno]}], che js/data.js applica.
// Serve il gioco servito in locale:  python3 -m http.server 8765 &  NODE_PATH=$(npm root -g) node tools/laghi.mjs
// Dopo un terreno nuovo si rilancia. Serve anche col LiDAR: i nodi in acqua non prendono la quota del rilievo.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(`${process.env.NODE_PATH}/playwright`);

// un punto dentro ogni lago e, se il LiDAR l'ha misurata, la quota del pelo dell'acqua (m s.l.m.)
const LUOGO = 'tarvisio', LAGHI = [[13.6713, 46.4814, 926.1], [13.6678, 46.476, 931.0]];
const file = new URL(`../data/${LUOGO}.json`, import.meta.url);
const dati = JSON.parse(readFileSync(file)); delete dati.laghi;
writeFileSync(file, JSON.stringify(dati));

const b = await chromium.launch(), p = await b.newPage();
await p.goto('http://127.0.0.1:8765/friuli.html?traffico=no', { waitUntil: 'commit' });
await p.waitForFunction(() => !!window.gioco?.R, null, { timeout: 250000 });
dati.laghi = await p.evaluate(async ([luogo, punti]) => {
  const { loadCity } = await import('/js/data.js');
  const c = await loadCity(`/data/${luogo}.json`, luogo), T = c.terrain;
  const dist = (x, z, r) => { let m = 1e9; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const ax = r[j], az = r[j + 1], dx = r[i] - ax, dz = r[i + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - ax - t * dx, z - az - t * dz)); } return m; };
  const dentro = (x, z, r) => { let n = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) n = !n; return n; };
  const vie = c.roads.filter(r => r.type <= 3);
  return punti.map(([lon, lat, misurata]) => {
    const x = (lon - c.origin[0]) * 111320 * Math.cos(c.origin[1] * Math.PI / 180), z = (c.origin[1] - lat) * 111132;
    const a = c.areas.find(a => a.kind === 'water' && a.box[2] - a.box[0] > 200 && dentro(x, z, a.rings[0])), r = a.rings[0];
    let riva = 1e9, via = 1e9;
    for (let i = 0; i < r.length; i += 2) riva = Math.min(riva, c.height(r[i], r[i + 1]));
    for (const v of vie) for (let i = 0; i + 3 < v.pts.length; i += 2) {
      const d = Math.hypot(v.pts[i + 2] - v.pts[i], v.pts[i + 3] - v.pts[i + 1]);
      for (let t = 0; t <= d; t += 5) {
        const px = v.pts[i] + (v.pts[i + 2] - v.pts[i]) * t / (d || 1), pz = v.pts[i + 1] + (v.pts[i + 3] - v.pts[i + 1]) * t / (d || 1);
        if (dist(px, pz, r) < 40) via = Math.min(via, c.height(px, pz));
      }
    }
    const n = [];
    for (let j = 0; j < T.nz; j++) for (let i = 0; i < T.nx; i++) {
      const X = T.x0 + i * T.cell, Z = T.z0 + j * T.cell;
      if (X < a.box[0] - 20 || X > a.box[2] + 20 || Z < a.box[1] - 20 || Z > a.box[3] + 20) continue;
      if ((dentro(X, Z, r) || dist(X, Z, r) <= 8) && !vie.some(v => dist(X, Z, v.pts) < 14)) n.push(j * T.nx + i);
    }
    const acqua = c.areas.filter(a => a.kind === 'water');
    return { q: Math.round((misurata ? misurata - T.base : Math.min(riva, via - 0.3)) * 10), a: acqua.indexOf(a), n };
  });
}, [LUOGO, LAGHI]);
writeFileSync(file, JSON.stringify(dati));
console.log(dati.laghi.map(l => `quota ${Math.round((dati.terrain.base + l.q / 10) * 10) / 10} m, nodi ${l.n.length}`));
await b.close();
