// Le vie della prova senza gobbe: lungo ogni via il suolo è in piano di traverso per tutta la
// carreggiata e la pendenza resta naturale; sotto la loggia di San Giovanni non supera il pavimento.
//   python3 -m http.server 8765 &   node tools/prova_strade.mjs [http://localhost:8765]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage();
await p.goto(`${process.argv[2] ?? 'http://localhost:8765'}/prova-osm.html`);
await p.waitForFunction(() => window.zona, null, { timeout: 400000, polling: 1000 });
const r = await p.evaluate(async () => {
  await window.zona.aspetta(0, 0, 800);
  const { terreno, lisce } = window.zona, { sulPavimento, FLOOR } = await import('./js/sangiovanni.js');
  let punti = 0, storti = 0, ripidi = 0, loggia = 0;
  const peggio = [];
  for (const v of lisce.vie) for (let i = 1; i < v.pts.length; i++) {
    const [ax, az] = v.pts[i - 1], [bx, bz] = v.pts[i], l = Math.hypot(bx - ax, bz - az);
    if (l < 1 || Math.hypot(ax, az) > 600 || ax > -36 && ax < 78 && az > -101 && az < 20) continue;        // piazza Libertà è fatta a mano, a gradini e muri
    const nx = -(bz - az) / l, nz = (bx - ax) / l, m = Math.min(v.mezza, 4);
    const h = [-m, 0, m].map(k => terreno(ax + nx * k, az + nz * k));
    const traverso = Math.max(...h) - Math.min(...h), lungo = Math.abs(terreno(bx, bz) - h[1]) / l;
    punti++;
    if (traverso > 0.35) { storti++; peggio.push([Math.round(ax), Math.round(az), +traverso.toFixed(2)]); }
    if (lungo > 0.22) ripidi++;
  }
  for (let x = 10; x < 60; x += 0.5) for (let z = -75; z < -30; z += 0.5) if (sulPavimento(x, z, 0.5) && terreno(x, z) > FLOOR) loggia++;
  return { punti, storti, ripidi, loggia, peggio: peggio.sort((a, b) => b[2] - a[2]).slice(0, 8) };
});
console.log(JSON.stringify(r));
await b.close();
process.exit(r.punti > 500 && r.storti <= r.punti * 0.02 && r.ripidi <= r.punti * 0.02 && !r.loggia ? 0 : 1);
