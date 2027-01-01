// Cividale e Gemona nella prova: i monumenti e il terreno speciale sono i modelli del gioco
// (js/cividale.js, js/gemona.js), al loro posto nei dati. Stessa forma di js/prova-monumenti.js, quella
// che js/prova-osm.js si aspetta
import { caricaPonti, suPonte } from './prova-piani.js';
import * as THREE from '../vendor/three.module.min.js';
import { loadCity, segmentDistance } from './data.js';
import { cividale } from './cividale.js';
import { gemona } from './gemona.js';
import { monumenti } from './monumenti.js';
import { makeTextures } from './textures.js';
import { Mesh } from './geom.js';

export const dentro = (r, x, z) => {                  // contorno [x0, z0, x1, z1, ...]
  let si = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
    if ((r[i + 1] > z) !== (r[j + 1] > z) && x < r[i] + (z - r[i + 1]) / (r[j + 1] - r[i + 1]) * (r[j] - r[i])) si = !si;
  return si;
};

// raccolta di muri con la stessa forma di quella del gioco
export function raccolta(cella = 20) {
  const m = new Map(), tutti = new Set();
  const giro = (x0, z0, x1, z1, fai) => {
    for (let i = Math.floor(x0 / cella); i <= Math.floor(x1 / cella); i++)
      for (let j = Math.floor(z0 / cella); j <= Math.floor(z1 / cella); j++) fai(i * 100000 + j);
  };
  return {
    tutti,
    add(x0, z0, x1, z1, v) {
      tutti.add(v);
      giro(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), k => m.has(k) ? m.get(k).push(v) : m.set(k, [v]));
    },
    near(x, z, r) {
      const out = new Set();
      giro(x - r, z - r, x + r, z + r, k => m.get(k)?.forEach(v => out.add(v)));
      return out;
    },
  };
}

// gli edifici che js/cividale.js disegna da sé: Duomo, campanile, Pretorio, Municipio, casa del ponte
const PROPRI = [1920, 1919, 1922, 1903, 1909];

// i materiali di World (js/world.js) che servono ai modelli, e il gruppo da mettere in scena
export const disegnatore = (nome, fai) => async scena => {
  const textures = await makeTextures();
  const metrico = map => {
    const material = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide });
    const metres = map.userData.metres;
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
  const mats = {
    plain: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    brick: metrico(textures.brick), stone: metrico(textures.stone), tiles: metrico(textures.tiles),
  };
  const M = Object.fromEntries(Object.keys(mats).map(k => [k, new Mesh()])), gruppo = new THREE.Group();
  gruppo.name = nome;
  fai(M)(gruppo);
  for (const [k, m] of Object.entries(M)) if (!m.empty) gruppo.add(m.build(mats[k]));
  scena.add(gruppo);
  return true;
};

// la regola delle altre case vale anche per i modelli: chi sta sulla carreggiata si ritira al bordo. Si
// spostano solo i vertici della sagoma finiti sulla via, verso l'interno della casa
async function fuoriCarreggiata(G, case_) {
  const dati = await (await fetch('data/prova-cividale/indice.json')).json();
  const tratti = dati.roads.filter(v => v[0] <= 3).flatMap(([, w, , p]) =>
    Array.from({ length: p.length / 2 - 1 }, (_, i) => ({ a: [p[i * 2] / 10, p[i * 2 + 1] / 10], b: [p[i * 2 + 2] / 10, p[i * 2 + 3] / 10], mezza: w / 20 + 0.3 })));
  const entro = (x, z) => tratti.some(t => segmentDistance(x, z, ...t.a, ...t.b).d < t.mezza);
  for (const i of case_) {
    const r = G.buildings[i].rings[0], n = r.length / 2;
    let cx = 0, cz = 0;
    for (let k = 0; k < r.length; k += 2) { cx += r[k] / n; cz += r[k + 1] / n; }
    for (let k = 0; k < r.length; k += 2) {
      const x = r[k], z = r[k + 1], l = Math.hypot(cx - x, cz - z);
      let d = 0;
      while (d < Math.min(6, l - 1) && entro(x + (cx - x) / l * d, z + (cz - z) / l * d)) d += 0.25;
      if (d) { r[k] = x + (cx - x) / l * d; r[k + 1] = z + (cz - z) / l * d; }
    }
  }
}

