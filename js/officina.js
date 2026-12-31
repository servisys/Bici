// L’officina dei mezzi: materiali che riflettono il cielo, carrozzerie a sezioni (curve vere),
// tubi e ruote. I pezzi con lo stesso materiale si fondono in uno, per non pesare sul telefono.
import * as THREE from '../vendor/three.module.min.js';

let cielo = null;
const tutti = [];

// un ambiente finto (cielo sfumato, orizzonte, terra, due lampi di luce) da specchiare su vernici,
// vetri e cromature; va chiamato una volta, col renderer
export function riflessi(renderer) {
  const scena = new THREE.Scene(), g = new THREE.SphereGeometry(20, 32, 24), p = g.attributes.position;
  const su = new THREE.Color('#5d8fd6'), orizzonte = new THREE.Color('#eef2f6'), case_ = new THREE.Color('#8d7f70'), terra = new THREE.Color('#45423d');
  const c = [], k = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 20;
    if (y > 0) k.copy(orizzonte).lerp(su, Math.min(1, y * 1.6));
    else k.copy(case_).lerp(terra, Math.min(1, -y * 3));
    c.push(k.r, k.g, k.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  scena.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [x, y, z, w, h, f] of [[9, 9, 6, 6, 6, 5], [-12, 5, -4, 10, 2, 2.5], [2, 14, -8, 12, 3, 2]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(f, f, f), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scena.add(m);
  }
  // tutto intorno case e alberi: senza un profilo netto la vernice sembra plastica
  let seme = 7;
  const caso = () => (seme = seme * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 44; i++) {
    const a = (i + caso() * 0.6) / 44 * Math.PI * 2, alta = 1 + caso() * 3.6, verde = caso() < 0.3;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.4 + caso() * 2, alta), new THREE.MeshBasicMaterial({ color: verde ? '#3d4a2c' : ['#c9b79c', '#8b7563', '#e1d8c6', '#77695f', '#a9674f'][Math.floor(caso() * 5)], side: THREE.DoubleSide }));
    m.position.set(Math.sin(a) * 18, alta / 2 - 0.4, Math.cos(a) * 18);
    m.lookAt(0, m.position.y, 0);
    scena.add(m);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  cielo = pm.fromScene(scena, 0.008).texture;
  pm.dispose();
}
// il cielo del momento (js/aria.js) al posto di quello disegnato
export function nuovoCielo(texture) {
  cielo = texture;
  for (const [m] of tutti) m.envMap = texture;
}

// di notte i riflessi si spengono con la luce
export function luceRiflessi(k) {
  for (const [m, base] of tutti) m.envMapIntensity = base * Math.max(0.12, Math.min(1, k));
}
// un materiale venuto da fuori (modelli .glb) che deve specchiare il cielo come gli altri
export function con(m, forza = 1) {
  m.envMap = cielo;
  m.envMapIntensity = forza;
  tutti.push([m, forza]);
  return m;
}
export const vernice = (color, extra) => con(new THREE.MeshPhysicalMaterial({ color, metalness: 0.35, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.08, ...extra }), 0.9);
export const cromo = (color = '#d8dde2', roughness = 0.16) => con(new THREE.MeshStandardMaterial({ color, metalness: 1, roughness }), 1.1);
export const metallo = (color = '#8d939a') => con(new THREE.MeshStandardMaterial({ color, metalness: 0.85, roughness: 0.42 }), 0.8);
export const plastica = (color = '#1c1e22') => con(new THREE.MeshStandardMaterial({ color, metalness: 0, roughness: 0.6 }), 0.5);
export const gomma = (color = '#17181a') => new THREE.MeshStandardMaterial({ color, roughness: 0.92 });
export const vetro = (color = '#8fb4cc', opacity = 0.32) => con(new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.04, transparent: true, opacity, depthWrite: false }), 1.6);
export const fanale = (color, acceso = 0.55) => con(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: acceso, roughness: 0.15, metalness: 0.2 }), 0.8);

// ---- forme
const V = p => new THREE.Vector3(...p), Y = new THREE.Vector3(0, 1, 0);
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

