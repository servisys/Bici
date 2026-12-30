// Il treno dal modello assets/veicoli/treno.glb (dalla locomotiva Class 91 e dalla carrozza Mark 4
// di timblewee, CC BY 4.0: vedi assets/veicoli/CREDITI.md). Lo prepara tools/veicoli/treno.mjs.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { con, targa } from './officina.js';
import { LEGGERA } from './leggera.js';

/** mette il treno vero dentro le carrozze che già seguono il binario: la prima è la locomotiva */
export async function monta(carri) {
  const { scene } = await new GLTFLoader().loadAsync(new URL(`../assets/veicoli/treno${LEGGERA ? '-telefono' : ''}.glb`, import.meta.url).href);
  scene.traverse(o => {
    if (!o.isMesh) return;
    const vetro = o.material.transparent;
    o.castShadow = !vetro;
    if (vetro) o.material.depthWrite = false;
    con(o.material, vetro ? 1.5 : 0.9);
  });
  const locomotiva = scene.getObjectByName('locomotiva'), carrozza = scene.getObjectByName('carrozza');
  carri.forEach((g, i) => {
    const pezzo = (i ? carrozza : locomotiva).clone();
    g.clear();
    g.add(pezzo);
    // la scritta sulle fiancate, appoggiata alla lamiera che c'è (misure prese fuori dalla scena)
    const solo = pezzo.clone();
    solo.updateMatrixWorld(true);
    const raggio = new THREE.Raycaster(), [z, y, w, h] = i ? [0, 1.72, 3.4, 0.3] : [1.6, 2.7, 3.2, 0.5];
    for (const s of [-1, 1]) {
      raggio.set(new THREE.Vector3(s * 4, y, z), new THREE.Vector3(-s, 0, 0));
      const tocco = raggio.intersectObject(solo, true)[0];
      if (!tocco) continue;
      const nome = targa(i ? 'XPLORE  REGIONALE' : 'XPLORE', w, h, i ? '#eceef1' : '#a8141c', i ? '#a8141c' : '#ffffff');
      nome.position.set(tocco.point.x + s * 0.03, y, z);
      nome.rotation.y = s * Math.PI / 2;
      g.add(nome);
    }
  });
}
