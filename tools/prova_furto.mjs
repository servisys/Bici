// Nel gioco vero: si rubano un mezzo del traffico e un'auto in sosta, si guida il mezzo preso, si
// scende e si risale, anche in una città senza missioni.
//   node tools/prova_furto.mjs [--telefono] [--foto=/cartella]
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
const url = `http://127.0.0.1:${server.address().port}/friuli.html?cielo=sereno`;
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
await gioco.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Ho capito')?.click());
await page.waitForTimeout(1000);
await disegno(false);

const stato = () => gioco.evaluate(() => {
  const { ride, unica } = window.gioco, b = document.querySelector('.vivo-azione, #vivo-azione');
  return { mezzo: document.getElementById('vehicle').value, x: ride.x, z: ride.z, v: ride.speed,
    rubato: !!ride.vestito, coperte: ride.vestito?.nascosti.length || 0 };
});
const bottoni = () => gioco.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.getClientRects().length).map(b => b.textContent));

// si va davanti a un mezzo del traffico: si ferma, e compare «Ruba»
async function davantiAlTraffico(voglio) {
  for (let prova = 0; prova < 6; prova++) {
    const c = await gioco.evaluate(voglio => {
      const { unica, ride } = window.gioco;
      const c = unica.traffico.mezzi.filter(c => c.vivo && voglio.includes(c.tipo)).sort((a, b) => Math.hypot(a.x - ride.x, a.z - ride.z) - Math.hypot(b.x - ride.x, b.z - ride.z))[0];
      if (!c) return null;
      c.vel = 0; c.preso = 30;
      const d = c.meta + c.r + 0.8;
      const x = c.x + Math.sin(c.h) * d, z = c.z + Math.cos(c.h) * d;
      // saltando di oltre 90 m il traffico rinascerebbe tutto, e il mezzo scelto sparirebbe
      unica.traffico.centro = [x, z];
      ride.place(x, z, c.h + Math.PI);
      return { tipo: c.tipo, i: unica.traffico.mezzi.indexOf(c) };
    }, voglio);
    if (!c) { await page.waitForTimeout(3000); continue; }
    await page.waitForTimeout(2000);
    if ((await bottoni()).some(t => t === ({ auto: 'Ruba l’auto', furgone: 'Ruba il furgone', corriera: 'Ruba la corriera', bici: 'Ruba la bici' })[c.tipo])) return c;
  }
  console.log('niente Ruba', JSON.stringify(await gioco.evaluate(async () => {
    const { daRubare } = await import('./js/furto.js');
    const { unica, ride, vivo } = window.gioco;
    const p = daRubare(unica.traffico, unica, ride.x, ride.z);
    return { dove: unica.traffico.mezzi.filter(c => c.vivo && (c.tipo === 'furgone')).map(c => [Math.round(c.x - ride.x), Math.round(c.z - ride.z), c.vel.toFixed(1)].join(' ')), p: p && [p.tipo, p.distanza], m: vivo.cose.migliore({ x: ride.x, z: ride.z })?.id, blocca: vivo.blocca, sel: document.getElementById('vehicle').value, n: unica.traffico.mezzi.filter(c => c.vivo).map(c => c.tipo).join() };
  })));
  return null;
}

// col disegno acceso arrivano i modelli veri dei mezzi di chi gioca: quello preso deve restare com'era
async function resta(cosa) {
  await disegno(true);
  await page.waitForTimeout(25000);
  const r = await gioco.evaluate(() => {
    const r = window.gioco.ride, extra = [];
    const giro = o => {
      for (const c of o.children) {
        if (c === r.vestito?.g || (r.wheels || r.model.wheels).includes(c) || c.userData.guidatore) continue;
        let guida = false;
        c.traverse(m => { guida ||= !!m.userData.guidatore; });
        if (guida) giro(c); else if (c.visible) extra.push(c.name || c.type);
      }
    };
    giro(r.model.root);
    return { dentro: !!r.vestito?.g.parent, nome: r.vestito?.g.userData.nome, extra };
  });
  await disegno(false);
  assert.ok(r.dentro && !r.extra.length, `${cosa} resta quello rubato (${JSON.stringify(r)})`);
  dice(`${cosa}: resta ${r.nome}`);
}

