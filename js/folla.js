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
//   busto(i, posa, t, peso)                                dalla vita in su un'altra posa (dopo cammina o metti)
// e alla fine finito(camera). "inclina" (angolo) piega indietro chi cade (-PI/2 = disteso).
// aspetto(i, { figura, statura, fisico }) sceglie chi è; mano(i, matrice) dà la mano destra.
import * as THREE from '../vendor/three.module.min.js';

const TELEFONO = matchMedia('(pointer: coarse)').matches;
const BASE = new URL('../assets/persone/', import.meta.url);
const VICINE = TELEFONO ? 8 : 20, ENTRO = 24;      // quante figure dettagliate, ed entro quanti metri
const LATO = TELEFONO ? 768 : 1024;                // lato dell'immagine di ciascuna
const LATO_PRIMA = TELEFONO ? 1536 : 2048;         // e di chi gioca, che si vede sempre da vicino
const OMBRE_ENTRO = 45;
// colori, modi di camminare e passaggi morbidi nuovi: per ora solo in prova
const NUOVA = /prova-eroe/.test(location.pathname) || new URLSearchParams(location.search).get('prova') === 'eroe';

let elencoLetto = null;
const dati = new Map();
const elenco = () => elencoLetto ||= fetch(new URL('persone.json', BASE)).then(r => r.json())
  .then(l => TELEFONO ? l.slice(0, 8) : l).catch(e => { elencoLetto = null; throw e; });
const leggi = nome => {
  if (!dati.has(nome)) dati.set(nome, fetch(new URL(`${nome}.bin`, BASE)).then(r => { if (!r.ok) throw new Error(`${nome}: ${r.status}`); return r.arrayBuffer(); })
    .catch(e => { dati.delete(nome); throw e; }));
  return dati.get(nome);
};

