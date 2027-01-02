// I cartelli delle città sulla base nuova, con la distanza: in volo sempre, a terra solo fuori
// dall'abitato (in città coprono le case). Quali mostrare lo decide js/cartelli.js, come nel gioco.
import * as THREE from '../vendor/three.module.min.js';
import { LUOGHI } from './luogo.js';
import { CITTA as TUTTE } from './prova-friuli.js';
import { scegliCartelli } from './cartelli.js';

const VICINO = 25000;                          // più in là non si scrive

export function cartelliCitta({ scene, camera, partenza, quota }) {
  const qui = LUOGHI[partenza], k = Math.cos(qui.lat * Math.PI / 180);
  const tutti = TUTTE.map(id => {
    const l = LUOGHI[id], x = (l.lon - qui.lon) * 111320 * k, z = (qui.lat - l.lat) * 111132;
    const c = document.createElement('canvas'), g = c.getContext('2d');
    g.font = 'bold 44px system-ui';
    c.width = Math.ceil(Math.max(g.measureText(l.titolo).width, 170)) + 28;
    c.height = 100;
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false, fog: false }));
    sprite.scale.set(c.width * 0.00085, c.height * 0.00085, 1);
    sprite.center.set(0.5, 0);
    sprite.renderOrder = 1004;
    sprite.visible = false;
    scene.add(sprite);
    let scritto;
    const scrivi = sotto => {
      if (sotto === scritto) return;
      scritto = sotto;
      g.clearRect(0, 0, c.width, c.height);
      g.fillStyle = '#c8102e';
      g.beginPath(); g.roundRect(0, 0, c.width, c.height, 16); g.fill();
      g.fillStyle = '#fff';
      g.textBaseline = 'middle'; g.textAlign = 'center';
      g.font = 'bold 44px system-ui'; g.fillText(l.titolo, c.width / 2, 32);
      g.font = 'bold 32px system-ui'; g.fillText(sotto, c.width / 2, 73);
      map.needsUpdate = true;
    };
    return { x, z, sprite, scrivi, nome: l.titolo, tipo: 'citta' };
  });
  return {
    aggiorna(x, z, mostra) {
      const lontano = camera.far * 0.75, vicini = [];
      for (const c of tutti) {
        const d = Math.hypot(c.x - x, c.z - z);
        if (!mostra || d < 1100 || d > VICINO) { c.sprite.visible = false; continue; }
        // oltre la portata della telecamera il cartello si porta avanti, nella stessa direzione
        const f = Math.min(d, lontano * (0.8 + 0.2 * d / VICINO)) / d;
        const px = x + (c.x - x) * f, pz = z + (c.z - z) * f;
        c.sprite.position.set(px, camera.position.y + (quota(px, pz) + 180 - camera.position.y) * (f < 1 ? f : 1), pz);
        c.scrivi(`${d < 9950 ? (d / 1000).toFixed(1).replace('.', ',') : Math.round(d / 1000)} km`);
        vicini.push(c);
      }
      scegliCartelli(camera, innerWidth, innerHeight, x, z, vicini);
    },
  };
}
