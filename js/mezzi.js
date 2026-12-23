// Gli altri mezzi oltre alla bici: a piedi e in elicottero. Stessa interfaccia
// della bici: x, z, heading, speed, distance, place(), update(), y.
import * as THREE from '../vendor/three.module.min.js';
import { segmentDistance } from './data.js';
import { inSanGiacomo, giacomoRise } from './sangiacomo.js';

const mat = color => new THREE.MeshLambertMaterial({ color });
const part = (parent, geometry, material, x, y, z) => {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
};
const ease = (v, to, rate, dt) => v + (to - v) * Math.min(1, rate * dt);

class Ride {
  constructor(city, scene) {
    this.city = city;
    this.object = new THREE.Group();
    this.model = { root: new THREE.Group() };
    this.object.add(this.model.root);
    this.object.visible = false;
    scene.add(this.object);
    this.x = this.z = this.heading = this.speed = this.distance = this.lean = this.steer = 0;
  }
  get y() { return this.object.position.y; }
}

// ---- a piedi: si salgono gradini e scalinate
export class Walker extends Ride {
  constructor(city, scene) {
    super(city, scene);
    Object.assign(this, { eye: 1.66, chase: { dist: 3.6, height: 2.3 }, walks: true, step: 0 });
    const shirt = mat('#1f5fae'), skin = mat('#d9a47f'), trousers = mat('#2b2f38');
    const root = this.model.root;
    part(root, new THREE.CapsuleGeometry(0.19, 0.42, 4, 10), shirt, 0, 1.22, 0);
    part(root, new THREE.SphereGeometry(0.13, 14, 10), skin, 0, 1.68, 0);
    const limb = (x, y, len, r, material) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      root.add(pivot);
      part(pivot, new THREE.CapsuleGeometry(r, len, 3, 8), material, 0, -len / 2, 0);
      return pivot;
    };
    this.legs = [limb(-0.1, 0.9, 0.78, 0.075, trousers), limb(0.1, 0.9, 0.78, 0.075, trousers)];
    this.arms = [limb(-0.27, 1.45, 0.55, 0.05, shirt), limb(0.27, 1.45, 0.55, 0.05, shirt)];
  }

  // quota dei piedi: terreno, gradinate di Piazza Libertà, ripiano di San Giacomo
  floor(x, z) {
    const city = this.city;
    for (const s of city.stairs || []) {
      const dx = x - s.a[0], dz = z - s.a[1], along = dx * s.u[0] + dz * s.u[1], out = dx * s.out[0] + dz * s.out[1];
      if (along >= 0 && along <= s.len && out >= 0 && out < s.reach) return s.top + (s.low - s.top) * out / s.reach;
    }
    return city.height(x, z) + giacomoRise(x, z);
  }

  onStairs(x, z) {
    return (this.city.stairs || []).some(s => {
      const dx = x - s.a[0], dz = z - s.a[1], along = dx * s.u[0] + dz * s.u[1], out = dx * s.out[0] + dz * s.out[1];
      return along > 0.02 && along < s.len - 0.02 && out > -0.6 && out < s.reach + 0.1;
    });
  }

  place(x, z, heading) {
    Object.assign(this, { x, z, heading, speed: 0, steer: 0 });
    this.object.position.set(x, this.floor(x, z), z);
    this.object.rotation.y = heading;
  }

  update(dt, input) {
    const want = input.pedal ? (input.sprint ? 5.5 : 1.9) : input.brake ? -1.3 : 0;
    this.speed = ease(this.speed, want, 7, dt);
    if (!want && Math.abs(this.speed) < 0.1) this.speed = 0;
    this.steer = ease(this.steer, input.steer, 9, dt);
    this.heading -= this.steer * 2.2 * dt;
    const px = this.x, pz = this.z;
    this.x += Math.sin(this.heading) * this.speed * dt;
    this.z += Math.cos(this.heading) * this.speed * dt;
    this.collide();
    const moved = Math.hypot(this.x - px, this.z - pz);
    this.distance += moved;
    this.step += moved * 2.1;
    const swing = Math.sin(this.step) * Math.min(0.75, Math.abs(this.speed) * 0.3);
    this.legs.forEach((leg, i) => { leg.rotation.x = i ? -swing : swing; });
    this.arms.forEach((arm, i) => { arm.rotation.x = (i ? swing : -swing) * 0.7; });
    const y = this.floor(this.x, this.z);
    this.object.position.set(this.x, ease(this.y, y, 12, dt), this.z);
    this.object.rotation.y = this.heading;
  }

  collide() {
    const R = 0.32, city = this.city;
    for (let pass = 0; pass < 2; pass++)
      for (const w of city.walls.near(this.x, this.z, R)) {
        if (w.step) continue;                                   // un gradino si sale
        const q = segmentDistance(this.x, this.z, ...w);
        if (q.d >= R || q.d < 1e-4 || city.inOpening(w, q.x, q.z) || this.onStairs(q.x, q.z)) continue;
        if (!w.solid && city.onRoad(q.x, q.z)?.type === 6) continue;     // scalinate pubbliche
        this.x = q.x + (this.x - q.x) / q.d * R;
        this.z = q.z + (this.z - q.z) / q.d * R;
      }
  }
}

