// Il mare che si muove: onde lunghe, increspature, creste che si rompono e risacca sulla riva.
// Le onde sono disegnate sulla superficie (colore e luce), non la sollevano: così non coprono
// mai rive, strade, moli e barche. Stesso calcolo in città, da lontano e sulla carta del Friuli,
// in metri del mondo, così passando da una all'altra il disegno continua.
import * as THREE from '../vendor/three.module.min.js';
import { vento } from './meteo.js';

export const MARE = '#4f93b8';

// l'orologio delle onde, condiviso: la scheda video lo rilegge a ogni fotogramma
export const tempo = { get value() {
  if (performance.now() - ultimo > 500) stato.avanza();
  return performance.now() / 1000 % 3600;
} };

// com'è il mare adesso, secondo il vento del meteo (js/meteo.js): forza 0..1, verso delle onde
// (coseno e seno della rotta, 0 gradi = vanno a nord) e cielo coperto 0..1. Senza meteo, o col
// «giorno sereno», il vento è quello leggero di sempre e il mare è appena mosso
const voluta = () => Math.max(0.2, Math.min(1, 0.2 + vento.ms / 14));
let ultimo = 0;
export const stato = {
  forza: { value: 0.4 }, coperto: { value: 0 }, rotta: { value: new THREE.Vector2(1, 0) },
  // il mare si alza e si calma poco alla volta (alla partenza è subito com'è)
  avanza() {
    const t = performance.now(), q = ultimo ? Math.min(1, (t - ultimo) / 6000) : 1;
    ultimo = t;
    stato.forza.value += (voluta() - stato.forza.value) * q;
    stato.coperto.value += ((vento.coperto || 0) - stato.coperto.value) * q;
    stato.rotta.value.set(-vento.z, vento.x);
  },
};
const v = n => n.toFixed(4);
const tinta = new THREE.Color(MARE);       // in lineare, come diffuseColor

export const ONDE_MARE = `
uniform float uForza, uCoperto;
uniform vec2 uRotta;
float caosM(vec2 c) { return fract(sin(dot(mod(c, 289.0), vec2(127.1, 311.7))) * 43758.5453); }
float granaM(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(caosM(i), caosM(i + vec2(1, 0)), f.x), mix(caosM(i + vec2(0, 1)), caosM(i + vec2(1, 1)), f.x), f.y); }
// un treno d'onde lungo "dir": x = altezza (creste strette), y = pendenza. "passo" sono i metri
// coperti da un pixel: le onde troppo fitte per essere viste si spengono, sennò sfarfallano
vec2 ondaM(vec2 p, vec2 dir, float lunga, float passo, float torto) {
  float peso = 1.0 - smoothstep(lunga / 9.0, lunga / 3.0, passo);
  if (peso <= 0.0) return vec2(0.0);
  float k = 6.2832 / lunga, fase = dot(p, normalize(dir)) * k - uOnde * sqrt(9.81 * k) * 0.75 + torto;
  float s = 0.5 + 0.5 * sin(fase);
  return vec2(s * s - 0.375, cos(fase) * s) * peso;
}
vec3 ondeMare(vec3 base, vec2 p0, float passo) {
  // le onde girano col vento; le chiazze restano dove sono
  vec2 p = vec2(dot(p0, uRotta), dot(p0, vec2(-uRotta.y, uRotta.x)));
  float a = granaM(p / 23.0 + vec2(uOnde * 0.05, 0.0)), b = granaM(p / 61.0 - vec2(0.0, uOnde * 0.03));
  float c = granaM(p / 7.0 - vec2(uOnde * 0.12, uOnde * 0.2)), d = granaM(p.yx / 3.3 + vec2(uOnde * 0.21, -uOnde * 0.16));
  vec2 lunga = ondaM(p, vec2(0.22, -1.0), 37.0, passo, b * 5.0) ;
  vec2 media = ondaM(p, vec2(-0.45, -0.9), 15.0, passo, a * 6.0 + b * 3.0);
  vec2 corta = ondaM(p, vec2(0.75, -0.65), 6.3, passo, a * 5.0 + c * 7.0);
  vec2 fine = ondaM(p, vec2(-0.1, -1.0), 2.6, passo, c * 4.0 + d * 7.0);
  float alto = lunga.x * 0.9 + media.x * 0.7 + corta.x * 0.45 + fine.x * 0.25;
  float pendio = lunga.y * 0.8 + media.y * 0.9 + corta.y * 0.7 + fine.y * 0.45;
  vec3 col = base;
  // le chiazze del vento: si vedono anche dall'alto
  float largo = granaM(p / 190.0 + vec2(uOnde * 0.012, -uOnde * 0.02)) * 0.65 + granaM(p / 57.0 - uOnde * 0.04) * 0.35;
  // le onde piccole vanno a gruppi, sennò fanno una trama regolare
  float pendio2 = corta.y * (0.3 + 1.1 * granaM(p / 13.0 + uOnde * 0.07)) + fine.y * (0.2 + 1.2 * d);
  vec2 minuta = ondaM(p, vec2(0.45, -0.9), 1.15, passo, d * 7.0 + c * 9.0);
  pendio = lunga.y * 0.8 + media.y * 0.9 + pendio2 * 0.85 + minuta.y * 0.7 * granaM(p / 4.0 - uOnde * 0.2);
  col *= 0.86 + 0.28 * mix(largo, 0.5, smoothstep(30.0, 120.0, passo));
  col = mix(col, base * vec3(0.45, 0.62, 0.74), clamp(-pendio * 0.75 - alto * 0.25, 0.0, 0.85));   // il fianco in ombra
  col = mix(col, vec3(0.33, 0.62, 0.72), clamp(pendio * 0.45 + alto * 0.3, 0.0, 0.8));              // quello che prende il cielo
  // qualche cresta che si rompe in schiuma
  float rompe = smoothstep(0.42, 0.75, lunga.x * 0.5 + media.x) * smoothstep(0.55, 0.8, granaM(p / 11.0 + uOnde * 0.11))
    * smoothstep(0.35, 0.75, granaM(p * 1.9 - uOnde * 0.6) * 0.6 + granaM(p * 5.3 + uOnde) * 0.4) * (1.0 - smoothstep(1.5, 5.0, passo));
  col = mix(col, vec3(0.86, 0.92, 0.93), clamp(rompe * (0.4 + 1.7 * uForza), 0.0, 0.85));
  // col cielo coperto il mare si fa scuro e grigio
  return mix(col, vec3(dot(col, vec3(0.3, 0.5, 0.2))) * vec3(0.55, 0.68, 0.74), uCoperto * 0.7);
}
`;

