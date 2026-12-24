// La forma di un'auto (profilo estruso, ruote, fari): la usano sia la macchina
// guidata sia quelle parcheggiate. "paint" è il colore della carrozzeria.
import * as THREE from '../vendor/three.module.min.js';
import { rgb } from './geom.js';
import { guscio } from './officina.js';
import { SCOCCA, VETRI, TETTO, MONTANTI, passaruota } from './auto.js';

const GLASS = rgb('#43596c'), TYRE = rgb('#141518'), RIM = rgb('#b9bec4'), TRIM = rgb('#2a2d32'), LAMP = rgb('#fff1c4'), TAIL = rgb('#c4201a');

// aggiunge a "mesh" i triangoli di una geometria di three, tutti di un colore
function put(mesh, geometry, color) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position.array;
  for (let i = 0; i < p.length; i += 9) mesh.tri([p[i], p[i + 1], p[i + 2]], [p[i + 3], p[i + 4], p[i + 5]], [p[i + 6], p[i + 7], p[i + 8]], color);
}
const block = (mesh, x, y, z, w, h, d, color) => put(mesh, new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
const lieve = (mesh, sezioni, color, taglio) => put(mesh, guscio(sezioni, { passi: 2, giro: 14, taglio }), color);

export function carShape(mesh, paint, wheels = true) {
  lieve(mesh, SCOCCA, paint, passaruota);
  lieve(mesh, VETRI, GLASS);
  lieve(mesh, TETTO, paint);
  for (const x of [-1, 1]) {
    for (const [a, b] of MONTANTI) {
      const A = new THREE.Vector3(x * a[0], a[1], a[2]), d = new THREE.Vector3(x * b[0], b[1], b[2]).sub(A), l = d.length();
      put(mesh, new THREE.CylinderGeometry(0.03, 0.035, l, 4, 1, true)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...A.addScaledVector(d, l / 2).toArray()), paint);
    }
    block(mesh, x * 0.97, 1.06, 0.86, 0.17, 0.12, 0.13, paint);            // specchietti
    block(mesh, x * 0.55, 0.69, 2.0, 0.3, 0.09, 0.09, LAMP);
    block(mesh, x * 0.64, 0.86, -2.02, 0.26, 0.15, 0.08, TAIL);
    for (const z of [-1.32, 1.32]) block(mesh, x * 0.6, 0.58, z, 0.06, 0.5, 0.86, TRIM);
  }
  block(mesh, 0, 0.6, 2.05, 0.6, 0.16, 0.05, TRIM);                         // mascherina
  block(mesh, 0, 0.45, 2.03, 1.3, 0.16, 0.08, TRIM);                        // paraurti
  block(mesh, 0, 0.47, -2.04, 1.4, 0.17, 0.08, TRIM);
  if (wheels) for (const x of [-0.775, 0.775]) for (const z of [-1.32, 1.32]) wheel(mesh, x, 0.34, z);
}

export function wheel(mesh, x, y, z) {
  put(mesh, new THREE.CylinderGeometry(0.34, 0.34, 0.22, 16).rotateZ(Math.PI / 2).translate(x, y, z), TYRE);
  put(mesh, new THREE.CylinderGeometry(0.22, 0.22, 0.24, 12).rotateZ(Math.PI / 2).translate(x, y, z), RIM);
  for (let k = 0; k < 5; k++)
    put(mesh, new THREE.BoxGeometry(0.26, 0.38, 0.05).rotateX(k * Math.PI / 5).translate(x, y, z), TRIM);
}