export async function preparaCividale() {
  if (new URLSearchParams(location.search).get('monumenti') === 'no') return null;
  const G = await loadCity('data/cividale.json', 'cividale');     // qui la forra è già scavata
  const { box, edges, wet } = G.gorge;
  const muri = raccolta();
  G.walls = muri;                                                 // solo quelli dei modelli
  await fuoriCarreggiata(G, PROPRI);
  const impronte = PROPRI.map(i => G.buildings[i].rings[0]);
  const nelRiquadro = (x, z) => x > box.x0 && x < box.x1 && z > box.z0 && z < box.z1;
  const riva = (x, z, entro) => wet(x, z) || edges.some(e => segmentDistance(x, z, ...e.s).d < entro);
  const suImpronta = (x, z) => impronte.some(r => dentro(r, x, z));

  const costruisci = disegnatore('cividale', M => gruppo => cividale(G, M, gruppo));

  return {
    attivi: new Set(), pesi: {}, gradini: [], costruisci,
    intorno: () => ({ tassello: () => null, monumenti: () => {} }),
    // il suolo con la forra, e il ciglio alla quota delle rive. Attorno al fiume le strade non lo spianano:
    // il loro profilo LiDAR sul ponte è quello dell'acqua (l'impalcato non è nel rilievo) e le tirava giù
    vicino: (x, z, r = 0) => nelRiquadro(x, z) && riva(x, z, 30 + r),
    sempre: (x, z) => nelRiquadro(x, z),
    terreno: (x, z, y) => nelRiquadro(x, z) ? G.ground(x, z) : y,
    // quanto il suolo resta quello grezzo (1 = tutto): pieno entro 55 m dal fiume, poi passa piano alle vie
    // spianate in 30 m (a taglio netto restava un gradino di 3 m in Corso Paolino d'Aquileia)
    crudo: (x, z) => {
      if (!nelRiquadro(x, z)) return 0;
      if (wet(x, z)) return 1;
      let d = Infinity;
      for (const e of edges) d = Math.min(d, segmentDistance(x, z, ...e.s).d);
      return Math.max(0, Math.min(1, (85 - d) / 30));
    },
    // il terreno visto da lontano è a maglie larghe: vicino al fiume va sotto, o coprirebbe la forra
    fondo: (x, z, y) => nelRiquadro(x, z) && riva(x, z, 50) ? -32 : y,
    piano: (x, z) => nelRiquadro(x, z) && Math.abs(G.height(x, z) - G.ground(x, z)) > 0.05 ? G.height(x, z) : undefined,
    alza: (x, z) => nelRiquadro(x, z) ? Math.max(0, G.height(x, z) - G.ground(x, z)) : 0,      // l'impalcato del ponte
    occupato: (x, z) => suImpronta(x, z) || nelRiquadro(x, z) && riva(x, z, 1),
    coperto(anello) {
      const n = anello.length, cx = anello.reduce((s, p) => s + p[0], 0) / n, cz = anello.reduce((s, p) => s + p[1], 0) / n;
      return [[cx, cz], ...anello.map(([x, z]) => [(x + cx) / 2, (z + cz) / 2])].filter(p => suImpronta(...p)).length > n * 0.35
        || impronte.some(r => { let s = 0, t = 0; for (let i = 0; i < r.length; i += 2) { s += r[i]; t += r[i + 1]; } return dentro(anello.flat(), s / r.length * 2, t / r.length * 2); });
    },
    muri: {
      strade() {},
      near: (x, z, r) => muri.near(x, z, r),
      passa: w => muri.tutti.has(w) ? false : null,
    },
  };
}

