// La bici dal modello assets/veicoli/bici.glb (da "Road Bike" di Tanya Andreeva, CC BY 4.0: vedi
// assets/veicoli/CREDITI.md). La prepara tools/veicoli/bici.mjs: ruote, guarnitura e pedali separati.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { LEGGERA } from './leggera.js';
import { con, giunto } from './officina.js';

let letto;

async function leggi() {
  const { scene } = await new GLTFLoader().loadAsync(new URL(`../assets/veicoli/bici${LEGGERA ? '-telefono' : ''}.glb`, import.meta.url).href);
  scene.traverse(o => { if (o.isMesh) { o.castShadow = true; con(o.material, 1); } });
  return Object.fromEntries(['telaio', 'dietro', 'davanti', 'guarnitura', 'pedale_sinistro', 'pedale_destro'].map(n => [n, scene.getObjectByName(n)]));
}

/** mette la bici vera al posto di quella disegnata; restituisce il nuovo pedal(angolo) */
export async function monta({ root, wheels, ciclista }) {
  const M = await (letto ||= leggi());
  // una copia del pezzo, con l'origine nel suo perno
  const copia = nodo => {
    const c = nodo.clone(), g = new THREE.Group();
    const [x, y, z] = nodo.userData.mozzo ?? [0, 0, 0];
    c.position.x -= x; c.position.y -= y; c.position.z -= z;
    g.add(c);
    g.position.set(x, y, z);
    return g;
  };
  for (const o of [...root.children]) if (o !== ciclista.root && !wheels.includes(o)) root.remove(o);
  root.add(copia(M.telaio));
  for (const [w, nodo] of [[wheels[0], M.dietro], [wheels[1], M.davanti]]) {
    const c = copia(nodo);
    w.clear();
    w.position.copy(c.position);
    c.position.set(0, 0, 0);
    w.add(c);
  }
  const guarnitura = copia(M.guarnitura), pedali = [copia(M.pedale_destro), copia(M.pedale_sinistro)];
  root.add(guarnitura, ...pedali);
  const perno = guarnitura.position, disegnato = M.pedale_destro.userData.mozzo;
  const A0 = Math.atan2(disegnato[1] - perno.y, disegnato[2] - perno.z), R = Math.hypot(disegnato[1] - perno.y, disegnato[2] - perno.z);
  const bacino = [0, 1.05, -0.35], busto = 1.04;
  const spalla = s => [s * 0.19, bacino[1] + Math.cos(busto) * 0.47, bacino[2] + Math.sin(busto) * 0.47];
  return angolo => {
    guarnitura.rotation.x = A0 - angolo;
    ciclista.posa({
      bacino, busto: [busto, 0, 0], testa: -0.75,
      lati: [-1, 1].map((s, i) => {
        const a = angolo + (s > 0 ? Math.PI : 0), y = perno.y + Math.sin(a) * R, z = perno.z + Math.cos(a) * R;
        pedali[i].position.y = y; pedali[i].position.z = z;
        const orma = [s * 0.11, y + 0.075, z - 0.03], mano = [s * 0.2, 0.93, 0.5];
        return {
          mano, gomito: giunto(spalla(s), mano, 0.29, 0.27, [s, -0.7, -0.4]),
          piede: orma, ginocchio: giunto([s * 0.09, bacino[1], bacino[2]], orma, 0.44, 0.43, [s * 0.1, 0.3, 1]), punta: 0.1,
        };
      }),
    });
  };
}
