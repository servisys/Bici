// Ortofoto vista dall'alto, stesa su tetti, cortili e prati del centro.
// Copre un quadrato di 1024 m; se l'immagine manca il gioco resta com'era.
import * as THREE from '../vendor/three.module.min.js';

export const AREA = { x: -384, z: -640, side: 1024 };
const BOUNDS = `vec2((p.x - (${AREA.x.toFixed(1)})) / ${AREA.side.toFixed(1)}, (p.y - (${AREA.z.toFixed(1)})) / ${AREA.side.toFixed(1)})`;

// GLSL: coordinate nell'ortofoto del punto p (x,z) e se cade dentro
export const GLSL = `
  vec2 ortoUV(vec2 p) { return ${BOUNDS}; }
  float ortoIn(vec2 u) { return step(0.0, u.x) * step(u.x, 1.0) * step(0.0, u.y) * step(u.y, 1.0); }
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
export function ortoRoof(material, map) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.tOrto = { value: map };
    shader.vertexShader = 'varying vec2 vOrto;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vOrto = position.xz;');
    shader.fragmentShader = 'uniform sampler2D tOrto;\nvarying vec2 vOrto;\n' + GLSL + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec2 u = ortoUV(vOrto);
        diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(tOrto, u).rgb, ortoIn(u));
      }`);
  };
  material.customProgramCacheKey = () => 'orto' + key;
  return material;
}