async function immagine(nome, lato, colore = true) {
  const r = await fetch(new URL(`${nome}.webp`, BASE));
  if (!r.ok) throw new Error(`${nome}: ${r.status}`);
  let img = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  if (img.width > lato) {
    const tela = document.createElement('canvas');
    tela.width = tela.height = lato;
    tela.getContext('2d').drawImage(img, 0, 0, lato, lato);
    img.close();
    img = tela;
  }
  const t = new THREE.Texture(img);
  t.flipY = false;
  if (colore) t.colorSpace = THREE.SRGBColorSpace;
  t.premultiplyAlpha = false;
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
attribute vec2 posaSu;    // dalla vita in su: un'altra riga e quanto conta (camminare parlando, mirando)
mat4 ossoIn(int b, int r) {
  return transpose(mat4(texelFetch(tPose, ivec2(b, r), 0), texelFetch(tPose, ivec2(b + 1, r), 0), texelFetch(tPose, ivec2(b + 2, r), 0), vec4(0.0, 0.0, 0.0, 1.0)));
}
// le ossa sopra la vita: schiena alta, collo, testa e braccia
bool busto(int b) { return (b >= 2 && b <= 9) || (b >= 14 && b <= 17); }
mat4 gambeIn(int b) {
  mat4 m = ossoIn(b * 3, int(posa.x));
  if (posa.z > 0.02) m = m * (1.0 - posa.z) + ossoIn(b * 3, int(posa.y)) * posa.z;
  return m;
}
mat4 attacco;             // porta il busto preso dall'altra posa sopra queste gambe
mat4 ossoDi(int b) {
  mat4 m = gambeIn(b);
  if (posaSu.y > 0.02 && busto(b)) m = m * (1.0 - posaSu.y) + attacco * ossoIn(b * 3, int(posaSu.x)) * posaSu.y;
  return m;
}
mat4 pelle() {
  if (posaSu.y > 0.02) {
    mat4 s = ossoIn(6, int(posaSu.x));
    mat3 g = transpose(mat3(s));
    mat4 via = mat4(g);
    via[3] = vec4(-(g * s[3].xyz), 1.0);
    attacco = gambeIn(2) * via;
  }
  ivec4 b = ivec4(osso);
  mat4 m = ossoDi(b.x) * peso.x;
  if (peso.y > 0.0) m += ossoDi(b.y) * peso.y;
  if (peso.z > 0.0) m += ossoDi(b.z) * peso.z;
  if (peso.w > 0.0) m += ossoDi(b.w) * peso.w;
  return m;
}
`;
function innesta(materiale, tPose, altro = null, chiave = 'folla') {
  materiale.onBeforeCompile = s => {
    s.uniforms.tPose = { value: tPose };
    s.vertexShader = PELLE + s.vertexShader
      .replace('void main() {', 'void main() {\n  mat4 Mp = pelle();')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal = mat3(Mp) * objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = (Mp * vec4(transformed, 1.0)).xyz;');
    altro?.(s);
  };
  materiale.customProgramCacheKey = () => chiave;
  return materiale;
}

// la scena del gioco ha un cielo e un sole: qui si aggiunge quello che dà volume a una figura
// piccola: un riempimento dalla parte di chi guarda e un filo di controluce, forti quanto il giorno
const luci = luce => s => {
  Object.assign(s.uniforms, luce);
  // ogni copia con i suoi colori: la tinta dei vestiti gira solo dove c'è stoffa (vedi build.py)
  s.vertexShader = 'attribute vec3 tinta;\nvarying vec3 vTinta;\n' + s.vertexShader.replace('void main() {', 'void main() {\n  vTinta = tinta;');
  s.fragmentShader = 'uniform vec3 uRiempi;\nuniform vec3 uBordo;\nvarying vec3 vTinta;\n' + s.fragmentShader
    .replace('#include <map_fragment>', `#include <map_fragment>
      if (vMapUv.x < 0.5 && diffuseColor.a < 0.9) {
        const vec3 grigio = vec3(0.5774);
        vec3 c = diffuseColor.rgb;
        c = c * cos(vTinta.x) + cross(grigio, c) * sin(vTinta.x) + grigio * dot(grigio, c) * (1.0 - cos(vTinta.x));
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        diffuseColor.rgb = max(mix(vec3(l), c, vTinta.y) * vTinta.z, 0.0);
      }`)
    .replace('#include <specularmap_fragment>', 'float specularStrength = clamp((texture2D(normalMap, vNormalMapUv).a - 0.5) * 2.0, 0.0, 1.0);')
    .replace('#include <opaque_fragment>', `{
      float fronte = saturate(dot(normal, normalize(vViewPosition)));
      outgoingLight += diffuseColor.rgb * uRiempi * (0.25 + 0.75 * fronte);
      outgoingLight += uBordo * pow(1.0 - fronte, 3.0) * (0.04 + diffuseColor.rgb);
    }
    #include <opaque_fragment>`);
};

// l'ombra del sole: la figura schiacciata a terra lungo i raggi. Il segno "già scurito" (stencil)
// evita che braccia e gambe sovrapposte facciano macchie più nere
function ombraSole(tPose, ombra) {
  const m = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide,
    stencilWrite: true, stencilRef: 0, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.IncrementStencilOp });
  innesta(m, tPose, s => {
    s.uniforms.uSole = ombra;
    s.vertexShader = 'uniform vec3 uSole;\n' + s.vertexShader.replace('#include <project_vertex>', `
      vec4 qui = instanceMatrix * vec4(transformed, 1.0);
      float terra = instanceMatrix[3].y;
      float alto = max(qui.y - terra, 0.0);
      qui.xz -= uSole.xz / uSole.y * alto;
      qui.y = terra + 0.025;
      vec4 mvPosition = modelViewMatrix * qui;
      gl_Position = projectionMatrix * mvPosition;`);
  }, 'folla-ombra');
  return m;
}

// e l'ombra di contatto, una macchia morbida sotto i piedi
function macchia(n) {
  const L = 64, px = new Uint8Array(L * L * 4);
  for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) {
    const d = Math.hypot(x - 31.5, y - 31.5) / 31.5;
    px[(y * L + x) * 4 + 3] = Math.round(255 * Math.max(0, 1 - d) ** 1.6);
  }
  const mappa = new THREE.DataTexture(px, L, L);
  mappa.magFilter = mappa.minFilter = THREE.LinearFilter;
  mappa.needsUpdate = true;
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#000000', map: mappa, transparent: true, opacity: 0.75, depthWrite: false }), n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled = false;
  m.renderOrder = 1;
  m.count = 0;
  return m;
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

