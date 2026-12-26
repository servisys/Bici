// I mezzi d'acqua: motoscafo, moto d'acqua, barca a remi e battello. Vanno solo dove c'è
// acqua: in città quella disegnata dai dati (mare, laguna, fiumi larghi), fuori quella
// dipinta sulla carta del Friuli. Contro la riva si fermano.
import * as THREE from '../vendor/three.module.min.js';
import { Ride } from './mezzi.js';
import { omino } from './omino.js';
import { guscio, tra, curva, cassa, palla, Pezzi, vernice, cromo, plastica, vetro, fanale, metallo } from './officina.js';
import { VELOCITA } from './velocita.js';

export const BARCHE = ['motoscafo', 'acquascooter', 'remi', 'battello'];

// ---- dov'è l'acqua sulla carta (data/friuli.jpg: un pixel vale circa 30 m)
export function cartaBagnata(R) {
  const LATO = 256, perM = R.map.image.width / R.tex[0], pezzi = new Map();
  const tela = Object.assign(document.createElement('canvas'), { width: LATO, height: LATO });
  const g = tela.getContext('2d', { willReadFrequently: true });
  const azzurro = (p, i) => Math.abs(p[i] - 84) + Math.abs(p[i + 1] - 152) + Math.abs(p[i + 2] - 188) < 60;
  // (u0, v0): angolo in pixel del pezzo, margine compreso
  function pezzo(u0, v0) {
    const a = u0, b = v0, chiave = `${a},${b}`;
    let m = pezzi.get(chiave);
    if (m) return m;
    g.clearRect(0, 0, LATO, LATO);
    g.drawImage(R.map.image, -u0, -v0);
    const L = LATO, p = g.getImageData(0, 0, L, L).data;
    m = new Uint8Array(L * L);
    for (let i = 0; i < L * L; i++) m[i] = azzurro(p, i * 4) ? 1 : 0;
    // i confini tratteggiati passano anche sul mare: non sono un muro
    for (let y = 3; y < L - 3; y++) for (let x = 3; x < L - 3; x++) {
      const i = y * L + x;
      if (!m[i] && p[i * 4] - p[i * 4 + 1] > 25 && (m[i - 3] === 1 && m[i + 3] === 1 || m[i - 3 * L] === 1 && m[i + 3 * L] === 1)) m[i] = 2;
    }
    if (pezzi.size >= 220) pezzi.delete(pezzi.keys().next().value);
    pezzi.set(chiave, m);
    return m;
  }
  // ogni pezzo si legge con 4 pixel di margine, per chiudere i tratteggi anche sui bordi
  const PASSO = LATO - 8;
  return (x, z) => {
    const u = Math.floor((x - R.x0) * perM), v = Math.floor((z - R.z0) * perM);
    if (u < 0 || v < 0 || u >= R.map.image.width || v >= R.map.image.height) return false;
    const u0 = Math.floor(u / PASSO) * PASSO - 4, v0 = Math.floor(v / PASSO) * PASSO - 4;
    return pezzo(u0, v0)[(v - v0) * LATO + u - u0] > 0;
  };
}

// ---- dov'è l'acqua in una città
const cache = new WeakMap();
function acquaCitta(city) {
  let f = cache.get(city.areas);
  if (f) return f;
  // i lati dei poligoni a fasce di 10 m, sennò col mare di Grado ogni domanda costa troppo
  const specchi = city.areas.filter(a => a.kind === 'water' && (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]) > 600).map(a => {
    const fasce = new Map();
    for (const r of a.rings)
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const lato = [r[i], r[i + 1], r[j], r[j + 1]];
        for (let k = Math.floor(Math.min(lato[1], lato[3]) / 10); k <= Math.floor(Math.max(lato[1], lato[3]) / 10); k++) {
          if (!fasce.has(k)) fasce.set(k, []);
          fasce.get(k).push(lato);
        }
      }
    return { box: a.box, fasce };
  });
  // fiumi e canali disegnati come linee: contano solo quelli larghi
  const tratti = new Map();
  for (const w of city.waterways || []) {
    if (w.w < 8) continue;
    const p = w.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const s = [p[i], p[i + 1], p[i + 2], p[i + 3], w.w / 2];
      for (let a = Math.floor((Math.min(s[0], s[2]) - s[4]) / 50); a <= Math.floor((Math.max(s[0], s[2]) + s[4]) / 50); a++)
        for (let b = Math.floor((Math.min(s[1], s[3]) - s[4]) / 50); b <= Math.floor((Math.max(s[1], s[3]) + s[4]) / 50); b++) {
          const k = a * 100000 + b;
          if (!tratti.has(k)) tratti.set(k, []);
          tratti.get(k).push(s);
        }
    }
  }
  f = (x, z) => specchi.some(({ box, fasce }) => {
    if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) return false;
    let n = false;
    for (const [ax, az, bx, bz] of fasce.get(Math.floor(z / 10)) || [])
      if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) n = !n;
    return n;
  }) || (tratti.get(Math.floor(x / 50) * 100000 + Math.floor(z / 50)) || []).some(([ax, az, bx, bz, m]) => {
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < m;
  });
  cache.set(city.areas, f);
  return f;
}

