// Babbo Natale in Lambretta: modello 3D in scala vera (Lambretta Li 125: lunga 1,82 m, larga 0,68,
// alta 1,10, ruote da 10 pollici) e guida da scooter, che piega in curva e può derapare.
import * as THREE from '../vendor/three.module.min.js';
import { Ride } from './mezzi.js';
import { Bike } from './bike.js';
import { VELOCITA, FRENO_MOTORE } from './velocita.js';
import { slide, Skid } from './derapata.js';
import { vernice, cromo, plastica, gomma, fanale } from './officina.js';

const G = 9.81, R = 0.215, ASSE = 0.645;      // raggio ruota e mezzo interasse
const DERAPATA = { boost: 1.7, max: 0.95, grip: 1.4, recover: 2, decel: 6 };
const Y = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const lato = m => Object.assign(m, { side: THREE.DoubleSide });
// trama fine: la grana del panno e il pelo dei bordi
function grana(forza) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  let s = 11;
  for (let y = 0; y < 128; y += 2) for (let x = 0; x < 128; x += 2) {
    s = (s * 16807) % 2147483647;
    const v = 128 + ((s % 256) - 128) * forza | 0;
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
}
const panno = (color, extra) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.95, sheen: 0.6, sheenRoughness: 0.45, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.35), bumpMap: grana(1), bumpScale: 0.9, ...extra });
const M = {
  chiaro: lato(vernice('#d9dcdd', { metalness: 0.2 })), grigio: lato(vernice('#79808a', { metalness: 0.65 })), filo: cromo('#9aa1a8', 0.28), cromo: cromo(), gomma: gomma(),
  sella: plastica('#1c1a1b'), vetro: cromo('#f4f8fa', 0.04), rosso: panno('#b50f1b'), pelo: panno('#f3f1ec', { bumpScale: 3.5, emissive: '#2a2926' }), nero: plastica('#141416'),
  pelle: new THREE.MeshStandardMaterial({ color: '#d59a78', roughness: 0.65 }), guancia: new THREE.MeshStandardMaterial({ color: '#cf8270', roughness: 0.65 }), luce: fanale('#a81d18'), casco: vernice('#80868d'),
};

function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
// un membro o un tubo da a a b, con le estremità tonde
function limb(parent, material, a, b, r0, r1 = r0) {
  const d = V(...b).sub(V(...a)), len = d.length();
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(r1, r0, len, 12, 1, true), material);
  add(g, new THREE.SphereGeometry(r0, 12, 8), material, 0, -len / 2, 0);
  add(g, new THREE.SphereGeometry(r1, 12, 8), material, 0, len / 2, 0);
  g.position.set(...a).addScaledVector(d, 0.5);
  g.quaternion.setFromUnitVectors(Y, d.normalize());
  parent.add(g);
  return g;
}
const curve = (parent, material, points, r, n = 32) =>
  add(parent, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => V(...p))), n, r, 8), material);
const ball = (parent, material, x, y, z, rx, ry = rx, rz = rx) => {
  const m = add(parent, new THREE.SphereGeometry(1, 18, 14), material, x, y, z);
  m.scale.set(rx, ry, rz);
  return m;
};
// profilo visto di fianco [z, y] estruso in larghezza, con i bordi arrotondati
function profile(parent, material, points, x, width, bevel) {
  const s = new THREE.Shape();
  s.moveTo(...points[0]);
  s.splineThru(points.slice(1).map(p => new THREE.Vector2(...p)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 5, curveSegments: 6 });
  g.translate(0, 0, -(width / 2 - bevel));
  g.rotateY(-Math.PI / 2);
  return add(parent, g, material, x, 0, 0);
}
// scritta disegnata al volo (nessuna immagine da scaricare)
function label(parent, text, w, h, font, color, background) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = Math.round(256 * h / w);
  const g = c.getContext('2d');
  if (background) { g.fillStyle = background; g.fillRect(0, 0, c.width, c.height); }
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = font;
  g.fillText(text, c.width / 2, c.height / 2, c.width - 10);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return add(parent, new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: !background }));
}

function wheel() {
  const spin = new THREE.Group();
  add(spin, new THREE.TorusGeometry(R - 0.048, 0.048, 12, 28), M.gomma).rotation.y = Math.PI / 2;
  add(spin, new THREE.CylinderGeometry(0.13, 0.13, 0.07, 24), M.cromo).rotation.z = Math.PI / 2;
  add(spin, new THREE.CylinderGeometry(0.05, 0.05, 0.11, 12), M.chiaro).rotation.z = Math.PI / 2;
  for (let i = 0; i < 4; i++) add(spin, new THREE.BoxGeometry(0.076, 0.21, 0.018), M.filo).rotation.x = i * Math.PI / 4;
  return spin;
}

