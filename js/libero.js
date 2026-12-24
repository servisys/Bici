// Il volo senza motore: deltaplano, parapendio e lancio col paracadute. Si guida a cloche
// (su si scende, giù si sale); le correnti calde, segnate da fiocchi che salgono, tengono su.
import * as THREE from '../vendor/three.module.min.js';
import { Ride, roofs } from './mezzi.js';

const G = 9.81, ZERO = new THREE.Vector3();
const TIPI = {
  // trim: velocità a leva ferma; scende: m/s persi in volo tranquillo; quota: da dove si parte
  deltaplano: { trim: 13, lento: 8.5, veloce: 27, scende: 1.1, piega: 0.75, quota: 420, chase: { dist: 13, height: 3.5 } },
  parapendio: { trim: 10, lento: 6.5, veloce: 16, scende: 1.15, piega: 0.55, quota: 380, chase: { dist: 17, height: 4 } },
  paracadute: { trim: 8, lento: 3.5, veloce: 13, scende: 4.8, piega: 0.5, quota: 1400, chase: { dist: 11, height: 6 } },
};

const stoffa = color => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
function pezzo(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
const Y = new THREE.Vector3(0, 1, 0);
function asta(parent, material, a, b, r = 0.025) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length();
  const m = pezzo(parent, new THREE.CylinderGeometry(r, r, l, 6), material);
  m.position.copy(A).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(Y, d.normalize());
  return m;
}
function telo(parent, material, tri) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(2), 3));
  g.computeVertexNormals();
  return pezzo(parent, g, material);
}
function pilota(parent, y, sdraiato) {
  const p = new THREE.Group(), tuta = stoffa('#1d2b45'), casco = stoffa('#e8e8e8');
  p.position.y = y;
  parent.add(p);
  if (sdraiato) {                                     // a pancia in giù nell’imbrago
    asta(p, tuta, [0, 0, -0.55], [0, 0.05, 0.4], 0.2);
    for (const s of [-1, 1]) { asta(p, tuta, [s * 0.1, 0, -0.5], [s * 0.14, -0.02, -1.35], 0.09); asta(p, tuta, [s * 0.2, 0, 0.3], [s * 0.5, -0.45, 0.75], 0.06); }
    pezzo(p, new THREE.SphereGeometry(0.17, 12, 10), casco, 0, 0.12, 0.62);
  } else {                                            // seduto, con le gambe avanti
    asta(p, tuta, [0, 0, 0], [0, 0.6, -0.12], 0.2);
    for (const s of [-1, 1]) {
      asta(p, tuta, [s * 0.12, 0, 0], [s * 0.14, 0.05, 0.55], 0.09);
      asta(p, tuta, [s * 0.14, 0.05, 0.55], [s * 0.14, -0.4, 0.8], 0.08);
      asta(p, tuta, [s * 0.22, 0.5, -0.1], [s * 0.34, 0.85, 0.08], 0.055);
    }
    pezzo(p, new THREE.SphereGeometry(0.18, 12, 10), casco, 0, 0.87, -0.14);
  }
  return p;
}
// una vela a spicchi colorati, ad arco: parapendio e paracadute
function vela(parent, larga, corda, freccia, y, spicchi, colori) {
  const punto = (u, v) => {                           // u da -1 a 1 (apertura), v da 0 (bordo d’attacco) a 1
    const c = corda * (1 - 0.45 * u * u);
    return [u * larga / 2, y - freccia * u * u + Math.sin(v * Math.PI) * 0.28, c * (0.5 - v)];
  };
  for (let i = 0; i < spicchi; i++) {
    const a = -1 + i * 2 / spicchi, b = a + 2 / spicchi, tri = [];
    for (let k = 0; k < 6; k++) {
      const v = k / 6, w = v + 1 / 6;
      tri.push([punto(a, v), punto(b, v), punto(b, w)], [punto(a, v), punto(b, w), punto(a, w)]);
    }
    telo(parent, stoffa(colori[i % colori.length]), tri);
  }
  const filo = stoffa('#dfe3e6');
  for (let i = 0; i <= 8; i++) {
    const u = -0.95 + i * 1.9 / 8;
    for (const v of [0.2, 0.7]) asta(parent, filo, punto(u, v), [u < 0 ? -0.2 : 0.2, 0.55, 0], 0.008);
  }
}
function modello(tipo) {
  const root = new THREE.Group(), tubo = stoffa('#b9c0c6');
  if (tipo === 'deltaplano') {
    const muso = [0, 2.1, 1.5], coda = [0, 1.95, -0.9];
    for (const s of [-1, 1]) {
      const punta = [s * 5, 1.85, -1.1];
      telo(root, stoffa('#e8432e'), [[muso, punta, [s * 2, 2.02, -0.55]]]);
      telo(root, stoffa('#f4c430'), [[muso, [s * 2, 2.02, -0.55], coda]]);
      asta(root, tubo, muso, punta, 0.035);
      asta(root, tubo, [0, 1.9, 0.35], [s * 0.7, 0.55, 0.7], 0.025);    // il trapezio
    }
    asta(root, tubo, [-0.7, 0.55, 0.7], [0.7, 0.55, 0.7], 0.025);
    asta(root, tubo, muso, coda, 0.035);
    asta(root, stoffa('#dfe3e6'), [0, 1.95, 0], [0, 0.95, 0], 0.01);
    pilota(root, 0.85, true);
  } else {
    pilota(root, 0.5, false);
    if (tipo === 'parapendio') vela(root, 11, 2.7, 2.2, 7.4, 14, ['#1456a0', '#1456a0', '#eef0f2', '#ffb12b']);
    else vela(root, 6.5, 2.6, 0.7, 4.6, 9, ['#c8102e', '#eef0f2', '#139a4a']);
  }
  return root;
}
// quello che si vede dal pilota (coordinate dell’occhio)
function presa(tipo) {
  const root = new THREE.Group(), tubo = stoffa('#b9c0c6'), guanto = stoffa('#1c1d20');
  for (const s of [-1, 1]) {
    if (tipo === 'deltaplano') {
      asta(root, tubo, [s * 0.55, -0.42, -0.8], [s * 0.08, 0.75, -1.1], 0.014);
      pezzo(root, new THREE.SphereGeometry(0.045, 8, 6), guanto, s * 0.3, -0.42, -0.8);
    } else {
      asta(root, stoffa('#dfe3e6'), [s * 0.34, -0.25, -0.6], [s * 0.9, 0.9, -1.1], 0.004);
      pezzo(root, new THREE.SphereGeometry(0.045, 8, 6), guanto, s * 0.34, -0.25, -0.6);
    }
  }
  if (tipo === 'deltaplano') asta(root, tubo, [-0.55, -0.42, -0.8], [0.55, -0.42, -0.8], 0.016);
  root.visible = false;
  root.aggiorna = () => {};                            // niente cruscotto: c’è il variometro a schermo
  return root;
}