// ---- come vanno: [velocità senza Piano], spinta, frenata, virata, deriva
const TIPI = {
  motoscafo: { lungo: 5.6, largo: 2.2, spinta: 0.45, resa: 0.22, giro: 0.75, deriva: 0.22, piega: 0.2, prua: 0.09, eye: 1.55, chase: { dist: 11, height: 3.6 } },
  acquascooter: { lungo: 3.2, largo: 1.2, spinta: 0.9, resa: 0.5, giro: 1.3, deriva: 0.3, piega: 0.42, prua: 0.08, eye: 1.35, chase: { dist: 7, height: 2.6 } },
  remi: { lungo: 4.6, largo: 1.5, spinta: 0.7, resa: 0.35, giro: 0.7, deriva: 0.05, piega: 0.03, prua: 0, eye: 1.25, chase: { dist: 7.5, height: 2.8 }, passo: [2, 3] },
  battello: { lungo: 19, largo: 5.2, spinta: 0.16, resa: 0.1, giro: 0.28, deriva: 0.1, piega: -0.05, prua: 0.012, eye: 3.75, muso: 3.6, chase: { dist: 30, height: 10 } },
};

export class Barca extends Ride {
  // "fuori(x, z)": c'è acqua lì, sulla carta del Friuli? (coordinate di chi guida)
  constructor(city, scene, tipo, fuori = () => false) {
    super(city, scene);
    const T = TIPI[tipo];
    Object.assign(this, { tipo, T, fuori, barca: true, dietro: true, lontana: true, eye: T.eye, muso: T.muso || 0, chase: T.chase, t: 0, slip: 0 });
    const parti = MODELLI[tipo](this.model.root);
    this.remi = parti?.remi;
    const posto = POSTI[tipo]();
    this.cabin = posto.root;
    this.wheel = posto.wheel;
    this.scia = scia(scene, T.largo);
  }

  // c'è acqua in questo punto?
  bagnato(x, z) {
    const city = this.city;
    if (!city.areas.length) return this.fuori(x, z);
    if (city.molo?.(x, z)) return false;
    if (acquaCitta(city)(x, z)) return true;
    // verso il bordo dei dati i poligoni finiscono prima del disegno: lì vale la carta
    const t = city.terrain, orlo = Math.min(x - t.x0, z - t.z0, t.x0 + (t.nx - 1) * t.cell - x, t.z0 + (t.nz - 1) * t.cell - z);
    return orlo < 80 && this.fuori(x, z);
  }

  quota(x, z) {
    const city = this.city, sotto = city.sottoPontili ?? city.ground ?? city.height;
    return sotto(x, z) + 0.12;
  }

