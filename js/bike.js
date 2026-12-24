// La bicicletta: modello 3D, fisica e collisioni.
import * as THREE from '../vendor/three.module.min.js';
import { segmentDistance } from './data.js';
import { slide, Skid } from './derapata.js';

const MASS = 85, G = 9.81;
const CRAWL = 2.5;      // velocità minima pedalando (9 km/h): in salita si rallenta, non ci si ferma
const Y = new THREE.Vector3(0, 1, 0);
// inchiodata e sgommata della ruota dietro: si sbanda poco e si riprende presto, senza cadere
const SGOMMATA = { boost: 1.7, max: 0.85, grip: 1.5, recover: 2.2, decel: 6 };

function tube(mat, radius) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 6), mat);
  m.stretch = (a, b) => {
    const d = new THREE.Vector3().subVectors(b, a);
    m.position.addVectors(a, b).multiplyScalar(0.5);
    m.scale.y = d.length();
    m.quaternion.setFromUnitVectors(Y, d.normalize());
    return m;
  };
  return m;
}

export function model() {
  const mat = c => new THREE.MeshLambertMaterial({ color: c });
  const frame = mat('#c8102e'), dark = mat('#222428'), metal = mat('#b9bec4');
  const shirt = mat('#1f5fae'), skin = mat('#d9a47f'), trousers = mat('#2b2f38');
  const root = new THREE.Group(), v = (x, y, z) => new THREE.Vector3(x, y, z);
  const add = (m, a, b, r) => { const t = tube(m, r).stretch(a, b); root.add(t); return t; };

  const wheel = z => {
    const w = new THREE.Group();
    w.add(new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.028, 6, 24), dark));
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 6, p = v(Math.cos(a) * 0.31, Math.sin(a) * 0.31, 0);
      w.add(tube(metal, 0.004).stretch(p, p.clone().negate()));
    }
    w.rotation.y = Math.PI / 2;
    const hub = new THREE.Group();
    hub.position.set(0, 0.35, z);
    hub.add(w);
    root.add(hub);
    return hub;
  };
  const wheels = [wheel(-0.55), wheel(0.55)];

  const rear = v(0, 0.35, -0.55), front = v(0, 0.35, 0.55), bb = v(0, 0.3, -0.08);
  const seat = v(0, 0.82, -0.22), head = v(0, 0.82, 0.36), bar = v(0, 1.02, 0.34);
  for (const [a, b] of [[rear, bb], [rear, seat], [bb, seat], [bb, head], [seat, head], [head, front], [head, bar]])
    add(frame, a, b, 0.022);
  add(dark, v(-0.27, 1.02, 0.36), v(0.27, 1.02, 0.36), 0.018);
  add(dark, v(0, 0.88, -0.32), v(0, 0.88, -0.14), 0.045);

  const hip = v(0, 0.98, -0.2), neck = v(0, 1.45, 0.08);
  add(shirt, hip, neck, 0.14);
  for (const s of [-1, 1]) {
    add(shirt, v(s * 0.17, 1.38, 0.05), v(s * 0.24, 1.14, 0.18), 0.045);
    add(skin, v(s * 0.24, 1.14, 0.18), v(s * 0.23, 1.04, 0.35), 0.035);
  }
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), skin);
  skull.position.set(0, 1.62, 0.14);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#f2f2f2'));
  helmet.position.set(0, 1.65, 0.13);
  root.add(skull, helmet);

  const legs = [-1, 1].map(s => ({ s, thigh: add(trousers, hip, bb, 0.065), shin: add(trousers, hip, bb, 0.048) }));
  const pedal = angle => {
    for (const leg of legs) {
      const a = angle + (leg.s > 0 ? Math.PI : 0), x = leg.s * 0.11;
      const foot = v(x, bb.y + Math.sin(a) * 0.17, bb.z + Math.cos(a) * 0.17);
      const top = v(x, hip.y - 0.03, hip.z);
      const mid = top.clone().add(foot).multiplyScalar(0.5);
      const d = foot.clone().sub(top);
      const bend = Math.sqrt(Math.max(0, 0.44 * 0.44 - d.lengthSq() / 4));
      const out = v(0, d.z, -d.y).normalize();
      if (out.z < 0) out.negate();
      const knee = mid.addScaledVector(out, bend);
      leg.thigh.stretch(top, knee);
      leg.shin.stretch(knee, foot);
    }
  };
  pedal(0);
  return { root, wheels, pedal };
}

export class Bike {
  constructor(city, scene) {
    this.city = city;
    this.object = new THREE.Group();   // posizione e direzione
    this.tilt = new THREE.Group();     // pendenza e piega in curva
    this.model = model();
    this.tilt.add(this.model.root);
    this.object.add(this.tilt);
    scene.add(this.object);
    this.x = 0; this.z = 0; this.heading = 0; this.speed = 0;
    this.steer = 0; this.distance = 0; this.crank = 0; this.lean = 0;
    this.eye = 1.62; this.chase = { dist: 6, height: 2.3 };
    this.skids = true; this.drift = 0; this.loose = 0;
    this.marks = new Skid(city, scene, [[0, -0.55]], 0.07);
  }

