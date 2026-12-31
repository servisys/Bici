// Prove del mondo vivo, senza pagina: node --test tools/test_vivo.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Interazioni } from '../js/vivo/interazioni.js';
import { Missioni, STATI, CHIAVE, leggiSalvataggio } from '../js/vivo/missioni.js';
import { MISSIONI } from '../js/vivo/missioni-dati.js';
import { AREE } from '../js/vivo/config.js';
import { statoPassante, STATI_PASSANTE, riparo, bloccato, saluta, fermata, scansa } from '../js/passanti.js';

const deposito = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const giro = MISSIONI[0];
const tutti = (m, da = 0) => giro.obiettivi.slice(da).forEach(o => assert.ok(m.evento(o.evento, o.bersaglio), o.id));

test('ogni missione di un’area ha i suoi punti e personaggi', () => {
  for (const a of AREE) for (const id of a.missioni) {
    const m = MISSIONI.find(x => x.id === id);
    assert.ok(m, id);
    for (const o of m.obiettivi) assert.ok(a.punti[o.punto], `${id}: ${o.punto}`);
    assert.ok(a.punti[m.da]);
  }
});

test('avvio, obiettivi in ordine, completamento e premio una volta sola', () => {
  const m = new Missioni(MISSIONI, deposito());
  assert.equal(m.stato('giro-udine'), 'AVAILABLE');
  assert.ok(m.avvia('giro-udine'));
  assert.equal(m.stato('giro-udine'), 'ACTIVE');
  assert.equal(m.evento('consegna', 'bruno'), false, 'non si salta alla fine');
  tutti(m);
  assert.equal(m.stato('giro-udine'), 'COMPLETED');
  assert.deepEqual([m.dati.xp, m.dati.crediti], [100, 50]);
  assert.equal(m.evento('consegna', 'bruno'), false);
  assert.equal(m.avvia('giro-udine'), false);
  assert.equal(m.dati.xp, 100);
});

test('salvataggio e ripristino a metà missione', () => {
  const d = deposito(), a = new Missioni(MISSIONI, d);
  a.avvia('giro-udine');
  a.evento('sali', 'auto');
  a.dati.mondo.auto = { x: 1, z: 2, h: 0 };
  a.salva();
  const b = new Missioni(MISSIONI, d);
  assert.equal(b.obiettivo().id, 'parcheggia');
  assert.deepEqual(b.dati.mondo.auto, { x: 1, z: 2, h: 0 });
  tutti(b, 1);
  assert.equal(new Missioni(MISSIONI, d).stato('giro-udine'), 'COMPLETED');
});

test('salvataggio della versione 1: premi e missioni finite restano, quella a metà si ricomincia', () => {
  const v1 = stato => JSON.stringify({ v: 1, missioni: { 'giro-udine': { stato, passo: 2 } }, xp: 100, crediti: 50, mondo: { auto: { x: 1 } } });
  assert.equal(leggiSalvataggio(v1('COMPLETED')).missioni['giro-udine'].stato, 'COMPLETED');
  const s = leggiSalvataggio(v1('ACTIVE'));
  assert.deepEqual([s.missioni, s.xp, s.mondo], [{}, 100, {}]);
});

test('salvataggio rovinato o di un’altra versione: si riparte da capo', () => {
  for (const t of ['{', 'null', '{"v":99,"missioni":{}}', '{"v":1}']) assert.deepEqual(leggiSalvataggio(t).missioni, {});
  const d = deposito();
  d.setItem(CHIAVE, 'xx');
  assert.equal(new Missioni(MISSIONI, d).stato('giro-udine'), 'AVAILABLE');
  const rotto = { getItem() { throw new Error(); }, setItem() { throw new Error(); } };
  assert.ok(new Missioni(MISSIONI, rotto).avvia('giro-udine'));
});

test('prerequisiti, tempo scaduto, abbandono, ritorno indietro', () => {
  const elenco = [{ id: 'a', tempo: 10, obiettivi: [{ id: 'x', evento: 'e', bersaglio: 'b' }, { id: 'y', evento: 'f', bersaglio: 'b' }] },
    { id: 'b', richiede: ['a'], obiettivi: [{ id: 'z', evento: 'e', bersaglio: 'b' }] }];
  const m = new Missioni(elenco, deposito());
  assert.equal(m.stato('b'), 'LOCKED');
  assert.equal(m.avvia('b'), false);
  m.avvia('a');
  m.passa(11);
  assert.equal(m.stato('a'), 'FAILED');
  assert.ok(m.avvia('a'), 'una missione fallita si ritenta');
  m.evento('e', 'b');
  assert.ok(m.torna('x'));
  assert.equal(m.obiettivo().id, 'x');
  m.evento('e', 'b'); m.evento('f', 'b');
  assert.equal(m.stato('b'), 'AVAILABLE');
  for (const id of ['a', 'b']) assert.ok(STATI.includes(m.stato(id)));
});

