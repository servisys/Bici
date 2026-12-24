// I due caccia spaziali di Layer 3, disegni nostri: l’Airone (chiaro, lungo e vissuto, con due
// grossi motori) e il Corvo (scuro e spigoloso, a lame). Si guidano come l’aereo, a cloche, molto
// più veloci, e sparano raggi di luce col loro suono.
import * as THREE from '../vendor/three.module.min.js';
import { Frecce } from './frecce.js';
import { VELOCITA } from './velocita.js';
import { metallo as metalli } from './officina.js';

let seme = 7;
const caso = () => (seme = (seme * 16807) % 2147483647) / 2147483647;

// lamiera usata: pannelli di tinte un po’ diverse, giunti, rivetti, graffi, colature e bruciature
function lamiera(base, riga, bande, ripeti = 0.22) {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 260; i++) {
    const w = 30 + caso() * 150, h = 30 + caso() * 190, px = Math.floor(caso() * 16) * 64, py = Math.floor(caso() * 16) * 64;
    x.fillStyle = `rgba(${caso() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + caso() * 0.09})`;
    x.fillRect(px, py, w, h);
    x.strokeStyle = riga; x.lineWidth = 2.5; x.strokeRect(px, py, w, h);
    if (caso() < 0.35) for (let k = 8; k < w; k += 16) { x.fillStyle = riga; x.fillRect(px + k, py + 6, 4, 4); x.fillRect(px + k, py + h - 9, 4, 4); }
  }
  for (const [colore, da, alta] of bande) {                       // fasce di vernice scrostata
    x.fillStyle = colore; x.fillRect(0, da, 1024, alta);
    x.fillStyle = base;
    for (let k = 0; k < 260; k++) x.fillRect(caso() * 1024, da + caso() * alta, caso() * 16, caso() * 7);
  }
  for (let i = 0; i < 90; i++) {                                  // colature nel senso del volo
    const px = caso() * 1024, py = caso() * 1024, l = 30 + caso() * 160, g = x.createLinearGradient(0, py, 0, py + l);
    g.addColorStop(0, `rgba(35,28,22,${0.15 + caso() * 0.3})`); g.addColorStop(1, 'rgba(35,28,22,0)');
    x.fillStyle = g; x.fillRect(px, py, 2 + caso() * 9, l);
  }
  for (let i = 0; i < 26; i++) {                                  // bruciature
    const px = caso() * 1024, py = caso() * 1024, r = 12 + caso() * 55, g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgba(12,10,9,0.75)'); g.addColorStop(1, 'rgba(12,10,9,0)');
    x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
  }
  x.lineWidth = 1;
  for (let i = 0; i < 420; i++) {                                 // graffi
    x.strokeStyle = `rgba(${caso() < 0.6 ? '255,255,255' : '20,20,20'},0.45)`;
    const px = caso() * 1024, py = caso() * 1024;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + caso() * 30 - 15, py + caso() * 46); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(ripeti, ripeti);
  t.anisotropy = 4;
  return Object.assign(metalli('#ffffff'), { map: t, bumpMap: t, bumpScale: 1.5, metalness: 0.45, roughness: 0.46, side: THREE.DoubleSide });
}
const metallo = (color, shininess = 90) => Object.assign(metalli(color), { roughness: shininess > 70 ? 0.3 : 0.5, flatShading: true, side: THREE.DoubleSide });
const lume = (color, extra) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, ...extra });

