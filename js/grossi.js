// I due mezzi grandi: la corriera e il treno. La corriera gira dove ci sta (è lunga 11 m);
// il treno segue i binari veri, prende gli scambi con lo sterzo e si ferma dove finiscono.
import * as THREE from '../vendor/three.module.min.js';
import { Ride } from './mezzi.js';
import { segmentDistance } from './data.js';
import { VELOCITA } from './velocita.js';

const liscio = (color, shininess = 50) => new THREE.MeshPhongMaterial({ color, shininess, specular: '#555555' });
function scatola(parent, material, x, y, z, w, h, d) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
function ruota(parent, x, y, z, r, material, largo = 0.3) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, largo, 18), material);
  t.rotation.z = Math.PI / 2;
  const c = new THREE.Mesh(new THREE.BoxGeometry(largo + 0.03, r * 0.9, r * 0.3), liscio('#9aa1a8', 90));
  g.add(t, c);
  parent.add(g);
  return g;
}
function scritta(testo, w, h, fondo, colore) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = Math.round(512 * h / w);
  const x = c.getContext('2d');
  x.fillStyle = fondo; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = colore; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `bold ${Math.round(c.height * 0.7)}px sans-serif`;
  x.fillText(testo, c.width / 2, c.height / 2, c.width - 16);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}
// un cruscotto semplice, in coordinate dell’occhio
function plancia(colore) {
  const root = new THREE.Group(), m = liscio(colore, 20);
  scatola(root, m, 0, -0.6, -0.9, 2.4, 0.22, 0.3);
  for (const x of [-1.15, 1.15]) scatola(root, m, x, 0.05, -0.95, 0.07, 1.25, 0.05);
  scatola(root, m, 0, 0.66, -0.95, 2.4, 0.09, 0.05);
  root.visible = false;
  return root;
}