  // l'acqua più vicina, al largo quanto basta: cerchi sempre più grandi
  vicina(x, z, max) {
    const stretto = this.city.areas.length ? Math.max(4, this.T.largo * 2) : 60;
    // portati lontano si vuole il mare o un lago, non la prima pozza
    const libero = (px, pz) => {
      const largo = Math.hypot(px - x, pz - z) > 1500 ? 300 : stretto;
      return this.bagnato(px, pz) && this.bagnato(px + largo, pz) && this.bagnato(px - largo, pz) && this.bagnato(px, pz + largo) && this.bagnato(px, pz - largo);
    };
    if (libero(x, z)) return { x, z };
    for (let r = 8; r <= max; r += Math.max(8, r * 0.05)) {
      const n = Math.min(360, Math.max(12, Math.ceil(r * Math.PI * 2 / Math.max(10, r * 0.05))));
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
        if (libero(px, pz)) return { x: px, z: pz };
      }
    }
    return null;
  }

  // la prua dalla parte dove c'è più acqua davanti
  rotta(h) {
    let meglio = h, punti = -1;
    for (let k = 0; k < 16; k++) {
      const a = h + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8, passo = this.city.areas.length ? 8 : 40;
      let d = 0;
      while (d < passo * 40 && this.bagnato(this.x + Math.sin(a) * (d + passo), this.z + Math.cos(a) * (d + passo))) d += passo;
      if (d > punti) { punti = d; meglio = a; }
    }
    return meglio;
  }

  // se sotto non c'è acqua ci si sposta sulla più vicina
  assetta() {
    if (this.bagnato(this.x, this.z)) return;
    const q = this.vicina(this.x, this.z, this.cercato ? 600 : 70000);
    this.cercato = true;
    if (!q) return;
    if (Math.hypot(q.x - this.x, q.z - this.z) > 1500) this.message = 'Qui vicino non c’è acqua navigabile: ti porto alla più vicina';
    this.x = q.x; this.z = q.z;
    this.heading = this.rotta(this.heading);
    this.speed = 0;
  }

  place(x, z, heading) {
    Object.assign(this, { x, z, heading, speed: 0, steer: 0, lean: 0, slip: 0, cercato: false });
    this.assetta();
    if (!heading) this.heading = this.rotta(0);        // partenza dal menu: la prua al largo
    this.lascia();
    this.sync(0);
  }

  lascia() { this.scia?.azzera(); }

  update(dt, input) {
    this.assetta();
    const T = this.T, v = this.speed;
    const andature = VELOCITA[this.tipo]?.[input.slow ? 'piano' : 'vera'];
    const [piena, turbo] = andature ?? T.passo;
    const leva = this.tipo === 'motoscafo' || this.tipo === 'battello';
    const avanti = input.manetta !== undefined && leva ? input.manetta * turbo
      : input.pedal ? (input.sprint ? turbo : piena * (input.gas ?? 1)) : 0;
    let next = v;
    if (input.brake) next = v > 0.15 ? v - Math.max(1, v * 0.7) * dt : Math.max(-piena * 0.25, v - 0.9 * dt);
    else if (avanti > v) next = Math.min(avanti, v + Math.max(0.5, turbo * T.spinta * (1 - Math.max(0, v) / (turbo * 1.15))) * dt);
    else {
      // l'acqua frena: più forte quando si va forte, poi si scivola ancora un po'
      next = v + (avanti - v) * Math.min(1, T.resa * 1.6 * dt);
      if (!avanti && Math.abs(next) < 0.15) next = 0;
    }
    this.speed = next;
    this.steer += (input.steer - this.steer) * Math.min(1, 5 * dt);
    // il timone vuole acqua che scorre; un filo di manovra resta anche da fermi
    const presa = Math.min(1, 0.25 + Math.abs(next) / 4) * (next < -0.1 ? -1 : 1);
    const yaw = this.steer * T.giro * presa / (1 + Math.max(0, Math.abs(next) - 14) / 30);
    this.heading -= yaw * dt;
    // in virata lo scafo scarroda verso l'esterno
    this.slip += (this.steer * T.deriva * Math.min(1, Math.abs(next) / 14) - this.slip) * Math.min(1, 2 * dt);
    this.muovi(dt);
    this.sync(dt);
  }

  muovi(dt) {
    const via = this.heading + this.slip, dx = Math.sin(via) * this.speed * dt, dz = Math.cos(via) * this.speed * dt;
    if (!dx && !dz) return;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading), verso = Math.sign(this.speed), m = this.T.lungo / 2;
    // si guarda il punto d'arrivo e l'estremità che va avanti; a ogni passo al massimo 2 m
    const passi = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 2));
    const libero = (x, z) => this.bagnato(x, z) && this.bagnato(x + fx * m * verso, z + fz * m * verso);
    for (let i = 0; i < passi; i++) {
      const x = this.x + dx / passi, z = this.z + dz / passi;
      let q = libero(x, z) ? [x, z] : null;
      // di striscio si scivola lungo la riva
      if (!q && libero(x, this.z)) { q = [x, this.z]; this.speed *= 1 - Math.min(0.5, dt); }
      if (!q && libero(this.x, z)) { q = [this.x, z]; this.speed *= 1 - Math.min(0.5, dt); }
      if (!q) {
        // di muso: si rimbalza piano; se si è incastrati lo si fa comunque uscire a marcia indietro
        if (Math.abs(this.speed) > 3) this.message = 'La riva: indietro piano';
        if (!this.bagnato(this.x + fx * m * verso, this.z + fz * m * verso) && this.bagnato(x, z)
          && !this.bagnato(this.x - fx * m * verso, this.z - fz * m * verso)) q = [x, z];
        else { this.speed = -this.speed * 0.15; return; }
      }
      this.distance += Math.hypot(q[0] - this.x, q[1] - this.z);
      [this.x, this.z] = q;
    }
  }

  sync(dt) {
    this.t += dt;
    const T = this.T, v = Math.abs(this.speed), t = this.t;
    const onda = this.tipo === 'battello' ? 0.05 : 0.09;
    const y = this.quota(this.x, this.z) + Math.sin(t * 1.7 + this.x * 0.11) * onda * 0.5 + Math.sin(t * 2.9 + this.z * 0.17) * onda * 0.3;
    this.object.position.set(this.x, y, this.z);
    this.object.rotation.set(0, this.heading, 0);
    const piana = Math.min(1, v / 12);
    this.lean += (this.steer * T.piega * piana - this.lean) * Math.min(1, 3 * dt);
    this.model.root.rotation.set(
      -T.prua * Math.min(1, v / 8) * (1.6 - piana * 0.6) + Math.sin(t * 1.3) * onda * 0.12, 0,
      this.lean + Math.sin(t * 1.9 + 1) * onda * (this.tipo === 'battello' ? 0.08 : 0.3) * (1 - piana));
    if (this.remi) this.remi(this.distance / 2.6, v > 0.1 ? 1 : 0);
    if (this.wheel) this.wheel.rotation.z = -this.steer * 1.4;
    if (dt) this.scia.segna(dt, this.x - Math.sin(this.heading) * T.lungo * 0.45, y - 0.04, this.z - Math.cos(this.heading) * T.lungo * 0.45, v);
  }
}