function pezzo(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
const scatola = (p, m, x, y, z, w, h, d) => pezzo(p, new THREE.BoxGeometry(w, h, d), m, x, y, z);
// cilindro coricato nel senso del volo: r1 davanti, r2 dietro
function tubo(p, m, x, y, z, r1, r2, l, lati = 14, aperto = false) {
  const t = pezzo(p, new THREE.CylinderGeometry(r1, r2, l, lati, 1, aperto), m, x, y, z);
  t.rotation.x = Math.PI / 2;
  return t;
}
// scafo a spigoli: sezioni a otto lati [z, mezza larghezza, sopra, sotto, x]
function scafo(parent, material, sezioni) {
  const pos = [], uv = [];
  const anello = ([z, w, su, giu, cx = 0]) => {
    const m = (su + giu) / 2, a = (su - giu) / 2;
    return [[0.45, 1], [1, 0.35], [1, -0.35], [0.45, -1], [-0.45, -1], [-1, -0.35], [-1, 0.35], [-0.45, 1]].map(([u, v]) => [cx + u * w, m + v * a, z]);
  };
  const tri = (...v) => { for (const [p, u] of v) { pos.push(...p); uv.push(...u); } };
  for (let s = 0; s + 1 < sezioni.length; s++) {
    const A = anello(sezioni[s]), B = anello(sezioni[s + 1]);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8, a = i * 0.9, b = a + 0.9;
      tri([A[i], [a, sezioni[s][0]]], [B[i], [a, sezioni[s + 1][0]]], [B[j], [b, sezioni[s + 1][0]]]);
      tri([A[i], [a, sezioni[s][0]]], [B[j], [b, sezioni[s + 1][0]]], [A[j], [b, sezioni[s][0]]]);
    }
  }
  for (const s of [sezioni[0], sezioni[sezioni.length - 1]]) {
    const A = anello(s);
    for (let i = 1; i < 7; i++) tri([A[0], [A[0][0], A[0][1]]], [A[i], [A[i][0], A[i][1]]], [A[i + 1], [A[i + 1][0], A[i + 1][1]]]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return pezzo(parent, g, material);
}
// un’ala dal contorno visto dall’alto, inclinata di “diedro”
function ala(parent, material, punti, spessore, x, y, diedro = 0) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(punti.map(([a, b]) => new THREE.Vector2(a, b))), { depth: spessore, bevelEnabled: true, bevelThickness: spessore * 0.45, bevelSize: 0.05, bevelSegments: 1 });
  g.rotateX(Math.PI / 2);
  g.translate(0, spessore / 2, 0);
  const m = pezzo(parent, g, material, x, y, 0);
  m.rotation.z = diedro;
  return m;
}
// la minuteria meccanica che dà la scala: scatolette, tubi e valvole sparsi in un rettangolo
function minuteria(parent, materiali, n, [x0, x1], y, [z0, z1]) {
  for (let i = 0; i < n; i++) {
    const m = materiali[Math.floor(caso() * materiali.length)], x = x0 + caso() * (x1 - x0), z = z0 + caso() * (z1 - z0), tipo = caso();
    if (tipo < 0.55) scatola(parent, m, x, y, z, 0.06 + caso() * 0.24, 0.04 + caso() * 0.09, 0.08 + caso() * 0.42);
    else if (tipo < 0.85) tubo(parent, m, x, y + 0.02, z, 0.025, 0.025, 0.25 + caso() * 0.8, 6);
    else pezzo(parent, new THREE.CylinderGeometry(0.05 + caso() * 0.07, 0.09 + caso() * 0.07, 0.1, 10), m, x, y + 0.02, z);
  }
}
// motore: campana, anelli, palette e il getto
function motore(nave, parent, x, y, z, r, lungo, pelle, ferro, scuro, colore) {
  tubo(parent, pelle, x, y, z, r, r * 0.92, lungo, 18);
  for (const d of [-0.42, -0.1, 0.22, 0.46]) pezzo(parent, new THREE.TorusGeometry(r * (1 - (d < 0 ? 0.06 : 0)), r * 0.07, 6, 24), ferro, x, y, z + d * lungo);
  tubo(parent, ferro, x, y, z - lungo / 2 - r * 0.25, r * 0.85, r * 1.02, r * 0.55, 18, true);
  for (let i = 0; i < 10; i++) {                                   // alette e condotti attorno
    const a = i / 10 * Math.PI * 2;
    scatola(parent, i % 3 ? ferro : scuro, x + Math.cos(a) * r, y + Math.sin(a) * r, z - lungo * 0.22, r * 0.16, r * 0.16, lungo * 0.34).rotation.z = a;
  }
  // la presa d’aria davanti, con le pale
  tubo(parent, ferro, x, y, z + lungo / 2 + r * 0.14, r * 1.04, r, r * 0.3, 18, true);
  pezzo(parent, new THREE.CircleGeometry(r * 0.95, 20), scuro, x, y, z + lungo / 2 + 0.02);
  for (let i = 0; i < 6; i++) scatola(parent, ferro, x, y, z + lungo / 2 + 0.05, r * 1.85, r * 0.09, 0.04).rotation.z = i * Math.PI / 6;
  pezzo(parent, new THREE.ConeGeometry(r * 0.24, r * 0.5, 12), ferro, x, y, z + lungo / 2 + r * 0.25).rotation.x = Math.PI / 2;
  pezzo(parent, new THREE.CircleGeometry(r * 0.8, 22), lume(colore), x, y, z - lungo / 2 - r * 0.3);
  for (const [largo, l, forza] of [[0.72, 2.2, 0.9], [0.45, 4.2, 0.55]]) {
    const g = new THREE.ConeGeometry(r * largo, l, 18, 1, true);
    g.translate(0, l / 2, 0);
    g.rotateX(-Math.PI / 2);
    const f = pezzo(parent, g, lume(colore, { transparent: true, opacity: forza, depthWrite: false, blending: THREE.AdditiveBlending }), x, y, z - lungo / 2 - r * 0.3);
    f.castShadow = false;
    nave.fiamme.push(f);
  }
}
function cannone(nave, parent, x, y, z, ferro, scuro) {
  tubo(parent, ferro, x, y, z, 0.16, 0.19, 1.5, 10);
  tubo(parent, scuro, x, y, z + 1.55, 0.07, 0.07, 1.7, 8);
  for (const d of [1.05, 1.5, 1.95]) tubo(parent, ferro, x, y, z + d, 0.11, 0.11, 0.1, 8);
  tubo(parent, ferro, x, y, z + 2.45, 0.1, 0.13, 0.22, 8);
  nave.bocche.push([x, y, z + 2.6]);
}
function marchio(parent, x, y, z, lato) {
  const t = new THREE.TextureLoader().load('assets/brand/layer3.svg');
  t.colorSpace = THREE.SRGBColorSpace;
  const m = pezzo(parent, new THREE.PlaneGeometry(lato, lato), new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false }), x, y, z);
  m.rotation.set(-Math.PI / 2, 0, Math.PI);
  m.castShadow = false;
}

