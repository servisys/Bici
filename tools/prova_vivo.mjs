// Il giro completo di "Un giro per Udine" nel gioco vero, con Chromium: solo tasti e pulsanti
// dello schermo, niente spostamenti di comodo. Il "pilota" legge dove si è e preme W, A, S, D.
//   node tools/prova_vivo.mjs [--telefono] [--foto=/cartella]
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
async function apri(vai) {
  await vai();
  for (const fine = Date.now() + 400000; Date.now() < fine; await new Promise(r => setTimeout(r, 1000)))
    for (const f of page.frames()) if (await f.evaluate(() => !!window.gioco?.vivo && !!document.getElementById('vehicle')).catch(() => false)) return void (gioco = f);
  throw new Error('il gioco non si è aperto');
}
await apri(() => page.goto(url, { waitUntil: 'commit' }));
await gioco.waitForFunction(() => !!window.gioco?.vivo, null, { timeout: 400000 });
await scatta('menu');
// dal menu, come un giocatore: a piedi, Udine, parti
await gioco.evaluate(() => {
  document.querySelector('#tiles button[data-id="piedi"]')?.click();
  const v = document.getElementById('vehicle'); v.value = 'piedi'; v.dispatchEvent(new Event('change'));
  const l = document.getElementById('place'); l.value = [...l.options].find(o => o.text === 'Udine').value; l.dispatchEvent(new Event('change'));
  const s = document.getElementById('spot'); s.value = [...s.options].find(o => o.text === 'Piazza Libertà').value;
});
await gioco.click('#free');
await gioco.waitForFunction(() => window.gioco.unica.dentro && window.gioco.vivo.punti, null, { timeout: 400000 });
dice('dentro Udine');
// la prima volta si apre la spiegazione: si legge e si chiude
await gioco.click('#vivo-velo button:has-text("Ho capito")', { timeout: 120000 });
await page.waitForTimeout(8000);
await disegno(false);

const stato = () => gioco.evaluate(() => {
  const { vivo, ride, unica } = window.gioco, m = vivo.missioni;
  return { x: ride.x, z: ride.z, h: ride.heading, v: ride.speed, mezzo: document.getElementById('vehicle').value, stato: m.stato('giro-udine'),
    ob: m.obiettivo()?.id ?? null, azione: vivo.azione?.id ?? null, guida: vivo.guida, blocca: vivo.blocca, xp: m.dati.xp, dentro: unica.dentro,
    punti: vivo.punti, pannello: document.getElementById('vivo-pannello').innerText };
});

// tiene premuti solo i tasti chiesti
const giu = new Set();
async function tasti(...vuole) {
  for (const k of giu) if (!vuole.includes(k)) { await page.keyboard.up(k); giu.delete(k); }
  for (const k of vuole) if (!giu.has(k)) { await page.keyboard.down(k); giu.add(k); }
}

async function vai(punti, { arrivo = 1.4, fino, secondi = 600, auto = false } = {}) {
  const scadenza = Date.now() + secondi * 1000;
  let k = 0, fermo = Date.now(), ultimo = null, manovra = 0;
  while (Date.now() < scadenza) {
    const s = await stato();
    if (fino && await fino(s)) return tasti();
    const [tx, tz] = punti[k], d = Math.hypot(tx - s.x, tz - s.z);
    const finale = k === punti.length - 1;
    if (d < (finale ? arrivo : auto ? 5 : 2)) {
      if (finale) return tasti();
      k++; continue;
    }
    const e = Math.atan2(Math.sin(Math.atan2(tx - s.x, tz - s.z) - s.h), Math.cos(Math.atan2(tx - s.x, tz - s.z) - s.h));
    const giro = e > 0.12 ? 'a' : e < -0.12 ? 'd' : null;
    if (!ultimo || Math.hypot(s.x - ultimo[0], s.z - ultimo[1]) > 1) ultimo = [s.x, s.z], fermo = Date.now();
    else if (Date.now() - fermo > 9000) manovra = 6, fermo = Date.now();
    if (manovra > 0) { manovra--; await tasti('s', giro === 'a' ? 'd' : 'a'); }
    else {
      const piano = auto && (Math.abs(s.v) > (Math.abs(e) > 0.35 || finale && d < 25 ? 3 : 6));
      const avanti = auto ? !piano : Math.abs(e) < 1;
      await tasti(...[avanti ? 'w' : null, giro].filter(Boolean));
    }
    await page.waitForTimeout(120);
  }
  await tasti();
  await scatta('bloccato');
  throw new Error(`non arrivato al punto ${k}/${punti.length}: ${JSON.stringify(await stato())}`);
}