test('interazioni: raggio, condizioni, priorità, niente doppioni', () => {
  const i = new Interazioni();
  let aperta = false;
  const cosa = (id, x, extra) => ({ id, tipo: 'oggetto', x, z: 0, azione() {}, ...extra });
  i.aggiungi(cosa('a', 1));
  i.aggiungi(cosa('a', 1));
  i.aggiungi(cosa('b', 1.5, { priorita: 1, disponibile: () => aperta }));
  assert.equal(i.cose.size, 2);
  assert.equal(i.migliore({ x: 0, z: 0 }).id, 'a');
  aperta = true;
  assert.equal(i.migliore({ x: 0, z: 0 }).id, 'b');
  assert.equal(i.migliore({ x: 30, z: 0 }), null);
  assert.throws(() => i.aggiungi({ id: 'c', tipo: 'boh', azione() {} }));
  i.svuota();
  assert.equal(i.migliore({ x: 0, z: 0 }), null);
});

const passante = () => ({ x: 0, z: 0, h: 0, dx: 0, dz: 0, mx: 0, mz: 0, vx: 0, vz: 0, lato: 2, meta: 2, tieni: 0, salto: 0, guarda: 0, rall: 1, att: null, fase: 0 });

test('passante: saluto, poi riprende', () => {
  const o = passante();
  assert.equal(statoPassante(o), 'WALK');
  saluta(o, { x: 1, z: 0 });
  assert.equal(statoPassante(o), 'TALK');
  const io = { x: 1, z: 0 };
  assert.ok(fermata(o, 1, [o], io, 'piedi', true, false), 'ascolta anche con chi saluta vicino');
  fermata(o, 5, [o], io, 'piedi', true, false);
  fermata(o, 5, [o], { x: 50, z: 0 }, 'piedi', false, false);
  assert.equal(o.att, null);
});

test('passante: sotto il portico finché piove', () => {
  const o = passante(), p = { x: 0, z: 0, ux: 0, uz: 1 };
  const coperto = x => x > 3, libero = () => true;
  riparo(o, false, p, coperto, libero);
  assert.equal(o.att, null);
  riparo(o, true, p, coperto, libero);
  assert.equal(statoPassante(o), 'SEEK_SHELTER');
  assert.ok(Math.abs(o.mx) > 3);
  for (let i = 0; i < 300; i++) scansa(o, 0.05, [], 0, { heading: 0 }, 0, libero);
  assert.ok(Math.abs(o.dx - o.mx) < 0.1, 'ci arriva camminando');
  riparo(o, false, p, coperto, libero);
  assert.equal(o.att, null);
  riparo(o, true, p, coperto, () => false);
  assert.equal(o.att, null, 'non attraversa i muri per ripararsi');
});

test('passante incastrato', () => {
  const o = passante();
  let si = false;
  for (let i = 0; i < 300; i++) si ||= bloccato(o, 0.05, true);
  assert.ok(si);
  o.x = 2;
  assert.equal(bloccato(o, 0.05, true), false);
  assert.ok(STATI_PASSANTE.includes(statoPassante(o)));
});

test('una missione finita si rigioca, senza prendere due volte il premio', () => {
  const m = new Missioni(MISSIONI, deposito());
  assert.equal(m.rifai('giro-udine'), false, 'non ancora finita');
  m.avvia('giro-udine'); tutti(m);
  assert.ok(m.rifai('giro-udine'));
  assert.equal(m.stato('giro-udine'), 'ACTIVE');
  m.fallisci('abbandonata'); assert.ok(m.avvia('giro-udine'));
  tutti(m);
  assert.deepEqual([m.stato('giro-udine'), m.dati.xp, m.dati.crediti], ['COMPLETED', 100, 50]);
});

// un passante che cammina verso nord (+z) e un'auto che gli arriva addosso: quanto gli passa vicino
function incontro(v, daDietro, distratti) {
  const o = { x: 0, z: 0, h: 0, dx: 0, dz: 0, mx: 0, mz: 0, vx: 0, vz: 0, rall: 1 };
  const ride = { heading: daDietro ? 0 : Math.PI }, s = daDietro ? 1 : -1, dt = 1 / 30;
  let zAuto = -s * 30, meno = Infinity;
  for (let t = 0; t < 40 && s * zAuto < 8; t += dt) {
    zAuto += s * v * dt;
    scansa(o, dt, [[0, zAuto]], 0.95, ride, v, () => true, distratti);
    o.x = o.dx; o.z = o.dz;
    if (o.salto > 0) o.salto -= dt;
    meno = Math.min(meno, Math.hypot(o.x, o.z - zAuto));
  }
  return meno < 0.95 + 0.28;       // urtato
}

test('nel mondo vivo i passanti si possono urtare: alle spalle o arrivando forte', () => {
  assert.equal(incontro(6, true, false), false, 'gioco normale: si scansano anche alle spalle');
  assert.equal(incontro(10, false, false), false, 'gioco normale: si scansano anche di fronte');
  assert.equal(incontro(4, true, true), true, 'alle spalle non se ne accorgono');
  assert.equal(incontro(10, false, true), true, 'veloce: si spostano tardi');
  assert.equal(incontro(4, false, true), false, 'di fronte e piano: fanno in tempo');
});