// ---- la scia di schiuma dietro la poppa
function scia(scene, largo) {
  const N = 60, VITA = 7;
  const pos = new Float32Array(N * 2 * 3), col = new Float32Array(N * 2 * 4), idx = [];
  for (let i = 0; i + 1 < N; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setIndex(idx);
  g.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  scene.add(mesh);
  let punti = [];
  return {
    azzera() { punti = []; g.setDrawRange(0, 0); },
    segna(dt, x, y, z, v) {
      for (const p of punti) p.eta += dt;
      const ultimo = punti[1];
      // un salto (si entra o si esce da una città, cambiano le coordinate): si ricomincia
      if (ultimo && Math.hypot(x - ultimo.x, z - ultimo.z) > 60) punti = [];
      const forza = Math.min(1, v / 7);
      if (!punti[1] || Math.hypot(x - punti[1].x, z - punti[1].z) > Math.max(1.2, v * 0.12)) punti.unshift({ x, y, z, eta: 0, forza });
      else Object.assign(punti[0], { x, y, z, forza });
      while (punti.length > N || punti.length && punti.at(-1).eta > VITA) punti.pop();
      for (let i = 0; i < punti.length; i++) {
        const p = punti[i], a = punti[Math.max(0, i - 1)], b = punti[Math.min(punti.length - 1, i + 1)];
        const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, sx = -(b.z - a.z) / l, sz = (b.x - a.x) / l;
        const w = largo * (0.3 + p.eta * 0.35), alfa = 0.6 * p.forza * Math.max(0, 1 - p.eta / VITA);
        pos.set([p.x - sx * w, p.y, p.z - sz * w, p.x + sx * w, p.y, p.z + sz * w], i * 6);
        col.set([0.87, 0.93, 0.94, alfa, 0.87, 0.93, 0.94, alfa], i * 8);
      }
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
      g.setDrawRange(0, Math.max(0, punti.length - 1) * 6);
    },
  };
}

// ---- i modelli: prua verso +z, y = 0 è il pelo dell'acqua
const BIANCO = () => vernice('#eef0f1', { metalness: 0.1 });
const LEGNO = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 });

// uno scafo a punta: sezioni [z, mezza larghezza, y chiglia, y coperta]
const scafo = sezioni => guscio(sezioni.map(([z, w, y0, y1, n]) => [z, w, y0, y1, n ?? 3.4]), { giro: 36 });
// il bordo dello scafo, da poppa a prua, sui due lati
const bordo = (sezioni, r, su = 0) => [-1, 1].map(s => curva(sezioni.map(([z, w, , y1]) => [s * w * 0.96, y1 - 0.06 + su, z]), r, 8, 40));

function pilota(colori, tipo = 'no') {
  const o = omino(colori, { imbrago: false, casco: tipo });
  o.paracadute(false);
  return o;
}
const due = f => [-1, 1].map(f);

