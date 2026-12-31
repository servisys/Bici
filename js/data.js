// Caricamento dei dati di Udine e funzioni geometriche: quota, strade, muri.
import { livella } from './livella.js';
import { setTerrace, cutRoads } from './liberta.js';
import { setSalita } from './salita.js';
import { setStadio, alberiStadio } from './stadio.js';
import { cividaleTerrain, cividaleDeck } from './cividale.js';
import { gemonaTerrain } from './gemona.js';
import { triestePrima } from './trieste.js';
import { gradoPrima } from './grado.js';
import { pontiPrima, acquaSottoPonte } from './ponti.js';
import { monumentiPrima, terrenoFine, spianaStrade } from './monumenti.js';
import colleUdine from './colle-udine.js';
import stadioUdine from './terreno-stadio.js';
import { inSanGiacomo, spegniSanGiacomo } from './sangiacomo.js';
import { ospedaleRise, ospedaleTrack } from './ospedale.js';
import { creaPiani } from './piani.js';
import { allargaVie } from './carreggiate.js';
import { unisciCapi, liberaDagliAlberi, taglia } from './rifiniture.js';
import { infittisci } from './maglia.js';

// parapetto del piazzale del Castello, sul lato che guarda la città a ovest e nord
export const PARAPET = [[7, -140], [-1, -148], [-9, -155], [-15, -163], [-19, -171], [-18, -186], [-16, -195], [-20, -202], [-15, -211], [-11, -219], [-7, -228], [4, -234], [14, -242], [21, -244]];      // ciglio del piazzale nel rilievo
export const nearBelvedere = (x, z) => PARAPET.some((p, i) => i && segmentDistance(x, z, ...PARAPET[i - 1], ...p).d < 34);
// Coordinate in metri: x verso est, z verso sud, origine in Piazza Libertà.

function unpack(a) {
  const out = new Float32Array(a.length);
  let x = 0, z = 0;
  for (let i = 0; i < a.length; i += 2) {
    x += a[i]; z += a[i + 1];
    out[i] = x / 10; out[i + 1] = z / 10;
  }
  return out;
}

class Grid {
  constructor(size) { this.size = size; this.map = new Map(); }
  add(x0, z0, x1, z1, item) {
    const s = this.size;
    for (let i = Math.floor(Math.min(x0, x1) / s); i <= Math.floor(Math.max(x0, x1) / s); i++)
      for (let j = Math.floor(Math.min(z0, z1) / s); j <= Math.floor(Math.max(z0, z1) / s); j++) {
        const k = i * 100000 + j;
        let c = this.map.get(k);
        if (!c) this.map.set(k, c = []);
        c.push(item);
      }
  }
  near(x, z, r) {
    const s = this.size, out = new Set();
    for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i++)
      for (let j = Math.floor((z - r) / s); j <= Math.floor((z + r) / s); j++)
        for (const it of this.map.get(i * 100000 + j) || []) out.add(it);
    return out;
  }
}

export function bbox(pts) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
    z0 = Math.min(z0, pts[i + 1]); z1 = Math.max(z1, pts[i + 1]);
  }
  return [x0, z0, x1, z1];
}

export function segmentDistance(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l)) : 0;
  const x = ax + dx * t, z = az + dz * t;
  return { d: Math.hypot(px - x, pz - z), x, z };
}

