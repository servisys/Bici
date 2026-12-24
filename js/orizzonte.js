// Attorno a Cividale, Gemona e Grado: il rilievo vero del Friuli oltre il
// riquadro della città, preso dalla carta stilizzata. Si disegna prima della
// scena, con una telecamera sua che arriva a decine di chilometri.
import * as THREE from '../vendor/three.module.min.js';
import { loadRegione, tileGeometry, groundMaterial } from './regione.js';
import { LUOGHI, LUOGO } from './luogo.js';

// Dentro il riquadro della città il suolo lo disegna già la città, con quote
// più precise: il rilievo grossolano della carta va sotto, sennò spunta davanti.
function affonda(mesh, T, margine) {
  const p = mesh.geometry.attributes.position, m = mesh.position;
  const x1 = T.x0 + (T.nx - 1) * T.cell, z1 = T.z0 + (T.nz - 1) * T.cell, tetto = -40 - m.y;
  for (let k = 0; k < p.count; k++) {
    const x = m.x + p.getX(k), z = m.z + p.getZ(k);
    if (x > T.x0 - margine && x < x1 + margine && z > T.z0 - margine && z < z1 + margine && p.getY(k) > tetto) p.setY(k, tetto);
  }
}

export async function orizzonte(city, sky) {
  // sui monti lontani il confine si vede di scorcio: sottile e leggero
  const R = await loadRegione({ tratto: 0.3, alfa: 0.5 }), T = city.terrain;
  const here = LUOGHI[LUOGO], udine = R.origin;
  // origine della città in coordinate della carta
  const ox = (here.lon - udine[0]) * 111320 * Math.cos(udine[1] * Math.PI / 180), oz = (udine[1] - here.lat) * 111132;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(sky.material.uniforms.horizon.value, 2500, 45000);
  const hemi = new THREE.HemisphereLight('#d6e6ff', '#a8957a', 1.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffdfae', 2.6);
  sun.position.set(0.45, 0.62, 0.64);       // meteo.js lo sposta col sole vero
  scene.add(sun, sky);
  // la scena della città si disegna sopra, quindi non serve bucare il rilievo
  const material = groundMaterial(R);
  const N = 64, ci = Math.round((ox - R.x0) / R.cell), cj = Math.round((oz - R.z0) / R.cell);
  for (let j = 0; j < R.nz - 1; j += N)
    for (let i = 0; i < R.nx - 1; i += N) {
      const d = Math.hypot(i + N / 2 - ci, j + N / 2 - cj) * R.cell;
      if (d > 48000) continue;
      const mesh = new THREE.Mesh(tileGeometry(R, i, j, N, d < 14000 ? 1 : d < 28000 ? 2 : 4), material);
      // le quote della carta sono sul mare, quelle della città partono da T.base
      mesh.position.set(R.x0 + i * R.cell - ox, -T.base - 6, R.z0 + j * R.cell - oz);
      affonda(mesh, T, R.cell);
      scene.add(mesh);
    }
  const far = new THREE.PerspectiveCamera(68, 1, 20, 90000);
  return {
    scene, hemi, sun,
    render(renderer, camera) {
      far.fov = camera.fov; far.aspect = camera.aspect; far.updateProjectionMatrix();
      camera.updateMatrixWorld();
      camera.matrixWorld.decompose(far.position, far.quaternion, far.scale);
      sky.position.copy(far.position);
      renderer.autoClear = false;
      renderer.clear();
      renderer.render(scene, far);
      renderer.clearDepth();
      renderer.render(camera.parent, camera);
      renderer.autoClear = true;
      return true;
    },
  };
}
