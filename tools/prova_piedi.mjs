// A piedi sulle gradinate della prova (prova-osm.html): la quota dei piedi non deve stare sotto il
// gradino disegnato. Si cammina lungo ogni salita e a ogni passo si guarda con un raggio che cosa
// c'è disegnato appena sopra i piedi.
//   python3 -m http.server 8765 &   node tools/prova_piedi.mjs [http://localhost:8765]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const SALITE = {                      // percorso a terra di ogni gradinata
  'scalinata del Castello': [[22.5, -81.5], [25.2, -85.6], [35.5, -99.5], [36.3, -100.6]],
  'dalla cima della scalinata al piazzale': [[36.3, -100.6], [30.8, -103], [25.3, -106.5], [22.3, -109.6], [20.4, -113.8], [15.1, -116.9], [10.7, -123.8], [8.9, -130.1], [8.9, -135.8], [5.5, -142], [3, -147]],
  'dal bivio verso l\'ingresso': [[22.3, -109.6], [31.8, -115.5], [53.8, -129.4], [52.6, -131.6]],
  'gradini a semicerchio del Castello': 'scalone:centro',
  'rampe dello scalone, sinistra': 'scalone:-1',
  'rampe dello scalone, destra': 'scalone:1',
  'piazza Matteotti, dai bordi al centro': [[-118, -5], [-145, -5]],
  'portico della salita, dal fondo all\'uscita': 'portico',
};
const MINIMA = { 'scalinata del Castello': 8, 'gradini a semicerchio del Castello': 1.5, 'rampe dello scalone, sinistra': 7.5, 'rampe dello scalone, destra': 7.5 };
const SOTTO = 0.2;                    // di quanto i piedi possono stare sotto il disegno (mezzo gradino)