// Gemona: l'altura del castello col rilievo fine, Duomo, campanile, castello, bosco e rocce
const PROPRI_GEMONA = [2174, 2175, 2594, 2593];
export async function preparaGemona() {
  if (new URLSearchParams(location.search).get('monumenti') === 'no') return null;
  const G = await loadCity('data/gemona.json', 'gemona');
  const muri = raccolta();
  G.walls = muri;
  const impronte = PROPRI_GEMONA.map(i => G.buildings[i].rings[0]);
  const F = G.fine;
  const nelRiquadro = (x, z) => x > F.x0 && x < F.x1 && z > F.z0 && z < F.z1;
  const suImpronta = (x, z) => impronte.some(r => dentro(r, x, z));
  return {
    attivi: new Set(), pesi: {}, gradini: [], costruisci: disegnatore('gemona', M => gruppo => gemona(G, M, gruppo)),
    intorno: () => ({ tassello: () => null, monumenti: () => {} }),
    // rilievo fine del gioco; le vie si spianano poi sui profili LiDAR, come altrove
    vicino: (x, z) => nelRiquadro(x, z), sempre: nelRiquadro, crudo: () => false,
    terreno: (x, z, y) => nelRiquadro(x, z) ? G.ground(x, z) : y,
    alza: () => 0,
    occupato: (x, z) => suImpronta(x, z) || Math.hypot(x - 65, z - 99) < 57,      // sul colle gli alberi li mette il modello
    coperto: anello => {
      const n = anello.length, cx = anello.reduce((s, p) => s + p[0], 0) / n, cz = anello.reduce((s, p) => s + p[1], 0) / n;
      return suImpronta(cx, cz) || anello.filter(([x, z]) => suImpronta((x + cx) / 2, (z + cz) / 2)).length > n * 0.35;
    },
    muri: { strade() {}, near: (x, z, r) => muri.near(x, z, r), passa: w => muri.tutti.has(w) ? false : null },
  };
}

// Le altre città: i modelli del gioco (js/monumenti.js) al loro posto, sul terreno della base nuova.
// Le sagome che il gioco non disegna da sé (b.skip) qui non diventano case qualunque; i pontili di
// Lignano fanno da impalcato
export async function preparaGioco(nome) {
  if (new URLSearchParams(location.search).get('monumenti') === 'no') return null;
  const G = await loadCity(`data/${nome}.json`, nome);
  const sulPonte = suPonte(await caricaPonti(nome));
  const muri = raccolta();
  G.walls = muri;
  const impronte = G.buildings.filter(b => b.skip).map(b => b.rings[0]);
  const suImpronta = (x, z) => impronte.some(r => dentro(r, x, z));
  const nelRiquadro = (x, z) => (G.fitte ?? []).some(F => x > F.x0 && x < F.x1 && z > F.z0 && z < F.z1);
  const impalcato = (x, z) => {
    if (!G.sottoPontili || sulPonte(x, z)) return undefined;      // sui ponti veri comanda js/prova-piani.js
    // sottopassi e cavalcavia del gioco no: nella prova li monta js/prova-piani.js
    if (G.piani?.trova(x, z, 1)) return undefined;
    const y = G.height(x, z);
    return Math.abs(y - G.sottoPontili(x, z)) > 0.01 ? y : undefined;
  };
  return {
    attivi: new Set(), pesi: {}, gradini: [], costruisci: disegnatore(nome, M => gruppo => monumenti(G, M, gruppo)),
    intorno: () => ({ tassello: () => null, monumenti: () => {} }),
    // dove il gioco ha un rilievo fitto (i colli dei castelli) vale quello, strade già spianate
    vicino: nelRiquadro, sempre: nelRiquadro, crudo: () => false, terreno: (x, z, y) => nelRiquadro(x, z) ? G.ground(x, z) : y,
    piano: impalcato, impalcato: (x, z) => impalcato(x, z) !== undefined, alza: () => 0,
    prati: nome === 'gorizia' ? G.areas.filter(a => a.kind === 'green' && a.box[0] === 306).map(a => [a.rings[0].map(v => v * 10)]) : [],      // il prato del Castello
    occupato: (x, z) => suImpronta(x, z) || impalcato(x, z) !== undefined,
    coperto: anello => {
      const n = anello.length, cx = anello.reduce((s, p) => s + p[0], 0) / n, cz = anello.reduce((s, p) => s + p[1], 0) / n;
      return suImpronta(cx, cz) || anello.filter(([x, z]) => suImpronta((x + cx) / 2, (z + cz) / 2)).length > n * 0.35;
    },
    muri: { strade() {}, near: (x, z, r) => muri.near(x, z, r), passa: w => muri.tutti.has(w) ? false : null },
  };
}
