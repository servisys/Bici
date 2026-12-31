import { sceltaMezzo } from './scelta.js';
import { LEGGERA, IPHONE, cambiaLeggera } from './leggera.js';
import { NUOVI, cambiaPersonaggi } from './personaggi.js';
import { joypad } from './joypad.js';
import { VELOCITA } from './velocita.js';
import { creaGiro, TAPPE } from './giro.js';
import { caricaBinari } from './binari.js';
import { Cabina, letture } from './cabina.js';
import { sguardo } from './sguardo.js';
// La carta del Friuli percorribile: stessi mezzi della città, su tutta la
// regione in scala vera, con un disegno semplificato.
import { segnalino } from './segnalino.js';
import { scegliCartelli } from './cartelli.js';
import { ARRIVO, DISPONIBILE, profondita, passa, inPartenza, scopri, stato, riprendi, verso, IN_ANTICIPO, attesa, prepara, lascia, riscalda, controllaTele } from './passaggio.js';
import { condivisione, sigla } from './condividi.js';
import { creaNavigatore } from './navigatore.js';
import { cittaUnica, unicaPermessa } from './unica.js';
import { modalita } from './modalita.js';
import { creaVivo } from './vivo/gioco.js';
import * as THREE from '../vendor/three.module.min.js';
import { loadRegione, tileGeometry, groundMaterial, tagli } from './regione.js';
import { segmentDistance } from './data.js';
import { spegniSanGiacomo } from './sangiacomo.js';
import { riflessi, luceRiflessi } from './officina.js';
import { contatto, senzaContatto } from './contatto.js';
import { Bike } from './bike.js';
import { Walker, Car, Plane, Helicopter } from './mezzi.js';
import { Frecce } from './frecce.js';
import { Babbo } from './lambretta.js';
import { Corriera, Treno } from './grossi.js';
import { Barca, cartaBagnata } from './barche.js';
import { Libero } from './libero.js';
import { Navicella } from './navicella.js';
import { APP, NON_IN_APP } from './app.js';
import { Moto } from './moto.js';
import { acrobazie } from './salti.js';
import { Cockpit } from './cockpit.js';
import { makeSky, HORIZON } from './sky.js';
import * as grafica from './grafica.js';
import { creaFilm } from './film.js';
import { creaSuoni } from './suoni.js';
import * as aria from './aria.js';
import { creaOmbre } from './ombre.js';
import { creaFluido } from './fluido.js';
import { creaFps } from './fps.js';
import { FACCIATE } from './facciate.js';
import { TETTI } from './tetti.js';
import { atmosfera } from './meteo.js';
import { LUOGHI, STAZIONI, APPRODI, partenze, alfabetico } from './luogo.js';
import { tratteggia } from './confine.js';
import { hash, rgb, Mesh } from './geom.js';

const TILE = 64;                 // celle per riquadro (12,8 km)
const BUCKET = 100;              // griglia di ricerca delle strade, metri
const ROADS = [                  // autostrada, principale, secondaria, locale
  { w: 14, color: rgb('#55585e'), line: rgb('#f2f2f2') },
  { w: 9, color: rgb('#616369'), line: rgb('#f2f2f2') },
  { w: 8, color: rgb('#6b6c70'), line: rgb('#e8e8e8') },
  { w: 6, color: rgb('#83817b'), line: null },
];
const LIFT = 0.7;                // la strada sta un po' sopra il prato
const TOWNS = ['udine', 'lauzacco', 'talmassons', 'lignano', 'cividale', 'gemona', 'grado', 'trieste', 'costiera', 'pordenone', 'gorizia', 'tolmezzo', 'tarvisio', 'palmanova', 'aquileia'];
const EXTRA = [['San Daniele', 13.0107, 46.1585], ['Lignano', 13.1440, 45.6900]];
const $ = id => document.getElementById(id);

function unpack(a) {
  const out = new Float32Array(a.length);
  for (let i = 0, x = 0, z = 0; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; out[i] = x / 10; out[i + 1] = z / 10; }
  return out;
}

