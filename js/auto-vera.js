// L'auto del giocatore dal modello assets/veicoli/auto.glb (dal "Car Concept" di Khronos, CC BY 4.0:
// vedi assets/veicoli/CREDITI.md). Si guida dal centro, col volante vero.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { LEGGERA } from './leggera.js';
import { con, targa, giunto } from './officina.js';

const SCALA = 0.9, DIETRO = 0.24;            // il modello ha il centro 24 cm avanti
const V = (x, y, z) => [x * SCALA, y * SCALA, (z - DIETRO) * SCALA];
let letto;

// i pezzi con lo stesso materiale in una mesh sola, con le coordinate rispetto a "centro"
function fondi(pezzi, centro) {
  const perMateriale = new Map(), gruppo = new THREE.Group();
  for (const m of pezzi) {
    const g = new THREE.BufferGeometry(), n = m.geometry.attributes.position.count;
    // gli attributi compressi tornano numeri interi, sennò non si possono unire né spostare
    for (const [nome, lati] of [['position', 3], ['normal', 3], ['uv', 2], ['uv1', 2]]) {
      const a = m.geometry.attributes[nome], dati = new Float32Array(n * lati);
      if (a) for (let i = 0; i < n; i++) for (let k = 0; k < lati; k++) dati[i * lati + k] = a.getComponent(i, k);
      g.setAttribute(nome, new THREE.BufferAttribute(dati, lati));
    }
    g.setIndex(m.geometry.index);
    g.applyMatrix4(new THREE.Matrix4().makeScale(SCALA, SCALA, SCALA)
      .multiply(new THREE.Matrix4().makeTranslation(-centro.x, -centro.y, -centro.z)).multiply(m.matrixWorld));
    if (!perMateriale.has(m.material)) perMateriale.set(m.material, []);
    perMateriale.get(m.material).push(g);
  }
  for (const [mat, lista] of perMateriale) {
    const mesh = new THREE.Mesh(mergeGeometries(lista), mat);
    mesh.castShadow = !mat.transparent;
    gruppo.add(mesh);
  }
  return gruppo;
}

// vernici, vetri e fari: stesso cielo riflesso degli altri mezzi
function materiale(m) {
  const n = m.name;
  con(m, /Glass|Mirror/.test(n) ? 1.5 : /Paint|Rim|Hardware/.test(n) ? 1.1 : 0.6);
  if (/^Paint 1/.test(n)) Object.assign(m, { metalness: 0.55, roughness: 0.3 });
  if (n === 'Glass') m.depthWrite = false;
  if (n === 'Headlight') { m.color.set('#cfd8e2'); m.emissive.set('#aab8c8'); m.roughness = 0.08; m.metalness = 0.4; }
  if (n === 'Brakelight') { m.color.set('#7a0906'); m.emissive.set('#c4120c'); m.emissiveIntensity = 0.55; }
  if (n === 'Signallight') { m.color.set('#a35a08'); m.emissive.set('#ffa514'); m.emissiveIntensity = 0.2; }
  for (const t of [m.normalMap, m.aoMap, m.map]) if (t) t.anisotropy = 4;
}

