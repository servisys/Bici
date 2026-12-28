// Le persone vere (pedoni, ciclisti, chi va a piedi): avatar adulti di Microsoft Rocketbox
// (licenza MIT, assets/persone/) con scheletro e passo ripreso da persone. Le pose sono già
// calcolate (tools/persone/build.py): la scheda grafica le legge da una tabella, così ogni figura
// si disegna una volta sola per tutte le sue copie, vicina (dettagliata) o lontana (leggera).
//
// Uso: new Folla(gruppo, quante, ciclisti), poi a ogni fotogramma, per ogni persona i:
//   cammina(i, x, y, z, verso, fase, quanto, braccia_su)   fase: 4,3 per metro; quanto: 0 fermo, 1 passo
//   pedala(i, x, y, z, verso, giro)                        giro: angolo delle pedivelle
//   metti(i, x, y, z, verso, posa, t)                      posa: fermo passo corsa su bici pugno colpo mira mira2 seduto
//   nascondi(i)
// e alla fine finito(camera). "inclina" (angolo) piega indietro chi cade (-PI/2 = disteso).
// aspetto(i, { figura, statura, fisico }) sceglie chi è; mano(i, matrice) dà la mano destra.
import * as THREE from '../vendor/three.module.min.js';

const TELEFONO = matchMedia('(pointer: coarse)').matches;
const BASE = new URL('../assets/persone/', import.meta.url);
const VICINE = TELEFONO ? 8 : 20, ENTRO = 24;      // quante figure dettagliate, ed entro quanti metri
const LATO = TELEFONO ? 768 : 1024;                // lato dell'immagine di ciascuna

let elencoLetto = null;
const dati = new Map();
const elenco = () => elencoLetto ||= fetch(new URL('persone.json', BASE)).then(r => r.json())
  .then(l => TELEFONO ? l.slice(0, 8) : l).catch(e => { elencoLetto = null; throw e; });
const leggi = nome => {
  if (!dati.has(nome)) dati.set(nome, fetch(new URL(`${nome}.bin`, BASE)).then(r => { if (!r.ok) throw new Error(`${nome}: ${r.status}`); return r.arrayBuffer(); })
    .catch(e => { dati.delete(nome); throw e; }));
  return dati.get(nome);
};

async function immagine(nome) {
  const r = await fetch(new URL(`${nome}.webp`, BASE));
  if (!r.ok) throw new Error(`${nome}: ${r.status}`);
  let img = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  if (img.width > LATO) {
    const tela = document.createElement('canvas');
    tela.width = tela.height = LATO;
    tela.getContext('2d').drawImage(img, 0, 0, LATO, LATO);
    img.close();
    img = tela;
  }
  const t = new THREE.Texture(img);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  // una volta sulla scheda grafica, la copia in memoria non serve più (su iPhone la memoria è poca)
  t.onUpdate = () => { t.onUpdate = null; if (img.close) img.close(); else img.width = img.height = 0; };
  return t;
}

// ---- lo scheletro nello shader: le ossa del fotogramma stanno in una riga della tabella
const PELLE = `
uniform highp sampler2D tPose;
attribute vec4 osso;
attribute vec4 peso;
attribute vec3 posa;      // riga, seconda riga, quanto conta la seconda
mat4 ossoIn(int b, int r) {
  return transpose(mat4(texelFetch(tPose, ivec2(b, r), 0), texelFetch(tPose, ivec2(b + 1, r), 0), texelFetch(tPose, ivec2(b + 2, r), 0), vec4(0.0, 0.0, 0.0, 1.0)));
}
mat4 pelleIn(int r) {
  ivec4 b = ivec4(osso) * 3;
  mat4 m = ossoIn(b.x, r) * peso.x;
  if (peso.y > 0.0) m += ossoIn(b.y, r) * peso.y;
  if (peso.z > 0.0) m += ossoIn(b.z, r) * peso.z;
  if (peso.w > 0.0) m += ossoIn(b.w, r) * peso.w;
  return m;
}
mat4 pelle() {
  mat4 m = pelleIn(int(posa.x));
  if (posa.z > 0.02) m = m * (1.0 - posa.z) + pelleIn(int(posa.y)) * posa.z;
  return m;
}
`;
function innesta(materiale, tPose) {
  materiale.onBeforeCompile = s => {
    s.uniforms.tPose = { value: tPose };
    s.vertexShader = PELLE + s.vertexShader
      .replace('void main() {', 'void main() {\n  mat4 Mp = pelle();')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal = mat3(Mp) * objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = (Mp * vec4(transformed, 1.0)).xyz;');
  };
  materiale.customProgramCacheKey = () => 'folla';
  return materiale;
}