function correzioniUdine(city) {
  // Correzioni viste dalle foto: il Monte di Pietà è più basso che nei dati;
  // i tre corpi in mezzo a Piazza Matteotti sono dehors, non edifici.
  // Si saltano senza toglierli, per non cambiare la numerazione.
  city.buildings[15139].h = 16;
  // la roggia di viale Volontari ha il suo modello (js/roggia.js): linee.js la salta
  city.noWater = [[[-47, -1010], [-42, -1125], [-37, -1247], [-37, -1257], [-36, -1300], [-35, -1328], [-32, -1405]]];
  // viale Volontari: i condomini sono alti, nei dati sembrano casette
  city.buildings[16655].h = 26.3; city.buildings[16695].h = 21.6; city.buildings[19760].h = 20; city.buildings[16573].h = 16;
  city.buildings[5890].skip = true;          // ospedale: lo disegna js/ospedale.js
  // Istituto Bearzi: questi li disegna js/bearzi.js
  for (const i of [19131, 19175, 19179, 19180, 19184, 19059, 19061, 19065, 19057, 19063]) city.buildings[i].skip = true;
  city.buildings[15154].skip = true;        // Lippomano: il portico si disegna lungo la salita
  city.buildings[15332].h = 39.5;           // campanile del Duomo
  city.buildings[15126].h = 15.5;           // Crédit Agricole
  city.buildings[15171].h = 15.5;           // lato nord di Piazza San Giacomo
  for (const i of [15114, 15115, 15116]) city.buildings[i].skip = true;
  // largo dei Pecile: la casetta in mezzo alla strada non esiste; il palazzo d'angolo lo disegna js/pecile.js
  city.buildings[15178].skip = true;
  city.buildings[15179].own = true;          // i muri restano, il disegno no
  city.trees = [...city.trees, -261, -117, -262, -125.5, -263.5, -134, -261, -77, -261.3, -68, -261.6, -59];
  // stadio e PalaCarnera: li disegna js/stadio.js, con i suoi muri
  for (const i of [7831, 7862, 7849, 7837, 7863, 7864]) city.buildings[i].skip = true;
  // attorno al palazzetto: pezzi senza misura, sono le sue scale e i contrafforti
  for (const i of [7832, 7833, 7834, 7835, 7836, 7839, 7840, 7841, 7842, 7843, 7844, 7846, 7847, 7848, 7853, 7861]) city.buildings[i].skip = true;
  // Castello: la facciata nord mette i suoi muri (il portico è aperto); la torretta ha il suo modello
  city.buildings[15234].ownWalls = true;
  city.buildings[15222].skip = true;
  // niente alberi davanti all'affaccio del Castello
  city.trees = city.trees.filter((v, i, a) => !nearBelvedere(a[i - i % 2], a[i - i % 2 + 1]));
  // niente alberi sopra il chiosco di Piazza I Maggio
  city.trees = city.trees.filter((v, i, a) => Math.hypot(a[i - i % 2] - 219, a[i - i % 2 + 1] + 374) > 13);
}

// i luoghi fuori Udine che hanno un data/piani-<luogo>.json
const CON_PIANI = ['costiera', 'gemona', 'gorizia', 'lignano', 'pordenone', 'talmassons', 'tarvisio', 'tolmezzo', 'trieste'];

// La quota dei binari come la disegna la carta del Friuli (data/binari.json): la città porta i suoi
// alla stessa altezza, così il treno passa da una all'altra senza gradini. Metri sopra T.base.
// Aggiunge anche alla città i tratti della rete che nei suoi dati mancano (i raccordi sopra le
// interruzioni): i binari sono continui anche dentro.
async function quoteBinari(city, T) {
  const celle = new Map(), PASSO = 25;
  // dove la città ha già un binario, per caselle
  const suoi = new Map(), casella = (u, v) => `${Math.floor(u / PASSO)},${Math.floor(v / PASSO)}`;
  for (const { pts: p } of city.rails)
    for (let i = 0; i + 3 < p.length; i += 2)
      for (let t = 0, d = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); t <= d; t += 3) {
        const u = p[i] + (p[i + 2] - p[i]) * t / (d || 1), v = p[i + 1] + (p[i + 3] - p[i + 1]) * t / (d || 1), k = casella(u, v);
        if (!suoi.has(k)) suoi.set(k, []);
        suoi.get(k).push([u, v]);
      }
  // oltre il confine comunale non si aggiunge niente: nella mappa unica lì disegna già la carta
  const dentro = (u, v) => city.boundary.some(a => {
    let si = false;
    for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2)
      if ((a[i + 1] > v) !== (a[j + 1] > v) && u < a[i] + (a[j] - a[i]) * (v - a[i + 1]) / (a[j + 1] - a[i + 1])) si = !si;
    return si;
  });
  const coperto = (u, v) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
      if (suoi.get(casella(u + i * PASSO, v + j * PASSO))?.some(([a, b]) => Math.hypot(a - u, b - v) < 8)) return true;
    return false;
  };
  try {
    const { rails } = await (await fetch('data/binari.json')).json();
    const kx = 111320 * Math.cos(46.0631 * Math.PI / 180);
    const x1 = T.x0 + T.nx * T.cell, z1 = T.z0 + T.nz * T.cell;
    for (const [segni, punti, quote] of rails) {
      let prima = null, manca = [];
      const chiudi = () => {
        if (manca.length > 1) {
          const p = manca.flat(), xs = manca.map(q => q[0]), zs = manca.map(q => q[1]);
          city.rails.push({ flags: 2, pts: p, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] });
        }
        manca = [];
      };
      for (let i = 0, x = 0, z = 0, y = 0; i < punti.length; i += 2) {
        x += punti[i]; z += punti[i + 1]; y += quote[i / 2];
        const [u, v] = [(13.23545 + x / 10 / kx - city.origin[0]) * 111320 * Math.cos(city.origin[1] * Math.PI / 180), (city.origin[1] - 46.0631 + z / 10 / 111132) * 111132];
        if (u < T.x0 || u > x1 || v < T.z0 || v > z1) { prima = null; chiudi(); continue; }
        const mu = prima && (prima[0] + u) / 2, mv = prima && (prima[1] + v) / 2;
        if (prima && !(segni & 8) && !coperto(mu, mv) && dentro(mu, mv)) {
          if (!manca.length) manca.push(prima);
          manca.push([u, v]);
        } else chiudi();
        prima = [u, v];
        const k = `${Math.floor(u / PASSO)},${Math.floor(v / PASSO)}`;
        if (!celle.has(k)) celle.set(k, []);
        celle.get(k).push([u, v, y / 10 - T.base]);
      }
      chiudi();
    }
  } catch (e) { console.warn(e); }                    // senza: ogni città calcola il suo profilo
  // la media dei punti vicini, pesata sulla distanza; lontano dalla rete, niente
  return (x, z) => {
    const a = Math.floor(x / PASSO), b = Math.floor(z / PASSO);
    let somma = 0, peso = 0;
    for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++)
      for (const [u, v, y] of celle.get(`${i},${j}`) || []) {
        const w = Math.max(0, 1 - Math.hypot(u - x, v - z) / 30);
        somma += y * w; peso += w;
      }
    return peso ? somma / peso : undefined;
  };
}