async function leggi() {
  const { scene } = await new GLTFLoader().loadAsync(new URL(`../assets/veicoli/auto${LEGGERA ? '-telefono' : ''}.glb`, import.meta.url).href);
  scene.updateMatrixWorld(true);
  const parti = { corpo: [], volante: [] }, ruote = {}, visti = new Set();
  let perno = null;
  const staccati = {};                        // vetri e specchietti a sé: negli urti si rompono (js/danni.js)
  scene.traverse(o => {
    let dove = parti.corpo;
    for (let p = o; p; p = p.parent) {
      const r = /^Wheel(Front|Rear)(L|R)$/.exec(p.name.replace(/[ _]/g, ''));
      if (r) { ruote[p.name] ??= { nodo: p, pezzi: [] }; dove = ruote[p.name].pezzi; break; }
      if (/^InteriorSteeringCylinder/.test(p.name)) { perno ??= p; dove = parti.volante; break; }
    }
    if (!o.isMesh) return;
    for (let p = o; p && dove === parti.corpo; p = p.parent) {
      const r = /^BodyDoor([LR])Mirror|^BodyDoor([LR])Window$|^(BodyWindshield)$/.exec(p.name);
      if (r) dove = staccati[r[1] ? `mirror${r[1]}` : r[2] ? `window${r[2]}` : 'windshield'] ??= [];
    }
    dove.push(o);
    if (!visti.has(o.material)) { visti.add(o.material); materiale(o.material); }
  });
  const zero = new THREE.Vector3(0, 0, DIETRO);
  const corpo = fondi(parti.corpo, zero);
  for (const [nome, lista] of Object.entries(staccati)) {
    const g = fondi(lista, zero);
    g.name = nome;
    corpo.add(g);
  }
  const centroVolante = new THREE.Box3();
  for (const m of parti.volante) centroVolante.expandByObject(m);
  const c = centroVolante.getCenter(new THREE.Vector3()), volante = fondi(parti.volante, c);
  // le ruote: ognuna attorno al suo mozzo, senza la sterzata con cui è stata disegnata
  const quattro = Object.values(ruote).map(({ nodo, pezzi }) => {
    const mozzo = nodo.getWorldPosition(new THREE.Vector3()), dritta = new THREE.Matrix4().makeTranslation(mozzo.x, mozzo.y, mozzo.z);
    const storta = nodo.matrixWorld.clone().invert();
    for (const m of pezzi) m.matrixWorld.premultiply(storta).premultiply(dritta);
    return { gruppo: fondi(pezzi, mozzo), posto: V(mozzo.x, mozzo.y, mozzo.z) };
  });
  return { corpo, volante, centro: V(c.x, c.y, c.z), quattro };
}

/** mette l'auto vera al posto di quella disegnata: stesse ruote (gruppi), stesso guidatore */
export async function monta({ scocca, wheels, guida }) {
  const M = await (letto ||= leggi());
  for (const o of [...scocca.children]) if (o !== guida.root) scocca.remove(o);
  scocca.add(M.corpo.clone());
  const volante = M.volante.clone();
  volante.position.set(...M.centro);
  scocca.add(volante);
  for (const w of wheels) {
    const x = Math.sign(w.position.x), z = Math.sign(w.position.z);
    const r = M.quattro.find(q => Math.sign(q.posto[0]) === x && Math.sign(q.posto[2]) === z);
    w.clear();
    w.add(r.gruppo.clone());
    w.position.set(...r.posto);
  }
  const dietro = targa('XPLORE', 0.34, 0.085);
  dietro.position.set(...V(0, 0.315, -1.935)); dietro.rotation.y = Math.PI;
  scocca.add(dietro);
  const K = 0.9;
  guida.root.scale.setScalar(K);
  const P = v => v.map(n => n / K), [vx, vy, vz] = M.centro;
  return {
    volante(sterzo) { volante.rotation.z = sterzo * 1.4; },
    siedi(sterzo) {
      const bacino = [0, 0.27, vz - 0.68];
      guida.posa({
        bacino: P(bacino), busto: [-0.34, 0, 0], testa: 0.3,
        lati: [-1, 1].map(s => {
          const a = (s > 0 ? 0.35 : Math.PI - 0.35) - sterzo * 1.4;
          const mano = [vx + Math.cos(a) * 0.14, vy + Math.sin(a) * 0.13, vz - 0.03];
          const spalla = [s * 0.18, 0.68, bacino[2] - 0.13], anca = [s * 0.09, 0.27, bacino[2]], piede = [s * 0.12, 0.2, vz + 0.42];
          return { mano: P(mano), gomito: P(giunto(spalla, mano, 0.27, 0.26, [s, -1, -0.2])), piede: P(piede), ginocchio: P(giunto(anca, piede, 0.4, 0.39, [s * 0.5, 1, 0])), punta: -0.3 };
        }),
      });
    },
  };
}