const usa = async (id, tocco = true) => {
  await gioco.waitForFunction(id => window.gioco.vivo.azione?.id === id, id, { timeout: 120000 });
  await scatta(`azione-${id}`);
  if (tocco) await gioco.dispatchEvent('#vivo-azione', 'pointerdown');
  else await page.keyboard.press('e');
};
const fatto = () => gioco.waitForFunction(() => !window.gioco.vivo.blocca, null, { timeout: 120000 });

let s = await stato();
assert.equal(s.stato, 'AVAILABLE');
assert.ok(s.punti, 'i punti dell’area sono percorribili');
const posti = await gioco.evaluate(async () => {
  const { libero, inCarreggiata } = await import('./js/vivo/mondo.js');
  const { vivo, unica } = window.gioco, c = unica.stato.citta;
  return ['nadia', 'bruno'].map(n => [n, libero(c, vivo.punti[n].x, vivo.punti[n].z, 0.5), inCarreggiata(c, vivo.punti[n].x, vivo.punti[n].z)]);
});
for (const [nome, sgombro, strada] of posti) assert.deepEqual([sgombro, strada], [true, false], nome);
dice(`punti: ${Object.entries(s.punti).map(([n, p]) => `${n} ${p.x.toFixed(0)},${p.z.toFixed(0)}`).join(' | ')}; partenza ${s.x.toFixed(0)},${s.z.toFixed(0)}`);
await scatta('partenza');

// quanto costa: il lavoro del mondo vivo a fotogramma, e disegni e triangoli con e senza
await disegno(true);
const misura = () => gioco.evaluate(async () => {
  const { renderer, scene, camera, vivo } = window.gioco, vero = renderer.disegnaVero;
  const t = performance.now();
  for (let i = 0; i < 500; i++) vivo.aggiorna(0, { gioco: true });
  const ms = (performance.now() - t) / 500;
  vero.call(renderer, scene, camera);
  return { ms: +ms.toFixed(3), disegni: renderer.info.render.calls, triangoli: renderer.info.render.triangles, geometrie: renderer.info.memory.geometries, immagini: renderer.info.memory.textures };
});
const con = await misura();
await gioco.evaluate(() => window.gioco.vivo.attiva(false));
await page.waitForTimeout(6000);
const senza = await misura();
await gioco.evaluate(() => window.gioco.vivo.attiva(true));
await gioco.waitForFunction(() => !!window.gioco.vivo.punti, null, { timeout: 60000 });
dice(`con il mondo vivo ${JSON.stringify(con)}`);
dice(`senza           ${JSON.stringify(senza)}`);
await disegno(false);