export class Corriera extends Ride {
  constructor(city, scene) {
    super(city, scene);
    Object.assign(this, { eye: 2.5, muso: 4.9, chase: { dist: 19, height: 6 }, drives: true, dietro: true });
    const root = this.model.root;
    const blu = liscio('#1456a0'), bianco = liscio('#eef0f2'), vetro = liscio('#20354a', 180), nero = liscio('#17181b', 10);
    scatola(root, blu, 0, 1.15, 0, 2.5, 1.2, 11);
    scatola(root, vetro, 0, 2.3, 0.05, 2.46, 1.1, 10.95);
    scatola(root, bianco, 0, 3.02, -0.1, 2.52, 0.36, 10.8);
    scatola(root, bianco, 0, 3.3, -1.5, 1.8, 0.2, 3.5);                  // il condizionatore
    for (let z = -5.45; z <= 5.5; z += 1.82) for (const x of [-1.24, 1.24]) scatola(root, bianco, x, 2.3, z, 0.06, 1.1, 0.14);
    scatola(root, bianco, 0, 1.45, 0, 2.53, 0.14, 11.02);
    for (const z of [4, 0.2]) scatola(root, vetro, -1.26, 1.45, z, 0.04, 2.1, 1.1);     // le porte, a destra
    for (const x of [-0.85, 0.85]) {
      scatola(root, new THREE.MeshBasicMaterial({ color: '#fff1c4' }), x, 0.85, 5.52, 0.4, 0.22, 0.04);
      scatola(root, new THREE.MeshBasicMaterial({ color: '#c4201a' }), x, 0.85, -5.52, 0.3, 0.3, 0.04);
      scatola(root, nero, x * 1.6, 2.35, 5.65, 0.14, 0.45, 0.1);
    }
    for (const [z, verso] of [[5.53, 0], [-5.53, Math.PI]]) {
      const s = scritta('CORRIERA  ·  XPLORE', 2, 0.32, '#101214', '#ffb12b');
      s.position.set(0, 3.0, z); s.rotation.y = verso; root.add(s);
    }
    this.wheels = [];
    for (const x of [-1.1, 1.1]) for (const z of [3.7, -3.1]) this.wheels.push(ruota(root, x, 0.52, z, 0.52, nero, 0.34));
    this.cabin = plancia('#2c3440');
    this.volante = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.025, 8, 32), liscio('#111214'));
    this.volante.position.set(0, -0.52, -0.62);
    this.volante.rotation.x = -1.0;
    this.cabin.add(this.volante);
  }

  place(x, z, heading) {
    Object.assign(this, { x, z, heading, speed: 0, steer: 0 });
    this.sync(0);
  }

  update(dt, input) {
    const passi = Math.min(8, Math.max(1, Math.ceil(Math.abs(this.speed) * dt / 0.6)));
    for (let i = 0; i < passi; i++) this.passo(dt / passi, input);
  }

  passo(dt, input) {
    const city = this.city, v = this.speed, fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const slope = (city.height(this.x + fx * 4, this.z + fz * 4) - city.height(this.x - fx * 4, this.z - fz * 4)) / 8;
    const top = VELOCITA.corriera[input.slow ? 'piano' : 'vera'][input.sprint ? 1 : 0];
    let next;
    if (input.pedal) next = v < 0 ? Math.min(0, v + 6 * dt) : v > top ? Math.max(top, v - 3 * dt) : Math.min(top, v + 1.8 * (1 - v / (top * 1.15)) * dt);
    else if (input.brake) next = v > 0.1 ? Math.max(0, v - 6 * dt) : Math.max(-3, v - 1.5 * dt);
    else next = Math.abs(v) < 0.3 ? 0 : v - Math.sign(v) * (0.45 + 0.0006 * v * v) * dt;
    this.speed = next;
    this.steer += (input.steer - this.steer) * Math.min(1, dt * 5);
    const yaw = this.steer * Math.min(0.75, 5.5 / Math.max(Math.abs(next), 0.1)) * Math.min(1, Math.abs(next) / 2.5) * Math.sign(next);
    const prima = this.heading, px = this.x, pz = this.z;
    this.heading -= yaw * dt;
    // si gira attorno alle ruote di dietro: il muso allarga, la coda taglia poco
    this.x += Math.sin(this.heading) * next * dt + (Math.sin(this.heading) - Math.sin(prima)) * 3;
    this.z += Math.cos(this.heading) * next * dt + (Math.cos(this.heading) - Math.cos(prima)) * 3;
    this.collide();
    this.distance += Math.hypot(this.x - px, this.z - pz);
    for (const w of this.wheels) w.rotation.x += next * dt / 0.52;
    this.volante.rotation.z = -this.steer * 2.2;
    this.sync(slope);
  }

  // cinque cerchi lungo la fiancata: dove non ci stanno, la corriera non passa
  collide() {
    const R = 1.2, city = this.city;
    for (let pass = 0; pass < 2; pass++)
      for (const capo of [4.3, 2.15, 0, -2.15, -4.3]) {
        const cx = this.x + Math.sin(this.heading) * capo, cz = this.z + Math.cos(this.heading) * capo;
        for (const w of city.walls.near(cx, cz, R)) {
          const q = segmentDistance(cx, cz, ...w);
          if (q.d >= R || q.d < 1e-4 || city.inOpening(w, q.x, q.z)) continue;
          const k = (R - q.d) / q.d;
          this.x += (cx - q.x) * k;
          this.z += (cz - q.z) * k;
          this.speed *= 0.97;
        }
      }
  }

  sync(slope) {
    this.object.position.set(this.x, this.city.height(this.x, this.z), this.z);
    this.object.rotation.set(-Math.atan(Math.max(-0.2, Math.min(0.2, slope))), this.heading, 0, 'YXZ');
  }
}

// ---- il treno

