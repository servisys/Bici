// I mezzi veri del traffico e in sosta (assets/veicoli/traffico, da tools/veicoli/traffico.mjs).
// Da lontano: una forma leggera per tipo, ripetuta come prima. Da vicino: il modello completo, con
// interni, posto di guida e vetri trasparenti, solo per i pochi mezzi attorno a chi gioca.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { LEGGERA } from './leggera.js';
import { con } from './officina.js';

export const AUTO = ['sedan', 'hatchback', 'compact', 'wagon', 'suv', 'minivan', 'coupe'];
const QUANTI = LEGGERA ? 4 : 10, ENTRO = LEGGERA ? 22 : 40;
const indirizzo = nome => new URL(`../assets/veicoli/traffico/${nome}.glb`, import.meta.url).href;
const forme = new Map(), modelli = new Map(), liberi = new Map(), soste = new Set(), vicini = new Map();
let lontani = null;

// ---- da lontano: la forma parte come quella disegnata e si riempie quando arriva il file
function riempi(g, da) {
  g.dispose();
  g.setIndex(da.index);
  for (const nome of Object.keys(g.attributes)) g.deleteAttribute(nome);
  for (const [nome, chiave, lati] of [['position', 'position', 3], ['normal', 'normal', 3], ['color', 'color', 3], ['tinta', '_tinta', 1]]) {
    const a = da.attributes[chiave], v = new Float32Array(a.count * lati);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < lati; k++) v[i * lati + k] = a.getComponent(i, k);
    g.setAttribute(nome, new THREE.BufferAttribute(v, lati));
  }
  g.computeBoundingSphere();
  g.computeBoundingBox();
}

export function forma(nome, segnaposto) {
  let g = forme.get(nome);
  if (g) return g;
  forme.set(nome, g = segnaposto());
  lontani ||= new GLTFLoader().loadAsync(indirizzo('lontano'));
  lontani.then(({ scene }) => {
    const m = scene.getObjectByName(nome);
    if (m) riempi(g, m.geometry);
  }).catch(e => console.warn('traffico', e));
  return g;
}

// ---- da vicino
function carica(nome) {
  let m = modelli.get(nome);
  if (m) return m;
  modelli.set(nome, m = { scena: null });
  new GLTFLoader().loadAsync(indirizzo(nome)).then(({ scene }) => {
    scene.traverse(o => {
      if (!o.isMesh) return;
      const mat = o.material, vetro = mat.name === 'vetri';
      con(mat, vetro ? 1.5 : 0.9);
      if (vetro) {
        mat.depthWrite = false;
        // di chi è in marcia: riflettono di più, e il posto di guida si intravede appena
        const scuro = m.scuro = mat.clone();          // (non in userData: clone() lo copierebbe come testo)
        con(scuro, 1.5);
        scuro.opacity = 0.93;
      }
      else if (mat.map) mat.map.anisotropy = 4;
      o.castShadow = !vetro;
    });
    m.scena = scene;
  }).catch(e => console.warn('traffico', nome, e));
  return m;
}

// la vernice prende il colore del singolo mezzo solo sul bianco: fari, plastiche e interni restano
function vernice(base, tinta) {
  const m = base.clone();
  m.envMap = base.envMap;
  con(m, base.envMapIntensity);
  m.onBeforeCompile = s => {
    s.uniforms.uTinta = { value: tinta };
    s.vertexShader = 'attribute vec4 _tinta;\nvarying float vTinta;\n' + s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n  vTinta = _tinta.x;');
    s.fragmentShader = 'uniform vec3 uTinta;\nvarying float vTinta;\n' + s.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n  diffuseColor.rgb *= mix(vec3(1.0), uTinta, vTinta * smoothstep(0.3, 0.6, min(min(diffuseColor.r, diffuseColor.g), diffuseColor.b)));');
  };
  m.customProgramCacheKey = () => 'traffico-vicino';
  return m;
}

