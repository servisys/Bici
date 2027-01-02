// Grafica più realistica, per ora solo in prova: friuli.html?prova=grafica
// Rilievo di pietre e intonaci, asfalto consumato, vetri che specchiano il cielo, strade bagnate con
// riflessi quando piove, di notte la luce dei lampioni e delle lanterne, foschia (le ombre sono in js/ombre.js),
// alone sulle luci e colore curato. Tutto calcolato dalla scheda grafica: nessuna immagine nuova.
// Senza il parametro non cambia nulla. Per provare un effetto alla volta: &senza=riflessi,alone,
// colore,rilievo,luci,ombre,lanterne,foschia,mare,specchio,angoli,grana
// Su PC, ombreggiatura negli angoli, sotto i cornicioni e al piede delle cose (dalle profondità).
// Dove c'è il mare: cielo nell'acqua, strada del sole e, su PC, lo specchio vero del posto (js/mare.js).
import * as THREE from '../vendor/three.module.min.js';
import { cielo, riflesso as acquaRicca } from './mare.js';
import { acquaCitta } from './barche.js';
import { oggi } from './meteo.js';
import * as aria from './aria.js';

const query = new URLSearchParams(location.search);
export const GRAFICA = query.get('prova') === 'grafica' || !!globalThis.XPLORE_GRAFICA;     // sempre nella base nuova (prova-osm.html)
const SENZA = new Set(`${query.get('senza') || ''},${globalThis.XPLORE_SENZA || ''}`.split(','));
const con = nome => GRAFICA && !SENZA.has(nome);

// sul telefono meno lampioni accesi insieme, niente riflesso vero degli edifici
const TELEFONO = matchMedia('(pointer: coarse)').matches;
// (nella base nuova 10 anche su PC: con 24 la preparazione degli shader su Windows allunga l’avvio)
const LUCI = TELEFONO || globalThis.XPLORE_GRAFICA ? 10 : 24;
const SPECCHIO = 3;          // il livello degli oggetti che si specchiano nel bagnato

// valori condivisi da tutti i materiali: si cambiano qui e valgono subito dappertutto
export const U = {
  gLuci: { value: Array.from({ length: LUCI }, () => new THREE.Vector4(0, -1e5, 0, 0)) },
  gNotte: { value: 0 }, gBagnato: { value: 0 }, gTempo: { value: 0 },
  gOrizzonte: cielo.orizzonte, gZenit: cielo.zenit,
  gPioggia: { value: 0 }, gNeve: { value: 0 },
  ...aria.C,                                   // la foto del cielo
  gRiflesso: acquaRicca.gRiflesso, gRiflessoM: { value: new THREE.Matrix4() }, gPiano: { value: -1e5 }, gConRiflesso: { value: 0 },
};

const DICHIARA = `
uniform vec4 gLuci[${LUCI}];
uniform float gNotte, gBagnato, gTempo, gPiano, gConRiflesso, gPioggia, gNeve;
uniform vec3 gOrizzonte, gZenit;
#ifndef G_RIFLESSO
#define G_RIFLESSO
uniform sampler2D gRiflesso;
#endif
uniform mat4 gRiflessoM;
varying vec3 gMondo;
float gHash(vec2 p) { p = fract(p * vec2(0.3183, 0.3678)) + dot(p, p.yx * 0.0012); return fract(sin(dot(p, vec2(12.99, 78.23))) * 437.58); }
float gRumore(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y); }
${aria.CIELO_GLSL}
// il cielo specchiato in una direzione: la foto, o la sfumatura quando non c'è (notte serena)
vec3 gVolta(vec3 r, vec3 basso, vec3 su, float a, float b) {
  vec3 c = mix(basso, su, smoothstep(a, b, r.y));
  if (gHdrForza > 0.0) c = mix(c, gSpalla(gFoto(normalize(vec3(r.x, max(r.y, 0.02), r.z)))), gHdrForza);
  return c + vec3(0.5, 0.55, 0.8) * gLampo;
}
// rilievo ricavato da un'altezza: inclina la normale quanto cambia da un punto dello schermo all'altro
vec3 gRilievo(vec3 n, float h, vec3 p) {
  vec3 sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - g);
}
`;

// la luce calda dei lampioni più vicini (dove = punto nel sistema della città, n = verso della superficie)
const LAMPIONI = `
  vec3 gAccese(vec3 dove, vec3 n, out float lucido, vec3 verso) {
    float somma = 0.0;
    lucido = 0.0;
    for (int i = 0; i < ${LUCI}; i++) {
      vec3 d = gLuci[i].xyz - dove;
      float r2 = dot(d, d);
      if (r2 > 484.0) continue;
      vec3 l = d * inversesqrt(r2 + 0.01);
      float a = 1.0 - r2 / 484.0;
      a = a * a / (1.0 + r2 * 0.035) * gLuci[i].w;
      somma += a * (0.3 + 0.7 * max(dot(n, l), 0.0));
      // sul bagnato ogni luce lascia una striscia
      if (gBagnato > 0.0) lucido += pow(max(dot(n, normalize(l + verso)), 0.0), 140.0) * gLuci[i].w / (1.0 + r2 * 0.004);
    }
    return vec3(1.0, 0.62, 0.28) * somma;
  }
`;

// aggiunge del codice a un materiale senza perdere quello che già fa
function aggiungi(material, nome, cambia) {
  const prima = material.onBeforeCompile, chiave = material.customProgramCacheKey.call(material);
  material.onBeforeCompile = (shader, renderer) => {
    prima.call(material, shader, renderer);
    Object.assign(shader.uniforms, U);
    shader.vertexShader = 'varying vec3 gMondo;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n gMondo = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    cambia(shader);
  };
  material.customProgramCacheKey = () => `grafica-${nome}-${chiave}`;
}

