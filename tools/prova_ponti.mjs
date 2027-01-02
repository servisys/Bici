// I ponti della base nuova: le campate di OpenStreetMap (tools/ponti_osm.py) vicine ai punti scelti,
// dove il suolo del LiDAR scende sotto la retta fra le due sponde. La quota dell'impalcato è quella
// retta. Scrive data/ponti-<città>.json (le voci di js/piani.js). I punti sono i ponti dove si è
// visto il gradino: fatta su tutti i ponti la regola ne creava di nuovi, perché i dati non dicono
// sempre quale via passa sopra.
//   python3 tools/ponti_osm.py <citta>; python3 -m http.server 8765 &   node tools/prova_ponti.mjs <citta>
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const DOVE = {
  udine: null, costiera: null,        // null = tutti: dove il terreno è del LiDAR le rampe standard raddoppiavano i rilevati
  gorizia: null,
  tolmezzo: [[-853, -968]],          // variante di Tolmezzo
  tarvisio: null, gemona: null, trieste: null,
};
const NO = { tarvisio: [[2074, -1721]] };            // via Savorgnana: le due sponde stanno 13 m una sotto l'altra
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
for (const citta of process.argv.slice(2)) {
  let pezzi = JSON.parse(readFileSync(`data/campate-${citta}.json`));
  // le campate in fila (stesso capo, e solo due) diventano un ponte solo
  const capo = p => `${p[0].toFixed(0)},${p[1].toFixed(0)}`;
  for (let unito = true; unito;) {
    unito = false;
    const capi = new Map();
    for (const v of pezzi) for (const p of [v.p[0], v.p.at(-1)]) { const k = capo(p); if (!capi.has(k)) capi.set(k, []); capi.get(k).push(v); }
    for (const [k, l] of capi) {
      if (l.length !== 2 || l[0] === l[1]) continue;
      const [a, c] = l;
      const pa = capo(a.p.at(-1)) === k ? a.p : [...a.p].reverse(), pc = capo(c.p[0]) === k ? c.p : [...c.p].reverse();
      pezzi = pezzi.filter(v => v !== a && v !== c);
      pezzi.push({ w: Math.max(a.w, c.w), n: a.n || c.n, p: [...pa, ...pc.slice(1)] });
      unito = true;
      break;
    }
  }
  // dove c'è già un sottopasso del gioco comanda quello
  let sotto = [];
  try {
    sotto = JSON.parse(readFileSync(`data/piani-${citta}.json`)).opere.filter(o => o.t === 'sotto').map(o => {
      const p = [];
      for (let i = 0, x = 0, z = 0; i < o.p.length; i += 2) { x += o.p[i]; z += o.p[i + 1]; p.push([x / 10, z / 10]); }
      return p;
    });
  } catch {}
  const campioni = p => p.flatMap((b, i) => i ? Array.from({ length: 20 }, (_, k) => [p[i - 1][0] + (b[0] - p[i - 1][0]) * k / 20, p[i - 1][1] + (b[1] - p[i - 1][1]) * k / 20]) : []);
  const giu = sotto.flatMap(campioni);
  pezzi = pezzi.filter(v => !campioni(v.p).some(([x, z]) => giu.some(([a, c]) => Math.hypot(x - a, z - c) < 12)));
  const presso = ([x, z], v) => campioni(v.p).some(([a, c]) => Math.hypot(x - a, z - c) < 40);
  if (DOVE[citta] !== null) pezzi = pezzi.filter(v => DOVE[citta]?.some(q => presso(q, v)));
  // primo giro senza quote: la pagina lascia il terreno sotto le campate com'è
  const voce = (v, L) => { let px = 0, pz = 0; return { t: 'sopra', ponte: 1, w: Math.round(v.w * 10), h: 0, s0: 0, s1: Math.round(L * 10), L0: 10, L1: 10, g: 1000, x: [],
    p: v.p.flatMap(([x, z]) => { const a = Math.round(x * 10), c = Math.round(z * 10), d = [a - px, c - pz]; px = a; pz = c; return d; }) }; };
  writeFileSync(`data/ponti-${citta}.json`, JSON.stringify({ opere: pezzi.map(v => voce(v, 0)) }));
  const p = await b.newPage({ viewport: { width: 300, height: 200 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await p.route(u => u.hostname !== 'localhost', r => r.abort());
  await p.goto(`http://localhost:8765/prova-osm.html?citta=${citta}&effetti=no&piani=no`, { waitUntil: 'commit', timeout: 200000 });
  await p.waitForFunction(() => window.zona, null, { timeout: 300000, polling: 1000 });
  pezzi = pezzi.filter(v => !NO[citta]?.some(q => presso(q, v)));
  const opere = await p.evaluate(async ([pezzi, ripideBuone]) => {
    const Z = window.zona, out = [];
    for (const v of pezzi) {
      const lungo = [0];
      for (let i = 1; i < v.p.length; i++) lungo.push(lungo[i - 1] + Math.hypot(v.p[i][0] - v.p[i - 1][0], v.p[i][1] - v.p[i - 1][1]));
      let L = lungo.at(-1);
      if (L < 8) continue;
      const xs = v.p.map(q => q[0]), zs = v.p.map(q => q[1]);
      await Z.aspetta((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2, Math.min(700, L / 2 + 100));
      const punto = s => { let i = 0; while (i + 2 < v.p.length && lungo[i + 1] < s) i++; const t = (s - lungo[i]) / (lungo[i + 1] - lungo[i] || 1); return [v.p[i][0] + (v.p[i + 1][0] - v.p[i][0]) * t, v.p[i][1] + (v.p[i + 1][1] - v.p[i][1]) * t]; };
      // il capo di OpenStreetMap può cadere già sulla scarpata: si arretra fin dove la sponda smette di salire
      for (const capo of [0, 1]) {
        const a = capo ? v.p.at(-1) : v.p[0], prima = capo ? v.p.at(-2) : v.p[1];
        const l = Math.hypot(a[0] - prima[0], a[1] - prima[1]) || 1, ux = (a[0] - prima[0]) / l, uz = (a[1] - prima[1]) / l;
        let meglio = Z.city.height(...a), dove = 0;
        for (let d = 2; d <= 30 && d - dove <= 6; d += 2) { const y = Z.city.height(a[0] + ux * d, a[1] + uz * d); if (y > meglio + 0.15) { meglio = y; dove = d; } }
        if (dove) v.p[capo ? 'push' : 'unshift']([a[0] + ux * dove, a[1] + uz * dove]);
      }
      lungo.length = 1;
      for (let i = 1; i < v.p.length; i++) lungo.push(lungo[i - 1] + Math.hypot(v.p[i][0] - v.p[i - 1][0], v.p[i][1] - v.p[i - 1][1]));
      const y0 = Z.city.height(...v.p[0]), y1 = Z.city.height(...v.p.at(-1));
      L = lungo.at(-1);
      let cala = 0;
      for (let s = 2; s < L; s += 2) cala = Math.max(cala, y0 + (y1 - y0) * s / L - Z.city.height(...punto(s)));
      // una sponda finita giù nella valle è un dato sbagliato (NO: visto col giro delle vie)
      if (cala < 0.6 || (!ripideBuone && Math.abs(y1 - y0) / L > 0.12)) continue;
      const q = [[0, Math.round(y0 * 10)], [Math.round(L * 10), Math.round(y1 * 10)]];
      out.push({ v, L, q, cala: +cala.toFixed(1) });
    }
    return out;
  }, [pezzi, citta !== 'udine']);
  console.log(citta, 'campate', pezzi.length, 'impalcati', opere.map(o => `${o.v.n || '?'} ${Math.round(o.L)} m, cala ${o.cala}`).join('; '));
  if (opere.length) writeFileSync(`data/ponti-${citta}.json`, JSON.stringify({ opere: opere.map(o => ({ ...voce(o.v, o.L), q: o.q })) }));
  else unlinkSync(`data/ponti-${citta}.json`);
  await p.close();
  unlinkSync(`data/campate-${citta}.json`);
}
await b.close();