// ---- l’Airone
function airone(nave, root) {
  const pelle = lamiera('#c4bfb2', 'rgba(60,55,48,0.55)', [['#8e3a2c', 120, 90], ['#8e3a2c', 250, 26]]);
  const chiara = lamiera('#b7b3a8', 'rgba(55,52,46,0.55)', [['#8e3a2c', 600, 60]]);
  const ferro = metallo('#6c6f72'), scuro = metallo('#232528', 30), rame = metallo('#8a5f3c');
  // muso lungo e sottile, gobba dell’abitacolo, coda piatta
  scafo(root, pelle, [[7.8, 0.07, 1.42, 1.28], [6.6, 0.24, 1.58, 1.14], [3.6, 0.46, 1.8, 0.98], [1.4, 0.68, 1.98, 0.86], [-1.2, 0.82, 2.05, 0.82], [-3.4, 0.7, 1.92, 0.9], [-4.3, 0.42, 1.7, 1.05]]);
  scafo(root, scuro, [[5.4, 0.18, 1.08, 0.94], [1, 0.45, 0.92, 0.66], [-3, 0.45, 0.94, 0.68]]);
  // abitacolo: vetri scuri con la loro intelaiatura
  const vetro = metallo('#16283a', 260);
  scafo(root, vetro, [[2.6, 0.2, 1.93, 1.75], [1.4, 0.4, 2.42, 1.8], [0.4, 0.4, 2.45, 1.85], [-0.3, 0.28, 2.2, 1.85]]);
  for (const [z, w, y] of [[1.4, 0.19, 2.43], [0.4, 0.19, 2.46]]) scatola(root, ferro, 0, y, z, w * 2.2, 0.05, 0.08);
  for (const s of [-1, 1]) {
    scatola(root, ferro, s * 0.19, 2.44, 0.9, 0.05, 0.05, 1.05);
    scatola(root, ferro, s * 0.2, 2.2, 1.98, 0.05, 0.05, 1.35).rotation.x = 0.4;
    // alette sul muso
    ala(root, chiara, [[0, 5.3], [s * 1.25, 4.55], [s * 1.25, 4.25], [0, 4.4]], 0.07, s * 0.28, 1.3);
    // ali piegate in basso, all’indietro, col cannone in punta
    ala(root, chiara, [[0, 0.4], [s * 3.9, -2.5], [s * 3.9, -3.5], [s * 1.6, -3.3], [0, -3.6]], 0.12, s * 1.55, 1.25, -s * 0.13);
    cannone(nave, root, s * 5.4, 0.72, -3.35, ferro, scuro);
    // i due motori grossi, sui loro bracci
    ala(root, pelle, [[0, -0.7], [s * 0.9, -1.1], [s * 0.9, -2.9], [0, -3.1]], 0.2, s * 0.6, 1.62, s * 0.14);
    motore(nave, root, s * 1.85, 1.78, -2.35, 0.68, 3.4, chiara, ferro, scuro, '#8fd8ff');
    tubo(root, rame, s * 0.95, 1.92, -1.4, 0.06, 0.06, 3, 8);
    tubo(root, scuro, s * 0.82, 2.0, -2.2, 0.045, 0.045, 2.4, 8);
    scatola(root, scuro, s * 0.8, 1.42, -0.6, 0.06, 0.34, 1.6);      // feritoie di raffreddamento
    for (let k = 0; k < 7; k++) scatola(root, ferro, s * 0.83, 1.42, -1.25 + k * 0.22, 0.04, 0.34, 0.05);
  }
  // deriva, antenne e luci
  const deriva = ala(root, pelle, [[0, -2], [1.35, -3.6], [1.35, -4.25], [0, -4.1]], 0.1, 0, 1.9, Math.PI / 2);
  deriva.position.x = 0.02;
  tubo(root, scuro, 0, 1.36, 8.4, 0.015, 0.03, 1.4, 6);
  pezzo(root, new THREE.SphereGeometry(0.07, 8, 6), lume('#ff4030'), 0, 3.3, -3.9);
  minuteria(root, [ferro, scuro, ferro, rame], 90, [-0.5, 0.5], 2.0, [-3.2, -0.5]);
  minuteria(root, [ferro, scuro], 36, [-0.32, 0.32], 1.84, [2.8, 4.6]);
  minuteria(root, [ferro, scuro, rame], 70, [-0.55, 0.55], 0.7, [-3, 2.5]);
  marchio(root, 0, 2.02, 3.7, 0.55);
}