// ---- il suolo della città (dopo groundShader di world.js, che dice dov'è asfalto, porfido e lastre)
export function terreno(material) {
  if (!GRAFICA) return;
  aggiungi(material, 'suolo', shader => {
    shader.fragmentShader = DICHIARA + 'vec3 gM = vec3(0.0); float gPozza = 0.0, gDuro = 0.0;\n' + LAMPIONI + shader.fragmentShader
      .replace('vec3 m = texture2D(tMask, vMapUv).rgb;', 'vec3 m = texture2D(tMask, vMapUv).rgb; gM = m;')
      .replace('#include <alphamap_fragment>', `{
        gDuro = clamp(gM.r + gM.g + gM.b, 0.0, 1.0);
        float lontano = smoothstep(25.0, 90.0, length(vViewPosition));
        // asfalto consumato: rappezzi, crepe, qualche tombino
        if (gM.r > 0.3) {
          vec2 p = vGround;
          float toppe = gRumore(p * 0.11) * 0.65 + gRumore(p * 0.47) * 0.35;
          diffuseColor.rgb *= mix(1.0, 0.74 + 0.52 * toppe, gM.r);
          float crepa = abs(gRumore(p * 0.7 + gRumore(p * 2.1) * 1.3) - 0.5);
          diffuseColor.rgb *= 1.0 - 0.35 * gM.r * (1.0 - smoothstep(0.004, 0.018, crepa)) * smoothstep(0.55, 0.75, gRumore(p * 0.09 + 31.0)) * (1.0 - lontano);
          vec2 casella = floor(p / 13.0);
          vec2 q = p - (casella + 0.25 + 0.5 * vec2(gHash(casella), gHash(casella + 9.0))) * 13.0;
          float r = length(q);
          if (r < 0.4 && gM.r > 0.8 && gHash(casella + 3.0) > 0.45) {
            float ghisa = 0.032 + 0.018 * step(0.5, fract(q.x * 9.0)) * step(0.5, fract(q.y * 9.0)) * step(r, 0.29);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(ghisa * 1.1, ghisa, ghisa * 0.9), (1.0 - smoothstep(0.36, 0.4, r)) * (1.0 - 0.5 * lontano));
            if (r > 0.31 && r < 0.345) diffuseColor.rgb *= 0.55;
          }
        }
        if (gBagnato > 0.0) {
          gPozza = smoothstep(0.46, 0.62, gRumore(vGround * 0.23) * 0.7 + gRumore(vGround * 0.9) * 0.3) * gDuro * gBagnato;
          diffuseColor.rgb *= 1.0 - gBagnato * (0.25 + 0.28 * gDuro) - 0.22 * gPozza;
        }
      }
      #include <alphamap_fragment>`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      ${con('rilievo') ? `{
        float vicino = 1.0 - smoothstep(14.0, 45.0, length(vViewPosition));
        if (vicino > 0.0 && gDuro > 0.0) {
          float h = dot(diffuseColor.rgb, vec3(0.33));
          normal = gRilievo(normal, h * vicino * (0.05 * gM.g + 0.035 * gM.b + 0.02 * gM.r) * (1.0 - gPozza), -vViewPosition);
        }
      }` : ''}`)
      .replace('#include <opaque_fragment>', `{
        vec3 nW = inverseTransformDirection(normal, viewMatrix);
        vec3 verso = normalize(cameraPosition - gMondo);
        float lucido = 0.0;
        ${con('luci') ? `if (gNotte > 0.01) {
          vec3 luce = gAccese(vec3(vGround.x, vQuota, vGround.y), nW, lucido, verso);
          ${globalThis.XPLORE_GRAFICA ? `// qui il suolo è la foto aerea: le parti bianche, moltiplicate per la luce, bruciavano
          vec3 fondo = diffuseColor.rgb * min(1.0, 0.16 / max(0.001, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))));` : 'vec3 fondo = diffuseColor.rgb;'}
          outgoingLight += (fondo * 6.5 + 0.03) * luce * gNotte;
        }` : ''}
        if (gBagnato > 0.0 && gDuro > 0.05) {
          // nelle pozze l'acqua è ferma (appena increspata dalle gocce), altrove segue la pietra
          vec2 onda = vec2(gRumore(vGround * 5.0 + gTempo * 2.3), gRumore(vGround * 5.0 - gTempo * 2.9)) - 0.5;
          vec3 n = normalize(mix(nW, vec3(onda.x * 0.08, 1.0, onda.y * 0.08), 0.35 + 0.65 * gPozza));
          if (gPioggia > 0.0 && gPozza > 0.05 && length(vViewPosition) < 30.0) {
            // i cerchi delle gocce: due reti di caselle sfalsate, ognuna col suo ritmo
            for (int k = 0; k < 2; k++) {
              vec2 q = vGround * 2.2 + float(k) * 0.47, c = floor(q);
              float fase = gTempo * 1.6 + gHash(c + float(k) * 7.0);
              vec2 d = q - c - 0.5 - (vec2(gHash(c + floor(fase)), gHash(c + floor(fase) + 3.0)) - 0.5) * 0.4;
              float eta = fract(fase), l = length(d), anello = (l - eta * 0.42) * 38.0;
              if (abs(anello) < 3.14) n.xz += d / max(l, 0.01) * sin(anello) * (1.0 - eta) * 0.22 * gPozza;
            }
            n = normalize(n);
          }
          float fresnel = 0.025 + 0.975 * pow(1.0 - clamp(dot(n, verso), 0.0, 1.0), 5.0);
          vec3 r = reflect(-verso, n);
          vec3 riflesso = gVolta(r, gOrizzonte * 0.55, gZenit, 0.08, 0.7) * mix(0.8, 1.0, smoothstep(0.1, 0.5, r.y));
          if (gConRiflesso > 0.0) {
            vec4 p = gRiflessoM * vec4(gMondo, 1.0);
            float quanto = 1.0 - smoothstep(0.6, 2.5, abs(gMondo.y - gPiano));
            if (p.w > 0.0 && quanto > 0.0) {
              vec2 uv = p.xy / p.w + onda * mix(0.02, 0.004, gPozza);
              // la pietra bagnata sfuma il riflesso all'ingiù, la pozza lo tiene nitido
              float s = 0.012 * (1.0 - gPozza);
              vec3 c = texture2D(gRiflesso, uv).rgb * 0.4 + texture2D(gRiflesso, uv + vec2(0.0, s)).rgb * 0.3 + texture2D(gRiflesso, uv - vec2(0.0, s)).rgb * 0.3;
              riflesso = mix(riflesso, c, quanto);
            }
          }
          float forza = gBagnato * gDuro * mix(0.45, 1.0, gPozza);
          outgoingLight = mix(outgoingLight, riflesso, clamp(fresnel * 3.6 * forza + 0.14 * gPozza, 0.0, 0.88));
          outgoingLight += vec3(1.0, 0.7, 0.38) * lucido * gNotte * forza * 0.9;
        }
        if (gNeve > 0.0) {
          // la neve si posa sul piano, a chiazze; sulla strada battuta meno
          float posata = smoothstep(0.75, 0.95, nW.y) * smoothstep(0.62 - 0.45 * gNeve, 0.85 - 0.45 * gNeve, gRumore(vGround * 0.8) * 0.6 + gRumore(vGround * 6.0) * 0.4);
          outgoingLight = mix(outgoingLight, vec3(0.86, 0.89, 0.95) * (0.9 + 0.1 * gRumore(vGround * 30.0)) * (1.0 - 0.55 * gNotte), posata * gNeve * (1.0 - 0.35 * gM.r));
        }
      }
      #include <opaque_fragment>`);
  });
}

