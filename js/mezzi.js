// Gli altri mezzi oltre alla bici: a piedi e in elicottero. Stessa interfaccia
// della bici: x, z, heading, speed, distance, place(), update(), y.
import { Cabina } from './cabina.js';
import * as THREE from '../vendor/three.module.min.js';
import { segmentDistance } from './data.js';
import { VELOCITA } from './velocita.js';
import { slide, Skid } from './derapata.js';
import { Mesh, rgb } from './geom.js';
import { carShape, wheel } from './carshape.js';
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

export class Ride {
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
      if (along >= 0 && along <= s.len && out >= -(s.deep || 0) && out < s.reach) return s.top + (s.low - s.top) * Math.max(0, out) / s.reach;
    }
    return city.raised?.(x, z) ?? city.height(x, z) + giacomoRise(x, z);
  }

  onStairs(x, z) {
    return (this.city.stairs || []).some(s => {
      const dx = x - s.a[0], dz = z - s.a[1], along = dx * s.u[0] + dz * s.u[1], out = dx * s.out[0] + dz * s.out[1];
      return along > 0.02 && along < s.len - 0.02 && out > -Math.max(0.6, s.deep || 0) && out < s.reach + 0.1;
    });
  }

  place(x, z, heading) {
    Object.assign(this, { x, z, heading, speed: 0, steer: 0 });
    this.object.position.set(x, this.floor(x, z), z);
    this.object.rotation.y = heading;
  }

  update(dt, input) {
    const want = input.pedal ? (input.sprint ? 4.2 : 1.4) : input.brake ? -1.1 : 0;      // 5 km/h, di corsa 15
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
        if (q.d >= R || q.d < 1e-4 || city.inOpening(w, q.x, q.z) || !w.keep && this.onStairs(q.x, q.z)) continue;
        if (!w.solid && city.onRoad(q.x, q.z)?.type === 6) continue;     // scalinate pubbliche
        this.x = q.x + (this.x - q.x) / q.d * R;
        this.z = q.z + (this.z - q.z) / q.d * R;
      }
  }
}

// ---- tetti: per volare sopra le case e posarsi
export function roofs(city) {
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
    Object.assign(this, { eye: 1.5, chase: { dist: 15, height: 5 }, flies: true, vy: 0, blocked: false,
      vel: VELOCITA.elicottero, salite: [10, 20], tetto: CEILING });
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
    const [fermo, avanti, turbo, indietro] = this.vel[input.slow ? 'piano' : 'vera'];
    const want = input.pedal ? (input.sprint ? turbo : avanti) : input.brake ? indietro : fermo;
    this.speed = ease(this.speed, landed ? 0 : want, landed ? 6 : 1.1, dt);
    this.steer = ease(this.steer, input.steer, 6, dt);
    this.heading -= this.steer * 1.3 * dt;
    this.vy = ease(this.vy, ((input.up ? 1 : 0) - (input.down ? 1 : 0)) * this.salite[input.sprint ? 1 : 0], 4, dt);
    y = Math.min(this.city.height(this.x, this.z) + this.tetto, y + this.vy * dt);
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
    this.model.root.rotation.set(flying ? Math.min(0.28, this.speed * 0.006) : 0, 0, this.lean);
    this.rotor.rotation.y += dt * (flying ? 28 : 12);
    this.tail.rotation.x += dt * (flying ? 35 : 15);
  }
}

// ---- in macchina: serve spazio, niente gradini né portici
// freno a mano: il posteriore si blocca e la sbandata si controlla con lo sterzo
const DERAPATA = { boost: 1.7, max: 1.25, grip: 1.1, recover: 1.3, decel: 5 };
export class Car extends Ride {
  constructor(city, scene) {
    super(city, scene);
    Object.assign(this, { eye: 1.3, chase: { dist: 8.5, height: 2.6 }, drives: true, skids: true, drift: 0, loose: 0 });
    this.marks = new Skid(city, scene, [[-0.8, -1.32], [0.8, -1.32]], 0.19);
    const red = mat('#c8102e'), dark = mat('#1d2025');
    const root = this.model.root, paint = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const shape = draw => { const M = new Mesh(); draw(M); return M.build(paint); };
    root.add(shape(M => carShape(M, rgb('#c8102e'), false)));
    this.wheels = [];
    for (const x of [-0.8, 0.8])
      for (const z of [-1.32, 1.32]) {
        const w = shape(M => wheel(M, 0, 0, 0));
        w.position.set(x, 0.36, z);
        root.add(w);
        this.wheels.push(w);
      }
    // dall'abitacolo: cofano, plancia e volante (coordinate dell'occhio)
    this.cabin = new THREE.Group();
    const soft = mat('#3a3f47');
    part(this.cabin, new THREE.BoxGeometry(2.6, 0.2, 0.25), soft, 0, -0.62, -0.8);
    part(this.cabin, new THREE.BoxGeometry(1.5, 0.03, 0.8), red, 0, -0.66, -1.5).rotation.x = 0.03;
    for (const x of [-1.05, 1.05]) part(this.cabin, new THREE.BoxGeometry(0.06, 1.5, 0.05), dark, x, 0.05, -0.85).rotation.z = x * 0.28;
    this.wheel = new THREE.Group();
    this.wheel.position.set(-0.22, -0.52, -0.6);
    part(this.wheel, new THREE.TorusGeometry(0.17, 0.02, 8, 32), dark, 0, 0, 0);
    part(this.wheel, new THREE.BoxGeometry(0.32, 0.03, 0.02), dark, 0, 0, 0);
    this.cabin.add(this.wheel);
    this.cabin.visible = false;
  }

