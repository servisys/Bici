// Test senza browser dei controlli geometrici e della cucitura dei tasselli: node --test tools/test_mondo.mjs
import { misuratore, cima } from '../js/ingombri.js';
import { infittisci, muroContinuo } from '../js/muretti.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { difettiAnello, riparaAnello, affondo } from '../js/controlli.js';
import { cuci, nodiLato, passo, CHUNK } from '../js/suolo.js';

const quadrato = [0, 0, 10, 0, 10, 10, 0, 10];

test('un quadrato non ha difetti', () => {
  const d = difettiAnello(quadrato);
  for (const t of ['pochi', 'areaNulla', 'doppi', 'incroci', 'sottili']) assert.equal(d[t], 0, t);
});
test('farfalla, punto doppio, ala sottile e area nulla si riconoscono', () => {
  assert.ok(difettiAnello([0, 0, 10, 10, 10, 0, 0, 10]).incroci);
  assert.ok(difettiAnello([0, 0, 10, 0, 10, 0, 10, 10, 0, 10]).doppi);
  assert.ok(difettiAnello([0, 0, 10, 0, 10, 10, 5, 10, 5, 0.1, 4.9, 10, 0, 10]).sottili);
  assert.ok(difettiAnello([0, 0, 10, 0, 20, 0]).areaNulla);
});
test('uno spostamento che rovina la sagoma torna indietro, uno buono resta', () => {
  const rotto = new Float32Array([0, 0, 10, 0, 10, 10, 0, -5]);
  assert.ok(riparaAnello(Float32Array.from(quadrato), rotto));
  assert.equal(difettiAnello(rotto).incroci, 0);
  const buono = new Float32Array([1, 0, 10, 0, 10, 10, 1, 10]);
  assert.equal(riparaAnello(Float32Array.from(quadrato), buono), false);
  assert.equal(buono[0], 1);
});
test('il muro sopra una conca deve scendere', () => {
  assert.equal(affondo(() => 0, 0, 0, 10, 0), 0);
  assert.ok(Math.abs(affondo(x => -Math.max(0, 2 - Math.abs(x - 5)), 0, 0, 10, 0) - 2) < 0.6);
});

// due tasselli di passo diverso su un terreno curvo: dopo la cucitura i bordi coincidono
test('cucitura fra un tassello fitto e uno rado, angoli compresi', () => {
  const city = { luogo: 'prova', fitte: [{ x0: 10, x1: 240, z0: 10, z1: 240 }], ground: (x, z) => Math.sin(x / 17) + Math.cos(z / 13) };
  assert.equal(passo(city, 0, 0), 50);
  assert.equal(passo(city, 1, 0), 10);
  const maglia = (i, j) => {
    const n = passo(city, i, j), pos = [], uv = [], idx = [];
    for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) { const x = (i + a / n) * CHUNK, z = (j + b / n) * CHUNK; pos.push(x, city.ground(x, z), z); uv.push(a / n, b / n); }
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const p = b * (n + 1) + a; idx.push(p, p + n + 1, p + 1, p + 1, p + n + 1, p + n + 2); }
    return { pos, idx: cuci(city, i, j, pos, uv, idx) };
  };
  // ogni lato del bordo di un triangolo deve essere identico nei due tasselli
  const spigoli = ({ pos, idx }, asse, valore) => {
    const out = new Set();
    for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = idx[t + k], b = idx[t + (k + 1) % 3];
      if ([a, b].every(v => Math.abs(pos[3 * v + asse] - valore) < 0.01))
        out.add([a, b].map(v => `${pos[3 * v].toFixed(2)},${pos[3 * v + 1].toFixed(4)},${pos[3 * v + 2].toFixed(2)}`).sort().join('|'));
    }
    return [...out].sort();
  };
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const asse = di ? 0 : 2, valore = di + dj > 0 ? CHUNK : 0;
    assert.deepEqual(spigoli(maglia(0, 0), asse, valore), spigoli(maglia(di, dj), asse, valore), `vicino ${di},${dj}`);
  }
  // nessun triangolo rovesciato e superficie intera
  const rado = maglia(1, 0);
  let area = 0;
  for (let t = 0; t < rado.idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => rado.idx[t + k]), P = rado.pos;
    const s = ((P[3 * b + 2] - P[3 * a + 2]) * (P[3 * c] - P[3 * a]) - (P[3 * b] - P[3 * a]) * (P[3 * c + 2] - P[3 * a + 2])) / 2;
    assert.ok(s > 0, 'triangolo rovesciato o nullo');
    area += s;
  }
  assert.ok(Math.abs(area - CHUNK * CHUNK) < 1);
  assert.ok(nodiLato(city, 1, 0, 'o').length === 11);
});

test('muro continuo: in curva e in pendenza i pezzi hanno i vertici in comune', () => {
  const punti = infittisci([[0, 0], [6, 0], [10, 4], [10, 9]]);
  const facce = [], mesh = { quad: (a, b, c, d) => facce.push([a, b, c, d]) };
  muroContinuo(mesh, punti, 0.6, punti.map((_, i) => i * 0.3 - 1), punti.map((_, i) => i * 0.3 + 2), null);
  // muro chiuso: ogni spigolo appartiene ad almeno due facce (sotto resta aperto, è interrato)
  const usi = new Map();
  for (const f of facce) for (let i = 0; i < 4; i++) {
    const k = [f[i], f[(i + 1) % 4]].map(p => p.map(v => v.toFixed(4)).join()).sort().join(' ');
    usi.set(k, (usi.get(k) ?? 0) + 1);
  }
  const soli = [...usi].filter(([, n]) => n < 2).length;
  assert.equal(soli, (punti.length - 1) * 2 + 2);        // solo il perimetro di base
});

test('gli ostacoli sono alti quanto si vedono, e le scale si salgono un gradino alla volta', () => {
  const muretto = [0, 0, 4, 0], nulla = [0, 10, 4, 10];
  const m = misuratore([muretto, nulla], () => 0);
  // il muretto disegnato: una faccia verticale alta 80 cm
  m.tri(0, 0, 0, 4, 0, 0, 4, 0.8, 0);
  m.tri(0, 0, 0, 4, 0.8, 0, 0, 0.8, 0);
  // due pedate una sopra l'altra, a 30 cm e a 2 metri
  m.tri(10, 0.3, 0, 12, 0.3, 0, 10, 0.3, 2);
  m.tri(10, 2, 0, 12, 2, 0, 10, 2, 2);
  const { quota } = m.fine();
  assert.ok(Math.abs(cima(muretto, 2, 0) - 0.8) < 1e-6);
  assert.equal(cima(nulla, 2, 10), -Infinity);
  assert.ok(Math.abs(quota(10.5, 0.5, 0.45) - 0.3) < 1e-6);
  assert.ok(Math.abs(quota(10.5, 0.5) - 2) < 1e-6);
});
