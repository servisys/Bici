// Visuale in prima persona: manubrio, mani guantate, braccia e computerino.
import { NUOVI } from './personaggi.js';
import * as THREE from '../vendor/three.module.min.js';
import { vernice, cromo, metallo, plastica } from './officina.js';


function limb(material, a, b, r0, r1 = r0) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 16, 1, true), material);
  g.add(m);
  for (const [y, r] of [[-len / 2, r0], [len / 2, r1]]) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), material);
    s.position.y = y;
    g.add(s);
  }
  g.position.addVectors(a, b).multiplyScalar(0.5);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return g;
}

export class Cockpit {
  constructor() {
    const v = (x, y, z) => new THREE.Vector3(x, y, z);
    const white = vernice('#dfe2e6', { metalness: 0.2 }), black = plastica('#1b1d21'), metal = cromo('#c3c9cf', 0.24), glove = plastica('#24211f');
    const skin = new THREE.MeshStandardMaterial({ color: '#c99371', roughness: 0.6 }), sleeve = new THREE.MeshStandardMaterial({ color: NUOVI ? '#c4b7a2' : '#2a2f38', roughness: 0.9 }), brass = cromo('#d9ab45', 0.2);
    // coordinate relative all'occhio: x a destra, y in alto, z negativo in avanti
    this.root = new THREE.Group();
    this.bars = new THREE.Group();       // ruota con lo sterzo
    this.bars.position.set(0, -0.35, -0.62);
    this.root.add(this.bars);
    const add = (...o) => this.bars.add(...o);
    add(limb(metal, v(-0.3, 0, 0.03), v(0.3, 0, 0.03), 0.014));
    for (const s of [-1, 1]) {
      add(limb(black, v(s * 0.22, 0, 0.03), v(s * 0.33, 0, 0.045), 0.022));       // manopola
      add(limb(black, v(s * 0.19, -0.005, -0.015), v(s * 0.3, -0.03, -0.055), 0.008));  // leva freno
      add(limb(black, v(s * 0.16, 0, 0.03), v(s * 0.19, 0, 0.03), 0.026));
      // mano: palmo, quattro dita e pollice
      add(limb(glove, v(s * 0.275, 0.022, 0.085), v(s * 0.27, 0.028, 0.03), 0.036, 0.042));
      for (let f = 0; f < 4; f++) {
        const x = s * (0.238 + f * 0.024);
        add(limb(glove, v(x, 0.038, 0.035), v(x, 0.012, -0.012), 0.013), limb(glove, v(x, 0.012, -0.012), v(x, -0.022, 0.005), 0.012));
      }
      add(limb(glove, v(s * 0.24, 0.01, 0.075), v(s * 0.215, -0.018, 0.04), 0.017, 0.013));
      add(limb(glove, v(s * 0.285, 0.015, 0.11), v(s * 0.278, 0.02, 0.085), 0.034));
      add(limb(skin, v(s * 0.33, -0.01, 0.23), v(s * 0.283, 0.016, 0.11), 0.04, 0.028));
      add(limb(sleeve, v(s * 0.43, -0.07, 0.46), v(s * 0.325, -0.012, 0.22), 0.065, 0.047));
    }
    add(limb(white, v(0, -0.01, 0.03), v(0, -0.09, 0.02), 0.028));      // attacco manubrio
    add(limb(white, v(0, -0.09, 0.02), v(0, -0.62, 0.12), 0.034));
    add(limb(white, v(0, -0.2, 0.05), v(0, -0.5, 0.45), 0.032));        // tubo del telaio
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), brass);
    bell.position.set(-0.13, 0.012, 0.025);
    add(bell);
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.11, 4, 1, true), Object.assign(metallo('#6a6e74'), { side: THREE.DoubleSide }));
    basket.rotation.y = Math.PI / 4;
    basket.scale.z = 0.7;
    basket.position.set(0, -0.12, -0.12);
    add(basket);
    // computerino con la velocità
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.08), black);
    body.position.set(0, 0.018, 0.01);
    add(body);
    this.screen = document.createElement('canvas');
    this.screen.width = 256; this.screen.height = 180;
    this.texture = new THREE.CanvasTexture(this.screen);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.095, 0.067), new THREE.MeshBasicMaterial({ map: this.texture }));
    face.rotation.x = -Math.PI / 2 + 0.25;
    face.position.set(0, 0.043, 0.012);
    add(face);
    this.shown = -1;
    this.draw(0);
  }

  draw(kmh) {
    if (kmh === this.shown) return;
    this.shown = kmh;
    const g = this.screen.getContext('2d');
    g.fillStyle = '#10151b'; g.fillRect(0, 0, 256, 180);
    g.fillStyle = '#eef4fa'; g.textAlign = 'center';
    g.font = 'bold 118px system-ui'; g.fillText(kmh, 128, 118);
    g.font = 'bold 34px system-ui'; g.fillText('km/h', 128, 162);
    this.texture.needsUpdate = true;
  }

  update(steer, kmh, bob, aspect) {
    this.bars.rotation.y = -steer * 0.35;
    // in verticale lo schermo è stretto: manubrio più piccolo e più in basso
    this.bars.scale.setScalar(aspect < 1 ? 0.76 : 1);
    this.bars.position.y = (aspect < 1 ? -0.33 : -0.3) + bob;
    this.draw(kmh);
  }
}
