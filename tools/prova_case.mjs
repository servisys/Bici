// Le case tolte dalla carreggiata (data/prova-tolte.json, scritto da tools/build_prova_osm.py) non
// devono tornare: nessuna casa della prova copre quei punti.
//   node tools/prova_case.mjs
import { readFileSync } from 'node:fs';
const leggi = f => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));
const buildings = leggi('prova-udine/indice.json').tasselli.flatMap(n => leggi(`prova-udine/${n}.json`).buildings);
const { punti } = leggi('prova-tolte.json');
const dentro = (a, x, z) => {
  let si = false;
  for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2)
    if ((a[i + 1] > z * 10) !== (a[j + 1] > z * 10) && x * 10 < a[i] + (z * 10 - a[i + 1]) / (a[j + 1] - a[i + 1]) * (a[j] - a[i])) si = !si;
  return si;
};
const tornate = punti.filter(([x, z]) => buildings.some(b => dentro(b.r[0], x, z)));
console.log(JSON.stringify({ tolte: punti.length, tornate }));
process.exit(punti.length && !tornate.length ? 0 : 1);
