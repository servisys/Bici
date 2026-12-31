// Le auto ferme nei parcheggi disegnati a mano (Bearzi, Lauzacco, ospedale): le stesse carrozzerie del
// traffico e della sosta, con il loro modello da vicino, e si possono prendere come le altre.
import * as THREE from '../vendor/three.module.min.js';
import { formaAuto, verniceTraffico } from './traffico-modelli.js';
import { AUTO, forma, sosta } from './traffico-veri.js';

let vernice = null;

// "posti": [{ x, y, z, h, colore, muri }] (muri: i tratti d'ingombro di quell'auto, da togliere se la si prende)
export function autoFerme(scene, posti) {
  vernice ||= verniceTraffico();
  const uno = new THREE.Object3D(), tinta = new THREE.Color();
  return AUTO.flatMap((nome, k) => {
    const miei = posti.filter((_, i) => i % AUTO.length === k);
    if (!miei.length) return [];
    const mesh = new THREE.InstancedMesh(forma(nome, () => formaAuto(['compatta', 'berlina', 'familiare'][k % 3])), vernice, miei.length);
    miei.forEach((p, i) => {
      uno.position.set(p.x, p.y, p.z);
      uno.rotation.y = p.h;
      uno.updateMatrix();
      mesh.setMatrixAt(i, uno.matrix);
      mesh.setColorAt(i, tinta.set(p.colore));
    });
    mesh.castShadow = true;
    mesh.userData.shared = true;
    mesh.userData.muri = miei.map(p => p.muri);
    scene.add(mesh);
    sosta(mesh, nome);
    return [mesh];
  });
}
