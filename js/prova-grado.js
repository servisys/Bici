// Grado nella base nuova: basilica, piazze, lungomare, Barbana, ponti e ponte girevole sono i modelli
// del gioco (js/grado.js, js/ponti.js), al loro posto nei dati. Stessa forma di js/prova-cividale.js.
import { loadCity } from './data.js';
import { grado } from './grado.js';
import { ponti } from './ponti.js';
import { dentro, raccolta, disegnatore } from './prova-cividale.js';

export async function preparaGrado() {
  if (new URLSearchParams(location.search).get('monumenti') === 'no') return null;
  const G = await loadCity('data/grado.json', 'grado');
  const muri = raccolta();
  G.walls = muri;                                                 // solo quelli dei modelli
  const impronte = G.buildings.filter(b => b.skip).map(b => b.rings[0]);
  const suImpronta = (x, z) => impronte.some(r => dentro(r, x, z));
  // quanto sta sopra il suolo un impalcato (ponte, argine, pontile)
  const piano = (x, z) => (G.height(x, z) - G.ground(x, z) > 0.05 ? G.height(x, z) : undefined);
  const disegna = disegnatore('grado', M => gruppo => { grado(G, M, gruppo); ponti(G, M); });
  let base = null;
  return {
    attivi: new Set(), pesi: {}, gradini: [],
    async costruisci(scena) {
      await disegna(scena);
      if (G.girevoleModello) scena.add(G.girevoleModello);
      return true;
    },
    // le barche: il ponte girevole, l'argine che le ferma e il pontile di Barbana
    barche(city) {
      base = city;
      Object.assign(city, { girevole: G.girevole, sottoPonte: G.sottoPonte, argine: G.argine, molo: G.molo });
    },
    impalcato: (x, z) => piano(x, z) !== undefined,
    intorno: () => ({ tassello: () => null, monumenti: () => {} }),
    vicino: () => false, sempre: () => false, crudo: () => false, terreno: (x, z, y) => y,
    piano, alza: () => 0,
    occupato: (x, z) => suImpronta(x, z),
    coperto: anello => {
      const n = anello.length, cx = anello.reduce((s, p) => s + p[0], 0) / n, cz = anello.reduce((s, p) => s + p[1], 0) / n;
      return suImpronta(cx, cz) || anello.filter(([x, z]) => suImpronta((x + cx) / 2, (z + cz) / 2)).length > n * 0.35;
    },
    muri: { strade() {}, near: (x, z, r) => muri.near(x, z, r), passa: w => muri.tutti.has(w) ? false : null },
  };
}
