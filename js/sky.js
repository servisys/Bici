// Cielo con nuvole e, a nord, il profilo delle Prealpi.
import * as THREE from '../vendor/three.module.min.js';

export const HORIZON = '#cfdfea';

export function makeSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    // i valori di partenza sono il giorno sereno; meteo.js li cambia con l'ora e il tempo
    uniforms: {
      horizon: { value: new THREE.Color(HORIZON) }, sun: { value: new THREE.Vector3(0.45, 0.62, 0.64).normalize() },
      zenith: { value: new THREE.Color().setRGB(0.20, 0.42, 0.74) }, cloudColor: { value: new THREE.Color().setRGB(0.97, 0.97, 0.96) },
      ridgeColor: { value: new THREE.Color().setRGB(0.38, 0.49, 0.62) }, cover: { value: 0.4 }, night: { value: 0 }, disc: { value: 1 },
      time: { value: 0 }, drift: { value: new THREE.Vector2() }, cirri: { value: 0 },
    },
    vertexShader: `varying vec3 dir;
      void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 horizon, sun, zenith, cloudColor, ridgeColor; uniform float cover, night, disc, time, cirri; uniform vec2 drift; varying vec3 dir;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.1; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(dir);
        float up = max(d.y, 0.0);
        vec3 col = mix(horizon, zenith, pow(up, 0.55));
        if (night > 0.01) {
          vec2 cella = floor(d.xz / (up + 0.4) * 190.0);
          col += vec3(0.8, 0.85, 1.0) * ${globalThis.XPLORE_GRAFICA
            // solo a notte fatta, e punti piccoli invece di caselle intere
            ? 'smoothstep(0.75, 1.0, night) * (1.0 - smoothstep(0.12, 0.34, length(fract(d.xz / (up + 0.4) * 190.0) - 0.5)))'
            : 'night'} * step(0.9965, h(cella)) * (0.35 + 0.65 * h(cella + 7.0)) * smoothstep(0.03, 0.25, d.y);
        }
        // più il cielo è coperto, più le nuvole si allargano
        float soglia = mix(0.70, 0.08, cover);
        float cloud = smoothstep(soglia, soglia + 0.30, fbm(d.xz / (up + 0.12) * 1.3 - drift * time));
        col = mix(col, cloudColor, cloud * smoothstep(0.02, 0.2, up));
        // veli e cirri, altissimi: strisce stirate
        if (cirri > 0.05) {
          vec2 q = d.xz / (up + 0.25);
          float filo = fbm(vec2(q.x * 0.7 + q.y * 0.3, q.y * 4.0 - q.x * 1.6) - drift * time * 0.3);
          col = mix(col, cloudColor, smoothstep(0.42, 0.85, filo) * cirri * 0.75 * smoothstep(0.03, 0.3, up));
        }
        float verso = max(dot(d, sun), 0.0);
        col += mix(vec3(1.0, 0.85, 0.6) * pow(verso, 300.0), vec3(0.75, 0.8, 0.9) * smoothstep(0.99975, 0.99985, verso), step(0.5, night)) * disc;
        // montagne verso nord (z negativo)
        float az = atan(d.x, -d.z);
        float ridge = (0.028 + 0.06 * fbm(vec2(az * 4.0, 1.0)) + 0.012 * noise(vec2(az * 40.0, 3.0))) * (1.0 - smoothstep(0.6, 2.0, abs(az)));
        if (d.y < ridge) col = mix(horizon, ridgeColor, smoothstep(-0.005, 0.03, d.y));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), material);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}
