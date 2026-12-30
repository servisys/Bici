// Il protagonista: modello riggato (assets/eroe/*.glb, da tools/persone/eroe.py) con scheletro
// completo, materiali PBR, espressioni, animazioni a strati (gambe e busto) e piedi sul terreno.
// La folla resta in js/folla.js, disegnata a copie: qui c'è una figura sola, quella di chi gioca.
//
// Si usa come una Folla di una persona (cammina, metti, nascondi, aspetto, mano, finito), così chi
// già la usa non cambia, più:
//   stato(nome, variante)   jump climb enterVehicle exitVehicle pickup interact punch hitReaction
//                           (crouch swim aim: stato(nome, true/false)); false se non si può
//   suolo = (x, z) => y     per appoggiare i piedi (coordinate del mondo)
//   afferra(lato, punto)    porta la mano 'sinistra' o 'destra' in un punto del mondo (null: lascia)
//   guarda(punto)           gira un poco la testa (null: avanti)
//   espressione(nome)       sorriso, parla, smorfia, sorpresa, o null
//   spostato = (nome, [x, y, z]) => …   alla fine di un'arrampicata: di quanto va mosso chi la fa
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { Stati } from './stati.js';

const TELEFONO = matchMedia('(pointer: coarse)').matches;
const BASE = new URL('../assets/eroe/', import.meta.url);
const BUSTO = /^(Spine1|Spine2|Neck|Head|.*Clavicle|.*UpperArm|.*Forearm|.*Hand|.*Finger.*|M[A-Z].*|[LR](Eye|Mouth|Masseter|Caninus|Upperlip|Cheek|Inner|Outer).*)$/;

let elencoLetto = null;
const elenco = () => elencoLetto ||= fetch(new URL('eroe.json', BASE)).then(r => { if (!r.ok) throw new Error(`eroe.json ${r.status}`); return r.json(); })
  .catch(e => { elencoLetto = null; throw e; });
const letti = new Map();
const glb = nome => {
  if (!letti.has(nome)) letti.set(nome, new GLTFLoader().loadAsync(new URL(`${nome}.glb`, BASE).href)
    .catch(e => { letti.delete(nome); throw e; }));
  return letti.get(nome);
};

async function immagine(nome, colore = false) {
  const r = await fetch(new URL(`${nome}.webp`, BASE));
  if (!r.ok) throw new Error(`${nome}: ${r.status}`);
  const img = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const t = new THREE.Texture(img);
  t.flipY = false;
  if (colore) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  t.onUpdate = () => { t.onUpdate = null; img.close(); };
  return t;
}

