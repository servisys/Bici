import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { avviaWorker, fintoEntra, visitatore } from './aiuti.mjs';
import { ROTTE } from '../rotte.js';
import { ritornoInterno } from '../../js/accesso/torna.js';

let finto, worker;
before(async () => { finto = await fintoEntra(); worker = await avviaWorker(finto); });
after(async () => { await worker?.chiudi(); finto?.chiudi(); });

const concreto = r => r.percorso.replace('*', 'contenuto.js');

test('ogni chiamata riservata, senza sessione: 401, nessun dato, niente cache', async () => {
  const chiuse = ROTTE.filter(r => !r.aperta);
  assert.ok(chiuse.length >= 3);
  // anche quelle non in elenco sono chiuse
  chiuse.push({ metodo: 'GET', percorso: '/api/inventata' }, { metodo: 'DELETE', percorso: '/api/account' }, { metodo: 'GET', percorso: '/auth/altro' });
  for (const r of chiuse) {
    for (const cookie of ['', '__Host-xplore=inventato']) {
      const x = await visitatore().chiama(concreto(r), { method: r.metodo, headers: cookie ? { Cookie: cookie } : {} });
      assert.equal(x.status, 401, `${r.metodo} ${r.percorso}`);
      assert.deepEqual(await x.json(), { errore: 'non_entrato' });
      assert.equal(x.headers.get('cache-control'), 'private, no-store');
    }
  }
});

test('le aperte sono solo quelle previste', () => {
  assert.deepEqual(ROTTE.filter(r => r.aperta).map(concreto).sort(), ['/auth/config', '/auth/entra', '/auth/nonce']);
});

test('chi scrive senza la nostra origine è rifiutato, anche con la sessione', async () => {
  const v = visitatore();
  assert.equal((await v.entra(finto)).status, 200);
  for (const origine of [null, 'https://altro.example']) {
    for (const percorso of ['/auth/esci', '/auth/entra', '/api/qualcosa']) {
      assert.equal((await v.chiama(percorso, { method: 'POST', origine })).status, 403, `${percorso} ${origine}`);
    }
  }
  assert.equal((await v.chiama('/api/io')).status, 200, 'la sessione non è stata toccata');
});

test('accesso: cookie __Host-, sessione, chi sono, uscita', async () => {
  const v = visitatore();
  const r = await v.entra(finto, { oid: 'oid-2', email: 'Due@Esempio.it', idp: 'google.com', name: 'unknown' });
  assert.equal(r.status, 200);
  const c = r.headers.getSetCookie().find(x => x.startsWith('__Host-xplore='));
  for (const pezzo of ['Path=/', 'Secure', 'HttpOnly', 'SameSite=Lax']) assert.ok(c.includes(pezzo), pezzo);
  assert.ok(!c.includes('Domain'));
  const io = await v.chiama('/api/io');
  assert.deepEqual(await io.json(), { email: 'due@esempio.it', modo: 'google.com' });
  assert.equal(io.headers.get('cache-control'), 'private, no-store');
  const vecchio = v.cookie.get('__Host-xplore');
  assert.equal((await v.chiama('/auth/esci', { method: 'POST' })).status, 200);
  assert.equal((await v.chiama('/api/io', { headers: { Cookie: `__Host-xplore=${vecchio}` } })).status, 401, 'revocata');
});

for (const [nome, dati, opzioni] of [
  ['firma falsa', {}, () => ({ firma: finto.falsa })],
  ['aud di un altro progetto', { aud: 'altra-app' }],
  ['iss sbagliato', { iss: 'https://altro.example/v2.0' }],
  ['tid sbagliato', { tid: 'altro-tenant' }],
  ['scaduto', {}, () => ({ scade: '-1m' })],
  ['algoritmo none', {}, () => ({ nessunaFirma: true })],
  ['nonce diverso', { nonce: 'un-altro' }],
  ['senza oid', { oid: '' }],
]) {
  test(`gettone rifiutato: ${nome}`, async () => {
    const v = visitatore();
    assert.equal((await v.entra(finto, dati, opzioni?.())).status, 401);
    assert.ok(!v.cookie.has('__Host-xplore'));
  });
}