function motoscafo(root) {
  const p = new Pezzi(), bianco = BIANCO(), blu = vernice('#12335c'), teck = LEGNO('#9a6a3c'), nero = plastica('#14161a'), pelle = plastica('#c9b48c'), acciaio = cromo();
  const S = [[-2.6, 0.98, -0.2, 0.62], [-1.6, 1.08, -0.28, 0.62], [0, 1.1, -0.3, 0.66], [1.3, 0.92, -0.28, 0.72], [2.3, 0.5, -0.18, 0.78], [3, 0.04, 0.2, 0.82]];
  p.add(blu, scafo(S.map(([z, w, y0, y1]) => [z, w, y0, y1 - 0.3])));
  p.add(bianco, scafo(S.map(([z, w, , y1]) => [z, w * 1.02, y1 - 0.42, y1 - 0.04, 5])));
  p.add(teck, cassa(0, 0.585, -1.1, 1.7, 0.03, 2.5), cassa(0, 0.46, -2.72, 1.5, 0.06, 0.45));
  p.add(acciaio, ...bordo(S, 0.022), tra([-0.55, 0.72, 2], [0, 1.0, 2.75], 0.018), tra([0.55, 0.72, 2], [0, 1.0, 2.75], 0.018));
  // parabrezza, plancia e sedili
  p.add(vetro(), cassa(0, 0.95, 0.55, 1.5, 0.42, 0.03, -0.45), cassa(-0.82, 0.86, 0.35, 0.03, 0.28, 0.5, 0, -0.22), cassa(0.82, 0.86, 0.35, 0.03, 0.28, 0.5, 0, 0.22));
  p.add(acciaio, tra([-0.78, 1.14, 0.45], [0.78, 1.14, 0.45], 0.022));
  p.add(bianco, cassa(0, 0.72, 0.42, 1.6, 0.28, 0.3));
  for (const [x, z] of [[-0.42, -0.45], [0.42, -0.45]]) p.add(pelle, cassa(x, 0.72, z, 0.55, 0.14, 0.55), cassa(x, 0.99, z - 0.3, 0.55, 0.5, 0.12, -0.12));
  p.add(pelle, cassa(0, 0.72, -1.75, 1.55, 0.16, 0.5), cassa(0, 0.95, -2.05, 1.55, 0.4, 0.12, -0.15));
  // fuoribordo
  p.add(nero, palla(0, 0.82, -2.98, 0.26, 0.3, 0.34), cassa(0, 0.25, -2.95, 0.16, 0.95, 0.24), cassa(0, -0.25, -3, 0.05, 0.3, 0.45));
  p.add(acciaio, cassa(0, 0.72, -2.98, 0.54, 0.03, 0.68));
  p.add(fanale('#d8262c'), palla(-0.14, 0.84, 2.6, 0.03));
  p.add(fanale('#1fae4e'), palla(0.14, 0.84, 2.6, 0.03));
  p.in(root);
  const o = pilota({ tuta: '#27394d', fascia: '#27394d', scarpa: '#e8e4d8' });
  o.posa({ bacino: [0, 0, 0], busto: [-0.08, 0, 0], lati: due(s => ({ gomito: [s * 0.27, 0.22, 0.2], mano: [s * 0.14, 0.34, 0.46], ginocchio: [s * 0.13, 0.08, 0.4], piede: [s * 0.14, -0.32, 0.55] })) });
  o.root.position.set(-0.42, 0.84, -0.48);
  root.add(o.root);
}

function acquascooter(root) {
  const p = new Pezzi(), scuro = vernice('#1d222b'), rosso = vernice('#b7182a'), chiaro = vernice('#d9dde1'), nero = plastica('#111215');
  p.add(scuro, scafo([[-1.5, 0.52, -0.1, 0.3], [-0.6, 0.6, -0.18, 0.34], [0.4, 0.58, -0.18, 0.38], [1.2, 0.36, -0.08, 0.38], [1.7, 0.03, 0.12, 0.34]]));
  p.add(rosso, guscio([[-0.2, 0.3, 0.2, 0.6, 3], [0.35, 0.36, 0.22, 0.78, 2.6], [0.9, 0.26, 0.24, 0.62, 2.6], [1.45, 0.04, 0.26, 0.38, 2.6]], { giro: 28 }));
  p.add(chiaro, ...[-1, 1].map(s => curva([[s * 0.55, 0.22, -1.4], [s * 0.62, 0.26, -0.2], [s * 0.52, 0.3, 0.8], [s * 0.08, 0.36, 1.6]], 0.028)));
  p.add(nero, guscio([[-1.25, 0.16, 0.25, 0.54, 3], [-0.6, 0.19, 0.28, 0.66, 3], [0, 0.17, 0.3, 0.62, 3], [0.25, 0.1, 0.3, 0.7, 3]], { giro: 24 }));      // sella
  p.add(nero, tra([0, 0.7, 0.42], [0, 0.92, 0.3], 0.05), tra([-0.34, 0.92, 0.28], [0.34, 0.92, 0.28], 0.022), tra([-0.36, 0.92, 0.28], [-0.24, 0.92, 0.28], 0.032), tra([0.24, 0.92, 0.28], [0.36, 0.92, 0.28], 0.032));
  p.add(vetro('#20303c', 0.6), cassa(0, 0.86, 0.6, 0.34, 0.14, 0.02, -0.7));
  p.in(root);
  const o = pilota({ tuta: '#17222e', fascia: '#e0631f', casco: '#1d222b' });
  o.posa({ bacino: [0, 0, 0], busto: [0.38, 0, 0], testa: -0.3, lati: due(s => ({ gomito: [s * 0.32, 0.24, 0.33], mano: [s * 0.29, 0.21, 0.66], ginocchio: [s * 0.27, -0.04, 0.38], piede: [s * 0.33, -0.4, 0.3], punta: 0.1 })) });
  o.root.position.set(0, 0.72, -0.38);
  root.add(o.root);
}