// ---- gli oggetti veri, con i comandi di chi gioca
const corpo = id => gioco.evaluate(id => { const c = window.gioco.vivo.oggetti.corpo(id); return c && { x: c.x, y: c.y, z: c.z, portato: c.portato }; }, id);
const accanto = async (id, azione) => { const c = await corpo(id); await vai([[c.x, c.z]], { arrivo: 0.9, fino: s => s.azione === azione }); };
const prima0 = { scatola: await corpo('scatola-1'), cassa: await corpo('cassa-1'), sopra: await corpo('scatola-2') };
assert.ok(prima0.scatola && prima0.cassa && prima0.sopra, 'gli oggetti sono al loro posto');
await accanto('scatola-1', 'oggetto-scatola-1');
await usa('oggetto-scatola-1', telefono);
await fatto();
await gioco.waitForFunction(() => window.gioco.vivo.oggetti.portato === 'scatola-1', null, { timeout: 60000 });
await tasti('w'); await page.waitForTimeout(2500); await tasti();
assert.ok((await corpo('scatola-1')).y > prima0.scatola.y + 0.4, 'è in mano');
await scatta('in-mano');
if (telefono) await gioco.dispatchEvent('#vivo-azione', 'pointerdown'); else await page.keyboard.press('g');
await gioco.waitForFunction(() => { const o = window.gioco.vivo.oggetti; return !o.portato && o.corpo('scatola-1').dorme; }, null, { timeout: 90000 });
const altezza = await gioco.evaluate(() => { const F = window.gioco.vivo.oggetti.fisica, c = window.gioco.vivo.oggetti.corpo('scatola-1'); return { sopraSuolo: c.y - F.suolo(c.x, c.z), y: c.y, x: c.x, z: c.z }; });
dice(`scatola lasciata ${JSON.stringify(altezza)}`);
assert.ok(Math.abs(altezza.sopraSuolo) < 0.05, 'è caduta a terra');   // la piazza è in pendenza: conta il suolo di dove cade
dice('scatola raccolta, portata, lasciata cadere');

await accanto('cassa-1', 'oggetto-cassa-1');
await usa('oggetto-cassa-1', telefono);
await fatto();
await page.waitForTimeout(4000);
const cassa = await corpo('cassa-1');
assert.equal(cassa.portato, false, 'la cassa pesante non si solleva');
assert.ok(Math.hypot(cassa.x - prima0.cassa.x, cassa.z - prima0.cassa.z) > 0.15, 'ma si spinge');
dice(`cassa spinta di ${Math.hypot(cassa.x - prima0.cassa.x, cassa.z - prima0.cassa.z).toFixed(2)} m`);

const cancello = await gioco.evaluate(() => { const F = window.gioco.vivo.oggetti.fisica, p = F.porte.get('cancelletto'), [x, z] = F.punta(p, 0); return { x: (p.x + x) / 2, z: (p.z + z) / 2 }; });
await vai([[cancello.x, cancello.z - 1.1]], { arrivo: 0.4, fino: s => s.azione === 'cancelletto' });
await usa('cancelletto', telefono);
await gioco.waitForFunction(() => window.gioco.vivo.oggetti.fisica.porte.get('cancelletto').angolo ** 2 > 2.5, null, { timeout: 90000 });
await scatta('cancello');
dice('cancelletto aperto');

await vai([[s.punti.nadia.x, s.punti.nadia.z]], { fino: s => s.azione === 'nadia' });
await usa('nadia', telefono);
await gioco.waitForSelector('#vivo-velo:not([hidden]) button.si');
await scatta('dialogo');
await gioco.click('#vivo-velo button.si');
s = await stato();
assert.equal(s.stato, 'ACTIVE');
assert.equal(s.ob, 'sali');
dice('missione accettata');

// ricaricando la pagina la missione resta dov'era, senza doppioni
await apri(() => page.reload({ waitUntil: 'commit' }));
assert.equal(await gioco.evaluate(() => window.gioco.vivo.missioni.obiettivo()?.id), 'sali');
await gioco.waitForFunction(() => window.gioco.vivo.missioni.dati.mondo.porte, null, { timeout: 60000 });
await gioco.evaluate(() => {
  const v = document.getElementById('vehicle'); v.value = 'piedi'; v.dispatchEvent(new Event('change'));
  const l = document.getElementById('place'); l.value = [...l.options].find(o => o.text === 'Udine').value; l.dispatchEvent(new Event('change'));
  const sp = document.getElementById('spot'); sp.value = [...sp.options].find(o => o.text === 'Piazza Libertà').value;
});
await gioco.click('#free');
await gioco.waitForFunction(() => window.gioco.unica.dentro && window.gioco.vivo.punti, null, { timeout: 400000 });
await page.waitForTimeout(4000);
await disegno(false);
dice('pagina ricaricata, missione ripristinata');
assert.ok(await gioco.evaluate(() => window.gioco.vivo.oggetti.fisica.porte.get('cancelletto').angolo ** 2 > 2.5), 'il cancelletto è rimasto aperto');

