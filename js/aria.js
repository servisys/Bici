// Cielo fotografico (HDR) e aria: per ora solo in prova con la grafica nuova (friuli.html?prova=grafica).
// - il cielo è una foto vera scelta secondo ora e meteo (assets/cielo, CC0 da polyhaven.com) e da
//   lei prendono colore la luce, l'acqua, i vetri, il bagnato e le carrozzerie;
// - la foschia ha un volume: più densa in basso, a banchi mossi dal vento, accesa verso il sole;
// - pioggia, spruzzi, neve, coni di luce dei lampioni, lampi e fulmini.
// Sul telefono tutto in versione ridotta. Per provare: &senza=hdr,volume,precipita,lampi,raggi e
// &tempo=sole|cumuli|cirri|nuvole|pioggia|temporale|neve|nebbia con &ora=18:00
import * as THREE from '../vendor/three.module.min.js';
import { gancio, oggi, vento } from './meteo.js';
import { cielo, riflesso as acquaRicca } from './mare.js';
import { nuovoCielo } from './officina.js';
import { velate } from './nuvole.js';

const query = new URLSearchParams(location.search);
const ACCESA = query.get('prova') === 'grafica' || !!globalThis.XPLORE_GRAFICA;     // sempre nella base nuova (prova-osm.html)
const SENZA = new Set(`${query.get('senza') || ''},${globalThis.XPLORE_SENZA || ''}`.split(','));
const con = nome => ACCESA && !SENZA.has(nome);
const TELEFONO = matchMedia('(pointer: coarse)').matches;

// per ogni foto: dove stava il sole (gradi a destra del centro) e i colori medi alti e bassi (lineari)
const FOTO = {
  sereno: { az: 36.1, alto: [0.454, 0.596, 0.845], basso: [1.01, 1.152, 1.359] },
  nuvole: { az: 34.2, alto: [0.43, 0.505, 0.742], basso: [0.516, 0.562, 0.695] },
  velato: { az: 36, alto: [0.521, 0.623, 0.801], basso: [1.003, 1.071, 1.121] },
  coperto: { az: 0, alto: [0.449, 0.497, 0.602], basso: [0.281, 0.3, 0.338] },
  pioggia: { az: 0, alto: [0.244, 0.242, 0.243], basso: [0.115, 0.108, 0.101] },
  tramonto: { az: 38.6, alto: [0.333, 0.437, 0.622], basso: [0.635, 0.586, 0.538] },
  crepuscolo: { az: 0, alto: [0.227, 0.232, 0.376], basso: [0.365, 0.223, 0.25] },
};

// ---- valori condivisi: cielo
export const C = {
  gHdrA: acquaRicca.gHdrA, gHdrB: { value: null }, gHdrGiroA: { value: 0 }, gHdrGiroB: { value: 0 },
  gHdrMisto: { value: 0 }, gHdrForza: { value: 0 }, gHdrTinta: { value: new THREE.Color(1, 1, 1) },
  gLampo: { value: 0 },
};

/** La foto del cielo in una direzione (del mondo): per chi la disegna e per chi la specchia. */
export const CIELO_GLSL = `
#ifndef G_HDR_A
#define G_HDR_A
uniform sampler2D gHdrA;
#endif
uniform sampler2D gHdrB;
uniform float gHdrGiroA, gHdrGiroB, gHdrMisto, gHdrForza, gLampo;
uniform vec3 gHdrTinta;
vec3 gFoto(vec3 d) {
  float giro = atan(d.x, -d.z) / 6.2831853 + 0.5;
  float v = 1.0 - clamp((90.0 - degrees(asin(clamp(d.y, -1.0, 1.0)))) / 95.0, 0.0, 0.999);
  vec3 a = texture2D(gHdrA, vec2(fract(giro + gHdrGiroA), v)).rgb;
  vec3 b = texture2D(gHdrB, vec2(fract(giro + gHdrGiroB), v)).rgb;
  a = min(a, vec3(0.97)); b = min(b, vec3(0.97));
  return mix(a * a / (1.0 - a * a), b * b / (1.0 - b * b), gHdrMisto) * gHdrTinta;
}
// le alte luci si piegano invece di bruciare
vec3 gSpalla(vec3 c) { return mix(c, 0.72 + 0.28 * (1.0 - exp(-(c - 0.72) / 0.28)), step(vec3(0.72), c)); }
`;