function remi(root) {
  const p = new Pezzi(), fuori = LEGNO('#6e3f22'), dentro = LEGNO('#b4875a'), chiaro = LEGNO('#d2ad7c'), ferro = metallo('#4a4d52');
  const S = [[-2.2, 0.48, -0.08, 0.46], [-1.3, 0.68, -0.16, 0.42], [0, 0.75, -0.18, 0.4], [1.2, 0.6, -0.14, 0.44], [2.3, 0.03, 0.1, 0.55]];
  p.add(fuori, scafo(S.map(([z, w, y0, y1]) => [z, w, y0, y1 - 0.18])));
  // fasciame e interno a vista
  for (const s of [-1, 1]) {
    for (const [h, m] of [[-0.14, fuori], [-0.04, dentro]]) p.add(m, curva(S.map(([z, w, , y1]) => [s * w * 0.97, y1 + h, z]), 0.055, 8, 40));
  }
  p.add(chiaro, ...bordo(S, 0.035, 0.1));
  p.add(dentro, cassa(0, 0.19, -0.1, 1.25, 0.04, 3.2), cassa(0, 0.3, -2.14, 0.9, 0.34, 0.06));
  for (const [z, w] of [[-1.5, 1.2], [-0.15, 1.42], [1.15, 1.05]]) p.add(chiaro, cassa(0, 0.36, z, w, 0.05, 0.26));
  for (const s of [-1, 1]) p.add(ferro, tra([s * 0.73, 0.4, 0.2], [s * 0.78, 0.58, 0.2], 0.022));
  p.in(root);
  // chi rema guarda verso poppa
  const o = pilota({ tuta: '#8c3b2e', fascia: '#f0e6d2', scarpa: '#4a3524' });
  o.root.position.set(0, 0.45, -0.15);
  o.root.rotation.y = Math.PI;
  root.add(o.root);
  const assi = [-1, 1].map(s => {
    const g = new THREE.Group(), q = new Pezzi();
    g.position.set(s * 0.78, 0.56, 0.2);
    q.add(chiaro, tra([-s * 0.62, 0, 0], [s * 1.5, 0, 0], 0.025, 0.022), cassa(s * 1.72, 0, 0, 0.5, 0.025, 0.15));
    q.in(g);
    root.add(g);
    return g;
  });
  let ultimo = -1;
  const rema = (giro, va) => {
    const a = va ? giro * Math.PI * 2 : 0.6, k = Math.round(a * 20);
    if (k === ultimo) return;
    ultimo = k;
    const avanti = Math.sin(a) * 0.55, giu = Math.cos(a) > 0 ? -0.3 : -0.08;
    assi.forEach((g, i) => { const s = i ? 1 : -1; g.rotation.set(0, -s * avanti, s * giu); });
    const tira = Math.sin(a);                 // busto e braccia seguono i remi
    o.posa({ bacino: [0, 0, 0], busto: [0.12 + tira * 0.32, 0, 0], lati: due(s => ({
      gomito: [s * 0.34, 0.22, 0.18 + tira * 0.14], mano: [s * 0.18, 0.17, 0.4 + tira * 0.22], ginocchio: [s * 0.14, 0.14, 0.36], piede: [s * 0.14, -0.2, 0.72] })) });
  };
  rema(0, 0);
  return { remi: rema };
}