// scudo: superficie curva che avvolge le gambe
const scudoZ = (u, v) => 0.47 - 0.11 * v - 0.085 * u * u;
const scudoW = v => 0.285 * (1 - 3.2 * Math.max(0, v - 0.72) ** 2) * (1 - 2.5 * Math.max(0, 0.14 - v));
const scudoP = (u, v) => [u * scudoW(v), 0.2 + 0.68 * v, scudoZ(u, v)];
function scudo(parent) {
  const NU = 16, NV = 20, pos = [], idx = [];
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) pos.push(...scudoP(i / NU * 2 - 1, j / NV));
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const a = j * (NU + 1) + i, b = a + NU + 1;
    idx.push(a, a + 1, b + 1, a, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  add(parent, g, M.chiaro);
  const edge = [];
  for (let j = 0; j <= 10; j++) edge.push(scudoP(-1, j / 10));
  for (let i = -8; i <= 8; i += 2) edge.push(scudoP(i / 10, 1));
  for (let j = 10; j >= 0; j--) edge.push(scudoP(1, j / 10));
  curve(parent, M.filo, edge, 0.011, 90);
}

function scooter() {
  const root = new THREE.Group();
  scudo(root);
  // nasello centrale con la griglia del clacson, stemma e scritta
  limb(root, M.chiaro, [0, 0.33, 0.475], [0, 0.88, 0.385], 0.062, 0.043);
  for (let i = -2; i <= 2; i++) add(root, new THREE.BoxGeometry(0.008, 0.08 - Math.abs(i) * 0.012, 0.01), M.nero, i * 0.017, 0.43, 0.518);
  add(root, new THREE.BoxGeometry(0.05, 0.022, 0.012), M.cromo, 0, 0.66, 0.482);
  add(root, new THREE.BoxGeometry(0.02, 0.012, 0.014), M.luce, 0, 0.66, 0.483);
  const marca = label(root, 'Lambretta 125', 0.15, 0.032, 'italic bold 36px "Brush Script MT", cursive', '#4d545b');
  marca.position.set(0.15, 0.66, scudoZ(0.55, 0.68) + 0.008);
  marca.rotation.y = 0.33;

  // pedana con i listelli e tunnel centrale
  add(root, new THREE.BoxGeometry(0.5, 0.045, 0.56), M.chiaro, 0, 0.19, 0.14);
  add(root, new THREE.BoxGeometry(0.1, 0.07, 0.56), M.chiaro, 0, 0.23, 0.12);
  for (const x of [-0.2, -0.14, -0.08, 0.08, 0.14, 0.2]) add(root, new THREE.BoxGeometry(0.022, 0.012, 0.46), M.cromo, x, 0.217, 0.14);
  add(root, new THREE.BoxGeometry(0.02, 0.05, 0.06), M.nero, -0.17, 0.24, 0.33);      // pedale del freno

  // scocca: corpo centrale chiaro e le due fiancate grigie bombate
  profile(root, M.chiaro, [[-0.02, 0.2], [-0.08, 0.6], [-0.4, 0.65], [-0.78, 0.6], [-0.93, 0.47], [-0.84, 0.33], [-0.45, 0.22], [-0.02, 0.2]], 0, 0.3, 0.06);
  for (const s of [-1, 1]) {
    profile(root, M.grigio, [[-0.1, 0.22], [-0.11, 0.48], [-0.22, 0.575], [-0.5, 0.6], [-0.76, 0.55], [-0.89, 0.44], [-0.8, 0.29], [-0.55, 0.22], [-0.1, 0.22]], s * 0.195, 0.14, 0.062);
    const nome = label(root, 'Lambretta', 0.24, 0.045, 'italic bold 44px "Brush Script MT", cursive', '#e9ecee');
    nome.position.set(s * 0.268, 0.32, -0.36);
    nome.rotation.y = s * Math.PI / 2;
    curve(root, M.chiaro, [[s * 0.21, 0.19, 0.02], [s * 0.25, 0.18, -0.25], [s * 0.23, 0.2, -0.52]], 0.03);
  }
  limb(root, M.cromo, [0.19, 0.18, -0.45], [0.27, 0.16, -0.68], 0.014);       // pedivella d'avviamento
  limb(root, M.gomma, [0.25, 0.17, -0.63], [0.31, 0.17, -0.63], 0.022);
  limb(root, M.cromo, [-0.12, 0.17, -0.5], [-0.14, 0.2, -0.86], 0.035);       // marmitta

  // due selle separate
  for (const [y, z] of [[0.715, -0.22], [0.72, -0.52]]) {
    ball(root, M.sella, 0, y, z, 0.13, 0.05, 0.17);
    ball(root, M.sella, 0, y - 0.006, z + 0.12, 0.065, 0.038, 0.08);
    add(root, new THREE.CylinderGeometry(0.02, 0.03, 0.08, 8), M.nero, 0, y - 0.07, z);
  }

  // portapacchi cromato col casco, fanale e targa
  for (const s of [-1, 1]) curve(root, M.cromo, [[s * 0.11, 0.6, -0.68], [s * 0.17, 0.63, -0.8], [s * 0.16, 0.63, -0.94], [s * 0.08, 0.61, -0.99], [0, 0.61, -1]], 0.012);
  for (const s of [-1, 1]) curve(root, M.cromo, [[s * 0.17, 0.63, -0.86], [s * 0.15, 0.54, -0.93], [s * 0.07, 0.5, -0.9]], 0.012);
  limb(root, M.cromo, [-0.17, 0.63, -0.8], [0.17, 0.63, -0.8], 0.01);
  ball(root, M.casco, 0, 0.745, -0.83, 0.13, 0.12, 0.14);
  curve(root, M.cromo, [[-0.118, 0.76, -0.88], [-0.07, 0.775, -0.945], [0, 0.78, -0.972], [0.07, 0.775, -0.945], [0.118, 0.76, -0.88]], 0.007);
  add(root, new THREE.BoxGeometry(0.11, 0.035, 0.025), M.luce, 0, 0.45, -0.94);
  add(root, new THREE.BoxGeometry(0.17, 0.165, 0.008), M.cromo, 0, 0.34, -0.93);
  const targa = label(root, 'XPLORE', 0.155, 0.15, 'bold 68px system-ui, sans-serif', '#15181c', '#f4f4f0');
  targa.position.set(0, 0.34, -0.936);
  targa.rotation.y = Math.PI;

  const posteriore = wheel();
  posteriore.position.set(0, R, -ASSE);
  root.add(posteriore);

  // davanti: tutto quello che gira con il manubrio
  const sterzo = new THREE.Group();
  sterzo.position.set(0, 0, 0.45);
  const front = new THREE.Group();
  front.position.z = -0.45;
  sterzo.add(front);
  root.add(sterzo);
  const anteriore = wheel();
  anteriore.position.set(0, R, ASSE);
  front.add(anteriore);
  // parafango: un guscio a punta sopra la ruota
  const guscio = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const p = guscio.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) p.setX(i, p.getX(i) * (1 - 0.45 * p.getZ(i) ** 2));
  guscio.computeVertexNormals();
  add(front, guscio, M.chiaro, 0, 0.29, ASSE).scale.set(0.135, 0.2, 0.265);
  for (const s of [-1, 1]) limb(front, M.chiaro, [s * 0.075, R, ASSE], [s * 0.075, 0.42, ASSE - 0.07], 0.022);
  limb(front, M.chiaro, [0, 0.4, 0.5], [0, 0.92, 0.37], 0.03);
  // carter del manubrio col faro tondo
  limb(front, M.chiaro, [-0.17, 0.95, 0.34], [0.17, 0.95, 0.34], 0.04);
  ball(front, M.chiaro, 0, 0.955, 0.36, 0.095, 0.078, 0.11);
  add(front, new THREE.CylinderGeometry(0.075, 0.068, 0.07, 28), M.cromo, 0, 0.955, 0.455).rotation.x = Math.PI / 2;
  ball(front, M.vetro, 0, 0.955, 0.487, 0.064, 0.064, 0.018);
  add(front, new THREE.TorusGeometry(0.066, 0.008, 8, 28), M.filo, 0, 0.955, 0.493);
  for (let i = -2; i <= 2; i++) add(front, new THREE.BoxGeometry(0.004, 0.11 - Math.abs(i) * 0.018, 0.004), M.cromo, i * 0.022, 0.955, 0.505 - Math.abs(i) * 0.002);
  for (const s of [-1, 1]) {
    limb(front, M.cromo, [s * 0.16, 0.95, 0.34], [s * 0.25, 0.95, 0.32], 0.018);
    limb(front, M.nero, [s * 0.24, 0.95, 0.323], [s * 0.34, 0.95, 0.3], 0.024);
    curve(front, M.cromo, [[s * 0.2, 0.955, 0.36], [s * 0.27, 0.95, 0.39], [s * 0.35, 0.945, 0.36]], 0.007, 12);
  }
  curve(front, M.cromo, [[0.18, 0.97, 0.33], [0.235, 1.06, 0.35], [0.27, 1.14, 0.33]], 0.007, 12);   // specchietto a sinistra
  ball(front, M.cromo, 0.28, 1.17, 0.33, 0.055, 0.055, 0.018);
  return { root, sterzo, wheels: [posteriore, anteriore] };
}