/** un mezzo completo (nodi: corpo, vetri, ruota_as, ruota_ad, ruota_ps, ruota_pd), o null se sta ancora arrivando */
export function modello(nome, colore, inMarcia = false) {
  const m = carica(nome);
  if (!m.scena) return null;
  let g = liberi.get(nome)?.pop();
  if (!g) {
    g = m.scena.clone();
    const tinta = new THREE.Color();
    let mia = null;
    const vetri = [], ruote = [];
    g.traverse(o => {
      if (o.name.startsWith('ruota_')) ruote.push(o);
      if (!o.isMesh) return;
      if (o.material.name === 'vetri') vetri.push({ o, chiaro: o.material });
      else o.material = mia ||= vernice(o.material, tinta);
    });
    g.userData = { nome, tinta, vetri, ruote };
  }
  for (const v of g.userData.vetri) {
    v.o.material = inMarcia && m.scuro || v.chiaro;
  }
  g.userData.tinta.copy(colore);
  return g;
}
function rendi(g) {
  g.removeFromParent();
  if (!liberi.has(g.userData.nome)) liberi.set(g.userData.nome, []);
  liberi.get(g.userData.nome).push(g);
}

// ---- le auto in sosta: chi le disegna (js/world.js) le segna qui
export function sosta(mesh, nome) {
  mesh.userData.sosta = nome;
  soste.add(mesh);
}

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Vector3(), S = new THREE.Vector3(), R = new THREE.Quaternion();
let attesa = 0;

function lascia(chiave) {
  const v = vicini.get(chiave);
  if (!v) return;
  vicini.delete(chiave);
  rendi(v.g);
  if (v.mezzo) v.mezzo.vicino = false;
  else if (v.mesh.userData.sosta && !v.mesh.userData.tolti?.has(v.i)) {
    v.mesh.setMatrixAt(v.i, v.prima);
    v.mesh.instanceMatrix.needsUpdate = true;
  }
}
export function libera() {
  for (const k of [...vicini.keys()]) lascia(k);
  attesa = 0;
}

const inScena = o => { for (; o; o = o.parent) { if (!o.visible) return false; if (o.isScene) return true; } return false; };

/** ogni fotogramma: sceglie i mezzi più vicini a chi guarda e li sostituisce col modello completo */
export function avvicina(dt, camera, mezzi, radice) {
  if (!camera) return;
  if ((attesa -= dt) <= 0) {
    attesa = 0.3;
    camera.getWorldPosition(Q);
    const lista = [];
    for (const c of mezzi) {
      if (!c.vivo || c.rotto || !c.obj.visible || !forme.has(c.nome) || c.tipo === 'corriera' || c.tipo === 'bici') continue;
      radice.localToWorld(P.copy(c.obj.position));
      const d = P.distanceTo(Q);
      if (d < ENTRO) lista.push({ d, chiave: c, mezzo: c, nome: c.nome });
    }
    for (const mesh of soste) {
      if (!mesh.parent) { soste.delete(mesh); continue; }
      if (!inScena(mesh)) continue;
      mesh.boundingSphere || mesh.computeBoundingSphere();
      if (P.copy(mesh.boundingSphere.center).applyMatrix4(mesh.matrixWorld).distanceTo(Q) - mesh.boundingSphere.radius > ENTRO) continue;
      for (let i = 0; i < mesh.count; i++) {
        const chiave = `${mesh.id}:${i}`;
        if (mesh.userData.tolti?.has(i)) continue;
        const v = vicini.get(chiave);
        if (v) M.copy(v.prima); else mesh.getMatrixAt(i, M);
        P.setFromMatrixPosition(M).applyMatrix4(mesh.matrixWorld);
        const d = P.distanceTo(Q);
        if (d < ENTRO) lista.push({ d, chiave, mesh, i, nome: mesh.userData.sosta });
      }
    }
    lista.sort((a, b) => a.d - b.d);
    const scelti = new Map(lista.slice(0, QUANTI).map(e => [e.chiave, e]));
    for (const k of [...vicini.keys()]) if (!scelti.has(k)) lascia(k);
    for (const [k, e] of scelti) {
      if (vicini.has(k)) continue;
      const colore = new THREE.Color(1, 1, 1);
      if (e.mezzo) colore.copy(e.mezzo.colore); else if (e.mesh.instanceColor) e.mesh.getColorAt(e.i, colore);
      const g = modello(e.nome, colore, !!e.mezzo);
      if (!g) continue;
      const v = { g, mezzo: e.mezzo, mesh: e.mesh, i: e.i };
      if (e.mezzo) { e.mezzo.vicino = true; g.position.copy(e.mezzo.obj.position); g.scale.set(1, 1, 1); radice.add(g); }
      else {
        v.prima = new THREE.Matrix4();
        e.mesh.getMatrixAt(e.i, v.prima);
        v.prima.decompose(g.position, g.quaternion, g.scale);
        e.mesh.parent.add(g);
        e.mesh.setMatrixAt(e.i, ZERO);
        e.mesh.instanceMatrix.needsUpdate = true;
      }
      vicini.set(k, v);
    }
  }
  for (const [k, v] of vicini) {
    if (v.mezzo) {
      if (!v.mezzo.vivo || v.mezzo.rotto || !v.mezzo.obj.visible) lascia(k);
      else {
        const giro = Math.min(1, v.g.position.distanceTo(v.mezzo.obj.position)) / 0.32;      // le ruote girano con la strada fatta
        for (const w of v.g.userData.ruote) w.rotation.x += giro;
        v.g.position.copy(v.mezzo.obj.position);
        v.g.quaternion.copy(v.mezzo.obj.quaternion);
      }
    } else if (!v.mesh.parent) lascia(k);
  }
}

