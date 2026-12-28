// La modalità gioco: chi può, e che i conti li fa il server. Missioni di prova, non quelle vere.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { avviaWorker, fintoEntra, visitatore } from './aiuti.mjs';

const DATI = {
  multa: 50, mezzi: { bici: 0, moto: 100, auto: 500 },
  missioni: [
    { id: 'uno', titolo: 'Uno', premio: 120, tempo: 60, minimo: 1, percorsi: [{ punti: [] }] },
    { id: 'seguito', titolo: 'Dopo', richiede: ['uno'], premio: 1, minimo: 0, percorsi: [{ punti: [] }] },
    { id: 'corta', titolo: 'Corta', premio: 10, tempo: 0.5, minimo: 0, percorsi: [{ punti: [] }] },
  ],
};
const aspetta = ms => new Promise(f => setTimeout(f, ms));
let finto, worker, io, altro;
before(async () => {
  finto = await fintoEntra();
  worker = await avviaWorker(finto, {
    riservati: { 'gioco-dati.json': JSON.stringify(DATI), 'gioco.js': 'export const segreto = 1;' },
  });
  io = visitatore();
  await io.entra(finto, { oid: 'oid-gioca', email: 'Gioca@Esempio.it' });
  altro = visitatore();
  await altro.entra(finto, { oid: 'oid-altro', email: 'altro@esempio.it' });
  worker.sql("INSERT INTO abilitati SELECT utente FROM accessi WHERE email = 'gioca@esempio.it'");
});
after(async () => { await worker?.chiudi(); finto?.chiudi(); });

const manda = (v, percorso, corpo, opzioni) => v.chiama(percorso, { method: 'POST', body: JSON.stringify(corpo), ...opzioni });
const leggi = async r => ({ stato: r.status, ...await r.json() });

test('chi non è abilitato non vede né il gioco né i suoi file', async () => {
  assert.equal((await (await altro.chiama('/api/io')).json()).gioco, undefined);
  assert.equal((await altro.chiama('/api/gioco')).status, 403);
  for (const p of ['avvia', 'fine', 'multa', 'compra']) assert.equal((await manda(altro, `/api/gioco/${p}`, {})).status, 403, p);
  assert.equal((await altro.chiama('/riservato/gioco.js')).status, 404);
  assert.equal((await altro.chiama('/riservato/gioco-dati.json')).status, 404);
  assert.equal((await visitatore().chiama('/api/gioco')).status, 401);
});

test('abilitato: stato, senza i percorsi; file del gioco; origine controllata', async () => {
  assert.equal((await (await io.chiama('/api/io')).json()).gioco, true);
  const s = await leggi(await io.chiama('/api/gioco'));
  assert.equal(s.soldi, 0);
  assert.deepEqual(s.garage, ['bici']);
  assert.ok(!('percorsi' in s.missioni[0]) && !('minimo' in s.missioni[0]));
  assert.equal((await io.chiama('/riservato/gioco.js')).status, 200);
  assert.equal((await manda(io, '/api/gioco/avvia', { missione: 'uno' }, { origine: 'https://altro.example' })).status, 403);
});

test('i capitoli vanno in ordine', async () => {
  assert.equal((await manda(io, '/api/gioco/avvia', { missione: 'seguito' })).status, 409);
});

test('premio: non prima del tempo minimo, una volta sola, importo del server', async () => {
  const { corsa } = await leggi(await manda(io, '/api/gioco/avvia', { missione: 'uno' }));
  assert.equal((await manda(io, '/api/gioco/fine', { corsa, esito: 'riuscita' })).status, 422);
  await aspetta(1100);
  const due = await Promise.all([1, 2].map(async () => leggi(await manda(io, '/api/gioco/fine', { corsa, esito: 'riuscita', premio: 99999, soldi: 99999 }))));
  assert.deepEqual(due.map(r => r.stato).sort(), [200, 409]);
  const ok = due.find(r => r.stato === 200);
  assert.equal(ok.soldi, 120);
  assert.equal(ok.fatte.uno, 1);
  assert.equal((await manda(io, '/api/gioco/fine', { corsa: 'inventata', esito: 'riuscita' })).status, 409);
  assert.equal((await manda(io, '/api/gioco/avvia', { missione: 'seguito' })).status, 200, 'dopo il primo si apre il secondo');
});

test('a tempo scaduto non paga', async () => {
  const { corsa } = await leggi(await manda(io, '/api/gioco/avvia', { missione: 'corta' }));
  await aspetta(5700);
  assert.equal((await manda(io, '/api/gioco/fine', { corsa, esito: 'riuscita' })).status, 422);
});