// i luoghi con le strade misurate (data/strade-<luogo>.json)
// i luoghi col profilo LiDAR di tutte le strade (data/profili/, tools/misure_strade.py)
const CON_PROFILI = ['udine', 'tarvisio', 'lauzacco', 'trieste', 'costiera', 'gorizia', 'gemona', 'cividale', 'grado', 'aquileia', 'lignano'];

// Le quote misurate delle vie, senza quelle sopra sottopassi e cavalcavia: lì il terreno lo dà già data/piani
async function profiliStrade(url, luogo, T, raw, piani) {
  const misurati = CON_PROFILI.includes(luogo)
    ? await fetch(new URL(`profili/${luogo}.json`, new URL(url, location.href))).then(r => r.ok ? r.json() : null).catch(() => null) : null;
  const opere = (piani?.opere ?? []).filter(o => !o.b).map(o => ({ p: unpack(o.p), mezza: o.w / 20 + 6 }));
  const libero = ([x, z]) => opere.every(({ p, mezza }) => {
    for (let i = 0; i + 3 < p.length; i += 2) if (segmentDistance(x / 10, z / 10, p[i], p[i + 1], p[i + 2], p[i + 3]).d < mezza) return false;
    return true;
  });
  const scarto = misurati ? Math.round((misurati.base - T.base) * 10) : 0;
  return [...(raw.profili ?? []), ...(misurati?.punti ?? []).filter(libero).map(([x, z, y]) => [x, z, y + scarto])];
}

const CON_STRADE = ['udine', 'trieste', 'costiera', 'gorizia', 'pordenone', 'aquileia', 'cividale'];

