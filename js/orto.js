// Ortofoto vista dall'alto, stesa su tetti, cortili e prati (mai sui muri).
// Ogni luogo ha i suoi riquadri e si caricano solo quelli del luogo aperto.
// Se un'immagine manca il gioco resta com'era.
import * as THREE from '../vendor/three.module.min.js';

// x, z: angolo di nord-ovest in metri dall'origine; side: lato est-ovest (e nord-sud,
// se "lato" non dice altro). Se due riquadri
// si sovrappongono vince quello scritto dopo (di solito il più nitido).
export const RIQUADRI = {
  udine: [
    { url: 'assets/orto/centro.jpg', x: -384, z: -640, side: 1024 },
    { url: 'assets/orto/bearzi.jpg', x: 853.9, z: -2086, side: 512 },          // via Don Bosco
  ],
  talmassons: [
    { url: 'assets/orto/talmassons.jpg', x: -535.0, z: -534.5, side: 1023.6, lato: 1024.6 },
    { url: 'assets/orto/ariis.jpg', x: -2911.3, z: 5811.1, side: 1022.0, lato: 1024.6 },
    { url: 'assets/orto/mulino-braida.jpg', x: -3313.9, z: 1344.7, side: 511.0, lato: 511.2 },
  ],
};
const SFUMA = 24;          // metri di passaggio graduale sul bordo di un riquadro

export async function loadOrto(luogo) {
  const caricati = await Promise.all((RIQUADRI[luogo] || []).map(r => new Promise(done => new THREE.TextureLoader().load(r.url, t => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;
    t.anisotropy = 8;
    done({ ...r, t });
  }, undefined, () => done(null)))));
  const buoni = caricati.filter(Boolean);
  return buoni.length ? buoni : null;
}

// GLSL: ortoSample(p) dà il colore del punto p (x,z) e in "a" quanto è coperto
export function ortoGLSL(orto) {
  const n = v => v.toFixed(3);
  return orto.map((_, i) => `uniform sampler2D tOrto${i};\n`).join('') + `
  vec4 ortoUno(sampler2D t, vec2 p, vec4 q) {
    vec2 u = (p - q.xy) / q.zw, b = min(u, 1.0 - u) * q.zw;
    return vec4(texture2D(t, u).rgb, clamp(min(b.x, b.y) / ${n(SFUMA)}, 0.0, 1.0));
  }
  vec4 ortoSample(vec2 p) {
    vec4 o = vec4(0.0), a;
    ${orto.map((r, i) => `a = ortoUno(tOrto${i}, p, vec4(${n(r.x)}, ${n(r.z)}, ${n(r.side)}, ${n(r.lato ?? r.side)}));
    o = vec4(mix(o.rgb, a.rgb, a.a / max(a.a + o.a * (1.0 - a.a), 0.001)), a.a + o.a * (1.0 - a.a));`).join('\n    ')}
    return o;
  }
`;
}

export const ortoUniforms = orto => Object.fromEntries(orto.map((r, i) => [`tOrto${i}`, { value: r.t }]));
export const ortoKey = orto => 'orto' + orto.map(r => r.url).join();

// Per i tetti: dentro i riquadri il colore viene dalla foto, fuori resta quello di prima
export function ortoRoof(material, orto) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, ortoUniforms(orto));
    shader.vertexShader = 'varying vec2 vOrto;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vOrto = position.xz;');
    shader.fragmentShader = 'varying vec2 vOrto;\n' + ortoGLSL(orto) + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec4 o = ortoSample(vOrto);
        diffuseColor.rgb = mix(diffuseColor.rgb, o.rgb, o.a);
      }`);
  };
  material.customProgramCacheKey = () => ortoKey(orto) + key;
  return material;
}