function vestiCielo(sky) {
  const m = sky.material;
  Object.assign(m.uniforms, C);
  m.fragmentShader = CIELO_GLSL + m.fragmentShader.replace('// montagne verso nord', `
        if (gHdrForza > 0.0) {
          vec3 f = gFoto(d);
          f += vec3(1.0, 0.86, 0.62) * (smoothstep(0.99995, 0.99998, verso) * 9.0 + pow(verso, 900.0) * 0.7 + pow(verso, 60.0) * 0.12) * disc * (1.0 - night);
          col = mix(col, gSpalla(f), gHdrForza);
        }
        col += vec3(0.55, 0.6, 0.85) * gLampo * (0.35 + 0.65 * fbm(d.xz / (up + 0.12) * 2.0));
        // montagne verso nord`);
  m.needsUpdate = true;
}

// ---- la foschia con il volume: sostituisce quella di three.js in tutti i materiali che la usano
// gAria: [densità, altezza del velo, quota del suolo, banchi] [verso del sole, forza] [colore del sole, tempo]
//        [spostamento dei banchi col vento, lampo]
const ARIA = new Float32Array(16);

if (con('volume')) {
  const unif = { value: ARIA };
  THREE.UniformsLib.fog.gAria = unif;
  for (const s of Object.values(THREE.ShaderLib)) if (s.uniforms.fogColor) s.uniforms.gAria = unif;
  const K = THREE.ShaderChunk;
  K.fog_pars_vertex = K.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth;\n varying vec3 vAria;');
  K.fog_vertex = K.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z;\n vAria = transpose(mat3(viewMatrix)) * mvPosition.xyz;');
  K.fog_pars_fragment = K.fog_pars_fragment.replace('varying float vFogDepth;', `varying float vFogDepth;
  varying vec3 vAria;
  uniform vec4 gAria[4];
  float ariaH(vec3 p) { p = fract(p * 0.3183 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float ariaRumore(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(ariaH(i), ariaH(i + vec3(1, 0, 0)), f.x), mix(ariaH(i + vec3(0, 1, 0)), ariaH(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(ariaH(i + vec3(0, 0, 1)), ariaH(i + vec3(1, 0, 1)), f.x), mix(ariaH(i + vec3(0, 1, 1)), ariaH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`);
  K.fog_fragment += `
  #ifdef USE_FOG
  if (gAria[0].x > 0.0) {
    float lungo = length(vAria);
    vec3 r = vAria / max(lungo, 0.001);
    float alto = gAria[0].y, quota = max(cameraPosition.y - gAria[0].z, -5.0);
    float k = clamp(r.y * lungo / alto, -30.0, 30.0);
    float somma = abs(k) > 0.01 ? (1.0 - exp(-k)) / k : 1.0;
    float spessore = gAria[0].x * exp(-quota / alto) * max(lungo - 5.0, 0.0) * somma;
    // i banchi: si cammina per un tratto lungo lo sguardo e si sente dove l'aria è più densa
    if (gAria[0].w > 0.0) {
      float tratto = min(lungo, 130.0), banchi = 0.0;
      for (int i = 0; i < ${TELEFONO ? 2 : 5}; i++) {
        vec3 p = cameraPosition + r * tratto * (float(i) + 0.5) / ${TELEFONO ? '2.0' : '5.0'};
        banchi += ariaRumore(p * vec3(0.045, 0.14, 0.045) + gAria[3].xyz);
      }
      spessore *= mix(1.0, banchi * ${TELEFONO ? '1.0' : '0.4'}, gAria[0].w * (1.0 - smoothstep(130.0, 400.0, lungo) * 0.7));
    }
    float velo = 1.0 - exp(-spessore);
    float sole = max(dot(r, gAria[1].xyz), 0.0);
    vec3 colore = fogColor + gAria[2].rgb * gAria[1].w * (pow(sole, 6.0) * 0.6 + pow(sole, 48.0)) + vec3(0.5, 0.55, 0.75) * gAria[3].w;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, colore, velo);
    gl_FragColor.rgb += gl_FragColor.rgb * gAria[3].w * 0.7;
  }
  #endif`;
}

