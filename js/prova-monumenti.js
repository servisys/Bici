// I monumenti fatti a mano del gioco, riportati nella prova (prova-osm.html). Non si copia niente:
// si chiamano gli stessi modelli, sulla stessa città del gioco, e si tengono agganciati per
// posizione: dove ne arriva uno, la sagoma automatica di OpenStreetMap/Overture si toglie.
// ?monumenti=no li spegne; ?monumenti=liberta,castello accende solo quei gruppi (per misurare il peso).
import * as THREE from '../vendor/three.module.min.js';
import { loadCity, segmentDistance, bbox } from './data.js';
import { World } from './world.js';
import { ortoRoof } from './orto.js';
import { Lines } from './linee.js';
import { roggia } from './roggia.js';
import { pecile } from './pecile.js';
import { spazio35 } from './spazio35.js';
import { ospedale } from './ospedale.js';
import { bearzi } from './bearzi.js';
import { stadio } from './stadio.js';
import { makeTextures } from './textures.js';
import { Mesh } from './geom.js';
import { landmarkOf, piazza } from './landmarks.js';
import { planPortici, photoPortici } from './portici.js';
import { loggiaSanGiovanni, inLoggia } from './sangiovanni.js';
import { addChiosco } from './chiosco.js';
import { weather, contactMaterial } from './patina.js';
import { MERCATOVECCHIO, altezza } from './mercatovecchio.js';
import { SHAPE as TERRAPIENO } from './liberta.js';
import { inSanGiacomo, giacomoRise } from './sangiacomo.js';
import { pianoScalone, disegnaScalone } from './prova-scalone.js';
import { misuraIngombri } from './ingombri.js';
import { misuraSolidi } from './prova-solidi.js';
import { sanGiacomoFronte, bollaniFronte, duomoFronte } from './prova-fronti.js';

export const NOMI = {
  liberta: 'Piazza Libertà', castello: 'Castello e salita', giacomo: 'Piazza Matteotti', manin: 'Porta e via Manin',
  grazie: 'Grazie', duomo: 'Duomo', mercato: 'Mercatovecchio', altri: 'Piazza I Maggio e altri',
};

// di quale gruppo è un edificio del gioco (numero nei dati, usato solo dentro i dati del gioco)
const GRUPPI = {
  liberta: [15128, 15145, 15146, 15124, 15125],
  castello: [15234, 15214, 15213, 15235, 15144],
  giacomo: [15118, 15120, 15136, 15137, 15171],
  manin: [15312, 15147, 15330],
  grazie: [16184, 16226],
  duomo: [15077, 15332],
  mercato: [15139, 15186],
};
// e dei pezzi che non sono edifici (gradini, colonne, statue, muri): dal punto in cui stanno
function gruppoDelPunto(x, z) {
  if (Math.hypot(x + 145, z + 5) < 60) return 'giacomo';
  if (z < -400) return 'grazie';
  if (x > 95 && z < -225) return 'altri';
  if (x > 95 && z > -10 && z < 120) return 'duomo';
  if (x > -45 && x < 70 && z > -75 && z < 15) return 'liberta';
  return 'castello';
}

// le zone dove il terreno del gioco ha forme sue (terrapieno, salita, colle, sagrato)
const ZONE = [
  { gruppi: ['liberta', 'castello'], box: [-60, -390, 200, 20] },
  { gruppi: ['giacomo'], box: [-200, -50, -90, 40] },
  { gruppi: ['grazie'], box: [200, -480, 300, -400] },
];
const SFUMA = 14;

// I monumenti sparsi per la città: le sagome del gioco che sostituiscono (come in js/data.js) e quanto
// terreno attorno deve essere caricato prima di disegnarli
const SPARSI = [
  { nome: 'pecile', case: [15179, 15178], largo: 60, fai: (c, M) => pecile(c, M) },
  { nome: 'spazio35', case: [14894], largo: 60, fai: (c, M, g) => spazio35(c, g) },
  { nome: 'ospedale', case: [5890], largo: 120, fai: (c, M, g) => ospedale(c, M, g) },
  { nome: 'bearzi', case: [19131, 19175, 19179, 19180, 19184, 19059, 19061, 19065, 19057, 19063], largo: 150, fai: (c, M, g) => bearzi(c, M, g) },
  { nome: 'stadio', case: [7831, 7862, 7849, 7837, 7863, 7864], largo: 220, fai: (c, M, g) => stadio(c, g) },
];