// I binari diventano una rete di nodi (i vertici delle linee); le punte che toccano
// un’altra linea ci si attaccano.
function rete(rails) {
  let usati = rails.filter(r => !(r.flags & 4));
  if (!usati.length) usati = rails;
  const nodi = [], indice = new Map();
  const nodo = (x, z) => {
    const k = `${Math.round(x)},${Math.round(z)}`;
    let n = indice.get(k);
    if (n === undefined) { indice.set(k, n = nodi.length); nodi.push({ x, z, vicini: new Set() }); }
    return n;
  };
  const unisci = (a, b) => { if (a !== b) { nodi[a].vicini.add(b); nodi[b].vicini.add(a); } };
  const punte = [];
  for (const r of usati) {
    let prima;
    for (let i = 0; i < r.pts.length; i += 2) {
      const n = nodo(r.pts[i], r.pts[i + 1]);
      if (prima !== undefined) unisci(prima, n);
      prima = n;
    }
    punte.push(nodo(r.pts[0], r.pts[1]), prima);
  }
  for (const p of punte) {
    if (nodi[p].vicini.size !== 1) continue;
    const mio = [...nodi[p].vicini][0];
    let meglio, d = 6;
    nodi.forEach((n, i) => {
      if (i === p || i === mio || nodi[p].vicini.has(i)) return;
      const q = Math.hypot(n.x - nodi[p].x, n.z - nodi[p].z);
      if (q < d) { d = q; meglio = i; }
    });
    if (meglio !== undefined) unisci(p, meglio);
  }
  return nodi;
}

const CARRI = [15, 19, 19], STACCO = 0.9, LUNGO = CARRI.reduce((a, b) => a + b + STACCO, 0);

function carrozza(lunga, locomotiva) {
  const g = new THREE.Group(), h = lunga / 2;
  const rosso = liscio('#b8242c'), bianco = liscio('#eceef0'), vetro = liscio('#1f3346', 180), nero = liscio('#1b1c1f', 10), grigio = liscio('#6d737a');
  scatola(g, nero, 0, 1.05, 0, 2.7, 0.3, lunga - 0.3);
  scatola(g, locomotiva ? rosso : bianco, 0, 1.9, 0, 2.9, 1.4, lunga);
  scatola(g, vetro, 0, 3.05, 0, 2.86, 0.9, lunga - (locomotiva ? 1.2 : 0.6));
  scatola(g, locomotiva ? rosso : bianco, 0, 3.75, 0, 2.9, 0.5, lunga);
  scatola(g, grigio, 0, 4.12, 0, 2.1, 0.24, lunga - 3);
  if (!locomotiva) scatola(g, rosso, 0, 1.75, 0, 2.94, 0.3, lunga + 0.02);
  for (let z = -h + 0.1; z <= h; z += (lunga - 0.2) / 8) for (const x of [-1.44, 1.44]) scatola(g, locomotiva ? rosso : bianco, x, 3.05, z, 0.05, 0.9, 0.3);
  for (const x of [-0.75, 0.75]) for (const z of [-h + 2.2, -h + 3.8, h - 3.8, h - 2.2]) ruota(g, x, 0.46, z, 0.46, nero, 0.14);
  if (locomotiva) {
    for (const x of [-0.9, 0.9]) scatola(g, new THREE.MeshBasicMaterial({ color: '#fff1c4' }), x, 1.7, h + 0.03, 0.35, 0.25, 0.04);
    const s = scritta('XPLORE', 1.8, 0.4, '#b8242c', '#ffffff');
    s.position.set(0, 2.15, h + 0.04); g.add(s);
    for (const lato of [-1, 1]) {
      const f = scritta('XPLORE', 5, 0.8, '#b8242c', '#ffffff');
      f.position.set(lato * 1.47, 1.95, 0); f.rotation.y = lato * Math.PI / 2; g.add(f);
    }
    // il pantografo
    for (const s2 of [-1, 1]) scatola(g, nero, 0, 4.6, s2 * 0.35, 0.06, 0.95, 0.06).rotation.x = -s2 * 0.7;
    scatola(g, nero, 0, 5.02, 0, 1.6, 0.05, 0.08);
  }
  return g;
}