// un cielo piccolo da riflettere: chiaro in alto, caldo dal basso. Serve ai materiali PBR
function cielo() {
  const L = 256, A = 128, px = new Uint8Array(L * A * 4);
  const su = new THREE.Color('#cfe0ff'), oriz = new THREE.Color('#e9e6df'), giu = new THREE.Color('#6d6255'), c = new THREE.Color();
  for (let y = 0; y < A; y++) {
    const q = y / (A - 1) * 2 - 1;                       // -1 in basso, 1 in alto
    c.copy(oriz).lerp(q > 0 ? su : giu, Math.min(1, Math.abs(q) * 1.6)).convertLinearToSRGB();
    for (let x = 0; x < L; x++) px.set([c.r * 255, c.g * 255, c.b * 255, 255], (y * L + x) * 4);
  }
  const t = new THREE.DataTexture(px, L, A);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// quattro triangoli al posto di uno: i punti nuovi seguono la curva data dalle normali, così spalle,
// testa e braccia non hanno spigoli. Pesi ed espressioni si fanno a metà fra i due estremi
export function raffina(g, curva = 0.6) {
  const idx = g.index.array, P = g.attributes.position, N = g.attributes.normal;
  const nomi = Object.keys(g.attributes), vecchi = P.count, mezzi = new Map(), coppie = [];
  const mezzo = (a, b) => {
    const k = a < b ? a * 65536 + b : b * 65536 + a;
    if (!mezzi.has(k)) { mezzi.set(k, vecchi + coppie.length); coppie.push([a, b]); }
    return mezzi.get(k);
  };
  const fuori = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2], ab = mezzo(a, b), bc = mezzo(b, c), ca = mezzo(c, a);
    fuori.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  const tot = vecchi + coppie.length, out = new THREE.BufferGeometry();
  const meta = (att, delta = false) => {
    const k = att.itemSize, v = new Float32Array(tot * k);
    for (let i = 0; i < vecchi; i++) for (let j = 0; j < k; j++) v[i * k + j] = att.getComponent(i, j);
    coppie.forEach(([a, b], n) => { for (let j = 0; j < k; j++) v[(vecchi + n) * k + j] = (att.getComponent(a, j) + att.getComponent(b, j)) / 2; });
    return new THREE.BufferAttribute(v, k);
  };
  for (const n of nomi) if (n !== 'skinIndex' && n !== 'skinWeight') out.setAttribute(n, meta(g.attributes[n]));
  // ossa e pesi: si sommano i due estremi e si tengono le quattro più pesanti
  const I = g.attributes.skinIndex, W = g.attributes.skinWeight, oi = new Uint16Array(tot * 4), ow = new Float32Array(tot * 4);
  for (let i = 0; i < vecchi; i++) for (let j = 0; j < 4; j++) { oi[i * 4 + j] = I.getComponent(i, j); ow[i * 4 + j] = W.getComponent(i, j); }
  coppie.forEach(([a, b], n) => {
    const s = new Map();
    for (const v of [a, b]) for (let j = 0; j < 4; j++) { const w = W.getComponent(v, j); if (w > 0) s.set(I.getComponent(v, j), (s.get(I.getComponent(v, j)) || 0) + w / 2); }
    const m = [...s].sort((x, y) => y[1] - x[1]).slice(0, 4), t = m.reduce((q, e) => q + e[1], 0) || 1;
    m.forEach(([osso, w], j) => { oi[(vecchi + n) * 4 + j] = osso; ow[(vecchi + n) * 4 + j] = w / t; });
  });
  out.setAttribute('skinIndex', new THREE.BufferAttribute(oi, 4));
  out.setAttribute('skinWeight', new THREE.BufferAttribute(ow, 4));
  // la curva (tassellazione di Phong)
  const op = out.attributes.position, A = new THREE.Vector3(), B = new THREE.Vector3(), na = new THREE.Vector3(), nb = new THREE.Vector3(), M = new THREE.Vector3(), Q = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3();
  coppie.forEach(([a, b], n) => {
    A.fromBufferAttribute(P, a); B.fromBufferAttribute(P, b); na.fromBufferAttribute(N, a); nb.fromBufferAttribute(N, b);
    M.addVectors(A, B).multiplyScalar(0.5);
    if (na.dot(nb) < 0.35) return;                       // spigolo vero: resta dov'è
    Q.copy(M).addScaledVector(na, -na.dot(D.subVectors(M, A)));      // M portato sul piano di A
    E.copy(M).addScaledVector(nb, -nb.dot(D.subVectors(M, B)));      // e su quello di B
    Q.add(E).multiplyScalar(0.5).sub(M).multiplyScalar(curva).add(M);
    op.setXYZ(vecchi + n, Q.x, Q.y, Q.z);
  });
  out.setIndex(fuori);
  if (g.morphAttributes.position) {
    out.morphAttributes.position = g.morphAttributes.position.map(m => meta(m));
    out.morphTargetsRelative = g.morphTargetsRelative;
  }
  return out;
}

