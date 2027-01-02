// Sottopassi e cavalcavia nella base nuova: le stesse opere del gioco (data/piani.json, quote dal
// LiDAR) e lo stesso meccanismo (js/piani.js), che sta sopra city.height. Muri e disegno di ogni
// opera si montano quando il suo terreno è caricato, sennò prenderebbero le quote viste da lontano.
import { creaPiani } from './piani.js';

// le città con sottopassi o cavalcavia (data/piani-<città>.json; Cividale non ne ha)
const ALTRE = ['costiera', 'gemona', 'gorizia', 'lignano', 'pordenone', 'talmassons', 'tarvisio', 'tolmezzo', 'trieste'];

// i ponti veri (tools/prova_ponti.mjs): impalcato da una sponda all'altra dove il LiDAR scende sotto
const RILIEVO = ['udine', 'costiera', 'tarvisio', 'gorizia', 'gemona', 'trieste'];      // il terreno è quello del LiDAR
const LETTI = new Map();
export function caricaPonti(citta) {
  const no = new URLSearchParams(location.search).get('ponti') === 'no' || citta === 'cividale';
  if (!LETTI.has(citta)) LETTI.set(citta, no ? Promise.resolve(null) : fetch(`data/ponti-${citta}.json`).then(r => r.ok ? r.json() : null).catch(() => null));
  return LETTI.get(citta);
}

