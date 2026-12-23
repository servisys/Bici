// La forma di un'auto (profilo estruso, ruote, fari): la usano sia la macchina
// guidata sia quelle parcheggiate. "paint" è il colore della carrozzeria.
import * as THREE from '../vendor/three.module.min.js';
import { rgb } from './geom.js';

const GLASS = rgb('#43596c'), TYRE = rgb('#141518'), RIM = rgb('#b9bec4'), TRIM = rgb('#2a2d32'), LAMP = rgb('#fff1c4'), TAIL = rgb('#c4201a');

// aggiunge a "mesh" i triangoli di una geometria di three, tutti di un colore
function put(mesh, geometry, color) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position.array;
  for (let i = 0; i < p.length; i += 9) mesh.tri([p[i], p[i + 1], p[i + 2]], [p[i + 3], p[i + 4], p[i + 5]], [p[i + 6], p[i + 7], p[i + 8]], color);
}
// profilo visto di fianco (lungo l'auto, in alto), largo "width"
function side(mesh, points, width, color, bevel = 0.05) {
  const shape = points instanceof THREE.Shape ? points : new THREE.Shape(points.map(p => new THREE.Vector2(...p)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -(width / 2 - bevel));
  g.rotateY(-Math.PI / 2);
  put(mesh, g, color);
}
const block = (mesh, x, y, z, w, h, d, color) => put(mesh, new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);

export function carShape(mesh, paint, wheels = true) {
  const body = new THREE.Shape();
  body.moveTo(-2.02, 0.38);
  body.lineTo(-2.06, 0.82); body.lineTo(-1.94, 1.04); body.lineTo(1.0, 1.0); body.lineTo(1.82, 0.86); body.lineTo(2.08, 0.66); body.lineTo(2.06, 0.34);
  // passaruota
  body.lineTo(1.77, 0.34); body.absarc(1.32, 0.34, 0.45, 0, Math.PI, false);
  body.lineTo(-0.87, 0.34); body.absarc(-1.32, 0.34, 0.45, 0, Math.PI, false);
  body.lineTo(-2.02, 0.38);
  side(mesh, body, 1.76, paint, 0.09);
  side(mesh, [[-1.9, 1.0], [-1.66, 1.46], [-1.2, 1.57], [0.2, 1.54], [1.06, 0.99]], 1.58, GLASS, 0.04);
  side(mesh, [[-1.7, 1.45], [-1.22, 1.59], [0.22, 1.56], [0.42, 1.43], [0.18, 1.47], [-1.2, 1.5]], 1.6, paint, 0.03);      // tetto
  for (const x of [-0.79, 0.79]) {
    block(mesh, x, 1.24, -0.45, 0.03, 0.52, 0.11, paint);                  // montanti
    block(mesh, x * 1.2, 1.06, 0.85, 0.2, 0.13, 0.11, paint);               // specchietti
  }
  for (const x of [-0.6, 0.6]) {
    block(mesh, x, 0.74, 2.06, 0.38, 0.13, 0.05, LAMP);
    block(mesh, x, 0.82, -2.06, 0.34, 0.2, 0.05, TAIL);
  }
  block(mesh, 0, 0.66, 2.07, 0.6, 0.18, 0.04, TRIM);                        // mascherina
  block(mesh, 0, 0.46, 2.06, 1.7, 0.2, 0.1, TRIM);                          // paraurti
  block(mesh, 0, 0.48, -2.05, 1.7, 0.2, 0.1, TRIM);
  if (wheels) for (const x of [-0.8, 0.8]) for (const z of [-1.32, 1.32]) wheel(mesh, x, 0.34, z);
}

export function wheel(mesh, x, y, z) {
  put(mesh, new THREE.CylinderGeometry(0.36, 0.36, 0.24, 20).rotateZ(Math.PI / 2).translate(x, y, z), TYRE);
  put(mesh, new THREE.CylinderGeometry(0.23, 0.23, 0.26, 16).rotateZ(Math.PI / 2).translate(x, y, z), RIM);
  for (let k = 0; k < 5; k++)
    put(mesh, new THREE.BoxGeometry(0.28, 0.4, 0.05).rotateX(k * Math.PI / 5).translate(x, y, z), TRIM);
}