// ---- stato
let renderer = null, scena = null, sky = null, meteo = null, tempo = 0;
const testi = {}, caricate = {};
let ora = 'sereno', prima_ = 'sereno';
export const raggi = { x: 0.5, y: 0.5, forza: 0, colore: new THREE.Color('#ffd9a0') };

function foto(nome) {
  if (testi[nome]) return testi[nome];
  const t = new THREE.TextureLoader().load(`assets/cielo/${nome}${TELEFONO ? '-s' : ''}.jpg`,
    () => { caricate[nome] = true; }, undefined, () => { delete testi[nome]; });
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  t.wrapS = THREE.RepeatWrapping;
  testi[nome] = t;
  return t;
}

// quale foto, secondo il tempo e l'altezza del sole
function scegli({ w, gradi, grigio }) {
  if (w.pioggia > 0) return 'pioggia';
  if (grigio > 0.5) return 'coperto';
  if (gradi < 1) return 'crepuscolo';
  if (gradi < 11) return 'tramonto';
  if ((w.alte || 0) > 0.4 || (w.nuvole || 0) > 0.7) return 'velato';
  return (w.nuvole || 0) > 0.15 ? 'nuvole' : 'sereno';
}

const lin = a => new THREE.Color().setRGB(a[0], a[1], a[2]);
const spalla = c => { for (const k of ['r', 'g', 'b']) if (c[k] > 0.72) c[k] = 0.72 + 0.28 * (1 - Math.exp(-(c[k] - 0.72) / 0.28)); return c; };
const NOTTE_FOTO = new THREE.Color(0.055, 0.07, 0.12);

// chiamata da meteo.js ogni volta che ricalcola l'atmosfera
function applica(dati) {
  meteo = dati;
  if (!sky) return;
  const { vero, notte, grigio, w, dir, sopra } = dati;
  const nome = scegli(dati);
  if (nome !== ora) {
    if (C.gHdrMisto.value > 0.5 || C.gHdrForza.value === 0) prima_ = ora;
    ora = nome;
    C.gHdrMisto.value = 0;
  }
  foto(ora);
  if (C.gHdrForza.value === 0) foto(prima_ = ora);
  C.gHdrTinta.value.setRGB(1, 1, 1).lerp(NOTTE_FOTO, notte);
  aggiornaCielo();
  const forza = C.gHdrForza.value;
  if (!forza) return;

  // i colori del cielo vero nell'acqua, nel bagnato, nella foschia e nella luce dall'alto
  const tinta = C.gHdrTinta.value;
  const alto = spalla(lin(FOTO[ora].alto).multiply(tinta));
  const basso = spalla(lin(FOTO[ora].basso).multiply(tinta));
  const nebbia = w.nebbia || 0;
  if (nebbia) { basso.lerp(dati.orizzonte, 0.8); alto.lerp(dati.orizzonte, 0.6); }
  const U = sky.material.uniforms;
  U.horizon.value.lerp(basso, forza * (1 - sopra * 0.5));
  U.zenith.value.lerp(alto, forza);
  U.ridgeColor.value.lerp(U.horizon.value, forza * 0.25);
  U.cover.value *= 1 - forza;                   // le nuvole dipinte lasciano il posto a quelle della foto
  U.cirri.value *= 1 - forza;
  cielo.orizzonte.value.copy(U.horizon.value);
  cielo.zenit.value.copy(U.zenith.value);
  const n = dati.nebbiaColore;
  n.copy(U.horizon.value).convertLinearToSRGB();
  n.setRGB(n.r / dati.tinta.r, n.g / dati.tinta.g, n.b / dati.tinta.b).convertSRGBToLinear();
  const colore = U.zenith.value.clone(), max = Math.max(colore.r, colore.g, colore.b, 1e-4);
  colore.multiplyScalar(1 / max).lerp(new THREE.Color(1, 1, 1), 0.45);
  for (const t of dati.scene) {
    t.scene.fog.color.copy(n);
    if (vero) t.hemi.color.lerp(colore, forza * (1 - notte * 0.6));
  }
  raggi.colore.set('#ffe7bd').lerp(new THREE.Color('#ff9a4d'), dati.alba);
}