/** Il punto sta su un impalcato: (x, z, dx, dz) con la direzione di una via vale solo per chi lo percorre. */
export function suPonte(ponti) {
  const assi = ponti?.opere.map(o => punti(o.p)) ?? [];
  // in testa ai ponti di una rotonda il rilevato va spianato sotto la via: lì partono gli innesti
  const capi = ponti?.opere.flatMap((o, i) => o.anello ? [assi[i][0], assi[i].at(-1)] : []) ?? [];
  return (x, z, dx, dz) => !(dx === undefined && capi.some(([a, c]) => Math.hypot(x - a, z - c) < 8)) && assi.some(asse => asse.some((b, i) => {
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
        if (dentro) {
          // la via arriva fino alla spalla: senza questo punto finiva all'ultimo vertice prima del ponte
          if (!tagliata && k > 1) pezzo.push([ax + (bx - ax) * (k - 1) / n, az + (bz - az) * (k - 1) / n]);
          tagliata = true; chiudi(); pezzo = [q]; continue;
        }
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
  // gli scavi senza galleria né ponte in OpenStreetMap (tools/scavi_osm.py) non si fanno
  const scavi = new Set((await leggi('prova-scavi.json'))?.[citta]?.map(String));
  dati.opere = dati.opere.filter(o => o.t !== 'sotto' || o.b || !scavi.has(String(o.p.slice(0, 2))));
  // Dove il terreno è quello del LiDAR i rilevati ci sono già: le rampe a misure standard ci si
  // sommavano sopra. Per le strade restano solo gli impalcati veri (data/ponti-<città>.json)
  if (RILIEVO.includes(citta) && ponti?.opere[0]?.q) dati.opere = dati.opere.filter(o => o.t !== 'sopra' || o.b);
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
  // le regole per vie affiancate e scavi valgono dove servono e sono state provate: a Udine aggiungevano salti
  dati.fine = citta === 'costiera';
  dati.rampeNo = (await leggi('prova-rampe.json'))?.[citta] ?? [];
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

// I dati del gioco sanno di poche vie che passano sopra uno scavo: le altre cadevano nella trincea.
// Ogni pezzo di via che passa sopra senza essere quella che ci scende dentro diventa un impalcato
function attraversamenti(dati, vie, inGalleria) {
  const scavi = dati.opere.filter(o => o.t === 'sotto' && !o.b).map(o => {
    const pts = punti(o.p), lungo = [0];
    for (let i = 1; i < pts.length; i++) lungo.push(lungo[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
    return { o, pts, lungo, box: [Math.min(...xs) - 12, Math.min(...zs) - 12, Math.max(...xs) + 12, Math.max(...zs) + 12] };
  });
  // l'opera sotto il punto: distanza dall'asse, se la via le corre lungo e quanto è fonda lì
  const sotto = ({ o, pts, lungo, box }, x, z, ux, uz) => {
    if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) return null;
    let meglio = null;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], dx = pts[i][0] - a[0], dz = pts[i][1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
      if (meglio && d >= meglio.d) continue;
      const s = lungo[i - 1] + t * (lungo[i] - lungo[i - 1]);
      const u = 1 - (s < o.s0 / 10 ? (o.s0 / 10 - s) / (o.L0 / 10) : s > o.s1 / 10 ? (s - o.s1 / 10) / (o.L1 / 10) : 0);
      meglio = { d, lungo: Math.abs(dx * ux + dz * uz) > 0.9 * Math.hypot(dx, dz), fondo: u <= 0 ? 0 : o.h / 10 * (u + u * u * (3 - 2 * u)) / 2 };
    }
    return meglio.d < o.w / 20 + 1 ? meglio : null;
  };
  for (const via of vie) {
    if (via.type > 5 || inGalleria.has(via)) continue;
    const pezzi = new Map();
    let prima = null;
    for (let k = 1; k < via.p.length; k++) {
      const c = via.p[k - 1], d = via.p[k], l = Math.hypot(d[0] - c[0], d[1] - c[1]);
      if (!l) continue;
      const ux = (d[0] - c[0]) / l, uz = (d[1] - c[1]) / l, n = Math.ceil(l / 2);
      for (let j = prima ? 1 : 0; j <= n; j++) {
        const q = [c[0] + ux * l * j / n, c[1] + uz * l * j / n];
        const qui = scavi.map(v => [v, sotto(v, ...q, ux, uz)]).filter(e => e[1]);
        // la via che scende nello scavo corre lungo il suo asse: quella no
        const sopra = qui.some(([, h]) => h.lungo && h.d <= 3) ? [] : qui.filter(([, h]) => h.fondo > 0.6).map(([v]) => v);
        for (const v of scavi) {
          const p = pezzi.get(v);
          if (sopra.includes(v)) {
            if (p) p.at(-1).push(q);
            else pezzi.set(v, [[prima ?? q, q]]);
          } else if (p) {
            p.at(-1).push(q);
            for (const tratto of p) aggiungi(v.o, via.w, tratto);
            pezzi.delete(v);
          }
        }
        prima = q;
      }
    }
    for (const [v, p] of pezzi) for (const tratto of p) aggiungi(v.o, via.w, tratto);
  }
  function aggiungi(o, w, tratto) {
    if (tratto.length < 2) return;
    let px = 0, pz = 0;
    o.x.push([0, Math.round(w * 10), tratto.flatMap(([x, z]) => { const a = Math.round(x * 10), c = Math.round(z * 10), d = [a - px, c - pz]; px = a; pz = c; return d; })]);
  }
}

// Dove una via si stacca da un impalcato ancora in quota (un bivio in cima al cavalcavia o a metà
// rampa) la sua rampa nei dati manca, e lì restava un gradino di metri: scende anche lei, lunga come
// quella dell'opera. Vale solo se il nodo è in comune con la via che sta sull'opera
function diramazioni(dati, vie, escluse) {
  const CEL = 8, nodi = new Map(), chiave = p => `${Math.floor(p[0] / CEL)},${Math.floor(p[1] / CEL)}`;
  for (const via of vie) if (via.type <= 5) via.p.forEach((p, k) => {
    const c = chiave(p);
    if (!nodi.has(c)) nodi.set(c, []);
    nodi.get(c).push({ via, k, p });
  });
  const inComune = p => {
    const out = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
      for (const n of nodi.get(`${Math.floor(p[0] / CEL) + i},${Math.floor(p[1] / CEL) + j}`) ?? []) if (Math.hypot(n.p[0] - p[0], n.p[1] - p[1]) < 0.6) out.push(n);
    return out;
  };
  const opere = dati.opere.filter(o => o.t === 'sopra' && !o.b && !o.q && !o.ponte).map(o => {
    const pts = punti(o.p), lungo = [0];
    for (let i = 1; i < pts.length; i++) lungo.push(lungo[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { o, pts, lungo };
  });
  // il punto più vicino dell'asse dell'opera: distanza, direzione e quanto è alta lì
  const suAsse = ({ o, pts, lungo }, [x, z]) => {
    let meglio = { d: Infinity };
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], dx = pts[i][0] - a[0], dz = pts[i][1] - a[1], l = Math.hypot(dx, dz) || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (l * l))), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
      if (d < meglio.d) meglio = { d, s: lungo[i - 1] + t * (lungo[i] - lungo[i - 1]), ux: dx / l, uz: dz / l };
    }
    const { s } = meglio, s0 = o.s0 / 10, s1 = o.s1 / 10;
    const u = 1 - (s < s0 ? (s0 - s) / (o.L0 / 10) : s > s1 ? (s - s1) / (o.L1 / 10) : 0);
    meglio.alto = u <= 0 ? 0 : o.h / 10 * (u + u * u * (3 - 2 * u)) / 2;
    return meglio;
  };
  // dal nodo, lungo la via in un verso, per tot metri (alla fine si prosegue sulla via più diritta)
  const cammina = (via, k, verso, tot) => {
    const out = [via.p[k]], usate = new Set([via]);
    let fatto = 0;
    while (fatto < tot) {
      let q = via.p[k + verso];
      if (!q) {
        const a = out.at(-2), b = out.at(-1);
        let meglio = null;
        for (const n of inComune(b)) for (const v of [1, -1]) {
          const c = n.via.p[n.k + v];
          if (usate.has(n.via) || !c || !a) continue;
          const dritto = ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]) || 1);
          if (dritto > 0.5 && (!meglio || dritto > meglio.dritto)) meglio = { ...n, v, dritto };
        }
        if (!meglio) break;
        ({ via, k, v: verso } = meglio);
        usate.add(via);
        continue;
      }
      const b = out.at(-1), l = Math.hypot(q[0] - b[0], q[1] - b[1]);
      if (fatto + l > tot) q = [b[0] + (q[0] - b[0]) * (tot - fatto) / l, b[1] + (q[1] - b[1]) * (tot - fatto) / l];
      out.push(q);
      fatto += Math.min(l, tot - fatto);
      k += verso;
    }
    return { pts: out, lungo: fatto };
  };
  const aggiunte = [], fatte = new Set();
  for (const op of opere) {
    for (const via of vie) {
      if (via.type > 5) continue;
      for (let k = 0; k < via.p.length; k++) {
        const p = via.p[k], qui = suAsse(op, p);
        if (qui.d > 3.5 || qui.alto < 1 || escluse.some(([x, z, r]) => Math.hypot(p[0] - x, p[1] - z) < r)) continue;
        // qualcuno, in quel nodo, corre lungo l'impalcato: è la via che ci sta sopra
        const porta = inComune(p).some(n => [1, -1].some(v => {
          const c = n.via.p[n.k + v];
          return c && Math.abs((c[0] - p[0]) * qui.ux + (c[1] - p[1]) * qui.uz) > 0.95 * Math.hypot(c[0] - p[0], c[1] - p[1]) && suAsse(op, c).d < 3.5;
        }));
        if (!porta) continue;
        for (const verso of [1, -1]) {
          const ramo = cammina(via, k, verso, op.o.L1 / 10);
          if (ramo.lungo < 8 * qui.alto / 3) continue;                   // troppo corto per scendere
          const prova = cammina(via, k, verso, Math.min(ramo.lungo, 25)).pts.at(-1);
          if (opere.some(altra => { const h = suAsse(altra, prova); return h.d < altra.o.w / 20 + 1 && h.alto > 0.5; })) continue;
          const nome = `${p[0].toFixed(0)},${p[1].toFixed(0)},${prova[0].toFixed(0)},${prova[1].toFixed(0)}`;
          if (fatte.has(nome)) continue;
          fatte.add(nome);
          let px = 0, pz = 0;
          aggiunte.push({ t: 'sopra', b: 0, n: via.name, w: Math.round(via.w * 10), h: Math.round(qui.alto * 10), s0: 0, s1: 0, L0: 10, L1: Math.round(ramo.lungo * 10),
            p: ramo.pts.flatMap(([x, z]) => { const a = Math.round(x * 10), c = Math.round(z * 10), d = [a - px, c - pz]; px = a; pz = c; return d; }), x: [] });
        }
      }
    }
  }
  dati.opere = [...dati.opere, ...aggiunte];
}

export function montaPiani({ city, dati, tratti, vie, gallerie, scene }) {
  if (dati.fine) attraversamenti(dati, vie, new Set(gallerie));
  diramazioni(dati, vie, dati.rampeNo);
  // sul binario rialzato sale solo il treno: chi è su una via sta al suo terreno
  if (dati.fine) city.suVia = (x, z) => [...tratti.near(x, z, 1)].some(({ s, a, b }) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    return s.type <= 8 && Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < s.w / 2 + 1;
  });
  // (x, z) è sulla carreggiata di una via che non è quella dell'opera, il cui asse dista d da qui
  if (dati.fine) city.altraVia = (x, z, d) => [...tratti.near(x, z, 1)].some(({ s, a, b }) => {
    if (s.type > 3) return false;
    const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    const r = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
    return s.type === 0 && r < s.w / 2 && r + 2.5 < d;
  });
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
