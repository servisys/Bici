// Spazio35, via Caterina Percoto 6: vetrine, ingresso e insegna al piano terra dell'edificio 14894.
// Facciata provvisoria: le forme vere vanno rifatte quando ci sono le foto.
import * as THREE from '../vendor/three.module.min.js';
import { Mesh, rgb } from './geom.js';

const A = [225.7, 640.3], B = [246, 698];       // il lato su strada
export function spazio35(city, scene) {
  const l = Math.hypot(B[0] - A[0], B[1] - A[1]), d = [(B[0] - A[0]) / l, (B[1] - A[1]) / l], n = [-d[1], d[0]];
  const da = l - 15, a = l - 2;
  const P = (s, y, o) => [A[0] + d[0] * s + n[0] * o, y, A[1] + d[1] * s + n[1] * o];
  const y0 = Math.min(city.height(...[P(da, 0, 0)[0], P(da, 0, 0)[2]]), city.height(...[P(a, 0, 0)[0], P(a, 0, 0)[2]]));
  const M = new Mesh();
  const quad = (s0, s1, h0, h1, o, c) => M.quad(P(s0, y0 + h0, o), P(s1, y0 + h0, o), P(s1, y0 + h1, o), P(s0, y0 + h1, o), rgb(c));
  quad(da, a, -0.4, 4.1, 0.12, '#e8e4da');                              // fondo chiaro del piano terra
  for (const [s, w, porta] of [[0.6, 3.2], [4.5, 3.2], [8.4, 1.6, true], [10.6, 1.8]]) {
    const h = porta ? 0.02 : 0.45;
    quad(da + s - 0.12, da + s + w + 0.12, h - 0.02, 3.07, 0.15, '#26282c');          // telaio
    quad(da + s, da + s + w, h + 0.1, 2.95, 0.18, porta ? '#54707f' : '#6d8b9a');     // vetro
    quad(da + s + w / 2 - 0.04, da + s + w / 2 + 0.04, h + 0.1, 2.95, 0.2, '#26282c');
  }
  scene.add(M.build(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  // l'insegna sopra le vetrine
  const c = document.createElement('canvas');
  c.width = 512; c.height = 80;
  const g = c.getContext('2d');
  g.fillStyle = '#17181b'; g.fillRect(0, 0, 512, 80);
  g.fillStyle = '#ffffff'; g.font = 'bold 56px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('Spazio35', 256, 42);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const s = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.78), new THREE.MeshLambertMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.25 }));
  s.position.set(...P((da + a) / 2, y0 + 3.58, 0.24));
  s.lookAt(...P((da + a) / 2, y0 + 3.58, 5));
  scene.add(s);
}