// percorso a piedi e in auto sulle strade vere (js/percorso.js)
const percorso = (a, b, mezzo) => gioco.evaluate(async ([a, b, mezzo]) => {
  const { creaGrafo } = await import('./js/percorso.js');
  const g = creaGrafo();
  g.carta([]);
  g.citta(window.gioco.unica.stato.citta.roads.map(r => ({ p: r.pts, tipo: r.type, citta: true, nome: '' })));
  return g.cerca(a.x, a.z, b.x, b.z, mezzo);
}, [a, b, mezzo]);
const punti = r => (Array.isArray(r) ? r : r.punti).map(p => Array.isArray(p) ? p : [p.x, p.z]);

s = await stato();
const porta = s.punti.auto;
const aPiedi = punti(await percorso(s, porta, 'piedi'));
dice(`a piedi fino all’auto: ${aPiedi.length} punti`);
await vai([...aPiedi, [porta.x, porta.z]], { arrivo: 2.5, fino: s => s.azione === 'auto' });
await usa('auto', telefono);
await fatto();
await page.waitForTimeout(1500);
s = await stato();
assert.deepEqual([s.mezzo, s.guida, s.ob], ['auto', 'missione', 'parcheggia']);
await scatta('in-auto');
dice('salito in auto');

const strada = punti(await percorso(s, s.punti.sosta, 'auto'));
dice(`percorso: ${strada.length} punti, ${strada.reduce((t, p, i) => i ? t + Math.hypot(p[0] - strada[i - 1][0], p[1] - strada[i - 1][1]) : 0, 0).toFixed(0)} m`);
await vai([...strada, [s.punti.sosta.x, s.punti.sosta.z]], { auto: true, arrivo: 6, secondi: 900, fino: s => Math.hypot(s.x - s.punti.sosta.x, s.z - s.punti.sosta.z) < s.punti.sosta.raggio - 6 });
await tasti('s');
await gioco.waitForFunction(() => Math.abs(window.gioco.ride.speed) < 0.5, null, { timeout: 60000 });
await tasti();
await gioco.waitForFunction(() => window.gioco.vivo.missioni.obiettivo()?.id === 'scendi', null, { timeout: 120000 });
await scatta('parcheggiato');
dice('parcheggiato');

await usa('scendi', telefono);
await fatto();
s = await stato();
assert.deepEqual([s.mezzo, s.guida, s.ob], ['piedi', null, 'pacco']);
await scatta('sceso');
dice('sceso');

