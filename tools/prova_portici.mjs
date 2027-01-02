// I portici di Mercatovecchio e dintorni: si percorrono da capo a capo (e fuori dalle testate libere),
// e gli archi devono essere tutti alti uguali da terra.
//   python3 -m http.server 8765 &   node tools/prova_portici.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 300, height: 200 } });
const err = [];
p.on('pageerror', e => err.push(e.message));
await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
await p.route(u => u.hostname !== 'localhost', r => r.abort());
await p.goto('http://localhost:8765/prova-osm.html?citta=udine&effetti=no', { waitUntil: 'commit', timeout: 200000 });
await p.waitForFunction(() => window.zona, null, { timeout: 300000, polling: 1000 });
const r = await p.evaluate(async () => {
  const Z = window.zona;
  await Z.aspetta(-90, -130, 350);
  const { aperta } = await import('/js/portici.js');
  const { zone, alti } = Z.monumenti.portici();
  const nella = o => { const x = o.px + o.dx * o.len / 2, z = o.pz + o.dz * o.len / 2; return x > -200 && x < 10 && z > -230 && z < -20; };
  const taglia = ([ax, az], [bx, bz], [cx, cz, dx, dz]) => {
    const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
    if (!d) return false;
    const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d, s = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d;
    return t >= 0 && t <= 1 && s >= 0 && s <= 1;
  };
  const citta = { porticos: zone, buildings: Z.monumenti.portici().case };
  const chiusi = [], mezzo = [];
  let zonePercorse = 0, testate = 0;
  for (const o of zone.filter(nella)) {
    zonePercorse++;
    const P = a => [o.px + o.dx * a + o.nx * 1.7, o.pz + o.dz * a + o.nz * 1.7];
    // come il giocatore: fermo in un punto, un muro (non un paletto) a meno di 30 cm che lì non si apre lo blocca
    const muro = a => {
      const [x, z] = P(a);
      Z.city.quota = Z.city.height(x, z);
      for (const w of Z.city.walls.near(x, z, 1)) {
        const [ax, az, bx, bz] = w, dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(dx, dz) >= 0.5 && Math.hypot(ax + dx * t - x, az + dz * t - z) < 0.3 && !Z.city.inOpening(w, x, z)) return w.map(n => +n.toFixed(1));
      }
      return null;
    };
    for (let a = 0.4; a <= o.len - 0.4; a += 0.25) {
      const w = muro(a);
      if (w) { mezzo.push([...P(a).map(Math.round), w]); break; }
    }
    for (const fine of [false, true]) {
      if (!aperta(citta, o, fine)) continue;
      testate++;
      for (let u = -0.4; u <= 1; u += 0.2) {
        const w = muro(fine ? o.len + u : -u);
        if (w) { chiusi.push([...P(fine ? o.len : 0).map(Math.round), +u.toFixed(1), w]); break; }
      }
    }
  }
  const diversi = alti.filter(([, a, c]) => Math.abs(a - 3.6) > 0.05 || Math.abs(c - 3.6) > 0.05);
  return { zone: zonePercorse, testate, chiusi, mezzo, archi: alti.length, diversi };
});
console.log(JSON.stringify(r), err.slice(0, 3));
await b.close();
if (err.length || !r.zone || !r.archi || r.chiusi.length || r.mezzo.length || r.diversi.length) process.exit(1);
