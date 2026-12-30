// La corriera dal modello assets/veicoli/corriera.glb (da "Generic Town Bus" di own.guest, CC BY 4.0:
// vedi assets/veicoli/CREDITI.md). La prepara tools/veicoli/corriera.mjs: le ruote arrivano già separate.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { con, targa, giunto } from './officina.js';

let letto;

async function leggi() {
  const { scene } = await new GLTFLoader().loadAsync(new URL('../assets/veicoli/corriera.glb', import.meta.url).href);
  scene.traverse(o => {
    if (!o.isMesh) return;
    const vetro = o.material.name === 'glass';
    o.castShadow = !vetro;
    if (vetro) o.material.depthWrite = false;
    con(o.material, vetro ? 1.5 : 0.9);
    if (o.material.map) o.material.map.anisotropy = 4;
  });
  return Object.fromEntries(['corpo', 'davanti_sinistra', 'davanti_destra', 'dietro_sinistra', 'dietro_destra'].map(n => [n, scene.getObjectByName(n)]));
}

/** mette la corriera vera al posto di quella disegnata: quattro gruppi ruota e lo stesso guidatore */
export async function monta({ root, wheels, guida }) {
  const M = await (letto ||= leggi());
  for (const o of [...root.children]) if (o !== guida.root && !wheels.includes(o)) root.remove(o);
  const corpo = M.corpo.clone();
  root.add(corpo);
  // la scritta sulle fiancate, appoggiata alla lamiera che c'è
  const solo = M.corpo.clone();            // fuori dalla scena: le misure restano quelle della corriera
  solo.updateMatrixWorld(true);
  const raggio = new THREE.Raycaster();
  for (const s of [-1, 1]) {
    raggio.set(new THREE.Vector3(s * 3, 0.93, 0), new THREE.Vector3(-s, 0, 0));
    const tocco = raggio.intersectObject(solo, true)[0];
    if (!tocco) continue;
    const nome = targa('XPLORE', 1.7, 0.34, '#eceef0', '#12508f');
    nome.position.set(tocco.point.x + s * 0.012, 0.93, 0);
    nome.rotation.y = s * Math.PI / 2;
    root.add(nome);
  }
  for (const w of wheels) {
    const lato = w.position.x > 0 ? 'sinistra' : 'destra';
    const nodo = M[`${w.position.z > 0 ? 'davanti' : 'dietro'}_${lato}`];
    const [x, y, z] = nodo.userData.mozzo, c = nodo.clone();
    c.position.x -= x; c.position.y -= y; c.position.z -= z;
    w.clear();
    w.scale.set(1, 1, 1);
    w.add(c);
    w.position.set(x, y, z);
  }
  // il posto di guida del modello: sedile, volante e pedali
  const bacino = [0.66, 1.12, 4.5];
  guida.posa({
    bacino, busto: [0.02, 0, 0],
    lati: [-1, 1].map(s => {
      const mano = [0.65 + s * 0.21, 1.46, 4.86], piede = [0.66 + s * 0.14, 0.72, 5.05];
      return { mano, gomito: giunto([0.66 + s * 0.19, 1.59, 4.5], mano, 0.29, 0.27, [s, -1, 0]), piede, ginocchio: giunto([0.66 + s * 0.09, 1.12, 4.5], piede, 0.44, 0.43, [0, 1, 0.4]) };
    }),
  });
  const dietro = targa('XPLORE', 0.6, 0.13);
  dietro.position.set(0, 0.62, -5.73); dietro.rotation.y = Math.PI;
  root.add(dietro);
}