function battello(root) {
  const p = new Pezzi(), bianco = BIANCO(), blu = vernice('#173e6b'), rosso = vernice('#8d1f22'), ponte = LEGNO('#a9815a'), vetri = vetro('#41627c', 0.7), ferro = cromo('#cfd5da'), nero = plastica('#16181c'), salva = vernice('#d8601c');
  const S = [[-9.2, 2.3, -0.5, 1.5], [-6, 2.6, -0.7, 1.4], [0, 2.65, -0.7, 1.4], [5, 2.3, -0.65, 1.6], [8, 1.3, -0.4, 1.85], [10, 0.08, 0.6, 2.1]];
  p.add(rosso, scafo(S.map(([z, w, y0]) => [z, w * 0.96, y0, 0.25, 4])));
  p.add(blu, scafo(S.map(([z, w, , y1]) => [z, w, 0.1, y1 * 0.62, 5])));
  p.add(bianco, scafo(S.map(([z, w, , y1]) => [z, w * 1.01, y1 * 0.55, y1, 6])));
  p.add(ponte, cassa(0, 1.42, -1.5, 4.7, 0.06, 14));
  // il salone con le finestre, e sopra il ponte scoperto
  p.add(bianco, cassa(0, 2.5, -1.8, 4.2, 2.1, 9.6), cassa(0, 3.62, -2.4, 4.7, 0.14, 12.2));
  for (const s of [-1, 1]) for (let z = -5.9; z < 2.6; z += 1.2) p.add(vetri, cassa(s * 2.11, 2.7, z, 0.03, 0.9, 0.95));
  p.add(vetri, cassa(0, 2.7, 3.02, 3.4, 0.9, 0.03));
  p.add(nero, cassa(0, 2.35, -6.62, 1, 1.8, 0.03));
  // timoneria a prua del ponte alto
  p.add(bianco, cassa(0, 4.12, 2.3, 2.5, 0.85, 2.2), cassa(0, 5.6, 2.25, 2.8, 0.14, 2.6));
  p.add(vetri, cassa(0, 5.05, 3.42, 2.3, 0.9, 0.03, 0.08), cassa(-1.25, 5.05, 2.3, 0.03, 0.9, 1.9), cassa(1.25, 5.05, 2.3, 0.03, 0.9, 1.9));
  for (const [x, z] of [[-1.22, 3.38], [1.22, 3.38], [-1.22, 1.22], [1.22, 1.22], [0, 3.42]]) p.add(bianco, cassa(x, 5.05, z, 0.1, 1, 0.1));
  p.add(ferro, tra([0, 5.65, 1.6], [0, 7.6, 1.3], 0.05), tra([-0.6, 6.9, 1.4], [0.6, 6.9, 1.4], 0.025));
  p.add(fanale('#f4f1e4', 0.8), palla(0, 7.65, 1.3, 0.09));
  p.add(fanale('#d8262c'), cassa(-1.42, 5.7, 3.2, 0.12, 0.14, 0.22));
  p.add(fanale('#1fae4e'), cassa(1.42, 5.7, 3.2, 0.12, 0.14, 0.22));
  p.add(nero, cassa(0, 4.45, -3.4, 0.9, 1.5, 1.3), cassa(0, 5.28, -3.4, 1, 0.18, 1.4));          // fumaiolo
  p.add(blu, cassa(0, 4.75, -3.4, 0.93, 0.35, 1.33));
  // panche e ringhiere
  for (let z = -7.6; z < -4.4; z += 1.05) for (const x of [-1.2, 1.2]) p.add(ponte, cassa(x, 4.05, z, 1.6, 0.09, 0.45), cassa(x, 4.38, z - 0.24, 1.6, 0.5, 0.07));
  const ringhiera = (punti, y) => {
    for (let i = 0; i + 1 < punti.length; i++) {
      const [ax, az] = punti[i], [bx, bz] = punti[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 1.4));
      p.add(ferro, tra([ax, y + 1, az], [bx, y + 1, bz], 0.035), tra([ax, y + 0.55, az], [bx, y + 0.55, bz], 0.018));
      for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; p.add(ferro, tra([x, y, z], [x, y + 1, z], 0.025)); }
    }
  };
  ringhiera([[-2.3, 3.4], [-2.3, -8.45], [2.3, -8.45], [2.3, 3.4]], 3.69);
  ringhiera([[-2.45, -8.9], [-2.55, -2], [-2.55, 3], [-2.2, 5.6], [-1.25, 8], [-0.05, 9.8], [1.25, 8], [2.2, 5.6], [2.55, 3], [2.55, -2], [2.45, -8.9], [-2.45, -8.9]], 1.45);
  for (const s of [-1, 1]) for (const z of [-7.5, -1.8, 3.8]) p.add(salva, new THREE.TorusGeometry(0.34, 0.085, 8, 20).rotateY(Math.PI / 2).translate(s * 2.6, 2.0, z));
  for (const s of [-1, 1]) for (const z of [-6, -2, 2]) p.add(nero, palla(s * 2.72, 0.65, z, 0.16, 0.34, 0.16));          // parabordi
  p.in(root);
  const o = pilota({ tuta: '#202c44', fascia: '#e8e8e8', scarpa: '#111214' });
  o.posa({ bacino: [0, 0, 0], busto: [0, 0, 0], lati: due(s => ({ gomito: [s * 0.3, 0.2, 0.16], mano: [s * 0.17, 0.24, 0.42], ginocchio: [s * 0.11, -0.44, 0.02], piede: [s * 0.12, -0.9, 0] })) });
  o.root.position.set(0, 4.62, 2.2);
  root.add(o.root);
}
const MODELLI = { motoscafo, acquascooter, remi, battello };

