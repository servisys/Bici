// Cielo con nuvole e, a nord, il profilo delle Prealpi.
import * as THREE from '../vendor/three.module.min.js';

export const HORIZON = '#cfdfea';

export function makeSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { horizon: { value: new THREE.Color(HORIZON) }, sun: { value: new THREE.Vector3(0.45, 0.62, 0.64).normalize() } },
    vertexShader: `varying vec3 dir;
      void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 horizon, sun; varying vec3 dir;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.1; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(dir);
        float up = max(d.y, 0.0);
        vec3 col = mix(horizon, vec3(0.20, 0.42, 0.74), pow(up, 0.55));
        float cloud = smoothstep(0.48, 0.78, fbm(d.xz / (up + 0.12) * 1.3));
        col = mix(col, vec3(0.97, 0.97, 0.96), cloud * smoothstep(0.02, 0.2, up));
        col += vec3(1.0, 0.85, 0.6) * pow(max(dot(d, sun), 0.0), 300.0);
        // montagne verso nord (z negativo)
        float az = atan(d.x, -d.z);
        float ridge = (0.028 + 0.06 * fbm(vec2(az * 4.0, 1.0)) + 0.012 * noise(vec2(az * 40.0, 3.0))) * (1.0 - smoothstep(0.6, 2.0, abs(az)));
        if (d.y < ridge) col = mix(horizon, vec3(0.38, 0.49, 0.62), smoothstep(-0.005, 0.03, d.y));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), material);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}