async function rubaEGuida(nome, voglio, atteso) {
  const c = await davantiAlTraffico(voglio);
  assert.ok(c, `compare «Ruba» davanti a ${nome}: ${await bottoni()}`);
  await gioco.evaluate(() => { const t = window.gioco.unica.traffico, u = t.scende; t.scende = v => { window.__sceso = u.call(t, v); window.__via = { x: window.__sceso.x, z: window.__sceso.z }; return window.__sceso; }; window.__sceso = null; window.__toglie = () => { t.scende = u; }; });
  await tasto('KeyE', 200);
  await page.waitForTimeout(8000);
  await gioco.waitForFunction(() => !!window.__sceso && Math.hypot(window.__sceso.x - window.__via.x, window.__sceso.z - window.__via.z) > 1, null, { timeout: 30000 }).catch(() => {});
  const autista = await gioco.evaluate(() => { window.__toglie(); const o = window.__sceso; return o && { vivo: o.vivo, fatta: Math.hypot(o.x - window.__via.x, o.z - window.__via.z) }; });
  assert.ok(autista?.vivo && autista.fatta > 0.5, `chi guidava è sceso e si allontana (${JSON.stringify(autista)})`);
  const s = await stato();
  assert.equal(s.mezzo, atteso, `si guida (${JSON.stringify(s)})`);
  assert.ok(s.rubato && s.coperte > 0, `con la carrozzeria presa (${JSON.stringify(s)})`);
  await resta(nome);
  dice(`rubato dal traffico: ${c.tipo} -> ${s.mezzo}; chi guidava ha fatto ${autista.fatta.toFixed(1)} m`);
  await scatta(`rubato-${c.tipo}`);
  await tasto('KeyW', 3000);
  const dopo = await stato();
  assert.ok(Math.hypot(dopo.x - s.x, dopo.z - s.z) > 1, 'il mezzo rubato si guida');
  return c;
}

async function scendiERisali() {
  await gioco.evaluate(() => { window.gioco.ride.speed = 0; });
  await page.waitForTimeout(1000);
  assert.ok((await bottoni()).some(t => t.startsWith('Scendi')), `si può scendere: ${await bottoni()}`);
  await tasto('KeyE', 200);
  await page.waitForTimeout(6000);
  let s = await stato();
  assert.equal(s.mezzo, 'piedi');
  await scatta('lasciato');
  assert.ok((await bottoni()).some(t => t.startsWith('Risali')), `si può risalire: ${await bottoni()}`);
  await tasto('KeyE', 200);
  await page.waitForTimeout(6000);
  s = await stato();
  assert.ok(s.mezzo !== 'piedi' && s.rubato, `risalito sullo stesso (${JSON.stringify(s)})`);
  dice(`sceso e risalito: ${s.mezzo}`);
}

await rubaEGuida('un’auto', ['auto'], 'auto');
await scendiERisali();
// cambiando mezzo dal menu l'auto torna la sua
await gioco.evaluate(() => window.gioco.choose('piedi'));
await page.waitForTimeout(3000);
await gioco.evaluate(() => window.gioco.choose('auto'));
await page.waitForTimeout(3000);
let s = await stato();
assert.ok(!s.rubato && !s.coperte, `dal menu torna l'auto di sempre (${JSON.stringify(s)})`);
await gioco.evaluate(() => window.gioco.choose('piedi'));
await page.waitForTimeout(3000);
await rubaEGuida('un furgone', ['furgone'], 'auto');
await gioco.evaluate(() => window.gioco.choose('piedi'));
await page.waitForTimeout(3000);
await rubaEGuida('una corriera', ['corriera'], 'corriera');
await scendiERisali();
await gioco.evaluate(() => window.gioco.choose('piedi'));
await page.waitForTimeout(3000);
await rubaEGuida('una bici', ['bici'], 'bici');
await gioco.evaluate(() => window.gioco.choose('piedi'));
await page.waitForTimeout(3000);