// Figura, immagini e forme si preparano una volta sola: le usano il protagonista a piedi e chi guida
// i mezzi (js/guidatore.js), così è la stessa persona senza pagare due volte la memoria
const corredi = new Map();
export function corredo(figura, raffinata = true) {
  const chiave = `${figura}-${raffinata}`;
  if (!corredi.has(chiave)) corredi.set(chiave, prepara(figura, raffinata).catch(e => { corredi.delete(chiave); throw e; }));
  return corredi.get(chiave);
}

async function prepara(figura, raffinata) {
  const lista = await elenco();
  const info = lista.figure[figura % lista.figure.length], sesso = info.donna ? 'f' : 'm';
  const g = TELEFONO ? 'p' : 'g', nome = info.nome;
  const [modello, ...tex] = await Promise.all([glb(nome),
    immagine(`${nome}-corpo-${g}`, true), immagine(`${nome}-testa-${g}`, true),
    immagine(`${nome}-corpo-n-${g}`), immagine(`${nome}-testa-n-${g}`),
    immagine(`${nome}-corpo-r`), immagine(`${nome}-testa-r`),
    ...(info.capelli ? [immagine(`${nome}-capelli-${g}`, true)] : [])]);
  const [cC, cT, nC, nT, rC, rT, cap] = tex, forme = new Map();
  modello.scene.traverse(m => {
    if (!m.isSkinnedMesh) return;
    const grezza = m.geometry.clone();                  // per le ombre bastano i triangoli di partenza
    forme.set(m.name, { grezza, fine: raffinata && m.name.replace(/_\d+$/, '') !== 'capelli' ? raffina(m.geometry) : grezza });
  });
  return { info, sesso, forme, modello, immagini: { cC, cT, nC, nT, rC, rT, cap }, ambiente: cielo() };
}

// una persona dal corredo: ossa e materiali suoi, forme e immagini in comune
export function vesti({ modello, forme, immagini: { cC, cT, nC, nT, rC, rT, cap }, ambiente }) {
  const pbr = o => new THREE.MeshStandardMaterial({ metalness: 0, roughness: 1, envMap: ambiente, envMapIntensity: 0.35, ...o });
  const materiali = {
    corpo: pbr({ map: cC, normalMap: nC, roughnessMap: rC, normalScale: new THREE.Vector2(1, -1) }),
    testa: pbr({ map: cT, normalMap: nT, roughnessMap: rT, normalScale: new THREE.Vector2(0.8, -0.8) }),
    capelli: cap && pbr({ map: cap, roughness: 0.62, alphaTest: 0.55, envMapIntensity: 0.25 }),
  };
  // le ossa e le maglie: una copia per istanza, la lettura del file si fa una volta sola
  const scena = modello.scene.clone(true), ossa = new Map(), trovate = [], maglie = [];
  scena.traverse(o => { if (o.isSkinnedMesh) trovate.push(o); else if (!o.isMesh) ossa.set(o.name, o); });
  const originali = [];
  modello.scene.traverse(o => { if (o.isSkinnedMesh) originali.push(o); });
  const base = originali[0].skeleton;
  const scheletro = new THREE.Skeleton(base.bones.map(b => ossa.get(b.name)), base.boneInverses.map(m => m.clone()));
  let triangoli = 0;
  for (const m of trovate) {
    const parte = m.name.replace(/_\d+$/, ''), forma = forme.get(m.name);
    m.userData.grezza = forma.grezza;
    m.userData.parte = parte;
    m.geometry = forma.fine;
    m.material = materiali[parte];
    m.bind(scheletro, m.bindMatrix);
    m.frustumCulled = false;
    m.castShadow = true;
    maglie.push(m);
    triangoli += m.geometry.index.count / 3;
    // i bordi dei capelli sfumati, sopra la parte piena
    if (parte === 'capelli' && !TELEFONO) {
      const velo = new THREE.SkinnedMesh(m.geometry, pbr({ map: cap, roughness: 0.62, envMapIntensity: 0.25, transparent: true, depthWrite: false, alphaTest: 0.04 }));
      velo.bind(scheletro, m.bindMatrix);
      velo.morphTargetInfluences = m.morphTargetInfluences;
      velo.morphTargetDictionary = m.morphTargetDictionary;
      velo.frustumCulled = false;
      velo.renderOrder = 2;
      m.parent.add(velo);
      maglie.push(velo);
    }
  }
  return { scena, ossa, scheletro, maglie, triangoli };
}

