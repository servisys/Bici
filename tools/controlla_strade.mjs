// Controllo di tutte le strade del gioco: carica ogni luogo come lo fa il gioco e misura le carreggiate.
//
//   node tools/controlla_strade.mjs                 confronta con tools/strade-attese.json (esce 1 se peggiora)
//   node tools/controlla_strade.mjs --aggiorna      riscrive le attese
//   node tools/controlla_strade.mjs udine,grado     solo alcuni luoghi
//   ... --dettagli=/percorso/file.json              elenco dei punti difettosi
//
// Serve Playwright con Chromium. Soglie ed eccezioni: tools/strade-soglie.json.
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const LUOGHI = ['udine', 'lauzacco', 'cividale', 'gemona', 'grado', 'aquileia', 'palmanova', 'lignano', 'talmassons',
  'trieste', 'costiera', 'gorizia', 'pordenone', 'tolmezzo', 'tarvisio'];
const argomenti = process.argv.slice(2);
const aggiorna = argomenti.includes('--aggiorna');
const dettagli = argomenti.find(a => a.startsWith('--dettagli='))?.slice(11);
const scelti = argomenti.find(a => !a.startsWith('--'))?.split(',') ?? [...LUOGHI, 'carta'];
const { soglie, eccezioni } = JSON.parse(await readFile(path.join(ROOT, 'tools', 'strade-soglie.json'), 'utf8'));
const TIPI = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };

const server = createServer(async (req, res) => {
  const file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try {
    if (!file.startsWith(ROOT)) throw new Error();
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
// il gioco carica da sé la città di partenza: si aspetta che abbia finito, sennò i due caricamenti si
// intrecciano (hanno cose in comune) e i conteggi cambiano da una volta all'altra
await page.waitForFunction(() => window.gioco.unica?.pronta, null, { timeout: 120000 }).catch(() => console.log('il gioco non ha caricato una città da sé'));

const esiti = {};
for (const id of scelti) {
  const profilo = existsSync(path.join(ROOT, 'data', 'profili', `${id}.json`));
  esiti[id] = await page.evaluate(id === 'carta' ? controllaCarta : controllaLuogo, { id, soglie, profilo });
  for (const e of eccezioni.filter(e => e.luogo === id)) {
    const l = esiti[id].difetti[e.tipo];
    if (l) esiti[id].difetti[e.tipo] = l.filter(p => Math.hypot((p.lon - e.lon) * 77300, (p.lat - e.lat) * 111132) > e.raggio);
  }
  const r = esiti[id];
  console.log(id.padEnd(11), Object.entries(r.km).map(([k, v]) => `${k} ${v.toFixed(1)} km`).join(', '), '|',
    Object.entries(r.difetti).filter(([, v]) => v.length).map(([k, v]) => `${k} ${v.length}`).join(', ') || 'nessun difetto');
}
await browser.close();
server.close();

if (dettagli) await writeFile(dettagli, JSON.stringify(esiti));
const file = path.join(ROOT, 'tools', 'strade-attese.json');
const attese = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : {};
const conta = r => Object.fromEntries(Object.entries(r.difetti).map(([k, v]) => [k, v.length]));
let peggio = errori.length;
for (const e of errori) console.log('ERRORE nella pagina:', e);
if (aggiorna) {
  for (const [id, r] of Object.entries(esiti)) attese[id] = conta(r);
  await writeFile(file, JSON.stringify(attese, null, 1) + '\n');
} else
  for (const [id, r] of Object.entries(esiti))
    for (const [tipo, n] of Object.entries(conta(r))) {
      const prima = attese[id]?.[tipo] ?? 0;
      if (n <= prima + soglie.margine_punti) continue;
      peggio++;
      console.log(`PEGGIORATO ${id}: ${tipo} ${prima} -> ${n}`);
      for (const p of r.difetti[tipo].sort((a, b) => b.v - a.v).slice(0, 5)) console.log(`    ${p.via || '(senza nome)'} ${p.lat},${p.lon} (${p.v})`);
    }
process.exit(peggio && !aggiorna ? 1 : 0);

// ---- quel che gira nella pagina -------------------------------------------

async function controllaLuogo({ id, soglie, profilo }) {
  const { loadCity } = await import('/js/data.js'), sg = await import('/js/sangiacomo.js');
  if (id === 'udine') sg.accendiSanGiacomo();
  const c = await loadCity(`/data/${id}.json`, id);
  if (id === 'udine') sg.spegniSanGiacomo();
  const R = window.gioco.R, T = c.terrain, x1 = T.x0 + (T.nx - 1) * T.cell, z1 = T.z0 + (T.nz - 1) * T.cell;
  const kx = 111320 * Math.cos(c.origin[1] * Math.PI / 180);
  const difetti = { traverso: [], salita: [], lidar: [], casa: [], albero: [], acqua: [], buco: [], bordo: [] };
  // i punti vicini dello stesso tipo sono un difetto solo
  const presi = {};
  const segna = (tipo, x, z, via, v) => {
    const l = presi[tipo] ||= [];
    const g = l.find(p => Math.hypot(p.x - x, p.z - z) < 40);
    if (g) { if (v > g.d.v) g.d.v = +v.toFixed(2); return; }
    const d = { via: c.names[via], lat: +(c.origin[1] - z / 111132).toFixed(5), lon: +(c.origin[0] + x / kx).toFixed(5), v: +v.toFixed(2) };
    l.push({ x, z, d });
    difetti[tipo].push(d);
  };
  // il profilo LiDAR, dove c'è
  const misure = new Map();
  if (profilo) {
    const p = await (await fetch(`/data/profili/${id}.json`)).json();
    for (const [x, z, y] of p.punti) {
      const k = `${Math.floor(x / 100)},${Math.floor(z / 100)}`;
      if (!misure.has(k)) misure.set(k, []);
      misure.get(k).push([x / 10, z / 10, y / 10]);
    }
  }
  const lidar = (x, z) => {
    let vicino = 7, y;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++)
      for (const [u, v, q] of misure.get(`${Math.floor(x / 10) + a},${Math.floor(z / 10) + b}`) ?? []) {
        const d = Math.hypot(u - x, v - z);
        if (d < vicino) { vicino = d; y = q; }
      }
    return y;
  };
  const dentro = (x, z, r) => {
    let in_ = false;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
      if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) in_ = !in_;
    return in_;
  };
  const griglia = (cella) => {
    const m = new Map();
    return {
      metti(box, v) {
        for (let i = Math.floor(box[0] / cella); i <= Math.floor(box[2] / cella); i++)
          for (let j = Math.floor(box[1] / cella); j <= Math.floor(box[3] / cella); j++) {
            const k = `${i},${j}`;
            if (!m.has(k)) m.set(k, []);
            m.get(k).push(v);
          }
      },
      qui: (x, z) => m.get(`${Math.floor(x / cella)},${Math.floor(z / cella)}`) ?? [],
    };
  };
  const case_ = griglia(30), acque = griglia(100), segmenti = griglia(30);
  for (const b of c.buildings) if (!b.skip && !b.own && !b.ownWalls && b.h > 2.5) case_.metti(b.box, b);
  for (const a of c.areas) if (a.kind === 'water') acque.metti(a.box, a);
  const vie = c.roads.filter(r => r.type <= 3);
  for (const r of vie)
    for (let i = 0; i + 3 < r.pts.length; i += 2) {
      const s = r.pts.slice(i, i + 4);
      segmenti.metti([Math.min(s[0], s[2]) - 10, Math.min(s[1], s[3]) - 10, Math.max(s[0], s[2]) + 10, Math.max(s[1], s[3]) + 10], [s, r]);
    }
  const km = { principali: 0, secondarie: 0, 'di cui misurati': 0, 'di cui scostati': 0, 'principali scostati': 0 };
  for (const r of vie) {
    const main = r.type <= 2, mezza = r.w / 2;
    let prima = null, primaM;
    for (let i = 0; i + 3 < r.pts.length; i += 2) {
      const [ax, az, bx, bz] = r.pts.slice(i, i + 4), l = Math.hypot(bx - ax, bz - az);
      if (!l) continue;
      km[main ? 'principali' : 'secondarie'] += l / 1000;
      const ux = (bx - ax) / l, uz = (bz - az) / l;
      for (let s = 0; s < l; s += 5) {
        const x = ax + ux * s, z = az + uz * s;
        if (x < T.x0 || x > x1 || z < T.z0 || z > z1) { prima = null; continue; }
        const m = misure.size ? lidar(x, z) : undefined;
        if (m !== undefined) km['di cui misurati'] += Math.min(5, l - s) / 1000;
        // ponti, sottopassi e cavalcavia sono voluti
        if (r.bridge || c.piani?.vicino(x, z, mezza + 8)) { prima = null; continue; }
        const y = c.height(x, z);
        if (m !== undefined && Math.abs(y - m) > soglie.scarto_lidar_m) {
          km['di cui scostati'] += Math.min(5, l - s) / 1000;
          if (main) km['principali scostati'] += Math.min(5, l - s) / 1000;
        }
        const storto = Math.abs(c.height(x - uz * mezza, z + ux * mezza) - c.height(x + uz * mezza, z - ux * mezza)) / r.w;
        if (storto > (main ? soglie.traverso_principali : soglie.traverso_secondarie)) segna('traverso', x, z, r.name, storto);
        // se anche il rilievo sale così, è la strada vera
        if (prima && Math.abs(y - prima) / 5 > soglie.salita && !(m !== undefined && primaM !== undefined && Math.abs(m - primaM) / 5 > 0.75 * soglie.salita))
          segna('salita', x, z, r.name, Math.abs(y - prima) / 5);
        prima = y;
        primaM = m;
        if (m !== undefined && Math.abs(y - m) > soglie.scarto_lidar_m) segna('lidar', x, z, r.name, Math.abs(y - m));
        if (main && case_.qui(x, z).some(b => dentro(x, z, b.rings[0]) && !b.rings.slice(1).some(h => dentro(x, z, h)))) segna('casa', x, z, r.name, 1);
        if (acque.qui(x, z).some(a => dentro(x, z, a.rings[0]) && !a.rings.slice(1).some(h => dentro(x, z, h)))) segna('acqua', x, z, r.name, 1);
      }
    }
    // i capi senza seguito: buco (un'altra strada è lì a pochi metri) o fine dei dati
    for (const i of [0, r.pts.length - 2]) {
      const x = r.pts[i], z = r.pts[i + 1], j = i ? i - 2 : 2;
      if (r.pts.length < 4 || r.bridge || c.piani?.vicino(x, z, 12)) continue;
      let unito = false, buco = 1e9;
      const dx = x - r.pts[j], dz = z - r.pts[j + 1], l = Math.hypot(dx, dz) || 1;
      for (const [[sx, sz, tx, tz], altra] of segmenti.qui(x, z)) {
        if (altra === r) continue;
        const ex = tx - sx, ez = tz - sz, t = Math.max(0, Math.min(1, ((x - sx) * ex + (z - sz) * ez) / (ex * ex + ez * ez || 1)));
        const qx = sx + ex * t, qz = sz + ez * t, d = Math.hypot(x - qx, z - qz);
        if (d < altra.w / 2 + 0.6) { unito = true; break; }
        // davanti al capo: una strada che continua, non quella che corre di fianco
        if ((qx - x) * dx / l + (qz - z) * dz / l > 0.7 * d) buco = Math.min(buco, d - altra.w / 2);
      }
      if (!unito && buco < soglie.buco_max_m) segna('buco', x, z, r.name, buco);
    }
  }
  // alberi in carreggiata
  for (let k = 0; k < c.trees.length; k += 2) {
    const x = c.trees[k], z = c.trees[k + 1];
    for (const [[ax, az, bx, bz], r] of segmenti.qui(x, z)) {
      const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
      if (!r.bridge && Math.hypot(x - ax - ex * t, z - az - ez * t) < r.w / 2 - 0.3) { segna('albero', x, z, r.name, 1); break; }
    }
  }
  // le vie principali che arrivano al bordo dei dati e non proseguono nella carta
  const box = c.roads.reduce((b, { box }) => [Math.min(b[0], box[0]), Math.min(b[1], box[1]), Math.max(b[2], box[2]), Math.max(b[3], box[3])], [x1, z1, T.x0, T.z0]);
  const d = [Math.max(T.x0, box[0]), Math.max(T.z0, box[1]), Math.min(x1, box[2]), Math.min(z1, box[3])];
  const kc = Math.cos(R.origin[1] * Math.PI / 180) / Math.cos(c.origin[1] * Math.PI / 180);
  const ox = (c.origin[0] - R.origin[0]) * 111320 * Math.cos(R.origin[1] * Math.PI / 180), oz = (R.origin[1] - c.origin[1]) * 111132;
  const capi = new Map();
  for (const r of c.roads) if (r.type <= 2) for (const i of [0, r.pts.length - 2]) {
    const k = `${Math.round(r.pts[i])},${Math.round(r.pts[i + 1])}`;
    capi.set(k, (capi.get(k) || []).concat([[r, i]]));
  }
  const carta = [];
  for (const [, , a] of R.roads)
    for (let i = 2, x = a[0], z = a[1]; i < a.length; i += 2) {
      const ax = x / 10, az = z / 10; x += a[i]; z += a[i + 1];
      carta.push([ax, az, x / 10, z / 10]);
    }
  for (const [, v] of capi) {
    if (v.length > 1) continue;
    const [r, i] = v[0], x = r.pts[i], z = r.pts[i + 1], j = i ? i - 2 : 2;
    const dx = x - r.pts[j], dz = z - r.pts[j + 1], l = Math.hypot(dx, dz) || 1;
    let libero = 0;
    for (let s = 30; s <= 300; s += 30) if (!c.nearestRoad(x + dx / l * s, z + dz / l * s, 25)) libero++;
    if (Math.min(x - d[0], d[2] - x, z - d[1], d[3] - z) > 45 || libero < 8 || r.w < 6.9) continue;
    const X = ox + x * kc, Z = oz + z;
    if (!carta.some(([ax, az, bx, bz]) => {
      const t = Math.max(0, Math.min(1, ((X - ax) * (bx - ax) + (Z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
      return Math.hypot(X - ax - (bx - ax) * t, Z - az - (bz - az) * t) < 80;
    })) segna('bordo', x, z, r.name, 1);
  }
  return { km, difetti };
}

// Le strade della carta del Friuli: strisce appoggiate al terreno a pezzi di 40 m
async function controllaCarta({ soglie }) {
  const R = window.gioco.R, LIFT = 0.7, { tagli } = await import('/js/regione.js');
  const difetti = { salita: [], sepolta: [] };
  const km = { carta: 0, 'di cui ripidi': 0 };
  const lat = z => +(R.origin[1] - z / 111132).toFixed(5), lon = x => +(R.origin[0] + x / (111320 * Math.cos(R.origin[1] * Math.PI / 180))).toFixed(5);
  const presi = {};
  const segna = (tipo, x, z, via, v) => {
    const k = `${tipo},${Math.round(x / 200)},${Math.round(z / 200)}`;
    if (presi[k]) return;
    presi[k] = 1;
    difetti[tipo].push({ via: R.names[via], lat: lat(z), lon: lon(x), v: +v.toFixed(2) });
  };
  for (const [kind, name, a] of R.roads)
    for (let i = 2, x = a[0], z = a[1]; i < a.length; i += 2) {
      const ax = x / 10, az = z / 10; x += a[i]; z += a[i + 1];
      const bx = x / 10, bz = z / 10, len = Math.hypot(bx - ax, bz - az);
      if (len < 0.5) continue;
      km.carta += len / 1000;
      // gli stessi pezzi delle strisce di js/friuli.js
      const n = Math.ceil(len / 40);
      const t = [0, 1, ...Array.from({ length: n - 1 }, (_, k) => (k + 1) / n), ...tagli(R, ax, az, bx, bz)].sort((p, q) => p - q);
      for (let k = 0; k + 1 < t.length; k++) {
        if (t[k + 1] - t[k] < 1e-4) continue;
        const P = u => [ax + (bx - ax) * u, az + (bz - az) * u], lungo = len * (t[k + 1] - t[k]);
        const ya = R.ground(...P(t[k])), yb = R.ground(...P(t[k + 1])), pendenza = Math.abs(yb - ya) / lungo;
        km['di cui ripidi'] += pendenza > soglie.salita ? lungo / 1000 : 0;
        if (lungo > 10 && pendenza > soglie.salita) segna('salita', ...P((t[k] + t[k + 1]) / 2), name, pendenza);
        for (const u of [0.25, 0.5, 0.75]) {
          const q = t[k] + (t[k + 1] - t[k]) * u, sotto = R.ground(...P(q)) - (ya + (yb - ya) * u + LIFT);
          if (sotto > soglie.carta_sepolta_m) segna('sepolta', ...P(q), name, sotto);
        }
      }
    }
  return { km, difetti };
}