// dietro l'auto, passandole di fianco
const dietro = await gioco.evaluate(() => {
  const a = window.gioco.vivo.missioni.dati.mondo.auto, r = window.gioco.ride;
  const fx = Math.sin(a.h), fz = Math.cos(a.h), lato = Math.sign((r.x - a.x) * fz - (r.z - a.z) * fx) || 1;
  return [[a.x + fz * 2 * lato - fx * 3, a.z - fx * 2 * lato - fz * 3], [a.x - fx * 2.8, a.z - fz * 2.8]];
});
await vai(dietro, { arrivo: 0.8, fino: s => s.azione === 'bagagliaio' });
await usa('bagagliaio', telefono);
await fatto();
await gioco.waitForFunction(() => window.gioco.vivo.oggetti.portato === 'pacco', null, { timeout: 60000 });
s = await stato();
assert.equal(s.ob, 'consegna');
await scatta('col-pacco');
dice('pacco preso dal bagagliaio');
// con il pacco in mano si può risalire in auto, e scendendo lo si ha ancora
await gioco.waitForFunction(() => !window.gioco.vivo.blocca, null, { timeout: 120000 });
await usa('auto', telefono);
await gioco.waitForFunction(() => window.gioco.vivo.guida === 'missione' && !window.gioco.vivo.blocca, null, { timeout: 200000 });
await page.waitForTimeout(3000);
assert.equal(await gioco.evaluate(() => window.gioco.vivo.oggetti.portato), 'pacco', 'il pacco viene in auto');
await scatta('in-auto-col-pacco');
await usa('scendi', telefono);
await gioco.waitForFunction(() => window.gioco.vivo.guida === null && !window.gioco.vivo.blocca, null, { timeout: 200000 });
await page.waitForTimeout(3000);
assert.equal(await gioco.evaluate(() => window.gioco.vivo.oggetti.portato), 'pacco', 'e scende con te');
dice('salito in auto con il pacco e sceso');

await vai([[s.punti.bruno.x, s.punti.bruno.z]], { arrivo: 1.5, fino: s => s.azione === 'bruno' });
await usa('bruno', telefono);
await gioco.waitForSelector('#vivo-velo:not([hidden]) button.si');
await gioco.click('#vivo-velo button.si');
s = await stato();
assert.deepEqual([s.stato, s.xp], ['COMPLETED', 100]);
assert.equal(await gioco.evaluate(() => window.gioco.vivo.oggetti.portato), null, 'il pacco non è più in mano');
await scatta('completata');
dice('missione completata, +100');

// si continua a giocare: ci si muove ancora e si può tornare in auto
const prima = [s.x, s.z];
await fatto();
await tasti('s'); await page.waitForTimeout(3000); await tasti();
s = await stato();
assert.ok(Math.hypot(s.x - prima[0], s.z - prima[1]) > 0.5, 'dopo la missione si cammina ancora');

// streaming: la città si butta e si ricarica, senza doppioni
const conta = () => gioco.evaluate(() => {
  const g = window.gioco.unica.stato.gruppo;
  return { vivo: g?.children.filter(o => o.name === 'vivo').length ?? 0, cose: window.gioco.vivo.cose.cose.size };
});
const a = await conta();
assert.deepEqual(a, { vivo: 1, cose: 6 });
await gioco.evaluate(() => { const g = window.gioco; g.teleport(g.unica.x(g.ride.x) + 30000, g.unica.z(g.ride.z)); });
await gioco.waitForFunction(() => !window.gioco.unica.pronta, null, { timeout: 200000 });
await page.waitForTimeout(1500);
assert.equal(await gioco.evaluate(() => window.gioco.vivo.cose.cose.size), 0);
await gioco.evaluate(() => { const g = window.gioco; g.teleport(g.unica.x(g.ride.x) - 30000, g.unica.z(g.ride.z)); });
await gioco.waitForFunction(() => window.gioco.unica.dentro && window.gioco.vivo.punti, null, { timeout: 400000 });
await page.waitForTimeout(3000);
assert.deepEqual(await conta(), a);
assert.equal((await stato()).stato, 'COMPLETED');
dice('città scaricata e ricaricata: stato conservato, niente doppioni');

