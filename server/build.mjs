// Prepara dist/: solo quello che il sito deve servire. Ciò che non è in elenco non esce
// (tools/, statistiche/, server/, docs/, README, configurazioni).
import { cp, rm, writeFile } from 'node:fs/promises';

const PUBBLICI = ['index.html', 'friuli.html', 'statistiche.html', 'manifest.webmanifest', 'sw.js',
  'accesso', 'account', 'js', 'data', 'assets', 'vendor'];
const radice = new URL('../', import.meta.url), dist = new URL('dist/', radice);

await rm(dist, { recursive: true, force: true });
for (const p of PUBBLICI) await cp(new URL(p, radice), new URL(p, dist), { recursive: true });
// il sito di prova non deve finire nei motori di ricerca
if (process.argv.includes('--prova')) await writeFile(new URL('_headers', dist), '/*\n  X-Robots-Tag: noindex\n');