const dentro = (a, x, z) => {
  let si = false;
  for (let i = 0, j = a.length - 1; i < a.length; j = i++)
    if ((a[i][1] > z) !== (a[j][1] > z) && x < a[i][0] + (z - a[i][1]) / (a[j][1] - a[i][1]) * (a[j][0] - a[i][0])) si = !si;
  return si;
};

// raccolta di muri con la stessa forma di quella del gioco
function raccolta(cella = 20) {
  const m = new Map();
  return {
    map: m,
    add(x0, z0, x1, z1, v) {
      for (let i = Math.floor(Math.min(x0, x1) / cella); i <= Math.floor(Math.max(x0, x1) / cella); i++)
        for (let j = Math.floor(Math.min(z0, z1) / cella); j <= Math.floor(Math.max(z0, z1) / cella); j++) {
          const k = i * 100000 + j;
          if (!m.has(k)) m.set(k, []);
          m.get(k).push(v);
        }
    },
    near(x, z, r) {
      const out = new Set();
      for (let i = Math.floor((x - r) / cella); i <= Math.floor((x + r) / cella); i++)
        for (let j = Math.floor((z - r) / cella); j <= Math.floor((z + r) / cella); j++)
          for (const v of m.get(i * 100000 + j) || []) out.add(v);
      return out;
    },
  };
}

// A destra della fontana di piazza Libertà, dietro la loggia, dal vero è in piano: il rilievo del
// colle lì lascia una gobba di un metro. Il suolo scende diritto dal muro del terrapieno (0,5 m, dove
// il muro finisce) alla quota misurata pochi metri più a sud
function pianoDietroLoggia(G) {
  const suolo = G.ground, piedi = G.height, limita = f => (x, z) => {
    const y = f(x, z);
    if (x < 59 || x > 80 || z < -52 || z > -12 || dentro(TERRAPIENO, x, z) || inLoggia(x, z)) return y;
    const piano = Math.max(suolo(x, -12), 0.5 - Math.max(0, x - 63) * 0.1);
    return y - Math.max(0, y - piano) * Math.min(1, (z + 52) / 8, (80 - x) / 4);   // a nord e a est si raccorda
  };
  G.ground = limita(suolo); G.height = limita(piedi);
}

// I portici confermati da chi conosce le vie: via Mercatovecchio tutta, sui due lati, e i tratti di
// data/prova-portici-vie.json. Altrove il portico c'è solo dove lo mostra una foto
const conPortico = (tratti, via, casa, z) => /Mercatovecchio/.test(via) || !!tratti[via]?.case.includes(casa) && z < tratti[via].finoAz;

