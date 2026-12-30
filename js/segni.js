// I segni del mare dove ci sono davvero (data/mare-segni.json, da OpenStreetMap): fari e fanali,
// boe, pali di canale, gli scogli di dighe e pennelli. Di notte le luci lampeggiano col ritmo
// della carta nautica e i fari grandi girano il loro fascio.
import * as THREE from '../vendor/three.module.min.js';
import { oggi } from './meteo.js';
import { tempo, stato, TRENI_GLSL } from './mare.js';
import { acquaCitta } from './barche.js';
import { usura } from './usura.js';

const TELEFONO = matchMedia('(pointer: coarse)').matches;
const COLORI = { r: '#ff3020', g: '#30ff80', w: '#fff2d0', y: '#ffc830' };
const TINTE = { r: '#a3241c', g: '#1d6b3f', w: '#d8d8d2', y: '#c9a01c' };
let dati = null;
const leggi = () => dati ??= fetch('data/mare-segni.json').then(r => r.ok ? r.json() : Promise.reject(r.status));

// ---- le luci: punti che restano accesi sopra il velo della notte (js/meteo.js)
// ognuna: { x, y, z, colore, periodo (0 = fissa), lampi, grande }
export function lanterne(lista) {
  const g = new THREE.BufferGeometry(), n = lista.length;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), ritmo = new Float32Array(n * 3);
  lista.forEach((l, i) => {
    pos.set([l.x, l.y, l.z], i * 3);
    new THREE.Color(l.colore).toArray(col, i * 3);
    ritmo.set([l.periodo || 0, l.lampi || 1, l.grande || 1], i * 3);
  });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('colore', new THREE.BufferAttribute(col, 3));
  g.setAttribute('ritmo', new THREE.BufferAttribute(ritmo, 3));
  const U = { uOra: { value: 0 }, uNotte: { value: 0 }, uAlto: { value: 800 } };
  const punti = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 colore, ritmo;
      uniform float uOra, uNotte, uAlto;
      varying vec3 vColore;
      varying float vAccesa;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float t = mod(uOra + position.x * 0.013, max(ritmo.x, 0.001));
        vAccesa = ritmo.x > 0.0 ? step(t, ritmo.y * 1.3 - 0.3) * step(fract(t / 1.3), 0.5) : 1.0;
        vColore = colore;
        float via = max(-mvPosition.z, 1.0);
        // da vicino l'alone è grande come la lanterna, da lontano resta un puntino che si vede
        gl_PointSize = uNotte > 0.05 ? clamp(1.6 * ritmo.z * projectionMatrix[1][1] * uAlto * 0.5 / via, 4.0 * ritmo.z, 90.0) : 0.0;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform float uNotte;
      varying vec3 vColore;
      varying float vAccesa;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 c = gl_PointCoord * 2.0 - 1.0;
        float d = dot(c, c);
        if (d > 1.0 || vAccesa < 0.5) discard;
        float a = (exp(-d * 30.0) + 0.35 * exp(-d * 5.0) * (1.0 - d)) * uNotte;
        gl_FragColor = vec4(mix(vColore, vec3(1.0), exp(-d * 45.0) * 0.7), a);
        #include <colorspace_fragment>
      }` }));
  punti.frustumCulled = false;
  punti.renderOrder = 1002;
  punti.onBeforeRender = renderer => {
    U.uOra.value = performance.now() / 1000 % 3600;
    U.uNotte.value = oggi.notte;
    U.uAlto.value = renderer.domElement.height;
  };
  return punti;
}

// ---- il fascio di un faro o di un proiettore: un cono di luce nell'aria, che sfuma verso il bordo
export function fascio(lungo, largo, colore = '#fff0c8', forza = 0.5) {
  const g = new THREE.CylinderGeometry(largo, 0.15, lungo, 20, 1, true).translate(0, lungo / 2, 0).rotateX(Math.PI / 2);
  const U = { uNotte: { value: 0 }, uColore: { value: new THREE.Color(colore) }, uLungo: { value: lungo }, uForza: { value: forza } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `uniform float uLungo;
      varying float vLungo, vTaglio;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * vec3(normal.xy, 0.0));
        vTaglio = abs(dot(n, normalize(-mvPosition.xyz)));
        vLungo = position.z / uLungo;
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform float uNotte, uForza;
      uniform vec3 uColore;
      varying float vLungo, vTaglio;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float a = uForza * uNotte * pow(1.0 - clamp(vLungo, 0.0, 1.0), 1.6) * pow(vTaglio, 1.5);
        gl_FragColor = vec4(uColore, a);
        #include <colorspace_fragment>
      }` }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 1001;
  mesh.onBeforeRender = () => { U.uNotte.value = oggi.notte; };
  return mesh;
}

// le boe stanno a galla: su e giù con le onde lunghe, dalla scheda video
function galleggia(material) {
  const prima = material.onBeforeCompile, chiave = material.customProgramCacheKey.call(material);
  material.onBeforeCompile = (shader, renderer) => {
    prima.call(material, shader, renderer);
    Object.assign(shader.uniforms, { uOnde: tempo, uRotta: stato.rotta, uForza: stato.forza });
    shader.vertexShader = 'uniform float uOnde, uForza;\nuniform vec2 uRotta;\n' + TRENI_GLSL + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        vec3 qui = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec3 o = treni(qui.xz, 1.0) * (0.2 + uForza * 1.55) * 0.6;
        transformed.xz += -o.yz * transformed.y;
        transformed.y += o.x;
      }`);
  };
  material.customProgramCacheKey = () => 'galleggia-' + chiave;
  return material;
}