// ---- muri, tetti, pietre, arredi: rilievo dalla loro stessa immagine, vetri lucidi, luce dei lampioni
export function muro(material, { rilievo = 0.04, vetri = false } = {}) {
  if (!GRAFICA) return;
  aggiungi(material, `muro${rilievo}${vetri ? 'v' : ''}`, shader => {
    shader.fragmentShader = DICHIARA + 'vec3 gTex = vec3(0.5);\n' + LAMPIONI + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
        gTex = texture2D(map, vMapUv).rgb;
      #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      #ifdef USE_MAP
      ${con('rilievo') && rilievo ? `{
        float vicino = 1.0 - smoothstep(18.0, 60.0, length(vViewPosition));
        if (vicino > 0.0) normal = gRilievo(normal, dot(gTex, vec3(0.33)) * ${rilievo.toFixed(3)} * vicino, -vViewPosition);
      }` : ''}
      #endif`)
      .replace('#include <opaque_fragment>', `{
        vec3 nW = inverseTransformDirection(normal, viewMatrix);
        float lucido;
        // cameraPosition e gMondo sono in scena, i lampioni nel sistema della città (stessa orientazione)
        vec3 verso = normalize(cameraPosition - gMondo);
        ${vetri ? `// i vetri disegnati sono scuri e azzurrini: specchiano il cielo, di più guardati di sbieco
        float vetro = step(gTex.r * 1.18, gTex.b) * (1.0 - smoothstep(0.1, 0.22, gTex.g));
        if (vetro > 0.0) {
          vec3 r = reflect(-verso, nW);
          vec3 specchio = gVolta(r, gOrizzonte * 0.45, gZenit, 0.0, 0.55) * (0.75 + 0.5 * gRumore(r.xz * 6.0 + r.y * 3.0));
          float fresnel = 0.1 + 0.9 * pow(1.0 - clamp(abs(dot(nW, verso)), 0.0, 1.0), 3.0);
          outgoingLight = mix(outgoingLight, specchio, fresnel * vetro * (1.0 - gNotte * 0.6));
        }` : ''}
        ${con('luci') ? `if (gNotte > 0.01) outgoingLight += diffuseColor.rgb * gAccese(vPosto, nW, lucido, verso) * gNotte * 3.6;` : ''}
        // col bagnato i muri scuriscono un poco al piede
        outgoingLight *= 1.0 - 0.12 * gBagnato;
        if (gNeve > 0.0) outgoingLight = mix(outgoingLight, vec3(0.86, 0.89, 0.95) * (1.0 - 0.55 * gNotte), smoothstep(0.25, 0.7, nW.y) * gNeve * 0.9);
      }
      #include <opaque_fragment>`);
    shader.vertexShader = 'varying vec3 vPosto;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vPosto = position;');
    shader.fragmentShader = 'varying vec3 vPosto;\n' + shader.fragmentShader;
  });
}

// ---- arredo ripetuto: lanterne a braccio sui muri delle vie del centro (e l'elenco di tutte le luci)
let lanterna = null;
function pezziLanterna() {
  if (lanterna) return lanterna;
  const unisci = parti => {
    const g = new THREE.BufferGeometry();
    const piatte = parti.map(p => p.toNonIndexed());
    for (const nome of ['position', 'normal']) g.setAttribute(nome, new THREE.Float32BufferAttribute(piatte.flatMap(p => [...p.attributes[nome].array]), 3));
    return g;
  };
  // il muro è a z = 0, la lanterna sporge verso z positivo
  const ferro = unisci([
    new THREE.BoxGeometry(0.16, 0.34, 0.04).translate(0, 3.95, 0.02),
    new THREE.BoxGeometry(0.035, 0.035, 0.46).translate(0, 4.06, 0.23),
    new THREE.ConeGeometry(0.2, 0.14, 4).rotateY(Math.PI / 4).translate(0, 3.98, 0.46),
    new THREE.CylinderGeometry(0.07, 0.05, 0.05, 4).rotateY(Math.PI / 4).translate(0, 3.56, 0.46),
  ]);
  const vetro = new THREE.CylinderGeometry(0.12, 0.08, 0.32, 4, 1, true).rotateY(Math.PI / 4).translate(0, 3.75, 0.46);
  lanterna = {
    ferro, vetro,
    ferroM: new THREE.MeshLambertMaterial({ color: '#23262a' }),
    vetroM: new THREE.MeshBasicMaterial({ color: '#8f8a78', toneMapped: false }),
  };
  return lanterna;
}

