// L'aereo da turismo dal modello assets/veicoli/aereo.glb (da "plane_low_poly" di Grapic_artplay,
// CC BY 4.0: vedi assets/veicoli/CREDITI.md). Lo prepara tools/veicoli/aereo.mjs.
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { con } from './officina.js';

let letto;

async function leggi() {
  const { scene } = await new GLTFLoader().loadAsync(new URL('../assets/veicoli/aereo.glb', import.meta.url).href);
  scene.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    con(o.material, 0.9);
    o.material.map.anisotropy = 4;
  });
  return scene;
}

/** mette l'aereo vero al posto di quello disegnato; l'elica resta nel gruppo che gira */
export async function monta({ root, elica }) {
  const scene = (await (letto ||= leggi())).clone();       // ce ne sono due: quello che si guida e quello dei lanci
  const corpo = scene.getObjectByName('corpo'), pale = scene.getObjectByName('elica');
  const [x, y, z] = pale.userData.mozzo;
  pale.position.x -= x; pale.position.y -= y; pale.position.z -= z;
  const disco = elica.children.find(o => o.material?.transparent);
  elica.clear();
  elica.add(pale, disco);
  elica.position.set(x, y, z);
  for (const o of [...root.children]) if (o !== elica) root.remove(o);
  root.add(corpo);
}
