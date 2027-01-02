import { planPortici, porticoCuts, photoPortici, aperta, kept, PORTICI, DEPTH, ALTO } from './portici.js';
import { misuraIngombri } from './ingombri.js';
import { giacomoRise } from './sangiacomo.js';
import { streetLife } from './vita.js';
import { LATO, DIVISE, chiave } from './maglia.js';
import { passo, scavato, cuci } from './suolo.js';
import { affondo } from './controlli.js';
import { MONDO, segnaErrori } from './controlli-vista.js';
import { roggia } from './roggia.js';
import { bearzi } from './bearzi.js';
import { Lines } from './linee.js';
import { cividale } from './cividale.js';
import { gemona } from './gemona.js';
import { trieste } from './trieste.js';
import { grado } from './grado.js';
import { monumenti } from './monumenti.js';
import { ponti } from './ponti.js';
import { ospedale, PIAZZALE_OSPEDALE } from './ospedale.js';
import { pecile, STRISCE } from './pecile.js';
import { spazio35 } from './spazio35.js';
import { stadio, PIAZZALE, PARCHEGGI } from './stadio.js';
import { formaAuto, verniceTraffico } from './traffico-modelli.js';
import { AUTO, forma as formaMezzo, sosta } from './traffico-veri.js';
import { loggiaSanGiovanni } from './sangiovanni.js';
import { weather, contactMaterial, contact, sills } from './patina.js';
// Disegno della città a "tasselli" di 250 m, creati solo attorno al giocatore.
import { nearBelvedere, segmentDistance } from './data.js';
import * as THREE from '../vendor/three.module.min.js';
import { luci } from './meteo.js';
import { Mesh, oriented, roof, box, hash, rgb } from './geom.js';
import { landmarkOf, buildLandmark, piazza, arcadeRun } from './landmarks.js';
import { addPhotos, covered } from './photos.js';
import { addChiosco } from './chiosco.js';
import { ortoGLSL, ortoUniforms, ortoKey, ortoRoof } from './orto.js';
import { ondeggia } from './mare.js';
import { segniMare } from './segni.js';
import * as grafica from './grafica.js';
import { FACCIATE, VICINO, Facciate } from './facciate.js';
import { creaTetti, forma } from './tetti.js';
import { MERCATOVECCHIO, altezza } from './mercatovecchio.js';
import { LEGGERA, PROFILI } from './leggera.js';

// le città fuori Udine hanno anche i ponti sull'acqua (js/ponti.js)
const conPonti = (c, modelli) => M => { modelli(M); ponti(c, M); };
const CHUNK = 250;
const VIEW = 700;      // raggio dei tasselli visibili
const SHARP = 170;     // entro questo raggio il suolo è ad alta risoluzione
// Versione leggera per il telefono, in prova (&leggera=si): solo vicino le case sono intere e ci
// sono alberi, auto e lampioni; più in là case semplici (muri e tetto, come viste dall'alto)
const chiesta = new URLSearchParams(globalThis.location?.search ?? '');
// col misuratore si spezza comunque, perché la prova automatica la accende e la spegne al volo
const SPEZZA = LEGGERA || chiesta.get('fps') === '1';
const MINUTO = 0.02;         // metri quadri: un triangolo più piccolo a distanza non si vede
const HUGE = 90;       // lato oltre il quale un edificio non segue i tasselli
const MOBILE = matchMedia('(pointer: coarse)').matches;

// intonaci tipici: ocra, rosa, terra di Siena, crema, grigio caldo
const WALL_COLORS = ['#f0d3a4', '#eab08a', '#f7e7c4', '#de9274', '#f6d98f', '#f1e6d8',
  '#dcbb98', '#fbf1dd', '#e8b9a6', '#d5dccb', '#c9785c', '#ecd0b4'].map(rgb);
const ROOF_COLORS = ['#b4603f', '#c2704a', '#a35038', '#b87a55', '#99604a'].map(rgb);
const WHITE = rgb('#ffffff'), CORNICE = rgb('#d9d0bf'), CHIMNEY = rgb('#c8a184'), FLAT = rgb('#a39e96');
const CAR_COLORS = ['#e8e9ea', '#1d2127', '#9aa0a6', '#7b1f24', '#214a78', '#cfd2d6', '#3d4a3c'].map(rgb);
// vie con i portici
const STONE = rgb('#e3dccd'), INSIDE = rgb('#6e6255');


// Chioma: più "nuvole" di foglie con sfumature di verde
function crownGeometry() {
  const M = new Mesh();
  const blobs = [[0, 3.9, 0, 1.7], [1.1, 3.4, 0.4, 1.15], [-1, 3.5, -0.5, 1.2], [0.2, 5, -0.3, 1.1], [-0.3, 3.3, 1.05, 1]];
  blobs.forEach(([x, y, z, r], k) => {
    const g = new THREE.IcosahedronGeometry(r, 1).toNonIndexed(), p = g.attributes.position;
    for (let i = 0; i < p.count; i += 3) {
      const v = [0, 1, 2].map(j => {
        const a = new THREE.Vector3().fromBufferAttribute(p, i + j);
        const n = 0.82 + (hash(a.x * 31 + k, a.y * 17 + a.z * 53) % 36) / 100;   // bordo frastagliato
        return [x + a.x * n, y + a.y * n, z + a.z * n];
      });
      const c = new THREE.Color().setHSL(0.24, 0.42, 0.2 + (hash(i, k * 7) % 14) / 100 + (v[0][1] - 3) * 0.025);
      M.tri(v[0], v[1], v[2], c);
    }
  });
  return M.build(new THREE.MeshBasicMaterial()).geometry;
}

// Texture in scala reale calcolate dalla posizione: mattoni, pietra e coppi hanno
// la giusta misura su qualsiasi muro o falda.
function metricUV(material) {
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
}