export async function preparaMonumenti(raggio, orto) {
  const chiesti = new URLSearchParams(location.search).get('monumenti');
  if (chiesti === 'no') return null;
  const attivi = new Set(chiesti ? chiesti.split(',').filter(g => NOMI[g]) : Object.keys(NOMI));
  const G = await loadCity('data/udine.json', 'udine');
  G.prova = true;          // ritocchi ai monumenti che per ora valgono solo qui (il gioco resta com'è)
  // colonne, statue, fontane, panchine, lampioni: dove li mettono i dati (tools/prova_oggetti.py)
  G.oggetti = await fetch('data/prova-oggetti.json').then(r => r.json());
  pianoDietroLoggia(G);
  const scalone = attivi.has('castello') ? pianoScalone(G) : null;
  const foto = [];
  for (const u of ['data/facciate.json', 'data/mapillary.json'])
    foto.push(...await fetch(u).then(r => r.ok ? r.json() : []).catch(() => []));
  const conFoto = new Set(foto.map(e => e.edificio));
  // case che nei dati stanno sulla carreggiata misurata: il vertice che la invade arretra, così il
  // fronte resta una linea dritta sola, senza spigoli, e il portico è quello di tutta la via
  for (const [i, { da, a }] of Object.entries(await fetch('data/prova-portici.json').then(r => r.json()))) {
    const r = Array.from(G.buildings[i].rings[0]);
    let k = 0;
    for (let v = 2; v < r.length; v += 2) if (Math.hypot(r[v] - da[0], r[v + 1] - da[1]) < Math.hypot(r[k] - da[0], r[k + 1] - da[1])) k = v;
    [r[k], r[k + 1]] = a;
    G.buildings[i].rings[0] = r;
    G.buildings[i].box = bbox(r);
  }
  const tratti = await fetch('data/prova-portici-vie.json').then(r => r.json());
  // dove un portico finisce a metà di un lato, il contorno prende un punto in più
  for (const { taglio } of Object.values(tratti)) {
    const b = G.buildings[taglio.casa], r = Array.from(b.rings[0]), [x, z] = taglio.punto;
    let meglio = 0, vicino = Infinity;
    for (let k = 0; k < r.length; k += 2) {
      const d = segmentDistance(x, z, r[k], r[k + 1], r[(k + 2) % r.length], r[(k + 3) % r.length]).d;
      if (d < vicino) { vicino = d; meglio = k; }
    }
    r.splice(meglio + 2, 0, x, z);
    b.rings[0] = r;
  }
  // le foto servono solo per i modelli: da ognuna il colore del muro e il tipo di finestre
  const tinte = await fetch('data/prova-facciate.json').then(r => r.json());
  const fronti = foto.flatMap(e => {
    const muro = tinte[e.file.split('/').pop().replace(/\.\w+$/, '')];
    return muro ? [{ ...e, muro }] : [];
  });

  // Mercatovecchio: le case con la foto del portico avevano solo i pilastri (il muro sopra veniva dalla
  // foto, che qui non si attacca) e restavano dei vuoti: ora hanno lo stesso portico ad archi della via.
  // Della foto restano i colori (fronti)
  for (let i = foto.length - 1; i >= 0; i--)
    if ((MERCATOVECCHIO[foto[i].edificio] || foto[i].edificio === 15139) && foto[i].portico?.luci && !foto[i].portico.base) foto.splice(i, 1);

  // una casa con un lato sulla via dei portici si disegna come quelle a mano: il portico è continuo
  const suVia = b => (b.kind === 0 || b.kind === 2) && b.h >= 5.5 && Math.hypot(b.rings[0][0], b.rings[0][1]) <= 700
    && b.rings[0].some((_, k, r) => {
      if (k % 2) return false;
      const ax = r[k], az = r[k + 1], bx = r[(k + 2) % r.length], bz = r[(k + 3) % r.length];
      const via = Math.hypot(bx - ax, bz - az) > 4 && G.nearestRoad((ax + bx) / 2, (az + bz) / 2, 15, s => s.type <= 4 && s.name > 0);
      return !!via && conPortico(tratti, G.names[via.road.name], b.i, (az + bz) / 2);
    });

  // gli edifici del gioco da disegnare, ognuno nel suo gruppo
  const miei = [];
  G.buildings.forEach((b, i) => {
    b.i = i;
    if (G.landmarks.get(i) === 'Casa della Contadinanza') G.redHouse = b;
    if (b.skip || b.own) return;
    const cx = (b.box[0] + b.box[2]) / 2, cz = (b.box[1] + b.box[3]) / 2;
    if (Math.hypot(cx, cz) > raggio - 30) return;
    b.style = MERCATOVECCHIO[i];
    if (b.style) b.h = altezza(b.style);
    if (i === 15144) b.h = 16.5;
    b.landmark = landmarkOf(b, G.landmarks.get(i));
    const gruppo = Object.keys(GRUPPI).find(g => GRUPPI[g].includes(i))
      ?? (b.style || !b.landmark && suVia(b) ? 'mercato' : b.landmark || conFoto.has(i) ? 'altri' : null);
    if (gruppo && attivi.has(gruppo)) {
      const anello = [];
      for (let k = 0; k < b.rings[0].length; k += 2) anello.push([b.rings[0][k], b.rings[0][k + 1]]);
      miei.push({ b, gruppo, anello });
    }
  });

  const pieno = (x, z) => miei.some(m => x >= m.b.box[0] && x <= m.b.box[2] && z >= m.b.box[1] && z <= m.b.box[3] && dentro(m.anello, x, z));
  const sulPiano = (x, z) => attivi.has('liberta') && dentro(TERRAPIENO, x, z) || attivi.has('giacomo') && inSanGiacomo(x, z);

  // le case del gioco che non sono monumenti: servono a capire cosa c'è sotto una sagoma automatica
  const anelloDi = b => Array.from({ length: b.rings[0].length / 2 }, (_, k) => [b.rings[0][2 * k], b.rings[0][2 * k + 1]]);
  const tutte = raccolta();
  for (const b of G.buildings) if (!b.skip) tutte.add(b.box[0], b.box[1], b.box[2], b.box[3], b);

  // quanta parte del contorno sta dentro "sotto(x, z)"
  function quota(anello, sotto) {
    const xs = anello.map(p => p[0]), zs = anello.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const passo = Math.max(0.7, Math.min(x1 - x0, z1 - z0) / 8);
    let tutti = 0, n = 0;
    for (let x = x0 + passo / 2; x < x1; x += passo)
      for (let z = z0 + passo / 2; z < z1; z += passo)
        if (dentro(anello, x, z)) { tutti++; if (sotto(x, z)) n++; }
    return tutti ? n / tutti : 0;
  }
  const inZona = (x, z) => ZONE.some(({ gruppi, box: [x0, z0, x1, z1] }) => gruppi.some(g => attivi.has(g)) && x > x0 && x < x1 && z > z0 && z < z1);
  const casaDelGioco = (x, z) => [...tutte.near(x, z, 1)].some(b => dentro(anelloDi(b), x, z));

  const sparsi = SPARSI.map(s => {
    const anelli = s.case.map(i => anelloDi(G.buildings[i])), tutti = anelli.flat();
    const xs = tutti.map(p => p[0]), zs = tutti.map(p => p[1]);
    return { ...s, anelli, x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 };
  });

  // La sagoma automatica va tolta se sta per più di un terzo sotto un monumento, o se contiene
  // quasi tutto un monumento. Nelle zone fatte a mano va tolta anche quella che il gioco non ha
  // (l'Arco Bollani, per esempio, lì è un arco e non una casa)
  const tolte = [];
  function coperto(anello) {
    const via = quota(anello, (x, z) => pieno(x, z) || sulPiano(x, z)) > 0.35
      || miei.some(m => quota(m.anello, (x, z) => dentro(anello, x, z)) > 0.6)
      || sparsi.some(s => s.anelli.some(a => quota(anello, (x, z) => dentro(a, x, z)) > 0.35 || quota(a, (x, z) => dentro(anello, x, z)) > 0.6))
      || inZona(...anello[0]) && quota(anello, casaDelGioco) < 0.25;
    if (via) tolte.push(anello);
    return via;
  }

  // Il terreno da disegnare, nelle zone fatte a mano: il suolo del gioco, cioè quello che sta SOTTO
  // terrapieni e logge. Sui bordi si raccorda con quello della prova
  function peso(x, z) {
    let p = 0;
    for (const { gruppi, box: [x0, z0, x1, z1] } of ZONE) {
      if (!gruppi.some(g => attivi.has(g))) continue;
      const fuori = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
      p = Math.max(p, 1 - fuori / SFUMA);
    }
    return p;
  }
  const terreno = (x, z, y) => { const p = peso(x, z); return p > 0 ? y + (G.ground(x, z) - y) * p : y; };
  // quanto si sta più in alto di quel suolo: ripiani che il gioco disegna a parte (il terrapieno di
  // piazza Libertà, le logge, piazza Matteotti). Vale per camminarci, non per il prato
  const alza = (x, z) => {
    const p = peso(x, z);   // si sfuma come il suolo: niente scalino al bordo della zona
    return p > 0 ? p * (Math.max(0, G.height(x, z) - G.ground(x, z)) + (attivi.has('giacomo') ? giacomoRise(x, z) : 0)) : 0;
  };

  // ---- il selciato dei monumenti è fatto a quadretti: dove finisce restavano i denti di sega sul
  // suolo della prova. Si ricalcola il contorno, diritto, e si ridisegna seguendo il terreno
  function rifila(mesh) {
    const chiave = (x, z) => `${Math.round(x * 20)},${Math.round(z * 20)}`, punti = new Map(), lati = new Map();
    const resto = new Mesh();
    let quanti = 0;
    for (let v = 0; v < mesh.p.length / 3; v += 3) {
      const T = [0, 1, 2].map(i => [mesh.p[(v + i) * 3], mesh.p[(v + i) * 3 + 1], mesh.p[(v + i) * 3 + 2]]);
      // i ripiani rialzati restano come sono
      if (T.some(([x, y, z]) => y - G.height(x, z) > 0.2)) {
        for (let i = v * 3; i < v * 3 + 9; i++) { resto.p.push(mesh.p[i]); resto.c.push(mesh.c[i]); }
        for (let i = v * 2; i < v * 2 + 6; i++) resto.uv.push(mesh.uv[i]);
        continue;
      }
      quanti++;
      const k = T.map(([x, , z]) => { const c = chiave(x, z); punti.set(c, [x, z]); return c; });
      for (let i = 0; i < 3; i++) {
        const a = k[i], b = k[(i + 1) % 3], l = a < b ? `${a}|${b}` : `${b}|${a}`;
        lati.set(l, lati.has(l) ? null : [a, b]);
      }
    }
    if (!quanti) return mesh;
    const dopo = new Map([...lati.values()].filter(Boolean));
    const giri = [];
    while (dopo.size) {
      let a = dopo.keys().next().value;
      const giro = [];
      while (dopo.has(a)) { giro.push(punti.get(a)); const b = dopo.get(a); dopo.delete(a); a = b; }
      if (giro.length > 8) giri.push(giro);
    }
    const semplice = (a, tolleranza) => {
      if (a.length < 3) return a;
      const [p, q] = [a[0], a[a.length - 1]], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1;
      let piu = 0, dove = 0;
      for (let i = 1; i < a.length - 1; i++) {
        const d = Math.abs((a[i][0] - p[0]) * dz - (a[i][1] - p[1]) * dx) / l;
        if (d > piu) { piu = d; dove = i; }
      }
      return piu <= tolleranza ? [p, q] : [...semplice(a.slice(0, dove + 1), tolleranza).slice(0, -1), ...semplice(a.slice(dove), tolleranza)];
    };
    const su = (x, z) => [x, G.height(x, z) + 0.06, z];
    const triangolo = (a, b, c) => {
      const m = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2];
      if (Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1]), Math.hypot(a[0] - c[0], a[1] - c[1])) > 1.6) {
        const ab = m(a, b), bc = m(b, c), ca = m(c, a);
        for (const t of [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]) triangolo(...t);
        return;
      }
      const alto = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0;
      for (const [x, z] of alto ? [a, b, c] : [a, c, b]) { resto.p.push(...su(x, z)); resto.c.push(1, 1, 1); resto.uv.push(0, 0); }
    };
    for (const giro of giri) {
      // il giro chiuso si spezza nei due punti più lontani, e ogni metà si raddrizza
      let lontano = 0;
      giro.forEach((p, i) => { if (Math.hypot(p[0] - giro[0][0], p[1] - giro[0][1]) > Math.hypot(giro[lontano][0] - giro[0][0], giro[lontano][1] - giro[0][1])) lontano = i; });
      const bordo = [...semplice(giro.slice(0, lontano + 1), 2.4).slice(0, -1), ...semplice([...giro.slice(lontano), giro[0]], 2.4).slice(0, -1)];
      for (const t of THREE.ShapeUtils.triangulateShape(bordo.map(p => new THREE.Vector2(...p)), [])) triangolo(...t.map(i => bordo[i]));
    }
    return resto;
  }

  // ---- il disegno, dopo che la prova ha preparato il suo suolo
  const muri = raccolta(), solidi = raccolta(4), gradini = [], pesi = {};
  let disegnati, mats;
  async function costruisci(scena, vie) {
    const textures = await makeTextures();
    // gli stessi materiali di World (js/world.js)
    const metrico = material => {
      const metres = material.map.userData.metres;
      if (!metres) return material;
      material.onBeforeCompile = shader => {
        shader.uniforms.metres = { value: metres };
        shader.vertexShader = 'uniform float metres;\n' + shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
          {
            float flatness = length(normal.xz);
            if (flatness < 0.05) vMapUv = position.xz / metres;
            else vMapUv = vec2(dot(position.xz, vec2(normal.z, -normal.x)) / flatness, position.y / flatness) / metres;
          }`);
      };
      material.customProgramCacheKey = () => 'metric';
      return material;
    };
    const mat = (map, extra) => new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, ...extra });
    mats = {
      ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => [`f${n}`, mat(textures.facades[n])])),
      shop: mat(textures.shop), door: mat(textures.door), portico: mat(textures.portico), work: mat(textures.work),
      plaster: metrico(mat(textures.plaster)), lawn: mat(textures.lawn, { color: '#b9c49a' }), brick: metrico(mat(textures.brick)),
      palace: mat(textures.palace), stripes: mat(textures.stripes),
      stone: metrico(mat(textures.stone)), tiles: metrico(mat(textures.tiles)),
      plain: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      piazza: metrico(mat(textures.piazza, { polygonOffset: true, polygonOffsetFactor: -2 })),
      flat: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      shade: contactMaterial(),
    };
    if (orto) for (const k of ['tiles', 'flat']) ortoRoof(mats[k], orto);     // i tetti, come nel gioco
    for (const k of ['f0', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'plaster', 'shop', 'door']) weather(mats[k]);
    const finestre = [...textures.night.map((t, i) => [`f${i}`, t]), ['shop', textures.nightShop], ['door', textures.nightDoor]]
      .map(([k, t]) => Object.assign(mats[k], { emissiveMap: t }));

    // La città del gioco tiene muri per tutte le case: qui servono solo quelli dei monumenti
    G.walls = muri;
    G.alti = [];
    G.sheets = [];
    G.stairs = gradini;
    planPortici(G, foto, b => !!b.landmark || b.own, (via, casa, z) => conPortico(tratti, via, casa, z));
    // le case del gioco rimaste senza la loro sagoma automatica si disegnano anche loro, sennò resta un buco
    const giaMie = new Set(miei.map(m => m.b));
    for (const anello of tolte) {
      const xs = anello.map(p => p[0]), zs = anello.map(p => p[1]);
      const x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2;
      const raggio = Math.max(Math.max(...xs) - x, Math.max(...zs) - z);
      for (const b of tutte.near(x, z, raggio)) {
        if (giaMie.has(b) || b.own || quota(anelloDi(b), (u, v) => dentro(anello, u, v)) < 0.5) continue;
        const vicino = gruppoDelPunto(x, z);
        const gruppo = attivi.has(vicino) ? vicino : [...attivi][0];
        giaMie.add(b);
        miei.push({ b, gruppo, anello: anelloDi(b) });
      }
    }

    // un mondo senza tasselli: dà accesso a come World disegna case e monumenti
    const mondo = Object.assign(Object.create(World.prototype), {
      city: G, scene: null, mats, textures, photos: [], facciate: null, tetti: null, conFoto: new Set(), fronti,
      openPhotos: foto.filter(e => e.portico?.luci?.length), fissi: [], interi: [], index: new Map(),
    });

    const gruppi = {};
    for (const g of attivi) { gruppi[g] = new THREE.Group(); gruppi[g].name = g; scena.add(gruppi[g]); }

    // i muri delle case disegnate, come fa il gioco
    for (const { b } of miei) {
      if (b.ownWalls) continue;
      for (const r of b.rings)
        for (let i = 0; i < r.length; i += 2) {
          const j = (i + 2) % r.length, s = [r[i], r[i + 1], r[j], r[j + 1]];
          s.casa = b;
          muri.add(...s, s);
        }
    }

    // le spalle dell'arco di Porta Manin, come in loadCity
    if (attivi.has('manin'))
      for (const [ax, az] of [[201.19, -112.99], [199.47, -116.97]]) {
        const s = [ax, az, ax + 9.64, az - 4.16];
        muri.add(...s, s);
      }

    // i pezzi di piazza (gradini, colonne, statue, fontane): si costruiscono tutti insieme e poi
    // si dividono per gruppo secondo dove stanno i triangoli
    const tutti = Object.fromEntries(Object.keys(mats).map(k => [k, new Mesh()]));
    piazza(G, tutti);
    const extra = {};
    for (const g of attivi) extra[g] = Object.fromEntries(Object.keys(mats).map(k => [k, new Mesh()]));
    for (const [k, m] of Object.entries(tutti))
      for (let v = 0; v < m.p.length / 3; v += 3) {
        const x = (m.p[v * 3] + m.p[v * 3 + 3] + m.p[v * 3 + 6]) / 3, z = (m.p[v * 3 + 2] + m.p[v * 3 + 5] + m.p[v * 3 + 8]) / 3;
        const e = extra[gruppoDelPunto(x, z)]?.[k];
        if (!e) continue;
        for (let i = v * 3; i < v * 3 + 9; i++) { e.p.push(m.p[i]); e.c.push(m.c[i]); }
        for (let i = v * 2; i < v * 2 + 6; i++) e.uv.push(m.uv[i]);
      }
    for (const g of attivi) extra[g].piazza = rifila(extra[g].piazza);
    if (scalone) disegnaScalone(scalone, extra.castello, G);
    const veli = [...G.sheets];
    G.sheets.length = 0;

    const loggia = foto.find(e => e.portico?.base && e.edificio === 15146);
    for (const g of attivi) {
      const gruppo = gruppi[g], suoi = miei.filter(m => m.gruppo === g).map(m => m.b);
      const indici = new Set(suoi.map(b => b.i));
      const sueFoto = foto.filter(e => e !== loggia && (indici.has(e.edificio) || e.edificio < 0 && gruppoDelPunto(...e.p) === g));
      mondo.addBuildings(suoi, gruppo, M => {
        for (const [k, m] of Object.entries(extra[g]))
          for (const c of ['p', 'c', 'uv']) for (const v of m[c]) M[k][c].push(v);
        photoPortici(G, sueFoto, M, gruppo, true);
        const fronte = (nome, disegna, gruppi) => {
          const e = foto.find(f => f.file.endsWith(`/${nome}.webp`));
          if (e && gruppi.includes(g)) disegna(G, M, e);
        };
        fronte('sangiacomo-chiesa', sanGiacomoFronte, ['giacomo']);
        fronte('duomo', duomoFronte, ['duomo']);
        fronte('arco-bollani', bollaniFronte, [gruppoDelPunto(22, -80)]);
        if (g === 'liberta' && loggia) loggiaSanGiovanni(G, loggia, M, gruppo, true);
      });
      for (const s of G.sheets) s.add(gruppo);
      G.sheets.length = 0;
      if (g === 'altri') addChiosco(G, gruppo);
    }
    // i soffitti in colore pieno (Loggia del Lionello) creati da piazza()
    for (const s of veli) if (gruppi.liberta) s.add(gruppi.liberta);

    for (const g of attivi) {
      let disegni = 0, triangoli = 0;
      gruppi[g].traverse(o => {
        if (!o.isMesh) return;
        disegni++;
        triangoli += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
      });
      pesi[g] = { disegni, triangoli: Math.round(triangoli), edifici: miei.filter(m => m.gruppo === g).length };
    }
    disegnati = scena;
    return { finestre };
  }

  // Come nel gioco (js/ingombri.js): le pedate di gradinate, scaloni e rampe si leggono da quello
  // che è disegnato, sennò a piedi si resta sul suolo sotto e si attraversano i gradini
  function ingombri(suolo) {
    const gruppi = Object.keys(pesi).map(g => disegnati.getObjectByName(g)).filter(Boolean);
    const radice = {
      matrixWorld: new THREE.Matrix4(),
      updateMatrixWorld: () => gruppi.forEach(g => g.updateMatrixWorld(true)),
      traverseVisible: f => gruppi.forEach(g => g.traverseVisible(f)),
    };
    // anche i muri dei monumenti si misurano: dove non c'è disegnato niente si passa
    const citta = { walls: muri };
    misuraIngombri(citta, radice, suolo);
    // e quello che è disegnato all'altezza del corpo ferma, anche senza un muro del gioco
    misuraSolidi(gruppi, w => solidi.add(...w, w));
    return citta.ingombri;
  }

  // ---- urti: i muri dei monumenti seguono le regole dei varchi del gioco
  const mio = new WeakSet();
  let suStrada = () => false;
  // I varchi si calcolano subito (chi guida l'auto li legge da qui): quelli del gioco e, nei muri
  // di casa, anche dove passa una via della prova, che non sempre sta dove il gioco ha la sua
  function apri(w) {
    if (w.open) return;
    w.open = G.openings(...w);
    if (!w.casa) return;
    const [ax, az, bx, bz] = w, n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4);
    let da = null;
    for (let k = 0; k <= n + 1; k++) {
      const t = k / n, su = k <= n && suStrada(ax + (bx - ax) * t, az + (bz - az) * t);
      if (su && da === null) da = t;
      else if (!su && da !== null) { w.open.push([da - 0.5 / n, (k - 1) / n + 0.5 / n]); da = null; }
    }
  }
  const muriGioco = {
    strade(f) { suStrada = f; },
    near(x, z, r) {
      const out = muri.near(x, z, r);
      for (const w of out) { mio.add(w); apri(w); }
      for (const w of solidi.near(x, z, r)) { mio.add(w); w.open = []; out.add(w); }
      return out;
    },
    passa: (w, x, z) => mio.has(w) ? G.inOpening(w, x, z) || !!w.casa && suStrada(x, z) : null,
  };

  // Rogge e binari di tutto il Comune come li fa il gioco (js/linee.js, dati di OpenStreetMap): acqua
  // tra le sponde, ponticelli, rotaie, a tasselli sulle strade e sul suolo della prova. E i monumenti
  // sparsi, ognuno disegnato la prima volta che il suo terreno è caricato
  function intorno(strade, altezza, lato, scena) {
    const vie = strade.map(s => { const pts = s.p.flat(); return { type: s.type, w: s.w, name: s.name, pts, box: bbox(pts) }; });
    const citta = Object.assign(Object.create(G), { roads: vie, walls: muri, height: altezza, ground: altezza, stairs: gradini });
    const linee = new Lines(citta, lato, null);
    const disegna = (nome, fai) => {
      const M = Object.fromEntries(Object.keys(mats).map(k => [k, new Mesh()])), gruppo = new THREE.Group();
      gruppo.name = nome;
      fai(citta, M, gruppo);
      for (const [k, m] of Object.entries(M)) if (!m.empty) gruppo.add(m.build(mats[k]));
      scena.add(gruppo);
    };
    // la roggia di viale Volontari ha il suo modello, col mulino (js/roggia.js)
    const attesa = [...sparsi, { nome: 'roggia', x: -37, z: -1210, largo: 200, fai: (c, M, g) => roggia(c, M, g) }];
    return {
      citta,                                  // le sbarre dei passaggi a livello guardano citta.treno
      tassello: nome => linee.build(nome.replace('_', ','))?.group,
      // da chiamare quando si monta un tassello; caricato(x, z) dice se lì il suolo è quello vero
      monumenti(caricato) {
        for (let k = attesa.length - 1; k >= 0; k--) {
          const s = attesa[k];
          if (![-1, 0, 1].every(u => [-1, 0, 1].every(v => caricato(s.x + u * s.largo, s.z + v * s.largo)))) continue;
          attesa.splice(k, 1);
          try { disegna(s.nome, s.fai); } catch (e) { console.warn('monumenti', s.nome, e); }
        }
      },
    };
  }

  return {
    intorno, attivi, pesi, terreno, alza, coperto, costruisci, ingombri, muri: muriGioco, gradini, oggetti: G.oggetti, rails: G.rails,
    portici: () => ({ zone: G.porticos ?? [], alti: G.alti ?? [], case: G.buildings }),
    vicino: (x, z, r) => [[0, 0], [-r, -r], [r, -r], [-r, r], [r, r]].some(([u, v]) => peso(x + u, z + v) > 0),
    occupato: (x, z) => pieno(x, z) || sulPiano(x, z) || !!G.sentiero?.(x, z),
  };
}
