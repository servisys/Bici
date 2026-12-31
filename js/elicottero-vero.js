// L'elicottero dal modello assets/veicoli/elicottero.glb (da "Helicopter" di irs1182, CC BY 4.0:
// vedi assets/veicoli/CREDITI.md). Lo prepara tools/veicoli/elicottero.mjs.
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { con } from './officina.js';

/** mette l'elicottero vero al posto di quello disegnato, negli stessi gruppi che girano */
export async function monta({ root, rotore, coda }) {
  const { scene } = await new GLTFLoader().loadAsync(new URL('../assets/veicoli/elicottero.glb', import.meta.url).href);
  scene.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    con(o.material, 0.9);
    o.material.map.anisotropy = 4;
  });
  const corpo = scene.getObjectByName('corpo');
  // il disco sfumato delle pale in movimento resta quello di prima
  const dischi = [rotore, coda].map(g => g.children.find(o => o.material?.transparent));
  [rotore, coda].forEach((gruppo, i) => {
    const pezzo = scene.getObjectByName(i ? 'coda' : 'rotore');
    const [x, y, z] = pezzo.userData.mozzo;
    pezzo.position.x -= x; pezzo.position.y -= y; pezzo.position.z -= z;
    gruppo.clear();
    gruppo.add(pezzo, dischi[i]);
    gruppo.position.set(x, y, z);
  });
  for (const o of [...root.children]) if (o !== rotore && o !== coda) root.remove(o);
  root.add(corpo);
}
