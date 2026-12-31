// L'MB-339 dal modello assets/veicoli/frecce.glb (da "Aermacchi MB 339" di helijah, CC BY 4.0:
// vedi assets/veicoli/CREDITI.md). Lo prepara tools/veicoli/frecce.mjs.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { con } from './officina.js';
import { APP } from './app.js';

/** mette l'aereo vero al posto di quello disegnato; restano i due piloti, seduti nel suo abitacolo */
export async function monta(root) {
  const { scene } = await new GLTFLoader().loadAsync(new URL('../assets/veicoli/frecce.glb', import.meta.url).href);
  scene.traverse(o => {
    if (!o.isMesh) return;
    const vetro = o.material.transparent;
    o.castShadow = !vetro;
    if (vetro) o.material.depthWrite = false;
    con(o.material, vetro ? 1.6 : 0.9);
    if (o.material.map) o.material.map.anisotropy = 4;
  });
  const piloti = root.children.filter(o => o.name === 'pilota');
  if (piloti.length !== 2) return;                       // non è l’aereo disegnato: non si tocca
  for (const o of [...root.children]) if (!piloti.includes(o)) root.remove(o);
  piloti[0].position.set(0, 2.13, 3.05);
  piloti[1].position.set(0, 2.2, 1.55);
  root.add(scene);

  if (APP) return;
  // il numero 7 giallo sulla deriva, appoggiato alla lamiera che c'è (misure prese fuori dalla scena)
  const solo = scene.clone();
  solo.updateMatrixWorld(true);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f2c400'; g.font = 'bold 116px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('7', 64, 70);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const tinta = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 });
  const raggio = new THREE.Raycaster();
  for (const s of [-1, 1]) {
    raggio.set(new THREE.Vector3(s * 2, 3.25, -4.35), new THREE.Vector3(-s, 0, 0));
    const tocco = raggio.intersectObject(solo, true)[0];
    if (!tocco) continue;
    const n = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), tinta);
    n.position.set(tocco.point.x + s * 0.02, 3.25, -4.35);
    n.rotation.y = s * Math.PI / 2;
    root.add(n);
  }
}