export class Treno extends Ride {
  constructor(city, scene) {
    super(city, scene);
    Object.assign(this, { eye: 3.3, muso: 0.3, chase: { dist: 70, height: 16 }, lontana: true, drives: true, dietro: true, message: null });
    this.carri = CARRI.map((l, i) => carrozza(l, i === 0));
    this.model.root.add(...this.carri);
    this.cabin = plancia('#39404a');
    this.binari = city.rails.length > 0;
  }

  // si mette sul binario più vicino
  place(x, z, heading) {
    this.speed = 0;
    this.steer = 0;
    if (!this.binari) {
      Object.assign(this, { x, z, heading, via: null, message: 'Qui non ci sono binari: il treno si guida dove passa la ferrovia' });
      this.object.position.set(x, this.city.height(x, z), z);
      this.object.rotation.set(0, heading, 0);
      this.carri.forEach(c => c.visible = false);
      return;
    }
    this.nodi ||= rete(this.city.rails);
    let meglio, d = Infinity;
    this.nodi.forEach((n, i) => {
      const q = Math.hypot(n.x - x, n.z - z);
      for (const j of n.vicini) {
        const m = this.nodi[j], quanto = segmentDistance(x, z, n.x, n.z, m.x, m.z).d + q * 1e-3;
        if (quanto < d) { d = quanto; meglio = [i, j]; }
      }
    });
    let [a, b] = meglio;
    const verso = (i, j) => (this.nodi[j].x - this.nodi[i].x) * Math.sin(heading) + (this.nodi[j].z - this.nodi[i].z) * Math.cos(heading);
    if (verso(a, b) < 0) [a, b] = [b, a];
    // prima si stende il convoglio all’indietro, poi si gira la lista: la testa è in fondo
    this.via = [b, a];
    this.lunghezze();
    while (this.fine < LUNGO + 1 && this.allunga(0)) { /* ancora */ }
    this.gira();
    this.s = this.fine;
    // se davanti il binario finisce subito, si parte dall’altra parte
    const lunga = this.via.length;
    while (this.fine < this.s + 250 && this.allunga(0)) { /* ancora */ }
    const corto = this.fine < this.s + 250;
    const davanti = this.fine - this.s;
    this.via.length = this.lun.length = lunga;
    this.fine = this.lun[lunga - 1];
    if (corto && davanti < 120) this.inverti();
    this.message = null;
    this.sync();
    if (d > 60) this.message = 'Il treno parte dal binario più vicino';
  }

  lunghezze() {
    this.lun = [0];
    for (let i = 1; i < this.via.length; i++) this.lun.push(this.lun[i - 1] + this.dist(this.via[i - 1], this.via[i]));
    this.fine = this.lun[this.lun.length - 1];
  }
  dist(a, b) { return Math.hypot(this.nodi[b].x - this.nodi[a].x, this.nodi[b].z - this.nodi[a].z); }

  // aggiunge il tratto di binario che continua: dritto, o dalla parte dello sterzo
  allunga(sterzo) {
    const n = this.via.length, a = this.via[n - 2], b = this.via[n - 1], A = this.nodi[a], B = this.nodi[b];
    const h = Math.atan2(B.x - A.x, B.z - A.z);
    let scelte = [...B.vicini].filter(c => c !== a).map(c => {
      const C = this.nodi[c], d = Math.atan2(C.x - B.x, C.z - B.z) - h;
      return { c, d: Math.atan2(Math.sin(d), Math.cos(d)) };
    }).filter(o => Math.abs(o.d) < 1.2);
    if (!scelte.length) return false;
    scelte.sort((p, q) => Math.abs(p.d) - Math.abs(q.d));
    // sterzo a destra (positivo) = angolo che diminuisce
    if (Math.abs(sterzo) > 0.4) scelte.sort((p, q) => sterzo > 0 ? p.d - q.d : q.d - p.d);
    this.via.push(scelte[0].c);
    this.lun.push(this.fine += this.dist(b, scelte[0].c));
    return true;
  }