// gamba in giacca e stivale: anca, ginocchio, caviglia, punta
function gamba(parent, hip, knee, ankle, toe) {
  const g = new THREE.Group();
  limb(g, M.rosso, hip, knee, 0.092, 0.072);
  limb(g, M.rosso, knee, ankle, 0.07, 0.058);
  const low = V(...knee).lerp(V(...ankle), 0.55).toArray();
  limb(g, M.nero, low, ankle, 0.066, 0.064);
  limb(g, M.pelo, V(...knee).lerp(V(...ankle), 0.48).toArray(), V(...knee).lerp(V(...ankle), 0.58).toArray(), 0.078);
  limb(g, M.nero, ankle, toe, 0.064, 0.052);
  parent.add(g);
  return g;
}

function babbo() {
  const g = new THREE.Group();
  // busto un po' piegato in avanti, giacca col bordo di pelo, bottoniera e cintura
  limb(g, M.rosso, [0, 0.89, -0.23], [0, 1.25, -0.14], 0.17, 0.165);
  const hem = add(g, new THREE.CylinderGeometry(0.19, 0.2, 0.06, 24), M.pelo, 0, 0.84, -0.245);
  hem.scale.z = 0.85;
  const belt = add(g, new THREE.CylinderGeometry(0.178, 0.178, 0.07, 24), M.nero, 0, 0.94, -0.218);
  belt.rotation.x = 0.24;
  add(g, new THREE.BoxGeometry(0.08, 0.06, 0.02), M.cromo, 0, 0.945, -0.036).rotation.x = 0.24;
  limb(g, M.pelo, [0, 0.99, -0.042], [0, 1.22, 0.022], 0.028);
  ball(g, M.rosso, 0, 0.82, -0.23, 0.17, 0.11, 0.15);
  // braccia al manubrio con i polsini di pelo e i guanti neri
  for (const s of [-1, 1]) {
    const shoulder = [s * 0.19, 1.27, -0.13], elbow = [s * 0.31, 1.07, 0.04], wrist = [s * 0.3, 0.98, 0.25];
    limb(g, M.rosso, shoulder, elbow, 0.078, 0.06);
    limb(g, M.rosso, elbow, wrist, 0.06, 0.052);
    limb(g, M.pelo, V(...elbow).lerp(V(...wrist), 0.7).toArray(), wrist, 0.064);
    ball(g, M.nero, s * 0.295, 0.965, 0.3, 0.045, 0.042, 0.055);
  }
  // testa: viso generico, barba a ciocche, baffi e cappello con il pompon
  ball(g, M.pelle, 0, 1.48, -0.08, 0.105, 0.125, 0.11);
  ball(g, M.guancia, 0, 1.478, 0.035, 0.022);
  for (const s of [-1, 1]) {
    ball(g, M.nero, s * 0.036, 1.512, 0.016, 0.011);
    ball(g, M.pelo, s * 0.04, 1.54, 0.014, 0.028, 0.01, 0.012);
    curve(g, M.pelo, [[0, 1.452, 0.035], [s * 0.05, 1.445, 0.04], [s * 0.095, 1.462, 0.01]], 0.017, 10);
    ball(g, M.pelo, s * 0.09, 1.44, -0.05, 0.035, 0.06, 0.05);
  }
  ball(g, M.pelo, 0, 1.385, 0.0, 0.09, 0.075, 0.07);
  for (const [x, len, z] of [[-0.075, 0.13, 0.015], [-0.045, 0.2, 0.04], [-0.015, 0.25, 0.055], [0.015, 0.23, 0.06], [0.045, 0.19, 0.04], [0.075, 0.12, 0.015]])
    curve(g, M.pelo, [[x * 0.8, 1.41, z], [x * 1.25, 1.36, z + 0.045], [x * 0.85, 1.4 - len * 0.7, z + 0.04], [x * 1.1, 1.38 - len, z + 0.03]], 0.026, 16);
  ball(g, M.pelo, 0, 1.3, 0.04, 0.085, 0.1, 0.045);
  // riccioli
  for (let i = 0; i < 46; i++) {
    const t = i / 45, a = i * 2.4, w = 0.095 * (1 - 0.65 * t);
    ball(g, M.pelo, Math.sin(a) * w, 1.41 - 0.22 * t, 0.045 + 0.02 * Math.cos(a) + 0.02 * Math.sin(t * 3), 0.027);
  }
  ball(g, M.pelo, 0, 1.47, -0.14, 0.1, 0.09, 0.07);       // capelli
  const fur = add(g, new THREE.TorusGeometry(0.108, 0.032, 10, 28), M.pelo, 0, 1.575, -0.09);
  fur.rotation.x = Math.PI / 2 - 0.12;
  limb(g, M.rosso, [0, 1.59, -0.09], [0.02, 1.71, -0.13], 0.102, 0.052);
  limb(g, M.rosso, [0.02, 1.71, -0.13], [0.15, 1.68, -0.2], 0.052, 0.025);
  ball(g, M.pelo, 0.16, 1.66, -0.21, 0.038);
  // gambe: in marcia sulla pedana, da fermo il destro tocca terra
  gamba(g, [0.1, 0.82, -0.2], [0.2, 0.69, 0.16], [0.17, 0.29, 0.22], [0.17, 0.26, 0.36]);
  const su = gamba(g, [-0.1, 0.82, -0.2], [-0.2, 0.69, 0.16], [-0.17, 0.29, 0.22], [-0.17, 0.26, 0.36]);
  const giu = gamba(g, [-0.1, 0.82, -0.2], [-0.34, 0.54, 0.06], [-0.41, 0.09, 0.04], [-0.43, 0.06, 0.18]);
  su.visible = false;
  return { g, su, giu };
}