// ---- per chi prende un mezzo in giro
/** l'auto in sosta più vicina a (x, z) del mondo, entro "raggio": { nome, colore, x, y, z, h, togli() } */
export function sostaVicina(x, z, raggio = 3) {
  let meglio = null;
  for (const mesh of soste) {
    if (!inScena(mesh)) continue;
    for (let i = 0; i < mesh.count; i++) {
      if (mesh.userData.tolti?.has(i)) continue;
      const v = vicini.get(`${mesh.id}:${i}`);
      if (v) M.copy(v.prima); else mesh.getMatrixAt(i, M);
      M.premultiply(mesh.matrixWorld).decompose(P, R, S);
      const d = Math.hypot(P.x - x, P.z - z);
      if (d < (meglio?.d ?? raggio)) {
        const colore = new THREE.Color(1, 1, 1);
        if (mesh.instanceColor) mesh.getColorAt(i, colore);
        const muso = new THREE.Vector3(0, 0, 1).applyQuaternion(R);
        meglio = { d, mesh, i, nome: mesh.userData.sosta, colore, x: P.x, y: P.y, z: P.z, h: Math.atan2(muso.x, muso.z) };
      }
    }
  }
  if (meglio) meglio.togli = () => {
    const { mesh, i } = meglio;
    (mesh.userData.tolti ||= new Set()).add(i);
    lascia(`${mesh.id}:${i}`);
    mesh.setMatrixAt(i, ZERO);
    mesh.instanceMatrix.needsUpdate = true;
    for (const s of mesh.userData.muri?.[i] || []) s[0] = s[1] = s[2] = s[3] = 1e7;     // e il suo ingombro
  };
  return meglio;
}

/** mette al posto dell'auto di chi gioca il mezzo preso; svesti() la fa tornare com'era.
 *  Torna false se il modello sta ancora arrivando: riprovare poco dopo. */