  // la coda diventa la testa
  gira() {
    this.via.reverse();
    this.lunghezze();
  }

  punto(s) {
    const L = this.lun;
    let i = L.length - 2;
    while (i > 0 && L[i] > s) i--;
    const A = this.nodi[this.via[i]], B = this.nodi[this.via[i + 1]], t = (s - L[i]) / (L[i + 1] - L[i] || 1);
    return [A.x + (B.x - A.x) * t, A.z + (B.z - A.z) * t];
  }

  update(dt, input) {
    if (!this.via) return;
    const [avanti, sprint] = VELOCITA.treno[input.slow ? 'piano' : 'vera'];
    let v = this.speed;                                          // sempre positiva: per tornare si cambia testa
    if (input.pedal) { const top = input.sprint ? sprint : avanti; v = v > top ? Math.max(top, v - 2 * dt) : Math.min(top, v + (input.sprint ? 2.6 : 1.8) * dt); }
    else if (input.brake) v = Math.max(0, v - 4 * dt);
    else v = Math.max(0, v - (0.15 + v * 0.004) * dt);
    // da fermi, un altro colpo di freno gira il treno
    if (v === 0 && input.brake && !this.premuto && this.fermo) this.inverti();
    this.premuto = !!input.brake;
    if (!input.brake) this.fermo = v === 0;
    this.steer = input.steer;
    let s = this.s + v * dt;
    while (s > this.fine) if (!this.allunga(input.steer)) { s = this.fine; if (v > 1) this.message = 'Fine del binario: premi FRENO per tornare indietro'; v = 0; break; }
    this.distance += s - this.s;
    this.s = s;
    this.speed = v;
    // via i tratti ormai lontani dietro la coda
    while (this.via.length > 3 && this.lun[1] < this.s - LUNGO - 30) {
      this.via.shift();
      const via = this.lun[1];
      this.lun.shift();
      this.lun = this.lun.map(l => l - via);
      this.s -= via;
      this.fine -= via;
    }
    this.sync();
  }

  inverti() {
    const coda = Math.max(0, this.s - LUNGO);
    const prima = this.fine;
    this.gira();
    this.s = prima - coda;
    // se il treno non ci sta tutto sul binario che conosciamo, la testa va avanti finché può
    while (this.s > this.fine && this.allunga(0)) { /* ancora */ }
    this.s = Math.min(this.s, this.fine);
    this.fermo = false;
    this.message = 'Treno invertito';
  }

  sync() {
    const q = (x, z) => this.city.height(x, z) + 0.05;
    const [x, z] = this.punto(this.s), [dx, dz] = this.punto(this.s - 6);
    Object.assign(this, { x, z, heading: Math.atan2(x - dx, z - dz) });
    const y = q(x, z);
    this.object.position.set(x, y, z);
    this.object.rotation.set(0, this.heading, 0);
    const c = Math.cos(this.heading), sn = Math.sin(this.heading);
    let da = 0;
    this.carri.forEach((g, i) => {
      // ogni carrozza poggia su due punti del binario
      const [ax, az] = this.punto(this.s - da - 2.5), [bx, bz] = this.punto(this.s - da - CARRI[i] + 2.5);
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, ya = q(ax, az), yb = q(bx, bz);
      g.position.set((mx - x) * c - (mz - z) * sn, (ya + yb) / 2 - y, (mx - x) * sn + (mz - z) * c);
      g.rotation.set(-Math.atan2(ya - yb, CARRI[i] - 5), Math.atan2(ax - bx, az - bz) - this.heading, 0, 'YXZ');
      g.visible = true;
      da += CARRI[i] + STACCO;
    });
  }
}