// Suolo vicino: la maschera dice dove sono asfalto (rosso), porfido (verde) e
// lastre (blu), e lì si usa la foto a piena risoluzione invece del disegno.
function groundShader(material, detail, mask, orto) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      tMask: mask, tAsphalt: { value: detail.asphalt }, tCobble: { value: detail.cobble },
      tPaving: { value: detail.paving }, tGrass: { value: detail.grass }, tEarth: { value: detail.earth },
    });
    if (orto) Object.assign(shader.uniforms, ortoUniforms(orto));
    const at = name => `texture2D(t${name}, vGround / ${detail[name.toLowerCase()].userData.metres.toFixed(2)}).rgb`;
    shader.vertexShader = 'varying vec2 vGround;\nvarying float vQuota;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vGround = position.xz;\n vQuota = position.y;');
    shader.fragmentShader = 'uniform sampler2D tMask, tAsphalt, tCobble, tPaving, tGrass, tEarth;\nvarying vec2 vGround;\nvarying float vQuota;\nfloat pavimento = 0.0;\n'
      + (orto ? ortoGLSL(orto) : '')
      + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec3 m = texture2D(tMask, vMapUv).rgb;
        vec3 base = diffuseColor.rgb;
        pavimento = clamp(m.r + m.g + m.b, 0.0, 1.0);      // asfalto e selciati: al bordo non sfumano (js/unica.js)
        // prati: verde dominante; il resto riceve solo la grana della terra
        float green = step(base.r * 1.12, base.g) * step(base.b * 1.3, base.g);
        float grain = clamp(dot(${at('Earth')}, vec3(0.33)) / 0.09, 0.6, 1.5);
        vec3 rest = mix(base * mix(1.0, grain, 0.5), ${at('Grass')}, green);
        diffuseColor.rgb = rest * max(0.0, 1.0 - m.r - m.g - m.b)
          + m.r * ${at('Asphalt')} + m.g * mix(vec3(0.17), ${at('Cobble')}, 0.7) * vec3(1.14, 0.97, 0.86) + m.b * ${at('Paving')};
        ${orto ? `// cortili, prati e giardini dalla foto; strade e selciati restano i materiali
        vec4 o = ortoSample(vGround);
        float open = clamp(1.0 - m.r - m.g - m.b, 0.0, 1.0);
        float away = smoothstep(18.0, 70.0, length(vViewPosition));   // da vicino la foto sarebbe sfocata
        float acqua = step(base.g * 0.6, base.b) * step(base.r * 1.5, base.g);   // fiumi e canali restano acqua...
        ${orto.mare ? '' : 'acqua *= 1.0 - smoothstep(12.0, 40.0, cameraPosition.y - vQuota);'}   // ...ma dall'alto, se non è mare, vale la foto
        diffuseColor.rgb = mix(diffuseColor.rgb, o.rgb, open * o.a * away * (1.0 - acqua));` : ''}
      }`);
  };
  // il programma dipende anche da mare o non mare: cambiando città nella stessa pagina non va riusato
  material.customProgramCacheKey = () => orto ? `ground-${ortoKey(orto)}${orto.mare ? '-mare' : ''}` : 'ground';
}

// Platano spoglio: tronco chiaro a chiazze, rami e poche foglie secche
function planeGeometry() {
  const M = new Mesh();
  const BARK = ['#cfc8b4', '#a9a18c', '#ddd8c6'].map(rgb), LEAF = ['#8a5a32', '#a2713d', '#73502f'].map(rgb);
  const limb = (a, b, r0, r1, k) => {
    const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d);
    const u = new THREE.Vector3(d[2], 0, -d[0]);
    if (u.lengthSq() < 1e-6) u.set(1, 0, 0);
    u.normalize();
    const v = new THREE.Vector3(...d).divideScalar(l).cross(u);
    const P = (c, r, t) => [c[0] + (u.x * Math.cos(t) + v.x * Math.sin(t)) * r, c[1] + v.y * Math.sin(t) * r, c[2] + (u.z * Math.cos(t) + v.z * Math.sin(t)) * r];
    for (let i = 0; i < 6; i++) {
      const s = i / 6 * Math.PI * 2, e = (i + 1) / 6 * Math.PI * 2;
      M.quad(P(a, r0, s), P(a, r0, e), P(b, r1, e), P(b, r1, s), BARK[(i + k) % 3]);
    }
  };
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  limb([0, 0, 0], [0.1, 4, 0], 0.55, 0.4, 0);
  limb([0.1, 4, 0], [0, 8.5, 0.2], 0.4, 0.26, 1);
  limb([0, 8.5, 0.2], [0.3, 13, 0], 0.26, 0.05, 2);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, y = 3.8 + i * 0.85, reach = 4.6 - i * 0.25;
    const mid = [Math.cos(a) * reach * 0.55, y + 1.8, Math.sin(a) * reach * 0.55];
    const end = [Math.cos(a) * reach, y + 3.2 + rnd(), Math.sin(a) * reach];
    limb([0, y, 0], mid, 0.2, 0.11, i);
    limb(mid, end, 0.11, 0.02, i + 1);
    for (let k = 0; k < 2; k++) {
      const twig = mid.map((v, j) => v + (rnd() - 0.5) * 3 + (j === 1 ? 1.5 : 0));
      limb(mid, twig, 0.06, 0.01, k);
      for (let f = 0; f < 14; f++) {
        const c = twig.map(v => v + (rnd() - 0.5) * 1.8);
        M.tri(c, [c[0] + 0.22, c[1] + 0.06, c[2]], [c[0] + 0.05, c[1] + 0.2, c[2] + 0.12], LEAF[f % 3]);
      }
    }
  }
  return M.build(new THREE.MeshBasicMaterial()).geometry;
}

// L'alone di un lampione: la chiazza di luce a terra e un bagliore attorno alla lampada
function glowGeometry() {
  const parti = [
    new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2).translate(0, 0.12, 0),
    new THREE.PlaneGeometry(1.6, 1.6).translate(0, 5.6, 0),
    new THREE.PlaneGeometry(1.6, 1.6).rotateY(Math.PI / 2).translate(0, 5.6, 0),
  ].map(g => g.toNonIndexed());
  const out = new THREE.BufferGeometry();
  for (const [nome, n] of [['position', 3], ['uv', 2]])
    out.setAttribute(nome, new THREE.Float32BufferAttribute(parti.flatMap(g => [...g.attributes[nome].array]), n));
  return out;
}

function glowMaterial() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,205,120,.9)'); r.addColorStop(0.35, 'rgba(255,190,100,.4)'); r.addColorStop(1, 'rgba(255,180,90,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
  m.visible = false;
  return m;
}

// Una texture che non serve più: su iPhone la sua tela va anche azzerata, sennò Safari
// ne tiene la memoria finché non gli pare.
function butta(t) {
  if (!t) return;
  t.dispose();
  if (t.image?.getContext) t.image.width = t.image.height = 0;
}

export class World {
  constructor(city, scene, textures, photos = []) {
    this.photos = photos;
    city.piani?.disegna(scene);
    this.openPhotos = photos.filter(e => e.portico?.luci?.length);
    this.city = city;
    this.scene = scene;
    this.textures = textures;
    this.chunks = new Map();
    this.leggera = LEGGERA;
    this.fissi = [];                                      // i pezzi dei blocchi fissi, se spezzati
    // quanto si è caricato, per il resoconto della prova: tasselli nuovi, suoli ridipinti, tempo speso
    this.lavoro = { creati: 0, dipinti: 0, ms: 0 };
    this.interi = [];                                     // e gli stessi blocchi in un pezzo solo
    this.index = new Map();
    // a due facce: da dentro un passaggio i muri restano chiusi
    const mat = (map, extra) => new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, ...extra });
    this.mats = {
      f0: mat(textures.facades[0]), f1: mat(textures.facades[1]), f2: mat(textures.facades[2]),
      f3: mat(textures.facades[3]), f4: mat(textures.facades[4]),
      ...Object.fromEntries([5, 6, 7, 8, 9, 10].map(n => [`f${n}`, mat(textures.facades[n])])),
      shop: mat(textures.shop), door: mat(textures.door), portico: mat(textures.portico), work: mat(textures.work),
      plaster: metricUV(mat(textures.plaster)), lawn: mat(textures.lawn, { color: '#b9c49a' }), brick: metricUV(mat(textures.brick)), palace: mat(textures.palace), stripes: mat(textures.stripes, { side: THREE.DoubleSide }),
      stone: metricUV(mat(textures.stone)), tiles: metricUV(mat(textures.tiles)),
      plain: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      piazza: metricUV(mat(textures.piazza, { polygonOffset: true, polygonOffsetFactor: -2 })),
    };
    for (const k of ['f0', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'plaster', 'shop', 'door']) weather(this.mats[k]);
    // finestre accese di notte (spente finché meteo.js non le colora)
    [...textures.night.map((t, i) => [`f${i}`, t]), ['shop', textures.nightShop], ['door', textures.nightDoor]].forEach(([k, t]) => {
      Object.assign(this.mats[k], { emissiveMap: t });
      luci.finestre.push(this.mats[k]);
    });
    // grafica in prova (js/grafica.js): rilievo, vetri, luce dei lampioni
    for (const [k, m] of Object.entries(this.mats)) grafica.muro(m, {
      vetri: /^(f\d+|shop|door|portico|work|palace)$/.test(k),
      rilievo: { brick: 0.05, stone: 0.05, tiles: 0.09, piazza: 0.04, plaster: 0.02 }[k] ?? 0.03,
    });
    this.mats.shade = contactMaterial();
    // facciate nuove in prova (js/facciate.js): un solo materiale per tutte le case
    if (FACCIATE && city.luogo === 'udine') {
      this.facciate = new Facciate(city, textures, photos);
      this.mats.facciata = this.facciate.materiale;
      luci.finestre.push(this.mats.facciata);
      grafica.muro(this.mats.facciata, { rilievo: 0 });
    }
    this.mats.flat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });   // tetti piani
    if (textures.orto) textures.orto.mare = !!city.mare;
    if (textures.orto) for (const k of ['tiles', 'flat']) ortoRoof(this.mats[k], textures.orto);
    this.patterns = null;
    const solid = o => new THREE.MeshLambertMaterial(o);
    const vernice = verniceTraffico();
    this.props = {
      trunk: [new THREE.CylinderGeometry(0.16, 0.26, 3, 6).translate(0, 1.5, 0), solid({ color: '#5d4633' })],
      crown: [crownGeometry(), solid({ vertexColors: true })],
      plane: [planeGeometry(), solid({ vertexColors: true, side: THREE.DoubleSide })],
      cypress: [new THREE.ConeGeometry(1.1, 9, 8).translate(0, 5.5, 0), solid({ color: '#2f4f2c', flatShading: true })],
      ...Object.fromEntries(AUTO.map((t, i) => ['car' + i, [formaMezzo(t, () => formaAuto(['compatta', 'berlina', 'familiare'][i % 3])), vernice]])),
      pole: [new THREE.CylinderGeometry(0.06, 0.1, 5.4, 6).translate(0, 2.7, 0), solid({ color: '#2f3438' })],
      lamp: [new THREE.BoxGeometry(0.3, 0.45, 0.3).translate(0, 5.6, 0), solid({ color: '#3b3f44', emissive: '#4a3d18' })],
    };
    this.props.glow = [glowGeometry(), glowMaterial()];
    luci.lampioni.push(this.props.lamp[1]);
    luci.aloni.push(this.props.glow[1]);
    this.castle = city.fromLonLat(13.23607, 46.06441);
    // tetti veri dal LiDAR, in prova (js/tetti.js)
    this.tetti = creaTetti(city.luogo);
    city.tetti = this.tetti;
    this.conFoto = new Set(photos.map(e => e.edificio));
    this.sort();
    // versione leggera: anche gli altri pezzi fermi e piccoli (quelli lontani si possono spegnere)
    if (SPEZZA) for (const o of this.scene.children) {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.position || o.position.lengthSq() || this.fissi.includes(o) || this.interi.includes(o)) continue;
      o.geometry.boundingSphere || o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere.radius < 250) this.fissi.push(o);
    }
  }

  // Assegna ogni elemento ai tasselli che tocca
  sort() {
    const put = (bb, margin, list, item) => {
      for (let i = Math.floor((bb[0] - margin) / CHUNK); i <= Math.floor((bb[2] + margin) / CHUNK); i++)
        for (let j = Math.floor((bb[1] - margin) / CHUNK); j <= Math.floor((bb[3] + margin) / CHUNK); j++)
          this.cell(i, j)[list].push(item);
    };
    const c = this.city, udine = c.luogo === 'udine';     // monumenti e arredi a mano: solo Udine
    // Ogni edificio sta in un solo tassello. Quelli molto lunghi sporgerebbero
    // da un tassello rimosso mentre sono ancora in vista: restano sempre disegnati,
    // e così i monumenti.
    const fixed = [], tardi = [];
    c.buildings.forEach((b, i) => {
      b.i = i;
      if (c.landmarks.get(i) === 'Casa della Contadinanza') c.redHouse = b;
      if (b.skip || b.own) return;
      b.style = udine ? MERCATOVECCHIO[i] : undefined;
      if (b.style) b.h = altezza(b.style);
      if (udine && i === 15144) b.h = 16.5;                      // come la sua foto
      b.landmark = udine ? landmarkOf(b, c.landmarks.get(i)) : null;
      const enorme = Math.max(b.box[2] - b.box[0], b.box[3] - b.box[1]) > HUGE;
      if (this.tetti && !b.landmark && enorme) tardi.push(b);      // aspettano il loro file di tetti
      else if (b.landmark || enorme) fixed.push(b);
      else this.cell(Math.floor(b.rings[0][0] / CHUNK), Math.floor(b.rings[0][1] / CHUNK)).buildings.push(b);
    });
    // la loggia di San Giovanni si costruisce a parte, non come le altre foto
    const loggia = this.photos.find(e => e.portico?.base && e.edificio === 15146);
    const flatPhotos = this.photos.filter(e => e !== loggia);
    if (udine) planPortici(c, this.photos, b => !!b.landmark || b.own);
    else c.porticos = [];
    this.addBuildings(fixed, this.scene, !udine ? conPonti(c, c.luogo === 'cividale' ? M => cividale(c, M, this.scene) : c.luogo === 'gemona' ? M => gemona(c, M, this.scene) : c.luogo === 'trieste' ? M => trieste(c, M, this.scene) : c.luogo === 'grado' ? M => grado(c, M) : M => monumenti(c, M, this.scene)) : M => { pecile(c, M); piazza(c, M); roggia(c, M, this.scene); bearzi(c, M, this.scene); ospedale(c, M, this.scene); stadio(c, this.scene); if (c.luogo === 'udine') spazio35(c, this.scene); photoPortici(c, flatPhotos, M, this.scene); if (loggia) loggiaSanGiovanni(c, loggia, M, this.scene); });
    if (tardi.length) this.tetti.grandi.then(() => this.addBuildings(tardi, this.scene));
    if (c.girevoleModello) this.scene.add(c.girevoleModello);
    if (c.mare) segniMare(c, this.scene);          // fari, boe, pali e scogli veri
    for (const s of c.sheets || []) s.add(this.scene);
    addPhotos(flatPhotos, c, this.scene);
    if (udine) {
      addChiosco(c, this.scene);
      streetLife(c, this.scene, this.mats.plain);
    }
    for (const a of c.areas) put(a.box, 0, 'areas', a);
    for (const a of c.reali ?? []) put(a.box, 1, 'reali', a);
    for (const r of c.roads) put(r.box, 8, 'roads', r);
    this.lines = new Lines(c, CHUNK, this.textures.ground.gravel?.img);
    // con tutto il mondo fisso disegnato: quanto sono alti gli ostacoli, dove si può salire
    misuraIngombri(c, this.scene, (x, z) => c.raised?.(x, z) ?? c.height(x, z) + giacomoRise(x, z));
    for (const w of c.waterways) put(w.box, 8, 'water', w);
    for (const r of c.rails) put(r.box, 3, 'rails', r);
    for (let i = 0; i < c.trees.length; i += 2)
      this.cell(Math.floor(c.trees[i] / CHUNK), Math.floor(c.trees[i + 1] / CHUNK)).trees.push([c.trees[i], c.trees[i + 1]]);
    // il colle del Castello è boscoso verso Piazza I Maggio, ma nei dati non ha alberi
    const foot = c.ground(180, -300);
    for (let x = 40; udine && x < 210; x += 6)
      for (let z = -270; z < -130; z += 6) {
        const tx = x + hash(x, z) % 40 / 10 - 2, tz = z + hash(z, x) % 40 / 10 - 2, up = c.ground(tx, tz) - foot;
        const built = c.buildings.some(b => tx > b.box[0] - 4 && tx < b.box[2] + 4 && tz > b.box[1] - 4 && tz < b.box[3] + 4);
        if (up > 2 && up < 30 && !built && !c.onRoad(tx, tz) && !nearBelvedere(tx, tz)) this.cell(Math.floor(tx / CHUNK), Math.floor(tz / CHUNK)).trees.push([tx, tz]);
      }
  }

  cell(i, j) {
    const k = `${i},${j}`;
    let c = this.index.get(k);
    if (!c) this.index.set(k, c = { i, j, buildings: [], areas: [], reali: [], roads: [], water: [], rails: [], trees: [] });
    return c;
  }

  // arriva la carta del Friuli: si ridisegna il suolo, anche quello lontano
  circonda(dintorni) {
    this.dintorni = dintorni;
    for (const c of this.chunks.values()) c.sharp = null;
    if (this.horizon) this.horizonAt = [1e9, 1e9];
  }

  // ---- suolo: ogni tassello è un'immagine disegnata al volo
  paint(data, size) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d');
    const s = size / CHUNK;
    const P = this.patterns ||= Object.fromEntries(Object.entries(this.textures.ground).map(([k, m]) => [k, { pattern: g.createPattern(m.img, 'repeat'), m }]));
    // motivi in scala reale: "metri" è il lato coperto da un'immagine
    const scale = ({ pattern, m }) => { pattern.setTransform(new DOMMatrix().scale(m.metres / m.img.width)); return pattern; };
    const soil = scale(P.soil), grass = scale(P.grass), asphalt = scale(P.asphalt),
      cobble = scale(P.cobble), paving = scale(P.paving), gravel = scale(P.gravel);
    // la maschera ripete gli stessi tratti del disegno, in colori piatti
    const detail = this.textures.detail && size > 256;
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = maskCanvas.height = detail ? size / 2 : 4;
    const h = maskCanvas.getContext('2d');
    h.fillStyle = '#000'; h.fillRect(0, 0, maskCanvas.width, maskCanvas.width);
    const k2 = maskCanvas.width / CHUNK;
    h.setTransform(k2, 0, 0, k2, -data.i * CHUNK * k2, -data.j * CHUNK * k2);
    const code = style => style === asphalt ? '#f00' : style === cobble ? '#0f0' : style === paving ? '#00f' : '#000';
    g.setTransform(s, 0, 0, s, -data.i * CHUNK * s, -data.j * CHUNK * s);
    g.fillStyle = this.city.prato ? grass : soil; g.fillRect(data.i * CHUNK, data.j * CHUNK, CHUNK, CHUNK);
    this.dintorni?.disegna(g);

    const trace = (pts, close) => {
      for (const c of [g, h]) {
        c.moveTo(pts[0], pts[1]);
        for (let k = 2; k < pts.length; k += 2) c.lineTo(pts[k], pts[k + 1]);
        if (close) c.closePath();
      }
    };
    const AREA = { field: this.city.prato ? '#8f9c58' : '#b3a566', green: grass, wood: grass, paved: paving, pitch: '#7aa36a', sand: '#ddc993', water: this.city.acqua || this.city.mare || '#47766e' };
    const order = ['field', 'sand', 'green', 'wood', 'paved', 'pitch', 'water'];
    for (const a of [...data.areas].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))) {
      const cemento = a.kind === 'paved' && this.city.stadio && data.i >= -12 && data.i <= -10 && data.j >= -10 && data.j <= -8;
      g.fillStyle = cemento ? '#a9a79f' : AREA[a.kind];
      h.fillStyle = code(g.fillStyle);
      g.beginPath(); h.beginPath();
      for (const r of a.rings) trace(r, true);
      g.fill('evenodd'); h.fill('evenodd');
      if (a.kind === 'wood') { g.fillStyle = 'rgba(30,60,20,.35)'; g.fill('evenodd'); }
    }
    g.lineJoin = g.lineCap = h.lineJoin = h.lineCap = 'round';
    const stroke = (pts, width, style) => {
      g.strokeStyle = style; g.lineWidth = width;
      h.strokeStyle = code(style); h.lineWidth = width;
      g.beginPath(); h.beginPath(); trace(pts); g.stroke(); h.stroke();
    };
    // dove la riva è ripida (Costiera, Trieste) un orlo in pietra divide il mare dalla terra: senza,
    // l'azzurro dipinto saliva sul pendio
    if (this.city.riva) for (const a of data.areas) if (a.kind === 'water') for (const r of a.rings) stroke([...r, r[0], r[1]], 6, '#80786a');
    if (this.city.stadio) {                        // il piazzale dello stadio è in cemento chiaro
      g.fillStyle = '#aaa9a2'; h.fillStyle = '#000';
      g.beginPath(); h.beginPath(); trace(PIAZZALE, true); g.fill(); h.fill();
      g.fillStyle = asphalt; h.fillStyle = code(asphalt);           // parcheggi in asfalto, con il verde sopra
      g.beginPath(); h.beginPath(); for (const p of PARCHEGGI) trace(p, true); g.fill(); h.fill();
      for (const a of data.areas.filter(a => a.kind === 'green' || a.kind === 'wood')) {
        g.fillStyle = grass; h.fillStyle = '#000';
        g.beginPath(); h.beginPath(); for (const r of a.rings) trace(r, true); g.fill('evenodd'); h.fill('evenodd');
      }
    }
    for (const w of data.water) { stroke(w.pts, w.w + 1.6, '#7f7a62'); stroke(w.pts, w.w, '#2f4a40'); }

    const centre = r => Math.hypot((r.box[0] + r.box[2]) / 2, (r.box[1] + r.box[3]) / 2);
    const porphyry = r => r.type === 4 || (r.type === 2 && centre(r) < 420);
    const roads = [...data.roads].sort((a, b) => a.bridge - b.bridge || b.type - a.type);
    // marciapiedi e cordoli
    for (const r of roads)
      if (r.type >= 1 && r.type <= 2 && !porphyry(r) && !r.misurata && centre(r) < 2600) {
        // in viale Volontari il marciapiede è in porfido
        const porfido = this.city.names[r.name] === 'Viale Volontari della Libertà';
        stroke(r.pts, r.w + 4.2, '#b5afa4'); stroke(r.pts, r.w + 3.9, porfido ? cobble : paving); stroke(r.pts, r.w + 0.5, '#d9d5cb');
      }
    // dove c'è la misura vera: marciapiedi, carreggiate e piazzole con la loro forma
    const reale = (a, style, bordo) => {
      for (const c of [g, h]) c.beginPath();
      for (const r of a.rings) trace(r, true);
      g.fillStyle = style; h.fillStyle = code(style);
      g.fill('evenodd'); h.fill('evenodd');
      g.strokeStyle = bordo ?? style; h.strokeStyle = code(style); g.lineWidth = h.lineWidth = bordo ? 0.3 : 0.2;
      g.stroke(); h.stroke();
    };
    for (const a of data.reali) if (a.tipo === 2) reale(a, paving, '#d9d5cb');
    for (const r of roads) {
      // la misura vera la dà la sagoma, disegnata dopo: sotto resta solo un filo per i buchi
      if (r.misurata) stroke(r.pts, r.w * 0.6, porphyry(r) ? cobble : asphalt);
      else if (porphyry(r)) { stroke(r.pts, r.w + 0.8, '#cbc4b6'); stroke(r.pts, r.w, cobble); }
      else if (r.type <= 3) stroke(r.pts, r.w, asphalt);
      else if (r.type === 5 || r.type === 6) stroke(r.pts, r.w, paving);
      else if (r.type === 7) stroke(r.pts, r.w, '#9a5446');
      else stroke(r.pts, r.w, gravel);
    }
    for (const a of data.reali)
      if (a.tipo === 3) reale(a, '#9a5446');
      else if (a.tipo !== 2) reale(a, a.tipo !== 4 && centre(a) < 420 ? cobble : asphalt);
    // il piazzale di porfido davanti all'ospedale
    if (this.city.luogo === 'udine' && (data.i + 1) * CHUNK > -580 && data.i * CHUNK < -440 && (data.j + 1) * CHUNK > -1610 && data.j * CHUNK < -1420) {
      for (const c of [g, h]) c.beginPath();
      trace(PIAZZALE_OSPEDALE, true);
      g.fillStyle = cobble; h.fillStyle = '#0f0'; g.fill(); h.fill();
      g.strokeStyle = '#cbc4b6'; g.lineWidth = 0.4; g.beginPath(); h.beginPath(); trace(PIAZZALE_OSPEDALE, true); g.stroke();
    }
    const prato = this.city.prato_castello;
    if (prato && data.j === -1 && (data.i === -1 || data.i === 0)) {
      const giro = () => { for (const c of [g, h]) c.beginPath(); trace(prato, true); };
      giro(); g.strokeStyle = gravel; h.strokeStyle = code(gravel); g.lineWidth = h.lineWidth = 8; g.stroke(); h.stroke();
      giro(); g.fillStyle = grass; h.fillStyle = code(grass); g.fill(); h.fill();
    }
    // le strisce pedonali di largo dei Pecile
    if (this.city.luogo === 'udine' && data.i === Math.floor(-256 / CHUNK) && data.j === Math.floor(-93 / CHUNK))
      for (const banda of STRISCE) {
        for (const c of [g, h]) c.beginPath();
        trace(banda, true);
        g.fillStyle = 'rgba(236,234,226,.92)'; h.fillStyle = '#000'; g.fill(); h.fill();
      }
    // segnaletica: mezzeria e bordi
    g.lineCap = h.lineCap = 'butt';
    for (const r of roads)
      if (r.type < 3 && r.w >= 6 && !porphyry(r)) {
        for (const c of [g, h]) c.setLineDash(r.type === 2 ? [3, 5] : [6, 3]);
        stroke(r.pts, 0.16, 'rgba(240,238,230,.85)');
      }
    for (const c of [g, h]) c.setLineDash([0.4, 0.4]);
    for (const r of roads) if (r.type === 6) stroke(r.pts, r.w, 'rgba(60,50,40,.5)');
    for (const c of [g, h]) c.setLineDash([]);
    g.lineCap = h.lineCap = 'round';
    for (const r of data.rails) {
      const bed = r.flags & 4 ? '#8a7f62' : '#8d857a';
      stroke(r.pts, r.flags & 4 ? 2 : 4.4, bed); stroke(r.pts, 1.55, '#5a4a40'); stroke(r.pts, 1.3, bed);
    }
    // su due piani: per terra resta solo quello che passa davvero a quella quota
    for (const op of this.city.piani?.nel(data.i * CHUNK, data.j * CHUNK, (data.i + 1) * CHUNK, (data.j + 1) * CHUNK) ?? []) {
      if (op.quote) continue;                                         // binari in alto: sotto resta com'è
      if (op.binario) { stroke(op.scavata, op.w, '#8d857a'); stroke(op.scavata, 1.55, '#5a4a40'); stroke(op.scavata, 1.3, '#8d857a'); }   // trincea della ferrovia
      else if (op.sotto) stroke(op.scavata, op.w, asphalt);            // niente binari sul fondo del sottopasso
      else for (const x of op.x) {                                     // sotto il ponte, ciò che gli passa sotto
        if (x.binario) { stroke(x.pts.flat(), 4.4, '#8d857a'); stroke(x.pts.flat(), 1.55, '#5a4a40'); stroke(x.pts.flat(), 1.3, '#8d857a'); }
        else stroke(x.pts.flat(), x.w, asphalt);
      }
    }
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.flipY = false;
    const mask = new THREE.CanvasTexture(maskCanvas);
    mask.flipY = false;
    return { map: t, mask };
  }

  ground(data) {
    const n = passo(this.city, data.i, data.j), opere = scavato(this.city, data.i, data.j);
    if (n === 10 && this.city.divise) {
      const misto = this.suoloMisto(data);
      if (misto) return this.suoloMesh(misto);
    }
    const step = CHUNK / n, pos = [], uv = [], idx = [];
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const x = data.i * CHUNK + i * step, z = data.j * CHUNK + j * step;
        pos.push(x, this.city.ground(x, z) - (opere ? this.city.piani.scavo(x, z) : 0), z);
        uv.push(i / n, j / n);
      }
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    const cuciti = cuci(this.city, data.i, data.j, pos, uv, idx);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(cuciti);
    g.computeVertexNormals();
    // versione leggera: dove la maglia è fitta, da alti se ne usa una di circa 5 metri. Sta in coda
    // agli stessi indici; non dove c'è lo scavo di un sottopasso
    if (LEGGERA && n > 50 && !opere) {
      const salto = n / 50, coda = [];
      for (let j = 0; j < n; j += salto)
        for (let i = 0; i < n; i += salto) {
          const a = j * (n + 1) + i, b = a + salto, c = a + salto * (n + 1), d = c + salto;
          coda.push(a, c, b, b, c, d);
        }
      g.setIndex(cuciti.concat(coda));
      g.userData = { fitta: cuciti.length, rada: coda.length };
      g.setDrawRange(0, cuciti.length);
    }
    return this.suoloMesh(g);
  }

  // Tasselli coi versanti: celle di 25 m, divise in 5×5 solo dove passa una strada in pendenza
  suoloMisto(data) {
    const celle = CHUNK / LATO, i0 = data.i * celle, j0 = data.j * celle, lato = celle * DIVISE;
    const divisa = (i, j) => this.city.divise.has(chiave(i0 + i, j0 + j));
    let qualcuna = false;
    for (let j = 0; j < celle && !qualcuna; j++) for (let i = 0; i < celle; i++) qualcuna ||= divisa(i, j);
    if (!qualcuna) return null;
    const pos = [], uv = [], idx = [], rada = [], nodi = new Map();
    const nodo = (a, b) => {
      const k = b * (lato + 1) + a;
      let v = nodi.get(k);
      if (v === undefined) {
        const x = data.i * CHUNK + a * CHUNK / lato, z = data.j * CHUNK + b * CHUNK / lato;
        nodi.set(k, v = pos.length / 3);
        pos.push(x, this.city.ground(x, z), z);
        uv.push(a / lato, b / lato);
      }
      return v;
    };
    const quadro = (out, a, b, m) => {
      const p = nodo(a, b), q = nodo(a + m, b), r = nodo(a, b + m), t = nodo(a + m, b + m);
      out.push(p, r, q, q, r, t);
    };
    for (let j = 0; j < celle; j++)
      for (let i = 0; i < celle; i++) {
        if (!divisa(i, j)) quadro(idx, i * DIVISE, j * DIVISE, DIVISE);
        else for (let b = 0; b < DIVISE; b++) for (let a = 0; a < DIVISE; a++) quadro(idx, i * DIVISE + a, j * DIVISE + b, 1);
        if (LEGGERA) quadro(rada, i * DIVISE, j * DIVISE, DIVISE);      // da alti basta questa
      }
    const cuciti = cuci(this.city, data.i, data.j, pos, uv, idx);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(cuciti.concat(rada));
    g.computeVertexNormals();
    if (LEGGERA) { g.userData = { fitta: cuciti.length, rada: rada.length }; g.setDrawRange(0, cuciti.length); }
    else g.setIndex(cuciti);
    return g;
  }

  suoloMesh(g) {
    const material = new THREE.MeshLambertMaterial();
    material.userData.mask = { value: null };
    if (this.textures.detail) groundShader(material, this.textures.detail, material.userData.mask, this.textures.orto);
    if (this.city.mare) ondeggia(material, false, this.city.luogo === 'grado' ? -900 : null, true);
    if (this.textures.detail) grafica.terreno(material);
    const m = new THREE.Mesh(g, material);
    m.receiveShadow = true;
    return m;
  }

  // ---- edifici
  building(b, M) {
    if (b.landmark) return buildLandmark(b.landmark, b, this.city, M);
    const city = this.city;
    const rings = b.rings.map((r, i) => oriented(r, i > 0));
    let lo = Infinity, hi = -Infinity;
    for (const p of rings[0]) {
      const y = city.height(p.x, p.y);
      lo = Math.min(lo, y); hi = Math.max(hi, city.roofBase(p.x, p.y));
    }
    const seed = hash(b.rings[0][0], b.rings[0][1]);
    const dist = Math.hypot(b.rings[0][0], b.rings[0][1]);
    // negozi e uffici del centro sono palazzi normali: capannone solo in periferia
    const church = b.kind === 1, industrial = b.kind === 2 && dist > 900, shed = b.kind === 3;
    const area = Math.abs(THREE.ShapeUtils.area(rings[0]));
    const pitched = !industrial && b.h <= 22 && (church || area < 2500);
    let eaves = pitched ? Math.max(2.6, b.h - 1.6) : Math.max(2.6, b.h);
    const style = b.style;
    const vero = this.tettoVero(b, rings, hi, eaves);
    if (vero) eaves = vero.gronda;
    const tinta = style ? rgb(style.color) : b.tinta ? rgb(b.tinta) : city.redHouse === b ? rgb('#b86a50') : b.colore ? rgb(b.colore) : church ? rgb('#efe3cc') : industrial ? rgb('#cfd1d2') : shed ? rgb('#c4b29b') : WALL_COLORS[seed % WALL_COLORS.length];
    const low = tinta.clone().multiplyScalar(0.78);     // ombra al piede del muro
    const top = hi + eaves;
    const house = !!style || ((b.kind === 0 || (b.kind === 2 && !industrial)) && eaves >= 5.5);
    const sopra = M[style ? `f${style.scuri}` : house ? (dist > 900 && seed % 3 === 0 ? 'f4' : `f${seed % 4}`) : industrial ? 'work' : 'plain'];
    const floors = Math.max(1, Math.round((eaves - 3.6) / 3.1)), ground = house ? hi + eaves - floors * ((eaves - 3.6) / floors) : hi;

    let passage = false;
    const gronda = top;
    // muro da quota y0 a "y1", lasciando libero il varco dove passa una strada
    const pierced = (mesh, p, q, y0p, y0q, y1, tint, lowTint, u0, u1, v1) => {
      const at = t => [p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t];
      const piece = (t0, t1, base0, base1, c0) => {
        if (t1 - t0 < 0.001) return;
        const [ax, az] = at(t0), [bx, bz] = at(t1), ua = u0 + (u1 - u0) * t0, ub = u0 + (u1 - u0) * t1;
        const A = [ax, base0, az], B = [bx, base1, bz], C = [bx, y1, bz], D = [ax, y1, az];
        mesh.tri(A, B, C, tint, [ua, 0, ub, 0, ub, v1], [c0, c0, tint]);
        mesh.tri(A, C, D, tint, [ua, 0, ub, v1, ua, v1], [c0, tint, tint]);
      };
      const base = t => y0p + (y0q - y0p) * t;
      // dove il terreno fa una conca fra i due angoli sotto il muro resterebbe il vuoto: si chiude con
      // uno zoccolo liscio che scende fino in fondo (porte e vetrine restano alla loro altezza)
      const giu = affondo(city.height, p.x, p.y, q.x, q.y);
      const zoccolo = (t0, t1) => {
        if (giu < 0.05 || t1 - t0 < 0.001) return;
        const [ax, az] = at(t0), [bx, bz] = at(t1), a = base(t0), b = base(t1);
        M.plain.quad([ax, a - giu, az], [bx, b - giu, bz], [bx, b, bz], [ax, a, az], lowTint);
      };
      let from = 0;
      const open = city.openings(p.x, p.y, q.x, q.y);
      if (open.length) passage = true;
      for (const [inizio, t1, h = 3.6] of [...open, ...porticoCuts(city, p, q)].sort((a, b) => a[0] - b[0])) {
        // un varco di strada e un portico possono accavallarsi: si tiene tutto l'aperto di entrambi
        const t0 = Math.max(inizio, from);
        if (t1 <= t0) continue;
        piece(from, t0, base(from), base(t0), lowTint);
        zoccolo(from, t0);
        const lintel = Math.min(y1, Math.max(base(t0), base(t1)) + h);
        piece(t0, t1, lintel, lintel, tint);
        from = t1;
      }
      piece(from, 1, base(from), base(1), lowTint);
      zoccolo(from, 1);
    };
    const floorAt = p => b.sospeso ? ground : city.height(p.x, p.y) - 0.3;     // sospeso: il piano terra lo disegna la prova
    const nuova = this.facciate?.di(b);

    rings.forEach((ring, k) => {
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i], q = ring[(i + 1) % ring.length];
        const len = p.distanceTo(q), bays = Math.max(1, Math.round(len / (industrial ? 6 : 3.2)));
        // col tetto vero ogni lato ha la sua gronda, e sopra il muro segue le falde
        const lato = vero?.lati[k][i];
        const top = lato ? hi + lato.top : gronda;
        const eaves = top - hi, casa = house && eaves >= 5;
        const floors = Math.max(1, Math.round((eaves - 3.6) / 3.1));
        // la prova non attacca le foto: da ognuna prende colore e tipo di finestre del suo muro
        const fronte = this.fronti?.find(e => covered([e], p, q));
        const color = fronte ? rgb(fronte.muro[0]) : tinta, upper = fronte ? M[`f${fronte.muro[1]}`] : sopra;
        // dietro una foto con il portico aperto: sopra gli archi il muro resta,
        // sotto si tiene solo quello che sta fuori dal portico
        const photo = this.openPhotos.find(e => covered([e], p, q));
        if (photo) {
          const base = Math.min(floorAt(p), floorAt(q));
          const reach = Math.min(top, base + 0.3 + Math.max(...photo.portico.luci.map(l => l[2])) + 0.2);
          if (top > reach + 0.1) upper.wall(p, q, reach, top, color, 0, bays, 0, Math.max(1, Math.round((top - reach) / 3.1)));
          let from = 0;
          for (const [t0, t1] of [...porticoCuts(city, p, q), [1, 1]]) {
            if (t0 - from > 0.01) M.plain.wall(p.clone().lerp(q, from), p.clone().lerp(q, t0), base, reach, color);
            from = t1;
          }
          continue;
        }
        if (nuova) {
          // col tetto vero un lato basso non ha il piano terra distinto; "falda" è il muro sopra la gronda
          this.facciate.lato(M, b, nuova, { k, i, p, q, ground: casa ? ground : hi, top, floors, hi, floorAt, dist, portico: k === 0 && casa && b.portici?.get(i), foro: pierced, falda: lato, tratto: [0, 1] });
          continue;
        }
        if (church) { pierced(M.brick, p, q, floorAt(p), floorAt(q), top, color, low, 0, len / 4, (top - lo) / 4); continue; }
        // il timpano di una casa continua con le sue finestre, anche sopra un lato basso
        if (lato) timpano(church ? M.brick : upper, p, q, hi, lato, color,
          church ? [0, len / 4] : [0, bays], church ? y => (y - lo) / 4 : casa ? y => (y - ground) / ((top - ground) / floors) : y => (y - ground) / 3.1);
        if (!casa) { pierced(house ? M.plaster : upper, p, q, floorAt(p), floorAt(q), top, color, low, 0, bays, industrial ? Math.max(1, Math.round(eaves / 4)) : 1); continue; }
        // piano terra: portico, negozio o portone, secondo la via
        let street = 'door';
        if (len > 3.2 && k === 0) {
          const mx = (p.x + q.x) / 2, mz = (p.y + q.y) / 2;
          const near = city.nearestRoad(mx, mz, 15, r => r.type <= 4 && r.name > 0);
          // il portico va solo sul lato che guarda la via
          const facing = near && ((near.x - mx) * -(q.y - p.y) + (near.z - mz) * (q.x - p.x)) > 0;
          if (facing && dist < 650) street = (style ? style.portico : PORTICI.test(city.names[near.road.name])) ? 'portico' : (seed + i) % 4 ? 'shop' : 'door';
          if (facing && style && !covered(this.photos, p, q)) dress(M, style, p, q, len, ground, top);
        }
        const porch = k === 0 && b.portici?.get(i);
        let piano = ground;                                 // quota del primo piano di questo lato
        if (porch) {
          // portico vero: colonne e archi sul filo della strada, vetrine arretrate
          const inward = new THREE.Vector2(q.y - p.y, p.x - q.x).divideScalar(len).multiplyScalar(DEPTH);
          const pi = p.clone().add(inward), qi = q.clone().add(inward);
          const base = Math.min(floorAt(p), floorAt(q)) + 0.3;
          // base nuova: arco e soffitto alla stessa altezza da terra dappertutto, seguendo la pendenza;
          // fra il portico e il primo piano il muro prende il dislivello
          const NUOVI = !!globalThis.XPLORE_BASE;
          const yp = NUOVI ? floorAt(p) + 0.3 : base, yq = NUOVI ? floorAt(q) + 0.3 : base;
          const tp = NUOVI ? yp + ALTO : ground, tq = NUOVI ? yq + ALTO : ground;
          for (const [t0, t1] of kept(city, porch, pi.x, pi.y, qi.x, qi.y))
            M.shop.wall(pi.clone().lerp(qi, t0), pi.clone().lerp(qi, t1), base - 0.6, Math.max(tp, tq), color, bays * t0, bays * t1, 0, 1, low);
          // i fianchi si chiudono solo dove il portico finisce contro una casa
          for (const [end, a, b2] of [[false, p, pi], [true, qi, q]])
            if (!aperta(city, porch, end))
              for (const [t0, t1] of kept(city, porch, a.x, a.y, b2.x, b2.y)) M.plain.wall(a.clone().lerp(b2, t0), a.clone().lerp(b2, t1), base - 0.6, ground, color);
          M.plain.quad([p.x, tp, p.y], [q.x, tq, q.y], [qi.x, tq, qi.y], [pi.x, tp, pi.y], INSIDE);
          if (NUOVI) {
            // le finestre partono dal portico, non dal terreno più alto dietro la casa: niente fasce cieche
            piano = Math.max(tp, tq);
            if (Math.abs(tp - tq) > 0.02) M.plain.quad([p.x, tp, p.y], [q.x, tq, q.y], [q.x, piano, q.y], [p.x, piano, p.y], color);
          }
          if (city.alti) city.alti.push([b.i, +(tp - yp).toFixed(2), +(tq - yq).toFixed(2)]);     // per tools/prova_portici.mjs
          arcadeRun(M.plain, M.stone, p, q, yp, tp - yp, 3.4, style?.colonne ? rgb(style.colonne) : STONE, color, false,
            b.i === 15139, tq - yq, yq);         // il Monte di Pietà ha pilastri quadrati a bugne (foto in assets/portici)
        } else {
          const G = M[len < 2 ? 'plain' : street === 'portico' ? 'shop' : street];
          pierced(G, p, q, floorAt(p), floorAt(q), ground, color, low, 0, len < 2 ? 0.2 : bays, 1);
        }
        // il muro si scurisce sotto la gronda
        const piani = piano === ground ? floors : Math.max(1, Math.round((top - piano) / 3.1));
        const dark = color.clone().multiplyScalar(0.55), under = Math.min(0.8, (top - piano) / 3), u1 = len < 2 ? 0.1 : bays;
        const vCut = piani * (top - under - piano) / (top - piano);
        upper.wall(p, q, piano, top - under, color, 0, u1, 0, vCut);
        upper.wall(p, q, top - under, top, dark, 0, u1, vCut, piani, color);
        if (k === 0 && dist < 450) {
          contact(M.shade, city, p, q, WHITE);
          const mx = (p.x + q.x) / 2, mz = (p.y + q.y) / 2, windows = style ? style.scuri !== 4 && style.scuri < 9 : seed % 4 >= 0;
          const near = len > 3.2 && windows && !covered(this.photos, p, q) && city.nearestRoad(mx, mz, 14, r => r.type <= 4);
          if (near && (near.x - mx) * -(q.y - p.y) + (near.z - mz) * (q.x - p.x) > 0) sills(M.davanzali || M.plain, p, q, piano, top, bays, piani, CORNICE);
        }
        // marcapiano e cornicione
        if (len > 2 && dist < 1200) {
          const out = new THREE.Vector2(p.y - q.y, q.x - p.x).divideScalar(len).multiplyScalar(0.12);
          const a = p.clone().add(out), c = q.clone().add(out);
          M.plain.wall(a, c, piano - 0.12, piano + 0.14, CORNICE);
          M.plain.wall(a, c, top - 0.28, top, CORNICE);
        }
      }
    });
    // soffitto del passaggio, per non vedere il vuoto dentro l'edificio
    if (passage) {
      const y = Math.min(top, house ? ground : hi + 3.3), all = [].concat(...rings);
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1)))
        M.plain.tri([all[i].x, y, all[i].y], [all[j].x, y, all[j].y], [all[k].x, y, all[k].y], INSIDE);
    }

    const holes = rings.slice(1);
    if (vero) {
      // abbaini e corpi più alti: con le facciate nuove hanno le finestre di quella casa
      const finestre = nuova ? this.facciate.finestre(M, nuova) : house ? sopra : null;
      tettoVeroSopra(M, vero, rings, hi, ROOF_COLORS[seed % ROOF_COLORS.length], nuova ? rgb(nuova.muro) : tinta, finestre, house ? ground : hi);
    } else if (pitched && !shed) {
      const tint = ROOF_COLORS[seed % ROOF_COLORS.length];
      roof(M.tiles, M.plain, rings[0], holes, top, tint, { depth: church ? 7 : 3.8, slope: church ? 0.55 : 0.4, ...(style?.gronda && { eave: style.gronda }) });
      // comignoli
      if (house && dist < 1500)
        for (let i = 0; i < Math.min(3, rings[0].length); i += 2) {
          const p = rings[0][i], q = rings[0][(i + 1) % rings[0].length], len = p.distanceTo(q);
          if (len < 5) continue;
          const inward = new THREE.Vector2(q.y - p.y, p.x - q.x).divideScalar(len).multiplyScalar(1.3);
          const c = p.clone().lerp(q, 0.3).add(inward);
          box(M.plain, c.x, top, c.y, 0.6, 1.5, 0.45, CHIMNEY, Math.atan2(q.y - p.y, q.x - p.x));
        }
    } else {
      roof(M.flat, M.plain, rings[0], holes, top, shed ? ROOF_COLORS[seed % ROOF_COLORS.length] : FLAT, { depth: 0, eave: 0 });
    }
  }

  // Il tetto del rilievo per questo edificio, se c'è: per ogni lato la gronda e il profilo
  tettoVero(b, rings, hi, gronda) {
    const voce = this.tetti?.di(b);
    if (!voce) return null;
    const f = forma(voce);
    const anelli = rings.map(r => r.map(p => [p.x - f.x, p.y - f.z]));
    const lati = anelli.map(r => r.map((p, i) => {
      const q = r[(i + 1) % r.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const tratti = f.profilo(p, q, (q[1] - p[1]) / len, (p[0] - q[0]) / len);
      return { tratti, top: Math.min(...tratti.map(t => Math.min(t[2], t[3]))) };
    }));
    const quote = lati[0].map(l => l.top).sort((a, c) => a - c);
    let su = 0;
    // le foto vere e i fronti dipinti hanno la loro altezza: il tetto si appoggia lì
    if (b.style || this.conFoto.has(b.i)) {
      su = gronda - quote[quote.length >> 1];
      if (Math.abs(su) > 1.5) return null;
      for (const l of lati.flat()) {
        l.top += su;
        for (const t of l.tratti) { t[2] += su; t[3] += su; }
      }
    }
    return { f, anelli, lati, su, gronda: quote[quote.length >> 1] + su };
  }

  addBuildings(list, parent, extra) {
    const M = Object.fromEntries(Object.keys(this.mats).map(k => [k, new Mesh()]));
    if (this.facciate) { M.facciata = this.facciate.nuove(); M.dettaglio = this.facciate.nuove(); }
    if (SPEZZA) M.davanzali = new Mesh();      // a parte: nella versione leggera solo da vicino
    for (const b of list) this.building(b, M);
    extra?.(M);
    // regola per tutte le città: nei blocchi fissi i triangoli minuscoli (ringhiere, fregi, bulloni) stanno
    // con i davanzali, che nella versione leggera si disegnano solo da vicino. A Udine sono 230 mila su 330
    if (SPEZZA && parent === this.scene && M.plain.p.length > 9 * 5000) M.plain = M.plain.senzaMinuti(MINUTO, M.davanzali);
    for (const [k, m] of Object.entries(M)) {
      if (m.empty) continue;
      // balconi, davanzali e pluviali stanno a parte: da lontano si spengono
      const davanzali = k === 'davanzali';
      const spezza = SPEZZA && parent === this.scene && m.constructor === Mesh && (davanzali || m.p.length > 9 * 5000);
      const materiale = this.mats[k === 'dettaglio' ? 'facciata' : davanzali ? 'plain' : k];
      // I blocchi fissi grandi: interi (un disegno ciascuno) e, per la versione leggera a terra, anche
      // a zone che si possono spegnere. Le zone usano gli stessi dati dell'intero: niente memoria in più
      if (spezza && !davanzali) { this.aZone(m, materiale, parent); continue; }
      for (const pezzo of spezza ? m.zone(CHUNK / 2) : [m]) {
        const mesh = pezzo.build(materiale);
        if (k === 'dettaglio') { mesh.userData.dettaglio = true; mesh.castShadow = false; }
        if (davanzali) mesh.userData.davanzali = true;
        parent.add(mesh);
        if (spezza) this.fissi.push(mesh);
      }
    }
  }

  aZone(m, materiale, parent) {
    const pezzi = m.zone(CHUNK), tutto = new Mesh();
    for (const z of pezzi) for (const k of ['p', 'c', 'uv']) for (let i = 0; i < z[k].length; i++) tutto[k].push(z[k][i]);
    const intero = tutto.build(materiale);
    parent.add(intero);
    this.interi.push(intero);
    let inizio = 0;
    for (const z of pezzi) {
      const g = new THREE.BufferGeometry(), v = new THREE.Vector3(), n = z.p.length / 3;
      for (const [nome, a] of Object.entries(intero.geometry.attributes)) g.setAttribute(nome, a);
      g.setIndex(intero.geometry.index);
      g.setDrawRange(inizio, n);
      inizio += n;
      g.boundingBox = new THREE.Box3();
      for (let i = 0; i < z.p.length; i += 3) g.boundingBox.expandByPoint(v.set(z.p[i], z.p[i + 1], z.p[i + 2]));
      g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(g, materiale);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.visible = false;
      mesh.userData.zona = true;
      parent.add(mesh);
      this.fissi.push(mesh);
    }
  }

  // ---- arredo: alberi, auto parcheggiate, lampioni
  instances(group, name, list, shadows = true) {
    if (!list.length) return;
    const [geo, mat] = this.props[name];
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    list.forEach(([x, z, angle, size, color], i) => {
      q.setFromAxisAngle(up, angle);
      m.compose(new THREE.Vector3(x, this.city.height(x, z), z), q, new THREE.Vector3(size, size, size));
      mesh.setMatrixAt(i, m);
      if (color) mesh.setColorAt(i, color);
    });
    if (name === 'glow') mesh.renderOrder = 1001, shadows = false;      // dopo il velo della notte
    mesh.castShadow = shadows;
    mesh.userData.shared = true;
    group.add(mesh);
    return mesh;
  }

  furniture(data, group) {
    const city = this.city, crowns = [], cypresses = [], planes = [], cars = [], lamps = [];
    for (const [x, z] of data.trees) {
      if (city.piani?.vicino(x, z, 2)) continue;
      const tree = [x, z, hash(z, x) % 6, 0.7 + (hash(x, z) % 60) / 100];
      const hill = Math.hypot(x - this.castle[0], z - this.castle[1]) < 220;
      if (Math.hypot(x - 180, z + 300) < 150 && !hill) planes.push(tree);       // Piazza I Maggio
      else (hill && hash(x, z) % 3 === 0 ? cypresses : crowns).push(tree);
    }
    const inside = (x, z) => x >= data.i * CHUNK && x < (data.i + 1) * CHUNK && z >= data.j * CHUNK && z < (data.j + 1) * CHUNK;
    for (const r of data.roads) {
      if (r.type < 1 || r.type > 2 || r.w < 5.4 || r.bridge) continue;
      const p = r.pts;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], len = Math.hypot(dx, dz);
        const ux = dx / (len || 1), uz = dz / (len || 1), heading = Math.atan2(ux, uz);
        for (let d = 4; d < len - 3; d += 6.5) {
          const bx = p[i] + ux * d, bz = p[i + 1] + uz * d, h = hash(bx, bz);
          if (!inside(bx, bz)) continue;
          // niente auto né lampioni dentro i muri
          const libero = (x, z, r) => ![...city.walls.near(x, z, r)].some(w => segmentDistance(x, z, ...w).d < r);
          // parcheggio sul lato destro, ai margini della carreggiata (non in centro storico)
          const x = bx - uz * (r.w / 2 + 0.55), z = bz + ux * (r.w / 2 + 0.55);
          if (h % 9 < 3 && !city.rubate?.has(`${Math.round(x)},${Math.round(z)}`) && Math.hypot(bx, bz) > 450 && !city.onRoad(x, z) && city.raised?.(x + 3, z) == null && !this.lines.busy(x, z) && !city.piani?.vicino(x, z, 2) && libero(x, z, 1.1))
            cars.push([x, z, heading, 1, CAR_COLORS[h % CAR_COLORS.length]]);
          const lx = bx + uz * (r.w / 2 + 1), lz = bz - ux * (r.w / 2 + 1);
          if (h % 5 === 0 && !city.onRoad(lx, lz) && !city.piani?.vicino(lx, lz, 1) && libero(lx, lz, 0.3)) lamps.push([lx, lz, heading, 1]);
        }
      }
    }
    this.instances(group, 'trunk', crowns);
    this.instances(group, 'crown', crowns);
    this.instances(group, 'cypress', cypresses);
    this.instances(group, 'plane', planes);
    AUTO.forEach((t, i) => {
      const mesh = this.instances(group, 'car' + i, cars.filter((_, k) => k % AUTO.length === i));
      if (mesh) sosta(mesh, t);
    });
    this.instances(group, 'pole', lamps, false);
    this.instances(group, 'lamp', lamps, false);
    this.instances(group, 'glow', lamps, false);
    grafica.arredo(this, data, group, lamps);
  }

  create(data) {
    const quota = this.city.quota;
    this.city.quota = null;                         // il mondo si costruisce al piano di campagna
    const group = new THREE.Group();
    const ground = this.ground(data);
    group.add(ground);
    this.addBuildings(data.buildings, group);
    const case_ = group.children.slice(1);                 // il primo è il suolo
    this.furniture(data, group);
    const arredo = group.children.filter(o => o.isInstancedMesh);
    const lines = this.lines.build(`${data.i},${data.j}`);
    if (lines) group.add(lines.group);
    if (MONDO) segnaErrori(this.city, data, ground, group);
    grafica.specchia(group, ground);
    this.scene.add(group);
    this.city.quota = quota;
    return { group, ground, data, case_, arredo, semplici: null, lontano: false, detail: lines?.detail, sharp: null };
  }

  remove(chunk) {
    this.scene.remove(chunk.group);
    butta(chunk.ground.material.map);
    butta(chunk.ground.material.userData.mask.value);
    chunk.ground.material.dispose();
    chunk.group.traverse(o => {
      if (o.isInstancedMesh) o.dispose();
      else if (o.isMesh) o.geometry.dispose();
    });
  }

  // versione leggera: nei tasselli lontani le case semplici al posto di quelle intere, senza arredo.
  // Con un margine, perché al confine non si cambi avanti e indietro
  // In volo le case intere restano più in là (le case semplici hanno le finestre, ma non le foto né
  // i tetti a falde) e i blocchi fissi, monumenti compresi, restano tutti. "alleggerita" è la
  // versione di terra, che spegne anche quelli e la carta del Friuli sotto la città
  get alleggerita() { return this.leggera && !this.volo; }
  get profilo() { return this.volo ? PROFILI.volo : PROFILI.terra; }

  alleggerisci(x, z) {
    const leggera = this.leggera, { vicini } = this.profilo;
    // i blocchi fissi oltre i 350 m si spengono, meno quelli del Castello che si vede da lontano
    const terra = this.alleggerita;                       // a terra le zone, sennò il blocco intero
    for (const mesh of this.interi) mesh.visible = !terra;
    for (const mesh of this.fissi) {
      const s = mesh.geometry.boundingSphere;
      const d = Math.hypot(s.center.x - x, s.center.z - z) - s.radius;
      const lontano = leggera && (mesh.userData.davanzali ? d > 80
        : !this.volo && d > 350 && Math.hypot(s.center.x - this.castle[0], s.center.z - this.castle[1]) > 250);
      if (mesh.userData.zona) { mesh.visible = terra && !lontano; continue; }
      // si riaccende solo quello che è stato spento qui
      if (lontano && mesh.visible) { mesh.visible = false; mesh.userData.spento = true; }
      else if (!lontano && mesh.userData.spento) { mesh.visible = true; mesh.userData.spento = false; }
    }
    // volando alti non si vedono le auto parcheggiate e i pali, che da soli valgono centinaia di
    // migliaia di triangoli
    const minuti = this.leggera && this.alto;
    this.minute ||= this.scene.children.filter(o => o.userData.minuto);
    for (const o of this.minute) o.visible = !minuti;
    let daFare = 1;                                       // una città semplice per fotogramma
    for (const chunk of this.chunks.values()) {
      const g = chunk.ground.geometry, { fitta, rada } = g.userData;
      if (rada) g.setDrawRange(this.alto ? fitta : 0, this.alto ? rada : fitta);
      const d = Math.hypot((chunk.data.i + 0.5) * CHUNK - x, (chunk.data.j + 0.5) * CHUNK - z);
      let lontano = leggera && d > (chunk.lontano ? vicini - 30 : vicini + 30);
      if (lontano && !chunk.semplici) {
        if (daFare-- > 0) chunk.group.add(chunk.semplici = this.farCell(chunk.data));
        else lontano = false;
      }
      // i davanzali dei tasselli: solo in quello dove si è e in quelli che lo toccano da vicino
      const senza = lontano || leggera && d > 150;
      for (const o of chunk.case_) if (o.userData.davanzali) o.visible = !senza;
      if (lontano !== chunk.lontano) {
        chunk.lontano = lontano;
        for (const o of chunk.case_) o.visible = o.userData.davanzali ? !senza : !lontano;
        if (chunk.semplici) chunk.semplici.visible = lontano;
      }
      for (const o of chunk.arredo) {
        const g = o.geometry, piccolo = AUTO.some((_, i) => g === this.props['car' + i][0]) || g === this.props.pole[0] || g === this.props.lamp[0];
        o.visible = !lontano && !(minuti && piccolo);
      }
    }
  }

  // Crea/elimina i tasselli attorno a (x, z). "budget" limita il lavoro per fotogramma.
  // ---- lontano, visto dall'alto: case semplici (muri con le finestre e tetto) e un suolo unico
  // "suolo": le case lontane della mappa unica, senza il terreno della città sotto, si posano su quello
  // che si vede (la carta del Friuli), sennò restano per aria
  farCell(cell, suolo) {
    // un solo tipo di facciata per tassello: i disegni restano due, come coi muri lisci
    const M = { muri: new Mesh(), flat: new Mesh() };
    // lo stesso per i quattro tasselli che da lontano si disegnano insieme: avvicinandosi non cambia
    const tipo = `f${hash(cell.i >> 1, cell.j >> 1) % 4}`;
    for (const b of cell.buildings) {
      if (b.skip) continue;
      const ring = oriented(b.rings[0], false), seed = hash(b.rings[0][0], b.rings[0][1]);
      let lo = Infinity, hi = -Infinity;
      for (const p of ring) { lo = Math.min(lo, this.city.ground(p.x, p.y)); hi = Math.max(hi, this.city.roofBase(p.x, p.y)); }
      if (suolo) {
        const giu = Math.min(...ring.map(p => suolo(p.x, p.y)));
        hi += giu - lo; lo = giu;
      }
      const top = hi + Math.max(2.6, b.h - 1), nuova = this.facciate?.di(b), proprio = nuova?.muro ?? b.style?.color ?? b.tinta ?? (this.city.redHouse === b ? '#b86a50' : b.colore),
        color = proprio ? rgb(proprio) : WALL_COLORS[seed % WALL_COLORS.length];
      const piani = Math.max(1, Math.round((top - lo) / 3.1));
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length];
        M.muri.wall(p, q, lo - 0.3, top, color, 0, Math.max(1, Math.round(p.distanceTo(q) / 3.2)), 0, piani);
      });
      for (const t of THREE.ShapeUtils.triangulateShape(ring, []))
        M.flat.top(...t.map(k => [ring[k].x, top, ring[k].y]), ROOF_COLORS[seed % ROOF_COLORS.length]);
    }
    const group = new THREE.Group();
    for (const [k, m] of Object.entries(M)) if (!m.empty) group.add(m.build(this.mats[k === 'muri' ? tipo : k]));
    group.traverse(o => { o.castShadow = o.receiveShadow = false; });
    grafica.specchia(group);
    return group;
  }

  farGround(x, z) {
    const step = 25, n = 160, x0 = Math.round(x / step) * step - n * step / 2, z0 = Math.round(z / step) * step - n * step / 2;
    const pos = [], idx = [];
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) pos.push(x0 + i * step, this.city.ground(x0 + i * step, z0 + j * step) - 2.5 - (this.city.piani?.scavo(x0 + i * step, z0 + j * step, 18) ?? 0), z0 + j * step);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // fuori città anche da lontano si vede la carta del Friuli
    const lato = n * step, tela = document.createElement('canvas');
    tela.width = tela.height = 1024;
    const c = tela.getContext('2d'), s = tela.width / lato;
    c.fillStyle = '#a9a796'; c.fillRect(0, 0, tela.width, tela.height);
    c.setTransform(s, 0, 0, s, -x0 * s, -z0 * s);
    this.dintorni?.disegna(c);
    const map = new THREE.CanvasTexture(tela);
    map.colorSpace = THREE.SRGBColorSpace;
    map.flipY = false;
    const uv = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) uv.push(i / n, j / n);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const material = new THREE.MeshLambertMaterial({ map });
    return new THREE.Mesh(g, this.textures.orto ? ortoRoof(material, this.textures.orto) : material);
  }

  far(x, z, on, budget = 3) {
    const ownGround = this.city.luogo === 'udine';
    this.distant ||= new Map();
    // il suolo lontano segue chi vola, sennò le case restano sospese nel vuoto
    if (on && this.horizon && Math.hypot(x - this.horizonAt[0], z - this.horizonAt[1]) > 300) {
      this.scene.remove(this.horizon);
      this.horizon.geometry.dispose();
      butta(this.horizon.material.map);
      this.horizon.material.dispose();
      this.horizon = null;
    }
    if (on && !this.horizon && ownGround) this.scene.add(this.horizon = this.farGround(x, z)), this.horizonAt = [x, z];
    if (this.horizon) this.horizon.visible = on;
    if (on) {
      const r = 6, ci = Math.floor(x / CHUNK), cj = Math.floor(z / CHUNK);
      for (let i = ci - r; i <= ci + r; i++)
        for (let j = cj - r; j <= cj + r; j++) {
          const k = `${i},${j}`;
          if (budget <= 0 || this.distant.has(k) || this.chunks.has(k) || !this.index.has(k)) continue;
          const group = this.farCell(this.index.get(k));
          this.distant.set(k, group);
          this.scene.add(group);
          budget--;
        }
    }
    for (const [k, group] of this.distant) {
      const [i, j] = k.split(',').map(Number);                 // oltre il suolo non si mostra niente
      group.visible = on && !this.chunks.has(k) && Math.hypot((i + 0.5) * CHUNK - x, (j + 0.5) * CHUNK - z) < 1700;
    }
  }

  update(x, z, budget = 1, veloce = false) {      // veloce: in volo rapido il suolo resta leggero
    const wanted = [];
    const r = Math.ceil(VIEW / CHUNK);
    const ci = Math.floor(x / CHUNK), cj = Math.floor(z / CHUNK);
    for (let i = ci - r; i <= ci + r; i++)
      for (let j = cj - r; j <= cj + r; j++) {
        const d = Math.hypot((i + 0.5) * CHUNK - x, (j + 0.5) * CHUNK - z);
        // fuori Udine non si disegna oltre il riquadro dei dati: lì c'è il rilievo del Friuli
        const T = this.city.terrain, out = this.city.luogo !== 'udine'
          && ((i + 1) * CHUNK < T.x0 || i * CHUNK > T.x0 + (T.nx - 1) * T.cell || (j + 1) * CHUNK < T.z0 || j * CHUNK > T.z0 + (T.nz - 1) * T.cell);
        if (d < VIEW && !out) wanted.push({ k: `${i},${j}`, i, j, d });
      }
    wanted.sort((a, b) => a.d - b.d);
    this.tetti?.libera(ci, cj);
    for (const w of wanted) {
      if (budget <= 0) break;
      let chunk = this.chunks.get(w.k);
      if (!chunk && this.tetti && !this.tetti.pronto(w.i, w.j)) continue;
      if (!chunk) {
        if (this.prova?.fermo) continue;                  // prova in volo: niente tasselli nuovi
        const da = performance.now();
        this.chunks.set(w.k, chunk = this.create(this.cell(w.i, w.j)));
        this.lavoro.creati++; this.lavoro.ms += performance.now() - da;
        budget--;
      }
      const sharp = !veloce && !this.prova?.liscio && w.d < SHARP + 40;
      if (chunk.detail) chunk.detail.visible = w.d < 380;
      if (this.facciate) for (const o of chunk.group.children) if (o.userData.dettaglio) o.visible = w.d < VICINO;
      // isteresi: si torna in bassa risoluzione solo un po' più lontano
      // da alti il suolo vicino si dipinge più piccolo; scendendo si rifà intero
      const lato = !sharp ? 256 : this.leggera && this.alto && this.profilo.suolo || (MOBILE ? 1024 : 2048);
      if (chunk.sharp === null || (sharp && chunk.lato !== lato) || (chunk.sharp && (w.d > SHARP + 160 || this.prova?.liscio))) {
        const da = performance.now();
        const m = chunk.ground.material;
        butta(m.map);
        butta(m.userData.mask.value);
        const painted = this.paint(chunk.data, lato);
        m.map = painted.map;
        m.userData.mask.value = painted.mask;
        m.needsUpdate = true;
        chunk.sharp = sharp;
        chunk.lato = lato;
        this.lavoro.dipinti++; this.lavoro.ms += performance.now() - da;
        budget -= 0.5;
      }
    }
    for (const [k, chunk] of this.chunks) {
      const d = Math.hypot((chunk.data.i + 0.5) * CHUNK - x, (chunk.data.j + 0.5) * CHUNK - z);
      if (d > VIEW + CHUNK && !this.prova?.fermo) { this.remove(chunk); this.chunks.delete(k); }
    }
    this.alleggerisci(x, z);
    return wanted.every(w => this.chunks.has(w.k));
  }
}

// Balconi, fascia e tenda sul lato che guarda Via Mercatovecchio
function dress(M, style, p, q, len, ground, top) {
  const out = new THREE.Vector2(p.y - q.y, q.x - p.x).divideScalar(len), turn = Math.atan2(q.y - p.y, q.x - p.x);
  const mid = d => p.clone().lerp(q, 0.5).addScaledVector(out, d);
  const band = (y0, y1, d, color) => {
    const a = p.clone().addScaledVector(out, d), b = q.clone().addScaledVector(out, d);
    M.plain.wall(a, b, y0, y1, color);
  };
  if (style.fascia) band(top - 1, top - 0.3, 0.14, rgb(style.fascia));
  if (style.tenda) band(ground - 1.1, ground - 0.2, 0.5, rgb(style.tenda));
  if (style.balcone && len > 4) {
    const c = mid(0.45), w = Math.min(len * 0.7, 9), color = rgb(style.balcone);
    box(M.plain, c.x, ground + 0.1, c.y, w, 0.18, 0.9, rgb('#bdb6a8'), turn);
    const r = mid(0.85);
    box(M.plain, r.x, ground + 1.15, r.y, w, 0.08, 0.08, color, turn);
    for (let k = 0; k <= w / 0.22; k++) {
      const x = r.clone().addScaledVector(new THREE.Vector2(Math.cos(turn), Math.sin(turn)), -w / 2 + k * 0.22);
      box(M.plain, x.x, ground + 0.28, x.y, 0.05, 0.9, 0.05, color, turn);
    }
  }
}

// Il muro sopra la gronda, fino alle falde (timpani e corpi più alti)
function timpano(mesh, p, q, hi, lato, color, [u0, u1], v) {
  for (const [t0, t1, h0, h1] of lato.tratti) {
    const y = hi + lato.top, y0 = hi + h0, y1 = hi + h1;
    if (Math.max(y0, y1) - y < 0.03) continue;
    const ax = p.x + (q.x - p.x) * t0, az = p.y + (q.y - p.y) * t0, bx = p.x + (q.x - p.x) * t1, bz = p.y + (q.y - p.y) * t1;
    const ua = u0 + (u1 - u0) * t0, ub = u0 + (u1 - u0) * t1;
    mesh.tri([ax, y, az], [bx, y, bz], [bx, y1, bz], color, [ua, v(y), ub, v(y), ub, v(y1)]);
    mesh.tri([ax, y, az], [bx, y1, bz], [ax, y0, az], color, [ua, v(y), ub, v(y1), ua, v(y0)]);
  }
}

// Le falde del rilievo sulla pianta, e le pareti dove la quota salta
function tettoVeroSopra(M, vero, rings, hi, coppi, colore, finestre, piano) {
  const muro = colore.clone().lerp(FLAT, 0.55);      // abbaini e salti bassi: intonaco spento
  const { f, anelli, su } = vero, base = hi + su;
  const all = [].concat(...rings);
  for (const t of THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1)))
    f.falde(t.map(i => [all[i].x - f.x, all[i].y - f.z]), (punti, pendenza) => {
      const piatto = pendenza < 0.12, mesh = piatto ? M.flat : M.tiles, tinta = piatto ? FLAT : coppi;
      const P = ([u, h, v]) => [f.x + u, base + h, f.z + v];
      const uv = ([u, , v]) => [(f.x + u) / 2.4, (f.z + v) / 2.4];
      for (let i = 1; i + 1 < punti.length; i++)
        mesh.top(P(punti[0]), P(punti[i]), P(punti[i + 1]), tinta, [...uv(punti[0]), ...uv(punti[i]), ...uv(punti[i + 1])]);
    });
  for (const [p, q, a0, b0, a1, b1] of f.gradini(anelli)) {
    const A = [f.x + p[0], base + a0, f.z + p[1]], B = [f.x + q[0], base + b0, f.z + q[1]];
    const C = [f.x + q[0], base + b1, f.z + q[1]], D = [f.x + p[0], base + a1, f.z + p[1]];
    // un salto alto quanto un piano è la facciata di un corpo più alto: ha le sue finestre
    if (finestre && Math.max(a1 - a0, b1 - b0) > 2.4 && Math.hypot(q[0] - p[0], q[1] - p[1]) > 2) {
      const n = Math.hypot(q[0] - p[0], q[1] - p[1]) / 3.2, v = y => (y - piano) / 3.1;
      finestre.tri(A, B, C, colore, [0, v(A[1]), n, v(B[1]), n, v(C[1])]);
      finestre.tri(A, C, D, colore, [0, v(A[1]), n, v(C[1]), 0, v(D[1])]);
    } else M.plain.quad(A, B, C, D, muro);
  }
}