  get y() { return this.object.position.y; }

  place(x, z, heading) {
    this.x = x; this.z = z; this.heading = heading; this.speed = 0; this.steer = 0; this.lean = 0; this.drift = 0; this.loose = 0;
    this.marks.lift();
    this.sync();
  }

  update(dt, input) {
    const city = this.city, v = this.speed;
    const road = city.onRoad(this.x, this.z);
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const slope = Math.max(-0.15, Math.min(0.15,
      (city.height(this.x + fx * 4, this.z + fz * 4) - city.height(this.x - fx * 4, this.z - fz * 4)) / 8));

    let a = -G * slope;
    if (input.pedal && !input.hand) {
      const power = input.sprint ? 450 : 160;
      a += Math.min(input.sprint ? 2.6 : 1.6, power / (MASS * Math.max(Math.abs(v), 1)));
    }
    a -= 0.24 * v * Math.abs(v) / MASS;                          // aria
    const rolling = (road ? 0.006 : 0.035) * G;                  // fuori strada si fatica
    if (Math.abs(v) > 0.05) a -= rolling * Math.sign(v);
    if (input.brake && !input.hand && v > 0.1) a -= 5;
    let next = v + a * dt;
    if (!input.pedal && Math.abs(v) < 0.4 && Math.abs(slope) < 0.03) next = 0;
    if (input.brake && !input.hand && v <= 0.1) next = Math.max(-1.4, Math.min(v, 0) - 2.5 * dt); // retromarcia a piedi, graduale
    else if (v < 0 && !input.brake) next = Math.min(0, v + 6 * dt);
    if (input.brake && v > 0.1 && next < 0) next = 0;
    if (!input.brake && v >= 0 && next < 0) next = 0;
    // finché si pedala non ci si ferma, qualunque sia la salita
    const crawl = input.sprint ? CRAWL * 1.4 : CRAWL;
    if (input.pedal && !input.brake && !input.hand && next < crawl) next = Math.min(crawl, Math.max(v, 0) + 2 * dt);
    this.speed = Math.max(-1.4, Math.min(16.7, next));

    this.steer += (input.steer - this.steer) * Math.min(1, dt * 7);
    const s = this.speed;
    // sterzata limitata dalla velocità, come in bici
    const yaw = this.steer * Math.min(1.7, 6 / Math.max(Math.abs(s), 0.1)) * Math.min(1, Math.abs(s) / 2) * Math.sign(s);
    const travel = slide(this, dt, input, yaw, SGOMMATA);
    const tilt = this.loose ? this.steer * 0.3 : Math.atan(s * yaw / G) * 0.9;
    this.lean += (tilt - this.lean) * Math.min(1, dt * 6);

    const px = this.x, pz = this.z;
    this.x += Math.sin(travel) * this.speed * dt;
    this.z += Math.cos(travel) * this.speed * dt;
    this.collide(travel);
    this.distance += Math.hypot(this.x - px, this.z - pz);
    if (Math.abs(this.speed) > 1.5 && (input.hand || Math.abs(this.drift) > 0.15)) this.marks.draw(this.x, this.z, this.heading);
    else this.marks.lift();
    if (input.pedal && !input.hand) this.crank -= dt * Math.min(9, 2 + Math.abs(s) * 0.9);
    this.model.pedal(this.crank);
    for (const [i, w] of this.model.wheels.entries()) if (i || !input.hand) w.rotation.x += s * dt / 0.34;     // dietro è bloccata
    this.sync(slope);
  }

  // I muri sono solidi, tranne nei passaggi dove una strada li attraversa
  collide(travel = this.heading) {
    const R = 0.55;
    for (let pass = 0; pass < 2; pass++)
      for (const w of this.city.walls.near(this.x, this.z, R)) {
        const q = segmentDistance(this.x, this.z, ...w);
        if (q.d >= R || q.d < 1e-4 || this.city.inOpening(w, q.x, q.z)) continue;
        const nx = (this.x - q.x) / q.d, nz = (this.z - q.z) / q.d;
        this.x = q.x + nx * R;
        this.z = q.z + nz * R;
        const impact = Math.abs(Math.sin(travel) * nx + Math.cos(travel) * nz);
        this.speed *= 1 - impact * 0.25;
      }
  }

  sync(slope = 0) {
    this.object.position.set(this.x, this.city.height(this.x, this.z), this.z);
    this.object.rotation.y = this.heading;
    this.tilt.rotation.set(-Math.atan(slope), 0, this.lean, 'YXZ');
  }
}