// ---- dal posto di guida (coordinate dell'occhio: x a destra, y in alto, z negativo in avanti)
function posto(disegna, volante) {
  const root = new THREE.Group(), p = new Pezzi();
  disegna(p);
  p.in(root);
  let wheel = null;
  if (volante) {
    wheel = new THREE.Group();
    wheel.position.set(...volante.dove);
    const q = new Pezzi(), r = volante.r, nero = plastica('#17191d');
    q.add(nero, new THREE.TorusGeometry(r, r * 0.11, 8, 32));
    for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 - Math.PI / 2; q.add(cromo(), tra([0, 0, 0], [Math.cos(a) * r, Math.sin(a) * r, 0], r * 0.06)); }
    q.in(wheel);
    root.add(wheel);
  }
  root.visible = false;
  return { root, wheel };
}
const POSTI = {
  motoscafo: () => posto(p => {
    const bianco = BIANCO(), acciaio = cromo(), nero = plastica('#17191d');
    p.add(bianco, guscio([[-4.6, 0.03, -0.82, -0.72, 3], [-3.6, 0.5, -0.95, -0.76, 4], [-2.4, 0.92, -1.05, -0.8, 5], [-1.5, 1.02, -1.05, -0.82, 5]], { giro: 36 }));
    p.add(acciaio, ...[-1, 1].map(s => curva([[s * 1.0, -0.8, -1.5], [s * 0.9, -0.78, -2.5], [s * 0.5, -0.73, -3.6], [0, -0.68, -4.55]], 0.016)));
    p.add(nero, cassa(0, -0.82, -1.25, 2.1, 0.22, 0.35));
    p.add(acciaio, tra([-1.0, -0.2, -1.35], [1.0, -0.2, -1.35], 0.018), tra([-1.0, -0.2, -1.35], [-1.12, -0.78, -1.45], 0.018), tra([1.0, -0.2, -1.35], [1.12, -0.78, -1.45], 0.018));
    p.add(vetro('#a9c6da', 0.1), cassa(0, -0.45, -1.4, 2.0, 0.48, 0.008, -0.2));
    p.add(fanale('#2b6f9e', 0.9), cassa(0.05, -0.7, -1.075, 0.2, 0.07, 0.006));
  }, { dove: [-0.3, -0.66, -0.9], r: 0.17 }),
  acquascooter: () => posto(p => {
    const rosso = vernice('#b7182a'), nero = plastica('#111215');
    p.add(rosso, guscio([[-2.1, 0.03, -1.1, -1.02, 3], [-1.6, 0.2, -1.2, -0.92, 3], [-1.1, 0.23, -1.2, -0.86, 3], [-0.85, 0.13, -1.2, -0.9, 3]], { giro: 28 }));
    p.add(nero, tra([0, -0.95, -0.85], [0, -0.68, -0.7], 0.05));
    p.add(nero, tra([0, -0.68, -0.7], [0, -0.55, -0.6], 0.045), tra([-0.34, -0.54, -0.58], [0.34, -0.54, -0.58], 0.02), tra([-0.38, -0.54, -0.58], [-0.24, -0.54, -0.58], 0.033), tra([0.24, -0.54, -0.58], [0.38, -0.54, -0.58], 0.033));
    p.add(plastica('#2a2d33'), cassa(0, -0.56, -0.62, 0.14, 0.05, 0.08, 0.5));
    for (const s of [-1, 1]) p.add(plastica('#c99371'), palla(s * 0.31, -0.53, -0.57, 0.045, 0.04, 0.05)), p.add(plastica('#17222e'), tra([s * 0.31, -0.55, -0.55], [s * 0.42, -0.85, -0.1], 0.038, 0.055));
  }),
  remi: () => posto(p => {
    const legno = LEGNO('#d2ad7c'), fuori = LEGNO('#8a5530');
    for (const s of [-1, 1]) p.add(legno, curva([[s * 0.75, -0.78, -0.2], [s * 0.66, -0.76, -1.4], [s * 0.4, -0.7, -2.3], [0, -0.64, -2.9]], 0.04)),
      p.add(fuori, curva([[s * 0.72, -0.9, -0.2], [s * 0.62, -0.88, -1.4], [s * 0.36, -0.82, -2.3], [0, -0.76, -2.85]], 0.07));
    p.add(legno, cassa(0, -0.86, -1.5, 1.15, 0.05, 0.24));
    p.add(fuori, cassa(0, -1.1, -1.2, 1.1, 0.04, 2.4));
  }),
  battello: () => posto(p => {
    const banco = LEGNO('#6d4a2e'), telaio = plastica('#dfe3e6'), nero = plastica('#14161a'), ottone = cromo('#c9a45a', 0.3);
    p.add(banco, cassa(0, -0.72, -1.05, 2.4, 0.3, 0.42));
    p.add(nero, cassa(-0.55, -0.55, -1.0, 0.3, 0.05, 0.2, 0.5), cassa(0.55, -0.55, -1.0, 0.22, 0.04, 0.16, 0.5));
    p.add(fanale('#2b6f9e', 0.9), cassa(-0.55, -0.52, -0.98, 0.24, 0.012, 0.15, 0.5));
    p.add(ottone, tra([0.55, -0.55, -0.98], [0.58, -0.36, -0.9], 0.016), palla(0.58, -0.35, -0.89, 0.035));
    for (const x of [-1.25, 0, 1.25]) p.add(telaio, tra([x, -0.62, -1.3], [x * 0.96, 0.66, -1.22], x ? 0.05 : 0.025));
    p.add(telaio, tra([-1.3, 0.66, -1.22], [1.3, 0.66, -1.22], 0.07), tra([-1.3, -0.6, -1.3], [1.3, -0.6, -1.3], 0.045));
  }, { dove: [0, -0.56, -0.82], r: 0.24 }),
};