  place(x, z, heading) {
    Object.assign(this, { x, z, heading, speed: 0, steer: 0, drift: 0, loose: 0 });
    this.marks.lift();
    this.sync();
  }

  update(dt, input) {
    // in un fotogramma al massimo 60 cm, sennò a velocità vera si salterebbero i muri
    const passi = Math.min(8, Math.max(1, Math.ceil(Math.abs(this.speed) * dt / 0.6)));
    for (let i = 0; i < passi; i++) this.passo(dt / passi, input);
  }

  passo(dt, input) {
    const city = this.city, v = this.speed;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const slope = (city.height(this.x + fx * 4, this.z + fz * 4) - city.height(this.x - fx * 4, this.z - fz * 4)) / 8;
    let next = v;
    if (input.hand) next = v;                      // ruote dietro bloccate: gas e freno non contano
    else if (input.pedal) {
      const top = VELOCITA.auto[input.slow ? 'piano' : 'vera'][input.sprint ? 1 : 0];
      next = v < 0 ? Math.min(0, v + 9 * dt) : v > top ? Math.max(top, v - 4 * dt)
        : Math.min(top, v + (input.sprint ? 6 : 3.2) * (1 - v / (top * 1.1)) * dt);
    }
    else if (input.brake) next = v > 0.1 ? Math.max(0, v - 9 * dt) : Math.max(-4, v - 3 * dt);
    else next = Math.abs(v) < 0.3 ? 0 : v - Math.sign(v) * (0.6 + 0.0009 * v * v) * dt - Math.max(-0.15, Math.min(0.15, slope)) * 3 * dt;
    this.speed = Math.max(-4, Math.min(VELOCITA.auto.vera[1], next));
    this.steer = ease(this.steer, input.steer, 8, dt);
    const s = this.speed;
    const yaw = this.steer * Math.min(1.3, 9 / Math.max(Math.abs(s), 0.1)) * Math.min(1, Math.abs(s) / 3) * Math.sign(s);
    const travel = slide(this, dt, input, yaw, DERAPATA);
    const px = this.x, pz = this.z;
    this.x += Math.sin(travel) * this.speed * dt;
    this.z += Math.cos(travel) * this.speed * dt;
    this.collide(travel);
    if (city.inPortico?.(this.x, this.z) && !city.onRoad(this.x, this.z)) { this.x = px; this.z = pz; this.speed *= -0.2; }
    this.distance += Math.hypot(this.x - px, this.z - pz);
    for (const w of this.wheels) if (!input.hand || w.position.z > 0) w.rotation.x += s * dt / 0.34;
    if (Math.abs(this.speed) > 1.5 && (input.hand || Math.abs(this.drift) > 0.15)) this.marks.draw(this.x, this.z, this.heading);
    else this.marks.lift();
    this.wheel.rotation.z = -this.steer * 1.6;
    this.sync(slope);
  }

  // due cerchi, muso e coda: dove non ci stanno, la macchina non passa
  collide(travel = this.heading) {
    const R = 0.95, city = this.city;
    for (let pass = 0; pass < 2; pass++)
      for (const end of this.loose ? [1.1, -1.1, 0] : [1.1, -1.1]) {     // di traverso anche il centro
        const ox = Math.sin(this.heading) * end, oz = Math.cos(this.heading) * end;
        for (const w of city.walls.near(this.x + ox, this.z + oz, R)) {
          const cx = this.x + ox, cz = this.z + oz, q = segmentDistance(cx, cz, ...w);
          if (q.d >= R || q.d < 1e-4 || (w.solid ? city.inOpening(w, q.x, q.z) : roadOpening(city, w, q.x, q.z))) continue;
          const nx = (cx - q.x) / q.d, nz = (cz - q.z) / q.d;
          this.x += nx * (R - q.d);
          this.z += nz * (R - q.d);
          this.speed *= 1 - Math.abs(Math.sin(travel) * nx + Math.cos(travel) * nz) * 0.3;
        }
      }
  }

  sync(slope = 0) {
    this.object.position.set(this.x, this.city.height(this.x, this.z), this.z);
    this.object.rotation.set(-Math.atan(Math.max(-0.35, Math.min(0.35, slope))), this.heading, 0, 'YXZ');
  }
}

// solo i varchi fatti dalle strade, non quelli dei portici
function roadOpening(city, wall, x, z) {
  wall.open ||= city.openings(...wall);
  if (!wall.open.length) return false;
  const [ax, az, bx, bz] = wall;
  const t = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2);
  return wall.open.some(([a, b]) => t > a && t < b);
}