// un passante vero: a piedi lo si sposta, con un mezzo lanciato cade e poi si rialza
const urto = v => gioco.evaluate(v => {
  const g = window.gioco, t = g.unica.traffico, o = t.pedoni.find(o => o.vivo && !o.coperto && o.cade === undefined);
  if (!o) return null;
  g.ride.x = o.x - 0.2; g.ride.z = o.z; g.ride.heading = Math.PI / 2; g.ride.speed = v;
  const prima = [o.x, o.z];
  g.vivo.aggiorna(1 / 60, { gioco: true });
  return { cade: o.cade, mosso: Math.hypot(o.x - prima[0], o.z - prima[1]), i: t.pedoni.indexOf(o) };
}, v);
await gioco.waitForFunction(() => window.gioco.unica.traffico.pedoni.some(o => o.vivo && !o.coperto), null, { timeout: 120000 });
const leggero = await urto(0);
assert.ok(leggero && leggero.cade === undefined && leggero.mosso > 0.1, `spinta leggera: ${JSON.stringify(leggero)}`);
await gioco.evaluate(() => window.gioco.choose('auto'));
await gioco.waitForFunction(() => window.gioco.unica.dentro && window.gioco.unica.traffico?.acceso && window.gioco.unica.traffico.pedoni.some(o => o.vivo && !o.coperto), null, { timeout: 200000 });
await page.waitForTimeout(3000);
const forte = await urto(8);
assert.equal(forte?.cade, 0, `urto forte: ${JSON.stringify(forte)}`);
await gioco.waitForFunction(i => window.gioco.unica.traffico.pedoni[i].cade === undefined, forte.i, { timeout: 120000 });
dice('passante spostato a piedi; urtato con l’auto cade e si rialza');

// guidando davvero: si arriva alle spalle di chi cammina, con il gas, e lo si urta
let preso = false;
for (let prova = 0; prova < 8 && !preso; prova++) {
  const i = await gioco.evaluate(n => {
    const g = window.gioco, t = g.unica.traffico;
    const o = t.pedoni.filter(o => o.vivo && !o.coperto && o.cade === undefined && !o.att)[n];
    if (!o) return null;
    g.ride.x = o.x - Math.sin(o.h) * 9; g.ride.z = o.z - Math.cos(o.h) * 9; g.ride.heading = o.h; g.ride.speed = 7;
    return t.pedoni.indexOf(o);
  }, prova);
  if (i === null) break;
  await tasti('w');
  preso = await gioco.waitForFunction(i => window.gioco.unica.traffico.pedoni[i].cade !== undefined, i, { timeout: 30000 }).then(() => true, () => false);
  await tasti();
}
assert.ok(preso, 'guidando si riesce a urtare un passante');
dice('passante urtato guidando, alle spalle');

// la missione finita si rigioca parlando con Nadia, senza un altro premio
await gioco.evaluate(() => window.gioco.choose('piedi'));
await gioco.waitForFunction(() => window.gioco.unica.dentro && window.gioco.vivo.punti, null, { timeout: 200000 });
await page.waitForTimeout(3000);
await gioco.evaluate(() => { const g = window.gioco, p = g.vivo.punti.nadia; g.ride.x = p.x + 1.2; g.ride.z = p.z; g.ride.speed = 0; });
await usa('nadia', telefono);
await gioco.click('#vivo-velo button:has-text("Rifai la consegna")');
s = await stato();
assert.deepEqual([s.stato, s.ob, s.xp], ['ACTIVE', 'sali', 100]);
dice('missione rigiocata da Nadia');

// una ricarica a metà salita viene raccontata alla riapertura
await gioco.evaluate(() => localStorage.setItem('xplore-salita', JSON.stringify({ t: Date.now(), fase: 'cambio mezzo', grafica: true })));
await apri(() => page.goto(`${url}&prova=vivo`, { waitUntil: 'commit' }));
await gioco.evaluate(() => { const l = document.getElementById('place'); l.value = [...l.options].find(o => o.text === 'Udine').value; l.dispatchEvent(new Event('change')); });
await gioco.click('#free');
await gioco.waitForFunction(() => /cambio mezzo. Grafica persa: sì/.test(document.getElementById('vivo-velo')?.innerText), null, { timeout: 400000 });
dice('ricarica a metà salita: raccontata');

assert.deepEqual(errori, []);
console.log('PROVA SUPERATA');
await browser.close();
server.close();