export function arredo(world, data, group, lampioni) {
  if (!GRAFICA) return;
  const city = world.city, luci = lampioni.map(([x, z]) => [x, city.height(x, z) + 5.4, z, 1]);
  group.userData.luci = luci;
  // le vie senza lampioni nei dati (quasi tutte, in centro) restano comunque illuminate
  const [ci, cj] = [data.i * 250, data.j * 250];
  const strade = () => {
    for (const r of data.roads) {
      if (r.type < 1 || r.type > 4) continue;
      const p = r.pts;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], len = Math.hypot(dx, dz);
        for (let d = 3; d < len; d += 9) {
          const x = p[i] + dx * d / len, z = p[i + 1] + dz * d / len;
          if (x < ci || x >= ci + 250 || z < cj || z >= cj + 250 || luci.some(l => Math.hypot(l[0] - x, l[2] - z) < 15)) continue;
          luci.push([x, city.height(x, z) + 5.5, z, 0.9]);
        }
      }
    }
  };
  if (!con('lanterne')) return strade();
  const posti = [];
  for (const b of data.buildings) {
    if (b.skip || b.landmark || b.h < 5.5) continue;
    const ring = b.rings[0], n = ring.length / 2;
    if (Math.hypot(ring[0], ring[1]) > 1300) continue;     // solo il centro
    for (let i = 0; i < n; i++) {
      let ax = ring[2 * i], az = ring[2 * i + 1], bx = ring[2 * ((i + 1) % n)], bz = ring[2 * ((i + 1) % n) + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 7) continue;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const via = city.nearestRoad(mx, mz, 16, r => r.type >= 1 && r.type <= 4 && r.name > 0);
      if (!via) continue;
      // il verso del muro che guarda la via
      let ox = -(bz - az) / len, oz = (bx - ax) / len;
      if ((via.x - mx) * ox + (via.z - mz) * oz < 0) { ox = -ox; oz = -oz; }
      const x = ax + (bx - ax) * 0.22 + ox * 0.03, z = az + (bz - az) * 0.22 + oz * 0.03;
      if (city.piani?.vicino(x, z, 2) || city.onRoad(x + ox * 0.5, z + oz * 0.5) && via.d < 1) continue;
      if (posti.some(p => Math.hypot(p[0] - x, p[1] - z) < 13)) continue;
      posti.push([x, z, Math.atan2(ox, oz)]);
    }
  }
  if (!posti.length) return strade();
  const L = pezziLanterna(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), su = new THREE.Vector3(0, 1, 0), uno = new THREE.Vector3(1, 1, 1);
  const ferro = new THREE.InstancedMesh(L.ferro, L.ferroM, posti.length), vetro = new THREE.InstancedMesh(L.vetro, L.vetroM, posti.length);
  posti.forEach(([x, z, a], i) => {
    const y = city.height(x, z);
    m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(su, a), uno);
    ferro.setMatrixAt(i, m);
    vetro.setMatrixAt(i, m);
    luci.push([x + Math.sin(a) * 0.55, y + 3.75, z + Math.cos(a) * 0.55, 0.8]);
  });
  for (const o of [ferro, vetro]) { o.userData.shared = true; o.layers.enable(SPECCHIO); group.add(o); }
  // lo stesso alone dei lampioni, abbassato all'altezza della lanterna (5,6 m × 0,67)
  world.instances(group, 'glow', posti.map(([x, z, a]) => [x + Math.sin(a) * 0.46, z + Math.cos(a) * 0.46, a, 0.67]), false);
  strade();
}

// ciò che si vede riflesso: case e arredi (il suolo no, sta sotto il suo stesso riflesso)
export function specchia(oggetto, tranne) {
  if (!GRAFICA) return;
  oggetto.traverse(o => { if (o !== tranne) o.layers.enable(SPECCHIO); });
}

// ---- scena: ombre, riflesso sul bagnato, alone e colore
let renderer = null, scena = null, specchio = null, occhio = null, posaTra = 0;
let foto = null, quarti = null, quadro = null;
const direzione = new THREE.Vector3(), centro = new THREE.Vector3(), locale = new THREE.Vector3(), scelteDa = new THREE.Vector3();

export function prepara(r, s, hemi, sun) {
  if (!GRAFICA) return;
  renderer = r;
  window.grafica = U;                        // utile per le prove
  scena = s;
  for (const l of [hemi, sun]) l.layers.enable(SPECCHIO);
}

// le luci più vicine a chi guarda (un po' in avanti)
function scegliLuci(world, camera, gruppo) {
  camera.getWorldPosition(centro);
  camera.getWorldDirection(direzione);
  centro.addScaledVector(direzione.setY(0).normalize(), 18);
  locale.copy(centro);
  if (gruppo) locale.sub(gruppo.position).x /= gruppo.scale.x;
  const vicine = [];
  for (const { group } of world.chunks.values())
    for (const l of group.userData.luci || []) {
      const d = (l[0] - locale.x) ** 2 + (l[2] - locale.z) ** 2 + (l[1] - locale.y) ** 2;
      if (d < 4900) vicine.push([d, l]);
    }
  vicine.sort((a, b) => a[0] - b[0]);
  // le ultime entrano in sordina, così non si accendono di colpo
  const limite = vicine.length > LUCI ? vicine[LUCI - 1][0] : 4900;
  U.gLuci.value.forEach((v, i) => {
    const q = vicine[i];
    if (q) v.set(q[1][0], q[1][1], q[1][2], q[1][3] * Math.min(1, (limite - q[0]) / (limite * 0.35) + 0.15));
    else v.set(0, -1e5, 0, 0);
  });
}

