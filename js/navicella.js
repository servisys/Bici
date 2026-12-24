// La navicella di Layer 3: un disegno nostro, a punta di freccia, con due motori a poppa.
// Si guida come l’elicottero (sta ferma a mezz’aria, sale e scende), ma è molto più veloce.
import * as THREE from '../vendor/three.module.min.js';
import { Helicopter } from './mezzi.js';
import { VELOCITA } from './velocita.js';

const liscio = (color, shininess = 70) => new THREE.MeshPhongMaterial({ color, shininess, specular: '#667788', side: THREE.DoubleSide });
function pezzo(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
// una piastra dal contorno visto dall’alto: punti [x, z], spessa `alta`
function piastra(parent, material, punti, alta, y) {
  const s = new THREE.Shape(punti.map(([x, z]) => new THREE.Vector2(x, z)));
  const g = new THREE.ExtrudeGeometry(s, { depth: alta, bevelEnabled: true, bevelThickness: alta * 0.4, bevelSize: 0.08, bevelSegments: 2 });
  g.rotateX(Math.PI / 2);
  return pezzo(parent, g, material, 0, y + alta, 0);
}
function marchio() {
  const t = new THREE.TextureLoader().load('assets/brand/layer3.svg');
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
}

export class Navicella extends Helicopter {
  constructor(city, scene) {
    super(city, scene);
    Object.assign(this, { eye: 1.9, chase: { dist: 17, height: 5 }, vel: VELOCITA.navicella, salite: [18, 60], tetto: 2500 });
    const root = this.model.root;
    root.clear();                                             // via l’elicottero
    this.rotor = new THREE.Group();
    this.tail = new THREE.Group();
    const bianco = liscio('#e7eaee'), grigio = liscio('#8d96a1'), scuro = liscio('#23272e', 30), rosso = liscio('#c8102e');
    const vetro = liscio('#1b3550', 220);
    piastra(root, bianco, [[0, 6.2], [0.9, 3.2], [1.6, -1], [1.7, -3.4], [-1.7, -3.4], [-1.6, -1], [-0.9, 3.2]], 0.55, 1.1);
    piastra(root, grigio, [[0, 4.4], [0.9, 1], [1.1, -3.2], [-1.1, -3.2], [-0.9, 1]], 0.35, 1.75);
    piastra(root, scuro, [[0, 5], [1.1, 0], [1.2, -3], [-1.2, -3], [-1.1, 0]], 0.3, 0.78);
    for (const s of [-1, 1]) {
      piastra(root, bianco, [[s * 1.5, 0.6], [s * 5.2, -2.6], [s * 5.2, -3.7], [s * 1.5, -3]], 0.14, 1.2);
      piastra(root, rosso, [[s * 4.3, -1.85], [s * 5.25, -2.65], [s * 5.25, -3.7], [s * 4.3, -3.55]], 0.18, 1.18);
      pezzo(root, new THREE.BoxGeometry(0.12, 1.5, 1.2), rosso, s * 1.45, 2.45, -2.8).rotation.set(-0.45, 0, -s * 0.5);
      // i cannelli sulle punte sono luci di posizione, rossa a sinistra e verde a destra
      pezzo(root, new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: s > 0 ? '#ff3b30' : '#30e070' }), s * 5.2, 1.36, -3.1);
    }
    const bolla = pezzo(root, new THREE.SphereGeometry(1, 22, 14), vetro, 0, 2.02, 1.3);
    bolla.scale.set(0.68, 0.55, 1.5);
    // i motori, con la fiamma azzurra che si allunga con la velocità
    this.fiamme = [];
    this.bagliore = new THREE.MeshBasicMaterial({ color: '#7fe4ff', transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending });
    for (const s of [-1, 1]) {
      pezzo(root, new THREE.CylinderGeometry(0.62, 0.72, 2.6, 18), grigio, s * 1.85, 1.35, -2.7).rotation.x = Math.PI / 2;
      pezzo(root, new THREE.TorusGeometry(0.55, 0.12, 8, 20), scuro, s * 1.85, 1.35, -1.38);
      pezzo(root, new THREE.CircleGeometry(0.46, 20), scuro, s * 1.85, 1.35, -1.39);
      pezzo(root, new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: '#bff3ff', side: THREE.DoubleSide }), s * 1.85, 1.35, -4.02);
      const g = new THREE.ConeGeometry(0.5, 2, 16, 1, true);
      g.translate(0, 1, 0);
      g.rotateX(-Math.PI / 2);
      this.fiamme.push(pezzo(root, g, this.bagliore, s * 1.85, 1.35, -4.05));
    }
    // il marchio Layer 3 sul dorso e sotto la pancia
    const logo = marchio();
    for (const [y, giu] of [[2.26, false], [0.72, true]]) {
      const m = pezzo(root, new THREE.PlaneGeometry(1.5, 1.5), logo, 0, y, -1.6);
      m.rotation.set(giu ? Math.PI / 2 : -Math.PI / 2, 0, giu ? 0 : Math.PI);
      m.castShadow = false;
    }
    const c = cabina();
    this.cabin = c;
    this.t = 0;
  }

  update(dt, input) {
    super.update(dt, input);
    this.t += dt;
    const spinta = Math.min(1, Math.abs(this.speed) / 120);
    for (const f of this.fiamme) f.scale.set(1, 1, 0.3 + spinta * 2.2 + Math.sin(this.t * 40) * 0.08);
    this.bagliore.opacity = 0.45 + spinta * 0.45;
  }
}

// quello che si vede dal posto di guida (coordinate dell’occhio)
function cabina() {
  const root = new THREE.Group(), telaio = liscio('#2b313a', 20), luce = new THREE.MeshBasicMaterial({ color: '#7fe4ff' });
  pezzo(root, new THREE.BoxGeometry(1.3, 0.09, 0.22), telaio, 0, -0.52, -0.75).rotation.x = 0.3;
  for (const s of [-1, 1]) {
    pezzo(root, new THREE.BoxGeometry(0.022, 1.1, 0.022), telaio, s * 0.72, 0, -0.85).rotation.z = s * 0.45;
    pezzo(root, new THREE.BoxGeometry(0.22, 0.008, 0.008), luce, s * 0.3, -0.455, -0.66);
  }
  pezzo(root, new THREE.RingGeometry(0.016, 0.02, 24), luce, 0, 0, -0.8);
  pezzo(root, new THREE.CircleGeometry(0.04, 24), new THREE.MeshBasicMaterial({ color: '#0d3a4a' }), 0, -0.47, -0.66).rotation.x = -0.9;
  root.visible = false;
  return root;
}