// ---- le carrozzerie specchiano il cielo del momento
let pmrem = null, mappa = null, ambiente = null, firma = '', riflettiTra = 0;
function rifletteCielo(dt) {
  if ((riflettiTra -= dt) > 0 || !meteo || !caricate[ora] || C.gHdrMisto.value < 1) return;
  const nuova = `${ora}|${Math.round(meteo.notte * 4)}|${Math.round(Math.atan2(meteo.dir.x, meteo.dir.z) * 4)}`;
  if (nuova === firma) return;
  firma = nuova;
  riflettiTra = TELEFONO ? 30 : 10;
  if (!ambiente) {
    ambiente = new THREE.Scene();
    const volta = new THREE.Mesh(sky.geometry, sky.material);
    volta.scale.setScalar(0.02);
    // sotto l'orizzonte: case e strada, sennò le fiancate specchiano il nulla
    const terra = new THREE.Mesh(new THREE.SphereGeometry(16, 24, 12, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48),
      new THREE.MeshBasicMaterial({ color: '#5d554c', side: THREE.BackSide, fog: false }));
    const lume = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.2), side: THREE.DoubleSide, fog: false }));
    lume.position.set(3, 12, -5);
    lume.lookAt(0, 0, 0);
    ambiente.add(volta, terra, lume);
    ambiente.userData.terra = terra.material;
  }
  ambiente.userData.terra.color.set('#5d554c').multiplyScalar(1 - meteo.notte * 0.85);
  pmrem ||= new THREE.PMREMGenerator(renderer);
  const vecchia = mappa;
  mappa = pmrem.fromScene(ambiente, 0.02);
  nuovoCielo(mappa.texture);
  vecchia?.dispose();
}

function aggiornaCielo() {
  if (!meteo) return;
  const azSole = Math.atan2(meteo.dir.x, -meteo.dir.z) / (Math.PI * 2);
  const giro = nome => FOTO[nome].az / 360 - azSole;
  if (!caricate[ora] && !caricate[prima_]) { C.gHdrForza.value = 0; return; }
  const a = caricate[prima_] ? prima_ : ora;
  C.gHdrA.value = testi[a];
  C.gHdrGiroA.value = giro(a);
  C.gHdrB.value = caricate[ora] ? testi[ora] : testi[a];
  C.gHdrGiroB.value = giro(caricate[ora] ? ora : a);
  // di notte sereno restano le stelle e la luna disegnate; con le nuvole la foto scurita
  C.gHdrForza.value = meteo.vero ? Math.max(1 - meteo.notte, meteo.grigio) * (1 - (meteo.w.nebbia || 0) * 0.85) : 1;
}

// ---- pioggia, spruzzi e neve: tanti quadratini mossi tutti dalla scheda grafica
const P = { t: { value: 0 }, vel: { value: new THREE.Vector3(0, -12, 0) }, chiaro: { value: 1 }, suolo: { value: 0 }, lampade: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -1e5, 0, 0)) } };
const LUME = `
  uniform vec4 lampade[6];
  float lume(vec3 p) { float s = 0.0; for (int i = 0; i < 6; i++) { vec3 d = lampade[i].xyz - p; s += lampade[i].w / (1.0 + dot(d, d) * 0.09); } return min(s, 1.4); }
`;

