// Il volo senza motore: deltaplano, parapendio e lancio col paracadute. Si guida a cloche
// (su si scende, giù si sale); le correnti calde, segnate da fiocchi che salgono, tengono su.
import * as THREE from '../vendor/three.module.min.js';
import { Ride, roofs } from './mezzi.js';
import { inCaduta, appeso, sdraiato } from './omino.js';
import { guidatore } from './guidatore.js';
import { Pezzi, tra, palla, cassa, metallo, cromo, plastica, gomma } from './officina.js';
import { modelloAereo } from './velivoli.js';

// sul telefono non ci sono tasti da nominare
const SPAZIO = matchMedia('(pointer: coarse)').matches ? '' : ' (spazio)';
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
// la tela dipinta: fasce di colore, cuciture, rinforzi, bocche d’aria e scritta
function tela(fasce, spicchi, bocche, lato) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = fasce[0]; g.fillRect(0, 0, 1024, 256);
  for (const [colore, punti] of fasce.slice(1)) {          // disegni a freccia, specchiati
    g.fillStyle = colore;
    for (const s of [-1, 1]) {
      g.beginPath();
      punti.forEach(([u, v], i) => g[i ? 'lineTo' : 'moveTo']((s * u + 1) * 512, v * 256));
      g.fill();
    }
  }
  for (let i = 0; i <= spicchi; i++) {
    const x = i / spicchi * 1024;
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x - 1.5, 0, 3, 256);
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(x + 2, 0, 1.5, 256);
  }
  g.strokeStyle = 'rgba(255,255,255,0.4)'; g.setLineDash([5, 5]); g.lineWidth = 1.5;
  for (const y of [20, 236]) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
  g.fillStyle = '#16181c';
  if (bocche) for (let i = 1; i < spicchi - 1; i++) { g.beginPath(); g.ellipse((i + 0.5) / spicchi * 1024, 0, 512 / spicchi * 0.66, 15, 0, 0, Math.PI * 2); g.fill(); }
  else g.fillRect(0, 0, 1024, 9);
  g.font = 'italic bold 34px system-ui, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#ffffff';
  for (const x of lato) g.fillText('XPLORE', x, 150);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  // un po’ di luce propria, come la stoffa che lascia passare il sole
  return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.16, roughness: 0.55, side: THREE.DoubleSide });
}
// una superficie da una funzione (u da -1 a 1, v da 0 a 1)
function falda(parent, material, punto, nu, nv) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu * 2 - 1, v = (j / nv) ** 1.4;
    pos.push(...punto(u, v)); uv.push((1 - u) / 2, 1 - v);      // specchiata: la scritta si legge da dietro
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + nu + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return pezzo(parent, g, material);
}
// vela a cassoni (parapendio e paracadute): due teli a profilo alare, ogni cassone gonfio
function vela(parent, larga, corda, freccia, y, spicchi, fasce) {
  const punto = sopra => (u, v) => {
    const c = corda * (1 - 0.5 * Math.abs(u) ** 3), gonfio = Math.abs(Math.sin((u + 1) / 2 * spicchi * Math.PI));
    const profilo = Math.sin(Math.PI * Math.sqrt(v)) * c * (1 - 0.3 * u * u);
    const alto = sopra ? profilo * (0.15 + 0.035 * gonfio) : profilo * 0.015 - 0.02 * gonfio * Math.sin(Math.PI * v);
    return [u * larga / 2, y - freccia * u * u + alto, c * (0.5 - v) - 0.18 * u * u];
  };
  falda(parent, tela(fasce, spicchi, false, [300, 724]), punto(true), spicchi * 6, 14);
  falda(parent, tela(fasce, spicchi, true, [300, 724]), punto(false), spicchi * 6, 14);
  for (const s of [-1, 1]) {                                  // le estremità chiuse
    const tri = [];
    for (let k = 0; k < 10; k++) {
      const a = k / 10, b = a + 0.1;
      tri.push([punto(true)(s, a), punto(false)(s, a), punto(false)(s, b)], [punto(true)(s, a), punto(false)(s, b), punto(true)(s, b)]);
    }
    telo(parent, stoffa(fasce[0]), tri);
  }
  // il fascio dei cordini: tre file che si dividono a metà altezza, più le bretelle
  const cordini = new Pezzi(), filo = plastica('#d7dbe0'), rosso = plastica('#d8342a'), bretella = plastica('#1a1c20');
  for (const s of [-1, 1]) {
    const moschettone = [s * 0.17, 1.02, -0.06], cima = [s * 0.21, 1.42, -0.06];
    cordini.add(bretella, tra(moschettone, cima, 0.014));
    for (const [v, m] of [[0.12, rosso], [0.45, filo], [0.75, filo]]) for (let i = 0; i < 3; i++) {
      const nodo = punto(false)(s * (0.18 + 0.3 * i), v).map((q, k) => cima[k] + (q - cima[k]) * 0.55);
      cordini.add(m, tra(cima, nodo, 0.006, 0.006, 3));
      for (const d of [-0.09, 0.09]) cordini.add(filo, tra(nodo, punto(false)(s * (0.18 + 0.3 * i + d), v), 0.004, 0.004, 3));
    }
  }
  cordini.in(parent);
}
// deltaplano: vela tesa sulle stecche, tubi d’alluminio, trapezio e cavi
function delta(root) {
  const punto = (u, v) => {
    const a = Math.abs(u), avanti = [u * 5, 2.1 - 0.25 * a, 1.5 - 2.6 * a], dietro = [u * 5, 1.95 - 0.12 * a, -0.9 - 0.35 * a - 0.12 * Math.sin(a * Math.PI)];
    const p = avanti.map((q, k) => q + (dietro[k] - q) * v);
    p[1] += Math.sin(Math.PI * v ** 0.7) * (0.2 - 0.12 * a) + Math.abs(Math.sin(u * 8 * Math.PI)) * 0.018 * Math.sin(Math.PI * v);
    return p;
  };
  falda(root, tela(['#d8331f', ['#f7b81f', [[0, 0], [0.62, 0], [0, 0.95]]], ['#f4f2ec', [[0, 0.1], [0.36, 0.1], [0, 0.66]]], ['#1d2b4f', [[0.62, 0], [1, 0], [1, 1], [0.86, 1]]]], 16, false, [250, 774]), punto, 96, 14);
  const P = new Pezzi(), tubo = metallo('#aab2ba'), cavo = cromo('#8c949c', 0.3), impugna = gomma(), nero = plastica();
  const muso = [0, 2.1, 1.52], coda = [0, 1.9, -1.15], barraS = [-0.7, 0.55, 0.7], barraD = [0.7, 0.55, 0.7];
  P.add(tubo, tra(muso, coda, 0.035), tra(barraS, barraD, 0.022));
  P.add(impugna, tra([-0.46, 0.55, 0.7], [-0.14, 0.55, 0.7], 0.031), tra([0.14, 0.55, 0.7], [0.46, 0.55, 0.7], 0.031));
  P.add(tubo, tra([0, 1.95, 0.35], [0, 2.65, 0.3], 0.02));                  // l’antenna dei cavi
  for (const s of [-1, 1]) {
    const punta = [s * 5, 1.85, -1.1], angolo = [s * 0.7, 0.55, 0.7];
    P.add(tubo, tra(muso, punta, 0.04, 0.028), tra([0, 1.9, 0.35], angolo, 0.022), tra([0, 2.02, 0.05], [s * 2.6, 1.95, -0.2], 0.022));
    for (const capo of [muso, coda, [s * 2.6, 1.93, -0.2]]) P.add(cavo, tra(angolo, capo, 0.005, 0.005, 3));
    for (const capo of [muso, coda, [s * 2.6, 1.95, -0.2]]) P.add(cavo, tra([0, 2.65, 0.3], capo, 0.004, 0.004, 3));
    P.add(nero, palla(...punta, 0.06), palla(...angolo, 0.04));
    P.add(cavo, tra([s * 0.07, 1.93, 0], [s * 0.13, 0.98, -0.05], 0.008));     // cinghie d’appendimento
  }
  P.add(nero, cassa(0.57, 0.6, 0.71, 0.11, 0.08, 0.05));                     // il variometro
  P.in(root);
}
function modello(tipo) {
  const root = new THREE.Group();
  if (tipo === 'deltaplano') delta(root);
  else if (tipo === 'parapendio') vela(root, 11, 2.7, 2.2, 7.4, 22, ['#14559c', ['#f2f3f5', [[0, 0.22], [0.9, 0.55], [0.9, 0.78], [0, 0.45]]], ['#ffab1f', [[0, 0.45], [0.9, 0.78], [0.9, 1], [0, 1]]]]);
  else vela(root, 6.5, 2.6, 0.7, 4.6, 9, ['#c8102e', ['#f2f3f5', [[0, 0], [0.34, 0], [0.34, 1], [0, 1]]], ['#139a4a', [[0.78, 0], [1, 0], [1, 1], [0.78, 1]]]]);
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
    const ala = modello(tipo);
    this.model.root.add(ala);
    this.pilota = guidatore(tipo === 'deltaplano' ? { tuta: '#3b4252', fascia: '#e8432e', zaino: '#1f4e96' } : tipo === 'parapendio' ? { tuta: '#a3222b', fascia: '#eef0f2', zaino: '#1f4e96' } : {});
    this.pilota.paracadute(tipo === 'paracadute');
    this.model.root.add(this.pilota.root);
    this.cabin = presa(tipo);
    if (tipo === 'paracadute') {
      this.aperta = ala;                                // la vela: in caduta non c’è
      // l’aereo da cui si è saltati, che se ne va
      this.aereo = new THREE.Group();
      modelloAereo(this.aereo);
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

  // la posa del pilota
  muovi() {
    const pitch = this.barra || 0;
    if (this.tipo === 'deltaplano') sdraiato(this.pilota, this.t, pitch, this.steer);
    else if (this.fase === 'caduta') inCaduta(this.pilota, this.t, -pitch, this.steer);
    else appeso(this.pilota, this.t, Math.max(0, pitch), this.steer);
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
      this.message = `Sei saltato: apri il paracadute col tasto APRI${SPAZIO} quando vuoi`;
    } else this.message = 'Cerca i fiocchi bianchi che salgono: girandoci dentro si prende quota';
    this.vesti();
  }

  vesti() {
    this.muovi();
    if (!this.aperta) return;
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
        this.message = `${forte ? 'Atterraggio un po’ brusco' : 'Bell’atterraggio!'} Premi ${this.tipo === 'paracadute' ? `APRI${SPAZIO} per rilanciarti` : `DECOLLA${SPAZIO} per ripartire`}`;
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
    this.muovi();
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
      this.cartello.id = 'vario';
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
