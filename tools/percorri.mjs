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
      let metri = 0;
      const taglia = ([ax, az], [bx, bz], [cx, cz, dx, dz]) => {
        const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
        if (!d) return false;
        const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d, s = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d;
        return t >= 0 && t <= 1 && s >= 0 && s <= 1;
      };
      // ogni via si percorre di seguito, come la fa chi gioca: la quota del passo prima dice su quale piano si è
      // (ponte sopra o strada sotto). Un salto è un gradino di più di 40 cm in mezzo metro
      const muri = [], salti = [], visti = new Set();
      const vie = dati.roads.filter(r => r[0] <= 2).map(([, , nome, q]) => ({ nome, q }))
        .sort((a, b) => Math.floor(a.q[0] / 5000) - Math.floor(b.q[0] / 5000) || a.q[1] - b.q[1]);
      let quadro = '';
      // chi arriva a un nodo e prosegue sulla via accanto resta al piano su cui era
      const nodi = new Map(), nodo = (x, z) => `${x},${z}`;
      const carica = async (x, z) => {
        const i = Math.floor(x / 500), j = Math.floor(z / 500), k = `${i},${j}`;
        if (k === quadro) return;
        quadro = k;
        await Z.aspetta((i + 0.5) * 500, (j + 0.5) * 500, 420);
      };
      for (const { nome, q } of vie) {
        let prima = null;
        Z.city.quota = nodi.get(nodo(q[0], q[1])) ?? null;
        for (let i = 0; i + 3 < q.length; i += 2) {
          const ax = q[i] / 10, az = q[i + 1] / 10, bx = q[i + 2] / 10, bz = q[i + 3] / 10, l = Math.hypot(bx - ax, bz - az);
          metri += l;
          const n = Math.ceil(l / 0.5);
          for (let k = prima === null ? 0 : 1; k <= n; k++) {
            const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
            await carica(x, z);
            const h = Z.city.height(x, z);
            if (prima !== null && Math.abs(h - prima[2]) > 0.4) {
              const c = `${Math.round(x / 8)},${Math.round(z / 8)}`;
              if (!visti.has(c)) salti.push([Math.round(x), Math.round(z), +Math.abs(h - prima[2]).toFixed(1), nome]);
              visti.add(c);
            }
            if (prima !== null)
              for (const w of Z.city.walls.near(x, z, 1))
                if (taglia(prima, [x, z], w) && !Z.city.inOpening(w, x, z)) { muri.push([Math.round(x), Math.round(z), nome]); break; }
            Z.city.quota = h;
            prima = [x, z, h];
          }
        }
        if (prima) nodi.set(nodo(q.at(-2), q.at(-1)), prima[2]);
      }
      return { km: +(metri / 1000).toFixed(1), muri, salti, origine: dati.origin };
    }, citta);
    console.log(JSON.stringify({ citta, km: r.km, muri: r.muri.length, salti: r.salti.length, err: err.slice(0, 2), m: r.muri.slice(0, 12), s: r.salti.sort((a, b) => b[2] - a[2]).slice(0, 12) }));
  } catch (e) { console.log(citta, e.message.slice(0, 200), err.slice(0, 2)); }
  await p.close();
}
await b.close();