// friuli.html usa la profondità logaritmica: senza questi pezzi uno shader scritto a mano
// si vede solo contro il cielo (la chiusa del main deve essere l'ultima graffa)
const profondita = (codice, fase) => `#include <common>
#include <logdepthbuf_pars_${fase}>
` + codice.replace(/\}\s*$/, `  #include <logdepthbuf_${fase}>
  }`);

function nuvolaDi(n, vertexShader, fragmentShader, fusione = THREE.NormalBlending) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const caso = new Float32Array(n * 4);
  for (let i = 0; i < caso.length; i++) caso[i] = Math.random();
  g.setAttribute('caso', new THREE.InstancedBufferAttribute(caso, 4));
  g.instanceCount = n;
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: P, vertexShader: profondita(vertexShader, 'vertex'), fragmentShader: profondita(fragmentShader, 'fragment'), transparent: true, depthWrite: false, blending: fusione, side: THREE.DoubleSide }));
  o.userData.tutte = n;
  o.frustumCulled = false;
  o.renderOrder = 1002;
  o.visible = false;
  return o;
}

const gocce = () => nuvolaDi(TELEFONO ? 1600 : 6000, `uniform float t; uniform vec3 vel; attribute vec4 caso; varying vec2 q; varying float forza, luce; ${LUME}
  void main() {
    // due fasce: poche gocce vicine e sfocate, tante lontane e sottili
    bool vicina = caso.w < 0.14;
    vec3 scatola = vicina ? vec3(10.0, 9.0, 10.0) : vec3(46.0, 26.0, 46.0);
    vec3 p = caso.xyz * scatola + vel * t * (0.85 + 0.3 * fract(caso.w * 7.0));
    p = mod(p - cameraPosition, scatola) - scatola * 0.5 + cameraPosition;
    vec3 coda = p - vel * (vicina ? 0.055 : 0.065);
    vec4 a = viewMatrix * vec4(p, 1.0), b = viewMatrix * vec4(coda, 1.0);
    vec2 asse = normalize(a.xy - b.xy + vec2(1e-5, 0.0));
    vec4 mv = mix(b, a, position.y * 0.5 + 0.5);
    mv.xy += vec2(-asse.y, asse.x) * position.x * (vicina ? 0.011 : 0.018);
    q = position.xy;
    forza = (vicina ? 0.45 : 0.42) * smoothstep(0.6, 2.0, -mv.z) * (1.0 - smoothstep(18.0, 24.0, -mv.z));
    luce = lume(p);
    gl_Position = projectionMatrix * mv;
  }`, `uniform float chiaro; varying vec2 q; varying float forza, luce;
  void main() {
    float a = forza * (1.0 - q.x * q.x) * (1.0 - q.y * q.y * q.y * q.y);
    gl_FragColor = vec4(mix(vec3(0.72, 0.78, 0.88) * chiaro, vec3(1.0, 0.76, 0.46), clamp(luce, 0.0, 1.0)), a * (1.0 + luce * 1.6));
  }`);

// le corone d'acqua dove la goccia tocca terra, attorno a chi guarda
const spruzzi = () => nuvolaDi(TELEFONO ? 260 : 900, `uniform float t, suolo; attribute vec4 caso; varying vec2 q; varying float eta, luce; ${LUME}
  void main() {
    float giro = t * (2.2 + caso.w) + caso.z * 10.0;
    eta = fract(giro);
    vec2 posto = fract(caso.xy + floor(giro) * vec2(0.618, 0.414)) * 22.0;
    vec2 p = mod(posto - cameraPosition.xz, 22.0) - 11.0 + cameraPosition.xz;
    vec3 centro = vec3(p.x, suolo + 0.07, p.y);
    vec4 mv = viewMatrix * vec4(centro, 1.0);
    mv.xy += position.xy * vec2(0.02 + 0.05 * eta, 0.012 + 0.03 * eta);
    q = position.xy;
    luce = lume(centro);
    gl_Position = projectionMatrix * mv;
  }`, `uniform float chiaro; varying vec2 q; varying float eta, luce;
  void main() {
    float r = length(vec2(q.x, q.y));
    float a = smoothstep(0.45, 0.8, r) * (1.0 - smoothstep(0.8, 1.0, r)) * (1.0 - eta) * step(-0.2, q.y);
    gl_FragColor = vec4(mix(vec3(0.8, 0.85, 0.93) * chiaro, vec3(1.0, 0.76, 0.46), clamp(luce, 0.0, 1.0)), a * (0.45 + luce));
  }`);