export async function loadCity(url, luogo = 'udine') {
  // le correzioni fatte a mano valgono solo per Udine: stanno in quelle coordinate
  const udine = luogo === 'udine';
  if (!udine) spegniSanGiacomo();
  // avvio.js ha già cominciato a scaricarli, e conta i byte per la percentuale
  const json = async u => {
    if (window.avvio) return window.avvio.dati(u);
    const r = await fetch(u);
    if (!r.ok) throw new Error(`Impossibile caricare ${u} (${r.status})`);
    return r.json();
  };
  const raw = await json(url);
  // rogge e binari con ponti, tratti coperti e catenaria (tools/build_linee.py)
  const linee = await fetch(new URL(udine ? 'linee.json' : `linee-${luogo}.json`, new URL(url, location.href))).then(r => r.ok ? r.json() : null);
  const T = raw.terrain;
  // sottopassi e cavalcavia (tools/build_piani.py), con i tratti in galleria che a raw mancano
  const fp = udine ? 'piani.json' : CON_PIANI.includes(luogo) && `piani-${luogo}.json`;
  const piani = fp ? await fetch(new URL(fp, new URL(url, location.href))).then(r => r.ok ? r.json() : null) : null;
  for (const [type, w, nome, pts] of piani?.strade ?? []) {
    let n = raw.names.indexOf(nome);
    if (n < 0) n = raw.names.push(nome) - 1;
    raw.roads.push([type, w, n, 0, pts]);
  }

  const city = {
    origin: raw.origin,
    names: raw.names,
    buildings: raw.buildings.map(([h, kind, ...rings]) => {
      const r = rings.map(unpack);
      return { h: h / 10, kind, rings: r, box: bbox(r[0]) };
    }),
    landmarks: new Map(Object.entries(raw.landmarks || {}).map(([i, n]) => [+i, n])),
    roads: raw.roads.map(([type, w, name, bridge, pts]) => {
      const p = unpack(pts);
      return { type, w: w / 10, name, bridge, pts: p, box: bbox(p) };
    }),
    rails: (linee?.rails ?? raw.rails.map(a => [0, a])).map(([flags, a]) => { const p = unpack(a); return { flags, pts: p, box: bbox(p) }; }),
    waterways: (linee?.water ?? raw.waterways).map(([w, a]) => { const p = unpack(a); return { w: w / 10, pts: p, box: bbox(p) }; }),
    areas: [],
    trees: unpack(raw.trees),
    boundary: raw.boundary.map(unpack),
    luogo,
    terrain: T,
  };
  if (udine) correzioniUdine(city);
  // a est di Grado il riquadro finisce a 13,42 e di là c'è il mare: niente vie che ci entrano
  if (luogo === 'grado') taglia(city.roads, (13.4199 - city.origin[0]) * 111320 * Math.cos(city.origin[1] * Math.PI / 180));
  const piatta = T.h;
  const profili = await profiliStrade(url, luogo, T, raw, piani);
  T.h = livella(T, city.roads, city.rails, await quoteBinari(city, T), profili);
  if (luogo === 'grado') acquaSottoPonte(T, piatta);
  // i laghi in piano, poco sotto le vie che li costeggiano (data.laghi: quota in dm e nodi del terreno)
  for (const l of raw.laghi ?? []) for (const k of l.n) T.h[k] = l.q - 8;     // il fondo sta sotto il pelo dell'acqua
  for (const [kind, list] of Object.entries(raw.areas))
    for (const rings of list) {
      const r = rings.map(unpack);
      city.areas.push({ kind, rings: r, box: bbox(r[0]) });
    }
  // dove il mare incontra i versanti: la riva va netta (js/maglia.js la segue a 3 m)
  if (luogo === 'costiera' || luogo === 'trieste') mareInPiano(city);
  // il pelo dell'acqua dei laghi è piano: js/linee.js non lo appoggia al terreno
  const acque = city.areas.filter(a => a.kind === 'water');
  for (const l of raw.laghi ?? []) acque[l.a].livello = l.q / 10;
  // il prato del piazzale del Castello: attorno ha il vialetto in ghiaia e il bordo in mattoni
  if (udine) city.prato_castello = city.areas.find(a => a.kind === 'green' && Math.abs(a.box[0] + 13) < 2 && Math.abs(a.box[1] + 224) < 2)?.rings[0];
  city.ground = (x, z) => {
    const gx = Math.max(0, Math.min(T.nx - 1.001, (x - T.x0) / T.cell));
    const gz = Math.max(0, Math.min(T.nz - 1.001, (z - T.z0) / T.cell));
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * T.nx + i;
    // Stessa triangolazione usata per disegnare il terreno
    const a = T.h[k], b = T.h[k + 1], c = T.h[k + T.nx], d = T.h[k + T.nx + 1];
    const v = fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz
                           : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
    return v / 10;
  };
  // la collinetta di Piazza I Maggio, troppo piccola per il modello del terreno
  city.mound = { x: 145, z: -352, r: 0, h: 0 };      // a Udine ora è nel rilievo fitto del colle
  city.height = (x, z) => {
    const m = city.mound, d = Math.hypot(x - m.x, z - m.z);
    return city.ground(x, z) + (d < m.r ? m.h * Math.cos(d / m.r * Math.PI / 2) ** 2 : 0);
  };
  if (udine) {
    // rilievo fitto del colle del Castello; lo scavo di cantiere a nord di Piazza I Maggio va spianato
    // il vialetto ai piedi del colle, lato Piazza I Maggio, pendeva di traverso: in piano, solo lui
    const vialetto = city.roads.filter(r => r.type === 3 && r.pts.some((v, i) => !(i % 2) && i + 3 < r.pts.length && segmentDistance(31, -357, v, r.pts[i + 1], r.pts[i + 2], r.pts[i + 3]).d < 1.5));
    terrenoFine(city, spianaStrade({ roads: vialetto }, { ...colleUdine, q: colleUdine.q.map(q => q < -5 ? -3.9 : q) }));
    setTerrace(city);                          // Piazza Libertà rialzata
    setSalita(city);                           // la salita al Castello in piano di traverso
    setStadio(city, stadioUdine);              // stadio: terreno dal rilievo, campo in piano
    alberiStadio(city);                        // filari nei parcheggi
    // davanti alle vetrine di Spazio35 niente alberi
    city.trees = city.trees.filter((v, i, a) => Math.hypot(a[i - i % 2] - 238.6, a[i - i % 2 + 1] - 689.0) > 5);
    city.buildings[14894].own = true;              // lo disegna js/spazio35.js
    cutRoads(city, inSanGiacomo, [-176, -36, -115, 25]);     // e Piazza San Giacomo
  } else {
    if (luogo === 'cividale') cividaleTerrain(city);        // la forra del Natisone
    if (luogo === 'gemona') gemonaTerrain(city);            // l'altura del castello
    if (luogo === 'trieste') triestePrima(city);
    if (luogo === 'grado') gradoPrima(city);
    monumentiPrima(city);
    pontiPrima(city);                         // le strade sull'acqua salgono su ponti e argini
    city.slope0 = city.ground;
  }
  // il colore vero dei muri dove lo si è potuto ricavare dalle foto, e per le altre case del centro
  // quello di una vicina misurata (tools/colori/). ?colori=no rimette i colori di prima
  if (udine && new URLSearchParams(globalThis.location?.search ?? '').get('colori') !== 'no') {
    const c = await fetch(new URL('colori-udine.json', new URL(url, location.href))).then(r => r.ok ? r.json() : null).catch(() => null);
    for (const [i, v] of Object.entries(c?.vicini ?? {})) city.buildings[i].colore = v;
    for (const [i, v] of Object.entries(c?.misurati ?? {})) Object.assign(city.buildings[i], { colore: v, misurato: true });
  }
  // le case che invadono le vie si tirano indietro; quelle con una foto vera sul muro restano dove sono
  const fermi = new Set();
  if (udine)
    for (const u of ['facciate.json', 'mapillary.json'])
      for (const e of await fetch(new URL(u, new URL(url, location.href))).then(r => r.ok ? r.json() : []).catch(() => [])) fermi.add(e.edificio);
  // le misure vere delle vie (tools/build_strade.py, dal database topografico della Regione)
  let spinte = [];
  if (CON_STRADE.includes(luogo)) {
    const vere = await fetch(new URL(`strade-${luogo}.json`, new URL(url, location.href))).then(r => r.ok ? r.json() : null).catch(() => null);
    if (vere) {
      for (const [i, w] of Object.entries(vere.larghezze)) { city.roads[i].w = w / 10; city.roads[i].misurata = true; }
      city.reali = vere.aree.map(([tipo, ...anelli]) => { const r = anelli.map(unpack); return { tipo, rings: r, box: bbox(r[0]) }; });
      spinte = vere.spinte;
    }
  }
  allargaVie(city, fermi, spinte);
  unisciCapi(city.roads);
  liberaDagliAlberi(city);
  city.altitude = (x, z) => city.height(x, z) + T.base;
  city.roofBase = (x, z) => {                 // quota del terreno senza terrapieni
    const y = city.height(x, z);
    return Math.min(y, Math.max(city.slope0(x, z), y - 14));
  };
  city.terrain = T;
  // il piano alto e le rampe dell'ospedale
  const level = city.height;
  if (udine) city.height = (x, z) => level(x, z) + ospedaleRise(x, z, city.upper);
  if (luogo === 'cividale') cividaleDeck(city);
  if (piani) city.piani = creaPiani(city, piani);
  infittisci(city, profili);                    // maglia fitta sotto le strade dei versanti
  city.track = udine ? ride => { ospedaleTrack(city, ride); city.quota = ride.y; } : piani ? ride => { city.quota = ride.y; } : () => {};

  const walls = new Grid(20);
  for (const b of city.buildings.filter(b => !b.skip && !b.ownWalls))
    for (const r of b.rings)
      for (let i = 0; i < r.length; i += 2) {
        const j = (i + 2) % r.length;
        const s = [r[i], r[i + 1], r[j], r[j + 1]];
        s.casa = b;                 // di quale casa: quelle disegnate a parte (own) si misurano
        walls.add(...s, s);
      }
  const streets = new Grid(40);
  for (const road of city.roads) {
    const p = road.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const s = { a: [p[i], p[i + 1], p[i + 2], p[i + 3]], road };
      streets.add(...s.a, s);
    }
  }
  if (udine) {
    // Porta Manin: nei dati nessuna strada attraversa la torre, ma si passa sotto.
    // Un tratto solo per i varchi (senza nome, non è tra le strade disegnate).
    const arco = [199.99, -114.51, 213.4, -120.3];
    streets.add(...arco, { a: arco, road: { type: 3, w: 4.4, name: 0 } });
    for (const [ax, az] of [[201.19, -112.99], [199.47, -116.97]]) {       // spalle dell'arco
      const s = [ax, az, ax + 9.64, az - 4.16];
      walls.add(...s, s);
    }
  }
  city.piani?.muri(walls, streets);
  city.walls = walls;
  // dove ci sono due piani, valgono solo i muri di quello su cui si sta
  walls.near = (x, z, r) => {
    const out = Grid.prototype.near.call(walls, x, z, r);
    const q = city.quota;
    for (const it of out) {
      if (it.level !== undefined && it.level !== (city.upper ? 1 : 0)) out.delete(it);
      else if (it.quota && !(q >= it.quota[0] && q <= it.quota[1])) out.delete(it);
    }
    return out;
  };

  // Dove una strada attraversa un muro c'è un passaggio (porta, portico, androne):
  // restituisce i tratti aperti del muro a-b, come frazioni della sua lunghezza
  city.openings = (ax, az, bx, bz) => {
    const wx = bx - ax, wz = bz - az, len = Math.hypot(wx, wz);
    if (len < 0.3) return [];
    const found = [];
    for (const s of streets.near((ax + bx) / 2, (az + bz) / 2, len / 2 + 1)) {
      if (s.road.type === 6) continue;            // le scalinate no
      const [cx, cz, dx, dz] = s.a, rx = dx - cx, rz = dz - cz;
      const den = wx * rz - wz * rx;
      if (Math.abs(den) < 1e-6) continue;
      const t = ((cx - ax) * rz - (cz - az) * rx) / den, u = ((cx - ax) * wz - (cz - az) * wx) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      // chi sfiora il muro non lo attraversa: niente feritoie (vialetti e ciclabili solo quasi di fronte)
      const angolo = Math.abs(den) / (len * Math.hypot(rx, rz));
      if (angolo < (s.road.type >= 5 ? 0.7 : 0.35)) continue;
      const sin = Math.max(0.5, angolo);
      const half = Math.max(1.1, Math.min(3, s.road.w / 2)) / sin / len;
      found.push([Math.max(0, t - half), Math.min(1, t + half)]);
    }
    found.sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const f of found)
      // fra due varchi non resta una lamella di muro: sotto i 60 cm si apre tutto
      if (out.length && (f[0] - out[out.length - 1][1]) * len < 0.6) out[out.length - 1][1] = Math.max(out[out.length - 1][1], f[1]);
      else out.push(f);
    // e nemmeno un dente di pochi centimetri in cima o in fondo
    if (out.length && out[0][0] * len < 0.25) out[0][0] = 0;
    if (out.length && (1 - out[out.length - 1][1]) * len < 0.25) out[out.length - 1][1] = 1;
    return out;
  };
  city.inOpening = (wall, x, z) => {
    if (!wall.solid && city.inPortico?.(x, z)) return true;      // sotto i portici si passa
    // un muro di casa non chiude la mezzeria di una strada: nei dati qualche angolo sporge sulla carreggiata
    if (wall.casa && [...streets.near(x, z, 1.6)].some(s => s.road.type <= 3 && segmentDistance(x, z, ...s.a).d < 1.6)) return true;
    wall.open ||= city.openings(...wall);
    if (!wall.open.length) return false;
    const [ax, az, bx, bz] = wall;
    const t = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2);
    return wall.open.some(([a, b]) => t > a && t < b);
  };

  // Strada più vicina a un punto, entro "max" metri
  city.nearestRoad = (x, z, max = 30, filter) => {
    let best = null;
    for (const s of streets.near(x, z, max)) {
      if (filter && !filter(s.road)) continue;
      const q = segmentDistance(x, z, ...s.a);
      if (q.d <= max && (!best || q.d < best.d))
        best = { ...q, road: s.road, heading: Math.atan2(s.a[2] - s.a[0], s.a[3] - s.a[1]) };
    }
    return best;
  };

  // Vero se il punto è sulla carreggiata (così si passa sotto porte e portici)
  city.onRoad = (x, z) => {
    for (const s of streets.near(x, z, 8))
      if (segmentDistance(x, z, ...s.a).d < s.road.w / 2) return s.road;
    return null;
  };

  city.fromLonLat = (lon, lat) => [
    (lon - raw.origin[0]) * 111320 * Math.cos(raw.origin[1] * Math.PI / 180),
    (raw.origin[1] - lat) * 111132,
  ];
  return city;
}

