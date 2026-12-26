// Il giro vero nel browser con MSAL Browser, con Entra finto (intercettato), e l'aggiornamento
// della vecchia app: stesso indirizzo, prima il sito di oggi (GitHub Pages), poi il Worker.
// Serve Playwright con Chromium e il ramo origin/main scaricato:  npm run test:browser
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { avviaWorker, CLIENT, EMITTENTE, fintoEntra, ORIGINE, PORTA, RADICE, TENANT } from './aiuti.mjs';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
// come l'iPhone: il gioco sta nella pagina e non in un riquadro
const { defaultBrowserType, ...IPHONE } = devices['iPhone 13'];
const AUTORITA = 'https://layer3giochi.ciamlogin.com/' + TENANT;
const base64url = o => Buffer.from(JSON.stringify(o)).toString('base64url');
let finto, browser;
before(async () => { finto = await fintoEntra(); browser = await chromium.launch(); });
after(async () => { await browser?.close(); finto?.chiudi(); });

// Entra finto: risponde alle tre chiamate che MSAL fa davvero, e tiene il registro
async function conEntra(context, chi) {
  const viste = [];
  let richiesta;
  await context.route('https://*.ciamlogin.com/**', async route => {
    const url = new URL(route.request().url());
    viste.push(url.pathname);
    const json = corpo => route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(corpo) });
    if (url.pathname.endsWith('openid-configuration')) return json({
      issuer: EMITTENTE, authorization_endpoint: `${AUTORITA}/oauth2/v2.0/authorize`, token_endpoint: `${AUTORITA}/oauth2/v2.0/token`,
      end_session_endpoint: `${AUTORITA}/oauth2/v2.0/logout`, jwks_uri: `${AUTORITA}/discovery/v2.0/keys`,
    });
    if (url.pathname.endsWith('/authorize')) {
      richiesta = Object.fromEntries(url.searchParams);
      const q = new URLSearchParams({ code: 'codice', state: richiesta.state, client_info: base64url({ uid: chi.oid, utid: TENANT }) });
      // una pagina che rimanda indietro: la redirezione 302 non passa dall'intercettazione
      return route.fulfill({ contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(`${richiesta.redirect_uri}#${q}`)})</script>` });
    }
    if (url.pathname.endsWith('/token')) {
      const id_token = await finto.gettone({ ...chi, sub: 'sub', nonce: richiesta.nonce, aud: CLIENT });
      return json({ token_type: 'Bearer', scope: 'openid profile email', expires_in: 3600, id_token, access_token: 'a', client_info: base64url({ uid: chi.oid, utid: TENANT }) });
    }
    if (url.pathname.endsWith('/logout')) return route.fulfill({ contentType: 'text/html', body: 'uscito' });
    return route.fulfill({ status: 404 });
  });
  return { viste, richiesta: () => richiesta };
}

test('visitatore con Entra irraggiungibile: le pagine funzionano e non lo contattano', async () => {
  const worker = await avviaWorker(finto);
  try {
    const context = await browser.newContext({ ...IPHONE, serviceWorkers: 'block' });
    const viste = [], errori = [];
    const irraggiungibile = c => c.route(/ciamlogin|cloudflareinsights|met\.no|layertre\.it/, r => { if (r.request().url().includes('ciamlogin')) viste.push(r.request().url()); return r.abort(); });
    await irraggiungibile(context);
    const page = await context.newPage();
    page.on('pageerror', e => errori.push(e.message));
    for (const p of ['/friuli.html', '/index.html?unica=no&luogo=grado']) {
      await page.goto(ORIGINE + p, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.locator('#start').waitFor({ timeout: 90000 });
      assert.ok(await page.getByRole('link', { name: '👤 Account' }).isVisible(), p);
    }
    await page.goto(`${ORIGINE}/account/`);
    await page.getByRole('link', { name: 'CREA ACCOUNT' }).waitFor();
    // sul computer il gioco sta in un riquadro: il link deve uscire dalla cornice
    const pc = await browser.newContext({ serviceWorkers: 'block' });
    await irraggiungibile(pc);
    const grande = await pc.newPage();
    await grande.goto(`${ORIGINE}/friuli.html`, { waitUntil: 'commit' });
    await grande.frameLocator('iframe').getByRole('link', { name: '👤 Account' }).click({ timeout: 120000 });
    await grande.getByRole('link', { name: 'CREA ACCOUNT' }).waitFor();
    assert.equal(grande.url(), `${ORIGINE}/account/`);
    await pc.close();
    assert.deepEqual(viste, []);
    assert.deepEqual(errori, []);
    await context.close();
  } finally { await worker.chiudi(); }
});

test('entra, resta dentro, esce, e Indietro non mostra dati; crea account usa prompt=create', async () => {
  const worker = await avviaWorker(finto);
  try {
    const context = await browser.newContext();
    const entra = await conEntra(context, { oid: 'oid-b', email: 'browser@esempio.it' });
    const page = await context.newPage(), errori = [];
    page.on('pageerror', e => errori.push(e.message));
    await page.goto(`${ORIGINE}/account/`);
    await page.getByRole('link', { name: 'CREA ACCOUNT' }).click();
    await page.locator('#dentro').waitFor().catch(async e => { throw new Error(`${e.message}\n${page.url()}\n${await page.locator('body').innerText()}\n${errori}\n${entra.viste}\n${worker.registro().slice(-2000)}`); });
    assert.equal(await page.locator('#chi').innerText(), 'browser@esempio.it');
    const r = entra.richiesta();
    assert.equal(r.prompt, 'create');
    assert.equal(r.response_type, 'code');
    assert.equal(r.code_challenge_method, 'S256');
    assert.equal(r.redirect_uri, `${ORIGINE}/accesso/`);
    assert.ok(r.state && r.nonce && r.code_challenge);
    // il gettone di Entra non resta nel browser
    const memoria = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
    assert.ok(!memoria.includes('eyJhbGciOiJSUzI1Ni'), memoria);
    await page.getByRole('button', { name: 'ESCI', exact: true }).click();
    await page.locator('#fuori').waitFor();
    assert.ok(await page.getByText('Sei uscito.').isVisible());
    assert.equal((await context.cookies()).filter(c => c.name === '__Host-xplore').length, 0);
    assert.equal(await page.getByRole('link', { name: '← Torna al gioco' }).getAttribute('href'), '/');
    await page.goBack().catch(() => {});
    await page.waitForTimeout(1500);
    assert.ok(!(await page.locator('body').innerText()).includes('browser@esempio.it'));

    await page.goto(`${ORIGINE}/account/`);
    await page.getByRole('link', { name: 'ENTRA', exact: true }).click();
    await page.locator('#dentro').waitFor();
    assert.equal(entra.richiesta().prompt, 'select_account');
    await page.getByRole('button', { name: /Esci anche/ }).click();
    await page.waitForURL(/\/logout\?/);
    assert.equal(new URL(page.url()).searchParams.get('post_logout_redirect_uri'), `${ORIGINE}/accesso/`);
    assert.deepEqual(errori, []);
    await context.close();
  } finally { await worker.chiudi(); }
});

test('chi ha già il gioco: il vecchio sw.js si aggiorna da solo e i record restano', async () => {
  // il sito com'è oggi, da main, servito come fa GitHub Pages
  const oggi = mkdtempSync(join(tmpdir(), 'xplore-oggi-'));
  execFileSync('sh', ['-c', 'git archive origin/main | tar -x -C "$1"', 'sh', oggi], { cwd: RADICE });
  const vecchio = spawn('python3', ['-m', 'http.server', String(PORTA), '--bind', '127.0.0.1'], { cwd: oggi, stdio: 'ignore' });
  const profilo = mkdtempSync(join(tmpdir(), 'xplore-profilo-'));
  let worker, context;
  try {
    await new Promise(f => setTimeout(f, 1000));
    context = await chromium.launchPersistentContext(profilo, IPHONE);
    await context.route(/cloudflareinsights|met\.no|layertre\.it/, r => r.abort());
    let page = await context.newPage();
    await page.goto(`${ORIGINE}/statistiche.html`);
    await page.evaluate(async () => {
      localStorage.setItem('udine-giro', '494');
      localStorage.setItem('udine-giro-auto', '201.5');
      await navigator.serviceWorker.register('sw.js');
      await navigator.serviceWorker.ready;
    });
    await context.close();
    const spento = new Promise(f => vecchio.once('exit', f));
    vecchio.kill();
    await spento;

    worker = await avviaWorker(finto);
    context = await chromium.launchPersistentContext(profilo, IPHONE);
    await context.route(/cloudflareinsights|met\.no|layertre\.it/, r => r.abort());
    page = await context.newPage();
    // si riapre il gioco come dall'icona sulla Home, con il vecchio sw.js ancora al comando
    await page.goto(`${ORIGINE}/friuli.html`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'il vecchio sw.js controlla la pagina');
    await page.locator('#start').waitFor({ timeout: 90000 });
    assert.ok(await page.getByRole('link', { name: '👤 Account' }).isVisible(), 'pagina nuova, non quella vecchia');
    // il nuovo sw.js lascia passare /api/ senza toccarlo: si vede dal fatto che il browser segna chi ha risposto
    await page.waitForFunction(async () => {
      await (await navigator.serviceWorker.getRegistration())?.update();
      performance.clearResourceTimings();
      await fetch('/api/io');
      await new Promise(f => setTimeout(f, 300));
      return performance.getEntriesByType('resource').some(e => e.name.endsWith('/api/io') && e.workerStart === 0);
    }, null, { timeout: 60000, polling: 2000 });
    assert.deepEqual(await page.evaluate(() => [localStorage.getItem('udine-giro'), localStorage.getItem('udine-giro-auto')]), ['494', '201.5']);
  } finally {
    vecchio.kill();
    await context?.close();
    await worker?.chiudi();
  }
});
