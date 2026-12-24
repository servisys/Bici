// Segnalino per la vista dall'alto: il mezzo resta in scala vera (1:1 con strade ed edifici) e a
// indicare dov'è ci pensa una goccia sempre visibile, anche dietro un palazzo.
import * as THREE from '../vendor/three.module.min.js';

export function segnalino(scene) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.beginPath();
  g.moveTo(64, 124);
  g.bezierCurveTo(50, 96, 24, 76, 24, 48);
  g.arc(64, 48, 40, Math.PI, 0);
  g.bezierCurveTo(104, 76, 78, 96, 64, 124);
  g.fillStyle = '#c8102e';
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = '#fff';
  g.stroke();
  g.beginPath();
  g.arc(64, 48, 15, 0, Math.PI * 2);
  g.fillStyle = '#fff';
  g.fill();
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const pin = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
  pin.center.set(0.5, 0);
  pin.scale.setScalar(0.055);
  pin.renderOrder = 1005;
  pin.visible = false;
  scene.add(pin);
  return (show, x, y, z) => {
    pin.visible = show;
    pin.position.set(x, y + 3.5, z);
  };
}
