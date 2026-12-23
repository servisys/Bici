// Superfici a doppia faccia con il loro colore, per gli interni delle logge:
// con la sola luce della scena le volte e i soffitti diventano neri.
import * as THREE from '../vendor/three.module.min.js';

export function sheet(material) {
  const pos = [], col = [];
  const tri = (a, b, c, color) => { for (const v of [a, b, c]) { pos.push(...v); col.push(color.r, color.g, color.b); } };
  return {
    tri,
    quad(a, b, c, d, color) { tri(a, b, c, color); tri(a, c, d, color); },
    add(scene) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      scene.add(new THREE.Mesh(g, material));
    },
  };
}