// quello che si vede in sella: manubrio col faro, specchietto, guanti e maniche (coordinate dell'occhio)
function cabina() {
  const root = new THREE.Group(), bars = new THREE.Group();
  bars.position.set(0, -0.33, -0.66);
  root.add(bars);
  limb(bars, M.chiaro, [-0.16, 0, 0], [0.16, 0, 0], 0.035);
  ball(bars, M.chiaro, 0, 0.005, -0.04, 0.09, 0.065, 0.11);
  add(bars, new THREE.CylinderGeometry(0.035, 0.035, 0.01, 24), M.cromo, 0, 0.07, -0.02).rotation.x = 0.5;
  const km = label(bars, '125', 0.045, 0.03, 'bold 120px system-ui', '#1b1d21', '#eeeae0');
  km.position.set(0, 0.078, -0.018);
  km.rotation.x = -Math.PI / 2 + 0.5;
  for (const s of [-1, 1]) {
    limb(bars, M.cromo, [s * 0.15, 0, 0], [s * 0.23, 0, 0.012], 0.016);
    limb(bars, M.nero, [s * 0.22, 0, 0.01], [s * 0.31, 0, 0.035], 0.022);
    curve(bars, M.cromo, [[s * 0.18, 0.005, -0.03], [s * 0.25, 0, -0.06], [s * 0.32, -0.005, -0.04]], 0.006, 10);
    ball(bars, M.nero, s * 0.27, 0.014, 0.04, 0.045, 0.035, 0.05);
    limb(bars, M.pelo, [s * 0.285, 0.005, 0.09], [s * 0.31, -0.015, 0.14], 0.045);
    limb(bars, M.rosso, [s * 0.31, -0.015, 0.14], [s * 0.41, -0.09, 0.33], 0.04, 0.055);
  }
  curve(bars, M.cromo, [[-0.17, 0.02, -0.02], [-0.22, 0.09, -0.03], [-0.25, 0.14, -0.04]], 0.006, 10);
  ball(bars, M.casco, -0.255, 0.165, -0.04, 0.045, 0.045, 0.008);
  add(bars, new THREE.TorusGeometry(0.046, 0.006, 8, 28), M.cromo, -0.255, 0.165, -0.035);
  root.visible = false;
  return { root, bars };
}