// il riflesso vero degli edifici: la scena ridisegnata da sotto terra, a risoluzione ridotta
// c'è mare vicino a chi guarda? (lo specchio costa un disegno in più: lontano dall'acqua non serve)
let alMare = false, cercaTra = 0;
function vicinoAlMare(dt, city, gruppo) {
  if ((cercaTra -= dt) > 0) return alMare;
  cercaTra = 0.5;
  camera0.copy(centro);
  if (gruppo) camera0.sub(gruppo.position).x /= gruppo.scale.x;
  const acqua = acquaCitta(city);
  alMare = [0, 40, 120, 350].some(r => [0, 1, 2, 3, 4, 5, 6, 7].some(k => acqua(camera0.x + r * Math.sin(k * 0.785), camera0.z + r * Math.cos(k * 0.785))));
  return alMare;
}
const camera0 = new THREE.Vector3(), tintaPrima = new THREE.Color();

// per il mare la proiezione si taglia sul pelo dell'acqua, così il fondale non copre lo specchio
function tagliaSotto(camera, piano) {
  const p = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(piano + 0.3)).applyMatrix4(camera.matrixWorldInverse);
  const c = new THREE.Vector4(p.normal.x, p.normal.y, p.normal.z, p.constant), m = camera.projectionMatrix.elements;
  const q = new THREE.Vector4((Math.sign(c.x) + m[8]) / m[0], (Math.sign(c.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
  c.multiplyScalar(2 / c.dot(q));
  m[2] = c.x; m[6] = c.y; m[10] = c.z + 1; m[14] = c.w;
}

function rifletti(camera, piano, mare = false) {
  const misura = renderer.getDrawingBufferSize(new THREE.Vector2());
  const w = Math.round(misura.x / 2), h = Math.round(misura.y / 2);
  if (!specchio) specchio = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, stencilBuffer: true });
  else if (specchio.width !== w || specchio.height !== h) specchio.setSize(w, h);
  occhio ||= new THREE.PerspectiveCamera();
  camera.updateMatrixWorld();
  camera.getWorldPosition(centro);
  camera.getWorldDirection(direzione);
  const su = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
  occhio.position.set(centro.x, 2 * piano - centro.y, centro.z);
  occhio.up.set(su.x, -su.y, su.z);
  occhio.lookAt(centro.x + direzione.x, 2 * piano - centro.y - direzione.y, centro.z + direzione.z);
  occhio.projectionMatrix.copy(camera.projectionMatrix);
  occhio.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
  occhio.far = camera.far;
  occhio.near = camera.near;
  if (mare) occhio.layers.enableAll();
  else occhio.layers.set(SPECCHIO);
  occhio.updateMatrixWorld();
  U.gRiflessoM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(occhio.projectionMatrix).multiply(occhio.matrixWorldInverse);
  U.gConRiflesso.value = 0;
  U.gRiflesso.value = null;                    // non si può leggere il quadro mentre lo si disegna
  acquaRicca.uSpecchioSi.value = 0;
  const ombre = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  // del cielo nel mare si occupa la foto: nello specchio resta trasparente
  const volta = mare && scena.children.find(o => o.material?.uniforms?.zenith);
  const alfa = renderer.getClearAlpha();
  if (mare) {
    renderer.getClearColor(tintaPrima);
    renderer.setClearColor(0x000000, 0);
    if (volta) volta.visible = false;
    tagliaSotto(occhio, piano);
  }
  renderer.setRenderTarget(specchio);
  renderer.render(scena, occhio);
  renderer.setRenderTarget(null);
  if (mare) {
    renderer.setClearColor(tintaPrima, alfa);
    if (volta) volta.visible = true;
    acquaRicca.uSpecchioM.value.copy(U.gRiflessoM.value);
    acquaRicca.uSpecchioSi.value = 0.86;
  }
  renderer.shadowMap.autoUpdate = ombre;
  U.gRiflesso.value = specchio.texture;
  U.gConRiflesso.value = 1;
}

/**
 * Da chiamare a ogni fotogramma prima di disegnare.
 * world: il mondo della città (null sulla carta); gruppo: dove sta dentro la carta;
 * giocatore: {x, y, z} in scena; suolo: quota del terreno sotto di lui.
 */
