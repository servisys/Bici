// Controllo della geometria del mondo, coi moduli veri del gioco caricati in Chromium.
//
//   node tools/controlla_mondo.mjs                    tutte le città; esce 1 se peggiora rispetto alle attese
//   node tools/controlla_mondo.mjs udine,grado        solo alcune
//   node tools/controlla_mondo.mjs --aggiorna         riscrive tools/mondo-attese.json
//   ... --zona=0,0,300                                solo entro 300 m da (x, z): l'area pilota di Piazza Libertà
//   ... --dettagli=/percorso/file.json                ogni errore con coordinate, tassello ed edificio
//   ... --radice=/altra/copia                         misura il gioco di un'altra cartella (per il "prima")
//
// Controlla: sagome degli edifici (incroci, punti doppi, ali senza spessore, tetto), lamelle di muro
// fra due varchi, muri sospesi sopra una conca del terreno, fessure fra tasselli (sulle maglie vere),
// quote non valide e la bici che attraversa un muro a fotogrammi lenti. Le strade le controlla
// tools/controlla_strade.mjs. Serve Playwright con Chromium.
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const QUI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const argomenti = process.argv.slice(2);
const opzione = n => argomenti.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const ROOT = path.resolve(opzione('radice') ?? QUI);
const LUOGHI = ['udine', 'lauzacco', 'cividale', 'gemona', 'grado', 'aquileia', 'palmanova', 'lignano', 'talmassons',
  'trieste', 'costiera', 'gorizia', 'pordenone', 'tolmezzo', 'tarvisio'];
const scelti = argomenti.find(a => !a.startsWith('--'))?.split(',') ?? LUOGHI;
const zona = opzione('zona')?.split(',').map(Number);
const TIPI = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
// i due moduli dei controlli vengono sempre da qui, così si misura anche una versione che non li ha
const DEI_CONTROLLI = ['/js/controlli.js', '/js/controlli-mondo.js'];

