// L'arredo nella prova: nessun lampione, albero, panchina o altro oggetto sulla carreggiata dove passano
// le auto. Si controlla su più zone di Udine e nelle altre città, con le larghezze delle vie dei dati.
//   python3 -m http.server 8765 &   node tools/prova_arredo.mjs [http://localhost:8765]
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const leggi = f => JSON.parse(readFileSync(new URL('../' + f, import.meta.url)));

const ZONE = [[0, 0], [600, 300], [-600, -400], [200, 900]];
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
let male = 0;
for (const citta of ['udine', 'cividale', 'gemona', 'lignano', 'tarvisio', 'pordenone', 'gorizia', 'tolmezzo', 'palmanova', 'aquileia', 'talmassons', 'lauzacco', 'trieste', 'costiera', 'grado']) {
  const vie = leggi(`data/prova-${citta}/indice.json`).roads.filter(v => v[0] <= 3)
    .map(([, w, , p]) => ({ w: w / 10, p: p.map(v => v / 10) }));
  // quanto il punto entra nella carreggiata (metri dal bordo verso l'asse)
  const dentro = (x, z) => Math.max(0, ...vie.map(({ w, p }) => {
    let d = Infinity;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const [ax, az, bx, bz] = p.slice(i, i + 4), dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return w / 2 - d;
  }));
  // alberi dalla foto e strisce pedonali non devono sparire quando si rifanno i tasselli
  for (const f of ['chiome', 'strisce']) try { leggi(`data/prova-${citta}/${f}.json`); } catch { console.log(citta, 'manca', f); male++; }
  const p = await b.newPage({ viewport: { width: 400, height: 260 } });
  const err = [];
  p.on('pageerror', e => err.push(e.message));
  await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await p.route(u => u.hostname !== 'localhost', r => r.abort());
  await p.goto(`${process.argv[2] || 'http://localhost:8765'}/prova-osm.html?citta=${citta}&effetti=no`, { waitUntil: 'commit', timeout: 300000 });
  await p.waitForFunction(() => window.zona, null, { timeout: 400000, polling: 1000 });
  const cose = new Map();
  for (const [x, z] of citta === 'udine' ? ZONE : ZONE.slice(0, 1)) {
    const viste = await p.evaluate(async ([x, z]) => {
      await window.zona.aspetta(x, z, 300);
      return [...window.zona.pronti.values()].flatMap(t => [
        ...(t.lampioni ?? []).map(q => ['lampione', ...q]), ...(t.posti ?? []).map(q => ['albero', ...q])]);
    }, [x, z]);
    for (const c of viste) cose.set(c.join(), c);
  }
  // quelli presi dai dati (panchine, lampioni, statue, fontane)
  if (citta === 'udine')
    for (const [nome, v] of Object.entries(leggi('data/prova-oggetti.json')))
      for (const [x, z] of Array.isArray(v[0]) ? v : [v]) cose.set(`${nome},${x},${z}`, [nome, x, z]);
  const inMezzo = [...cose.values()].map(([nome, x, z]) => ({ nome, x, z, dentro: +dentro(x, z).toFixed(2) })).filter(c => c.dentro > 0.05);
  console.log(citta, 'oggetti controllati:', cose.size, 'sulla carreggiata:', inMezzo.length);
  if (inMezzo.length) console.table(inMezzo.slice(0, 30));
  if (err.length) console.log(err);
  male += inMezzo.length + err.length + (cose.size ? 0 : 1);
  await p.close();
}
await b.close();
process.exit(male ? 1 : 0);
