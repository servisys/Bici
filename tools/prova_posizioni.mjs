// Le posizioni nella prova (prova-osm.html): colonne, statue, fontane, panchine e lampioni devono
// essere disegnati dove li mettono i dati (data/prova-oggetti.json). Un raggio dall'alto, sul punto del
// dato, deve trovare l'oggetto: se qualcuno lo sposta, il controllo fallisce.
//   python3 -m http.server 8765 &   node tools/prova_posizioni.mjs [http://localhost:8765]
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dati = JSON.parse(readFileSync(new URL('../data/prova-oggetti.json', import.meta.url)));

// quanto deve essere alto sul suolo, nel punto esatto, quello che ci sta
const ALTO = { san_marco: 10, giustizia: 10, ercole: 5, caco: 5, carrara: 3, pace: 4, giacomo_fontana: 3,
  giacomo_colonna: 12, pozzo: 3, panchine: 0.4, lampioni: 4 };

const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 260 } });
const err = [];
p.on('pageerror', e => err.push(e.message));
await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
await p.route(u => u.hostname !== 'localhost', r => r.abort());
await p.goto((process.argv[2] || 'http://localhost:8765') + '/prova-osm.html', { waitUntil: 'commit', timeout: 300000 });
await p.waitForFunction(() => window.zona, null, { timeout: 400000, polling: 1000 });
const esiti = await p.evaluate(({ dati, ALTO }) => {
  const Z = window.zona, { THREE } = Z;
  Z.scene.updateMatrixWorld(true);
  const gruppi = Object.keys(Z.monumenti.pesi).map(g => Z.scene.getObjectByName(g));
  const raggio = new THREE.Raycaster();
  raggio.camera = Z.camera;
  return Object.entries(dati).flatMap(([nome, v]) => (Array.isArray(v[0]) ? v : [v]).map(([x, z, fonte]) => {
    // 8 cm di lato: i torniti hanno un forellino sull'asse
    raggio.set(new THREE.Vector3(x + 0.07, 200, z + 0.04), new THREE.Vector3(0, -1, 0));
    const h = raggio.intersectObjects(gruppi, true).find(h => h.object.isMesh);
    const vero = h ? h.point.y - Z.city.height(x, z) : 0, alto = +vero.toFixed(1);
    return { nome, x, z, fonte, alto, ok: vero >= ALTO[nome] - 0.01 };
  }));
}, { dati, ALTO });
console.table(esiti);
if (err.length) console.log(err);
await b.close();
process.exit(esiti.every(e => e.ok) && !err.length ? 0 : 1);