export function prima(dt, { camera, world, gruppo, giocatore, suolo }) {
  if (!GRAFICA || !renderer) return;
  U.gTempo.value = (U.gTempo.value + dt) % 100;
  vista = camera;
  // dall'alto gli angoli non si vedono: si risparmia il disegno
  daVicino = !!world && camera.getWorldPosition(centro).y - suolo < 60;
  if (daVicino && world.city.mare && giocatore) {
    camera0.set(giocatore.x, giocatore.y, giocatore.z);
    if (gruppo) camera0.sub(gruppo.position).x /= gruppo.scale.x;
    daVicino = !acquaCitta(world.city)(camera0.x, camera0.z);
  }
  U.gNotte.value = oggi.notte;
  U.gBagnato.value = world ? Math.max(oggi.bagnato, oggi.neve * 0.3) : 0;
  U.gPioggia.value = oggi.pioggia;
  U.gNeve.value = world ? oggi.neve : 0;
  if (lanterna) lanterna.vetroM.color.set('#6d6a60').lerp(new THREE.Color('#ffd58a'), oggi.notte);
  camera.getWorldPosition(centro);
  // ogni quarto di secondo, o subito dopo un salto
  if (world && ((posaTra -= dt) <= 0 || centro.distanceTo(scelteDa) > 25)) { posaTra = 0.25; scelteDa.copy(centro); scegliLuci(world, camera, gruppo); }
  // cielo, aria, pioggia e neve: hanno bisogno dei lampioni vicini in coordinate di scena
  const scala = gruppo ? gruppo.scale.x : 1, da = gruppo?.position;
  const lampioni = world ? U.gLuci.value.filter(v => v.w > 0).map(v => ({ x: v.x * scala + (da?.x || 0), y: v.y * (gruppo ? gruppo.scale.y : 1) + (da?.y || 0), z: v.z * scala + (da?.z || 0), forza: v.w })) : [];
  aria.muovi(dt, { camera, suolo, lampioni });
  camera.getWorldPosition(centro);
  const mare = !!world?.city.mare && con('mare');
  acquaRicca.uRicco.value = mare ? 1 : 0;
  acquaRicca.uSpecchioSi.value = 0;
  let pelo = 0;
  if (mare) {
    pelo = (gruppo?.position.y || 0) - world.city.terrain.base * (gruppo?.scale.y || 1);
    acquaRicca.uPelo.value = pelo;
    acquaRicca.uFotoGiro.value = aria.C.gHdrGiroA.value;
    acquaRicca.uFotoForza.value = aria.C.gHdrA.value?.image ? aria.C.gHdrForza.value : 0;
    acquaRicca.uFotoTinta.value.copy(aria.C.gHdrTinta.value);
  }
  if (mare && !TELEFONO && con('specchio') && centro.y - pelo < 150 && vicinoAlMare(dt, world.city, gruppo)) {
    U.gPiano.value = pelo;
    rifletti(camera, pelo, true);
  } else if (world && U.gBagnato.value > 0 && !TELEFONO && con('riflessi') && centro.y - suolo < 45) {
    U.gPiano.value = suolo;
    rifletti(camera, suolo);
  } else U.gConRiflesso.value = 0;
}

// ---- le profondità della scena, per scurire angoli e sottogronda: un disegno a metà risoluzione
// (solo PC). Con la profondità logaritmica da ogni valore si risale ai metri di distanza
let fondo = null, vista = null, daVicino = false;
function profondita() {
  const misura = renderer.getDrawingBufferSize(new THREE.Vector2()), w = misura.x >> 1, h = misura.y >> 1;
  if (!fondo || fondo.width !== w || fondo.height !== h) {
    fondo?.depthTexture.dispose();
    fondo?.dispose();
    fondo = new THREE.WebGLRenderTarget(w, h, { stencilBuffer: true });
    fondo.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type);
    fondo.depthTexture.format = THREE.DepthStencilFormat;
  }
  const ombre = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(fondo);
  renderer.render(scena, vista);
  renderer.setRenderTarget(null);
  renderer.shadowMap.autoUpdate = ombre;
}

let grezzo = null, liscio = null;
function angoliDalleProfondita() {
  const w = fondo.width, h = fondo.height, { incavo, liscia } = quadro;
  if (!grezzo || grezzo.width !== w || grezzo.height !== h) {
    grezzo?.dispose();
    liscio?.dispose();
    [grezzo, liscio] = [0, 1].map(() => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }));
  }
  incavo.uniforms.zeta.value = fondo.depthTexture;
  incavo.uniforms.punti.value.set(w, h);
  incavo.uniforms.lontano.value = vista.far;
  incavo.uniforms.vicino.value = vista.near;
  incavo.uniforms.logaritmo.value = renderer.capabilities.logarithmicDepthBuffer ? 1 : 0;
  incavo.uniforms.fuoco.value = vista.projectionMatrix.elements[5] / 2;
  passa(incavo, grezzo);
  liscia.uniforms.t.value = grezzo.texture;
  liscia.uniforms.punti.value.set(w, h);
  passa(liscia, liscio);
}

// ---- l'ultimo passaggio sull'immagine finita: alone attorno alle luci e colore
const vertice = 'varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const passata = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: vertice, fragmentShader, uniforms, depthTest: false, depthWrite: false });

