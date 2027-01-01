// Sottopassi e cavalcavia nella base nuova: le stesse opere del gioco (data/piani.json, quote dal
// LiDAR) e lo stesso meccanismo (js/piani.js), che sta sopra city.height. Muri e disegno di ogni
// opera si montano quando il suo terreno è caricato, sennò prenderebbero le quote viste da lontano.
import { creaPiani } from './piani.js';

// le città con sottopassi o cavalcavia (data/piani-<città>.json; Cividale non ne ha)
const ALTRE = ['costiera', 'gemona', 'gorizia', 'lignano', 'pordenone', 'talmassons', 'tarvisio', 'tolmezzo', 'trieste'];

export async function caricaPiani(citta) {
  const file = citta === 'udine' ? 'piani.json' : ALTRE.includes(citta) ? `piani-${citta}.json` : null;
  if (!file || new URLSearchParams(location.search).get('piani') === 'no') return null;
  const dati = await fetch(`data/${file}`).then(r => r.ok ? r.json() : null).catch(() => null);
  if (!dati) return null;
  // i tratti in galleria che le vie della base nuova non hanno
  const strade = dati.strade.map(([type, w, name, a]) => {
    const p = [];
    for (let i = 0, x = 0, z = 0; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; p.push([x / 10, z / 10]); }
    return { type, w: w / 10, name, p };
  });
  return { dati, strade };
}

const CELLA = 20;

export function montaPiani({ city, dati, tratti, scene }) {
  const piani = creaPiani(city, dati);                    // da qui city.height conosce i due piani
  city.piani = piani;

  const muri = new Map();
  const chiavi = (x0, z0, x1, z1) => {
    const out = [];
    for (let i = Math.floor(x0 / CELLA); i <= Math.floor(x1 / CELLA); i++)
      for (let j = Math.floor(z0 / CELLA); j <= Math.floor(z1 / CELLA); j++) out.push(i * 100000 + j);
    return out;
  };
  const raccolta = {
    add(x0, z0, x1, z1, w) {
      for (const k of chiavi(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1))) {
        if (!muri.has(k)) muri.set(k, []);
        muri.get(k).push(w);
      }
    },
  };
  const strade = { near: (x, z, r) => [...tratti.near(x, z, r)].map(t => ({ a: [...t.a, ...t.b], road: t.s })) };

  // i muri di sponda valgono solo alla quota di chi passa
  const vicini = city.walls.near.bind(city.walls);
  city.walls.near = (x, z, r) => {
    const out = vicini(x, z, r), q = city.quota;
    if (q != null) for (const k of chiavi(x - r, z - r, x + r, z + r)) for (const w of muri.get(k) ?? []) if (q >= w.quota[0] && q <= w.quota[1]) out.add(w);
    return out;
  };
  // una sponda non diventa un passaggio solo perché lì sotto passa una via
  const varco = city.inOpening;
  city.inOpening = (w, x, z) => w.opera !== undefined ? false : varco(w, x, z);

  let attesa = [...piani.opere];
  return {
    /** Monta le opere il cui terreno è arrivato: caricato(x, z) dice se lì il suolo è quello vero. */
    aggiorna(caricato) {
      if (!attesa.length) return;
      const pronte = new Set(attesa.filter(op => op.pts.every(([x, z]) => caricato(x, z))));
      if (!pronte.size) return;
      attesa = attesa.filter(op => !pronte.has(op));
      const quota = city.quota;
      city.quota = null;
      piani.muri(raccolta, strade, op => pronte.has(op));
      if (scene) piani.disegna(scene, op => pronte.has(op));
      city.quota = quota;
    },
  };
}
