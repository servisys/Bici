// Freno a mano e derapate dei mezzi a terra. La ruota dietro perde aderenza: il muso gira più in
// fretta della direzione in cui si va davvero (drift = muso meno moto), poi l'aderenza torna.
// Senza freno a mano il mezzo si guida esattamente come prima.
import * as THREE from '../vendor/three.module.min.js';

const clamp = (v, m) => Math.max(-m, Math.min(m, v));

// Aggiorna r.speed, r.heading, r.drift, r.loose; restituisce la direzione del moto.
// yaw: velocità di rotazione della guida normale; k: { boost, max, grip, recover, decel }
export function slide(r, dt, input, yaw, k) {
  const v = r.speed, hand = !!input.hand;
  if (hand && Math.abs(v) > 1.5) r.loose = 1;
  else if (r.loose) {
    // col gas e lo sterzo si tiene la sbandata più a lungo
    const hold = input.pedal && Math.abs(r.drift) > 0.2 && Math.abs(r.steer) > 0.4;
    r.loose = Math.max(0, r.loose - dt * k.recover * (hold ? 0.3 : 1));
  }
  if (r.loose) yaw += r.steer * k.boost * r.loose * Math.min(1, Math.abs(v) / 6) * Math.sign(v);
  r.heading -= yaw * dt;
  if (r.loose) {
    r.drift -= yaw * dt;
    r.drift -= r.drift * Math.min(1, (k.grip + (1 - r.loose) ** 2 * 14) * dt);
    r.drift = clamp(r.drift, k.max);
  } else r.drift = 0;
  const side = Math.abs(Math.sin(r.drift));
  if (hand) {
    r.speed = Math.sign(v) * Math.max(0, Math.abs(v) - (k.decel + 5 * side) * dt);
    if (Math.abs(r.speed) < 0.5) r.speed = 0;           // fermi col freno tirato, anche in pendenza
  } else if (side > 0.1) r.speed -= Math.sign(v) * 3 * side * dt;
  if (Math.abs(r.speed) < 1.5) { r.drift = 0; if (!hand) r.loose = 0; }
  return r.heading - r.drift;
}

// Le strisce nere lasciate dalle gomme: un anello di quadratini, i più vecchi spariscono
const MAX = 900;
export class Skid {
  constructor(city, scene, wheels, width) {     // wheels: [[x, z]] rispetto al mezzo
    Object.assign(this, { city, wheels, width, next: 0, count: 0, last: [] });
    this.pos = new Float32Array(MAX * 18);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#141414', transparent: true, opacity: 0.55,
      depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  lift() { this.last.length = 0; }
  draw(x, z, heading) {
    const s = Math.sin(heading), c = Math.cos(heading);
    this.wheels.forEach(([wx, wz], i) => {
      const px = x + c * wx + s * wz, pz = z - s * wx + c * wz, a = this.last[i];
      if (a && Math.hypot(px - a.x, pz - a.z) < 0.25) return;
      const dx = a ? px - a.x : s, dz = a ? pz - a.z : c, len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len * this.width / 2, nz = dx / len * this.width / 2, y = this.city.height(px, pz) + 0.04;
      const b = { x: px, z: pz, l: [px + nx, y, pz + nz], r: [px - nx, y, pz - nz] };
      if (a && len < 3) {
        this.pos.set([...a.l, ...a.r, ...b.r, ...a.l, ...b.r, ...b.l], this.next * 18);
        this.next = (this.next + 1) % MAX;
        this.count = Math.min(MAX, this.count + 1);
        this.mesh.geometry.setDrawRange(0, this.count * 6);
        this.mesh.geometry.attributes.position.needsUpdate = true;
      }
      this.last[i] = b;
    });
  }
}