// ---- le correnti calde: una per riquadro di 600 m, sempre negli stessi posti
const MAGLIA = 600, RAGGIO = 110;
const sorte = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
function correnti(x, z, giro) {
  const out = [], a = Math.floor(x / MAGLIA), b = Math.floor(z / MAGLIA);
  for (let i = a - giro; i <= a + giro; i++) for (let j = b - giro; j <= b + giro; j++)
    if (sorte(i, j, 1) < 0.7) out.push({ x: (i + 0.2 + 0.6 * sorte(i, j, 2)) * MAGLIA, z: (j + 0.2 + 0.6 * sorte(i, j, 3)) * MAGLIA, forza: 2.5 + 2.5 * sorte(i, j, 4) });
  return out;
}

export class Libero extends Ride {
  constructor(city, scene, tipo) {
    super(city, scene);
    const T = TIPI[tipo];
    Object.assign(this, { tipo, eye: tipo === 'deltaplano' ? 1.1 : 1.5, chase: { ...T.chase }, flies: true, yoke: true, veleggia: true, vy: 0, warn: '', message: null, fase: 'volo' });
    this.surface = roofs(city);
    this.model.root.add(modello(tipo));
    this.cabin = presa(tipo);
    if (tipo === 'paracadute') {
      this.aperta = this.model.root.children[0];
      // in caduta libera: braccia e gambe larghe, pancia a terra
      this.caduta = new THREE.Group();
      this.model.root.add(this.caduta);
      const tuta = stoffa('#1d2b45');
      asta(this.caduta, tuta, [0, 1, -0.3], [0, 1, 0.45], 0.2);
      for (const s of [-1, 1]) { asta(this.caduta, tuta, [s * 0.15, 1, 0.3], [s * 0.75, 1.15, 0.75], 0.07); asta(this.caduta, tuta, [s * 0.1, 1, -0.3], [s * 0.45, 1.2, -1.05], 0.09); }
      pezzo(this.caduta, new THREE.SphereGeometry(0.18, 12, 10), stoffa('#e8e8e8'), 0, 1.12, 0.65);
      pezzo(this.caduta, new THREE.BoxGeometry(0.34, 0.16, 0.5), stoffa('#c8102e'), 0, 1.22, 0.05);
      // l’aereo da cui si è saltati, che se ne va
      this.aereo = new THREE.Group();
      const bianco = stoffa('#eef0f3');
      pezzo(this.aereo, new THREE.CylinderGeometry(0.9, 0.35, 10, 12), bianco).rotation.x = Math.PI / 2;
      pezzo(this.aereo, new THREE.BoxGeometry(15, 0.18, 2), bianco, 0, 0.9, 0.8);
      pezzo(this.aereo, new THREE.BoxGeometry(5, 0.14, 1.2), bianco, 0, 0.1, -4.6);
      pezzo(this.aereo, new THREE.BoxGeometry(0.14, 2, 1.3), stoffa('#c8102e'), 0, 1.1, -4.6);
      scene.add(this.aereo);
      this.aereo.visible = false;
    }
    if (tipo !== 'paracadute') {
      this.fiocchi = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: '#ffffff', size: 3.2, transparent: true, opacity: 0.75, depthWrite: false }));
      this.fiocchi.frustumCulled = false;
      this.fiocchi.visible = false;
      scene.add(this.fiocchi);
    }
    this.t = 0;
  }

  // si parte già in quota
  place(x, z, heading) {
    const T = TIPI[this.tipo];
    Object.assign(this, { x, z, heading, speed: this.tipo === 'paracadute' ? 30 : T.trim, steer: 0, lean: 0, vy: 0, warn: '', fase: this.tipo === 'paracadute' ? 'caduta' : 'volo', premuto: true });
    this.object.position.set(x, Math.max(this.surface(x, z), this.city.height(x, z)) + T.quota, z);
    this.object.rotation.set(0, heading, 0);
    if (this.aereo) {
      this.aereo.position.set(x, this.object.position.y + 6, z);
      this.aereo.rotation.y = heading;
      this.via = 0;
      this.message = 'Sei saltato: apri il paracadute col tasto APRI (spazio) quando vuoi';
    } else this.message = 'Cerca i fiocchi bianchi che salgono: girandoci dentro si prende quota';
    this.vesti();
  }

  vesti() {
    if (!this.caduta) return;
    this.caduta.visible = this.fase === 'caduta';
    this.aperta.visible = this.fase !== 'caduta';
    Object.assign(this.chase, this.fase === 'caduta' ? { dist: 3.5, height: 10 } : TIPI.paracadute.chase);
  }

  update(dt, input) {
    const T = TIPI[this.tipo], P = this.object.position, premuto = !!input.pedal, colpo = premuto && !this.premuto;
    this.premuto = premuto;
    this.t += dt;
    let y = P.y;
    const suolo = this.surface(this.x, this.z), pitch = input.pitch || 0;
    if (this.fase === 'terra') {
      this.speed *= Math.exp(-dt * 3);
      this.vy = 0;
      if (colpo) return this.place(this.x, this.z, this.heading);        
    } else if (this.fase === 'caduta') {
      // caduta libera: la leva sposta il corpo, poi si apre (da sé a 200 m)
      this.steer += (input.steer - this.steer) * Math.min(1, dt * 4);
      this.heading -= this.steer * 1.4 * dt;
      this.speed += (Math.max(0, 18 - pitch * 18) - this.speed) * Math.min(1, dt * 0.8);
      this.vy += (-(pitch < -0.3 ? 70 : 53) - this.vy) * Math.min(1, dt * 0.35);
      if (colpo || y - suolo < 200) { this.fase = 'volo'; this.message = 'Paracadute aperto: tira la leva poco prima di toccare terra'; this.vesti(); }
    } else {
      this.steer += (input.steer - this.steer) * Math.min(1, dt * 2.5);
      // spingere fa correre, tirare rallenta e per un attimo fa salire
      const vuole = pitch < 0 ? T.trim + (T.veloce - T.trim) * -pitch : T.trim - (T.trim - T.lento) * pitch;
      const prima = this.speed;
      this.speed += (vuole - this.speed) * Math.min(1, dt * 0.9);
      const slancio = dt > 0 ? -this.speed * (this.speed - prima) / dt / G : 0;
      let scende = T.scende * (1 + Math.max(0, this.speed - T.trim) ** 2 * 0.035) * (1 + this.lean * this.lean);
      if (this.tipo === 'paracadute' && pitch > 0) scende *= 1 - 0.65 * pitch;
      let sale = 0;
      if (this.fiocchi) for (const c of correnti(this.x, this.z, 1)) {
        const d = Math.hypot(this.x - c.x, this.z - c.z);
        if (d < RAGGIO) sale = Math.max(sale, c.forza * (1 - (d / RAGGIO) ** 2) * Math.max(0, Math.min(1, (900 - (y - suolo)) / 150)));
      }
      this.vy += (sale - scende + Math.max(-6, Math.min(6, slancio)) - this.vy) * Math.min(1, dt * 1.8);
      this.heading -= G * Math.tan(this.steer * T.piega) / Math.max(7, this.speed) * dt;
    }
    this.lean = this.fase === 'volo' ? this.steer * T.piega : this.steer * 0.25;
    this.barra = pitch;
    const nx = this.x + Math.sin(this.heading) * this.speed * dt, nz = this.z + Math.cos(this.heading) * this.speed * dt;
    const sotto = this.surface(nx, nz);
    y += this.vy * dt;
    if (this.fase !== 'terra' && y <= sotto) {
      if (sotto - y > 3) { this.speed = 0; this.heading += Math.PI; this.message = 'Contro un muro: ti sei girato'; y += 3; }
      else {
        const forte = this.vy < -3.2 || this.speed > T.trim + 3;
        this.message = `${forte ? 'Atterraggio un po’ brusco' : 'Bell’atterraggio!'} Premi ${this.tipo === 'paracadute' ? 'APRI (spazio) per rilanciarti' : 'DECOLLA (spazio) per ripartire'}`;
        this.fase = 'terra'; y = sotto; this.vy = 0; this.lean = 0;
        this.vesti();
      }
    }
    if (this.speed > 0.05) { this.distance += Math.hypot(nx - this.x, nz - this.z); this.x = nx; this.z = nz; }
    P.set(this.x, y, this.z);
    this.object.rotation.y = this.heading;
    this.model.root.rotation.set(this.fase === 'volo' && this.tipo === 'deltaplano' ? -Math.atan2(this.vy, Math.max(5, this.speed)) * 0.6 : 0, 0, this.lean);
    if (this.aereo) {
      this.via += dt;
      this.aereo.visible = this.via < 25;
      this.aereo.position.x += Math.sin(this.aereo.rotation.y) * 60 * dt;
      this.aereo.position.z += Math.cos(this.aereo.rotation.y) * 60 * dt;
    }
    this.soffia();
    this.strumento(y - this.city.height(this.x, this.z));
  }

  soffia() {
    if (!this.fiocchi) return;
    const punti = [];
    for (const c of correnti(this.x, this.z, 2)) {
      const base = this.city.height(c.x, c.z);
      for (let k = 0; k < 40; k++) {
        const h = (k * 17 + this.t * c.forza * 6) % 680, a = k * 2.4 + this.t * 0.5, r = RAGGIO * (0.2 + 0.5 * ((k * 0.37) % 1));
        punti.push(c.x + Math.cos(a) * r, base + 20 + h, c.z + Math.sin(a) * r);
      }
    }
    this.fiocchi.geometry.setAttribute('position', new THREE.Float32BufferAttribute(punti, 3));
    this.fiocchi.visible = true;
  }

  // variometro: quota sul terreno e quanto si sale o si scende
  strumento(quota) {
    if (!this.cartello) {
      this.cartello = document.createElement('div');
      this.cartello.style.cssText = 'position:fixed;left:50%;top:31%;transform:translateX(-50%);z-index:4;background:#111c;color:#fff;border-radius:14px;padding:6px 14px;font:700 15px system-ui,sans-serif;pointer-events:none;white-space:nowrap';
      document.body.append(this.cartello);
    }
    this.cartello.hidden = false;
    const su = this.vy > 0.15;
    const testo = `${Math.round(quota)} m da terra · <span style="color:${su ? '#6ee787' : '#ffb4a8'}">${su ? '▲' : '▼'} ${Math.abs(this.vy).toFixed(1)} m/s</span>`;
    if (testo !== this.scritto) this.cartello.innerHTML = this.scritto = testo;
  }

  lascia() {
    if (this.cartello) this.cartello.hidden = true;
    if (this.fiocchi) this.fiocchi.visible = false;
    if (this.aereo) this.aereo.visible = false;
  }
}