// carrozzeria a sezioni lungo z. Ogni sezione: [z, mezza larghezza, y sotto, y sopra, squadratura].
// Fra una sezione e l’altra la forma è morbida; taglio(z, y0) può alzare il fondo (passaruota)
export function guscio(sezioni, { passi = 6, giro = 32, taglio } = {}) {
  const S = [];
  for (let i = 0; i + 1 < sezioni.length; i++) {
    const [a, b, c, d] = [sezioni[Math.max(0, i - 1)], sezioni[i], sezioni[i + 1], sezioni[Math.min(sezioni.length - 1, i + 2)]];
    for (let k = 0; k < passi; k++) S.push(b.map((_, j) => j === 0 ? b[0] + (c[0] - b[0]) * k / passi : cr(a[j] ?? 4, b[j] ?? 4, c[j] ?? 4, d[j] ?? 4, k / passi)));
  }
  S.push(sezioni.at(-1));
  const pos = [], idx = [];
  for (const [z, w, y0s, y1, n = 4] of S) {
    const y0 = taglio ? Math.min(y1 - 0.03, taglio(z, y0s)) : y0s, m = (y0 + y1) / 2, h = (y1 - y0) / 2;
    for (let i = 0; i < giro; i++) {
      const t = i / giro * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      pos.push(w * Math.sign(c) * Math.abs(c) ** (2 / n), m + h * Math.sign(s) * Math.abs(s) ** (2 / n), z);
    }
  }
  for (let i = 0; i + 1 < S.length; i++)
    for (let k = 0; k < giro; k++) {
      const a = i * giro + k, b = i * giro + (k + 1) % giro, c = a + giro, d = b + giro;
      idx.push(a, b, d, a, d, c);
    }
  // i due tappi hanno vertici propri, per lo spigolo netto
  for (const [i, verso] of [[0, -1], [S.length - 1, 1]]) {
    const base = pos.length / 3;
    for (let k = 0; k < giro; k++) pos.push(pos[(i * giro + k) * 3], pos[(i * giro + k) * 3 + 1], pos[(i * giro + k) * 3 + 2]);
    let cy = 0;
    for (let k = 0; k < giro; k++) cy += pos[(base + k) * 3 + 1] / giro;
    pos.push(0, cy, S[i][0]);
    for (let k = 0; k < giro; k++) {
      const a = base + k, b = base + (k + 1) % giro, o = base + giro;
      verso > 0 ? idx.push(o, a, b) : idx.push(o, b, a);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function tra(a, b, r, r1 = r, lati = 10) {
  const A = V(a), d = V(b).sub(A), l = d.length();
  return new THREE.CylinderGeometry(r1, r, l, lati).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.normalize())).translate(...A.addScaledVector(d, l / 2).toArray());
}
export const curva = (punti, r, lati = 8, seg = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(punti.map(V)), seg, r, lati);
export const cassa = (x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx || ry || rz) g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)));
  return g.translate(x, y, z);
};
export const palla = (x, y, z, rx, ry = rx, rz = rx, a = 16, b = 12) => new THREE.SphereGeometry(1, a, b).scale(rx, ry, rz).translate(x, y, z);

// raccoglie [materiale → geometrie] e ne fa una mesh per materiale
export class Pezzi {
  constructor() { this.m = new Map(); }
  add(mat, ...geo) {
    if (!this.m.has(mat)) this.m.set(mat, []);
    this.m.get(mat).push(...geo);
    return this;
  }
  in(parent) {
    for (const [mat, lista] of this.m) {
      const pos = [], nor = [];
      for (const g0 of lista) {
        const g = g0.index ? g0.toNonIndexed() : g0;
        for (const v of g.attributes.position.array) pos.push(v);
        for (const v of g.attributes.normal.array) nor.push(v);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = !mat.transparent;
      parent.add(mesh);
    }
    return parent;
  }
}

// gomma dal fianco tondo, attorno all’asse x
export function pneumatico(r, largo, cerchio, lati = 40) {
  const h = largo / 2, p = [[cerchio, -h * 0.85], [cerchio + (r - cerchio) * 0.6, -h], [r - 0.012, -h * 0.82], [r, -h * 0.45], [r, h * 0.45], [r - 0.012, h * 0.82], [cerchio + (r - cerchio) * 0.6, h], [cerchio, h * 0.85]];
  return new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), lati).rotateZ(Math.PI / 2);
}
export const anello = (r, t, x = 0, lati = 40) => new THREE.TorusGeometry(r, t, 8, lati).rotateY(Math.PI / 2).translate(x, 0, 0);
export const disco = (r, largo, x = 0, lati = 28) => new THREE.CylinderGeometry(r, r, largo, lati).rotateZ(Math.PI / 2).translate(x, 0, 0);

// una targhetta disegnata
export function targa(testo, w, h, fondo = '#f4f5f6', inchiostro = '#14171c') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = Math.round(256 * h / w);
  const g = c.getContext('2d');
  g.fillStyle = fondo; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = inchiostro; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${c.height * 0.72}px system-ui, sans-serif`;
  g.fillText(testo, c.width / 2, c.height * 0.54, c.width * 0.94);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t }));
}

// il gomito (o il ginocchio) fra due punti, con le lunghezze vere, piegato verso "fuori"
export function giunto(a, b, l1, l2, fuori) {
  const A = V(a), d = V(b).sub(A), l = Math.min(d.length(), l1 + l2 - 1e-3);
  d.normalize();
  const x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const f = V(fuori);
  f.addScaledVector(d, -f.dot(d)).normalize();
  return A.addScaledVector(d, x).addScaledVector(f, h).toArray();
}
