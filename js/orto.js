// Ortofoto vista dall'alto, stesa su tetti, cortili e prati del centro.
// Copre un quadrato di 1024 m; se l'immagine manca il gioco resta com'era.
import * as THREE from '../vendor/three.module.min.js';

export const AREA = { x: -384, z: -640, side: 1024 };
export const AREA2 = { x: 853.9, z: -2086, side: 512 };          // via Don Bosco
const bounds = a => `vec2((p.x - (${a.x.toFixed(1)})) / ${a.side.toFixed(1)}, (p.y - (${a.z.toFixed(1)})) / ${a.side.toFixed(1)})`;

// GLSL: ortoSample(p) dà il colore del punto p (x,z) e in "a" se è coperto da
// una delle due foto. Lo shader deve già dichiarare tOrto.
export const GLSL = `
  uniform sampler2D tOrto2;
  float ortoIn(vec2 u) { return step(0.0, u.x) * step(u.x, 1.0) * step(0.0, u.y) * step(u.y, 1.0); }
  vec4 ortoSample(vec2 p) {
    vec2 u = ${bounds(AREA)}, w = ${bounds(AREA2)};
    vec4 a = vec4(texture2D(tOrto, u).rgb, ortoIn(u)), b = vec4(texture2D(tOrto2, w).rgb, ortoIn(w));
    return mix(a, b, b.a);
  }
`;

export function loadOrto(url) {
  return new Promise(done => new THREE.TextureLoader().load(url, t => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;
    t.anisotropy = 8;
    done(t);
  }, undefined, () => done(null)));
}

// Per i tetti: dentro il quadrato il colore viene dalla foto, fuori resta quello di prima
export function ortoRoof(material, map, map2) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.tOrto = { value: map };
    shader.uniforms.tOrto2 = { value: map2 || map };
    shader.vertexShader = 'varying vec2 vOrto;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vOrto = position.xz;');
    shader.fragmentShader = 'uniform sampler2D tOrto;\nvarying vec2 vOrto;\n' + GLSL + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec4 o = ortoSample(vOrto);
        diffuseColor.rgb = mix(diffuseColor.rgb, o.rgb, o.a);
      }`);
  };
  material.customProgramCacheKey = () => 'orto' + key;
  return material;
}
