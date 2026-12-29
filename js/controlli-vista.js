// Vista di prova (?prova=mondo): pali rossi dove la geometria ha un difetto, con l'elenco in
// console (tipo, coordinate, tassello, numero dell'edificio). Fuori dalla prova non fa niente.
import * as THREE from '../vendor/three.module.min.js';
import { controllaTassello } from './controlli-mondo.js';

export const MONDO = new URLSearchParams(globalThis.location?.search ?? '').get('prova') === 'mondo';

const COLORI = { incroci: '#ff0000', sottili: '#ff8800', doppi: '#ffee00', areaNulla: '#ff00ff', triangolazione: '#aa00ff', moncone: '#00e5ff', vuotoSotto: '#0066ff' };
const palo = new THREE.BoxGeometry(0.25, 30, 0.25).translate(0, 15, 0);
const materiali = {};

export function segnaErrori(city, data, ground, group) {
  const errori = controllaTassello(city, data);
  for (const e of errori) {
    const m = materiali[e.tipo] ||= new THREE.MeshBasicMaterial({ color: COLORI[e.tipo] ?? '#ffffff' });
    const p = new THREE.Mesh(palo, m);
    p.position.set(e.x, city.height(e.x, e.z), e.z);
    group.add(p);
  }
  if (errori.length) console.table(errori);
}