export function vesti(ride, nome, colore, sagoma) {
  // finché il modello completo non c'è (o per i mezzi che non l'hanno) si usa la forma vista in strada
  let g = nome ? modello(nome, colore) : null;
  if (!g && sagoma) g = daSola(nome, colore, sagoma);
  if (!g) return false;
  g.position.set(0, 0, 0);
  g.quaternion.identity();
  g.scale.set(1, 1, 1);
  svesti(ride);
  const scocca = ride.assetto?.scocca || ride.model.root, nascosti = [], ruote = [];
  const sue = ride.wheels || ride.model.wheels || [];      // la bici le tiene nel modello
  // si nasconde tutta l'auto di prima; restano le ruote (cambiate sotto) e chi guida
  const spoglia = o => {
    for (const c of o.children) {
      if (sue.includes(c) || c.userData.guidatore) continue;
      let guida = false;
      c.traverse(m => { guida ||= !!m.userData.guidatore; });
      if (guida) spoglia(c);
      else if (c.visible) { c.visible = false; nascosti.push(c); }
    }
  };
  spoglia(ride.model.root);
  // la forma da lontano ha già le sue ruote: quelle di prima si nascondono
  if (g.userData.sagoma) for (const w of sue) if (w.visible) w.visible = false, nascosti.push(w);
  for (const w of g.userData.sagoma ? [] : sue) {
    const lato = Math.sign(w.position.x) > 0 ? 's' : 'd', asse = w.position.z > 0 ? 'a' : 'p';
    const nuova = g.getObjectByName(`ruota_${asse}${lato}`);
    if (!nuova) continue;
    ruote.push({ w, prima: [...w.children], posto: w.position.clone(), nuova, da: nuova.position.clone() });
    w.clear();
    w.position.copy(nuova.position);
    nuova.position.set(0, 0, 0);
    w.add(nuova);
  }
  g.updateMatrixWorld(true);
  const tetto = new THREE.Box3().setFromObject(g).max.y;      // l'altezza del mezzo, preso da solo
  scocca.add(g);
  ride.vestito = { tetto, g, nascosti, ruote, provvisorio: !!nome && !!g.userData.sagoma };
  return true;
}
export function svesti(ride) {
  const v = ride.vestito;
  if (!v) return;
  ride.vestito = null;
  if (v.guida) v.guida.o.position.y = v.guida.y;
  for (const o of v.nascosti) o.visible = true;
  for (const r of v.ruote) {
    // se intanto è arrivato il modello vero del mezzo, le sue ruote non si toccano
    if (r.nuova.parent === r.w) {
      r.w.clear();
      r.w.add(...r.prima);
      r.w.position.copy(r.posto);
    }
    r.nuova.position.copy(r.da);
    v.g.add(r.nuova);
  }
  if (v.g.userData.sagoma) v.g.removeFromParent();
  else rendi(v.g);
}

/** chi guida è seduto com'era nel mezzo suo: in uno più basso la testa bucherebbe il tetto, si abbassa */
export function accuccia(ride) {
  const v = ride.vestito;
  if (!v || v.tetto < 1.3) return;                     // bici: sta all'aperto
  let guida = null, testa = null;
  ride.model.root.traverse(o => { if (!guida && o.userData.guidatore) guida = o; });
  guida?.traverse(o => { if (o.isBone && o.name === 'Head') testa = o; });
  if (!testa) return;                                  // il protagonista sta ancora arrivando
  ride.model.root.updateWorldMatrix(true, true);
  const alta = ride.model.root.worldToLocal(testa.getWorldPosition(P)).y + 0.2;      // cima dei capelli
  const troppo = alta - (v.tetto - 0.08);
  if (troppo < 0.01) return;
  v.guida ||= { o: guida, y: guida.position.y };
  guida.position.y -= troppo;
}

/** il modello vero del mezzo di chi gioca, arrivando, si è messo al posto (o sopra) quello preso */
export function coperto(ride) {
  const v = ride.vestito;
  return !!v && (!v.g.parent || v.ruote.some(r => r.nuova.parent !== r.w));
}

// la stessa forma e lo stesso colore di un mezzo che si vedeva in strada, da solo
function daSola(nome, colore, { geometria, materiale }) {
  const mesh = new THREE.InstancedMesh(geometria, materiale, 1);
  mesh.setMatrixAt(0, new THREE.Matrix4());
  mesh.setColorAt(0, colore);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  const g = new THREE.Group();
  g.add(mesh);
  g.userData = { nome: nome || 'sagoma', sagoma: true, ruote: [], vetri: [] };
  return g;
}