// ---- il Corvo
function corvo(nave, root) {
  const pelle = lamiera('#4c525a', 'rgba(10,12,16,0.8)', [], 0.3);
  const nera = lamiera('#2c3036', 'rgba(0,0,0,0.85)', [['#5c1512', 340, 22]], 0.3);
  const ferro = metallo('#737a83'), scuro = metallo('#14161a', 40), rosso = lume('#ff2a1c');
  // fusoliera a diamante, corta e alta
  scafo(root, pelle, [[4.2, 0.1, 1.55, 1.3], [2.4, 0.75, 2.05, 0.95], [0.2, 1.05, 2.4, 0.75], [-1.8, 1.15, 2.3, 0.8], [-3.3, 0.6, 1.95, 1.05]]);
  // abitacolo a vetri sfaccettati
  const vetro = metallo('#3a0f12', 260);
  scafo(root, vetro, [[3.0, 0.22, 1.98, 1.7], [1.7, 0.55, 2.56, 1.9], [0.5, 0.5, 2.68, 2.1], [-0.2, 0.25, 2.5, 2.1]]);
  for (const s of [-1, 1]) {
    scatola(root, ferro, s * 0.25, 2.62, 1.1, 0.06, 0.06, 1.25).rotation.x = 0.09;
    scatola(root, ferro, s * 0.19, 2.3, 2.38, 0.06, 0.06, 1.5).rotation.x = 0.42;
    // le due lame che avanzano oltre il muso, con lo spigolo rosso
    ala(root, nera, [[0, -2.8], [s * 1.5, -2.2], [s * 2.3, -0.4], [s * 1.55, 6.6], [s * 1.2, 2.4], [s * 0.25, 0.2], [0, 0]], 0.26, s * 0.85, 1.35, s * 0.1);
    const filo = scatola(root, rosso, s * 2.82, 1.56, 3.05, 0.04, 0.05, 6.6);
    filo.rotation.y = -s * 0.106;
    // alette di coda inclinate in fuori
    const d = ala(root, pelle, [[0, -1.4], [1.7, -3], [1.7, -3.9], [0, -3.4]], 0.1, s * 0.75, 2.05, s > 0 ? 1.0 : Math.PI - 1.0);
    d.castShadow = true;
    cannone(nave, root, s * 2.25, 1.16, -0.4, ferro, scuro);
    motore(nave, root, s * 0.72, 1.4, -3.05, 0.5, 1.8, nera, ferro, scuro, '#ff5a32');
    for (let k = 0; k < 6; k++) scatola(root, scuro, s * 1.06, 1.55, -1.7 + k * 0.3, 0.14, 0.5, 0.1);
    pezzo(root, new THREE.SphereGeometry(0.075, 8, 6), rosso, s * 0.5, 1.6, 3.2);
    scatola(root, rosso, s * 1.17, 1.9, -0.4, 0.03, 0.07, 0.9);
  }
  scafo(root, scuro, [[2.2, 0.3, 0.98, 0.75], [-2.4, 0.7, 0.9, 0.55]]);
  minuteria(root, [ferro, scuro, scuro], 80, [-0.55, 0.55], 2.34, [-2.7, -0.4]);
  minuteria(root, [ferro, scuro], 40, [-0.5, 0.5], 0.62, [-2, 1.6]);
  marchio(root, 0, 2.47, -0.9, 0.6);
}