test('gettone rifiutato: nonce già usato, o di un altro browser', async () => {
  const v = visitatore();
  const { nonce } = await (await v.chiama('/auth/nonce')).json();
  const body = JSON.stringify({ id_token: await finto.gettone({ nonce }) });
  const copia = v.cookie.get('__Host-xplore-nonce');
  assert.equal((await visitatore().chiama('/auth/entra', { method: 'POST', body })).status, 401, 'altro browser');
  assert.equal((await v.chiama('/auth/entra', { method: 'POST', body })).status, 200);
  assert.equal((await v.chiama('/auth/entra', { method: 'POST', body, headers: {} })).status, 401, 'riuso');
  const w = visitatore();
  w.cookie.set('__Host-xplore-nonce', copia);
  assert.equal((await w.chiama('/auth/entra', { method: 'POST', body })).status, 401, 'riuso col cookie copiato');
});

test('due ingressi insieme: un utente solo', async () => {
  const dati = { oid: 'oid-gemelli', email: 'gemelli@esempio.it' };
  const risposte = await Promise.all([1, 2, 3, 4].map(() => visitatore().entra(finto, dati)));
  assert.deepEqual(risposte.map(r => r.status), [200, 200, 200, 200]);
  assert.equal((await Promise.all(risposte.map(r => r.json()))).filter(x => x.nuovo).length, 1);
});

test('email già nota con oid nuovo: non si unisce; email nascosta di Apple: account separato', async () => {
  assert.equal((await visitatore().entra(finto, { oid: 'oid-a', email: 'stessa@esempio.it' })).status, 200);
  const r = await visitatore().entra(finto, { oid: 'oid-b', email: 'STESSA@esempio.it' });
  assert.equal(r.status, 409);
  assert.deepEqual(await r.json(), { errore: 'email_gia_usata' });
  const apple = await visitatore().entra(finto, { oid: 'oid-c', email: 'xyz@privaterelay.appleid.com' });
  assert.deepEqual(await apple.json(), { nuovo: true });
});

test('contenuto riservato: solo da dentro, mai in cache', async () => {
  const fuori = await visitatore().chiama('/riservato/contenuto.js');
  assert.equal(fuori.status, 401);
  assert.ok(!(await fuori.text()).includes('CONTENUTO'));
  const v = visitatore();
  await v.entra(finto, { oid: 'oid-r', email: 'r@esempio.it' });
  const dentro = await v.chiama('/riservato/contenuto.js');
  assert.equal(dentro.status, 200);
  assert.match(await dentro.text(), /CONTENUTO-RISERVATO/);
  assert.equal(dentro.headers.get('cache-control'), 'private, no-store');
  assert.equal(dentro.headers.get('content-type'), 'text/javascript');
  assert.equal((await v.chiama('/riservato/manca.js')).status, 404);
});

test('parte aperta: le pagine ci sono; ciò che non è pubblico non esce', async () => {
  const v = visitatore();
  for (const p of ['/', '/index.html', '/friuli.html', '/statistiche.html', '/sw.js', '/js/main.js', '/data/udine.json', '/account/', '/accesso/', '/friuli.html?luogo=grado']) {
    const r = await v.chiama(p);
    assert.equal(r.status, 200, p);
    await r.arrayBuffer();
  }
  for (const p of ['/prova3d.html', '/server/worker.js', '/wrangler.jsonc', '/package.json', '/README.md', '/tools/orto.py', '/statistiche/worker.js', '/docs/accesso/ISTRUZIONI-PER-CODE.md', '/.git/config']) {
    assert.equal((await v.chiama(p)).status, 404, p);
  }
  const a = await v.chiama('/accesso/');
  assert.equal(a.headers.get('cache-control'), 'no-store');
  assert.equal(a.headers.get('x-robots-tag'), 'noindex');
  assert.ok(!(await a.text()).includes('cloudflareinsights'));
});

test('ritorno solo dentro il sito', () => {
  const o = 'https://xplore.layertre.it';
  assert.equal(ritornoInterno('/friuli.html?mezzo=bici', o), '/friuli.html?mezzo=bici');
  for (const cattivo of ['https://altro.example/', '//altro.example', '/\\altro.example', 'javascript:alert(1)', '/\t/altro.example', null, '']) {
    assert.equal(ritornoInterno(cattivo, o), '/', String(cattivo));
  }
});

test('troppe chiamate di accesso dallo stesso indirizzo: 429', async () => {
  const stati = new Set();
  for (let i = 0; i < 260 && !stati.has(429); i++) stati.add((await visitatore().chiama('/auth/config')).status);
  assert.ok(stati.has(429), [...stati].join());
});