const fiocchi = () => nuvolaDi(TELEFONO ? 1500 : 5000, `uniform float t; uniform vec3 vel; attribute vec4 caso; varying vec2 q; varying float forza, luce; ${LUME}
  void main() {
    bool vicino = caso.w < 0.1;
    vec3 scatola = vicino ? vec3(12.0, 9.0, 12.0) : vec3(44.0, 24.0, 44.0);
    vec3 p = caso.xyz * scatola + vel * t * (0.7 + 0.6 * fract(caso.w * 9.0));
    p.x += sin(t * 0.9 + caso.y * 40.0) * 0.6; p.z += cos(t * 0.7 + caso.x * 40.0) * 0.6;
    p = mod(p - cameraPosition, scatola) - scatola * 0.5 + cameraPosition;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    mv.xy += position.xy * (0.014 + 0.022 * fract(caso.w * 13.0));
    q = position.xy;
    forza = 0.92 * smoothstep(0.4, 1.4, -mv.z) * (1.0 - smoothstep(17.0, 23.0, -mv.z));
    luce = lume(p);
    gl_Position = projectionMatrix * mv;
  }`, `uniform float chiaro; varying vec2 q; varying float forza, luce;
  void main() {
    float a = forza * (1.0 - smoothstep(0.25, 1.0, length(q)));
    gl_FragColor = vec4(mix(vec3(0.95, 0.97, 1.0) * chiaro, vec3(1.0, 0.82, 0.58), clamp(luce * 0.8, 0.0, 1.0)), a);
  }`);

// ---- coni di luce sotto i lampioni, quando nell'aria c'è acqua
function coni() {
  const g = new THREE.CylinderGeometry(0.18, 2.6, 5.4, TELEFONO ? 14 : 24, 1, true).translate(0, -2.7, 0);
  const o = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
    uniforms: { forza: { value: 0 }, t: P.t },
    vertexShader: profondita(`varying vec3 n, mondo; varying float giu;
      void main() {
        giu = -position.y / 5.4;
        vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.0);
        mondo = p.xyz;
        n = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * p;
      }`, 'vertex'),
    fragmentShader: profondita(`uniform float forza, t; varying vec3 n, mondo; varying float giu;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec3 verso = normalize(cameraPosition - mondo);
        // morbido ai bordi, dove si guarda il cono di taglio
        float spessore = pow(abs(dot(normalize(n), verso)), 2.2);
        float a = spessore * (1.0 - giu) * (1.0 - giu * 0.3) * (0.7 + 0.6 * noise(mondo.xz * 1.7 + vec2(mondo.y * 1.3 + t * 0.8, t * 0.3)));
        a *= smoothstep(1.0, 4.0, distance(cameraPosition, mondo));
        gl_FragColor = vec4(vec3(1.0, 0.7, 0.38) * a * forza, 1.0);
      }`, 'fragment'),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }), TELEFONO ? 6 : 14);
  o.frustumCulled = false;
  o.renderOrder = 1001;
  o.visible = false;
  return o;
}