// ---- un'auto in sosta (fuori dal centro storico, dove ci sono)
const sosta = await gioco.evaluate(async () => {
  const { unica, ride } = window.gioco, { sostaVicina } = await import('./js/traffico-veri.js');
  for (const [dx, dz] of [[0, 0], [600, 0], [-600, 0], [0, 600], [0, -600], [700, 700]]) {
    const q = sostaVicina(unica.x(ride.x), unica.z(ride.z), 120);
    if (q) { const x = ride.x + q.x - unica.x(ride.x), z = ride.z + q.z - unica.z(ride.z); return { x, z, h: q.h }; }
    ride.place(dx, dz, 0);
    await new Promise(r => setTimeout(r, 4000));
  }
  return null;
});
assert.ok(sosta, 'c’è un’auto in sosta');
await gioco.evaluate(p => window.gioco.ride.place(p.x + Math.cos(p.h) * 1.9, p.z - Math.sin(p.h) * 1.9, 0), sosta);
await page.waitForTimeout(5000);
assert.ok((await bottoni()).some(t => t === 'Ruba l’auto'), `compare «Ruba l’auto»: ${await bottoni()}`);
await scatta('sosta-prima');
await tasto('KeyE', 200);
await page.waitForTimeout(6000);
s = await stato();
assert.ok(s.mezzo === 'auto' && s.rubato, `si guida l’auto in sosta (${JSON.stringify(s)})`);
await scatta('sosta-presa');
const chiave = `${Math.round(sosta.x)},${Math.round(sosta.z)}`;
assert.ok(await gioco.evaluate(k => window.gioco.unica.stato.citta.rubate.has(k), chiave), 'il posto resta vuoto');
dice('rubata un’auto in sosta');
await scendiERisali();
await gioco.evaluate(() => window.gioco.choose('piedi'));
await page.waitForTimeout(3000);

// ---- un'auto di un parcheggio disegnato a mano (ospedale, Bearzi): si prende e il suo ingombro va via
const ferma = await gioco.evaluate(async () => {
  const THREE = await import('./vendor/three.module.min.js');
  let s = window.gioco.ride.object; while (s.parent) s = s.parent;
  s.updateMatrixWorld(true);
  let m = null;
  s.traverse(o => { if (!m && o.isInstancedMesh && o.userData.muri) m = o; });
  if (!m) return null;
  const M = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), t = new THREE.Vector3();
  m.getMatrixAt(0, M); M.premultiply(m.matrixWorld).decompose(p, q, t);
  const muso = new THREE.Vector3(0, 0, 1).applyQuaternion(q), { unica } = window.gioco;
  window.__muro = m.userData.muri[0][0];
  return { x: p.x - unica.x(0), z: p.z - unica.z(0), h: Math.atan2(muso.x, muso.z) };
});
assert.ok(ferma, 'ci sono le auto dei parcheggi');
await gioco.evaluate(p => window.gioco.ride.place(p.x + Math.cos(p.h) * 1.4, p.z - Math.sin(p.h) * 1.4, p.h - Math.PI / 2), ferma);
await page.waitForTimeout(8000);
assert.ok((await bottoni()).some(t => t === 'Ruba l’auto'), `compare «Ruba» al parcheggio: ${await bottoni()}`);
await scatta('parcheggio-prima');
await tasto('KeyE', 200);
await page.waitForTimeout(8000);
s = await stato();
assert.ok(s.mezzo === 'auto' && s.rubato, `si guida l’auto del parcheggio (${JSON.stringify(s)})`);
assert.ok(await gioco.evaluate(() => window.__muro[0] === 1e7), 'il suo ingombro non c’è più');
await resta('l’auto del parcheggio');
await scatta('parcheggio-presa');
await gioco.evaluate(() => window.gioco.choose('piedi'));
await page.waitForTimeout(3000);

// ---- l'auto di Nadia è un'auto ferma: ci si sale anche prima della missione
const nadia = await gioco.evaluate(() => { const a = window.gioco.vivo.punti.auto; return { x: a.x, z: a.z, h: a.h }; });
await gioco.evaluate(p => window.gioco.ride.place(p.x + Math.cos(p.h) * 1.9, p.z - Math.sin(p.h) * 1.9, p.h - Math.PI / 2), nadia);
await page.waitForTimeout(5000);
assert.ok((await bottoni()).some(t => t === 'Sali in auto'), `si sale sull’auto ferma in piazza: ${await bottoni()}`);
dice('auto di Nadia: si sale senza missione');

// ---- un'altra città, senza missioni
await gioco.evaluate(() => { const g = window.gioco, l = document.getElementById('place'); l.value = [...l.options].find(o => o.text === 'Gorizia').value; l.dispatchEvent(new Event('change')); document.getElementById('free').click(); });
await gioco.waitForFunction(() => !!(window.gioco.unica.dentro && window.gioco.unica.id === 'gorizia'), null, { timeout: 300000 });
await page.waitForTimeout(8000);
await rubaEGuida('un’auto a Gorizia', ['auto', 'furgone'], 'auto');
await scendiERisali();

assert.deepEqual(errori, []);
console.log('PROVA SUPERATA');
await browser.close();
server.close();
