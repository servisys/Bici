// Le due moto: da strada (veloce, carenata, pieghe lunghe) e da cross (alta, leggera, salta).
// Si staccano da terra sulle rampe, sui dossi presi di slancio e col pulsante SALTA.
import * as THREE from '../vendor/three.module.min.js';
import { Ride } from './mezzi.js';
import { Bike } from './bike.js';
import { VELOCITA } from './velocita.js';
import { slide, Skid } from './derapata.js';
import { Mesh, rgb } from './geom.js';

const G = 9.81, Y = new THREE.Vector3(0, 1, 0);
const TIPI = {
  motostrada: { colore: '#c8102e', ruota: 0.31, gomma: 0.075, asse: 0.71, spinta: [7, 9.5], piega: 0.82, salto: 3.3, fuori: 3.5, scarto: 1.5 },
  motocross: { colore: '#ff7a00', ruota: 0.36, gomma: 0.062, asse: 0.74, spinta: [6, 7.5], piega: 0.6, salto: 4.8, fuori: 0.3, scarto: 1.1 },
};

// ---- le rampe: [x, z, direzione]; lunghe 5 m, alte 1,2
const LUNGA = 5, LARGA = 3.2, ALTA = 1.2;
const rampe = city => city.rampe || [];
// a Udine: nei due parcheggi dello stadio, in Piazza I Maggio e al Parco del Cormor, sempre fuori strada
export const RAMPE_UDINE = [[-2534, -2030, 1.284], [-2540, -1840, 0], [209, -322, 1.57], [-2196, -1172, 1.57]];
export function quotaRampa(city, x, z) {
  for (const [rx, rz, h] of rampe(city)) {
    const dx = x - rx, dz = z - rz, avanti = dx * Math.sin(h) + dz * Math.cos(h), lato = dx * Math.cos(h) - dz * Math.sin(h);
    if (avanti >= 0 && avanti <= LUNGA && Math.abs(lato) <= LARGA / 2) return ALTA * avanti / LUNGA;
  }
  return 0;
}
export function disegnaRampe(city, scene, posti) {
  city.rampe = posti;
  if (!posti.length) return;
  const M = new Mesh();
  for (const [x, z, h] of rampe(city)) {
    const s = Math.sin(h), c = Math.cos(h), y = city.height(x, z);
    const P = (a, l, q) => [x + s * a + c * l, y + q, z + c * a - s * l];
    for (let i = 0; i < 10; i++) {
      const a = i * LUNGA / 10, b = a + LUNGA / 10;
      M.quad(P(a, -LARGA / 2, ALTA * a / LUNGA + 0.03), P(a, LARGA / 2, ALTA * a / LUNGA + 0.03), P(b, LARGA / 2, ALTA * b / LUNGA + 0.03), P(b, -LARGA / 2, ALTA * b / LUNGA + 0.03), rgb(i % 2 ? '#b07a3c' : '#c58c48'));
    }
    for (const l of [-LARGA / 2, LARGA / 2]) M.tri(P(0, l, 0), P(LUNGA, l, -0.1), P(LUNGA, l, ALTA), rgb('#7a5228'));
    M.quad(P(LUNGA, -LARGA / 2, -0.1), P(LUNGA, LARGA / 2, -0.1), P(LUNGA, LARGA / 2, ALTA), P(LUNGA, -LARGA / 2, ALTA), rgb('#5f3f1e'));
    M.quad(P(LUNGA - 0.25, -LARGA / 2, ALTA + 0.035), P(LUNGA - 0.25, LARGA / 2, ALTA + 0.035), P(LUNGA, LARGA / 2, ALTA + 0.035), P(LUNGA, -LARGA / 2, ALTA + 0.035), rgb('#f2f2ee'));
  }
  scene.add(M.build(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
}

// ---- il modello
const liscio = (color, shininess = 60) => new THREE.MeshPhongMaterial({ color, shininess, specular: '#555555', side: THREE.DoubleSide });
function pezzo(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
function tubo(parent, material, a, b, r, r1 = r) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length();
  const m = pezzo(parent, new THREE.CylinderGeometry(r1, r, l, 10), material);
  m.position.copy(A).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(Y, d.normalize());
  return m;
}
const palla = (parent, material, x, y, z, rx, ry = rx, rz = rx) => {
  const m = pezzo(parent, new THREE.SphereGeometry(1, 14, 10), material, x, y, z);
  m.scale.set(rx, ry, rz);
  return m;
};

function modello(tipo) {
  const T = TIPI[tipo], cross = tipo === 'motocross', R = T.ruota, A = T.asse;
  const carena = liscio(T.colore), nero = liscio('#16171a', 20), gomma = new THREE.MeshLambertMaterial({ color: '#17181a' });
  const cromo = liscio('#c3c9cf', 140), bianco = liscio('#eceef0'), pelle = liscio('#dca684', 10), tuta = liscio(cross ? '#1d4fa8' : '#1c1d22', 25);
  const root = new THREE.Group();
  const ruota = () => {
    const g = new THREE.Group();
    pezzo(g, new THREE.TorusGeometry(R - T.gomma, T.gomma, 8, 24), gomma).rotation.y = Math.PI / 2;
    pezzo(g, new THREE.CylinderGeometry(0.06, 0.06, 0.14, 10), cromo).rotation.z = Math.PI / 2;
    for (let i = 0; i < (cross ? 8 : 3); i++) pezzo(g, new THREE.BoxGeometry(0.02, (R - T.gomma) * 2, cross ? 0.012 : 0.05), cross ? cromo : nero).rotation.x = i * Math.PI / (cross ? 8 : 3);
    if (cross) for (let i = 0; i < 20; i++) {
      const a = i / 20 * Math.PI * 2;
      pezzo(g, new THREE.BoxGeometry(0.1, 0.03, 0.04), gomma, 0, Math.sin(a) * R, Math.cos(a) * R).rotation.x = -a;
    }
    return g;
  };
  const dietro = ruota();
  dietro.position.set(0, R, -A);
  root.add(dietro);
  const sterzo = new THREE.Group();
  sterzo.position.z = A - 0.3;
  root.add(sterzo);
  const davanti = ruota();
  davanti.position.set(0, R, 0.3);
  sterzo.add(davanti);
  const alto = cross ? 1.12 : 0.94;                                        // altezza del manubrio
  for (const x of [-0.1, 0.1]) tubo(sterzo, cromo, [x, R, 0.3], [x * 0.9, alto, -0.02], 0.028);
  tubo(sterzo, nero, [-0.36, alto + (cross ? 0.07 : -0.02), -0.06], [0.36, alto + (cross ? 0.07 : -0.02), -0.06], 0.022);
  if (cross) pezzo(sterzo, new THREE.BoxGeometry(0.17, 0.03, 0.5), carena, 0, R + 0.46, 0.3).rotation.x = 0.12;    // parafango alto
  else {
    pezzo(sterzo, new THREE.BoxGeometry(0.15, 0.06, 0.34), carena, 0, R + 0.34, 0.3);
    palla(sterzo, carena, 0, 0.86, 0.12, 0.19, 0.2, 0.26);                  // cupolino col faro
    palla(sterzo, bianco, 0, 0.84, 0.36, 0.09, 0.05, 0.03);
    pezzo(sterzo, new THREE.BoxGeometry(0.24, 0.18, 0.02), liscio('#5d7a92', 200), 0, 1.04, 0.14).rotation.x = -0.65;
  }
  // telaio, motore, serbatoio, sella, codone, scarico
  const sella = cross ? 0.95 : 0.8;
  for (const x of [-0.09, 0.09]) {
    tubo(root, nero, [x, R, -A], [x, 0.45, -0.1], 0.035);
    tubo(root, nero, [x, 0.45, -0.1], [x * 0.6, alto - 0.12, A - 0.34], 0.035);
  }
  pezzo(root, new THREE.BoxGeometry(0.22, 0.26, 0.36), liscio('#6e747a', 90), 0, 0.42, 0.04);
  palla(root, carena, 0, sella, 0.14, cross ? 0.12 : 0.17, 0.13, 0.27);
  pezzo(root, new THREE.BoxGeometry(cross ? 0.17 : 0.24, 0.09, 0.62), nero, 0, sella - 0.02, -0.3);
  pezzo(root, new THREE.BoxGeometry(cross ? 0.18 : 0.22, 0.1, 0.34), carena, 0, sella + (cross ? 0 : 0.06), -0.68).rotation.x = cross ? 0.1 : 0.28;
  if (cross) for (const x of [-0.14, 0.14]) pezzo(root, new THREE.BoxGeometry(0.03, 0.3, 0.42), carena, x, 0.74, 0.2).rotation.x = -0.3;
  else {
    palla(root, carena, 0, 0.55, 0.22, 0.2, 0.24, 0.36);                   // carena
    pezzo(root, new THREE.BoxGeometry(0.405, 0.07, 0.34), bianco, 0, 0.56, 0.2);
  }
  tubo(root, cromo, [0.14, 0.36, 0.1], [0.17, cross ? 0.72 : 0.42, -0.8], 0.045, 0.07);
  pezzo(root, new THREE.BoxGeometry(0.12, 0.05, 0.03), liscio('#b5211c', 90), 0, sella + 0.05, -0.87);
  // il pilota col casco: piegato sulla strada, dritto sul cross
  const pilota = new THREE.Group();
  root.add(pilota);
  const anca = [0, sella + 0.1, -0.24], spalle = cross ? [0, sella + 0.62, -0.02] : [0, sella + 0.45, 0.16];
  tubo(pilota, tuta, anca, spalle, 0.14, 0.17);
  const casco = [0, spalle[1] + 0.24, spalle[2] + 0.08];
  palla(pilota, carena, ...casco, 0.15, 0.15, 0.165);
  palla(pilota, liscio('#20262e', 200), casco[0], casco[1] - 0.005, casco[2] + 0.11, 0.11, 0.07, 0.07);
  if (cross) pezzo(pilota, new THREE.BoxGeometry(0.2, 0.025, 0.14), bianco, 0, casco[1] + 0.11, casco[2] + 0.16);
  for (const s of [-1, 1]) {
    const gomito = [s * 0.31, (spalle[1] + alto) / 2 + (cross ? 0.04 : -0.03), (spalle[2] + A - 0.36) / 2];
    tubo(pilota, tuta, [s * 0.18, spalle[1] - 0.04, spalle[2]], gomito, 0.065, 0.055);
    tubo(pilota, tuta, gomito, [s * 0.31, alto + 0.03, A - 0.37], 0.052, 0.045);
    palla(pilota, nero, s * 0.31, alto + 0.03, A - 0.36, 0.055);
    const ginocchio = [s * 0.21, sella - 0.05, 0.16], piede = [s * 0.2, 0.36, -0.04];
    tubo(pilota, tuta, [s * 0.1, anca[1], anca[2]], ginocchio, 0.095, 0.075);
    tubo(pilota, tuta, ginocchio, piede, 0.07, 0.06);
    pezzo(pilota, new THREE.BoxGeometry(0.11, 0.1, 0.25), nero, piede[0], piede[1] - 0.02, piede[2] + 0.06);
  }
  return { root, sterzo, wheels: [dietro, davanti] };
}

// quello che si vede in sella (coordinate dell'occhio)
function cabina(tipo) {
  const root = new THREE.Group(), bars = new THREE.Group(), T = TIPI[tipo];
  const nero = liscio('#16171a', 20), carena = liscio(T.colore), cromo = liscio('#c3c9cf', 140);
  bars.position.set(0, -0.34, -0.66);
  root.add(bars);
  tubo(bars, nero, [-0.36, 0, 0.02], [0.36, 0, 0.02], 0.018);
  for (const s of [-1, 1]) {
    tubo(bars, nero, [s * 0.27, 0, 0.02], [s * 0.38, 0, 0.02], 0.028);
    palla(bars, nero, s * 0.31, 0.012, 0.05, 0.05, 0.038, 0.055);
    tubo(bars, liscio(tipo === 'motocross' ? '#1d4fa8' : '#1c1d22', 25), [s * 0.31, 0, 0.09], [s * 0.42, -0.12, 0.36], 0.045, 0.06);
    tubo(bars, cromo, [s * 0.09, -0.02, 0], [s * 0.1, -0.3, -0.08], 0.022);
  }
  palla(bars, carena, 0, -0.09, -0.06, 0.13, 0.07, 0.16);
  pezzo(bars, new THREE.CylinderGeometry(0.055, 0.055, 0.015, 20), liscio('#eeeae0'), 0, 0.02, -0.03).rotation.x = 0.7;
  if (tipo === 'motostrada') pezzo(bars, new THREE.BoxGeometry(0.34, 0.09, 0.012), new THREE.MeshPhongMaterial({ color: '#7fa3bd', transparent: true, opacity: 0.35 }), 0, 0.07, -0.14).rotation.x = -0.6;
  root.visible = false;
  return { root, bars };
}

export class Moto extends Ride {
  constructor(city, scene, tipo) {
    super(city, scene);
    Object.assign(this, { tipo, eye: tipo === 'motocross' ? 1.6 : 1.35, chase: { dist: 4.8, height: 1.9 }, drives: true, skids: true, jumps: true, dietro: true, drift: 0, loose: 0, vy: 0, alto: 0, air: false, message: null });
    this.marks = new Skid(city, scene, [[0, -TIPI[tipo].asse]], 0.1);
    this.tilt = new THREE.Group();
    this.model.root.add(this.tilt);
    this.moto = modello(tipo);
    this.tilt.add(this.moto.root);
    const c = cabina(tipo);
    this.cabin = c.root;
    this.bars = c.bars;
  }

  suolo(x, z) { return this.city.height(x, z) + quotaRampa(this.city, x, z); }

  place(x, z, heading) {
    Object.assign(this, { x, z, heading, speed: 0, steer: 0, drift: 0, loose: 0, lean: 0, vy: 0, air: false, alto: this.suolo(x, z), pendenza: 0 });
    this.marks.lift();
    this.sync();
  }

  update(dt, input) {
    // passi corti, sennò a velocità vera si salterebbero i muri
    const passi = Math.min(10, Math.max(1, Math.ceil(Math.max(Math.abs(this.speed) * dt / 0.4, dt / 0.02))));
    for (let i = 0; i < passi; i++) this.passo(dt / passi, input);
  }

  passo(dt, input) {
    const city = this.city, v = this.speed, T = TIPI[this.tipo];
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const slope = Math.max(-0.3, Math.min(0.3, (this.suolo(this.x + fx * 0.7, this.z + fz * 0.7) - this.suolo(this.x - fx * 0.7, this.z - fz * 0.7)) / 1.4));
    const [avanti, massima] = VELOCITA[this.tipo][input.slow ? 'piano' : 'vera'];
    const strada = city.onRoad(this.x, this.z);
    let next = v;
    if (this.air || input.hand) next = v;                        // in volo né gas né freno
    else if (input.pedal) {
      const top = (input.sprint ? massima : avanti) * (strada || this.tipo === 'motocross' ? 1 : 0.6);
      next = v < 0 ? Math.min(0, v + 9 * dt) : v > top ? Math.max(top, v - 5 * dt)
        : Math.min(top, v + T.spinta[input.sprint ? 1 : 0] * (1 - v / (top * 1.12)) * dt);
    }
    else if (input.brake) next = v > 0.1 ? Math.max(0, v - 9 * dt) : Math.max(-1.4, v - 2 * dt);
    else next = Math.abs(v) < 0.3 && Math.abs(slope) < 0.05 ? 0 : v - Math.sign(v) * (0.6 + 0.001 * v * v) * dt - slope * G * 0.3 * dt;
    if (!this.air && !strada && v > 1) next -= T.fuori * 0.25 * dt;         // fuori strada la gomma liscia affonda
    this.speed = Math.max(-1.4, Math.min(VELOCITA[this.tipo].vera[1], next));
    this.steer += (input.steer - this.steer) * Math.min(1, dt * 6);
    const s = this.speed;
    let yaw = this.steer * Math.min(1.5, 9 / Math.max(Math.abs(s), 0.1)) * Math.min(1, Math.abs(s) / 2) * Math.sign(s);
    if (this.air) yaw *= 0.3;
    const travel = this.air ? (this.heading -= yaw * dt, this.heading) : slide(this, dt, input, yaw, { boost: 1.7, max: 0.95, grip: 1.4, recover: 2, decel: 7 });
    const piega = this.loose ? this.steer * 0.3 : Math.max(-T.piega, Math.min(T.piega, Math.atan(s * yaw / G)));
    this.lean += (piega - this.lean) * Math.min(1, dt * 6);
    const px = this.x, pz = this.z;
    this.da0x = px; this.da0z = pz;
    this.x += Math.sin(travel) * this.speed * dt;
    this.z += Math.cos(travel) * this.speed * dt;
    Bike.prototype.collide.call(this, travel);
    if (city.inPortico?.(this.x, this.z) && !city.onRoad(this.x, this.z)) { this.x = px; this.z = pz; this.speed *= -0.2; }
    this.distance += Math.hypot(this.x - px, this.z - pz);
    this.salta(dt, input);
    if (!this.air && Math.abs(this.speed) > 1.5 && (input.hand || Math.abs(this.drift) > 0.15)) this.marks.draw(this.x, this.z, this.heading);
    else this.marks.lift();
    for (const [i, w] of this.moto.wheels.entries()) if (i || !input.hand) w.rotation.x += s * dt / T.ruota;
    // muso su o giù: segue il terreno, in aria segue la parabola
    const mira = this.air ? Math.max(-0.5, Math.min(0.5, Math.atan2(this.vy, Math.max(8, this.speed)))) : Math.atan(slope);
    this.pendenza = (this.pendenza || 0) + (mira - (this.pendenza || 0)) * Math.min(1, dt * 10);
    this.sync();
  }

  // verticale: a terra si segue il suolo; se il suolo scappa via più in fretta della gravità, si vola
  salta(dt, input) {
    const T = TIPI[this.tipo], g = this.suolo(this.x, this.z), premuto = !!input.jump;
    if (!this.air) {
      const segue = (g - this.alto) / dt, libero = this.alto + this.vy * dt - G * dt * dt;
      const stacco = Math.abs(this.speed) > 6 && this.vy - segue > T.scarto + 1.5 && libero > g
        && (quotaRampa(this.city, this.da0x, this.da0z) > 0 || !this.city.onRoad(this.x, this.z));
      if (premuto && !this.premuto) this.stacca(Math.max(0, this.vy) + T.salto);
      else if (stacco) this.stacca(this.vy);
      else { this.alto = g; this.vy = Math.max(-6, Math.min(7, segue)); }
    }
    if (this.air) {
      this.vy -= G * dt;
      this.alto += this.vy * dt;
      this.volo += dt;
      if (this.alto <= g) {
        const colpo = -this.vy - Math.max(0, (this.alto - g) / dt), metri = Math.hypot(this.x - this.da[0], this.z - this.da[1]);
        this.air = false; this.alto = g; this.vy = 0;
        if (colpo > (this.tipo === 'motocross' ? 11 : 8)) this.speed *= 0.6;
        if (metri > 7) {
          this.record = Math.max(this.record || 0, metri);
          this.message = `Salto di ${Math.round(metri)} metri${metri >= this.record ? ', il tuo migliore!' : ''}`;
        }
      }
    }
    this.premuto = premuto;
  }

  stacca(vy) { Object.assign(this, { air: true, vy, volo: 0, da: [this.x, this.z] }); }

  sync() {
    this.object.position.set(this.x, this.alto, this.z);
    this.object.rotation.y = this.heading;
    this.tilt.rotation.set(-(this.pendenza || 0), 0, this.lean, 'YXZ');
    this.moto.sterzo.rotation.y = -this.steer * 0.3;
    this.bars.rotation.y = -this.steer * 0.3;
  }
}
