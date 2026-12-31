// Nel gioco vero: scavalcamento, caduta, città scaricata e ricaricata più volte (memoria) e le
// misure che si possono prendere senza scheda grafica. Non misura i fotogrammi al secondo.
//   node tools/misura_vivo.mjs [--telefono] [--foto=/cartella]
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const telefono = process.argv.includes('--telefono');
const foto = process.argv.find(a => a.startsWith('--foto='))?.slice(7);
const TIPI = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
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
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const contesto = await browser.newContext(telefono ? { ...devices['iPhone 13'], viewport: { width: 390, height: 750 }, deviceScaleFactor: 1 } : { viewport: { width: 900, height: 560 } });
await contesto.route(u => u.hostname !== '127.0.0.1', r => r.abort());
const page = await contesto.newPage();
const errori = [];
page.on('pageerror', e => errori.push(e.message));
page.on('console', m => { if (m.type() === 'warning' && /mondo vivo/.test(m.text())) errori.push(m.text()); });
const url = `http://127.0.0.1:${server.address().port}/friuli.html?cielo=sereno&vivo=debug`;
if (foto) await mkdir(foto, { recursive: true });
// senza scheda grafica il disegno è lentissimo: fra una foto e l'altra si salta (la logica gira tutta)
const disegno = si => gioco.evaluate(si => {
  const r = window.gioco.renderer;
  r.disegnaVero ||= r.render.bind(r);
  r.render = si ? r.disegnaVero : () => {};
}, si);
const scatta = async nome => {
  if (!foto) return;
  await disegno(true);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${foto}/${telefono ? 'tel' : 'pc'}-${nome}.png`, timeout: 120000 });
  await disegno(false);
};
const dice = t => console.log(`[${((performance.now()) / 1000).toFixed(0)}s] ${t}`);

// la pagina fa da cornice (js/cornice.js): il gioco gira in un riquadro
let gioco = page.mainFrame();
// il tasto va dato alla finestra del gioco (su PC sta in un riquadro)
const tasto = async (code, ms) => {
  await gioco.evaluate(c => dispatchEvent(new KeyboardEvent('keydown', { code: c })), code);
  await page.waitForTimeout(ms);
  await gioco.evaluate(c => dispatchEvent(new KeyboardEvent('keyup', { code: c })), code);
};
async function apri(vai) {
  await vai();
  for (const fine = Date.now() + 400000; Date.now() < fine; await new Promise(r => setTimeout(r, 1000)))
    for (const f of page.frames()) if (await f.evaluate(() => !!window.gioco?.vivo && !!document.getElementById('vehicle')).catch(() => false)) return void (gioco = f);
  throw new Error('il gioco non si è aperto');
}
await apri(() => page.goto(url, { waitUntil: 'commit' }));
await gioco.evaluate(() => {
  localStorage.setItem('xplore-vivo', JSON.stringify({ v: 2, missioni: {}, xp: 0, crediti: 0, mondo: {}, aiutoVisto: true }));
  document.querySelector('#tiles button[data-id="piedi"]')?.click();
  const v = document.getElementById('vehicle'); v.value = 'piedi'; v.dispatchEvent(new Event('change'));
  const l = document.getElementById('place'); l.value = [...l.options].find(o => o.text === 'Udine').value; l.dispatchEvent(new Event('change'));
  const sp = document.getElementById('spot'); sp.value = [...sp.options].find(o => o.text === 'Piazza Libertà').value;
});
await gioco.click('#free');
await gioco.waitForFunction(() => !!(window.gioco.unica.dentro && window.gioco.vivo.punti), null, { timeout: 400000 });
await page.waitForTimeout(8000);
// la spiegazione "Come si gioca" ferma i comandi finché non la si chiude
await gioco.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Ho capito')?.click());
await disegno(false);

// ---- scavalcare un ostacolo vero vicino alla piazza
const posti = await gioco.evaluate(async () => {
  const { ostacolo } = await import('./js/scavalca.js');
  const { quotaPiedi } = await import('./js/piedi.js');
  const { ride, unica } = window.gioco, c = unica.stato.citta, out = [];
  const suolo = (x, z, da) => Math.max(quotaPiedi(c, x, z), c.ingombri?.quota(x, z, da + 0.45) ?? -Infinity);
  for (const w of c.walls.near(ride.x, ride.z, 150)) {
    const mx = (w[0] + w[2]) / 2, mz = (w[1] + w[3]) / 2, l = Math.hypot(w[2] - w[0], w[3] - w[1]);
    if (w.step || l < 1) continue;
    for (const s of [1, -1]) {
      const nx = -(w[3] - w[1]) / l * s, nz = (w[2] - w[0]) / l * s;
      const x = mx - nx * 0.6, z = mz - nz * 0.6, heading = Math.atan2(nx, nz);
      const o = ostacolo(c, { x, z, heading }, ride.floor(x, z), suolo);
      if (o && o.alto > 0.5) out.push({ x, z, heading, alto: +o.alto.toFixed(2), arrivo: o.arrivo, lontano: Math.hypot(x - ride.x, z - ride.z) });
    }
  }
  return out.sort((a, b) => a.lontano - b.lontano);
});
dice(`ostacoli scavalcabili entro 150 m: ${posti.length}`);
let scavalcato = null;
for (const p of posti.slice(0, 8)) {
  await gioco.evaluate(p => window.gioco.ride.place(p.x, p.z, p.heading), p);
  await page.waitForTimeout(1500);
  await tasto('KeyJ', 600);
  await scatta('scavalco');
  await page.waitForTimeout(4000);
  const q = await gioco.evaluate(() => ({ x: window.gioco.ride.x, z: window.gioco.ride.z }));
  if (Math.hypot(q.x - p.arrivo.x, q.z - p.arrivo.z) < 0.6) { scavalcato = p; break; }
  console.log('non scavalcato', JSON.stringify(p), JSON.stringify(q));
}
assert.ok(scavalcato, 'si scavalca un ostacolo vero');
dice(`scavalcato un ostacolo di ${scavalcato.alto} m a ${scavalcato.lontano.toFixed(0)} m dalla partenza`);

// ---- cadere e rialzarsi
assert.equal(await gioco.evaluate(() => window.gioco.ride.cadi()), true);
await page.waitForTimeout(600);
await scatta('a-terra');
const prima = await gioco.evaluate(() => [window.gioco.ride.x, window.gioco.ride.z]);
await page.waitForTimeout(8000);
await tasto('KeyW', 3000);
const dopo = await gioco.evaluate(() => [window.gioco.ride.x, window.gioco.ride.z]);
assert.ok(Math.hypot(dopo[0] - prima[0], dopo[1] - prima[1]) > 0.5, 'rialzato, si cammina');
dice('caduto, rialzato, cammina');
await scatta('debug');

// ---- un mezzo contro un muro (gli urti sono in js/urti.js): si ferma e non lo attraversa
await gioco.evaluate(() => window.gioco.choose('auto'));
await page.waitForTimeout(6000);
const muro = await gioco.evaluate(() => {
  const { ride, unica } = window.gioco, c = unica.stato.citta;
  const taglia = (a, b, x, z, X, Z) => { const d = (X - x) * (b[3] - b[1]) - (Z - z) * (b[2] - b[0]); if (Math.abs(d) < 1e-9) return false; const t = ((b[0] - x) * (b[3] - b[1]) - (b[1] - z) * (b[2] - b[0])) / d, u = ((b[0] - x) * (Z - z) - (b[1] - z) * (X - x)) / d; return t > 0 && t < 0.92 && u >= 0 && u <= 1; };
  for (const w of c.walls.near(ride.x, ride.z, 200)) {
    const l = Math.hypot(w[2] - w[0], w[3] - w[1]);
    if (w.step || l < 6) continue;
    for (const s of [1, -1]) {
      const nx = -(w[3] - w[1]) / l * s, nz = (w[2] - w[0]) / l * s, mx = (w[0] + w[2]) / 2, mz = (w[1] + w[3]) / 2;
      const x = mx - nx * 14, z = mz - nz * 14;
      const libero = [-1.5, 0, 1.5].every(k => ![...c.walls.near(x, z, 30)].some(o => o !== w && taglia(0, o, x - nz * k, z + nx * k, mx - nz * k, mz + nx * k)));
      if (libero) return { x, z, heading: Math.atan2(nx, nz), nx, nz, mx, mz };
    }
  }
});
assert.ok(muro, 'un muro con spazio davanti');
await gioco.evaluate(p => window.gioco.ride.place(p.x, p.z, p.heading), muro);
await gioco.evaluate(m => { window.__v = 0; window.__oltre = -99; const r = window.gioco.ride, u = r.update; r.update = (dt, i) => { u(dt, i); window.__v = Math.max(window.__v, r.speed); window.__oltre = Math.max(window.__oltre, (r.x - m.mx) * m.nx + (r.z - m.mz) * m.nz); }; window.__via = () => { r.update = u; }; }, muro);
await tasto('KeyW', 20000);
const urto = await gioco.evaluate(() => { window.__via(); return { massima: window.__v, adesso: window.gioco.ride.speed, oltre: window.__oltre }; });
assert.ok(urto.oltre < 0, `il muro non si attraversa (${JSON.stringify(urto)})`);
assert.ok(urto.massima > 3 && Math.abs(urto.adesso) < urto.massima / 2, `l'urto toglie velocità (${JSON.stringify(urto)})`);
dice(`auto contro un muro: ${(urto.massima * 3.6).toFixed(0)} km/h, si ferma a ${(-urto.oltre).toFixed(1)} m (dal centro)`);
await gioco.evaluate(() => { window.gioco.choose('piedi'); });
await page.waitForTimeout(3000);

// ---- misure e memoria: la città buttata e ricaricata cinque volte
const cdp = await contesto.newCDPSession(page);
const misura = async () => {
  await disegno(true); await page.waitForTimeout(3000);
  const m = await gioco.evaluate(() => {
    const { renderer, unica, vivo, ride } = window.gioco, t = unica.traffico;
    let t0 = performance.now();
    for (let i = 0; i < 300; i++) vivo.aggiorna(0, { gioco: true });
    const msVivo = (performance.now() - t0) / 300;
    const F = vivo.oggetti.fisica;
    return { msVivo: +msVivo.toFixed(3), disegni: renderer.info.render.calls, triangoli: renderer.info.render.triangles,
      geometrie: renderer.info.memory.geometries, immagini: renderer.info.memory.textures,
      corpi: F.corpi.size, svegli: [...F.corpi.values()].filter(c => !c.dorme).length, porte: F.porte.size,
      muri50: [...unica.stato.citta.walls.near(ride.x, ride.z, 50)].length,
      pedoni: t.pedoni.filter(o => o.vivo).length, mezzi: t.mezzi.filter(c => c.vivo).length,
      cose: vivo.cose.cose.size, gruppiVivo: unica.stato.gruppo.children.filter(o => o.name === 'vivo').length };
  });
  await gioco.evaluate(() => { (window.__citta ??= []).push(new WeakRef(window.gioco.unica.stato.citta)); });
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('HeapProfiler.collectGarbage');
  m.cittaVive = await gioco.evaluate(() => new Set(window.__citta.map(w => w.deref()).filter(Boolean)).size);
  m.heapMB = Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6);
  await disegno(false);
  return m;
};
await gioco.evaluate(() => { const g = window.gioco, p = g.vivo.punti.nadia; g.ride.place(p.x + 8, p.z + 8, 0); });
await page.waitForTimeout(5000);
const giri = [await misura()];
dice(`all'inizio ${JSON.stringify(giri[0])}`);
for (let i = 1; i <= 5; i++) {
  await gioco.evaluate(() => { const g = window.gioco; g.teleport(g.unica.x(g.ride.x) + 30000, g.unica.z(g.ride.z)); });
  await gioco.waitForFunction(() => !window.gioco.unica.pronta, null, { timeout: 200000 });
  await page.waitForTimeout(1500);
  const t0 = Date.now();
  await gioco.evaluate(() => { const g = window.gioco; g.teleport(g.unica.x(g.ride.x) - 30000, g.unica.z(g.ride.z)); });
  await gioco.waitForFunction(() => !!(window.gioco.unica.dentro && window.gioco.vivo.punti && window.gioco.vivo.oggetti), null, { timeout: 400000 });
  const ricarica = (Date.now() - t0) / 1000;
  await page.waitForTimeout(8000);
  giri.push(await misura());
  dice(`giro ${i}: città di nuovo pronta in ${ricarica.toFixed(0)} s (simulato) ${JSON.stringify(giri[i])}`);
}
const a = giri[1], z = giri.at(-1);
assert.deepEqual([z.gruppiVivo, z.cose, z.corpi, z.porte], [a.gruppiVivo, a.cose, a.corpi, a.porte], 'niente doppioni');
assert.equal(z.cittaVive, 1, 'le città scaricate vengono liberate');
assert.ok(z.heapMB < a.heapMB + 40, 'la memoria non cresce a ogni ricarica');
dice(`dal primo al quinto giro: heap ${a.heapMB} -> ${z.heapMB} MB, geometrie ${a.geometrie} -> ${z.geometrie}, immagini ${a.immagini} -> ${z.immagini}`);

assert.deepEqual(errori, []);
console.log('MISURE FINITE');
await browser.close();
server.close();