// vestiti: metà restano quelli dell'originale (al più più chiari o scuri), gli altri cambiano colore
const colori = () => [Math.random() < 0.5 ? 0 : Math.random() * Math.PI * 2, 0.7 + Math.random() * 0.45, 0.7 + Math.random() * 0.55];

export class Folla {
  // n persone; le ultime "ciclisti" vanno in bici; "figure": quali avatar caricare (posti nell'elenco)
  // "dettaglio": immagini grandi, per chi gioca (di base quando la figura è una sola)
  constructor(root, n, ciclisti = 0, { figure = null, dettaglio = n === 1 } = {}) {
    this.root = new THREE.Group();
    root.add(this.root);
    this.n = n;
    this.ciclisti = ciclisti;
    this.inclina = 0;
    this.dettaglio = dettaglio;
    this.figure = [];
    this.luce = { uRiempi: { value: new THREE.Color(0, 0, 0) }, uBordo: { value: new THREE.Color(0, 0, 0) } };
    this.sole = { value: new THREE.Vector3(0.4, 0.8, 0.45).normalize() };
    this.macchie = macchia(n);
    this.root.add(this.macchie);
    const da = Math.floor(Math.random() * 40);
    this.gente = Array.from({ length: n }, (_, i) => ({
      si: false, x: 0, y: 0, z: 0, h: 0, incl: 0, a: 'fermo', ta: 0, b: null, tb: 0, w: 0, su: null, tsu: 0, wsu: 0,
      // chi gioca (una figura sola) resta com'è; fra la gente ognuno ha il suo modo di fare e i suoi colori
      stile: NUOVA && n > 1 ? Math.floor(Math.random() * 10) : 0, tinta: NUOVA && n > 1 ? colori() : [0, 1, 1],
      figura: da + i, statura: i >= n - ciclisti ? 1 : 0.96 + Math.random() * 0.06, fisico: i >= n - ciclisti ? 1 : 0.96 + Math.random() * 0.08,
      t0: Math.random() * 10, px: 0, pz: 0, quando: 0, vel: 0, peso: 0, corsa: 0, attesa: Math.floor(Math.random() * 4),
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
      const coda = this.dettaglio ? '-p' : '', lato = this.dettaglio ? LATO_PRIMA : LATO;
      const [buffer, mappa, rilievo] = await Promise.all([leggi(info.nome),
        immagine(info.nome + coda, lato), immagine(`${info.nome}${coda}-r`, lato / 2, false)]);
      return { info, buffer, mappa, rilievo };
    }));
    this.figure = lette.map(({ info, buffer, mappa, rilievo }) => {
      const [da, n] = info.parti.pose, pose = new Uint16Array(buffer, da, n).slice();
      const tPose = new THREE.DataTexture(pose, info.ossa * 3, info.righe, THREE.RGBAFormat, THREE.HalfFloatType);
      tPose.needsUpdate = true;
      const materiale = innesta(new THREE.MeshPhongMaterial({ map: mappa, normalMap: rilievo, normalScale: new THREE.Vector2(1, -1),
        specular: '#3a3a3a', shininess: 16, alphaTest: 0.4 }), tPose, luci(this.luce), 'folla-luci');
      materiale.addEventListener('dispose', () => tPose.dispose());
      const ombra = innesta(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), tPose);
      const lod = ['v', 'l', 'l'].map((l, quale) => {
        const g = geometria(buffer, info, l), posa = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 3), 3);
        posa.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('posa', posa);
        const su = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 2), 2);
        su.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('posaSu', su);
        g.setAttribute('tinta', new THREE.InstancedBufferAttribute(new Float32Array(this.n * 3), 3).setUsage(THREE.DynamicDrawUsage));
        const m = new THREE.InstancedMesh(g, quale === 2 ? ombraSole(tPose, this.sole) : materiale, this.n);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        if (quale < 2) m.customDepthMaterial = ombra;
        else m.renderOrder = 1;
        m.castShadow = quale === 0;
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
  // cambiando posa di colpo si passa in un quinto di secondo
  metti(i, x, y, z, h, a = 'fermo', ta = 0, b = null, tb = 0, w = 0) {
    const g = this.gente[i], ora = performance.now() / 1000;
    if (NUOVA && !b && g.si && g.a !== a && !g.cammino) g.sfuma = { a: g.a, t: g.ta, da: ora };
    g.cammino = false;
    if (!b && g.sfuma) {
      const resta = 1 - (ora - g.sfuma.da) / 0.2;
      if (resta > 0) b = g.sfuma.a, tb = g.sfuma.t, w = resta;
      else g.sfuma = null;
    }
    this.posto(i, x, y, z, h, a, ta, b, tb, w);
  }