async function start() {
  spegniSanGiacomo();
  const R = await loadRegione();
  // Le città stanno dentro la carta (js/unica.js): ci si arriva senza cambiare pagina. Con ?unica=no,
  // o se l'ultima volta il telefono è caduto proprio lì, si torna al passaggio a pagine separate
  const UNICA = unicaPermessa() ? [...TOWNS] : null;
  if (UNICA && matchMedia('(pointer: coarse)').matches && R.map.image.width > 2048) {
    const intera = R.map.image, meta = Object.assign(document.createElement('canvas'), { width: intera.width >> 1, height: intera.height >> 1 });
    meta.getContext('2d').drawImage(intera, 0, 0, meta.width, meta.height);
    R.map.dispose();
    R.map.image = meta;
    R.map.needsUpdate = true;
    if (intera instanceof HTMLCanvasElement) intera.width = intera.height = 0;
  }
  await window.avvio?.passo('Disegno la carta del Friuli…', 62);
  const xy = (lon, lat) => [(lon - R.origin[0]) * 111320 * Math.cos(R.origin[1] * Math.PI / 180), (R.origin[1] - lat) * 111132];
  const tileM = TILE * R.cell, tileKey = (x, z) => `${Math.floor((x - R.x0) / tileM)},${Math.floor((z - R.z0) / tileM)}`;

  // ---- strade: per riquadro (disegno) e a caselle (ci si sta sopra)
  const tiles = new Map(), buckets = new Map();
  const tile = k => {
    let t = tiles.get(k);
    if (!t) tiles.set(k, t = { roads: [], rails: [], houses: [] });
    return t;
  };
  for (const [kind, name, packed] of R.roads) {
    const p = unpack(packed), road = { type: kind < 2 ? 1 : 2, kind, w: ROADS[kind].w, name };
    for (let i = 0; i + 3 < p.length; i += 2) {
      const s = [p[i], p[i + 1], p[i + 2], p[i + 3]];
      tile(tileKey((s[0] + s[2]) / 2, (s[1] + s[3]) / 2)).roads.push([s, road]);
      for (let a = Math.floor(Math.min(s[0], s[2]) / BUCKET); a <= Math.floor(Math.max(s[0], s[2]) / BUCKET); a++)
        for (let b = Math.floor(Math.min(s[1], s[3]) / BUCKET); b <= Math.floor(Math.max(s[1], s[3]) / BUCKET); b++) {
          const k = a * 100000 + b;
          if (!buckets.has(k)) buckets.set(k, []);
          buckets.get(k).push([s, road]);
        }
    }
  }
  // i binari sono quelli completi (con le gallerie, che non si disegnano)
  const rete = UNICA ? await caricaBinari().catch(e => console.warn(e)) : null;
  // dove il terreno sta sopra il binario si scava (prima di disegnare qualunque cosa)
  for (const n of rete ? rete.aperti : []) R.scava(n.x, n.z, n.y - 0.3);
  for (const s of rete ? rete.segmenti : []) tile(tileKey((s[0] + s[2]) / 2, (s[1] + s[3]) / 2)).rails.push(s);
  for (const packed of rete ? [] : R.rails) {
    const p = unpack(packed);
    for (let i = 0; i + 3 < p.length; i += 2)
      tile(tileKey((p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2)).rails.push([p[i], p[i + 1], p[i + 2], p[i + 3]]);
  }
  for (const [i, j, n] of R.houses) tile(tileKey(i * 180 + 90, j * 180 + 90)).houses.push([i, j, n]);

  const near = (x, z, r, visit) => {
    for (let a = Math.floor((x - r) / BUCKET); a <= Math.floor((x + r) / BUCKET); a++)
      for (let b = Math.floor((z - r) / BUCKET); b <= Math.floor((z + r) / BUCKET); b++)
        for (const it of buckets.get(a * 100000 + b) || []) visit(it);
  };
  const onRoad = (x, z) => {
    let found = null;
    near(x, z, 10, ([s, road]) => { if (!found && segmentDistance(x, z, ...s).d < road.w / 2 + 1) found = road; });
    return found;
  };

  // ---- quello che i mezzi chiedono a una città
  const ground = R.ground;
  const regione = {
    buildings: [], areas: [], names: R.names,
    terrain: { x0: R.x0, z0: R.z0, nx: R.nx, nz: R.nz, cell: R.cell },
    ground, height: (x, z) => ground(x, z) + (onRoad(x, z) ? LIFT : 0), altitude: (x, z) => ground(x, z),
    roofBase: ground, walls: { near: () => [] }, inOpening: () => false, openings: () => [],
    onRoad,
    nearestRoad(x, z, max = 30, filter) {
      let best = null;
      near(x, z, max, ([s, road]) => {
        if (filter && !filter(road)) return;
        const q = segmentDistance(x, z, ...s);
        if (q.d <= max && (!best || q.d < best.d)) best = { ...q, road, heading: Math.atan2(s[2] - s[0], s[3] - s[1]) };
      });
      return best;
    },
  };

  // "city" è quello che i mezzi hanno in mano: la carta, o la città quando ci si è sopra
  const city = UNICA ? { ...regione } : regione;

  // ---- scena
  // &prof=1 (dal misuratore, &fps=1): profondità senza logaritmo, per vedere quanto costa. La
  // scheda del telefono torna a scartare le superfici coperte prima di colorarle
  const profSemplice = new URLSearchParams(location.search).get('prof') === '1';
  const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, stencil: true, logarithmicDepthBuffer: !profSemplice });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.NeutralToneMapping;
  riflessi(renderer);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(HORIZON, 3000, 52000);
  const sky = makeSky();
  const hemi = new THREE.HemisphereLight('#d6e6ff', '#a8957a', 1.9);
  scene.add(sky, hemi);
  const sun = new THREE.DirectionalLight('#ffdfae', 2.8);
  sun.position.set(0.45, 0.62, 0.64);
  scene.add(sun);
  grafica.prepara(renderer, scene, hemi, sun);
  grafica.specchia(sky);
  aria.prepara(renderer, scene, sky);
  const camera = new THREE.PerspectiveCamera(68, 1, profSemplice ? 0.25 : 0.1, 90000);
  const quadro = UNICA ? new THREE.Group() : scene;      // mezzi e telecamera
  if (UNICA) scene.add(quadro);
  quadro.add(camera);
  // lookAt vuole il punto in coordinate della scena, qui si ragiona in quelle del quadro: senza
  // questo, dentro la città la telecamera guardava dalla parte dell'origine, cioè all'indietro
  if (UNICA) {
    const guarda = camera.lookAt.bind(camera), punto = new THREE.Vector3();
    camera.lookAt = (x, y, z) => {
      if (x.isVector3) punto.copy(x); else punto.set(x, y, z);
      quadro.updateWorldMatrix(true, false);      // solo il quadro: non tutto quello che contiene, a ogni fotogramma
      guarda(punto.applyMatrix4(quadro.matrixWorld));
    };
  }
  const pin = segnalino(quadro);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 84 : 68;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  // terreno: ogni riquadro ha tre finezze, create quando servono
  const material = groundMaterial(R), relief = [];
  for (let j = 0; j * TILE < R.nz - 1; j++)
    for (let i = 0; i * TILE < R.nx - 1; i++)
      relief.push({ i, j, x: R.x0 + i * tileM, z: R.z0 + j * tileM, geo: {}, mesh: null, step: 0 });
  function updateRelief(x, z) {
    for (const t of relief) {
      // distanza dal punto più vicino del riquadro
      const d = Math.hypot(Math.max(t.x - x, 0, x - t.x - tileM), Math.max(t.z - z, 0, z - t.z - tileM));
      const step = d < 5000 ? 1 : d < 22000 ? 2 : 4;
      if (step === t.step) continue;
      t.geo[step] ||= tileGeometry(R, t.i * TILE, t.j * TILE, TILE, step);
      if (!t.mesh) {
        t.mesh = new THREE.Mesh(t.geo[step], material);
        t.mesh.position.set(t.x, 0, t.z);
        scene.add(t.mesh);
      } else t.mesh.geometry = t.geo[step];
      t.step = step;
    }
  }

  // strade e ferrovie: strisce appoggiate al terreno, attorno a chi gioca
  const flat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const ribbon = (M, s, width, lift, color, ox, oz) => {
    const [ax, az, bx, bz] = s, len = Math.hypot(bx - ax, bz - az);
    if (len < 0.5) return;
    const n = Math.ceil(len / 40), sx = -(bz - az) / len * width / 2, sz = (bx - ax) / len * width / 2;
    const ux = (bx - ax) / len * width * 0.25, uz = (bz - az) / len * width * 0.25;      // copre le giunture
    // a pezzi di 40 m al massimo, spezzati anche dove il terreno cambia pendenza
    const t = [...Array.from({ length: n - 1 }, (_, k) => (k + 1) / n), ...tagli(R, ax, az, bx, bz)].sort((a, b) => a - b);
    for (let k = 0; k + 1 < t.length; k++) {
      const primo = !k, ultimo = k === t.length - 2;
      if (t[k + 1] - t[k] < 1e-4 && !primo && !ultimo) continue;
      const x0 = ax + (bx - ax) * t[k] - (primo ? ux : 0), z0 = az + (bz - az) * t[k] - (primo ? uz : 0);
      const x1 = ax + (bx - ax) * t[k + 1] + (ultimo ? ux : 0), z1 = az + (bz - az) * t[k + 1] + (ultimo ? uz : 0);
      const P = (x, z) => [x - ox, ground(x, z) + lift, z - oz];
      M.quad(P(x0 - sx, z0 - sz), P(x1 - sx, z1 - sz), P(x1 + sx, z1 + sz), P(x0 + sx, z0 + sz), color);
    }
  };
  // un tratto di ferrovia col suo profilo: massicciata, rotaie e, dove sta alta sul terreno,
  // le scarpate del rilevato (i piloni, se è un ponte)
  const linea = (M, [ax, az, bx, bz, ya, yb, ponte], ox, oz) => {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.1) return;
    const ux = -(bz - az) / len, uz = (bx - ax) / len;
    const P = (x, y, z) => [x - ox, y, z - oz];
    const striscia = (lato, mezza, su, colore) => {
      const x0 = ax + ux * lato, z0 = az + uz * lato, x1 = bx + ux * lato, z1 = bz + uz * lato, sx = ux * mezza, sz = uz * mezza;
      M.quad(P(x0 - sx, ya + su, z0 - sz), P(x1 - sx, yb + su, z1 - sz), P(x1 + sx, yb + su, z1 + sz), P(x0 + sx, ya + su, z0 + sz), colore);
    };
    striscia(0, 2, 0.5, rgb('#7d7468'));
    striscia(0, 1.2, 0.6, rgb('#5b5149'));
    for (const lato of [-0.75, 0.75]) striscia(lato, 0.09, 0.64, rgb('#c3c8cd'));
    const ga = ground(ax, az), gb = ground(bx, bz);
    if (Math.max(ya - ga, yb - gb) < 0.3) return;
    if (ponte) {
      const x = (ax + bx) / 2 - ox, z = (az + bz) / 2 - oz, alto = (ya + yb) / 2 + 0.4, basso = ground((ax + bx) / 2, (az + bz) / 2) - 2;
      for (const s of [-1, 1]) M.quad([x + ux * 1.6 * s, basso, z + uz * 1.6 * s], [x - uz * 1.2, basso, z + ux * 1.2], [x - uz * 1.2, alto, z + ux * 1.2], [x + ux * 1.6 * s, alto, z + uz * 1.6 * s], rgb('#9a958c'));
      return;
    }
    for (const s of [-1, 1]) {
      const qa = Math.max(0, ya - ga), qb = Math.max(0, yb - gb), pa = 2 + qa * 1.2, pb = 2 + qb * 1.2;
      M.quad(P(ax + ux * 2 * s, ya + 0.5, az + uz * 2 * s), P(bx + ux * 2 * s, yb + 0.5, bz + uz * 2 * s),
        P(bx + ux * pb * s, gb - 0.3, bz + uz * pb * s), P(ax + ux * pa * s, ga - 0.3, az + uz * pa * s), rgb('#77775a'));
    }
  };
  // Lo si chiede per migliaia di alberi e case a ogni passo: le rotaie di un riquadro si mettono
  // una volta sola in caselle, sennò in volo il gioco scattava ogni 250 metri (quanto <= 16)
  const caselle = new WeakMap();
  const suBinario = (rails, x, z, quanto) => {
    if (!rete || !rails) return false;
    let c = caselle.get(rails);
    if (!c) {
      caselle.set(rails, c = new Map());
      for (const s of rails) {
        const [ax, az, bx, bz] = s;
        for (let i = Math.floor((Math.min(ax, bx) - 16) / 64); i <= Math.floor((Math.max(ax, bx) + 16) / 64); i++)
          for (let j = Math.floor((Math.min(az, bz) - 16) / 64); j <= Math.floor((Math.max(az, bz) + 16) / 64); j++) {
            const k = i * 100000 + j;
            if (!c.has(k)) c.set(k, []);
            c.get(k).push(s);
          }
      }
    }
    return !!c.get(Math.floor(x / 64) * 100000 + Math.floor(z / 64))?.some(([ax, az, bx, bz]) => segmentDistance(x, z, ax, az, bx, bz).d < quanto);
  };
  // case: un corpo e un tetto, ripetuti
  const body = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const top = new THREE.ConeGeometry(0.75, 0.5, 4, 1, true).rotateY(Math.PI / 4).translate(0, 1.25, 0);
  // il fondo delle case (e quello del tetto, sopra) non si vede mai: sono migliaia, un terzo di triangoli in meno
  body.setIndex([...body.index.array].filter((_, i) => i < body.groups[3].start || i >= body.groups[3].start + body.groups[3].count));
  body.clearGroups();
  const lambert = o => new THREE.MeshLambertMaterial(o);
  const bodyMat = lambert({ emissive: '#2a241c' }), roofMat = lambert({ flatShading: true });
  const WALLS = ['#f0d3a4', '#eab08a', '#f7e7c4', '#de9274', '#f1e6d8', '#dcbb98', '#fbf1dd'].map(rgb);
  const ROOFS = ['#b4603f', '#c2704a', '#a35038', '#99604a'].map(rgb);
  const dummy = new THREE.Object3D();
  function houses(t, ox, oz, group) {
    const list = [];
    for (const [i, j, n] of t.houses)
      for (let k = 0; k < Math.min(8, Math.ceil(n / 4)); k++) {
        const h = hash(i * 31 + k * 977, j * 53 + k * 131);
        const x = i * 180 + 15 + hash(k * 71 + i, j) % 150, z = j * 180 + 15 + hash(j, k * 113 + i) % 150;
        if (onRoad(x, z) || onRoad(x + 8, z + 8) || onRoad(x - 8, z - 8) || suBinario(t.rails, x, z, 16)) continue;
        list.push([x, z, h]);
      }
    if (!list.length) return;
    const walls = new THREE.InstancedMesh(body, bodyMat, list.length), roofs = new THREE.InstancedMesh(top, roofMat, list.length);
    list.forEach(([x, z, h], k) => {
      dummy.position.set(x - ox, ground(x, z) - 0.5, z - oz);
      dummy.rotation.set(0, (h % 16) / 16 * Math.PI, 0);
      dummy.scale.set(8 + h % 7, 5.5 + h % 4, 8 + h % 5);
      dummy.updateMatrix();
      walls.setMatrixAt(k, dummy.matrix);
      roofs.setMatrixAt(k, dummy.matrix);
      walls.setColorAt(k, WALLS[h % WALLS.length]);
      roofs.setColorAt(k, ROOFS[h % ROOFS.length]);
    });
    group.add(walls, roofs);
    group.userData.case = list;
  }

  // Le case della carta che cadono dentro il riquadro di una città non si vedono (le scarta il
  // materiale), ma la scheda grafica le calcola lo stesso: nella versione leggera si mettono in coda
  // e non si disegnano
  function togliCoperte(fine, r) {
    const list = fine.userData.case, chiave = r && r.x < r.z ? `${r.x},${r.y},${r.z},${r.w}` : '';
    if (!list || (fine.userData.senza ?? '') === chiave) return;
    fine.userData.senza = chiave;
    const coperta = ([x, z]) => chiave !== '' && x > r.x && x < r.z && z > r.y && z < r.w;
    const ordine = list.map((_, k) => k).sort((a, b) => coperta(list[a]) - coperta(list[b]));
    const restano = list.reduce((n, c) => n + !coperta(c), 0);
    for (const mesh of fine.children) {
      mesh.userData.tutte ||= [mesh.instanceMatrix.array.slice(), mesh.instanceColor.array.slice()];
      if (!mesh.boundingSphere) { mesh.count = list.length; mesh.computeBoundingSphere(); }
      [mesh.instanceMatrix, mesh.instanceColor].forEach((a, i) => {
        const da = mesh.userData.tutte[i], n = a.itemSize;
        ordine.forEach((k, j) => a.array.set(da.subarray(k * n, (k + 1) * n), j * n));
        a.needsUpdate = true;
      });
      mesh.count = restano;
    }
  }

  const detail = new Map();          // riquadri con strade (e case) disegnate
  function updateDetail(x, z, budget = 1) {
    for (const [k, t] of tiles) {
      const [i, j] = k.split(',').map(Number), ox = R.x0 + i * tileM, oz = R.z0 + j * tileM;
      const d = Math.hypot(Math.max(ox - x, 0, x - ox - tileM), Math.max(oz - z, 0, z - oz - tileM));
      let got = detail.get(k);
      if (d < 9000 && !got && budget > 0) {
        budget--;
        const M = new Mesh(), group = new THREE.Group(), fine = new THREE.Group();
        for (const [s, road] of t.roads) ribbon(M, s, road.w, LIFT - road.kind * 0.03, ROADS[road.kind].color, ox, oz);
        for (const [s, road] of t.roads) if (ROADS[road.kind].line) ribbon(M, s, 0.3, LIFT + 0.08, ROADS[road.kind].line, ox, oz);
        if (rete) for (const s of t.rails) linea(M, s, ox, oz);
        else {
          for (const s of t.rails) ribbon(M, s, 4, 0.5, rgb('#7d7468'), ox, oz);
          for (const s of t.rails) ribbon(M, s, 1.5, 0.6, rgb('#3f3a36'), ox, oz);
        }
        // versione leggera: strade a pezzi, così quelle fuori dall'inquadratura non si disegnano
        if (!M.empty) for (const m of LEGGERA ? M.zone(3000) : [M]) group.add(m.build(flat));
        houses(t, ox, oz, fine);
        group.add(fine);
        group.position.set(ox, 0, oz);
        scene.add(group);
        detail.set(k, got = { group, fine });
      }
      if (!got) continue;
      // versione leggera in prova: dentro la città la carta sotto e attorno (strade e case) non si disegna
      got.group.visible = !(unica?.dentro && unica.stato.world?.alleggerita);
      if (d > 16000) {
        scene.remove(got.group);
        got.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh) o.geometry.dispose(); });
        detail.delete(k);
      } else {
        got.fine.visible = d < 4000;
        if (LEGGERA) togliCoperte(got.fine, unica?.stato.rettangolo);
      }
    }
  }

  // alberi solo vicino, dove la carta è verde scuro (bosco). Si copia solo il pezzo che serve:
  // una seconda copia intera della carta costava 65 MB
  const pixels = document.createElement('canvas');
  const pg = pixels.getContext('2d', { willReadFrequently: true });
  const perM = R.map.image.width / R.tex[0];
  const MAXT = 7000;
  const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(3.6, 11, 6).translate(0, 6.5, 0), lambert({ color: '#ffffff', flatShading: true }), MAXT);
  crowns.frustumCulled = false;
  const GREENS = ['#3f6337', '#4d7340', '#5c7f45', '#35552f'].map(rgb);
  scene.add(crowns);
  let treesAt = null, semina = null;
  // muovendosi il conto si fa a fette, qualche colonna per fotogramma, sennò si vede uno scatto;
  // dopo un salto (treesAt = null) si fa tutto subito
  function updateTrees(x, z) {
    const subito = !treesAt;
    if (subito) semina = null;
    if (!semina) {
      if (!subito && Math.hypot(x - treesAt[0], z - treesAt[1]) < 250) return;
      treesAt = [x, z];
      semina = semine(x, z);
    }
    while (!semina.next().done) if (!subito) return;
    semina = null;
  }
  function* semine(x, z) {
    const STEP = 24, RADIUS = 1100, i0 = Math.floor((x - RADIUS) / STEP), j0 = Math.floor((z - RADIUS) / STEP), span = Math.ceil(RADIUS * 2 / STEP);
    const px0 = Math.floor((x - RADIUS - R.x0) * perM), pz0 = Math.floor((z - RADIUS - R.z0) * perM), side = Math.ceil(RADIUS * 2 * perM) + 4;
    pixels.width = pixels.height = side;
    pg.drawImage(R.map.image, -px0, -pz0);
    const img = pg.getImageData(0, 0, side, side).data;
    let count = 0;
    const trovati = [];
    for (let a = i0; a < i0 + span; a++) {
      if ((a - i0) % 8 === 7) yield;
      for (let b = j0; b < j0 + span; b++) {
        const h = hash(a * 13.1, b * 7.7), tx = a * STEP + h % 17, tz = b * STEP + hash(b, a) % 17;
        const u = Math.floor((tx - R.x0) * perM) - px0, v = Math.floor((tz - R.z0) * perM) - pz0;
        if (u < 0 || v < 0 || u >= side || v >= side || count >= MAXT || Math.hypot(tx - x, tz - z) > RADIUS) continue;
        const p = (v * side + u) * 4, r = img[p], g = img[p + 1], bl = img[p + 2];
        if (!(r < 105 && g > 90 && g < 140 && bl < 95) || onRoad(tx, tz) || onRoad(tx + 4, tz + 4) || onRoad(tx - 4, tz - 4)
          || suBinario(tiles.get(tileKey(tx, tz))?.rails, tx, tz, 8)) continue;
        trovati.push(tx, ground(tx, tz), tz, h);
        count++;
      }
    }
    // tutti insieme alla fine: il bosco di prima resta finché quello nuovo è pronto
    for (let k = 0; k < count; k++) {
      const [tx, y, tz, h] = trovati.slice(k * 4, k * 4 + 4);
      dummy.position.set(tx, y, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.7 + h % 60 / 100);
      dummy.updateMatrix();
      crowns.setMatrixAt(k, dummy.matrix);
      crowns.setColorAt(k, GREENS[h % GREENS.length]);
    }
    crowns.count = count;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  }

  // ---- nomi dei paesi e segnali delle città da visitare
  // I cartelli delle città (big) hanno sotto il nome una riga con distanza e tempo: la tela
  // nasce già larga abbastanza e si ridisegna sul posto (su iPhone le tele sono contate)
  function label(text, big) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), font = `bold ${big ? 44 : 34}px system-ui`;
    const piccolo = 'bold 32px system-ui';
    g.font = font;
    let largo = g.measureText(text).width;
    if (big) { g.font = piccolo; largo = Math.max(largo, g.measureText('188 km · 18 min').width); }
    c.width = Math.ceil(largo) + 28; c.height = big ? 100 : 62;
    const disegna = sotto => {
      g.clearRect(0, 0, c.width, c.height);
      const alto = sotto ? c.height : 62;           // senza la seconda riga il riquadro resta basso
      g.fillStyle = big ? '#c8102e' : 'rgba(255,255,255,.85)';
      g.beginPath(); g.roundRect(0, c.height - alto, c.width, alto, 16); g.fill();
      g.fillStyle = big ? '#fff' : '#222';
      g.textBaseline = 'middle';
      g.textAlign = 'center';
      g.font = font;
      g.fillText(text, c.width / 2, c.height - alto + 32);
      if (sotto) { g.font = piccolo; g.fillText(sotto, c.width / 2, c.height - 27); }
    };
    disegna('');
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false, fog: false }));
    const k = 0.00085;
    s.scale.set(c.width * k, c.height * k, 1);
    s.center.set(0.5, 0);
    s.renderOrder = big ? 1004 : 1003;       // sopra il velo della notte: le scritte restano chiare
    let scritto = '';
    s.userData.sotto = sotto => {
      if (sotto === scritto) return;
      disegna(scritto = sotto);
      map.needsUpdate = true;
    };
    return s;
  }
  // distanza in linea d'aria e, se ci si muove, quanto manca andando così
  function quantoManca(metri, velocita) {
    if (metri < 1100) return '';
    const km = metri < 9950 ? (metri / 1000).toFixed(1).replace('.', ',') : Math.round(metri / 1000);
    if (velocita < 1) return `${km} km`;
    const min = Math.max(1, Math.round(metri / velocita / 60));
    return `${km} km · ${min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`}`;
  }
  const towns = TOWNS.map(id => {
    const l = LUOGHI[id], [x, z] = xy(l.lon, l.lat), sprite = label(l.nome, true);
    sprite.position.set(x, ground(x, z) + 180, z);
    scene.add(sprite);
    return { id, name: l.nome, x, z, sprite };
  });
  // quelli fra cui scegliere a ogni fotogramma (vedi js/cartelli.js)
  const cartelli = towns.map(t => ({ sprite: t.sprite, nome: t.name, tipo: 'citta' }));
  // i nomi di là dal confine
  for (const [nome, lon, lat] of [['SLOVENIJA · Slovenia', 13.82, 46.03], ['SLOVENIJA · Slovenia', 13.64, 46.36],
    ['ÖSTERREICH · Austria', 13.05, 46.70], ['ÖSTERREICH · Austria', 13.62, 46.58], ['VENETO', 12.33, 46.02], ['VENETO', 12.82, 45.66]]) {
    const [x, z] = xy(lon, lat), sprite = label(nome, false);
    sprite.position.set(x, ground(x, z) + 320, z);
    scene.add(sprite);
    cartelli.push({ sprite, nome, tipo: 'estero' });
  }
  const villages = R.places.filter(([n, x, z]) => !towns.some(t => Math.hypot(t.x - x, t.z - z) < 1500))
    .map(([name, x, z]) => ({ name, x, z, sprite: null }));

  // la modalità gioco (js/modalita.js) aggancia qui le sue cose; finché nessuno la accende è vuoto
  const gioco = {};
  const unica = UNICA && cittaUnica({ ids: UNICA, R, xy, scene, quadro, mondo: city, regione, avviso: text => toast(text), urtato: () => gioco.urto?.() });
  if (unica) {
    unica.abbassa(material, unica.disco);
    unica.abbassa(flat, unica.disco);
    for (const m of [bodyMat, roofMat, crowns.material]) unica.abbassa(m, unica.ovunque);
  }
  // il punto (x, z) di chi guida, in coordinate della carta
  const wx = x => unica ? unica.x(x) : x, wz = z => unica ? unica.z(z) : z;

  // ---- mezzi
  const bike = new Bike(city, quadro);
  const cockpit = new Cockpit();
  const abitacolo = new THREE.Group();
  abitacolo.add(cockpit.root);
  const MEZZI = {
    bici: { name: '🚲 Bici', ride: bike, pad: ['PEDALA', 'FRENO', 'SCATTO'] },
    piedi: { name: '🚶 A piedi', ride: new Walker(city, quadro), pad: ['AVANTI', 'INDIETRO', 'CORRI'] },
    auto: { name: '🚗 Auto', ride: new Car(city, quadro), pad: ['GAS', 'FRENO', 'SPRINT'] },
    aereo: { name: '✈️ Aereo', ride: new Plane(city, quadro), pad: ['GAS', 'FRENA', 'TURBO'] },
    elicottero: { name: '🚁 Elicottero', ride: new Helicopter(city, quadro), pad: ['AVANTI', 'INDIETRO', 'TURBO'] },
    frecce: { name: APP ? '🛩️ Jet acrobatico' : '🛩️ Frecce Tricolori', ride: new Frecce(city, quadro), pad: ['GAS', 'FRENA', 'TURBO'] },
    babbo: { name: '🎅 Babbo Natale', ride: new Babbo(city, quadro), pad: ['GAS', 'FRENO', 'SPRINT'] },     // in Lambretta
    motostrada: { name: '🏍️ Moto', ride: new Moto(city, quadro, 'motostrada'), pad: ['GAS', 'FRENO', 'SPRINT'] },
    motocross: { name: '🏁 Cross', ride: new Moto(city, quadro, 'motocross'), pad: ['GAS', 'FRENO', 'SPRINT'] },
    navicella: { name: '🚀 Caccia Airone', ride: new Navicella(city, quadro), pad: ['AVANTI', 'INDIETRO', 'TURBO'] },
    corvo: { name: '🛸 Caccia Corvo', ride: new Navicella(city, quadro, 'corvo'), pad: ['AVANTI', 'INDIETRO', 'TURBO'] },
    deltaplano: { name: '🪁 Deltaplano', ride: new Libero(city, quadro, 'deltaplano'), pad: ['DECOLLA', '', ''] },
    parapendio: { name: '🪂 Parapendio', ride: new Libero(city, quadro, 'parapendio'), pad: ['DECOLLA', '', ''] },
    paracadute: { name: '🤸 Paracadute', ride: new Libero(city, quadro, 'paracadute'), pad: ['APRI', '', ''] },
    corriera: { name: '🚌 Corriera', ride: new Corriera(city, quadro), pad: ['GAS', 'FRENO', 'SPRINT'] },
  };
  // il treno va su tutta la rete regionale; se quella non si carica, solo sui binari delle città
  const treno = UNICA && new Treno(city, quadro);
  if (treno) MEZZI.treno = { name: '🚆 Treno', ride: treno, pad: ['GAS', 'FRENO', 'SPRINT'] };
  if (rete) {
    treno.mappa = {
      rete,
      carta: (x, z) => [wx(x), wz(z)],
      locale: (X, Z) => unica.dentro ? [(X - wx(0)) / (wx(1) - wx(0)), Z - wz(0)] : [X, Z],
      // un solo profilo, sulla carta e in città (lì il terreno è già portato a questa quota)
      quota(x, z, A, B, t) {
        return A.y * (1 - t) + B.y * t + (unica.dentro ? 0.15 - unica.y(0) : 0.65);
      },
    };
  }
  // in acqua: fuori dalle città conta l'acqua dipinta sulla carta
  const carta = await cartaBagnata(R), fuori = (x, z) => carta(wx(x), wz(z));
  for (const [id, name, go] of [['motoscafo', '🚤 Motoscafo', 'GAS'], ['offshore', '🚤 Offshore', 'GAS'], ['vela', '⛵ Barca a vela', 'GAS'], ['acquascooter', '🌊 Moto d’acqua', 'GAS'], ['remi', '🚣 Barca a remi', 'REMA'], ['battello', '⛴️ Battello', 'GAS']])
    MEZZI[id] = { name, ride: new Barca(city, quadro, id, fuori), pad: [go, 'INDIETRO', id === 'remi' ? 'FORZA' : 'TURBO'] };
  const BARCHE_IDS = ['motoscafo', 'offshore', 'acquascooter', 'vela', 'remi', 'battello'];
  for (const [id, m] of Object.entries(MEZZI)) if (!NON_IN_APP.includes(id)) $('vehicle').add(new Option(m.name, id));
  // manubrio e cruscotti stanno in un gruppo a parte: guardandosi attorno restano fermi nel mezzo
  abitacolo.add(MEZZI.auto.ride.cabin, MEZZI.aereo.ride.cabin, MEZZI.frecce.ride.cabin, MEZZI.babbo.ride.cabin, MEZZI.motostrada.ride.cabin, MEZZI.motocross.ride.cabin, MEZZI.navicella.ride.cabin, MEZZI.corvo.ride.cabin, MEZZI.corriera.ride.cabin, ...MEZZI.treno ? [MEZZI.treno.ride.cabin] : []);
  for (const id of ['deltaplano', 'parapendio', 'paracadute', ...BARCHE_IDS]) abitacolo.add(MEZZI[id].ride.cabin);
  for (const [id, m] of Object.entries(MEZZI)) acrobazie(m.ride, id, city);
  camera.add(abitacolo);
  const occhi = sguardo(camera, abitacolo);
  const smoke = () => {
    if (ride.spara) { ride.spara(); return; }
    if (!ride.acrobatic) return;
    ride.smoke = !ride.smoke;
    $('smoke').classList.toggle('active', ride.smoke);
  };
  $('smoke').addEventListener('pointerdown', e => { e.preventDefault(); smoke(); });
  addEventListener('keydown', e => { if (e.code === 'KeyF' && !e.repeat) smoke(); });
  let mezzo = 'bici', ride = bike, viewMode = 0, camPos = null, playing = false, speedUp = 1;

  const places = [
    ...towns.map(t => ({ name: t.name, x: t.x, z: t.z, id: t.id })),
    ...EXTRA.map(([name, lon, lat]) => { const [x, z] = xy(lon, lat); return { name, x, z }; }),
  ];
  for (const [i, p] of [...places.entries()].sort((a, b) => alfabetico(a[1].name, b[1].name))) $('place').add(new Option(p.name, i));

  // per le città dettagliate si sceglie anche il punto di partenza: gli stessi del loro menu
  const punti = id => partenze(id).map(({ nome }) => [nome, sigla(nome)]).sort((a, b) => alfabetico(a[0], b[0]));
  const colTreno = () => $('vehicle').value === 'treno';
  // il treno parte dalle stazioni, le barche dall'acqua
  const speciali = () => colTreno() ? STAZIONI : MEZZI[$('vehicle').value]?.ride.barca ? APPRODI : null;
  const soli = (elenco, id) => (elenco[id] || []).map(([n]) => [n, sigla(n)]);
  const riempiPunti = fuori => {
    const p = places[+$('place').value];
    $('spot-label').hidden = !p.id;
    const solo = speciali();
    const elenco = !p.id ? [] : solo ? soli(solo, p.id) : [...punti(p.id), ['Sulla carta, appena fuori città', '']];
    $('spot').replaceChildren(...elenco.map(([n, v]) => new Option(n, v)));
    // all'apertura resta scelta la partenza di sempre, non la prima in alfabeto
    if (p.id) $('spot').value = solo ? elenco[0][1] : fuori ? '' : sigla(partenze(p.id)[0].nome);
    aggiornaGiro();
  };
  // col treno restano i soli luoghi che hanno una stazione, con le barche quelli sull'acqua
  let filtro = null;
  const riempiLuoghi = () => {
    const solo = speciali();
    if (solo === filtro) return aggiornaGiro();
    filtro = solo;
    const scelto = +$('place').value;
    const elenco = [...places.entries()].filter(([, p]) => !solo || solo[p.id]).sort((a, b) => alfabetico(a[1].name, b[1].name));
    $('place').replaceChildren(...elenco.map(([i, p]) => new Option(p.name, i)));
    $('place').value = elenco.some(([i]) => i === scelto) ? scelto : places.findIndex(p => p.id === (solo === APPRODI ? 'grado' : 'udine'));
    riempiPunti(false);
  };
  const inCitta = () => places[+$('place').value].id && $('spot').value;
  $('place').addEventListener('change', () => riempiPunti(false));
  $('vehicle').addEventListener('change', riempiLuoghi);

  // ---- il giro dei monumenti, quando si parte da Udine
  const giro = !!UNICA && creaGiro({ scena: quadro, mezzo: () => mezzo, avviso: (testo, ms) => toast(testo, ms) });
  let bottoneGiro = null, record = null;
  if (giro) {
    bottoneGiro = Object.assign(document.createElement('button'), { type: 'button', className: 'secondary', textContent: 'Giro dei monumenti a tempo', hidden: true });
    bottoneGiro.style.cssText = 'background:#e06f00;color:#fff;font-weight:700';
    record = document.createElement('p');
    $('free').after(bottoneGiro, record);
  }
  function aggiornaGiro() {
    if (!bottoneGiro) return;
    bottoneGiro.hidden = places[+$('place').value].id !== 'udine' || !!speciali();
    record.textContent = bottoneGiro.hidden ? '' : giro.record();
    record.hidden = !record.textContent;
  }

  // ---- avvicinandosi a una città ci si entra
  const lonLat = (x, z) => [R.origin[0] + x / (111320 * Math.cos(R.origin[1] * Math.PI / 180)), R.origin[1] - z / 111132];
  // chi è dentro una città ci entra, anche se è partito o è stato portato lì; solo per quella da
  // cui si è appena usciti bisogna andare più dentro, per non rimbalzare fra le due pagine
  let soglie = null, avviata = null, fermoDa = 0, fondi = {}, detto = 0;
  function ingresso() {
    if (!DISPONIBILE) return;
    const gx = wx(ride.x), gz = wz(ride.z), [lon, lat] = lonLat(gx, gz);
    soglie ||= {};      // di norma 170; di più solo per la città da cui si è appena usciti
    const agl = ride.y - city.ground(ride.x, ride.z), mosso = Math.abs(ride.speed) > 1;
    const bassi = !ride.flies || agl < 1500 && ride.speed <= 210;
    // da lontano: la città deve essere pronta quando si arriva al suo confine
    const raggio = Math.max(2500, Math.abs(ride.speed) * speedUp * 40);
    const qui = () => ({ ...stato(ride, mezzo, lon, lat, agl), vista: viewMode, turbo: speedUp });
    let vicina = null, avviataD = null;          // se ne prepara una sola: quella in cui si è più dentro
    for (const t of towns) {
      if (UNICA?.includes(t.id)) continue;                 // è già qui dentro (se cede, al prossimo avvio no)
      if (Math.hypot(t.x - gx, t.z - gz) > 16000) { delete soglie[t.id]; continue; }
      const d = profondita(t.id, lon, lat), prima = fondi[t.id] ?? d;
      fondi[t.id] = d;
      if (d < 90) delete soglie[t.id];
      // avvicinandosi la si prepara per tempo; quella appena lasciata solo se si torna indietro
      if (bassi && mosso && d > -raggio && (d > prima + 1 || d > (soglie[t.id] || 170) - 100) && !(d <= vicina?.d)) vicina = { id: t.id, d };
      if (t.id === avviata) avviataD = { d, prima };
      // in volo si entra solo bassi: chi passa alto resta sulla carta. Il limite di velocità
      // (720 km/h) ferma solo i turbo: con 324 le Frecce non entravano mai, e i caccia quasi
      if (d > (soglie[t.id] || 170)) {
        if (!ride.flies || agl < 250 && ride.speed <= 200) passa(t.id, qui());
        else if (Date.now() - detto > 8000 && (agl < 600 || ride.speed > 200)) {       // si dice il perché
          detto = Date.now();
          toast(`${agl >= 250 ? 'Scendi' : 'Rallenta'} per entrare a ${t.name}`, 2500);
        }
      }
    }
    if (vicina) { prepara(vicina.id, qui()); avviata = vicina.id; fermoDa = 0; return; }
    if (!avviata) return;
    // allontanandosi, o fermi fuori città da un po', la si butta: la memoria serve
    const { d = -Infinity, prima } = avviataD || {};
    fermoDa = mosso || d > 0 ? 0 : fermoDa || Date.now();
    if (!bassi || d < -raggio - 300 || d < -100 && d < prima - 1 || fermoDa && Date.now() - fermoDa > 12000) { lascia(); avviata = null; }
  }

  // "esatto": il punto e la direzione sono quelli dati, senza appoggiarsi alla strada vicina
  const teleport = (x, z, heading, esatto) => {
    if (ride.sulBinario && unica && !rete) {
      if (unica.posa(ride, x, z, heading)) { prima = null; camPos = null; soglie = null; updateRelief(x, z); updateDetail(x, z, 9); return; }
      if (playing) return toast('Il treno resta sui binari della città');
    }
    if (unica?.esci(ride)) prima = null;
    const q = !esatto && !ride.flies && !ride.sulBinario && !ride.barca && (unica?.sopra(x, z) ? unica.strada(x, z, 600)
      : city.nearestRoad(x, z, 1500, r => r.kind > 0) || city.nearestRoad(x, z, 12000, r => r.kind > 0));      // (scendendo dalla barca la riva può essere lontana)
    if (q) { x = q.x; z = q.z; heading ??= q.heading; }
    ride.place(x, z, heading ?? 0);
    camPos = null;
    treesAt = null;
    soglie = null;
    updateRelief(x, z);
    updateDetail(x, z, 9);
  };
  // arrivando da una città si parte appena fuori dai suoi limiti, con le spalle al centro
  const leave = p => {
    let best = null;
    for (let raggio = 1300; raggio <= 10000 && !best; raggio += 300)
      for (let a = 0; a < 16; a++) {
        const h = a * Math.PI / 8;
        const q = regione.nearestRoad(p.x + Math.sin(h) * raggio, p.z + Math.cos(h) * raggio, 300, r => r.kind > 0 && r.kind < 3);
        if (q && profondita(p.id, ...lonLat(q.x, q.z)) < -60 && (!best || q.road.w > best.road.w)) best = q;
      }
    if (!best) return teleport(p.x, p.z);
    const away = Math.atan2(best.x - p.x, best.z - p.z);
    teleport(best.x, best.z, Math.cos(away - best.heading) >= 0 ? best.heading : best.heading + Math.PI);
  };

  // "Piano": andatura tranquilla per i mezzi veloci; resta com'è finché non la si tocca di nuovo
  const andatura = () => {
    for (const b of [$('slow'), $('btn-slow')]) b.setAttribute('aria-pressed', piano);
    $('btn-slow').textContent = piano ? '🐢 Piano: sì' : '🐢 Piano: no';
  };
  let piano = localStorage.getItem('piano') === '1';
  const rallenta = () => {
    if (!VELOCITA[mezzo]) return;
    piano = !piano;
    localStorage.setItem('piano', piano ? '1' : '0');
    andatura();
    toast(piano ? 'Piano: andatura tranquilla' : 'Velocità vere');
  };
  $('slow').addEventListener('pointerdown', e => { e.preventDefault(); rallenta(); });
  $('btn-slow').onclick = () => { rallenta(); $('btn-slow').blur(); };
  addEventListener('keydown', e => { if (e.code === 'KeyP' && !e.repeat && $('menu').hidden) rallenta(); });
  andatura();
  // a piedi il protagonista ha già la sua, barche e treno ne fanno a meno
  const CON_OMBRA = new Set(['bici', 'auto', 'motostrada', 'motocross', 'corriera', 'babbo', 'aereo', 'elicottero', 'frecce', 'navicella', 'corvo']);
  function choose(id, move = true) {
    const from = ride;
    if (from !== MEZZI[id].ride && unica?.dentro) {          // si scende dalla città per il cambio
      const q = { x: unica.x(from.x), z: unica.z(from.z), heading: from.heading, distance: from.distance };
      unica.esci(from);
      choose(id, false);
      teleport(q.x, q.z, q.heading);
      ride.distance = q.distance;
      return;
    }
    prendi(id);
    if (!move || from === ride) return;
    teleport(wx(from.x), wz(from.z), from.heading);
    ride.distance = from.distance;
  }
  // salire e scendere (js/vivo): si cambia mezzo restando dove si è, senza uscire dalla città
  function monta(id, x, z, heading) {
    const distance = ride.distance;
    prendi(id);
    ride.place(x, z, heading);
    ride.distance = distance;
  }
  function prendi(id) {
    mezzo = id;
    ride = MEZZI[id].ride;
    for (const m of Object.values(MEZZI)) m.ride.object.visible = m.ride === ride;
    for (const m of Object.values(MEZZI)) if (m.ride !== ride) senzaContatto(m.ride);
    const [go, back, fast] = MEZZI[id].pad;
    $('pedal').textContent = go; $('brake').textContent = back; $('sprint').textContent = fast;
    $('up').hidden = $('down').hidden = !ride.flies || !!ride.yoke;
    $('stick').classList.toggle('yoke', !!ride.yoke || !!ride.acro);
    for (const m of Object.values(MEZZI)) m.ride.lascia?.();
    $('smoke').hidden = !ride.acrobatic && !ride.spara;
    $('smoke').textContent = ride.spara ? 'RAGGI' : 'FUMO';
    $('hand').hidden = !ride.skids;
    $('sprint').hidden = !!ride.veleggia;
    $('jump').hidden = !ride.jumps;
    $('acro').hidden = !ride.acro;
    $('slow').hidden = $('btn-slow').hidden = !VELOCITA[id];
    // in volo a cloche l'interruttore prende il posto del vecchio PIANO da tenere premuto
    $('slow').classList.toggle('yoke', !!ride.yoke);
    $('brake').hidden = !!ride.yoke;
    for (const m of Object.values(MEZZI)) m.ride.slow = piano;
    comandi.mezzo(id, ride);
    $('btn-ride').textContent = MEZZI[id].name;
    $('vehicle').value = id;
    viewMode = ride.flies || ride !== bike ? 1 : 0;
    camPos = null;
  }

  // ---- il mondo vivo: missioni, interazioni, salire e scendere (js/vivo). Si spegne con ?vivo=no
  // o dal menu; vale nelle città dentro la carta
  const chiestoVivo = new URLSearchParams(location.search).get('vivo');
  let conVivo = chiestoVivo !== 'no';
  try { if (localStorage.getItem('vivo') === '0' && chiestoVivo === null) conVivo = false; } catch { /* navigazione privata */ }
  const vivo = unica ? creaVivo({ unica, mezzo: () => mezzo, ride: () => ride, monta, avviso: t => toast(t) }) : null;
  let vivoZitto = false, vivoPrima = false;
  if (vivo) {
    vivo.attiva(conVivo);
    const stileBottone = 'background:#eef0f3;font-size:14px';
    const si = Object.assign(document.createElement('button'), { type: 'button', id: 'vivo-btn' });
    const capo = Object.assign(document.createElement('button'), { type: 'button', id: 'vivo-capo', textContent: '↺ Ricomincia le missioni' });
    si.style.cssText = capo.style.cssText = stileBottone;
    const scritta = () => {
      si.textContent = vivo.acceso ? '🎯 Missioni a Udine: sì' : '🎯 Missioni a Udine: no';
      si.setAttribute('aria-pressed', vivo.acceso);
      capo.hidden = !vivo.acceso;
    };
    si.onclick = () => {
      vivo.attiva(!vivo.acceso);
      try { localStorage.setItem('vivo', vivo.acceso ? '1' : '0'); } catch { /* navigazione privata */ }
      scritta();
    };
    capo.onclick = () => { vivo.ricomincia(); toast('Missioni azzerate'); };
    scritta();
    $('share').before(si, capo);
    // strumenti per chi sviluppa: solo in locale
    if (chiestoVivo === 'debug' && ['localhost', '127.0.0.1'].includes(location.hostname))
      import('./vivo/debug.js').then(d => { vivo.debug = d.creaDebug(); });
  }

  // ---- comandi
  const comandi = joypad(() => ride), { touch, stick } = comandi;
  const keys = new Set();
  const down = (...codes) => codes.some(c => keys.has(c) || touch.has(c));
  addEventListener('keydown', e => {
    if (e.code.startsWith('Arrow') || e.code.startsWith('Page') || e.code === 'Space') e.preventDefault();
    keys.add(e.code);            // anche ripetuto: un tasto tenuto durante il passaggio vale ancora
    if (e.repeat) return;
    if (e.code === 'KeyM') toggleMap();
    if (e.code === 'KeyC') $('btn-cam').click();
    if (e.code === 'KeyR') respawn();
    if (e.code === 'KeyV') successivo();
    if (e.code === 'Escape') $('bigmap').hidden = true;
  });
  addEventListener('keyup', e => keys.delete(e.code));
  // i comandi tenuti premuti passano di là insieme a noi
  let tasti = [];
  window.consegne = {
    prendi: () => { const s = comandi.premuto(); return { ...s, keys: [...keys], attivo: s.attivo || keys.size > 0 }; },
    dai: s => {
      for (const k of tasti) if (!s.keys.includes(k)) keys.delete(k);
      for (const k of s.keys) keys.add(k);
      tasti = s.keys;
      comandi.eredita(s);
    },
  };
  addEventListener('blur', () => keys.clear());
  const respawn = () => {
    if (ride.barca) return ride.place(ride.x, ride.z, ride.rotta(ride.heading));
    const r = city.nearestRoad(ride.x, ride.z, 3000);
    if (r) teleport(wx(r.x), wz(r.z), r.heading);
  };
  $('btn-road').onclick = respawn;
  $('btn-cam').onclick = () => { viewMode = (viewMode + 1) % 3; camPos = null; };
  // il pulsante apre l'elenco; il tasto V passa al mezzo dopo.
  // Il treno si propone solo stando in una città che ha i binari
  // senza la rete regionale il treno si propone solo stando in una città che ha i binari
  const offerti = () => Object.entries(MEZZI).filter(([id]) => gioco.mezzi ? gioco.mezzi().includes(id)
    : rete || id !== 'treno' || id === mezzo || unica?.dentro && city.rails?.length);
  const successivo = () => { const ids = offerti().map(([id]) => id); cambia(ids[(ids.indexOf(mezzo) + 1) % ids.length]); };
  $('btn-ride').onclick = () => sceltaMezzo(Object.fromEntries(offerti()), mezzo, cambia);
  function cambia(id) {
    choose(id);
    toast(MEZZI[mezzo].name);
  }
  $('btn-fast').onclick = () => {
    if (gioco.attivo) return toast('In modalità gioco il tempo è quello vero');
    speedUp = speedUp === 1 ? 3 : speedUp === 3 ? 8 : 1;
    $('btn-fast').textContent = `⏩ ×${speedUp}`;
    toast(speedUp === 1 ? 'Tempo normale' : `Tempo accelerato ${speedUp} volte`);
  };
  // auto, ciclisti e pedoni delle città: si spengono dal menu, come nelle loro pagine
  if (unica) {
    const bottone = Object.assign(document.createElement('button'), { type: 'button', id: 'traffic-btn' });
    bottone.style.cssText = 'background:#eef0f3;font-size:14px';
    const scritta = su => {
      bottone.textContent = su ? '🚗 Traffico e pedoni: sì' : '🚫 Traffico e pedoni: no';
      bottone.setAttribute('aria-pressed', su);
    };
    bottone.onclick = () => {
      const su = !unica.conTraffico;
      unica.conTraffico = su;
      try { localStorage.setItem('traffico', su ? '1' : '0'); } catch { /* navigazione privata */ }
      scritta(su);
    };
    scritta(unica.conTraffico);
    $('share').before(bottone);
  }
  {                                                // protagonista e passanti: nuovi di serie
    const bottone = Object.assign(document.createElement('button'), { type: 'button', id: 'personaggi-btn' });
    bottone.style.cssText = 'background:#eef0f3;font-size:14px';
    bottone.textContent = NUOVI ? '🧍 Personaggi nuovi: sì' : '🧍 Personaggi nuovi: no';
    bottone.onclick = cambiaPersonaggi;
    $('share').before(bottone);
  }
  if (IPHONE) {                                    // di base su iPhone: qui si torna al gioco intero
    const bottone = $('leggera-btn');
    bottone.textContent = LEGGERA ? '📱 Versione leggera (30 fps): sì' : '📱 Versione leggera (30 fps): no';
    bottone.onclick = cambiaLeggera;
    bottone.hidden = false;
  }
  $('btn-menu').onclick = () => { $('menu').hidden = false; playing = false; riempiLuoghi(); };

  // ---- mappa: la carta con le strade principali, disegnata una volta
  const SCALE = (matchMedia('(pointer: coarse)').matches ? 1600 : 2600) / R.tex[0];   // iPhone: poca memoria per le tele
  const base = document.createElement('canvas');
  base.width = Math.round(R.tex[0] * SCALE); base.height = Math.round(R.tex[1] * SCALE);
  {
    const g = base.getContext('2d');
    g.drawImage(R.map.image, 0, 0, base.width, base.height);
    g.setTransform(SCALE, 0, 0, SCALE, -R.x0 * SCALE, -R.z0 * SCALE);
    for (const kind of [3, 2, 1, 0]) {
      g.strokeStyle = ['#d9822b', '#fff', '#fff', '#eee'][kind];
      g.lineWidth = [3, 2.2, 1.6, 0.8][kind] / SCALE;
      g.beginPath();
      for (const [k, , packed] of R.roads) {
        if (k !== kind) continue;
        const p = unpack(packed);
        g.moveTo(p[0], p[1]);
        for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
      }
      g.stroke();
    }
    if (rete) {
      g.strokeStyle = '#333'; g.lineWidth = 1.2 / SCALE; g.beginPath();
      for (const [ax, az, bx, bz] of rete.segmenti) { g.moveTo(ax, az); g.lineTo(bx, bz); }
      g.stroke();
    }
    for (const l of R.linee) tratteggia(g, l.punti, l.spessore * 1.6 / SCALE, l.colore);
  }
  controllaTele(base);
  const toMap = (x, z) => [(x - R.x0) * SCALE, (z - R.z0) * SCALE];
  function marker(g, x, y, angle, size) {
    g.save(); g.translate(x, y); g.rotate(angle);
    g.fillStyle = '#c8102e'; g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -size); g.lineTo(size * 0.7, size * 0.8); g.lineTo(0, size * 0.4); g.lineTo(-size * 0.7, size * 0.8); g.closePath();
    g.stroke(); g.fill(); g.restore();
  }
  const mini = $('minimap').getContext('2d');
  // In città la carta è troppo grossolana: la minimappa si disegna dai dati della città, molto più
  // vicina. Si tiene pronto un riquadro largo il doppio di quel che si vede, rifatto quando si esce
  const presso = Object.assign(document.createElement('canvas'), { width: 520, height: 520 });
  let pressoDi = null, pressoLargo = 0, pressoX = 0, pressoZ = 0;
  function disegnaPresso(c, x, z, largo) {
    const g = presso.getContext('2d'), s = 260 / largo;
    pressoDi = c; pressoLargo = largo; pressoX = x; pressoZ = z;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#e9e6dc'; g.fillRect(0, 0, 520, 520);
    g.setTransform(s, 0, 0, s, 260 - x * s, 260 - z * s);
    g.lineCap = g.lineJoin = 'round';
    const qui = b => b[2] > x - largo && b[0] < x + largo && b[3] > z - largo && b[1] < z + largo;
    const traccia = p => { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); };
    const riempi = (anelli, colore) => { g.fillStyle = colore; g.beginPath(); for (const a of anelli) { traccia(a); g.closePath(); } g.fill('evenodd'); };
    const linea = (p, w, colore) => { g.strokeStyle = colore; g.lineWidth = w; g.beginPath(); traccia(p); g.stroke(); };
    for (const a of c.areas) if (a.kind !== 'field' && a.kind !== 'paved' && qui(a.box)) riempi(a.rings, a.kind === 'water' ? '#8fbcd8' : a.kind === 'sand' ? '#efe2bd' : '#bfd8a8');
    for (const b of c.buildings) if (!b.skip && qui(b.box)) riempi([b.rings[0]], '#c9bba9');
    for (const w of c.waterways) if (qui(w.box)) linea(w.pts, w.w, '#8fbcd8');
    for (const r of c.roads) if (r.type < 5 && qui(r.box)) linea(r.pts, r.type < 2 ? 14 : 7, r.type < 2 ? '#e0a44c' : '#ffffff');
    for (const r of c.rails) if (qui(r.box)) linea(r.pts, 4, '#555');
    if (largo < 1000) nomiVie(g, c, x, z, s, qui);
  }
  // i nomi delle vie, lungo la strada: uno per via, prima quelle vicine, senza sovrapporsi
  function nomiVie(g, c, x, z, s, qui) {
    const tratti = new Map();
    for (const r of c.roads) {
      const nome = c.names?.[r.name];
      if (!nome || r.type >= 5 || !qui(r.box)) continue;
      const p = r.pts;
      for (let i = 0; i + 3 < p.length; i += 2) {
        // un punto e una direzione: il tratto più lungo e vicino di ogni via
        const u = (p[i] + p[i + 2]) / 2, v = (p[i + 1] + p[i + 3]) / 2, d = Math.hypot(u - x, v - z);
        const voto = d - Math.min(60, Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1])) * 1.5;
        if (!(voto >= tratti.get(nome)?.voto)) tratti.set(nome, { voto, u, v, a: Math.atan2(p[i + 3] - p[i + 1], p[i + 2] - p[i]) });
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.font = 'bold 19px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 5; g.strokeStyle = '#fff'; g.fillStyle = '#222';
    const presi = [];
    for (const [nome, t] of [...tratti].sort((a, b) => a[1].voto - b[1].voto)) {
      const corto = nome.replace(/^Via /, 'v. ').replace(/^Viale /, 'v.le ').replace(/^Piazzale /, 'p.le ').replace(/^Piazza /, 'p.za ').replace(/^Vicolo /, 'vic. ');
      const cx = 260 + (t.u - x) * s, cy = 260 + (t.v - z) * s;
      if (cx < 40 || cx > 480 || cy < 40 || cy > 480) continue;
      let a = t.a;
      if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;        // mai a testa in giù
      // l'ingombro, a cerchi lungo la scritta
      const w = g.measureText(corto).width, cerchi = [];
      for (let k = -w / 2 + 10; k <= w / 2; k += 20) cerchi.push([cx + Math.cos(a) * k, cy + Math.sin(a) * k]);
      if (cerchi.some(([p, q]) => presi.some(([m, n]) => Math.hypot(p - m, q - n) < 24))) continue;
      presi.push(...cerchi);
      g.save(); g.translate(cx, cy); g.rotate(a); g.strokeText(corto, 0, 0); g.fillText(corto, 0, 0); g.restore();
    }
  }
  // Anche fuori città: la carta ingrandita sgrana, quindi strade, binari e nomi dei paesi si
  // ridisegnano nel riquadro, alla misura della minimappa (coordinate della carta)
  let strade = null;
  function disegnaFuori(x, z, s) {
    const g = presso.getContext('2d'), mezzo_ = 260 / s;
    pressoDi = 'carta'; pressoLargo = s; pressoX = x; pressoZ = z;
    strade ||= R.roads.map(([k, , packed]) => {
      const p = unpack(packed);
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
      for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); }
      return { k, p, box: [a, b, c, d] };
    }).sort((a, b) => b.k - a.k);       // prima le piccole, le grandi sopra
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#e9e6dc'; g.fillRect(0, 0, 520, 520);
    g.setTransform(s, 0, 0, s, 260 - x * s, 260 - z * s);
    g.lineCap = g.lineJoin = 'round';
    // della carta solo il pezzo che serve: ridisegnarla tutta faceva scattare il gioco
    const img = R.map.image, px = img.width / R.tex[0];
    g.drawImage(img, (x - mezzo_ - R.x0) * px, (z - mezzo_ - R.z0) * px, 2 * mezzo_ * px, 2 * mezzo_ * px, x - mezzo_, z - mezzo_, 2 * mezzo_, 2 * mezzo_);
    const qui = ([a, b, c, d]) => c > x - mezzo_ && a < x + mezzo_ && d > z - mezzo_ && b < z + mezzo_;
    let tipo = null;
    for (const { k, p, box } of strade) {
      if (!qui(box)) continue;
      if (k !== tipo) {
        if (tipo !== null) g.stroke();
        tipo = k;
        g.strokeStyle = ['#d9822b', '#fff', '#fff', '#eee'][k];
        g.lineWidth = [9, 7, 5, 2.5][k] / s;
        g.beginPath();
      }
      g.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    }
    if (tipo !== null) g.stroke();
    if (rete) {
      g.strokeStyle = '#444'; g.lineWidth = 3 / s; g.beginPath();
      for (const [ax, az, bx, bz] of rete.segmenti) if (qui([Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)])) { g.moveTo(ax, az); g.lineTo(bx, bz); }
      g.stroke();
    }
    for (const l of R.linee) tratteggia(g, l.punti, 3 / s, l.colore);
    // i nomi dei paesi, prima le città, senza sovrapporsi
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 5; g.strokeStyle = '#fff'; g.fillStyle = '#222';
    const presi = [];
    for (const { nome, u, v, grande } of [...towns.map(t => ({ nome: t.name, u: t.x, v: t.z, grande: true })), ...villages.map(p => ({ nome: p.name, u: p.x, v: p.z }))]) {
      const cx = 260 + (u - x) * s, cy = 260 + (v - z) * s;
      if (cx < 30 || cx > 490 || cy < 30 || cy > 490) continue;
      g.font = `bold ${grande ? 23 : 19}px system-ui, sans-serif`;
      const w = g.measureText(nome).width / 2;
      if (presi.some(([m, n, q]) => Math.abs(cx - m) < w + q && Math.abs(cy - n) < 24)) continue;
      presi.push([cx, cy, w + 4]);
      g.strokeText(nome, cx, cy); g.fillText(nome, cx, cy);
    }
  }
  function drawMini() {
    const size = mini.canvas.width, zoom = 4;
    // fuori dai confini del comune i dati della città non hanno niente: lì si usa la carta
    const c = unica?.dentro && profondita(unica.id, ...lonLat(wx(ride.x), wz(ride.z))) > 0 && unica.stato.citta;
    if (c) {
      const largo = ride.flies ? 1600 : 420, s = 260 / largo;           // metri inquadrati, da un bordo all'altro
      if (c !== pressoDi || largo !== pressoLargo || Math.max(Math.abs(ride.x - pressoX), Math.abs(ride.z - pressoZ)) > largo * 0.3) disegnaPresso(c, ride.x, ride.z, largo);
      mini.fillStyle = '#e9e6dc'; mini.fillRect(0, 0, size, size);
      mini.drawImage(presso, size / 2 - 260 - (ride.x - pressoX) * s, size / 2 - 260 - (ride.z - pressoZ) * s);
      const { position: o, scale: { x: k } } = unica.stato.gruppo;
      navi?.sullaMappa(mini, (x, z) => [size / 2 + ((x - o.x) / k - ride.x) * s, size / 2 + (z - o.z - ride.z) * s], 6);
      gioco.mappa?.(mini, (x, z) => [size / 2 + (x - ride.x) * s, size / 2 + (z - ride.z) * s]);       // coordinate della città
      vivo?.sullaMappa(mini, (x, z) => [size / 2 + (x - ride.x) * s, size / 2 + (z - ride.z) * s], 6);
      return marker(mini, size / 2, size / 2, Math.PI - ride.heading, 10);
    }
    const gx = wx(ride.x), gz = wz(ride.z), [px, py] = toMap(gx, gz), s = SCALE * zoom;
    if (pressoDi !== 'carta' || pressoLargo !== s || Math.max(Math.abs(gx - pressoX), Math.abs(gz - pressoZ)) * s > 130) disegnaFuori(gx, gz, s);
    mini.fillStyle = '#e9e6dc'; mini.fillRect(0, 0, size, size);
    mini.drawImage(presso, size / 2 - 260 - (gx - pressoX) * s, size / 2 - 260 - (gz - pressoZ) * s);
    navi?.sullaMappa(mini, (x, z) => { const [u, v] = toMap(x, z); return [size / 2 + (u - px) * zoom, size / 2 + (v - py) * zoom]; }, 6);
    marker(mini, size / 2, size / 2, Math.PI - ride.heading, 10);
  }
  const big = $('bigcanvas');
  function toggleMap() {
    $('bigmap').hidden = !$('bigmap').hidden;
    navi?.chiudiScelta();
    if ($('bigmap').hidden) return;
    big.width = base.width; big.height = base.height;
    const g = big.getContext('2d');
    g.drawImage(base, 0, 0);
    g.font = 'bold 30px system-ui'; g.lineWidth = 6; g.strokeStyle = '#fff'; g.fillStyle = '#222';
    for (const p of places) {
      const [x, y] = toMap(p.x, p.z);
      g.strokeText(p.name, x + 12, y); g.fillText(p.name, x + 12, y);
      g.fillStyle = p.id ? '#c8102e' : '#222';
      g.beginPath(); g.arc(x, y, p.id ? 10 : 6, 0, 7); g.fill();
      g.fillStyle = '#222';
    }
    navi?.sullaMappa(g, toMap, 8);
    marker(g, ...toMap(wx(ride.x), wz(ride.z)), Math.PI - ride.heading, 26);
    const [cx, cy] = toMap(wx(ride.x), wz(ride.z)), box = $('bigscroll');
    box.scrollLeft = cx - box.clientWidth / 2;
    box.scrollTop = cy - box.clientHeight / 2;
  }
  $('minimap').onclick = toggleMap;
  $('closemap').onclick = toggleMap;
  big.onclick = e => {
    if (giro && giro.active) return;      // durante il giro a tempo non ci si teletrasporta
    if (gioco.attivo) return toast('In modalità gioco non ci si teletrasporta');
    const r = big.getBoundingClientRect();
    const x = (e.clientX - r.left) * big.width / r.width / SCALE + R.x0, z = (e.clientY - r.top) * big.height / r.height / SCALE + R.z0;
    const subito = () => { teleport(x, z); toggleMap(); };
    if (navi) navi.tocco(x, z, subito); else subito();
  };
  // il navigatore, per ora in prova: friuli.html?prova=navigatore
  // (null e non false: con false "navi?.aggiorna()" si rompe e ferma il gioco)
  const navi = new URLSearchParams(location.search).get('prova') !== 'navigatore' ? null : creaNavigatore({
    scene, R, xy, unica, unpack, avviso: (t, ms) => toast(t, ms), apriCarta: toggleMap,
    stato: () => ({
      x: wx(ride.x), z: wz(ride.z), heading: ride.heading, speed: Math.abs(ride.speed) * speedUp, mezzo,
      flies: !!ride.flies || !!ride.barca, agl: ride.y - city.ground(ride.x, ride.z), binario: !!ride.sulBinario,
    }),
  });

  let toastTimer;
  function toast(text, ms = 2500) {
    $('toast').textContent = text;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, ms);
  }

  // cielo vero: ora e meteo della città più vicina
  const cielo = atmosfera({ scene, sky, hemi, sun, dir: sun.position, luogo: 'udine', chiaroNotte: grafica.GRAFICA ? 1.3 : 1.7, avviso: text => toast(text) });

  // sotto la montagna non c'è niente da disegnare: un velo scuro, con i comandi sopra
  const galleria = Object.assign(document.createElement('div'), { textContent: 'In galleria', hidden: true });
  galleria.style.cssText = 'position:fixed;inset:0;background:#0b0c10f2;color:#ffd34d;font:700 20px system-ui;text-align:center;padding-top:44vh;box-sizing:border-box;pointer-events:none';
  $('view').after(galleria);
  galleria.setAttribute('aria-live', 'polite');

  // in prova: riprese da film e suoni d'ambiente
  const film = creaFilm(camera), suoni = creaSuoni();
  const ombre = creaOmbre({ renderer, sun, prova: grafica.GRAFICA });
  // solo con la grafica nuova in prova e sul telefono: la risoluzione segue i tempi di fotogramma
  const fluido = creaFluido(renderer, {
    attivo: (FACCIATE || TETTI || !!ombre) && matchMedia('(pointer: coarse)').matches
      && new URLSearchParams(location.search).get('fluido') !== 'no',
  });
  const fps = creaFps({
    renderer, sun, scene, fluido,
    stato: () => ({
      unica, world: unica?.pronta ? unica.stato.world : null,
      dove: `${$('street')?.textContent || '?'} (${Math.round(wx(ride.x))},${Math.round(wz(ride.z))}) ${mezzo} ${Math.round(Math.abs(ride.speed) * 3.6)}km/h${ride.flies && ride.city ? ` quota ${Math.round(ride.y - ride.city.height(ride.x, ride.z))}m rotta ${((540 - Math.round(ride.heading * 180 / Math.PI)) % 360 + 360) % 360}°` : ''}`,
    }),
  });

  // ---- ciclo di gioco
  const camTarget = new THREE.Vector3();
  let prima = null;
  function placeCamera(dt) {
    // in volo la telecamera si sposta insieme al mezzo, sennò a velocità vera resterebbe indietro
    if (camPos && prima && ride.flies) { camPos.x += ride.x - prima[0]; camPos.y += ride.y - prima[1]; camPos.z += ride.z - prima[2]; }
    prima = [ride.x, ride.y, ride.z];
    const y = ride.y, fx = Math.sin(ride.heading), fz = Math.cos(ride.heading);
    ride.model.root.visible = viewMode > 0;
    pin(viewMode === 2, ride.x, ride.y, ride.z);
    cockpit.root.visible = viewMode === 0 && ride === bike;
    MEZZI.auto.ride.cabin.visible = viewMode === 0 && ride === MEZZI.auto.ride;
    MEZZI.aereo.ride.cabin.visible = viewMode === 0 && ride === MEZZI.aereo.ride;
    MEZZI.frecce.ride.cabin.visible = viewMode === 0 && ride === MEZZI.frecce.ride;
    MEZZI.babbo.ride.cabin.visible = viewMode === 0 && ride === MEZZI.babbo.ride;
    for (const id of ['motostrada', 'motocross', 'navicella', 'corvo', 'deltaplano', 'parapendio', 'paracadute', 'corriera', 'treno', ...BARCHE_IDS]) if (MEZZI[id]) MEZZI[id].ride.cabin.visible = viewMode === 0 && ride === MEZZI[id].ride;
    if (ride.aim?.(camera, viewMode, dt)) { camPos = null; return; }
    if (viewMode === 0) {
      camera.position.set(ride.x + fx * (ride.muso || 0), y + ride.eye, ride.z + fz * (ride.muso || 0));
      const ahead = ride.yoke ? y - 1.2 + 12 * ride.vy / Math.max(20, ride.speed) : ride.flies ? y - 1.6
        : y + Math.max(-2, Math.min(2, city.ground(ride.x + fx * 12, ride.z + fz * 12) - city.ground(ride.x, ride.z)));
      camera.lookAt(ride.x + fx * (12 + (ride.muso || 0)), ahead + 0.7, ride.z + fz * (12 + (ride.muso || 0)));
      // in barca (e in auto con l'assetto) l'orizzonte sale, scende e rolla
      if (ride.barca || ride.assetto || ride.dondola) camera.rotateX(-ride.becco * 0.5), camera.rotateZ(-ride.rollio * 0.5);
      camera.rotateZ(-ride.lean * 0.35);
      camPos = null;
      return;
    }
    // in città, a terra: dall'alto più da vicino, e se un muro si mette in mezzo la telecamera si avvicina
    const inCitta = unica?.dentro && !ride.flies;          // (il treno è lungo: i muri non lo stringono)
    const full = viewMode === 2 ? (inCitta ? 38 : 190) : ride.chase.dist;
    let dist = full;
    const bx = -fx * full, bz = -fz * full;
    for (const w of inCitta && viewMode === 1 && !ride.lontana ? city.walls.near(ride.x + bx / 2, ride.z + bz / 2, full / 2 + 1) : []) {
      const [ax, az, cx, cz] = w;
      const den = bx * (cz - az) - bz * (cx - ax);
      if (w.step || Math.abs(den) < 1e-6) continue;
      const t = ((ax - ride.x) * (cz - az) - (az - ride.z) * (cx - ax)) / den;
      const u = ((ax - ride.x) * bz - (az - ride.z) * bx) / den;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) dist = Math.min(dist, Math.max(1.6, t * full - 0.4));
    }
    const high = (viewMode === 2 ? (inCitta ? 68 : 230) : ride.chase.height) + (viewMode === 1 ? (full - dist) * 0.35 : 0);
    const x = ride.x - fx * dist, z = ride.z - fz * dist;
    const want = new THREE.Vector3(x, Math.max(y, city.ground(x, z) + (inCitta ? 0 : 1)) + high, z);
    // col tempo accelerato la telecamera non deve restare indietro
    if (!camPos) camPos = want.clone();
    camPos.lerp(want, 1 - Math.exp(-dt * 6 * speedUp));      // (in volo è già stata spostata col mezzo)
    camera.position.copy(camPos);
    camTarget.set(ride.x + fx * (viewMode === 2 ? 40 : 4), y + 1.2, ride.z + fz * (viewMode === 2 ? 40 : 4));
    camera.lookAt(camTarget);
  }

  let last = performance.now(), hudTime = 1, there = null, controllo = 0;
  function frame(now) {
    requestAnimationFrame(frame);       // per primo: un errore in un fotogramma non deve bloccare il gioco
    if (fps?.salta(now - last)) return;  // limite a 30 e pause del misuratore
    // versione leggera: 30 fps fissi dall'inizio, a terra e in volo, così il telefono non arriva a
    // rallentare da solo (in volo il disegno resta pieno). La prova automatica la spegne dal mondo
    const trenta = unica?.stato.world?.leggera ?? LEGGERA;
    if (trenta && now - last < 30) return;
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));      // il primo fotogramma può avere un orario precedente
    const passo = now - last, inizio = performance.now();
    last = now;
    if (playing && $('bigmap').hidden && !navi?.aperto && !gioco.pausa && !inPartenza()) {
      const steer = Math.max(-1, Math.min(1, (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0) + stick.steer));
      const key = (...codes) => codes.some(c => keys.has(c));
      ride.slow = piano;
      const input = comandi.completa(ride.yoke ? {
        steer, slow: piano,
        pitch: Math.max(-1, Math.min(1, (key('KeyS', 'ArrowDown') ? 1 : 0) - (key('KeyW', 'ArrowUp') ? 1 : 0) + stick.pull)),
        trick: down('KeyK'),
        pedal: touch.has('KeyW') || key('KeyE', 'Space', 'PageUp') || down('ShiftLeft', 'ShiftRight'),      // TURBO basta da solo
        brake: touch.has('KeyS') || key('KeyQ', 'PageDown'),
        sprint: down('ShiftLeft', 'ShiftRight'),
      } : {
        steer, slow: piano,
        // TURBO da solo porta avanti; in elicottero non mentre si sale, si scende o si va indietro
        pedal: down('KeyW', 'ArrowUp') || (ride.flies
          ? down('ShiftLeft', 'ShiftRight') && !down('Space', 'KeyE', 'PageUp', 'KeyQ', 'PageDown', 'KeyS', 'ArrowDown')
          : touch.has('ShiftLeft')),
        brake: down('KeyS', 'ArrowDown') || !ride.flies && !ride.skids && down('Space'),
        hand: !!ride.skids && down('Space'),
        jump: down('KeyJ'),
        trick: down('KeyK'), tira: stick.pull, su: key('KeyW', 'ArrowUp'), giu: down('KeyS', 'ArrowDown'),
        up: down('Space', 'KeyE', 'PageUp'),
        down: down('KeyQ', 'PageDown'),
        sprint: down('ShiftLeft', 'ShiftRight'),
      }, ride);
      // salendo, scendendo o parlando i comandi non muovono niente
      for (let k = 0; k < speedUp; k++) ride.update(dt, vivo?.blocca ? { steer: 0, pitch: 0 } : input);
      if (ride.message) { toast(ride.message, 2500); ride.message = null; }
      gioco.fotogramma?.(dt);
      if ((controllo += dt * speedUp) > 0.2) { controllo = 0; ingresso(); }
    }
    const spostato = unica?.aggiorna(ride, { dt: playing ? dt : 0, mezzo, camera });
    if (unica) document.body.dataset.citta = unica.dentro ? unica.id : '';     // per il contatore
    if (spostato) {
      if (camPos) spostato(camPos);
      prima = null;
    }
    if (giro && giro.active) {
      if (unica.id !== 'udine' || profondita('udine', ...lonLat(wx(ride.x), wz(ride.z))) < -500) { giro.stop(); toast('Giro interrotto: sei uscito da Udine'); }
      else if (playing && unica.dentro) giro.update(dt, ride);
    }
    if (playing) navi?.aggiorna(dt);
    // in modalità gioco le missioni per tutti tacciono: comanda l'altra storia
    if (vivo && !!gioco.attivo !== vivoZitto) {
      vivoZitto = !!gioco.attivo;
      if (vivoZitto) { vivoPrima = vivo.acceso; vivo.attiva(false); } else if (vivoPrima) vivo.attiva(true);
    }
    vivo?.aggiorna(dt, { gioco: playing && !giro?.active });
    const gx = wx(ride.x), gz = wz(ride.z);
    updateRelief(gx, gz);
    updateDetail(gx, gz);
    updateTrees(gx, gz);
    if (CON_OMBRA.has(mezzo)) contatto(ride, city);
    placeCamera(dt);
    if (viewMode === 0 && ride.yoke) camera.rotateX(-Cabina.chino(innerWidth, innerHeight));
    occhi.applica(dt, ride, viewMode === 0, null, city.ground);
    if (film || suoni) {
      const qui = unica?.dentro ? unica.id : '', guida = playing && $('menu').hidden;
      film?.muovi(dt, { ride, guida, fuori: viewMode > 0 && !ride.yoke, citta: qui, muri: qui && !ride.flies ? city.walls : null, suolo: city.ground });
      suoni?.muovi(dt, { guida, citta: qui, velocita: ride.speed, alto: ride.flies ? ride.y - city.ground(ride.x, ride.z) : 0 });
    }
    if (ride.yoke && ride.cabin.visible) {
      const suolo = ride.y - city.ground(ride.x, ride.z);
      ride.cabin.aggiorna(dt, camera, innerWidth, innerHeight, letture(ride, city.altitude(ride.x, ride.z) + suolo, suolo));
    }
    if (rete) {
      const buio = ride.sulBinario && ride.inGalleria;
      if (buio !== !galleria.hidden) galleria.hidden = !buio;
    }
    cockpit.update(ride.steer, Math.round(Math.abs(ride.speed) * 3.6), Math.sin(ride.distance * 2.4) * 0.003, camera.aspect);
    cielo.muovi(dt, unica ? { x: gx, y: unica.y(ride.y), z: gz, heading: ride.heading } : ride, camera, unica ? unica.y(city.ground(ride.x, ride.z)) : city.ground(ride.x, ride.z));
    luceRiflessi(hemi.intensity / 1.9);
    camera.getWorldPosition(sky.position);
    scegliCartelli(camera, innerWidth, innerHeight, gx, gz, cartelli);
    // a terra dentro una città i cartelli coprono le case: si vedono solo volando o fuori
    if (unica?.dentro && !ride.flies) for (const c of cartelli) c.sprite.visible = false;
    if (grafica.GRAFICA) {
      const dentro = unica?.dentro, sotto = city.ground(ride.x, ride.z);
      grafica.prima(dt, {
        camera, world: unica?.pronta ? unica.stato.world : null, gruppo: unica?.stato.gruppo,
        giocatore: { x: gx, y: unica ? unica.y(ride.y) : ride.y, z: gz }, suolo: dentro ? unica.y(sotto) : sotto,
      });
    }
    ombre?.prima({
      punto: { x: gx, y: unica ? unica.y(ride.y) : ride.y, z: gz }, avanti: ride.heading, velocita: Math.abs(ride.speed),
      world: unica?.pronta ? unica.stato.world : null, gruppo: unica?.stato.gruppo, dentro: !!unica?.dentro,
    });
    if (ride.scossa) camera.rotateZ((Math.random() - 0.5) * 0.06 * ride.scossa), camera.rotateX((Math.random() - 0.5) * 0.05 * ride.scossa);   // lo scossone di un urto
    const primaDelDisegno = performance.now();
    renderer.render(scene, camera);
    const disegno = performance.now() - primaDelDisegno;
    ombre?.dopo();
    grafica.dopo();
    if (!fps?.limite && !trenta) fluido?.fotogramma(passo);   // a 30 voluti la nitidezza non si tocca
    fps?.fotogramma(passo, performance.now() - inizio, disegno);
    if ((hudTime += dt) > 0.15) {
      hudTime = 0;
      $('speed').textContent = Math.round(Math.abs(ride.speed) * 3.6);
      $('km').textContent = (ride.distance / 1000).toFixed(2);
      // in galleria conta la quota del treno, non quella della montagna che ha sopra
      $('alt').textContent = Math.round(rete && ride.sulBinario && ride.inGalleria ? unica.y(ride.object.position.y) : city.altitude(ride.x, ride.z) + (ride.flies ? ride.y - city.height(ride.x, ride.z) : 0));
      const r = city.nearestRoad(ride.x, ride.z, 30, o => city.names[o.name]);
      $('street').textContent = r ? city.names[r.road.name] : '';
      let closest = null;
      for (const v of villages) {
        const d = Math.hypot(v.x - gx, v.z - gz);
        if (!closest || d < closest.d) closest = { v, d };
        if (d < 9000 && !v.sprite) {
          v.sprite = label(v.name, false);
          v.sprite.position.set(v.x, ground(v.x, v.z) + 70, v.z);
          scene.add(v.sprite);
          cartelli.push({ sprite: v.sprite, nome: v.name, tipo: 'paese' });
        }
      }
      // col tempo accelerato si arriva prima: conta la velocità con cui ci si sposta davvero
      for (const t of towns) t.sprite.userData.sotto(quantoManca(Math.hypot(t.x - gx, t.z - gz), Math.abs(ride.speed) * speedUp));
      let prossima = towns[0];
      for (const t of towns) if (Math.hypot(t.x - gx, t.z - gz) < Math.hypot(prossima.x - gx, prossima.z - gz)) prossima = t;
      cielo.luogo(prossima.id);
      there = towns.find(t => Math.hypot(t.x - gx, t.z - gz) < 1100) || null;
      $('cross').textContent = there ? `sei a ${there.name}` : closest && closest.d < 4000 ? `vicino a ${closest.v.name}` : '';
      $('enter').hidden = !there || !playing || UNICA?.includes(there.id) || !!ride.barca;
      if (there) $('enter').textContent = `Entra a ${there.name} ▶`;
      drawMini();
    }
  }
  // "Entra a ...": dove si è adesso, oppure uno dei punti di partenza della città
  $('enter').onclick = () => {
    if (!there) return;
    const { id, name } = there;
    playing = false;
    keys.clear(); touch.clear();
    const entra = punto => {
      $('scegli').hidden = true;
      const [lon, lat] = lonLat(wx(ride.x), wz(ride.z));
      playing = true;         // si continua a girare finché la città non è pronta
      if (!passa(id, { ...stato(ride, mezzo, lon, lat, ride.y - city.ground(ride.x, ride.z)), punto, vista: viewMode, turbo: speedUp }, true)) location.href = `index.html?unica=no&${id === 'udine' ? '' : `luogo=${id}&`}mezzo=${mezzo}${punto ? `&da=${punto}` : ''}&vai=1`;
    };
    const bottone = (testo, classe, fai) => Object.assign(document.createElement('button'), { type: 'button', textContent: testo, className: classe, onclick: fai });
    $('scegli-titolo').textContent = `Entra a ${name}`;
    $('scegli-punti').replaceChildren(bottone('📍 Dove mi trovo', 'primary', () => entra('')),
      ...punti(id).map(([nome, punto]) => bottone(nome, '', () => entra(punto))),
      bottone('Annulla', 'back', () => { $('scegli').hidden = true; playing = true; }));
    $('scegli').hidden = false;
  };

  const go = start => {
    if (giro) giro.stop();
    gioco.esci?.();       // ripartendo dal menu si torna all'esplorazione
    choose($('vehicle').value, false);
    start();
    $('menu').hidden = true;
    playing = true;
    document.activeElement?.blur();
  };
  const at = i => () => { const p = places[i]; if (p.id) leave(p); else teleport(p.x, p.z); };
  $('free').onclick = () => {
    const p = places[+$('place').value];
    if (!inCitta()) return go(at(+$('place').value));
    // Grado e Udine stanno qui dentro: si parte senza cambiare pagina
    if (UNICA?.includes(p.id)) return dentroLaCarta(p, $('spot').value);
    location.href = `index.html?unica=no&${p.id === 'udine' ? '' : `luogo=${p.id}&`}mezzo=${$('vehicle').value}&da=${$('spot').value}&vai=1`;
  };

  if (bottoneGiro) bottoneGiro.onclick = async () => {
    const p = places.find(p => p.id === 'udine');
    await dentroLaCarta(p, sigla(partenze('udine')[0].nome));
    if (unica.id !== 'udine' || !unica.pronta) return;
    const citta = unica.stato.citta;
    giro.begin(TAPPE.map(i => {
      const [name, lon, lat, facing] = LUOGHI.udine.luoghi[i];
      return { name, ...unica.luogo(lon, lat, facing) };
    }), (x, z) => citta.height(x, z));
  };

  async function dentroLaCarta(p, punto) {
    const solo = speciali();
    const [, lon, lat, facing] = (solo ? solo[p.id].map(s => [...s, 0]) : LUOGHI[p.id].luoghi).find(([nome]) => sigla(nome) === punto);
    const [x, z] = xy(lon, lat), bottone = $('free'), testo = bottone.textContent;
    bottone.disabled = true;
    bottone.textContent = 'Carico la città…';
    choose($('vehicle').value, false);
    teleport(x, z, facing, true);       // ci si sposta subito: è da lì che si capisce quale città preparare
    try {
      await unica.carica(x, z);
    } catch (e) {
      console.warn(e);                  // non si è caricata: la pagina della città, come prima
      location.href = `index.html?unica=no&${p.id === 'udine' ? '' : `luogo=${p.id}&`}mezzo=${$('vehicle').value}&da=${punto}&vai=1`;
      return;
    } finally {
      bottone.disabled = false;
      bottone.textContent = testo;
    }
    // con una direzione assegnata il punto è quello esatto, sennò si cerca la strada
    const q = facing !== undefined ? { x, z, heading: facing } : unica.partenza(lon, lat);
    go(() => teleport(q.x, q.z, q.heading, true));
  }

  // ---- modalità gioco: quello che può toccare
  if (unica) modalita({
    gioco, unica, quadro, mezzi: MEZZI, avviso: (testo, ms) => toast(testo, ms),
    get ride() { return ride; },
    get mezzo() { return mezzo; },
    cambia: id => choose(id),
    get traffico() { return unica.traffico; },
    // in centro a Udine, col mezzo chiesto
    async parti(id) {
      gioco.esci?.();
      $('menu').hidden = false;
      $('vehicle').value = id;
      speedUp = 1; $('btn-fast').textContent = '⏩ ×1';
      await dentroLaCarta(places.find(p => p.id === 'udine'), sigla(partenze('udine')[0].nome));
    },
    // un punto della città (coordinate sue) con la direzione: ci si va subito
    porta(x, z, heading) { teleport(unica.stato.gruppo.position.x + x * unica.stato.gruppo.scale.x, unica.stato.gruppo.position.z + z, heading, true); },
  });

  const query = new URLSearchParams(location.search);
  if (Object.hasOwn(MEZZI, query.get('mezzo'))) $('vehicle').value = query.get('mezzo');
  const from = places.findIndex(p => p.id && p.id === query.get('da'));
  // link condiviso; "citta" è quello che resta dei vecchi link alla pagina di una città
  const punto = places.findIndex(p => query.has('citta') ? p.id === query.get('citta') : sigla(p.name) === query.get('punto'));
  $('place').value = Math.max(0, punto >= 0 ? punto : from);
  // chi è appena uscito da una città di norma resta sulla carta
  riempiPunti(from >= 0 && punto < 0);
  riempiLuoghi();
  const chiesto = query.get('partenza');
  if ([...$('spot').options].some(o => o.value === chiesto)) $('spot').value = chiesto;
  condivisione($('share'), [$('vehicle'), $('place'), $('spot')], () => {
    const p = places[+$('place').value], partenza = inCitta();
    return { params: { mezzo: $('vehicle').value, punto: sigla(p.name), ...partenza && { partenza } }, mezzo: $('vehicle').value, dove: `${p.name}, in Friuli` };
  });
  choose($('vehicle').value, false);
  at(+$('place').value)();
  $('loading').hidden = true;
  $('start').hidden = false;
  if (IN_ANTICIPO) {
    // si disegna già una volta il posto d'arrivo (il telefono prepara grafica e immagini), poi si aspetta
    const [x, z] = xy(ARRIVO.lon, ARRIVO.lat), h = ARRIVO.heading;
    choose(ARRIVO.mezzo, false);
    ride.place(x, z, h);
    updateRelief(x, z);
    updateDetail(x, z, 9);
    camera.position.set(x - Math.sin(h) * 12, ground(x, z) + 6 + (ARRIVO.agl || 0), z - Math.cos(h) * 12);
    camera.lookAt(x, ground(x, z) + (ARRIVO.agl || 0), z);
    await riscalda(renderer, scene, camera);
    await attesa();
  }
  if (ARRIVO) {
    // usciti da una città: stesso punto, stessa direzione e velocità
    let [x, z] = xy(ARRIVO.lon, ARRIVO.lat), heading = ARRIVO.heading;
    choose(ARRIVO.mezzo, false);
    if (!ride.flies) {
      const r = city.nearestRoad(x, z, 150, r => r.kind > 0);
      if (r) { x = r.x; z = r.z; heading = verso(r.heading, heading); }
    }
    ride.place(x, z, heading);
    camPos = null;
    treesAt = null;
    updateRelief(x, z);
    updateDetail(x, z, 9);
    riprendi(ride, ARRIVO, ground(x, z));
    if (unica) await unica.carica(x, z).catch(e => console.warn(e));
    // tornando subito indietro si rientra, ma solo andando più dentro di dove si è usciti
    soglie = { [ARRIVO.da]: Math.min(300, Math.max(170, profondita(ARRIVO.da, ARRIVO.lon, ARRIVO.lat) + 50)) };
    speedUp = ARRIVO.turbo || 1;
    $('btn-fast').textContent = `⏩ ×${speedUp}`;
    viewMode = ARRIVO.vista ?? viewMode;
    $('menu').hidden = true;
    playing = true;
    toast('Sei sulla carta del Friuli');
    scopri();
  } else if (query.has('citta') && query.has('vai')) $('free').click();
  else if (from >= 0 && query.has('mezzo')) go(at(from));
  requestAnimationFrame(frame);
  window.avvio?.fine();
  window.gioco = { vivo, navi, unica, city, R, choose, get ride() { return ride; }, teleport, places, renderer, scene, camera, view: v => { viewMode = v; camPos = null; }, play: () => go(at(+$('place').value)) };
}

start().catch(e => {
  console.error(e);
  document.documentElement.classList.remove('arrivo');
  $('loading').textContent = `Errore: ${e.message}`;
  window.avvio?.errore(e.message);
});
