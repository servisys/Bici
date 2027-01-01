// Sottopassi e cavalcavia nella base nuova: le stesse opere del gioco (data/piani.json, quote dal
// LiDAR) e lo stesso meccanismo (js/piani.js), che sta sopra city.height. Muri e disegno di ogni
// opera si montano quando il suo terreno è caricato, sennò prenderebbero le quote viste da lontano.
import { creaPiani } from './piani.js';

// le città con sottopassi o cavalcavia (data/piani-<città>.json; Cividale non ne ha)
const ALTRE = ['costiera', 'gemona', 'gorizia', 'lignano', 'pordenone', 'talmassons', 'tarvisio', 'tolmezzo', 'trieste'];

// i ponti veri (tools/prova_ponti.mjs): impalcato da una sponda all'altra dove il LiDAR scende sotto
const LETTI = new Map();
export function caricaPonti(citta) {
  const no = new URLSearchParams(location.search).get('ponti') === 'no' || citta === 'udine' || citta === 'cividale';
  if (!LETTI.has(citta)) LETTI.set(citta, no ? Promise.resolve(null) : fetch(`data/ponti-${citta}.json`).then(r => r.ok ? r.json() : null).catch(() => null));
  return LETTI.get(citta);
}

/** Il punto sta su un impalcato: (x, z, dx, dz) con la direzione di una via vale solo per chi lo percorre. */
export function suPonte(ponti) {
  const assi = ponti?.opere.map(o => punti(o.p)) ?? [];
  return (x, z, dx, dz) => assi.some(asse => asse.some((b, i) => {
    if (!i) return false;
    const a = asse[i - 1], ux = b[0] - a[0], uz = b[1] - a[1], l = ux * ux + uz * uz || 1, t = ((x - a[0]) * ux + (z - a[1]) * uz) / l;
    if (t < 0 || t > 1 || Math.hypot(x - a[0] - ux * t, z - a[1] - uz * t) > 4) return false;
    return dx === undefined || Math.abs(dx * ux + dz * uz) > 0.8 * Math.hypot(dx, dz) * Math.sqrt(l);     // di traverso passa sotto
  }));
}

/** Le vie e i punti del rilievo senza i pezzi che stanno su un impalcato: lì sotto c'è l'acqua o la
 *  valle, e spianandola sulla via le sponde venivano a gradini. */
export function senzaPonti(ponti, strade, profilo) {
  if (!ponti) return [strade, profilo];
  const sul = suPonte(ponti);
  const vie = [];
  for (const s of strade) {
    let pezzo = [s.p[0]], tagliata = false;
    const chiudi = () => { if (pezzo.length > 1) vie.push({ ...s, p: pezzo }); pezzo = []; };
    for (let i = 1; i < s.p.length; i++) {
      const [ax, az] = s.p[i - 1], [bx, bz] = s.p[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
      for (let k = 1; k <= n; k++) {
        const q = [ax + (bx - ax) * k / n, az + (bz - az) * k / n], dentro = sul(q[0] - (bx - ax) / n / 2, q[1] - (bz - az) / n / 2, bx - ax, bz - az);
        if (dentro) { tagliata = true; chiudi(); pezzo = [q]; continue; }
        if (k === n || tagliata) pezzo.push(q);
        tagliata = false;
      }
    }
    chiudi();
  }
  return [vie, profilo.filter(([x, z]) => !sul(x / 10, z / 10))];
}

export async function caricaPiani(citta) {
  const file = citta === 'udine' ? 'piani.json' : ALTRE.includes(citta) ? `piani-${citta}.json` : null;
  if (new URLSearchParams(location.search).get('piani') === 'no') return null;
  const leggi = f => fetch(`data/${f}`).then(r => r.ok ? r.json() : null).catch(() => null);
  const [base, ponti] = await Promise.all([file && leggi(file), caricaPonti(citta)]);
  if (!base && !ponti) return null;
  const dati = base ?? { opere: [], strade: [] };
  if (ponti?.opere[0]?.q) {          // senza quote: è tools/prova_ponti.mjs che le sta misurando
    const assi = ponti.opere.map(o => punti(o.p));
    // la rampa a misure standard che stava sullo stesso ponte lascia il posto alle quote del rilievo
    dati.opere = [...dati.opere.filter(o => o.t !== 'sopra' || o.b || !doppia(punti(o.p), assi)), ...ponti.opere];
  }
  // i tratti in galleria che le vie della base nuova non hanno
  const strade = dati.strade.map(([type, w, name, a]) => {
    const p = [];
    for (let i = 0, x = 0, z = 0; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; p.push([x / 10, z / 10]); }
    return { type, w: w / 10, name, p };
  });
  return { dati, strade };
}

const CELLA = 20;

function punti(a) {
  const p = [];
  for (let i = 0, x = 0, z = 0; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; p.push([x / 10, z / 10]); }
  return p;
}
// l'opera corre per almeno metà lungo uno dei ponti
const vicinoA = (p, asse) => asse.some((b, i) => {
  if (!i) return false;
  const a = asse[i - 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t) < 6;
});
const doppia = (pts, assi) => {
  const tutti = pts.flatMap((b, i) => i ? Array.from({ length: 10 }, (_, k) => [pts[i - 1][0] + (b[0] - pts[i - 1][0]) * k / 10, pts[i - 1][1] + (b[1] - pts[i - 1][1]) * k / 10]) : []);
  return assi.some(a => tutti.filter(p => vicinoA(p, a)).length > tutti.length / 2);
};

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