function geometria(buffer, info, lod) {
  const leggo = (k, Tipo) => { const [da, n] = info.parti[`${lod}_${k}`]; return new Tipo(buffer, da, n); };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(leggo('pos', Int16Array), v => v / 10000), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(leggo('nor', Int8Array).slice(), 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(leggo('uv', Uint16Array).slice(), 2, true));
  g.setAttribute('osso', new THREE.BufferAttribute(leggo('osso', Uint8Array).slice(), 4));
  g.setAttribute('peso', new THREE.BufferAttribute(leggo('peso', Uint8Array).slice(), 4, true));
  g.setIndex(new THREE.BufferAttribute(leggo('idx', Uint16Array).slice(), 1));
  return g;
}

const MANO_DESTRA = 17;              // posto dell'osso della mano destra nella tabella

export class Folla {
  // n persone; le ultime "ciclisti" vanno in bici; "figure": quali avatar caricare (posti nell'elenco)
  constructor(root, n, ciclisti = 0, { figure = null } = {}) {
    this.root = new THREE.Group();
    root.add(this.root);
    this.n = n;
    this.ciclisti = ciclisti;
    this.inclina = 0;
    this.figure = [];
    const da = Math.floor(Math.random() * 40);
    this.gente = Array.from({ length: n }, (_, i) => ({
      si: false, x: 0, y: 0, z: 0, h: 0, incl: 0, a: 'fermo', ta: 0, b: null, tb: 0, w: 0,
      figura: da + i, statura: i >= n - ciclisti ? 1 : 0.96 + Math.random() * 0.06, fisico: i >= n - ciclisti ? 1 : 0.96 + Math.random() * 0.08,
      t0: Math.random() * 10, px: 0, pz: 0, quando: 0, vel: 0,
    }));
    this.M = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler();
    this.p = new THREE.Vector3(); this.s = new THREE.Vector3();
    this.davanti = new THREE.Vector3(); this.occhio = new THREE.Vector3();
    this.pronta = this.carica(figure).catch(e => console.warn('persone', e));
  }