// ---- in aereo: non si ferma e non si schianta, se si scende troppo cabra da solo
export class Plane extends Ride {
  constructor(city, scene) {
    super(city, scene);
    Object.assign(this, { eye: 1.2, chase: { dist: 19, height: 4.5 }, flies: true, yoke: true, vy: 0, warn: '' });
    this.surface = roofs(city);
    const white = mat('#eef0f3'), red = mat('#c8102e'), dark = mat('#22252a'), glass = mat('#3a5a78');
    const root = this.model.root;
    part(root, new THREE.CylinderGeometry(0.65, 0.22, 6.6, 14), white, 0, 1.2, -0.6).rotation.x = Math.PI / 2;
    part(root, new THREE.CylinderGeometry(0.45, 0.65, 1.2, 14), red, 0, 1.2, 3.3).rotation.x = Math.PI / 2;
    part(root, new THREE.SphereGeometry(0.62, 14, 10), glass, 0, 1.6, 0.9).scale.set(0.9, 0.8, 1.6);
    part(root, new THREE.BoxGeometry(11, 0.14, 1.5), white, 0, 1.95, 0.7);
    for (const s of [-1, 1]) part(root, new THREE.BoxGeometry(1.3, 0.16, 1.52), red, s * 4.9, 1.96, 0.7);
    part(root, new THREE.BoxGeometry(3.8, 0.1, 0.9), white, 0, 1.35, -3.6);
    part(root, new THREE.BoxGeometry(0.12, 1.5, 1), red, 0, 2.1, -3.6);
    this.prop = new THREE.Group();
    this.cabin = new Cabina(false);
    this.prop.position.set(0, 1.2, 3.98);
    part(this.prop, new THREE.BoxGeometry(2.1, 0.16, 0.06), dark, 0, 0, 0);
    root.add(this.prop);
  }

  // si parte in volo, 150 m sopra il punto scelto
  place(x, z, heading) {
    Object.assign(this, { x, z, heading, speed: VELOCITA.aereo[this.slow ? 'piano' : 'vera'][0], steer: 0, vy: 0, lean: 0, warn: '' });
    this.object.position.set(x, this.city.height(x, z) + 150, z);
    this.object.rotation.set(0, heading, 0, 'YXZ');
  }

  update(dt, input) {
    const city = this.city, T = city.terrain;
    let y = this.y;
    const [crociera, gas, turbo, freno] = VELOCITA.aereo[input.slow ? 'piano' : 'vera'];
    const want = input.pedal ? (input.sprint ? turbo : gas) : input.brake ? freno : crociera;
    this.speed = ease(this.speed, want, 0.7, dt);
    let steer = input.steer;
    this.warn = '';
    // oltre il bordo del Comune non c'è niente: si vira verso casa
    const cx = T.x0 + (T.nx - 1) * T.cell / 2, cz = T.z0 + (T.nz - 1) * T.cell / 2;
    const margine = Math.max(600, this.speed * 6);      // più si corre, prima si comincia a virare
    if (!city.aperta && (Math.abs(this.x - cx) > (T.nx - 1) * T.cell / 2 - margine || Math.abs(this.z - cz) > (T.nz - 1) * T.cell / 2 - margine)) {
      const off = Math.atan2(cx - this.x, cz - this.z) - this.heading, e = Math.atan2(Math.sin(off), Math.cos(off));
      if (Math.abs(e) > 0.3) { steer = e > 0 ? -1 : 1; this.warn = 'Fine della mappa: si torna verso la città'; }
    }
    this.steer = ease(this.steer, steer, 3, dt);
    this.heading -= this.steer * 0.55 * dt;
    // cloche: tirando (positivo) si sale, spingendo si scende
    this.barra = input.pitch || 0;
    this.vy = ease(this.vy, (input.pitch || 0) * (input.sprint ? 22 : 14), 2.5, dt);
    // quanto è alto quello che arriva nei prossimi tre secondi
    let top = -Infinity;
    for (let t = 0; t <= 3; t += 0.25)
      top = Math.max(top, this.surface(this.x + Math.sin(this.heading) * this.speed * t, this.z + Math.cos(this.heading) * this.speed * t));
    if (y < top + 12) { this.vy = Math.max(this.vy, Math.min(30, (top + 14 - y) * 1.5)); this.warn = 'Troppo basso: l’aereo cabra da solo'; }
    y = Math.min(city.height(this.x, this.z) + CEILING + 150, y + this.vy * dt);
    y = Math.max(y, this.surface(this.x, this.z) + 4);
    const nx = this.x + Math.sin(this.heading) * this.speed * dt, nz = this.z + Math.cos(this.heading) * this.speed * dt;
    this.distance += Math.hypot(nx - this.x, nz - this.z);
    this.x = nx; this.z = nz;
    this.object.position.set(nx, y, nz);
    this.object.rotation.y = this.heading;
    this.lean = ease(this.lean, this.steer * 0.55, 3, dt);
    this.model.root.rotation.set(-Math.atan2(this.vy, this.speed), 0, this.lean);
    this.prop.rotation.z += dt * 40;
  }
}