function prepQuadro(w, h) {
  if (!quadro) {
    const piano = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    piano.frustumCulled = false;
    const s = new THREE.Scene();
    s.add(piano);
    const chiare = passata(`varying vec2 v; uniform sampler2D t; uniform vec2 passo; uniform float soglia;
      void main() {
        vec3 c = vec3(0.0);
        for (int i = 0; i < 4; i++) c += texture2D(t, v + passo * vec2(float(i - 2 * (i / 2)) - 0.5, float(i / 2) - 0.5)).rgb;
        c *= 0.25;
        float l = max(c.r, max(c.g, c.b));
        gl_FragColor = vec4(c * smoothstep(soglia, soglia + 0.25, l), 1.0);
      }`, { t: { value: null }, passo: { value: new THREE.Vector2() }, soglia: { value: 0.8 } });
    const sfoca = passata(`varying vec2 v; uniform sampler2D t; uniform vec2 passo;
      void main() {
        vec3 c = texture2D(t, v).rgb * 0.227;
        c += (texture2D(t, v + passo * 1.385).rgb + texture2D(t, v - passo * 1.385).rgb) * 0.316;
        c += (texture2D(t, v + passo * 3.231).rgb + texture2D(t, v - passo * 3.231).rgb) * 0.070;
        gl_FragColor = vec4(c, 1.0);
      }`, { t: { value: null }, passo: { value: new THREE.Vector2() } });
    const luce = passata(`varying vec2 v; uniform sampler2D t; uniform vec2 sole, forma;
      void main() {
        // si cammina verso il sole raccogliendo il chiaro del cielo: case e alberi lo interrompono
        const int N = ${TELEFONO ? 16 : 36};
        vec2 passo = (sole - v) / float(N);
        float somma = 0.0, peso = 1.0;
        vec2 p = v + passo * fract(sin(dot(v, vec2(12.99, 78.23))) * 437.58);
        for (int i = 0; i < N; i++) {
          if (p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0) {
            vec3 c = texture2D(t, p).rgb;
            float vicino = 1.0 - smoothstep(0.02, 0.42, length((p - sole) * forma));
            somma += smoothstep(0.62, 0.98, dot(c, vec3(0.299, 0.587, 0.114))) * vicino * peso;
          }
          p += passo;
          peso *= ${TELEFONO ? '0.93' : '0.97'};
        }
        gl_FragColor = vec4(vec3(somma / float(N) * 2.6), 1.0);
      }`, { t: { value: null }, sole: { value: new THREE.Vector2() }, forma: { value: new THREE.Vector2(1, 1) } });
    const unione = passata(`varying vec2 v; uniform sampler2D t, alone, fasci; uniform vec3 tintaSole; uniform float forza, notte, bagnato, colore, alba, obiettivo, grana, seme; uniform vec2 punto;
      uniform sampler2D ao; uniform float angoli;
      void main() {
        vec3 c = texture2D(t, v).rgb;
        // i bordi dell'obiettivo sono un po' morbidi (non è una vera profondità di campo)
        vec2 fuori = v - 0.5;
        float morbido = obiettivo * smoothstep(0.16, 0.45, dot(fuori, fuori));
        if (morbido > 0.0) {
          vec2 p = punto * 4.0 * morbido;
          c = (c + texture2D(t, v + p).rgb + texture2D(t, v - p).rgb + texture2D(t, v + vec2(p.x, -p.y)).rgb + texture2D(t, v - vec2(p.x, -p.y)).rgb) * 0.2;
        }
        // l'ombra degli angoli pesa meno dove c'è luce piena (lampioni, cielo)
        if (angoli > 0.0) c *= 1.0 - angoli * texture2D(ao, v).r * (1.0 - 0.6 * smoothstep(0.75, 1.0, dot(c, vec3(0.299, 0.587, 0.114))));
        vec3 a = texture2D(alone, v).rgb * forza;
        c = c + a * (1.0 - c);
        c += texture2D(fasci, v).r * tintaSole * (1.0 - c);
        if (colore > 0.0) {
          float l = dot(c, vec3(0.299, 0.587, 0.114));
          // contrasto morbido, ombre un po' fredde e luci calde, angoli appena più scuri
          c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
          c *= mix(mix(vec3(0.95, 0.99, 1.07), vec3(1.05, 1.0, 0.94), smoothstep(0.15, 0.75, l)), vec3(0.94, 1.0, 1.07), bagnato * 0.6);
          c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.08 - 0.2 * bagnato);
          // all'alba e al tramonto la luce è dorata, con le ombre che virano al viola
          c = mix(c, c * mix(vec3(0.96, 0.92, 1.08), vec3(1.14, 1.0, 0.82), smoothstep(0.1, 0.7, l)), alba);
          vec2 d = v - 0.5;
          c *= 1.0 - 0.32 * smoothstep(0.12, 0.55, dot(d, d));
        }
        // la grana della pellicola: cambia a ogni fotogramma, si vede di più nei toni scuri e medi
        if (grana > 0.0) {
          float g = fract(sin(dot(floor(gl_FragCoord.xy / 1.5) + seme, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
          c += g * grana * (1.0 - 0.6 * dot(c, vec3(0.299, 0.587, 0.114)));
        }
        gl_FragColor = vec4(c, 1.0);
      }`, { t: { value: null }, alone: { value: null }, fasci: { value: null }, tintaSole: { value: new THREE.Vector3() }, forza: { value: 0 }, notte: { value: 0 }, bagnato: { value: 0 }, colore: { value: 1 }, alba: { value: 0 }, obiettivo: { value: 0 }, punto: { value: new THREE.Vector2() }, ao: { value: null }, angoli: { value: 0 }, grana: { value: 0 }, seme: { value: 0 } });
    // quanto ogni punto è in un incavo: per ogni coppia di punti opposti si guarda se in media stanno
    // davanti a lui. Sui piani, anche visti di taglio, l'inverso della distanza è lineare e torna zero,
    // purché si leggano punti esatti della griglia delle profondità
    const incavo = passata(`varying vec2 v; uniform sampler2D zeta; uniform vec2 punti; uniform float lontano, fuoco;
      uniform float vicino, logaritmo;
      float metri(vec2 p) {
        float d = texture2D(zeta, p).x;
        return logaritmo > 0.5 ? exp2(d * log2(lontano + 1.0)) - 1.0 : vicino * lontano / (lontano - d * (lontano - vicino));
      }
      void main() {
        float z = metri(v), somma = 0.0;
        if (z < 140.0) {
          // un raggio di circa 60 cm, contato in punti della griglia
          float r = clamp(0.6 * fuoco / z * punti.y, 3.0, 0.045 * punti.y);
          // otto versi ruotati secondo un disegno di 4x4 punti, che la sfumatura dopo cancella
          vec2 cella = mod(floor(gl_FragCoord.xy), 4.0);
          float giro = (cella.x * 4.0 + cella.y) / 16.0 * 0.3927;
          for (int i = 0; i < 8; i++) {
            float a = float(i) * 0.3927 + giro, l = r * (0.3 + 0.7 * fract(float(i) * 0.618 + 0.25));
            vec2 o = floor(vec2(cos(a), sin(a)) * l + 0.5) / punti;
            float z1 = metri(v + o), z2 = metri(v - o);
            // chi sta molto più avanti o più indietro è un altro oggetto, non un angolo
            if (abs(z1 - z) > 1.6 || abs(z2 - z) > 1.6) continue;
            float dentro = (0.5 / z1 + 0.5 / z2 - 1.0 / z) * z * z;
            // su una superficie vista di striscio una piega da nulla sembra profonda: si riporta
            // alla misura vera secondo quanto il piano sfugge via
            float largo = length(o * punti) / punti.y / fuoco * z, pendenza = 0.5 * (z1 - z2) / max(largo, 0.001);
            dentro /= sqrt(1.0 + pendenza * pendenza);
            // chi sporge molto più di un cornicione non tocca: niente alone attorno a barche, pali e figure
            somma += smoothstep(0.02 + 0.0008 * z, 0.25, dentro) * (1.0 - smoothstep(0.45, 0.9, dentro));
          }
        }
        gl_FragColor = vec4(vec3(min(somma / 8.0 * 2.2, 1.0) * (1.0 - smoothstep(70.0, 140.0, z))), 1.0);
      }`, { zeta: { value: null }, punti: { value: new THREE.Vector2() }, lontano: { value: 1 }, fuoco: { value: 1 }, vicino: { value: 0.3 }, logaritmo: { value: 0 } });
    const liscia = passata(`varying vec2 v; uniform sampler2D t; uniform vec2 punti;
      void main() {
        float somma = 0.0;
        for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) somma += texture2D(t, v + (vec2(float(i), float(j)) - 1.5) / punti).r;
        gl_FragColor = vec4(vec3(somma / 16.0), 1.0);
      }`, { t: { value: null }, punti: { value: new THREE.Vector2() } });
    quadro = { s, piano, chiare, sfoca, luce, unione, incavo, liscia, occhio: new THREE.OrthographicCamera() };
  }
  if (!foto || foto.image.width !== w || foto.image.height !== h) {
    foto?.dispose();
    foto = new THREE.FramebufferTexture(w, h);
    foto.format = THREE.RGBFormat;                 // la tela non ha trasparenza
    foto.internalFormat = 'RGB8';
    foto.minFilter = foto.magFilter = THREE.LinearFilter;
    quarti?.forEach(t => t.dispose());
    quarti = [0, 1].map(() => new THREE.WebGLRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), { depthBuffer: false }));
  }
}