  async carica(figure) {
    let lista = await elenco();
    if (figure) lista = figure.map(k => lista[k % lista.length]);
    const lette = await Promise.all(lista.map(async info => {
      const [buffer, mappa] = await Promise.all([leggi(info.nome), immagine(info.nome)]);
      return { info, buffer, mappa };
    }));
    this.figure = lette.map(({ info, buffer, mappa }) => {
      const [da, n] = info.parti.pose, pose = new Uint16Array(buffer, da, n).slice();
      const tPose = new THREE.DataTexture(pose, info.ossa * 3, info.righe, THREE.RGBAFormat, THREE.HalfFloatType);
      tPose.needsUpdate = true;
      const materiale = innesta(new THREE.MeshLambertMaterial({ map: mappa, alphaTest: 0.4, side: THREE.DoubleSide }), tPose);
      materiale.addEventListener('dispose', () => tPose.dispose());
      const ombra = innesta(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), tPose);
      const lod = ['v', 'l'].map(l => {
        const g = geometria(buffer, info, l), posa = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 3), 3);
        posa.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('posa', posa);
        const m = new THREE.InstancedMesh(g, materiale, this.n);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.customDepthMaterial = ombra;
        m.castShadow = l === 'v';
        m.frustumCulled = false;
        m.count = 0;
        m.visible = false;
        this.root.add(m);
        return m;
      });
      return { info, pose, lod };
    });
    this.finito(this.ultima);
  }

  aspetto(i, { figura, statura, fisico }) {
    const g = this.gente[i];
    if (figura !== undefined) g.figura = figura;
    if (statura !== undefined) g.statura = statura;
    if (fisico !== undefined) g.fisico = fisico;
  }

  di(i) { return this.figure[this.gente[i].figura % this.figure.length]; }

  nascondi(i) { this.gente[i].si = false; }

  // posa principale "a" al punto ta (in cicli), e una seconda "b" mescolata per la parte w
  metti(i, x, y, z, h, a = 'fermo', ta = 0, b = null, tb = 0, w = 0) {
    Object.assign(this.gente[i], { si: true, x, y, z, h, incl: this.inclina, a, ta, b, tb, w });
  }

  cammina(i, x, y, z, h, fase, quanto, su = false) {
    const g = this.gente[i], ora = performance.now() / 1000, dt = ora - g.quando;
    // chi va svelto corre: la velocità si misura da dove era prima
    if (dt > 0.01) {
      const v = dt < 0.3 ? Math.hypot(x - g.px, z - g.pz) / dt : 0;
      g.vel += (Math.min(v, 8) - g.vel) * Math.min(1, dt * 6);
      g.px = x; g.pz = z; g.quando = ora;
    }
    const fermo = (ora + g.t0) / 4;
    if (su) return this.metti(i, x, y, z, h, 'su', 0);
    const corre = g.vel > 2.3 && quanto > 0.5, m = fase / 4.3 / g.statura;
    const f = this.figure.length ? this.di(i).info.passo : [1.3, 2.4];
    const peso = Math.min(1, Math.max(0, quanto / 0.7));
    this.metti(i, x, y, z, h, corre ? 'corsa' : 'passo', m / f[corre ? 1 : 0], 'fermo', fermo, 1 - peso);
  }

  pedala(i, x, y, z, h, giro) { this.metti(i, x, y, z, h, 'bici', giro / (Math.PI * 2)); }

  riga(f, posa, t) {
    const [da, n] = f.info.clip[posa];
    return da + Math.floor((t - Math.floor(t)) * n) % n;
  }

  matrice(g) {
    this.q.setFromEuler(this.e.set(g.incl, g.h, 0, 'YXZ'));
    return this.M.compose(this.p.set(g.x, g.y, g.z), this.q, this.s.set(g.statura * g.fisico, g.statura, g.statura * g.fisico));
  }

  // la mano destra (per gli attrezzi): in "out" posizione e giro, come nella posa a braccia aperte
  mano(i, out) {
    const g = this.gente[i];
    if (!g.si || !this.figure.length) return false;
    const f = this.di(i), r = this.riga(f, g.a, g.ta), k = (r * f.info.ossa + MANO_DESTRA) * 12, h = THREE.DataUtils.fromHalfFloat;
    const v = Array.from({ length: 12 }, (_, j) => h(f.pose[k + j]));
    out.set(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8], v[9], v[10], v[11], 0, 0, 0, 1);
    out.multiply(this.M.makeTranslation(...f.info.mano));
    out.premultiply(this.matrice(g));
    return true;
  }

  // dà a ciascuna figura i suoi posti; con la camera sceglie chi è vicino e salta chi è alle spalle
  finito(camera) {
    this.ultima = camera;
    if (!this.figure.length) return;
    let vicini = null;
    if (camera) {
      camera.getWorldPosition(this.occhio);
      camera.getWorldDirection(this.davanti);
      const d = this.gente.map(g => {
        const dx = g.x - this.occhio.x, dy = g.y + 1 - this.occhio.y, dz = g.z - this.occhio.z;
        g.lontano = Math.hypot(dx, dz);
        g.dietro = dx * this.davanti.x + dy * this.davanti.y + dz * this.davanti.z < -2.5;
        return g;
      }).filter(g => g.si && !g.dietro && g.lontano < ENTRO).sort((a, b) => a.lontano - b.lontano);
      vicini = new Set(d.slice(0, VICINE));
    }
    for (const f of this.figure) for (const m of f.lod) m.count = 0;
    for (const g of this.gente) {
      if (!g.si || camera && g.dietro) continue;
      const f = this.figure[g.figura % this.figure.length], m = f.lod[!vicini || vicini.has(g) ? 0 : 1], k = m.count++;
      m.setMatrixAt(k, this.matrice(g));
      m.geometry.attributes.posa.setXYZ(k, this.riga(f, g.a, g.ta), g.b ? this.riga(f, g.b, g.tb) : 0, g.b ? g.w : 0);
    }
    for (const f of this.figure) for (const m of f.lod) {
      m.visible = m.count > 0;
      if (!m.count) continue;
      m.instanceMatrix.needsUpdate = true;
      m.geometry.attributes.posa.needsUpdate = true;
    }
  }

  dispose() {
    this.root.removeFromParent();
    for (const f of this.figure) {
      for (const m of f.lod) { m.geometry.dispose(); m.dispose(); }
      f.lod[0].material.map.dispose();
      f.lod[0].material.dispose();
      f.lod[0].customDepthMaterial.dispose();
    }
    this.figure = [];
  }
}
