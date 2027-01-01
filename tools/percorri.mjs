// Percorre le vie principali di una città nella prova: salti e pendenze del suolo, muri in mezzo alla
// carreggiata, case sopra l'asse senza varco.
//   python3 -m http.server 8765 &   node tools/percorri.mjs <citta> [...]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
for (const citta of process.argv.slice(2)) {
  const p = await b.newPage({ viewport: { width: 300, height: 200 } });
  const err = [];
  p.on('pageerror', e => err.push(e.message));
  await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await p.route(u => u.hostname !== 'localhost', r => r.abort());
  try {
    await p.goto(`http://localhost:8765/prova-osm.html?citta=${citta}&effetti=no`, { waitUntil: 'commit', timeout: 200000 });
    await p.waitForFunction(() => window.zona, null, { timeout: 300000, polling: 1000 });
    const r = await p.evaluate(async citta => {
      const Z = window.zona, dati = await (await fetch(`data/prova-${citta}/indice.json`)).json();
      const punti = new Map();                       // quadro di 500 m -> tratti [a, b, nome]
      let metri = 0;
      for (const [tipo, , nome, q] of dati.roads) {
        if (tipo > 2) continue;
        for (let i = 0; i + 3 < q.length; i += 2) {
          const ax = q[i] / 10, az = q[i + 1] / 10, bx = q[i + 2] / 10, bz = q[i + 3] / 10, l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 3);
          metri += l;
          for (let k = 0; k < n; k++) {
            const u = [ax + (bx - ax) * k / n, az + (bz - az) * k / n], v = [ax + (bx - ax) * (k + 1) / n, az + (bz - az) * (k + 1) / n];
            const c = `${Math.floor(u[0] / 500)},${Math.floor(u[1] / 500)}`;
            if (!punti.has(c)) punti.set(c, []);
            punti.get(c).push([u, v, nome]);
          }
        }
      }
      const taglia = ([ax, az], [bx, bz], [cx, cz, dx, dz]) => {
        const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
        if (!d) return false;
        const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d, s = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d;
        return t >= 0 && t <= 1 && s >= 0 && s <= 1;
      };
      const muri = [], salti = [];
      for (const [c, tratti] of punti) {
        const [i, j] = c.split(',').map(Number);
        await Z.aspetta((i + 0.5) * 500, (j + 0.5) * 500, 420);
        for (const [u, v, nome] of tratti) {
          const x = (u[0] + v[0]) / 2, z = (u[1] + v[1]) / 2, l = Math.hypot(v[0] - u[0], v[1] - u[1]);
          Z.city.quota = Z.city.height(...u);
          const dh = Math.abs(Z.city.height(...v) - Z.city.height(...u));
          if (l > 0.5 && dh / l > 0.25 && dh > 0.5) salti.push([Math.round(x), Math.round(z), +dh.toFixed(1), nome]);
          for (const w of Z.city.walls.near(x, z, l))
            if (taglia(u, v, w) && !Z.city.inOpening(w, x, z)) { muri.push([Math.round(x), Math.round(z), nome]); break; }
        }
      }
      return { km: +(metri / 1000).toFixed(1), muri, salti, origine: dati.origin };
    }, citta);
    console.log(JSON.stringify({ citta, km: r.km, muri: r.muri.length, salti: r.salti.length, err: err.slice(0, 2), m: r.muri.slice(0, 12), s: r.salti.sort((a, b) => b[2] - a[2]).slice(0, 12) }));
  } catch (e) { console.log(citta, e.message.slice(0, 200), err.slice(0, 2)); }
  await p.close();
}
await b.close();
