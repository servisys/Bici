// Ciò che toglie l'aria da modellino: intonaco macchiato e colato, ombra dove
// il muro tocca terra, davanzali e cornici sporgenti che fanno ombra.
import * as THREE from '../vendor/three.module.min.js';

// Macchie e colature calcolate dalla posizione, così non si ripetono
export function weather(material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.vertexShader = 'varying vec3 vWear;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vWear = position;');
    shader.fragmentShader = `varying vec3 vWear;
      float wearHash(vec2 p) { p = fract(p * vec2(0.3183, 0.3678)) + dot(p, p.yx * 0.0012); return fract(sin(dot(p, vec2(12.99, 78.23))) * 437.58); }
      float wearNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(wearHash(i), wearHash(i + vec2(1, 0)), f.x), mix(wearHash(i + vec2(0, 1)), wearHash(i + vec2(1, 1)), f.x), f.y); }
      ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        float along = vWear.x + vWear.z;
        float blotch = wearNoise(vec2(along * 0.45, vWear.y * 0.6)) * 0.65 + wearNoise(vec2(along * 2.6, vWear.y * 2.9)) * 0.35;
        float streak = smoothstep(0.55, 0.95, wearNoise(vec2(along * 3.1, vWear.y * 0.22)));
        diffuseColor.rgb *= (0.8 + 0.38 * blotch) * (1.0 - 0.14 * streak);
      }`);
  };
  material.customProgramCacheKey = () => 'wear' + key;
  return material;
}

// Striscia d'ombra a terra lungo il muro (v = 0 al muro, 1 verso la strada)
export function contactMaterial() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 64;
  const g = c.getContext('2d'), fade = g.createLinearGradient(0, 0, 0, 64);
  fade.addColorStop(0, 'rgba(0,0,0,.55)'); fade.addColorStop(0.35, 'rgba(0,0,0,.22)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade; g.fillRect(0, 0, 4, 64);
  const map = new THREE.CanvasTexture(c);
  map.flipY = false;
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
}

export function contact(mesh, city, p, q, color) {
  const len = p.distanceTo(q);
  if (len < 1) return;
  const ox = -(q.y - p.y) / len * 0.9, oz = (q.x - p.x) / len * 0.9, n = Math.ceil(len / 3);
  for (let k = 0; k < n; k++) {
    const P = (t, out) => {
      const x = p.x + (q.x - p.x) * t + ox * out, z = p.y + (q.y - p.y) * t + oz * out;
      return [x, city.height(x, z) + 0.06, z];
    };
    mesh.quad(P(k / n, 0), P((k + 1) / n, 0), P((k + 1) / n, 1), P(k / n, 1), color, [0, 0, 1, 0, 1, 1, 0, 1]);
  }
}

// Davanzali e cornici vere sopra le finestre disegnate (una per campata e per piano)
export function sills(mesh, p, q, y0, y1, bays, floors, color) {
  const len = p.distanceTo(q), d = { x: (q.x - p.x) / len, z: (q.y - p.y) / len }, out = { x: -d.z, z: d.x };
  const bay = len / bays, floor = (y1 - y0) / floors, shade = color.clone().multiplyScalar(0.5);
  for (let j = 0; j < floors; j++)
    for (let k = 0; k < bays; k++) {
      const ledge = (v, half, depth, h) => {
        const y = y0 + floor * (j + v), mid = bay * (k + 0.5);
        const P = (t, off, up) => [p.x + d.x * t + out.x * off, y + up, p.y + d.z * t + out.z * off];
        const a = mid - half * bay, b = mid + half * bay;
        mesh.quad(P(a, depth, 0), P(b, depth, 0), P(b, depth, h), P(a, depth, h), color);
        mesh.quad(P(a, 0, h), P(a, depth, h), P(b, depth, h), P(b, 0, h), color);
        mesh.quad(P(a, 0, 0), P(b, 0, 0), P(b, depth, 0), P(a, depth, 0), shade);
      };
      ledge(0.2, 0.19, 0.16, 0.09);          // davanzale
      ledge(0.82, 0.18, 0.13, 0.13);         // cornice
    }
}