function passa(materiale, dove) {
  quadro.piano.material = materiale;
  renderer.setRenderTarget(dove);
  renderer.render(quadro.s, quadro.occhio);
}

/** Da chiamare subito dopo aver disegnato la scena. */
export function dopo() {
  if (!GRAFICA || !renderer) return;
  const alone = con('alone'), colore = con('colore'), fasci = aria.raggi.forza > 0.02;
  // Nella base nuova è spenta: attorno a colonne, pali e persone disegnava macchie e aloni.
  // Il contatto lo danno già le strisce al piede dei muri e l'ombra del sole.
  const angoli = daVicino && con('angoli') && !TELEFONO && !globalThis.XPLORE_BASE && renderer.capabilities.logarithmicDepthBuffer;
  if (!alone && !colore && !fasci && !angoli && !con('grana')) return;
  const misura = renderer.getDrawingBufferSize(new THREE.Vector2()), w = misura.x, h = misura.y;
  prepQuadro(w, h);
  renderer.copyFramebufferToTexture(foto);
  if (angoli) profondita();
  const { chiare, sfoca, luce, unione } = quadro, notte = oggi.notte, bagnato = oggi.bagnato;
  if (alone) {
    const [a, b] = quarti;
    chiare.uniforms.t.value = foto;
    chiare.uniforms.passo.value.set(2 / w, 2 / h);
    chiare.uniforms.soglia.value = THREE.MathUtils.lerp(0.86, 0.5, notte);      // di giorno solo il riverbero
    passa(chiare, a);
    for (const giro of TELEFONO ? [1] : [1, 2]) {
      sfoca.uniforms.t.value = a.texture;
      sfoca.uniforms.passo.value.set(giro / a.width, 0);
      passa(sfoca, b);
      sfoca.uniforms.t.value = b.texture;
      sfoca.uniforms.passo.value.set(0, giro / a.height);
      passa(sfoca, a);
    }
  }
  if (fasci) {
    // il secondo quadro piccolo è libero: l'alone finito sta nel primo
    const { x, y, forza, colore: c } = aria.raggi;
    luce.uniforms.t.value = foto;
    luce.uniforms.sole.value.set(x, y);
    luce.uniforms.forma.value.set(Math.max(1, w / h), Math.max(1, h / w));
    passa(luce, quarti[1]);
    unione.uniforms.tintaSole.value.set(c.r, c.g, c.b).multiplyScalar(forza);
  } else unione.uniforms.tintaSole.value.set(0, 0, 0);
  unione.uniforms.fasci.value = quarti[1].texture;
  unione.uniforms.t.value = foto;
  unione.uniforms.alone.value = quarti[0].texture;
  unione.uniforms.forza.value = alone ? THREE.MathUtils.lerp(0.22, 0.95, notte) + 0.25 * bagnato : 0;
  unione.uniforms.bagnato.value = bagnato;
  unione.uniforms.colore.value = colore ? 1 : 0;
  unione.uniforms.alba.value = oggi.alba;
  unione.uniforms.obiettivo.value = TELEFONO ? 0 : 1;
  unione.uniforms.punto.value.set(1 / w, 1 / h);
  unione.uniforms.grana.value = con('grana') ? (globalThis.XPLORE_GRAFICA ? 0.01 + 0.006 * notte : 0.045 + 0.025 * notte) : 0;
  unione.uniforms.seme.value = performance.now() % 1000;
  unione.uniforms.angoli.value = angoli ? 0.65 : 0;
  if (angoli) {
    angoliDalleProfondita();
    unione.uniforms.ao.value = liscio.texture;
  }
  passa(unione, null);
}