// ---- il suono dei raggi, fatto al momento (niente file)
let audio;
function sibilo(grave) {
  const A = window.AudioContext || window.webkitAudioContext;
  if (!A) return;
  audio ||= new A();
  audio.resume();
  const t = audio.currentTime, o = audio.createOscillator(), o2 = audio.createOscillator(), g = audio.createGain();
  o.type = 'sawtooth'; o2.type = 'square';
  o.frequency.setValueAtTime(grave ? 700 : 1500, t); o.frequency.exponentialRampToValueAtTime(grave ? 60 : 180, t + 0.22);
  o2.frequency.setValueAtTime(grave ? 355 : 757, t); o2.frequency.exponentialRampToValueAtTime(grave ? 40 : 90, t + 0.22);
  g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  o.connect(g); o2.connect(g); g.connect(audio.destination);
  o.start(t); o2.start(t); o.stop(t + 0.26); o2.stop(t + 0.26);
}

export class Navicella extends Frecce {
  constructor(city, scene, tipo = 'navicella') {
    super(city, scene);
    Object.assign(this, { tipo, chase: { dist: 20, height: 5.5 }, acrobatic: false, vel: VELOCITA[tipo], tetto: 2500 });
    const root = this.model.root;
    root.clear();                                             // via l’aereo delle Frecce
    this.fiamme = [];
    this.bocche = [];
    seme = 7;
    (tipo === 'corvo' ? corvo : airone)(this, root);
    this.raggi = [];
    this.fx = new THREE.Group();
    scene.add(this.fx);
    this.lama = new THREE.BoxGeometry(0.24, 0.24, 14);
    this.luce = lume(tipo === 'corvo' ? '#ff1808' : '#00d95a', { fog: false });
    this.t = 0;
  }

  // due raggi dai cannoni, a ogni pressione
  spara() {
    sibilo(this.tipo === 'corvo');
    const q = this.model.root.quaternion, avanti = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    for (const b of this.bocche) {
      const m = new THREE.Mesh(this.lama, this.luce);
      m.position.set(...b).applyQuaternion(q).add(this.object.position);
      m.quaternion.copy(q);
      this.fx.add(m);
      this.raggi.push({ m, v: avanti.clone().multiplyScalar(this.speed + 420), vita: 1.6 });
    }
  }

  lascia() { this.fx.clear(); this.raggi = []; }

  update(dt, input) {
    super.update(dt, input);
    this.t += dt;
    const spinta = Math.min(1, Math.abs(this.speed) / 200);
    this.fiamme.forEach((f, i) => f.scale.set(1, 1, 0.35 + spinta * 1.9 + Math.sin(this.t * 40 + i) * 0.07));
    this.raggi = this.raggi.filter(r => {
      r.vita -= dt;
      r.m.position.addScaledVector(r.v, dt);
      if (r.vita > 0 && this.surface(r.m.position.x, r.m.position.z) <= r.m.position.y) return true;
      this.fx.remove(r.m);
      return false;
    });
  }
}