test('garage: si compra solo coi soldi, una volta; multa del server e non a raffica', async () => {
  assert.equal((await manda(io, '/api/gioco/compra', { mezzo: 'auto' })).status, 422);
  assert.equal((await manda(io, '/api/gioco/compra', { mezzo: 'astronave' })).status, 404);
  assert.equal((await manda(io, '/api/gioco/compra', { mezzo: '__proto__' })).status, 404);
  const dopo = await leggi(await manda(io, '/api/gioco/compra', { mezzo: 'moto' }));
  assert.equal(dopo.soldi, 20);
  assert.deepEqual(dopo.garage, ['bici', 'moto']);
  assert.equal((await manda(io, '/api/gioco/compra', { mezzo: 'moto' })).status, 409);
  assert.equal((await leggi(await manda(io, '/api/gioco/multa', {}))).soldi, 0);
  assert.equal((await leggi(await manda(io, '/api/gioco/multa', {}))).paga, 0);
});

test('soldi da terra: li decide il server, e non a raffica', async () => {
  // la prova prima ha lasciato il conto a zero
  const uno = await leggi(await manda(io, '/api/gioco/incasso', { paga: 99999 }));
  assert.ok(uno.paga >= 5 && uno.paga <= 30, `paga ${uno.paga}`);
  assert.equal(uno.soldi, uno.paga);
  assert.equal((await leggi(await manda(io, '/api/gioco/incasso', {}))).paga, 0);
});

test('il personaggio: nome e scelte nei limiti, niente altro', async () => {
  const buono = { nome: '  Toni  ', figura: 7, statura: 2, fisico: 0 };
  assert.equal((await leggi(await io.chiama('/api/gioco'))).personaggio, null);
  for (const male of [{ ...buono, nome: '<b>x</b>' }, { ...buono, nome: 'a' }, { ...buono, figura: 8 }, { ...buono, statura: -1 }, { ...buono, fisico: '1' }])
    assert.equal((await manda(io, '/api/gioco/personaggio', male)).status, 400);
  const r = await leggi(await manda(io, '/api/gioco/personaggio', { ...buono, soldi: 99999 }));
  assert.deepEqual(r.personaggio, { ...buono, nome: 'Toni' });
  assert.deepEqual((await leggi(await io.chiama('/api/gioco'))).personaggio, r.personaggio);
  assert.equal((await manda(altro, '/api/gioco/personaggio', buono)).status, 403);
});

test('carrozzeria e vestiti: prezzo del server, niente credito', async () => {
  const prima = (await leggi(await io.chiama('/api/gioco'))).soldi;
  assert.equal((await manda(io, '/api/gioco/servizio', { quale: 'niente', prezzo: -500 })).status, 404);
  const r = await leggi(await manda(io, '/api/gioco/servizio', { quale: 'vestiti', prezzo: 0 }));
  if (prima >= 60) { assert.equal(r.stato, 200); assert.equal(r.soldi, prima - 60); } else assert.equal(r.stato, 422);
  assert.equal((await manda(altro, '/api/gioco/servizio', { quale: 'vestiti' })).status, 403);
});

test('carriera: livello e soldi per comprare, l’osteria rende col tempo, rapina non a raffica', async () => {
  assert.equal((await manda(altro, '/api/gioco/rapina', {})).status, 403);
  assert.equal((await manda(io, '/api/gioco/affare', { quale: 'castello' })).status, 404);
  worker.sql("UPDATE gioco SET soldi = 10000, fatte = '{}'");
  assert.equal((await manda(io, '/api/gioco/affare', { quale: 'casa' })).status, 409);
  worker.sql(`UPDATE gioco SET fatte = '{"uno":5}'`);
  const casa = await leggi(await manda(io, '/api/gioco/affare', { quale: 'casa', prezzo: 1 }));
  assert.equal(casa.soldi, 8500);
  assert.equal(casa.livello, 3);
  assert.equal((await manda(io, '/api/gioco/affare', { quale: 'casa' })).status, 422);
  assert.equal((await leggi(await manda(io, '/api/gioco/affare', { quale: 'osteria' }))).soldi, 5500);
  assert.equal((await leggi(await manda(io, '/api/gioco/riscuoti', {}))).paga, 0);
  worker.sql(`UPDATE gioco SET osteria = ${Date.now() - 100 * 3600000}`);
  assert.equal((await leggi(await manda(io, '/api/gioco/riscuoti', {}))).paga, 960);
  const colpo = await leggi(await manda(io, '/api/gioco/rapina', { paga: 1e9 }));
  assert.ok(colpo.paga >= 80 && colpo.paga <= 250, `paga ${colpo.paga}`);
  assert.equal((await leggi(await manda(io, '/api/gioco/rapina', {}))).paga, 0);
});