const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 260 } });
const err = [];
p.on('pageerror', e => err.push(e.message));
// senza fotogrammi le forme restano in memoria e il raggio le può leggere
await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
await p.route(u => u.hostname !== 'localhost', r => r.abort());
await p.goto((process.argv[2] || 'http://localhost:8765') + '/prova-osm.html', { waitUntil: 'commit', timeout: 300000 });
await p.waitForFunction(() => window.zona, null, { timeout: 400000, polling: 1000 });
const esiti = await p.evaluate(async ({ SALITE, SOTTO, MINIMA }) => {
  const Z = window.zona; Z.renderer.setAnimationLoop(null);
  const THREE = await import('./vendor/three.module.min.js');
  const { davanti } = await import('./js/castello.js');
  const gruppi = Object.keys(Z.monumenti.pesi).map(g => Z.scene.getObjectByName(g));
  Z.scene.updateMatrixWorld(true);
  const raggio = new THREE.Raycaster(), giu = new THREE.Vector3(0, -1, 0);
  // la superficie piana disegnata più alta fra i piedi e due metri sopra
  const disegno = (x, z, y) => {
    raggio.set(new THREE.Vector3(x, y + 2, z), giu); raggio.far = 2.6;
    return raggio.intersectObjects(gruppi, true).find(h => Math.abs(h.face.normal.y) > 0.8)?.point.y;
  };
  // lo scalone: il semicerchio davanti al portone e le due rampe (misure di js/castello.js)
  const scalone = quale => {
    const M = 35.3, AV = 5, IN = 2.7, SP = 0, Q = (s, o) => davanti(s, o);
    if (quale === 'centro') return [Q(M, AV + 6), Q(M, AV + 0.4)];
    const d = +quale, s = x => M + d * x;
    return [Q(M, AV + 6), Q(M, AV + 0.5), Q(s(0.9), (IN + AV) / 2), Q(s(7.2), (IN + AV) / 2), Q(s(8), (IN + AV) / 2), Q(s(7.9), (SP + IN) / 2), Q(s(1.9), (SP + IN) / 2)];
  };
  // il portico della salita: a metà fra colonne e muro, dai gradini in basso a oltre il corpo in cima (js/landmarks.js)
  const portico = () => {
    const linea = [[29, -80], [39, -82], [52, -87], [59, -91], [66, -98], [82, -116], [88, -126], [91, -131], [92, -139]], off = 5.45;
    const lati = linea.slice(1).map(([bx, bz], i) => { const [ax, az] = linea[i], l = Math.hypot(bx - ax, bz - az); return { ax, az, ux: (bx - ax) / l, uz: (bz - az) / l, l }; });
    const tutta = lati.reduce((s, t) => s + t.l, 0);
    const at = s => { let i = 0; while (i < lati.length - 1 && s > lati[i].l) s -= lati[i++].l; const t = lati[i]; return [t.ax + t.ux * s - t.uz * off, t.az + t.uz * s + t.ux * off]; };
    return [-4, ...Array.from({ length: Math.ceil(tutta / 3) }, (_, k) => k * 3), tutta, tutta + 3.6, tutta + 7].map(at);
  };
  const out = [];
  // le gradinate dritte dichiarate dai monumenti (piazza Libertà e le altre): si parte ai piedi e si sale
  Z.city.stairs.filter(s => !s.y && s.reach > 0.5 && s.top > s.low + 0.2).forEach((s, n) => {
    const P = d => [s.a[0] + s.u[0] * s.len * 0.35 + s.out[0] * d, s.a[1] + s.u[1] * s.len * 0.35 + s.out[1] * d];
    // dove in cima c'è il basamento della statua della Pace non si passa: è giusto così
    const pace = Z.monumenti.oggetti.pace;
    if (pace && Math.hypot(P(-0.2)[0] - pace[0], P(-0.2)[1] - pace[1]) < 3.5) return;
    SALITE[`gradinata ${n + 1} (${P(0).map(Math.round)})`] = [P(s.reach + 0.8), P(-0.2)];
  });
  for (const [nome, via] of Object.entries(SALITE)) {
    const P = via === 'portico' ? portico() : typeof via === 'string' ? scalone(via.split(':')[1]) : via;
    Z.scegli('piedi');
    const r = Z.ride;
    r.place(P[0][0], P[0][1], Math.atan2(P[1][0] - P[0][0], P[1][1] - P[0][1]));
    let k = 1, peggio = 0, dove = '', bx = r.x, bz = r.z, alto = r.piedi, basso = r.piedi;
    for (let f = 0; f < 3600 && k < P.length; f++) {
      const dx = P[k][0] - r.x, dz = P[k][1] - r.z;
      if (Math.hypot(dx, dz) < 0.6) { k++; continue; }
      let a = Math.atan2(dx, dz) - r.heading; a = Math.atan2(Math.sin(a), Math.cos(a));
      r.update(1 / 30, { steer: Math.max(-1, Math.min(1, -a * 2)), pedal: Math.abs(a) < 0.6, brake: false, hand: false, up: false, down: false, sprint: false });
      alto = Math.max(alto, r.piedi);
      const y = disegno(r.x, r.z, r.piedi);
      if (y !== undefined && y - r.piedi > peggio) { peggio = y - r.piedi; dove = `${r.x.toFixed(1)},${r.z.toFixed(1)}`; }
      if (f % 150 === 149) { if (Math.hypot(r.x - bx, r.z - bz) < 0.5) break; bx = r.x; bz = r.z; }
    }
    out.push({ nome, ok: k === P.length && peggio <= SOTTO && alto - basso >= (MINIMA[nome] ?? 0), tappe: `${k}/${P.length}`, salita: +(alto - basso).toFixed(1), sotto: +peggio.toFixed(2), dove });
  }
  return out;
}, { SALITE, SOTTO, MINIMA });
console.table(esiti);
if (err.length) console.log(err);
await b.close();
process.exit(esiti.every(e => e.ok) && !err.length ? 0 : 1);