// ---- fulmini: una saetta spezzata lontana, e il suo lampo
let saetta = null, lampoDa = 9, lampoTra = 3;
function disegnaSaetta(camera) {
  const a = Math.atan2(camera.matrixWorld.elements[8], camera.matrixWorld.elements[10]) + Math.PI + (Math.random() - 0.5) * 2;
  const lontano = 700 + Math.random() * 1600, occhi = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
  const cx = occhi.x + Math.sin(a) * lontano, cz = occhi.z + Math.cos(a) * lontano, lato = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
  const punti = [];
  const ramo = (x, y, fine, passi, largo) => {
    let dx = x;
    for (let i = 0; i < passi; i++) {
      const y2 = y - (y - fine) / (passi - i), x2 = dx + (Math.random() - 0.5) * 55;
      const w = largo * (1 - 0.6 * i / passi);
      const p = (s, q) => [cx + lato.x * s, occhi.y + q, cz + lato.z * s];
      punti.push(...p(dx - w, y), ...p(dx + w, y), ...p(x2 + w, y2), ...p(dx - w, y), ...p(x2 + w, y2), ...p(x2 - w, y2));
      if (largo > 2 && Math.random() < 0.22) ramo(x2, y2, y2 - 90 - Math.random() * 80, 5, largo * 0.4);
      dx = x2; y = y2;
    }
  };
  ramo((Math.random() - 0.5) * 100, 520, -20, 16, 2.6);
  saetta.geometry.dispose();
  saetta.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(punti, 3));
  // chi vuole può far sentire il tuono al momento giusto
  dispatchEvent(new CustomEvent('tuono', { detail: { ritardo: lontano / 340, forza: 1 - lontano / 2600 } }));
}

function lampi(dt, camera) {
  const c = con('lampi') && meteo?.vero && meteo.w.temporale && !meteo.sopra;
  if (c && (lampoTra -= dt) <= 0) {
    lampoTra = 4 + Math.random() * 11;
    lampoDa = 0;
    disegnaSaetta(camera);
  }
  lampoDa += dt;
  // due o tre guizzi in mezzo secondo
  const t = lampoDa, v = !c || t > 0.7 ? 0 : Math.max(Math.exp(-t * 22), t > 0.13 ? 0.8 * Math.exp(-(t - 0.13) * 14) : 0, t > 0.34 ? 0.45 * Math.exp(-(t - 0.34) * 9) : 0);
  C.gLampo.value = v * 0.85;
  oggi.lampo = v;
  saetta.visible = v > 0.12;
  saetta.material.opacity = v;
  return v;
}

let pioggia = null, corone = null, neve = null, cono = null, ciSono = false;

/** Una volta sola, dopo aver creato scena e cielo. */
export function prepara(r, s, volta) {
  if (!ACCESA) return;
  renderer = r;
  scena = s;
  sky = volta;
  if (con('hdr')) vestiCielo(sky);
  if (con('precipita')) {
    gancio.precipitazioni = false;            // al posto delle righe e dei punti di meteo.js
    pioggia = gocce(); corone = spruzzi(); neve = fiocchi(); cono = coni();
    scena.add(pioggia, corone, neve, cono);
  }
  saetta = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.86, 0.89, 1), side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  saetta.frustumCulled = false;
  saetta.renderOrder = 1002;
  saetta.visible = false;
  scena.add(saetta);
  gancio.applica = con('hdr') ? applica : dati => { meteo = dati; };
  ciSono = true;
}

const occhi = new THREE.Vector3(), avanti = new THREE.Vector3(), punto = new THREE.Vector3(), matrice = new THREE.Matrix4(), quanti = new THREE.Vector3(1, 1, 1), dritto = new THREE.Quaternion();

/**
 * A ogni fotogramma, prima di disegnare. suolo: quota del terreno sotto il giocatore;
 * lampioni: [{x, y, z, forza}] in coordinate di scena, i più vicini per primi.
 */