  posto(i, x, y, z, h, a, ta, b = null, tb = 0, w = 0) {
    Object.assign(this.gente[i], { si: true, x, y, z, h, incl: this.inclina, a, ta, b, tb, w, su: null, wsu: 0 });
  }

  // dalla vita in su un'altra posa, mentre le gambe fanno la loro: da chiamare dopo cammina o metti
  busto(i, posa, t = 0, peso = 1) {
    Object.assign(this.gente[i], { su: posa, tsu: t, wsu: posa ? peso : 0 });
  }

  cammina(i, x, y, z, h, fase, quanto, su = false) {
    const g = this.gente[i], ora = performance.now() / 1000, dt = ora - g.quando;
    // chi va svelto corre: la velocità si misura da dove era prima
    if (dt > 0.01) {
      const v = dt < 0.3 ? Math.hypot(x - g.px, z - g.pz) / dt : 0;
      g.vel += (Math.min(v, 8) - g.vel) * Math.min(1, dt * 6);
      // fra fermo, passo e corsa si passa piano
      const k = dt < 0.3 ? Math.min(1, dt * 7) : 1;
      g.peso += (Math.min(1, Math.max(0, quanto / 0.7)) - g.peso) * k;
      g.corsa += ((g.vel > 2.3 && quanto > 0.5 ? 1 : 0) - g.corsa) * k;
      g.px = x; g.pz = z; g.quando = ora;
    }
    g.cammino = true;
    if (su) return this.posto(i, x, y, z, h, 'su', 0);
    const clip = this.figure.length ? this.di(i).info.clip : {};
    const attesa = g.stile === 1 && clip.parla ? 'parla' : g.stile === 2 && clip.telefono ? 'telefono' : g.attesa ? `fermo${g.attesa}` : 'fermo';
    const fermo = (ora + g.t0) / 6, m = fase / 4.3 / g.statura;
    const passi = this.figure.length ? this.di(i).info.passo : [1.3, 2.4];
    const va = g.stile % 3 === 1 && clip.passo2 ? 'passo2' : 'passo', [passo, corsa] = [va === 'passo2' ? passi[2] : passi[0], passi[1]];
    if (g.peso < 0.03) return this.posto(i, x, y, z, h, attesa, fermo);
    if (g.corsa > 0.97) return this.posto(i, x, y, z, h, 'corsa', m / corsa);
    if (g.corsa > 0.03) return this.posto(i, x, y, z, h, va, m / passo, 'corsa', m / corsa, g.corsa);
    this.posto(i, x, y, z, h, va, m / passo, attesa, fermo, 1 - g.peso);
    // qualcuno cammina telefonando
    if (g.stile === 2 && clip.telefono) this.busto(i, 'telefono', fermo);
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

  // le luci della scena, se ci sono: il sole per la direzione delle ombre, il cielo per il resto
  illumina() {
    if (this.cielo === undefined || this.cielo === null && !this.cercato) {
      let s = this.root;
      while (s.parent) s = s.parent;
      this.cielo = this.astro = null;
      for (const o of s.children) {
        if (o.isHemisphereLight) this.cielo = o;
        if (o.isDirectionalLight && !this.astro) this.astro = o;
      }
      this.cercato = !!s.isScene;
    }
    const giorno = this.cielo ? Math.min(1.2, this.cielo.intensity / 1.9) : 1;
    if (this.cielo) {
      this.luce.uRiempi.value.copy(this.cielo.color).multiplyScalar(0.3 * giorno);
      this.luce.uBordo.value.copy(this.cielo.color).multiplyScalar(0.22 * giorno);
    }
    this.forzaSole = 0;
    if (this.astro) {
      const d = this.sole.value.subVectors(this.astro.position, this.astro.target.position).normalize();
      d.y = Math.max(d.y, 0.4);                          // ombre lunghe sì, ma non senza fine
      // le ombre si calcolano dentro il gruppo, che per chi va a piedi gira con lui
      d.applyQuaternion(this.root.getWorldQuaternion(this.q).invert());
      this.forzaSole = Math.min(1, this.astro.intensity / 2.5);
      for (const f of this.figure) f.lod[2].material.opacity = 0.42 * this.forzaSole;
    }
  }

  // dà a ciascuna figura i suoi posti; con la camera sceglie chi è vicino e salta chi è alle spalle
  finito(camera) {
    this.ultima = camera;
    if (!this.figure.length) return;
    this.illumina();
    const forza = this.forzaSole;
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
    this.macchie.count = 0;
    const metti = (f, quale, g, matrice) => {
      const m = f.lod[quale], k = m.count++;
      m.setMatrixAt(k, matrice);
      m.geometry.attributes.posa.setXYZ(k, this.riga(f, g.a, g.ta), g.b ? this.riga(f, g.b, g.tb) : 0, g.b ? g.w : 0);
      m.geometry.attributes.posaSu.setXY(k, g.su ? this.riga(f, g.su, g.tsu) : 0, g.su ? g.wsu : 0);
      m.geometry.attributes.tinta.setXYZ(k, ...g.tinta);
    };
    for (const g of this.gente) {
      if (!g.si || camera && g.dietro) continue;
      const f = this.figure[g.figura % this.figure.length], matrice = this.matrice(g);
      metti(f, !vicini || vicini.has(g) ? 0 : 1, g, matrice);
      if (camera && g.lontano > OMBRE_ENTRO) continue;
      if (forza > 0.02) metti(f, 2, g, matrice);
      // la macchia sotto i piedi: più lunga per chi è disteso o in bici
      const lungo = g.incl < -0.6 ? 1.7 : g.a === 'bici' ? 1.5 : 0.75, indietro = g.incl < -0.6 ? 0.8 : 0;
      this.q.setFromEuler(this.e.set(0, g.h, 0));
      this.p.set(g.x - Math.sin(g.h) * indietro, g.y + 0.03, g.z - Math.cos(g.h) * indietro);
      this.macchie.setMatrixAt(this.macchie.count++, this.M.compose(this.p, this.q, this.s.set(0.75, 1, lungo)));
    }
    this.macchie.visible = this.macchie.count > 0;
    this.macchie.instanceMatrix.needsUpdate = true;
    for (const f of this.figure) for (const m of f.lod) {
      m.visible = m.count > 0;
      if (!m.count) continue;
      m.instanceMatrix.needsUpdate = true;
      for (const a of ['posa', 'posaSu', 'tinta']) m.geometry.attributes[a].needsUpdate = true;
    }
  }

  dispose() {
    this.root.removeFromParent();
    for (const f of this.figure) {
      for (const m of f.lod) { m.geometry.dispose(); m.dispose(); }
      f.lod[2].material.dispose();
      f.lod[0].material.map.dispose();
      f.lod[0].material.normalMap.dispose();
      f.lod[0].material.dispose();
      f.lod[0].customDepthMaterial.dispose();
    }
    this.figure = [];
    this.macchie.material.map.dispose();
    this.macchie.material.dispose();
    this.macchie.geometry.dispose();
  }
}