const server = createServer(async (req, res) => {
  const nome = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const radice = DEI_CONTROLLI.includes(nome) ? QUI : ROOT, file = path.join(radice, nome);
  try {
    if (!file.startsWith(radice)) throw new Error();
    const corpo = await readFile(file);
    res.writeHead(200, { 'content-type': TIPI[path.extname(file)] ?? 'application/octet-stream' });
    res.end(corpo);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const contesto = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
await contesto.route(u => u.hostname !== '127.0.0.1', r => r.abort());          // niente rete esterna
const page = await contesto.newPage();
const errori = [];
page.on('pageerror', e => errori.push(e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/friuli.html?traffico=no&leggera=no`, { waitUntil: 'commit' });
await page.waitForFunction(() => !!window.gioco?.R, null, { timeout: 300000 });

const esiti = {};
for (const id of scelti) {
  const r = esiti[id] = await page.evaluate(controlla, { id, zona });
  console.log(id.padEnd(11), `edifici ${r.edifici}, coppie di tasselli ${r.coppie} |`,
    Object.entries(r.conta).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ') || 'nessun difetto',
    `| carico ${r.carico} ms, maglie ${r.maglie} ms, ${r.triangoli} triangoli di suolo`);
}
const bici = await page.evaluate(controllaBici);
console.log('bici contro un muro (fotogrammi da 50 ms, 60 km/h):', bici ? 'ATTRAVERSA' : 'si ferma');
const scale = await page.evaluate(controllaScale);
console.log('gradini di Piazza Libertà verso la salita:', scale.length ? scale.join('; ') : 'a piedi si passa, la bici no');
await browser.close();
server.close();

const dettagli = opzione('dettagli');
if (dettagli) await writeFile(dettagli, JSON.stringify(esiti));
const file = path.join(QUI, 'tools', 'mondo-attese.json');
const attese = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : {};
let peggio = errori.length + (bici ? 1 : 0) + scale.length;
for (const e of errori) console.log('ERRORE nella pagina:', e);
if (argomenti.includes('--aggiorna')) {
  for (const [id, r] of Object.entries(esiti)) attese[id] = Object.fromEntries(Object.entries(r.conta).filter(([, n]) => n));
  await writeFile(file, JSON.stringify(attese, null, 1) + '\n');
  peggio = 0;
} else if (!zona)
  for (const [id, r] of Object.entries(esiti))
    for (const [tipo, n] of Object.entries(r.conta)) {
      const prima = attese[id]?.[tipo] ?? 0;
      if (n <= prima) continue;
      peggio++;
      console.log(`PEGGIORATO ${id}: ${tipo} ${prima} -> ${n}`);
      for (const e of r.errori.filter(e => e.tipo === tipo).slice(0, 5)) console.log(`    x ${e.x}, z ${e.z}, tassello ${e.tassello}, edificio ${e.id} (${e.v})`);
    }
process.exit(peggio ? 1 : 0);

// ---- quel che gira nella pagina -------------------------------------------

async function controlla({ id, zona }) {
  const { loadCity } = await import('/js/data.js'), { World } = await import('/js/world.js'), sg = await import('/js/sangiacomo.js');
  const { controllaEdificio } = await import('/js/controlli-mondo.js'), { affondo } = await import('/js/controlli.js');
  const suolo = await import('/js/suolo.js').catch(() => null);
  if (id === 'udine') sg.accendiSanGiacomo();
  let t0 = performance.now();
  const c = await loadCity(`/data/${id}.json`, id);
  const carico = Math.round(performance.now() - t0);
  if (id === 'udine') sg.spegniSanGiacomo();
  const C = 250, T = c.terrain;
  const dentro = (x, z) => !zona || Math.hypot(x - zona[0], z - zona[1]) <= zona[2];
  const errori = [];
  const segna = (tipo, x, z, ident, v) => dentro(x, z) && errori.push({ tipo, x: +x.toFixed(1), z: +z.toFixed(1), tassello: `${Math.floor(x / C)},${Math.floor(z / C)}`, id: ident, v: +v.toFixed(2) });

  // il muro disegnato arriva fino a terra? Si costruisce l'edificio come fa il gioco e, nel punto in
  // cui il terreno scende di più sotto ogni lato, si cerca il punto più basso dei triangoli del muro
  const { Mesh } = await import('/js/geom.js');
  c.porticos ||= [];
  const disegno = { city: c, openPhotos: [], photos: [], facciate: null, tettoVero: () => null };
  const sospesi = (b, k) => {
    const lati = [];
    for (const r of b.rings)
      for (let i = 0; i < r.length; i += 2) {
        const j = (i + 2) % r.length, ax = r[i], az = r[i + 1], bx = r[j], bz = r[j + 1], len = Math.hypot(bx - ax, bz - az);
        if (affondo(c.height, ax, az, bx, bz) < 0.35 || c.openings(ax, az, bx, bz).length) continue;
        const ya = c.height(ax, az), yb = c.height(bx, bz);
        let peggio = 0, t = 0;
        for (let m = 1; m < len; m++) { const u = m / len, d = ya + (yb - ya) * u - c.height(ax + (bx - ax) * u, az + (bz - az) * u); if (d > peggio) { peggio = d; t = u; } }
        lati.push({ ax, az, bx, bz, len, t });
      }
    if (!lati.length) return;
    const M = {};
    const tutte = new Proxy(M, { get: (o, n) => o[n] ||= new Mesh() });
    World.prototype.building.call(disegno, { ...b, landmark: null, style: undefined, i: k }, tutte);
    for (const l of lati) {
      const ux = (l.bx - l.ax) / l.len, uz = (l.bz - l.az) / l.len, s = l.t * l.len;
      let basso = Infinity;
      for (const [nome, m] of Object.entries(M)) {
        if (nome === 'shade') continue;                       // l'ombra al piede non è muro
        for (let f = 0; f < m.p.length; f += 9) {
          const v = [0, 3, 6].map(o => ({ s: (m.p[f + o] - l.ax) * ux + (m.p[f + o + 2] - l.az) * uz, f: (m.p[f + o + 2] - l.az) * ux - (m.p[f + o] - l.ax) * uz, y: m.p[f + o + 1] }));
          if (v.some(q => Math.abs(q.f) > 0.02)) continue;    // non sta sul filo di questo lato
          for (const [a, d] of [[v[0], v[1]], [v[1], v[2]], [v[2], v[0]]])
            if ((a.s - s) * (d.s - s) <= 0 && a.s !== d.s) basso = Math.min(basso, a.y + (d.y - a.y) * (s - a.s) / (d.s - a.s));
        }
      }
      const x = l.ax + (l.bx - l.ax) * l.t, z = l.az + (l.bz - l.az) * l.t, vuoto = basso - c.height(x, z);
      if (basso < Infinity && vuoto > 0.05) segna('vuotoSotto', x, z, k, vuoto);
    }
  };

  // edifici
  let edifici = 0;
  c.buildings.forEach((b, k) => {
    if (b.skip || !dentro(b.rings[0][0], b.rings[0][1])) return;
    edifici++;
    controllaEdificio(c, b, k, segna);
    if (!b.own && !b.ownWalls && !c.landmarks.has(k)) sospesi(b, k);
  });

  // quote non valide
  for (let k = 0; k < T.h.length; k++)
    if (!Number.isFinite(T.h[k])) segna('quotaNonValida', T.x0 + (k % T.nx) * T.cell, T.z0 + Math.floor(k / T.nx) * T.cell, -1, 0);

  // fessure fra tasselli: si costruiscono le maglie come le disegna il gioco e si confrontano i bordi
  const finto = { city: c, textures: { detail: null }, suoloMisto: World.prototype.suoloMisto, suoloMesh: g => g };
  const fatte = new Map();
  let triangoli = 0, maglie = 0;
  const maglia = (i, j) => {
    const k = `${i},${j}`;
    if (fatte.has(k)) return fatte.get(k);
    t0 = performance.now();
    const g = World.prototype.ground.call(finto, { i, j });
    maglie += performance.now() - t0;
    const p = g.attributes.position.array, idx = g.index.array, n = g.userData.fitta ?? idx.length;
    triangoli += n / 3;
    const lati = { o: [], e: [], n: [], s: [] };
    const visti = new Set();
    for (let t = 0; t < n; t++) {
      const v = idx[t];
      if (visti.has(v)) continue;
      visti.add(v);
      const x = p[3 * v] - i * C, y = p[3 * v + 1], z = p[3 * v + 2] - j * C;
      if (Math.abs(x) < 0.01) lati.o.push([z, y]);
      if (Math.abs(x - C) < 0.01) lati.e.push([z, y]);
      if (Math.abs(z) < 0.01) lati.n.push([x, y]);
      if (Math.abs(z - C) < 0.01) lati.s.push([x, y]);
    }
    for (const l of Object.values(lati)) l.sort((a, b) => a[0] - b[0]);
    g.dispose();
    fatte.set(k, lati);
    return lati;
  };
  const quota = (lato, s) => {
    let k = 1;
    while (k < lato.length - 1 && lato[k][0] < s) k++;
    const [a, ya] = lato[k - 1], [b, yb] = lato[k];
    return ya + (yb - ya) * (b > a ? (s - a) / (b - a) : 0);
  };
  const fine = (i, j) => {                        // solo i tasselli dove la maglia può differire
    const box = [...(c.gorge?.box ? [c.gorge.box] : c.fitte ?? (c.fine ? [c.fine] : []))];
    if (box.some(b => (i + 1) * C > b.x0 && i * C < b.x1 && (j + 1) * C > b.z0 && j * C < b.z1)) return true;
    if (c.piani?.nel(i * C, j * C, (i + 1) * C, (j + 1) * C).some(o => o.sotto)) return true;
    if (id === 'udine' && i >= -12 && i <= 0 && j >= -9 && j <= 0) return true;
    if (c.divise) for (let a = 0; a < 10; a++) for (let b = 0; b < 10; b++) if (c.divise.has((i * 10 + a) * 100000 + j * 10 + b)) return true;
    return false;
  };
  const xa = Math.floor(T.x0 / C), xb = Math.floor((T.x0 + (T.nx - 1) * T.cell) / C), za = Math.floor(T.z0 / C), zb = Math.floor((T.z0 + (T.nz - 1) * T.cell) / C);
  let coppie = 0;
  for (let i = xa; i < xb; i++)
    for (let j = za; j < zb; j++)
      for (const [di, dj, a, b] of [[1, 0, 'e', 'o'], [0, 1, 's', 'n']]) {
        if (!dentro((i + 0.5 + di / 2) * C, (j + 0.5 + dj / 2) * C) || !fine(i, j) && !fine(i + di, j + dj)) continue;
        const A = maglia(i, j)[a], B = maglia(i + di, j + dj)[b];
        coppie++;
        let peggio = 0, dove = 0;
        for (const [s] of [...A, ...B]) { const d = Math.abs(quota(A, s) - quota(B, s)); if (d > peggio) { peggio = d; dove = s; } }
        if (peggio > 0.02) segna('fessura', di ? (i + 1) * C : i * C + dove, di ? j * C + dove : (j + 1) * C, -1, peggio);
      }

  const conta = {};
  for (const e of errori) conta[e.tipo] = (conta[e.tipo] || 0) + 1;
  errori.sort((a, b) => a.tipo.localeCompare(b.tipo) || b.v - a.v);
  return { edifici, coppie, carico, maglie: Math.round(maglie), triangoli, conta, errori };
}

// la bici di chi gioca contro un muro, a fotogrammi lenti: passa dall'altra parte?
async function controllaBici() {
  const { Bike } = await import('/js/bike.js');
  const muro = [-20, 10, 20, 10];
  for (let parte = 0; parte < 1; parte += 0.1) {
    const b = Object.assign(Object.create(Bike.prototype), {
      city: { onRoad: () => null, height: () => 0, walls: { near: () => [muro] }, inOpening: () => false },
      x: 0, z: 10 - 3 - parte, heading: 0, speed: 16.7, steer: 0, drift: 0, loose: 0, lean: 0, distance: 0, crank: 0,
      model: { pedal() {}, wheels: [] }, marks: { draw() {}, lift() {} },
      object: { position: { set() {} }, rotation: {} }, tilt: { rotation: { set() {} } },
    });
    for (let f = 0; f < 20; f++) { b.update(0.05, { steer: 0, pedal: true, sprint: true }); if (b.z > 10) return true; }
  }
  return false;
}

// i gradini sul lato della salita: a piedi si scende dalla piazza e si risale, in bici non si sale
async function controllaScale() {
  const { loadCity } = await import('/js/data.js'), L = await import('/js/liberta.js'), { Walker } = await import('/js/mezzi.js');
  const { Bike } = await import('/js/bike.js'), { Mesh } = await import('/js/geom.js');
  const c = await loadCity('/data/udine.json', 'udine');
  L.terrace(c, { stone: new Mesh(), plain: new Mesh() }, () => {});
  const guai = [];
  // punti del bordo senza parapetto, con la direzione che esce dalla piazza
  for (const [x, z] of [[-3, -42.3], [-1.8, -45.1], [0.5, -49], [3.1, -52.7], [5.7, -56.3]]) {
    const n = [-0.85, -0.53];
    for (const [verso, m] of [[1, -4], [-1, 5]]) {
      const w = Object.assign(Object.create(Walker.prototype), { city: c, x: x + n[0] * m, z: z + n[1] * m });
      for (let k = 0; k < 180; k++) { w.x += n[0] * verso * 0.05; w.z += n[1] * verso * 0.05; w.collide(); }
      if (((w.x - x) * n[0] + (w.z - z) * n[1]) * verso < 2) guai.push(`a piedi bloccato ${verso > 0 ? 'in uscita' : 'in entrata'} a ${x},${z}`);
    }
    const b = Object.assign(Object.create(Bike.prototype), { city: c, x: x + n[0] * 4, z: z + n[1] * 4, speed: 3 });
    for (let k = 0; k < 120; k++) { b.x -= n[0] * 0.05; b.z -= n[1] * 0.05; b.collide(Math.atan2(-n[0], -n[1])); }
    if ((b.x - x) * n[0] + (b.z - z) * n[1] < 0) guai.push(`la bici sale sulla piazza a ${x},${z}`);
  }
  // vicino alla fontana una scalinata dei dati finisce contro il muro: non si deve passare
  for (const x of [52, 52.5, 53]) {
    const z = -18 - (x - 51) * 3 / 8, n = [0.351, 0.936];
    const w = Object.assign(Object.create(Walker.prototype), { city: c, x: x + n[0] * 3, z: z + n[1] * 3 });
    for (let k = 0; k < 120; k++) { w.x -= n[0] * 0.05; w.z -= n[1] * 0.05; w.collide(); }
    if ((w.x - x) * n[0] + (w.z - z) * n[1] < 0) guai.push(`a piedi si attraversa il muro a ${x},${z.toFixed(1)}`);
  }
  return guai;
}
