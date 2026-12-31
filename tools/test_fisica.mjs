// Prove della fisica degli oggetti, senza pagina: node --test tools/test_fisica.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Mondo, PASSO, G } from '../js/vivo/fisica.js';
import { ostacolo } from '../js/scavalca.js';
import { fondoIn, aderenza, FONDI } from '../js/vivo/superfici.js';
import { TIPI_OGGETTO, PORTABILE, OGGETTI } from '../js/vivo/oggetti-dati.js';
import { caduta, statoPassante } from '../js/passanti.js';
import { laterale, fondo } from '../js/guida.js';

const scatola = (m, extra = {}) => m.aggiungi({ id: 's', x: 0, z: 0, r: 0.24, h: 0.34, massa: 6, materiale: 'cartone', ...extra });
const gira = (m, secondi, fps = 60) => { for (let i = 0; i < Math.round(secondi * fps); i++) m.aggiorna(1 / fps); };

test('1. oggetto lasciato cadere: gravità, poi fermo a terra e addormentato', () => {
  const m = new Mondo(), c = scatola(m, { y: 2 });
  let t = 0;
  while (c.y > 0.001 && t < 2) m.passo(PASSO), t += PASSO;
  assert.ok(Math.abs(t - Math.sqrt(2 * 2 / G)) < 0.05, `caduta in ${t.toFixed(2)} s`);
  gira(m, 3);
  assert.equal(c.y, 0);
  assert.ok(c.dorme);
});

test('2. oggetto spinto: l’attrito lo ferma, prima sul bagnato scivola di più', () => {
  const corsa = k => {
    const m = new Mondo({ aderenza: () => k }), c = scatola(m);
    m.impulso(c, 18, 0);                       // 3 m/s
    gira(m, 4);
    assert.ok(c.dorme);
    return c.x;
  };
  const asciutto = corsa(1), bagnato = corsa(aderenza('pave', 1) / aderenza('pave', 0));
  assert.ok(Math.abs(asciutto - 9 / (2 * 0.45 * G)) < 0.1, asciutto.toFixed(2));
  assert.ok(bagnato > asciutto * 1.3);
});

test('3. porta a cerniera: si apre, ha un limite, si chiude; chi la urta la spinge', () => {
  const m = new Mondo(), p = m.porta({ id: 'p', x: 0, z: 0, chiusa: Math.PI / 2 });
  m.apri('p', true);
  gira(m, 4);
  assert.ok(Math.abs(p.angolo - p.max) < 0.02);
  m.apri('p', false);
  gira(m, 4);
  assert.ok(Math.abs(p.angolo) < 0.02);
  // chi la apre da un lato o dall'altro non se la prende addosso
  for (const z of [-1, 1]) {
    m.apri('p', true, { x: 0.6, z });
    gira(m, 4);
    assert.ok(m.punta(p)[1] * z < -0.5, `apre lontano da chi sta a z=${z}`);
    m.apri('p', false);
    gira(m, 4);
  }
  // uno cammina da +z verso il centro dell'anta
  let z = 0.6;
  for (let i = 0; i < 90; i++) {
    z -= 1.4 / 60;
    z += m.spingi({ x: 0.7, y: 0, z, r: 0.32, massa: 75, vz: -1.4 }).z;
    m.aggiorna(1 / 60);
    assert.ok(Math.abs(p.angolo) <= p.max);
  }
  assert.ok(Math.abs(p.angolo) > 0.3 || z > 0.3, 'o l’anta si è aperta o lo ha fermato');
});

test('4. urto di un mezzo contro un oggetto: il leggero vola, il fisso ferma', () => {
  const m = new Mondo(), c = scatola(m, { x: 1 });
  const s = m.spingi({ x: 0.5, y: 0, z: 0, r: 0.95, massa: 1300, vx: 8 });
  assert.ok(c.vx > 8 && Math.abs(s.x) < 0.05, `${c.vx} ${s.x}`);
  const p = new Mondo();
  p.aggiungi({ id: 'b', x: 1, z: 0, r: 0.6, h: 0.5, massa: 60, statico: true });
  const q = p.spingi({ x: 0, y: 0, z: 0, r: 0.95, massa: 1300, vx: 8 });
  assert.ok(Math.abs(q.x + 0.55) < 1e-9);
});

test('5. frenata su fondi diversi: strada bagnata e pietra tengono meno', () => {
  assert.equal(aderenza('asfalto', 0), 1);
  for (const f of Object.keys(FONDI)) assert.ok(aderenza(f, 1) < aderenza(f, 0), f);
  const asciutta = laterale(0);
  fondo.k = aderenza('asfalto', 1);
  assert.ok(laterale(0) < asciutta);
  fondo.k = 1;
  assert.equal(laterale(0), asciutta);
  const citta = { stairs: [], raised: () => null, nearestRoad: (x) => ({ d: x, road: { w: 6 } }) };
  assert.equal(fondoIn(citta, 1, 0), 'asfalto');
  assert.equal(fondoIn(citta, 8, 0), 'pave');
});

test('6. contro un muro, anche di corsa, non si passa', () => {
  const muri = () => [[2, -5, 2, 5]];
  const m = new Mondo({ muri }), c = scatola(m);
  m.impulso(c, 180, 0);                        // 30 m/s: mezzo metro a passo
  gira(m, 2);
  assert.ok(c.x < 2 - c.r + 1e-6, String(c.x));
});

