// La bicicletta: modello 3D, fisica e collisioni.
import * as THREE from '../vendor/three.module.min.js';
import { segmentDistance } from './data.js';
import { slide, Skid } from './derapata.js';
import { Pezzi, vernice, cromo, metallo, plastica, gomma, fanale, tra, curva, cassa, palla, pneumatico, anello, disco, giunto, targa } from './officina.js';
import { omino } from './omino.js';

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

// la bici di chi gioca: telaio a tubi, ruote a raggi, trasmissione, freni, luci e ciclista
export function modelloBici() {
  const rosso = vernice('#b5121f'), nero = plastica('#15161a'), pelle = gomma('#1d1b1a'), acciaio = metallo('#9aa1a8'), lucido = cromo(), pneus = gomma(), cerchio = metallo('#2b2e33');
  const root = new THREE.Group();
  const ruota = z => {
    const mozzo = new THREE.Group(), p = new Pezzi();
    p.add(pneus, pneumatico(0.345, 0.046, 0.31, 56));
    p.add(cerchio, anello(0.308, 0.012, 0, 56));
    p.add(lucido, anello(0.317, 0.0045, 0.012, 56), anello(0.317, 0.0045, -0.012, 56), disco(0.022, 0.11), disco(0.033, 0.012, 0.045), disco(0.033, 0.012, -0.045));
    for (let i = 0; i < 24; i++) {                                    // raggi incrociati, dai due lati del mozzo
      const a = i * Math.PI / 12, b = a + (i % 4 < 2 ? 0.9 : -0.9), x = i % 2 ? 0.045 : -0.045;
      p.add(lucido, tra([x, Math.sin(b) * 0.03, Math.cos(b) * 0.03], [0, Math.sin(a) * 0.305, Math.cos(a) * 0.305], 0.0016, 0.0016, 3));
    }
    p.add(metallo('#c9a227'), cassa(0.016, 0.24, 0, 0.012, 0.03, 0.014));       // la valvola
    p.in(mozzo);
    mozzo.position.set(0, 0.35, z);
    root.add(mozzo);
    return mozzo;
  };
  const wheels = [ruota(-0.55), ruota(0.55)];
  const p = new Pezzi();
  const rear = [0, 0.35, -0.55], bb = [0, 0.3, -0.08], sella = [0, 0.8, -0.22], alto = [0, 0.84, 0.36], basso = [0, 0.68, 0.4];
  p.add(rosso, tra(sella, alto, 0.019), tra(bb, basso, 0.027), tra(bb, [0, 0.84, -0.235], 0.022), tra(basso, [0, 0.9, 0.338], 0.03));
  for (const x of [-0.055, 0.055]) {
    p.add(rosso, tra([x * 0.5, bb[1], bb[2]], [x, rear[1], rear[2]], 0.013, 0.011), tra([x * 0.4, 0.78, -0.215], [x, rear[1], rear[2]], 0.012, 0.01));
    p.add(lucido, curva([[x * 0.75, 0.7, 0.39], [x, 0.52, 0.47], [x, 0.35, 0.55]], 0.012));          // forcella
  }
  p.add(rosso, tra([-0.045, 0.68, 0.4], [0.045, 0.68, 0.4], 0.02), palla(0, 0.3, -0.08, 0.04));
  // reggisella, sella e attacco del manubrio
  p.add(lucido, tra([0, 0.82, -0.229], [0, 0.91, -0.254], 0.013), tra([0, 0.9, 0.338], [0, 1.0, 0.31], 0.014), tra([0, 1.0, 0.31], [0, 1.03, 0.37], 0.016));
  p.add(pelle, palla(0, 0.93, -0.3, 0.07, 0.026, 0.09), palla(0, 0.932, -0.2, 0.025, 0.02, 0.1));
  // manubrio, manopole, leve e cavi
  p.add(acciaio, curva([[-0.27, 1.03, 0.33], [-0.13, 1.045, 0.37], [0, 1.03, 0.375], [0.13, 1.045, 0.37], [0.27, 1.03, 0.33]], 0.011));
  for (const s of [-1, 1]) {
    p.add(nero, tra([s * 0.19, 1.04, 0.352], [s * 0.285, 1.028, 0.326], 0.019));
    p.add(lucido, curva([[s * 0.16, 1.045, 0.37], [s * 0.18, 1.02, 0.43], [s * 0.25, 1.01, 0.41]], 0.005, 6, 10));
    p.add(nero, curva([[s * 0.15, 1.04, 0.38], [s * 0.05, 0.96, 0.45], [s * 0.02, 0.74, 0.44], [s * 0.02, 0.66, 0.42]], 0.0035, 4, 20));
  }
  // freni e parafanghi
  p.add(nero, cassa(0, 0.69, 0.5, 0.11, 0.03, 0.02), cassa(0, 0.69, -0.43, 0.11, 0.03, 0.02));
  for (const [z, da, a] of [[0.55, 0.4, 2.2], [-0.55, 0.9, 3.1]])
    p.add(lucido, curva(Array.from({ length: 9 }, (_, i) => { const t = da + (a - da) * i / 8; return [0, 0.35 + Math.sin(t) * 0.375, z + Math.cos(t) * 0.375]; }), 0.012, 6, 20).scale(2.6, 1, 1));
  // portapacchi, fanale davanti e catarifrangente, campanello, borraccia, cavalletto ripiegato
  for (const x of [-0.07, 0.07]) p.add(nero, tra([x, 0.35, -0.55], [x, 0.76, -0.62], 0.006), curva([[x, 0.76, -0.8], [x, 0.765, -0.55], [x * 0.4, 0.78, -0.26]], 0.007, 6, 10));
  for (const z of [-0.8, -0.7, -0.6]) p.add(nero, tra([-0.07, 0.762, z], [0.07, 0.762, z], 0.006));
  p.add(lucido, tra([0, 0.93, 0.4], [0, 0.93, 0.47], 0.035, 0.045), palla(-0.11, 1.07, 0.36, 0.028, 0.018, 0.028), tra([0.06, 0.3, -0.12], [0.09, 0.22, -0.4], 0.009));
  p.add(fanale('#fff3cc'), disco(0.04, 0.012).rotateY(Math.PI / 2).translate(0, 0.93, 0.475));
  p.add(fanale('#e0231a'), cassa(0, 0.74, -0.83, 0.07, 0.045, 0.025));
  p.add(vernice('#e9ecef'), tra([0, 0.42, 0.045], [0, 0.6, 0.27], 0.033));
  p.add(nero, tra([0, 0.6, 0.27], [0, 0.625, 0.302], 0.018));
  // corona, pignone e catena
  const corona = new Pezzi().add(acciaio, anello(0.095, 0.006, 0, 36), disco(0.02, 0.03));
  for (let k = 0; k < 5; k++) corona.add(acciaio, cassa(0, 0, 0, 0.006, 0.19, 0.014, k * Math.PI / 5));
  const gira = new THREE.Group();
  corona.in(gira);
  gira.position.set(-0.05, 0.3, -0.08);
  root.add(gira);
  p.add(acciaio, disco(0.042, 0.01, -0.05).translate(...rear));
  p.add(metallo('#4a4f55'), tra([-0.05, 0.395, -0.08], [-0.05, 0.392, -0.55], 0.006), tra([-0.05, 0.205, -0.08], [-0.05, 0.31, -0.55], 0.006));
  p.in(root);
  const bollo = targa('XPLORE', 0.19, 0.035, '#b5121f', '#ffffff');
  for (const s of [-1, 1]) {
    const t = s < 0 ? bollo : bollo.clone();
    t.position.set(s * 0.029, 0.49, 0.16); t.rotation.set(-s * Math.atan2(0.38, 0.48), s * Math.PI / 2, 0, 'YXZ');
    root.add(t);
  }

  // pedivelle e pedali girano; il ciclista li segue
  const pedivelle = [-1, 1].map(s => {
    const braccio = new Pezzi().add(lucido, tra([0, 0, 0], [0, 0, 0.17], 0.012));
    const g = new THREE.Group(), piede = new THREE.Group();
    braccio.in(g);
    new Pezzi().add(nero, cassa(s * 0.035, 0, 0, 0.09, 0.028, 0.07)).add(fanale('#ffb12b', 0.3), cassa(s * 0.035, 0, 0.037, 0.06, 0.012, 0.006)).in(piede);
    g.position.set(s * 0.075, 0.3, -0.08);
    piede.position.x = s * 0.075;
    root.add(g, piede);
    return { s, g, piede };
  });
  const ciclista = omino({ tuta: '#1f5fae', fascia: '#f2f2f2', casco: '#eceee8', scarpa: '#22252b', guanto: '#1a1b1e' }, { corto: true, imbrago: false, casco: 'bici' });
  root.add(ciclista.root);
  const bacino = [0, 0.99, -0.22], busto = 0.72;
  const spalla = s => [s * 0.19, bacino[1] + Math.cos(busto) * 0.47, bacino[2] + Math.sin(busto) * 0.47];
  const pedal = angle => {
    gira.rotation.x = angle;
    ciclista.posa({
      bacino, busto: [busto, 0, 0], testa: -0.55,
      lati: pedivelle.map(({ s, g, piede }) => {
        const a = angle + (s > 0 ? Math.PI : 0), y = 0.3 + Math.sin(a) * 0.17, z = -0.08 + Math.cos(a) * 0.17;
        g.rotation.x = -a;
        piede.position.set(s * 0.11, y, z);
        const orma = [s * 0.12, y + 0.075, z - 0.03], mano = [s * 0.235, 1.045, 0.335];
        return {
          mano, gomito: giunto(spalla(s), mano, 0.29, 0.27, [s, -0.7, -0.4]),
          piede: orma, ginocchio: giunto([s * 0.09, bacino[1], bacino[2]], orma, 0.44, 0.43, [s * 0.1, 0.3, 1]), punta: 0.1,
        };
      }),
    });
  };
  pedal(0);
  return { root, wheels, pedal };
}

// quella leggera, per i ciclisti nel traffico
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
    this.model = modelloBici();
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
      a += Math.min(input.sprint ? 2.6 : 1.6, power / (MASS * Math.max(Math.abs(v), 1))) * (input.sprint ? 1 : input.gas ?? 1);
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