const V = () => new THREE.Vector3();
const [a0, a1, a2, a3, a4, a5] = [V(), V(), V(), V(), V(), V()];
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();

// gira un osso di "giro" (nel mondo), pesato
function ruota(osso, giro, peso = 1) {
  osso.getWorldQuaternion(q1);
  osso.parent.getWorldQuaternion(q2);
  q0.identity().slerp(giro, peso).multiply(q1);
  osso.quaternion.copy(q2.invert().multiply(q0));
  osso.updateMatrixWorld(true);
}

// due ossa e una meta (gamba o braccio): piega il giunto di mezzo quanto serve, poi punta la meta
function duOssa(sopra, sotto, fine, meta, peso = 1) {
  const A = sopra.getWorldPosition(a0), B = sotto.getWorldPosition(a1), C = fine.getWorldPosition(a2);
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C);
  const d = Math.min(Math.max(a3.subVectors(meta, A).length(), Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-3);
  const ora = a4.subVectors(A, B).angleTo(a5.subVectors(C, B));
  const serve = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2))));
  const asse = a4.subVectors(A, B).cross(a5.subVectors(C, B)).normalize();
  if (asse.lengthSq() < 0.5) return;
  const piega = new THREE.Quaternion().setFromAxisAngle(asse, (serve - ora) * peso);
  ruota(sotto, piega);
  fine.getWorldPosition(C);
  const punta = new THREE.Quaternion().setFromUnitVectors(a4.subVectors(C, A).normalize(), a5.subVectors(meta, A).normalize());
  ruota(sopra, punta, peso);
}

export class Eroe {
  constructor(root, { figura = 0, raffinata = true } = {}) {
    this.root = new THREE.Group();
    root.add(this.root);
    this.corpo = new THREE.Group();
    this.root.add(this.corpo);
    this.corpo.visible = false;
    this.figura = figura;
    this.raffinata = raffinata;
    this.inclina = 0;
    this.statura = this.fisico = 1;
    this.input = { velocita: 0, accovacciato: false, inAcqua: false, mira: false, inAria: false };
    this.stati = null;
    this.suolo = null;
    this.mani = { sinistra: null, destra: null };
    this.pesoMani = { sinistra: 0, destra: 0 };
    this.sguardo = null; this.pesoSguardo = 0;
    this.umore = null;
    this.quando = 0;
    this.fase = null;
    this.battito = 2;
    this.alzata = [0, 0];
    this.pronta = this.carica(figura);
    this.pronta.catch(e => console.warn('protagonista', e));
  }

  static async ha(figura) { return (await elenco()).figure.length > figura; }

  async carica(figura) {
    const n = this.quale = (this.quale || 0) + 1;
    const [c, anim] = await Promise.all([corredo(figura, this.raffinata),
      elenco().then(l => glb(`anim-${l.figure[figura % l.figure.length].donna ? 'f' : 'm'}`))]);
    if (n !== this.quale) return;                        // nel frattempo si è scelta un'altra figura
    this.svuota();
    const { scena, ossa, scheletro, maglie, triangoli } = vesti(c), { info } = c;
    Object.assign(this, { scena, ossa, scheletro, maglie, triangoli, facce: maglie.filter(m => m.morphTargetInfluences && m.material.depthWrite) });
    this.corpo.add(scena);
    this.creaOmbra();

    // le animazioni, ciascuna divisa in gambe e busto
    this.mixer = new THREE.AnimationMixer(scena);
    this.azioni = new Map();
    const durate = {}, metri = {};
    for (const clip of anim.animations) {
      durate[clip.name] = clip.duration;
      if (clip.userData.metri) metri[clip.name] = clip.userData.metri;
      const coppia = [false, true].map(su => {
        const tracce = clip.tracks.filter(t => BUSTO.test(t.name.slice(0, t.name.lastIndexOf('.'))) === su);
        const az = this.mixer.clipAction(new THREE.AnimationClip(`${clip.name}${su ? '-su' : '-giu'}`, clip.duration, tracce));
        az.play();
        az.setEffectiveWeight(0);
        return az;
      });
      this.azioni.set(clip.name, coppia);
    }
    this.sposta = Object.fromEntries(anim.animations.filter(c => c.userData.sposta).map(c => [c.name, c.userData.sposta]));
    this.stati = new Stati(durate, metri);
    this.info = info;
    this.corpo.visible = this.visibile !== false;
    this.aggiorna(0);
  }

