// Le partenze della prova (prova-osm.html): all'avvio, da «Vai» e cambiando mezzo si deve stare
// all'aperto, con spazio attorno e la vista libera. Si controlla con dei raggi su quello che è disegnato.
//   python3 -m http.server 8765 &   node tools/prova_partenze.mjs [http://localhost:8765]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 260 } });
const err = [];
p.on('pageerror', e => err.push(e.message));
// senza fotogrammi le forme restano in memoria e i raggi le possono leggere
await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
await p.route(u => u.hostname !== 'localhost', r => r.abort());
await p.goto((process.argv[2] || 'http://localhost:8765') + '/prova-osm.html', { waitUntil: 'commit', timeout: 300000 });
await p.waitForFunction(() => window.zona, null, { timeout: 400000, polling: 1000 });
const esiti = await p.evaluate(() => {
  const Z = window.zona, { THREE } = Z, out = [];
  Z.scene.updateMatrixWorld(true);
  const raggio = new THREE.Raycaster();
  const primo = (x, y, z, dx, dy, dz, lontano) => {
    raggio.set(new THREE.Vector3(x, y, z), new THREE.Vector3(dx, dy, dz)); raggio.far = lontano; raggio.camera = Z.camera;
    const solidi = Z.scene.children.filter(o => o !== Z.ride.object && !o.isPoints && o.geometry?.type !== 'SphereGeometry' && !o.material?.uniforms?.alto);
    // anche i mezzi non usati stanno nella scena, nascosti: il raggio da solo non lo sa
    const siVede = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    return raggio.intersectObjects(solidi, true).find(h => h.object.isMesh && siVede(h.object))?.distance;
  };
  const guarda = nome => {
    const r = Z.ride, y = Z.city.height(r.x, r.z);
    const sopra = primo(r.x, y + 1.9, r.z, 0, 1, 0, 30);
    const avanti = primo(r.x, y + 1.4, r.z, Math.sin(r.heading), 0, Math.cos(r.heading), 40) ?? 40;
    const dietro = primo(r.x, y + 2, r.z, -Math.sin(r.heading), 0, -Math.cos(r.heading), 4) ?? 4;
    out.push({ nome, dove: `${r.x.toFixed(0)},${r.z.toFixed(0)}`, sopra: sopra === undefined ? '-' : +sopra.toFixed(1), avanti: +avanti.toFixed(1), dietro: +dietro.toFixed(1),
      ok: sopra === undefined && avanti >= 6 && dietro >= 2 });
  };
  guarda('avvio');
  Z.POSTI.forEach(([nome], n) => { Z.vai(n); guarda(`vai: ${nome}`); });
  Z.vai(0);
  for (const m of ['piedi', 'auto', 'bici']) { Z.scegli(m); guarda(`cambio: ${m}`); }
  return out;
});
console.table(esiti);
if (err.length) console.log(err);
await b.close();
process.exit(esiti.every(e => e.ok) && !err.length ? 0 : 1);