// aggiunge le onde a un materiale: "tutto" se è tutto mare, altrimenti solo dove il colore
// è quello del mare (il suolo dipinto, la carta)
// "laguna": a nord di questa z (coordinate della città) l'acqua è riparata e le onde si spengono
export function ondeggia(material, tutto = false, laguna = null) {
  const prima = material.onBeforeCompile, chiave = material.customProgramCacheKey.call(material);
  material.onBeforeCompile = (shader, renderer) => {
    prima.call(material, shader, renderer);
    stato.avanza();
    Object.assign(shader.uniforms, { uOnde: tempo, uForza: stato.forza, uCoperto: stato.coperto, uRotta: stato.rotta });
    shader.vertexShader = (laguna === null ? '' : 'varying float vZ;\n') + 'varying vec2 vOnda;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vOnda = (modelMatrix * vec4(transformed, 1.0)).xz;' + (laguna === null ? '' : ' vZ = transformed.z;'));
    // il passo si misura fuori dal se: dentro un ramo le derivate non sono affidabili
    const quanto = tutto ? '1.0' : `1.0 - smoothstep(0.06, 0.13, distance(diffuseColor.rg / max(diffuseColor.b, 0.001), vec2(${v(tinta.r / tinta.b)}, ${v(tinta.g / tinta.b)})))`;
    shader.fragmentShader = (laguna === null ? '' : 'varying float vZ;\n') + 'varying vec2 vOnda;\n' + 'uniform float uOnde;\n' + ONDE_MARE + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        float passo = max(length(dFdx(vOnda)), length(dFdy(vOnda)));
        float mare = ${tutto ? '1.0' : `diffuseColor.b > 0.2 ? ${quanto} : 0.0`};
        // il mare piatto ha un colore solo, senza la grana della terra
        if (mare > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, ondeMare(vec3(${v(tinta.r)}, ${v(tinta.g)}, ${v(tinta.b)}), vOnda, passo), mare);
        ${laguna === null ? '' : `if (mare > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${v(tinta.r)}, ${v(tinta.g)}, ${v(tinta.b)}) * 0.92, 0.7 * mare * (1.0 - smoothstep(${v(laguna - 250)}, ${v(laguna)}, vZ)));`}
      }`);
  };
  material.customProgramCacheKey = () => `onde${tutto ? 1 : 0}-${laguna}-${chiave}`;
  return material;
}

// La risacca: una striscia sull'acqua lungo la riva. uv.x sono i metri lungo la riva,
// uv.y va da 0 (riva) a 1 (al largo).
export function materialeRisacca() {
  const material = new THREE.MeshLambertMaterial({ color: '#f2f7f6', transparent: true, depthWrite: false,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  material.defines = { USE_UV: '' };
  material.onBeforeCompile = shader => {
    stato.avanza();
    Object.assign(shader.uniforms, { uOnde: tempo, uForza: stato.forza, uCoperto: stato.coperto, uRotta: stato.rotta });
    shader.fragmentShader = 'uniform float uOnde;\n' + ONDE_MARE + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        float s = vUv.x, d = vUv.y;
        float g = granaM(vec2(s / 3.1, d * 3.0 - uOnde * 0.5)), h = granaM(vec2(s * 1.7, d * 7.0 + uOnde * 0.7));
        // le lingue di schiuma che arrivano una dopo l'altra, e il filo bianco sulla battigia
        float onda = fract(d * 1.3 + uOnde * 0.23 + granaM(vec2(s / 13.0, 0.5)) * 0.9);
        float lingua = smoothstep(0.62, 0.86, onda) * (1.0 - smoothstep(0.9, 1.0, onda)) * (1.0 - d);
        float filo = (1.0 - smoothstep(0.05, 0.2 + 0.1 * sin(uOnde * 1.4 + s * 0.21), d));
        diffuseColor.a = clamp(max(lingua, filo * 0.9) * (0.35 + 0.9 * g) * (0.6 + 0.6 * h), 0.0, 0.95);
      }`);
  };
  material.customProgramCacheKey = () => 'risacca';
  return material;
}