  // l'ombra del sole come per la folla: la figura schiacciata a terra, più la macchia sotto i piedi
  creaOmbra() {
    this.sole ||= { value: new THREE.Vector3(0.4, 0.8, 0.45).normalize() };
    const m = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide,
      stencilWrite: true, stencilRef: 0, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.IncrementStencilOp });
    this.terra = { value: 0 };
    m.onBeforeCompile = s => {
      s.uniforms.uSole = this.sole;
      s.uniforms.uTerra = this.terra;
      s.vertexShader = 'uniform vec3 uSole;\nuniform float uTerra;\n' + s.vertexShader.replace('#include <project_vertex>', `
        vec4 qui = modelMatrix * vec4(transformed, 1.0);
        float alto = max(qui.y - uTerra, 0.0);
        qui.xz -= uSole.xz / uSole.y * alto;
        qui.y = uTerra + 0.025;
        vec4 mvPosition = viewMatrix * qui;
        gl_Position = projectionMatrix * mvPosition;`);
    };
    m.customProgramCacheKey = () => 'eroe-ombra';
    this.ombre = this.maglie.filter(x => x.material.depthWrite && !x.material.transparent).map(x => {
      const o = new THREE.SkinnedMesh(x.userData.grezza, m);
      o.bind(this.scheletro, x.bindMatrix);
      o.morphTargetInfluences = x.morphTargetInfluences;
      o.frustumCulled = false;
      o.renderOrder = 1;
      x.parent.add(o);
      return o;
    });
    const L = 64, px = new Uint8Array(L * L * 4);
    for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) px[(y * L + x) * 4 + 3] = Math.round(255 * Math.max(0, 1 - Math.hypot(x - 31.5, y - 31.5) / 31.5) ** 1.6);
    const mappa = new THREE.DataTexture(px, L, L);
    mappa.magFilter = mappa.minFilter = THREE.LinearFilter;
    mappa.needsUpdate = true;
    this.macchia = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#000000', map: mappa, transparent: true, opacity: 0.7, depthWrite: false }));
    this.macchia.position.y = 0.03;
    this.macchia.renderOrder = 1;
    this.corpo.add(this.macchia);
  }

  // ---- gli stessi richiami di Folla (l'indice è sempre 0)
  metti(i, x, y, z, h, a = 'fermo', t = 0) {
    this.posto(x, y, z, h);
    const st = this.stati;
    if (!st) return;
    const POSE = { pugno: ['punch', true], colpo: ['kneel', false], mira: ['aim', true], mira2: ['aim', true], seduto: ['seated', false], su: ['wave', true] };
    if (POSE[a]) st.forza(POSE[a][0], a === 'seduto' ? (performance.now() / 6000) % 1 : t, POSE[a][1]);
    else if (a === 'fermo') { st.forza(null); this.input.velocita = 0; }
    // "passo" e "corsa" seguono già dalla strada fatta (cammina)
  }

  cammina(i, x, y, z, h, fase, quanto, su = false) {
    this.posto(x, y, z, h);
    this.stati?.forza(su ? 'wave' : null, 0.4, true);
    if (this.velocitaData) return;                       // chi la conosce la dà con andatura()
    const ora = performance.now() / 1000, dt = ora - this.quando;
    if (this.fase === null || dt > 0.3) { this.fase = fase; this.quando = ora; this.input.velocita = 0; return; }
    if (dt < 0.008) return;
    const v = quanto > 0.02 ? Math.min(7, Math.abs(fase - this.fase) / 4.3 / dt) : 0;
    this.input.velocita += (v - this.input.velocita) * Math.min(1, dt * 12);
    this.fase = fase; this.quando = ora;
  }

  // la velocità vera in m/s, se chi muove il personaggio la conosce (meglio che ricavarla dai passi)
  andatura(v) { this.velocitaData = true; this.input.velocita = v; }

  pedala() {}                                            // in bici c'è il ciclista del mezzo

  posto(x, y, z, h) {
    this.visibile = true;
    this.corpo.visible = !!this.stati;
    this.corpo.position.set(x, y, z);
    this.corpo.rotation.set(this.inclina, h, 0, 'YXZ');
    this.corpo.scale.set(this.statura * this.fisico, this.statura, this.statura * this.fisico);
  }

  nascondi() { this.visibile = false; this.corpo.visible = false; }

  aspetto(i, { figura, statura, fisico }) {
    if (statura !== undefined) this.statura = statura;
    if (fisico !== undefined) this.fisico = fisico;
    if (figura !== undefined && figura !== this.figura) {
      this.figura = figura;
      this.pronta = this.carica(figura);
      this.pronta.catch(e => console.warn('protagonista', e));
    }
  }

  mano(i, out) {
    const osso = this.ossa?.get('R_Hand');
    if (!osso || !this.corpo.visible) return false;
    this.corpo.updateWorldMatrix(true, true);
    const n = this.scheletro.bones.indexOf(osso), inversa = this.scheletro.boneInverses[n];
    const riposo = a0.setFromMatrixPosition(out.copy(inversa).invert()).clone();
    out.copy(this.root.matrixWorld).invert().multiply(osso.matrixWorld).multiply(inversa).multiply(new THREE.Matrix4().makeTranslation(riposo.x, riposo.y, riposo.z));
    return true;
  }

  // ---- in più
  stato(nome, valore = '') {
    if (!this.stati) return false;
    if (nome === 'crouch') return (this.input.accovacciato = valore !== false), true;
    if (nome === 'swim') return (this.input.inAcqua = valore !== false), true;
    if (nome === 'aim') return (this.input.mira = valore !== false), true;
    return this.stati.richiedi(nome, valore === true ? '' : valore);
  }

  get nomeStato() { return this.stati?.stato || null; }

  afferra(lato, punto) { this.mani[lato] = punto ? (this.mani[lato] || V()).copy(punto) : null; }
  guarda(punto) { this.sguardo = punto ? (this.sguardo || V()).copy(punto) : null; }
  espressione(nome) { this.umore = nome; }

  illumina(camera) {
    if (this.cielo === undefined) {
      let s = this.root;
      while (s.parent) s = s.parent;
      if (!s.isScene) return;
      this.cielo = s.children.find(o => o.isHemisphereLight) || null;
      this.astro = s.children.find(o => o.isDirectionalLight) || null;
    }
    const giorno = this.cielo ? Math.min(1.2, this.cielo.intensity / 1.9) : 1;
    for (const m of this.maglie) m.material.envMapIntensity = 0.55 * giorno;
    if (this.astro) {
      this.sole.value.subVectors(this.astro.position, this.astro.target.position).normalize();
      this.sole.value.y = Math.max(this.sole.value.y, 0.4);
      const forza = Math.min(1, this.astro.intensity / 2.5);
      for (const o of this.ombre) { o.material.opacity = 0.4 * forza; o.visible = forza > 0.02; }
    }
  }

  faccia(dt) {
    this.battito -= dt;
    if (this.battito < -0.15) this.battito = 1.5 + Math.random() * 4;
    const chiusi = this.battito < 0 ? Math.sin(-this.battito / 0.15 * Math.PI) : 0;
    const t = performance.now() / 1000, parla = this.umore === 'parla' || this.stati.azione?.clip === 'talk';
    const male = this.stati.azione?.nome === 'hitReaction' || this.umore === 'smorfia';
    const mete = {
      occhioS: Math.max(chiusi, male ? 0.8 : 0), occhioD: Math.max(chiusi, male ? 0.8 : 0),
      bocca: parla ? 0.1 + 0.25 * Math.abs(Math.sin(t * 9) * Math.sin(t * 3.7)) : this.umore === 'sorpresa' || male ? 0.35 : 0,
      sorrisoS: this.umore === 'sorriso' ? 0.8 : 0, sorrisoD: this.umore === 'sorriso' ? 0.8 : 0,
      ciglia: this.umore === 'sorpresa' ? 0.9 : 0, cipigS: male || this.input.mira ? 0.6 : 0, cipigD: male || this.input.mira ? 0.6 : 0,
    };
    const k = Math.min(1, dt * 12);
    for (const m of this.facce) for (const [nome, j] of Object.entries(m.morphTargetDictionary)) {
      const v = mete[nome] ?? 0;
      m.morphTargetInfluences[j] = nome.startsWith('occhio') ? v : m.morphTargetInfluences[j] + (v - m.morphTargetInfluences[j]) * k;
    }
  }

  // piedi sul terreno, testa che guarda, mani che afferrano: dopo le animazioni
  cinematica(dt) {
    this.corpo.updateWorldMatrix(true, true);
    const fermo = this.input.velocita < 0.3 && ['idle', 'aim', 'interact', 'crouch', 'walk'].includes(this.stati.stato);
    // atterrando da fermi le gambe si piegano ma i piedi restano dov'erano da in piedi: la ripresa
    // dell'atterraggio li allarga, e tornando fermi si vedevano strisciare
    const atterra = this.stati.gambe.some(c => c.clip === 'land');
    if (!atterra && !this.input.inAria && this.stati.gambe.every(c => c.clip.startsWith('idle'))) {
      const gc = this.corpo.getWorldQuaternion(new THREE.Quaternion()).invert();
      this.appoggio = ['L', 'R'].map(l => this.ossa.get(`${l}_Foot`)).map(p => ({
        p: this.corpo.worldToLocal(p.getWorldPosition(V())), q: gc.clone().multiply(p.getWorldQuaternion(new THREE.Quaternion())) }));
    }
    if ((this.suolo || atterra) && !this.input.inAria) {
      const piedi = ['L', 'R'].map(l => this.ossa.get(`${l}_Foot`));
      const base = this.corpo.getWorldPosition(V()), gc = this.corpo.getWorldQuaternion(new THREE.Quaternion());
      const fissi = atterra && this.appoggio;
      const mete = piedi.map((p, i) => fissi ? this.corpo.localToWorld(this.appoggio[i].p.clone()) : p.getWorldPosition(V()));
      const gira = piedi.map((p, i) => fissi ? gc.clone().multiply(this.appoggio[i].q) : p.getWorldQuaternion(new THREE.Quaternion()));
      const dy = mete.map(w => {
        const d = this.suolo ? this.suolo(w.x, w.z) - base.y : 0;
        return this.inclina || !Number.isFinite(d) || Math.abs(d) > 0.45 ? 0 : d;
      });
      const k = Math.min(1, dt * (fermo ? 10 : 25)) || 1;
      this.alzata = this.alzata.map((a, i) => a + (dy[i] - a) * k);
      const basso = Math.min(0, ...this.alzata);
      if (fissi || Math.abs(this.alzata[0]) > 0.004 || Math.abs(this.alzata[1]) > 0.004) {
        mete.forEach((m, i) => { m.y += this.alzata[i]; });
        const bacino = this.ossa.get('Pelvis'), w = bacino.getWorldPosition(V());
        w.y += basso;
        bacino.position.copy(bacino.parent.worldToLocal(w));
        bacino.updateMatrixWorld(true);
        piedi.forEach((p, i) => {
          const l = i ? 'R' : 'L';
          duOssa(this.ossa.get(`${l}_Thigh`), this.ossa.get(`${l}_Calf`), p, mete[i]);
          p.parent.getWorldQuaternion(q0);
          p.quaternion.copy(q0.invert().multiply(gira[i]));
          p.updateMatrixWorld(true);
        });
      }
    }
    for (const [lato, l] of [['sinistra', 'L'], ['destra', 'R']]) {
      this.pesoMani[lato] += ((this.mani[lato] ? 1 : 0) - this.pesoMani[lato]) * Math.min(1, dt * 8);
      if (this.mani[lato]) (this.ultimaPresa ||= {})[lato] = this.mani[lato].clone();
      if (this.pesoMani[lato] > 0.01 && this.ultimaPresa?.[lato])
        duOssa(this.ossa.get(`${l}_UpperArm`), this.ossa.get(`${l}_Forearm`), this.ossa.get(`${l}_Hand`), this.ultimaPresa[lato], this.pesoMani[lato]);
    }
    this.pesoSguardo += ((this.sguardo ? 1 : 0) - this.pesoSguardo) * Math.min(1, dt * 4);
    if (this.pesoSguardo > 0.01) {
      const testa = this.ossa.get('Head'), w = testa.getWorldPosition(V());
      if (this.sguardo) (this.ultimoSguardo ||= V()).copy(this.sguardo);
      const avanti = V().set(0, 0, 1).applyQuaternion(this.corpo.getWorldQuaternion(q0));
      const verso = V().subVectors(this.ultimoSguardo, w).normalize();
      const angolo = avanti.angleTo(verso);
      if (angolo < 2) {                                  // oltre le spalle non si gira
        const giro = new THREE.Quaternion().setFromUnitVectors(avanti, verso);
        ruota(testa, giro, this.pesoSguardo * Math.min(1, 1 / Math.max(angolo, 1e-3)) * 0.8);
      }
    }
  }

  aggiorna(dt) {
    if (!this.stati) return;
    this.stati.aggiorna(dt, this.input);
    const finita = this.stati.finita;
    this.stati.finita = null;
    if (finita && this.sposta[finita]) this.spostato?.(finita, this.sposta[finita]);   // metri, nel verso di chi guarda
    for (const coppia of this.azioni.values()) for (const az of coppia) az.weight = 0;
    for (const [strato, su] of [[this.stati.gambe, 0], [this.stati.busto, 1]]) for (const { clip, peso, t } of strato) {
      const az = this.azioni.get(clip)?.[su];
      if (!az) continue;
      az.weight = peso;
      az.time = Math.min(t, az.getClip().duration - 1e-4);
    }
    this.mixer.update(0);
    this.cinematica(dt);
    this.faccia(dt);
  }

  finito(camera) {
    if (!this.stati) return;
    const ora = performance.now() / 1000, dt = Math.min(0.1, ora - (this.ultimo ?? ora));
    this.ultimo = ora;
    this.illumina(camera);
    this.corpo.updateWorldMatrix(true, false);
    this.terra.value = this.corpo.matrixWorld.elements[13];
    if (this.visibile !== false) this.aggiorna(dt);
  }

  svuota() {
    if (!this.scena) return;
    this.corpo.clear();
    for (const m of [...this.maglie, ...this.ombre]) m.material.dispose();   // forme e immagini restano nel corredo
    this.macchia.material.map.dispose(); this.macchia.material.dispose(); this.macchia.geometry.dispose();
    this.scheletro.dispose();
    this.scena = this.stati = null;
  }

  dispose() {
    this.quale++;
    this.svuota();
    this.root.removeFromParent();
  }
}