// un InstancedMesh per riquadro di 400 m: quello che non si vede non si disegna
function sparsi(scena, geometria, materiale, posti) {
  const riquadri = new Map();
  for (const p of posti) {
    const k = `${Math.floor(p.x / 400)},${Math.floor(p.z / 400)}`;
    if (!riquadri.has(k)) riquadri.set(k, []);
    riquadri.get(k).push(p);
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Color();
  for (const lista of riquadri.values()) {
    const mesh = new THREE.InstancedMesh(geometria, materiale, lista.length);
    lista.forEach((p, i) => {
      m.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e.set(p.rx || 0, p.ry || 0, p.rz || 0)), s.set(p.sx || 1, p.sy || 1, p.sz || 1));
      mesh.setMatrixAt(i, m);
      if (p.colore) mesh.setColorAt(i, c.set(p.colore));
    });
    mesh.computeBoundingSphere();
    scena.add(mesh);
  }
}

const ferro = (colore, altro) => usura(new THREE.MeshStandardMaterial({ color: colore, roughness: 0.55, metalness: 0.35, ...altro }), 'ferro');

export async function segniMare(city, scena) {
  // gli scogli che fermano le barche: la domanda c'è subito (la mappa unica copia la città appena
  // entrati), le caselle si riempiono quando i dati arrivano
  const duri = new Set();
  city.duro = (x, z) => duri.has(`${Math.round(x / 2)},${Math.round(z / 2)}`);
  let d;
  try { d = await leggi(); } catch (e) { console.warn('mare-segni.json', e); dati = null; return; }
  const T = city.terrain, x1 = T.x0 + (T.nx - 1) * T.cell, z1 = T.z0 + (T.nz - 1) * T.cell;
  const dentro = (x, z) => x > T.x0 && x < x1 && z > T.z0 && z < z1;
  const acqua = acquaCitta(city), livello = city.sottoPontili ?? city.ground ?? city.height;
  const boe = [], pali = [], tralicci = [], cappelli = [], lanternine = [], luci = [], fari = [];

  for (const s of d.segni) {
    const [x, z] = city.fromLonLat(...s.p);
    if (!dentro(x, z)) continue;
    const mare = livello(x, z), bagnato = acqua(x, z), colore = COLORI[s.c] || COLORI.w;
    const periodo = +s.per || (s.l && s.l !== 'F' && s.l !== 'Iso' ? 4 : s.l === 'Iso' ? 2 : 0), lampi = +s.g || 1;
    let cima = 0;
    if (s.t === 'boa') {
      if (!bagnato) continue;
      boe.push({ x, y: mare + 0.05, z, colore: TINTE[s.c] || TINTE.y });
      cima = 2.1;
    } else if (s.t === 'palo') {
      pali.push({ x, y: mare, z, ry: x * 7 % 6, rz: Math.sin(x * 3.1) * 0.05, rx: Math.sin(z * 2.7) * 0.05 });
      cappelli.push({ x, y: mare + 3.05, z, colore: TINTE[s.c] || '#3a3a38' });
      cima = 3.5;
    } else {
      // due fari hanno già il loro modello (js/costiera.js, js/lignano.js): solo la luce
      const fatto = s.n === 'Faro della Vittoria' || s.n === 'Faro Rosso';
      const grande = s.t === 'faro';
      cima = s.n === 'Faro della Vittoria' ? 62 : s.n === 'Faro Rosso' ? 9 : grande ? (s.n === 'Lanterna' ? 31 : 18) : 6;
      if (grande && !fatto) fari.push({ x, y: mare, z, alto: cima });
      else if (!fatto) tralicci.push({ x, y: mare, z, colore: TINTE[s.c] || '#8d9092' });
      if (!fatto) lanternine.push({ x, y: mare + cima, z });
      if (grande) {
        // il fascio gira: un giro ogni periodo del faro
        const perno = new THREE.Group(), giro = +s.per || 10;
        perno.position.set(x, mare + cima, z);
        const lungo = s.n === 'Faro della Vittoria' ? 900 : 320;
        for (let k = 0; k < Math.min(3, lampi); k++) {
          const f = fascio(lungo, lungo * 0.03, '#fff0c8', 0.45);
          f.rotation.y = k * Math.PI * 2 / Math.min(3, lampi);
          const acceso = f.onBeforeRender;
          f.onBeforeRender = (...a) => { acceso(...a); perno.rotation.y = performance.now() / 1000 % giro / giro * Math.PI * 2; perno.updateMatrixWorld(true); };
          perno.add(f);
        }
        scena.add(perno);
      }
    }
    if (s.l || s.t === 'faro') luci.push({ x, y: mare + cima + 0.25, z, colore, periodo: s.t === 'faro' ? 0 : periodo, lampi, grande: s.t === 'faro' ? 3.5 : 1 });
  }

  // gli scogli lungo dighe e pennelli, dove accanto c'è acqua
  const massi = [], limite = TELEFONO ? 2000 : 6000;
  let seme = 7;
  const caso = () => (seme = seme * 16807 % 2147483647) / 2147483647;
  for (const molo of d.moli) {
    const p = [];
    for (let i = 0; i < molo.length; i += 2) p.push(city.fromLonLat(molo[i], molo[i + 1]));
    for (let i = 0; i + 1 < p.length && massi.length < limite; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1], lungo = Math.hypot(bx - ax, bz - az);
      if (!dentro(ax, az) || lungo < 0.5) continue;
      const nx = -(bz - az) / lungo, nz = (bx - ax) / lungo;
      for (let t = 0; t < lungo; t += 1.8) {
        for (const lato of [1, -1]) {
          const bordo = 1.8 + caso() * 1.6;
          const x = ax + (bx - ax) * t / lungo + nx * lato * bordo, z = az + (bz - az) * t / lungo + nz * lato * bordo;
          // solo sul fianco che dà sull'acqua; a Grado i pennelli ci sono già (js/grado-mare.js)
          if (massi.length >= limite || !acqua(x + nx * lato * 1.5, z + nz * lato * 1.5) || city.scoglio?.(x, z) || city.onRoad?.(x, z)) continue;
          const r = 0.55 + caso() * 0.75;
          massi.push({ x, y: livello(x, z) + caso() * 0.35, z, rx: caso() * 3, ry: caso() * 6, rz: caso() * 3, sx: r, sy: r * (0.55 + caso() * 0.35), sz: r * (0.8 + caso() * 0.5), colore: ['#8d877c', '#a39c8e', '#77736a', '#968a78'][seme % 4] });
          duri.add(`${Math.round(x / 2)},${Math.round(z / 2)}`);
        }
      }
    }
  }

  if (massi.length) sparsi(scena, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), massi);
  if (boe.length) {
    const g = new THREE.LatheGeometry([[0, -0.4], [0.75, -0.2], [0.8, 0.35], [0.3, 0.7], [0.18, 1.7], [0.34, 1.75], [0.34, 2.05], [0, 2.15]].map(([r, y]) => new THREE.Vector2(r, y)), 12);
    sparsi(scena, g, galleggia(ferro('#ffffff')), boe);
  }
  if (pali.length) {
    // la bricola: tre tronchi legati, piantati nel fondo
    const tronchi = [0, 1, 2].map(k => {
      const a = k * Math.PI * 2 / 3;
      return new THREE.CylinderGeometry(0.13, 0.16, 4.2, 7).translate(0, 0.9, 0).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, -Math.cos(a) * 0.07, -Math.sin(a) * 0.07, 0, 0)).translate(Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25);
    });
    const legno = usura(new THREE.MeshStandardMaterial({ color: '#8a6a4a', roughness: 0.9 }), 'palo');
    for (const t of tronchi) sparsi(scena, t, legno, pali);
    sparsi(scena, new THREE.CylinderGeometry(0.34, 0.4, 0.3, 9), ferro('#ffffff'), cappelli);
  }
  if (tralicci.length) {
    sparsi(scena, new THREE.CylinderGeometry(0.22, 0.34, 5.4, 10).translate(0, 2.7, 0), ferro('#ffffff'), tralicci);
    sparsi(scena, new THREE.CylinderGeometry(0.8, 0.8, 0.14, 12).translate(0, 5.4, 0), ferro('#4c5054'), tralicci);
  }
  for (const f of fari) {
    const torre = new THREE.Mesh(new THREE.CylinderGeometry(f.alto * 0.07, f.alto * 0.11, f.alto - 1, 16).translate(0, (f.alto - 1) / 2, 0), new THREE.MeshStandardMaterial({ color: '#e6e1d5', roughness: 0.85 }));
    const ballatoio = new THREE.Mesh(new THREE.CylinderGeometry(f.alto * 0.11, f.alto * 0.11, 0.3, 16).translate(0, f.alto - 1, 0), ferro('#3d4246'));
    torre.position.set(f.x, f.y, f.z);
    ballatoio.position.set(f.x, f.y, f.z);
    scena.add(torre, ballatoio);
  }
  if (lanternine.length) sparsi(scena, new THREE.CylinderGeometry(0.28, 0.28, 0.55, 8), new THREE.MeshStandardMaterial({ color: '#b9d4d8', roughness: 0.15, metalness: 0.4 }), lanternine);
  if (luci.length) scena.add(lanterne(luci));
}
