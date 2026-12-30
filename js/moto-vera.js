// Le due moto dai modelli in assets/veicoli (strada: "SPY-HYPERSPORT" di Amvall; cross: "2 stroke
// dirt-bike" di moto man 135; CC BY 4.0, vedi assets/veicoli/CREDITI.md). Le preparano
// tools/veicoli/moto.mjs e cross.mjs: ruote e sterzo arrivano già separati.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { LEGGERA } from './leggera.js';
import { con, giunto } from './officina.js';

// scala del modello e dove stanno sella, manubrio e pedane (mezza larghezza, altezza, avanti)
const MODELLI = {
  motostrada: { file: 'moto', scala: 0.9, bacino: [0, 0.93, -0.26], busto: 0.86, mano: [0.26, 0.87, 0.45], piede: [0.21, 0.42, -0.2] },
  motocross: { file: 'cross', scala: 1, bacino: [0, 1.04, -0.27], busto: 0.42, mano: [0.34, 1.19, 0.25], piede: [0.2, 0.47, -0.02] },
};
const letti = {};

async function leggi(file) {
  const { scene } = await new GLTFLoader().loadAsync(new URL(`../assets/veicoli/${file}${LEGGERA ? '-telefono' : ''}.glb`, import.meta.url).href);
  scene.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    con(o.material, 1);
    for (const t of [o.material.map, o.material.normalMap]) if (t) t.anisotropy = 4;
  });
  return Object.fromEntries(['telaio', 'sterzo', 'dietro', 'davanti'].map(n => [n, scene.getObjectByName(n)]));
}

/** mette la moto vera al posto di quella disegnata: stessi gruppi (sterzo e ruote), stesso pilota */
export async function monta({ tipo, root, sterzo, wheels: [dietro, davanti], pilota }) {
  const T = MODELLI[tipo], M = await (letti[tipo] ||= leggi(T.file));
  const K = T.scala;
  // una copia del pezzo, portata dal suo sistema (quello della moto) attorno al punto "centro"
  const copia = (nodo, centro) => {
    const g = new THREE.Group(), c = nodo.clone();
    c.position.addScaledVector(new THREE.Vector3(...centro), -1);
    g.scale.setScalar(K);
    g.add(c);
    return g;
  };
  const perno = M.sterzo.userData.perno;
  for (const o of [...root.children]) if (o !== sterzo && o !== dietro && o !== pilota.root) root.remove(o);
  for (const o of [...sterzo.children]) if (o !== davanti) sterzo.remove(o);
  root.add(copia(M.telaio, [0, 0, 0]));
  sterzo.position.set(0, 0, perno[2] * K);
  sterzo.add(copia(M.sterzo, [0, 0, perno[2]]));
  for (const [gruppo, nodo, dz] of [[dietro, M.dietro, 0], [davanti, M.davanti, perno[2]]]) {
    const [x, y, z] = nodo.userData.mozzo;
    gruppo.clear();
    gruppo.add(copia(nodo, [x, y, z]));
    gruppo.position.set(x * K, y * K, (z - dz) * K);
  }
  // il pilota: sella, manubrio e pedane del modello
  const { bacino, busto } = T;
  pilota.posa({
    bacino, busto: [busto, 0, 0], testa: -busto * 0.75,
    lati: [-1, 1].map(s => {
      const spalla = [s * 0.19, bacino[1] + Math.cos(busto) * 0.47, bacino[2] + Math.sin(busto) * 0.47], anca = [s * 0.11, bacino[1], bacino[2]];
      const mano = [s * T.mano[0], T.mano[1], T.mano[2]], piede = [s * T.piede[0], T.piede[1], T.piede[2]];
      return { mano, gomito: giunto(spalla, mano, 0.29, 0.27, [s, -0.3, -0.5]), piede, ginocchio: giunto(anca, piede, 0.44, 0.43, [s * 0.35, 0.3, 1]), punta: 0.05 };
    }),
  });
}