export class Babbo extends Ride {
  constructor(city, scene) {
    super(city, scene);
    // dietro: si parte guardandolo da fuori
    Object.assign(this, { eye: 1.52, chase: { dist: 4.2, height: 1.7 }, drives: true, skids: true, dietro: true, drift: 0, loose: 0 });
    this.marks = new Skid(city, scene, [[0, -ASSE]], 0.09);
    this.tilt = new THREE.Group();
    this.model.root.add(this.tilt);
    this.scooter = scooter();
    this.santa = babbo();
    this.tilt.add(this.scooter.root, this.santa.g);
    const c = cabina();
    this.cabin = c.root;
    this.bars = c.bars;
  }

  place(x, z, heading) {
    Object.assign(this, { x, z, heading, speed: 0, steer: 0, drift: 0, loose: 0, lean: 0 });
    this.marks.lift();
    this.sync();
  }

  update(dt, input) {
    // passi corti, sennò col tempo accelerato si salterebbero i muri
    const passi = Math.min(8, Math.max(1, Math.ceil(Math.abs(this.speed) * dt / 0.4)));
    for (let i = 0; i < passi; i++) this.passo(dt / passi, input);
  }

  passo(dt, input) {
    const city = this.city, v = this.speed;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const slope = Math.max(-0.15, Math.min(0.15, (city.height(this.x + fx * 4, this.z + fz * 4) - city.height(this.x - fx * 4, this.z - fz * 4)) / 8));
    const [avanti, massima] = VELOCITA.babbo[input.slow ? 'piano' : 'vera'];
    let next = v;
    if (input.hand) next = v;
    else if (input.pedal) {
      const top = input.sprint ? massima : avanti * (input.gas ?? 1);
      next = v < 0 ? Math.min(0, v + 8 * dt) : v > top ? Math.max(top, v - 3 * dt)
        : Math.min(top, v + (input.sprint ? 3 : 2.2) * (1 - v / (top * 1.15)) * dt);
    }
    else if (input.brake) next = v > 0.1 ? Math.max(0, v - 6 * dt) : Math.max(-1.4, v - 2 * dt);
    else if (input.aria) next = v;
    else next = Math.abs(v) < 0.3 && Math.abs(slope) < 0.05 ? 0 : v - Math.sign(v) * (FRENO_MOTORE.babbo + 0.0015 * v * v) * dt - slope * G * 0.4 * dt;
    this.speed = Math.max(-1.4, Math.min(VELOCITA.babbo.vera[1], next));
    this.steer += (input.steer - this.steer) * Math.min(1, dt * 7);
    const s = this.speed;
    const yaw = this.steer * Math.min(1.6, 7 / Math.max(Math.abs(s), 0.1)) * Math.min(1, Math.abs(s) / 2) * Math.sign(s);
    const travel = slide(this, dt, input, yaw, DERAPATA);
    const piega = this.loose ? this.steer * 0.3 : Math.max(-0.6, Math.min(0.6, Math.atan(s * yaw / G) * 0.9));
    this.lean += (piega - this.lean) * Math.min(1, dt * 6);
    const px = this.x, pz = this.z;
    this.x += Math.sin(travel) * this.speed * dt;
    this.z += Math.cos(travel) * this.speed * dt;
    Bike.prototype.collide.call(this, travel);
    if (city.inPortico?.(this.x, this.z) && !city.inPortico(px, pz) && !city.onRoad(this.x, this.z)) { this.x = px; this.z = pz; this.speed *= -0.2; }
    this.distance += Math.hypot(this.x - px, this.z - pz);
    if (Math.abs(this.speed) > 1.5 && (input.hand || Math.abs(this.drift) > 0.15)) this.marks.draw(this.x, this.z, this.heading);
    else this.marks.lift();
    for (const [i, w] of this.scooter.wheels.entries()) if (i || !input.hand) w.rotation.x += s * dt / R;
    this.sync(slope);
  }

  sync(slope = 0) {
    this.object.position.set(this.x, this.city.height(this.x, this.z), this.z);
    this.object.rotation.y = this.heading;
    this.tilt.rotation.set(-Math.atan(slope), 0, this.lean, 'YXZ');
    const fermo = Math.abs(this.speed) < 0.4;
    this.santa.giu.visible = fermo;
    this.santa.su.visible = !fermo;
    this.scooter.sterzo.rotation.y = -this.steer * 0.4;
    this.bars.rotation.y = -this.steer * 0.35;
  }
}
