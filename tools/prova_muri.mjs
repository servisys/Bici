// Nella prova (prova-osm.html) quello che si vede è solido e dove non c'è niente si passa, con
// l'ingombro vero di chi passa. Da tanti punti attorno ai monumenti si tira un raggio all'altezza del
// corpo, poi si manda avanti il personaggio (o il mezzo) e si guarda se attraversa un muro disegnato o
// se si ferma nel vuoto.
//   python3 -m http.server 8765 &   node tools/prova_muri.mjs [http://localhost:8765] [piedi,bici,auto]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 260 } });
const err = [];
p.on('pageerror', e => err.push(e.message));
await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
await p.route(u => u.hostname !== 'localhost', r => r.abort());
await p.goto((process.argv[2] || 'http://localhost:8765') + '/prova-osm.html', { waitUntil: 'commit', timeout: 300000 });
await p.waitForFunction(() => window.zona, null, { timeout: 400000, polling: 1000 });
const esiti = await p.evaluate(async mezzi => {
  const Z = window.zona; Z.renderer.setAnimationLoop(null);
  const THREE = await import('./vendor/three.module.min.js');
  Z.scene.updateMatrixWorld(true);
  const gruppi = Object.keys(Z.monumenti.pesi).map(g => Z.scene.getObjectByName(g));
  // i raggi di three.js su tutti i triangoli sono troppo lenti: qui si tengono solo le facce verticali,
  // a quadretti di due metri
  const griglia = new Map(), v = new THREE.Vector3();
  // tutta la scena (anche le case fatte in automatico), senza i mezzi e il cielo
  for (const g of Z.scene.children.filter(o => o.visible && o !== Z.ride.object && o.geometry?.type !== 'SphereGeometry' && !o.isPoints)) g.traverseVisible(o => {
    const a = o.isMesh && !o.isInstancedMesh && o.geometry.attributes.position;
    // le foto delle facciate sono ritagli con i vuoti trasparenti: la faccia intera non è un muro
    if (!a?.array || o.geometry.type === 'SphereGeometry' || o.material?.uniforms?.alto || o.material?.alphaTest > 0 || o.material?.transparent) return;
    const idx = o.geometry.index?.array, n = idx ? idx.length : a.count;
    for (let t = 0; t + 2 < n; t += 3) {
      const T = [0, 1, 2].map(k => v.fromBufferAttribute(a, idx ? idx[t + k] : t + k).applyMatrix4(o.matrixWorld).clone());
      const N = T[1].clone().sub(T[0]).cross(T[2].clone().sub(T[0])).normalize();
      if (!(Math.abs(N.y) < 0.3)) continue;
      const xs = T.map(p => p.x), zs = T.map(p => p.z);
      for (let i = Math.floor(Math.min(...xs) / 2); i <= Math.floor(Math.max(...xs) / 2); i++)
        for (let j = Math.floor(Math.min(...zs) / 2); j <= Math.floor(Math.max(...zs) / 2); j++) {
          const k = i * 100000 + j;
          if (!griglia.has(k)) griglia.set(k, []);
          griglia.get(k).push(T);
        }
    }
  });
  const raggio = new THREE.Ray(), q = new THREE.Vector3();
  const colpo = (x, y, z, dx, dz, lontano) => {
    raggio.origin.set(x, y, z); raggio.direction.set(dx, 0, dz);
    let d;
    for (let s = 0; s < lontano + 0.5; s += 0.5)
      for (const T of griglia.get(Math.floor((x + dx * Math.min(s, lontano)) / 2) * 100000 + Math.floor((z + dz * Math.min(s, lontano)) / 2)) || []) {
        if (!raggio.intersectTriangle(T[0], T[1], T[2], false, q)) continue;
        const l = q.distanceTo(raggio.origin);
        if (l <= lontano && !(d <= l)) d = l;
      }
    return d;
  };
  // mezzo larghezza e mezza lunghezza di chi passa, e l'altezza a cui si guarda
  const CORPO = { piedi: { largo: 0.32, lungo: 0.32 }, bici: { largo: 0.35, lungo: 0.9 }, auto: { largo: 0.95, lungo: 2.05 } };
  const out = [];
  for (const mezzo of mezzi) {
    Z.scegli(mezzo);
    const r = Z.ride, { largo, lungo } = CORPO[mezzo];
    let seme = 7;
    const caso = () => (seme = seme * 16807 % 2147483647) / 2147483647;
    const muri = { provati: 0, attraversati: [] }, vuoti = { provati: 0, fermi: [] };
    for (const [x0, z0, x1, z1] of [[-20, -80, 75, 5], [-15, -235, 110, -75], [-195, -40, -105, 35]])
      for (let n = 0, da = muri.provati + vuoti.provati; n < 5000 && muri.provati + vuoti.provati < da + 800; n++) {
        const x = x0 + caso() * (x1 - x0), z = z0 + caso() * (z1 - z0), a = caso() * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
        r.place(x, z, a);
        const y = Z.city.height(x, z), piedi = mezzo === 'piedi' ? r.piedi : y;
        if (piedi - y > 0.3) continue;
        // si parte con spazio libero tutto attorno
        if (Array.from({ length: 12 }, (_, k) => k * Math.PI / 6).some(t => colpo(x, piedi + 1, z, Math.sin(t), Math.cos(t), lungo + 0.3) !== undefined)) continue;
        const tre = h => [-largo * 0.9, 0, largo * 0.9].map(l => colpo(x + dz * l, piedi + h, z - dx * l, dx, dz, lungo + 3.5));
        const basso = tre(0.8), alto = tre(1.2), centro = Math.min(basso[1] ?? 99, alto[1] ?? 99);
        const muro = basso[1] !== undefined && alto[1] !== undefined && centro < lungo + 2.5;
        const vuoto = [...basso, ...alto, ...tre(0.45)].every(d => d === undefined) &&
          [0.8, 1.6, 2.4, 3.2].every(s => Math.abs(Z.city.height(x + dx * s, z + dz * s) - y) < 0.25);
        if (!muro && !vuoto) continue;
        // a ogni passo: il centro ha attraversato una faccia disegnata all'altezza del corpo?
        let passato;
        for (let f = 0; f < 150; f++) {
          const px = r.x, pz = r.z;
          r.update(1 / 30, { steer: 0, pedal: true, gas: 1, brake: false, hand: false, up: false, down: false, sprint: false });
          const l = Math.hypot(r.x - px, r.z - pz), su = mezzo === 'piedi' ? r.piedi : Z.city.height(r.x, r.z);
          if (l > 1e-3 && !passato && colpo(px, su + 1, pz, (r.x - px) / l, (r.z - pz) / l, l) !== undefined) passato = `${r.x.toFixed(1)},${r.z.toFixed(1)}`;
        }
        const fatta = (r.x - x) * dx + (r.z - z) * dz;
        if (muro) {
          muri.provati++;
          if (passato) muri.attraversati.push(`${x.toFixed(1)},${z.toFixed(1)} dir ${a.toFixed(2)} muro in ${passato}`);
        } else {
          vuoti.provati++;
          if (fatta < 1.5) vuoti.fermi.push(`${x.toFixed(1)},${z.toFixed(1)} dir ${a.toFixed(2)} fatti ${fatta.toFixed(1)}`);
        }
      }
    out.push({ mezzo, muri: muri.provati, attraversati: muri.attraversati.length, vuoti: vuoti.provati, fermi: vuoti.fermi.length, esempi: [...muri.attraversati.slice(0, 6), ...vuoti.fermi.slice(0, 6)] });
  }
  return out;
}, (process.argv[3] || 'piedi,bici,auto').split(','));
for (const e of esiti) console.log(JSON.stringify(e, null, 1));
if (err.length) console.log(err);
await b.close();
// quanto è tollerato: restano spigoli presi di striscio (attraversati) e ostacoli senza facce che il
// raggio veda (fermi); oltre queste quote il controllo fallisce
const SOGLIE = { attraversati: 0.045, fermi: 0.06 };
const male = esiti.filter(e => !e.muri || e.attraversati > e.muri * SOGLIE.attraversati || e.fermi > e.vuoti * SOGLIE.fermi);
process.exit(male.length || err.length ? 1 : 0);