// Il modello di quota (25 m) alza il terreno anche sotto il mare vicino alla riva, e l'acqua pareva
// risalire il versante. Al largo i nodi vanno a quota mare; sulla linea di costa ci pensa
// js/maglia.js, con city.riva.
function mareInPiano(city) {
  const T = city.terrain, mare = -T.base, piano = Math.round(mare * 10);
  const acque = city.areas.filter(a => a.kind === 'water');
  // contano anche i buchi (moli e isolotti): dentro un numero dispari di anelli si è in acqua.
  // I lati stanno in fasce di 25 m: il mare ha migliaia di vertici e la prova si fa di continuo
  const fasce = acque.map(a => {
    const righe = new Map();
    for (const r of a.rings)
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
        for (let f = Math.floor(Math.min(r[i + 1], r[j + 1]) / 25); f <= Math.floor(Math.max(r[i + 1], r[j + 1]) / 25); f++) {
          if (!righe.has(f)) righe.set(f, []);
          righe.get(f).push(r[i], r[i + 1], r[j], r[j + 1]);
        }
    return righe;
  });
  const bagnato = (x, z) => acque.some((a, n) => {
    if (x <= a.box[0] || x >= a.box[2] || z <= a.box[1] || z >= a.box[3]) return false;
    const l = fasce[n].get(Math.floor(z / 25)) ?? [];
    let dentro = false;
    for (let i = 0; i < l.length; i += 4)
      if ((l[i + 1] > z) !== (l[i + 3] > z) && x < (l[i + 2] - l[i]) * (z - l[i + 1]) / (l[i + 3] - l[i + 1]) + l[i]) dentro = !dentro;
    return dentro;
  });
  // i nodi accanto a una via restano: la strada in riva non deve scendere
  const vie = new Set();
  for (const r of city.roads)
    for (let n = 0; n + 3 < r.pts.length; n += 2) {
      const [ax, az, bx, bz] = r.pts.slice(n, n + 4), passi = Math.ceil(Math.hypot(bx - ax, bz - az) / 8) || 1;
      for (let t = 0; t <= passi; t++) {
        const gx = (ax + (bx - ax) * t / passi - T.x0) / T.cell, gz = (az + (bz - az) * t / passi - T.z0) / T.cell;
        for (const i of [Math.floor(gx), Math.ceil(gx)]) for (const j of [Math.floor(gz), Math.ceil(gz)]) vie.add(j * T.nx + i);
      }
    }
  for (const b of city.buildings ?? [])                     // e quelli sotto le case
    for (let i = Math.floor((b.box[0] - T.x0) / T.cell); i <= Math.ceil((b.box[2] - T.x0) / T.cell); i++)
      for (let j = Math.floor((b.box[1] - T.z0) / T.cell); j <= Math.ceil((b.box[3] - T.z0) / T.cell); j++) vie.add(j * T.nx + i);
  for (let j = 0, k = 0; j < T.nz; j++)
    for (let i = 0; i < T.nx; i++, k++) {
      if (T.h[k] <= piano) continue;
      const x = T.x0 + i * T.cell, z = T.z0 + j * T.cell;
      if (bagnato(x, z) && (!vie.has(k) || [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => bagnato(x + a * 22, z + b * 22)))) T.h[k] = piano;
    }
  city.riva = { mare, bagnato, acque };
}