test('7. appoggiato su un tavolino resta stabile; tolto il tavolino cade', () => {
  const m = new Mondo();
  m.aggiungi({ id: 't', x: 0, z: 0, r: 0.38, h: 0.74, massa: 14, statico: true });
  const c = scatola(m, { y: 0.76 });
  gira(m, 3);
  assert.ok(Math.abs(c.y - 0.74) < 1e-6 && c.dorme && c.x === 0);
  m.corpi.delete('t');
  m.svegliaTutti();
  gira(m, 2);
  assert.equal(c.y, 0);
});

test('12. stesso risultato a 20, 30, 60 e 120 fotogrammi; dopo una pausa non esplode', () => {
  const fine = fps => {
    const m = new Mondo(), c = scatola(m, { y: 1 });
    m.impulso(c, 12, 6);
    gira(m, 3, fps);
    return [c.x, c.y, c.z];
  };
  const base = fine(60);
  for (const fps of [20, 30, 120]) fine(fps).forEach((v, i) => assert.ok(Math.abs(v - base[i]) < 0.02, `${fps}: ${v} ${base[i]}`));
  const m = new Mondo(), c = scatola(m, { y: 1 });
  assert.equal(m.aggiorna(30), 5);
  assert.ok(c.y > 0.9);
});

test('13. lo stesso id non fa doppioni; i pesi decidono cosa si porta', () => {
  const m = new Mondo();
  scatola(m); scatola(m);
  assert.equal(m.corpi.size, 1);
  assert.ok(TIPI_OGGETTO.pacco.massa <= PORTABILE && TIPI_OGGETTO.cassa.massa > PORTABILE);
  assert.equal(new Set(OGGETTI.map(o => o.id)).size, OGGETTI.length);
});

test('passante urtato forte: cade, resta un momento, si rialza', () => {
  assert.equal(caduta(0), -0);
  assert.equal(caduta(1), -Math.PI / 2);
  assert.ok(caduta(2.7) > -Math.PI / 2 && caduta(2.7) < 0);
  assert.equal(caduta(3.3), null);
  assert.equal(statoPassante({ cade: 0.5 }), 'REACT_TO_VEHICLE');
});

// ---- scavalcare: un muretto lungo l'asse x a z = 1
const conMuri = (...muri) => ({ walls: { near: () => muri }, inOpening: () => false });
const muro = (z, alto, altro) => Object.assign([-5, z, 5, z], { cime: [alto, alto] }, altro);
const piatto = () => 0;

test('scavalcamento: solo un ostacolo basso, con dove atterrare di là', () => {
  const chi = { x: 0, z: 0.4, heading: 0 };
  const o = ostacolo(conMuri(muro(1, 0.8), muro(1.3, 0.8)), chi, 0, piatto);
  assert.ok(o && o.arrivo.z > 1.3 + 0.32, 'si atterra oltre tutte e due le facce');
  assert.ok(Math.abs(o.mano.y - 0.8) < 1e-9 && Math.abs(o.mano.z - 1) < 1e-9, 'la mano va sul bordo');
  assert.equal(ostacolo(conMuri(muro(1, 2.5)), chi, 0, piatto), null, 'un muro di casa no');
  assert.equal(ostacolo(conMuri(muro(1, 0.3)), chi, 0, piatto), null, 'un gradino si sale camminando');
  assert.equal(ostacolo(conMuri(muro(1, 0.8), muro(1.8, 3)), chi, 0, piatto), null, 'subito dietro c’è un muro');
  assert.equal(ostacolo(conMuri(muro(1, 0.8)), chi, 0, () => -3), null, 'di là c’è il vuoto');
  assert.equal(ostacolo(conMuri(muro(3, 0.8)), chi, 0, piatto), null, 'troppo lontano');
  assert.equal(ostacolo(conMuri(muro(1, 0.8)), { ...chi, heading: Math.PI }, 0, piatto), null, 'alle spalle');
});

test('erba e sabbia vengono dalle aree della mappa', () => {
  const quadro = { kind: 'green', box: [0, 0, 10, 10], rings: [[0, 0, 10, 0, 10, 10, 0, 10]] };
  assert.equal(fondoIn({ areas: [quadro] }, 5, 5), 'erba');
  assert.equal(fondoIn({ areas: [quadro] }, 15, 5), 'pave');
  assert.equal(fondoIn({ areas: [{ ...quadro, kind: 'sand' }] }, 5, 5), 'sabbia');
});

test('una scatola lasciata sopra un’altra resta in pila', () => {
  const m = new Mondo();
  const sotto = scatola(m), sopra = m.aggiungi({ id: 'sopra', x: sotto.x, z: sotto.z, y: 1.5, r: 0.24, h: 0.34, massa: 6, materiale: 'cartone' });
  for (let i = 0; i < 180; i++) m.aggiorna(1 / 60);
  assert.ok(Math.abs(sopra.y - (sotto.y + sotto.h)) < 0.02, `in cima, a ${sopra.y}`);
  assert.ok(sopra.dorme && sotto.dorme, 'ferme tutte e due');
});