export function muovi(dt, { camera, suolo, lampioni = [] }) {
  if (!ciSono || !meteo) return;
  tempo = (tempo + dt) % 600;
  const { w, notte, sopra, vero, dir, grigio, alba } = meteo;
  const sotto = 1 - sopra;
  if (con('hdr')) {
    if (C.gHdrMisto.value < 1 && caricate[ora]) {
      C.gHdrMisto.value = Math.min(1, C.gHdrMisto.value + dt / 5);
      if (C.gHdrMisto.value === 1) prima_ = ora;
    }
    // appena arriva una foto si ricalcolano i colori
    if (C.gHdrForza.value === 0 && caricate[ora]) { aggiornaCielo(); if (C.gHdrForza.value) gancio.rifai?.(); }
    else aggiornaCielo();
    rifletteCielo(dt);
  }
  camera.updateMatrixWorld();
  occhi.setFromMatrixPosition(camera.matrixWorld);
  camera.getWorldDirection(avanti);
  const piove = vero ? (w.pioggia || 0) * sotto : 0, nevica = vero ? (w.neve || 0) * sotto : 0, nebbia = vero ? (w.nebbia || 0) * sotto : 0;
  const v = lampi(dt, camera);

  // l'aria
  ARIA[0] = !vero ? 0.00012 : 0.00022 + 0.0024 * piove + 0.004 * nevica + 0.032 * nebbia + 0.0006 * notte;
  ARIA[1] = nebbia ? 28 : piove || nevica ? 90 : 160;
  ARIA[2] = suolo;
  ARIA[3] = nebbia ? 0.85 : piove || nevica ? 0.6 : 0.3;
  velate.value = C.gHdrForza.value;       // da terra le nuvole le fa la foto
  const luceSole = (1 - notte) * (1 - grigio * 0.85);
  ARIA[4] = dir.x; ARIA[5] = dir.y; ARIA[6] = dir.z; ARIA[7] = vero ? luceSole * (0.35 + 0.5 * alba) : 0.25;
  ARIA[8] = raggi.colore.r; ARIA[9] = raggi.colore.g * 0.98; ARIA[10] = raggi.colore.b; ARIA[11] = tempo;
  const ms = Math.max(0.6, vento.ms);
  ARIA[12] = (ARIA[12] - vento.x * ms * dt * 0.045) % 289;
  ARIA[13] = (ARIA[13] - dt * 0.015) % 289;
  ARIA[14] = (ARIA[14] - vento.z * ms * dt * 0.045) % 289;
  ARIA[15] = v * 0.35;

  // i raggi: dove sta il sole sullo schermo
  punto.copy(dir).multiplyScalar(1000).add(occhi).project(camera);
  const davanti = avanti.dot(dir);
  raggi.x = punto.x * 0.5 + 0.5;
  raggi.y = punto.y * 0.5 + 0.5;
  const fuori = Math.max(Math.abs(punto.x), Math.abs(punto.y));
  raggi.forza = con('raggi') && davanti > 0.2 ? (vero ? luceSole * (1 - nebbia * 0.5) : 0.7) * Math.max(0, Math.min(1, (1.7 - fuori) / 0.7)) * (0.55 + 0.45 * alba) : 0;

  // pioggia, neve e coni di luce
  if (!pioggia) return;
  P.t.value = tempo;
  P.suolo.value = suolo;
  P.chiaro.value = 1 - notte * 0.55 + v * 0.8;
  const spinta = Math.min(14, vento.ms) * 0.55;
  P.vel.value.set(vento.x * spinta, piove ? -13 : -1.3, vento.z * spinta);
  P.lampade.value.forEach((q, i) => {
    const l = notte > 0.05 ? lampioni[i] : null;
    if (l) q.set(l.x, l.y - 0.6, l.z, l.forza * notte); else q.set(0, -1e5, 0, 0);
  });
  const basso = occhi.y - suolo;
  for (const [o, quanto] of [[pioggia, piove], [neve, nevica], [corone, basso < 30 ? piove : 0]]) {
    o.visible = quanto > 0;
    o.geometry.instanceCount = Math.round(o.userData.tutte * (0.25 + 0.75 * quanto));
  }
  const forza = notte * (nebbia * 0.34 + piove * 0.13 + nevica * 0.17 + 0.025);
  cono.visible = notte > 0.2 && lampioni.length > 0 && basso < 120;
  if (cono.visible) {
    cono.material.uniforms.forza.value = forza;
    let n = 0;
    for (const l of lampioni) {
      if (n >= cono.instanceMatrix.count) break;
      if (l.forza <= 0) continue;
      quanti.setScalar(1);
      cono.setMatrixAt(n++, matrice.compose(punto.set(l.x, l.y, l.z), dritto, quanti));
    }
    cono.count = n;
    cono.instanceMatrix.needsUpdate = true;
  }
}