// ---- tetti: per volare sopra le case e posarsi
function roofs(city) {
  const CELL = 40, grid = new Map();
  for (const b of city.buildings) {
    if (b.skip) continue;
    const [x0, z0, x1, z1] = b.box;
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const k = `${i},${j}`;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(b);
      }
  }
  const inRing = (r, x, z) => {
    let odd = false;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
      if ((r[i + 1] > z) !== (r[j + 1] > z) && x < r[i] + (z - r[i + 1]) / (r[j + 1] - r[i + 1]) * (r[j] - r[i])) odd = !odd;
    return odd;
  };
  return (x, z) => {
    let top = city.height(x, z) + giacomoRise(x, z);
    for (const b of grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) || [])
      if (x >= b.box[0] && x <= b.box[2] && z >= b.box[1] && z <= b.box[3] && inRing(b.rings[0], x, z) && !b.rings.slice(1).some(h => inRing(h, x, z)))
        top = Math.max(top, city.roofBase(x, z) + b.h + 1.5);
    return top;
  };
}

const CEILING = 450;

export class Helicopter extends Ride {
  constructor(city, scene) {
    super(city, scene);
    Object.assign(this, { eye: 1.5, chase: { dist: 15, height: 5 }, flies: true, vy: 0, blocked: false });
    this.surface = roofs(city);
    const red = mat('#c8102e'), white = mat('#e9ebee'), dark = mat('#22252a'), glass = mat('#3a5a78');
    const root = this.model.root;
    part(root, new THREE.SphereGeometry(1.3, 20, 14), red, 0, 1.6, 0.2).scale.set(0.9, 0.9, 1.45);
    part(root, new THREE.SphereGeometry(1.02, 18, 12), glass, 0, 1.75, 1.15).scale.set(0.93, 0.85, 1);
    part(root, new THREE.CylinderGeometry(0.12, 0.34, 4, 10), white, 0, 1.85, -3.1).rotation.x = Math.PI / 2;
    part(root, new THREE.BoxGeometry(0.1, 1.3, 0.55), red, 0, 2.25, -5);
    part(root, new THREE.CylinderGeometry(0.16, 0.16, 0.7, 8), dark, 0, 2.9, 0);
    for (const s of [-1, 1]) {
      part(root, new THREE.CylinderGeometry(0.07, 0.07, 3.2, 8), dark, s * 1, 0.12, 0.3).rotation.x = Math.PI / 2;
      for (const z of [-0.6, 1.1]) part(root, new THREE.CylinderGeometry(0.05, 0.05, 1, 6), dark, s * 0.85, 0.55, z).rotation.z = s * 0.35;
    }
    this.rotor = new THREE.Group();
    this.rotor.position.y = 3.3;
    for (const a of [0, Math.PI / 2]) part(this.rotor, new THREE.BoxGeometry(9.5, 0.05, 0.28), dark, 0, 0, 0).rotation.y = a;
    this.tail = new THREE.Group();
    this.tail.position.set(0.18, 2.25, -5);
    for (const a of [0, Math.PI / 2]) part(this.tail, new THREE.BoxGeometry(0.04, 1.6, 0.14), dark, 0, 0, 0).rotation.x = a;
    root.add(this.rotor, this.tail);
  }

  // si parte già in volo, 30 m sopra quello che c'è sotto
  place(x, z, heading) {
    Object.assign(this, { x, z, heading, speed: 0, steer: 0, vy: 0, lean: 0, blocked: false });
    let top = -Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) top = Math.max(top, this.surface(x + i * 12, z + j * 12));
    this.object.position.set(x, top + 30, z);
    this.object.rotation.set(0, heading, 0);
    this.ground = this.surface(x, z);
  }

  update(dt, input) {
    let y = this.y;
    const landed = y - this.ground < 0.05;
    const want = input.pedal ? (input.sprint ? 45 : 22) : input.brake ? -9 : 0;
    this.speed = ease(this.speed, landed ? 0 : want, landed ? 6 : 1.1, dt);
    this.steer = ease(this.steer, input.steer, 6, dt);
    this.heading -= this.steer * 1.3 * dt;
    this.vy = ease(this.vy, ((input.up ? 1 : 0) - (input.down ? 1 : 0)) * (input.sprint ? 20 : 10), 4, dt);
    y = Math.min(this.city.height(this.x, this.z) + CEILING, y + this.vy * dt);
    const nx = this.x + Math.sin(this.heading) * this.speed * dt, nz = this.z + Math.cos(this.heading) * this.speed * dt;
    const under = this.surface(nx, nz);
    this.blocked = under > y + 0.6;                   // un edificio più alto di noi: ci si ferma
    if (this.blocked) this.speed = 0;
    else { this.distance += Math.hypot(nx - this.x, nz - this.z); this.x = nx; this.z = nz; this.ground = under; }
    if (y <= this.ground) { y = this.ground; this.vy = Math.max(0, this.vy); }
    this.object.position.set(this.x, y, this.z);
    this.object.rotation.y = this.heading;
    const flying = y - this.ground > 0.05;
    this.lean = ease(this.lean, flying ? this.steer * 0.25 * Math.min(1, Math.abs(this.speed) / 12) : 0, 4, dt);
    this.model.root.rotation.set(flying ? this.speed * 0.006 : 0, 0, this.lean);
    this.rotor.rotation.y += dt * (flying ? 28 : 12);
    this.tail.rotation.x += dt * (flying ? 35 : 15);
  }
}
