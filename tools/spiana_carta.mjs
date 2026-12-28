// Il terreno della carta (maglia di 200 m) lungo le strade: nelle valli una via che corre ai piedi del
// versante "saliva" sul monte e scendeva. Si ritoccano i nodi sotto le strade finché il profilo è
// continuo (al massimo 40 m). Riscrive le quote di data/friuli.json: da rilanciare solo dopo
// tools/build_friuli.py (il file ricorda di essere già spianato).
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const FILE = fileURLToPath(new URL('../data/friuli.json', import.meta.url));
const testo = fs.readFileSync(FILE, 'utf8'), R = JSON.parse(testo);
if (R.spianata) { console.log('già spianata'); process.exit(0); }
const { nx, nz, cell, x0, z0 } = R, h = new Float64Array(nx * nz);
for (let j = 0, k = 0; j < nz; j++) for (let i = 0, v = 0; i < nx; i++, k++) h[k] = v += R.h[k];
const sotto = (x, z) => {
  const gx = Math.max(0, Math.min(nx - 1.001, (x - x0) / cell)), gz = Math.max(0, Math.min(nz - 1.001, (z - z0) / cell));
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * nx + i;
  return fx + fz <= 1 ? [k, 1 - fx - fz, k + 1, fx, k + nx, fz] : [k + nx + 1, fx + fz - 1, k + nx, 1 - fx, k + 1, 1 - fz];
};
const PASSO = 100, MEZZA = 6, GIRI = 24, MASSIMO = 40;
const linee = R.roads.map(([, , a]) => {
  const s = [];
  let x = a[0], z = a[1];
  for (let i = 2; i < a.length; i += 2) {
    const ax = x / 10, az = z / 10;
    x += a[i]; z += a[i + 1];
    const d = Math.hypot(x / 10 - ax, z / 10 - az);
    for (let t = 0; t < d; t += PASSO) s.push(sotto(ax + (x / 10 - ax) * t / d, az + (z / 10 - az) * t / d));
  }
  s.push(sotto(x / 10, z / 10));
  return s;
});
const prima = Float64Array.from(h), somma = new Float64Array(h.length), peso = new Float64Array(h.length);
for (let giro = 0; giro < GIRI; giro++) {
  somma.fill(0); peso.fill(0);
  for (const s of linee) {
    const q = s.map(([a, u, b, v, c, w]) => h[a] * u + h[b] * v + h[c] * w), n = q.length, f = [0];
    for (const y of q) f.push(f[f.length - 1] + y);
    for (let i = 0; i < n; i++) {
      const r = Math.min(MEZZA, i, n - 1 - i), d = (f[i + r + 1] - f[i - r]) / (2 * r + 1) - q[i], t = s[i];
      for (let k = 0; k < 6; k += 2) { somma[t[k]] += t[k + 1] * d; peso[t[k]] += t[k + 1]; }
    }
  }
  for (let k = 0; k < h.length; k++)
    if (peso[k]) h[k] = Math.max(prima[k] - MASSIMO, Math.min(prima[k] + MASSIMO, h[k] + somma[k] / Math.max(peso[k], 0.5)));
}
const delta = [];
for (let j = 0, k = 0; j < nz; j++) for (let i = 0, v = 0; i < nx; i++, k++) { const y = Math.round(h[k]); delta.push(y - v); v = y; }
// si sostituiscono solo le quote: il resto del file resta byte per byte
const i = testo.indexOf('"h":['), f = testo.indexOf(']', i);
fs.writeFileSync(FILE, `${testo.slice(0, i)}"spianata":true,"h":[${delta.join(',')}${testo.slice(f)}`);
console.log('quote riscritte');
