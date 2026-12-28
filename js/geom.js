// Utilità per costruire le forme: triangoli, prismi, solidi di rotazione.
import * as THREE from '../vendor/three.module.min.js';
import { LEGGERA } from './leggera.js';

export const hash = (x, z) => Math.abs(Math.floor(x * 7.31 + z * 13.77));
export const rgb = c => new THREE.Color(c);

// (una funzione sola per tutti: questa geometria non si ricarica più dopo dispose)
function butta() { this.array = null; }
// se il telefono perde la scheda grafica (succede tornando al gioco) non si può ricaricarla: si riapre
globalThis.document?.addEventListener('webglcontextrestored', () => location.reload(), true);

const chiesta = new URLSearchParams(globalThis.location?.search ?? '');
const INDICI = LEGGERA || chiesta.get('fps') === '1';

export class Mesh {  // accumulatore di triangoli con colore per vertice
  constructor() { this.p = []; this.c = []; this.uv = []; }
  get empty() { return !this.p.length; }
  tri(a, b, c, color, uv = [0, 0, 0, 0, 0, 0], colors) {
    this.p.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) {
      const k = colors ? colors[i] : color;
      this.c.push(k.r, k.g, k.b);
    }
    this.uv.push(...uv);
  }
  // Triangolo di un piano (tetto, terrazza) con la faccia in su: il verso conta per le ombre,
  // se guarda in giù il piano risulta tutto in ombra di sé stesso
  top(a, b, c, color, uv = [0, 0, 0, 0, 0, 0]) {
    if ((b[2] - a[2]) * (c[0] - a[0]) < (b[0] - a[0]) * (c[2] - a[2]))
      return this.tri(a, c, b, color, [uv[0], uv[1], uv[4], uv[5], uv[2], uv[3]]);
    this.tri(a, b, c, color, uv);
  }
  // Parete verticale da p a q ({x,y} = piano x,z), da y0 a y1; "low" scurisce la base
  wall(p, q, y0, y1, color, u0 = 0, u1 = 1, v0 = 0, v1 = 1, low = color) {
    const a = [p.x, y0, p.y], b = [q.x, y0, q.y], c = [q.x, y1, q.y], d = [p.x, y1, p.y];
    this.tri(a, b, c, color, [u0, v0, u1, v0, u1, v1], [low, low, color]);
    this.tri(a, c, d, color, [u0, v0, u1, v1, u0, v1], [low, color, color]);
  }
  quad(a, b, c, d, color, uv = [0, 0, 1, 0, 1, 1, 0, 1]) {
    this.tri(a, b, c, color, [uv[0], uv[1], uv[2], uv[3], uv[4], uv[5]]);
    this.tri(a, c, d, color, [uv[0], uv[1], uv[4], uv[5], uv[6], uv[7]]);
  }
  // Lo stesso mucchio spezzato a quadrati di "lato" metri (versione leggera: si possono spegnere
  // quelli lontani e la scheda grafica salta quelli fuori dall'inquadratura)
  zone(lato) {
    const fatte = new Map(), { p, c, uv } = this;
    for (let t = 0, n = p.length / 9; t < n; t++) {
      const k = `${Math.floor((p[t * 9] + p[t * 9 + 3] + p[t * 9 + 6]) / 3 / lato)},${Math.floor((p[t * 9 + 2] + p[t * 9 + 5] + p[t * 9 + 8]) / 3 / lato)}`;
      let m = fatte.get(k);
      if (!m) fatte.set(k, m = new Mesh());
      for (let i = t * 9; i < t * 9 + 9; i++) { m.p.push(p[i]); m.c.push(c[i]); }
      for (let i = t * 6; i < t * 6 + 6; i++) m.uv.push(uv[i]);
    }
    return [...fatte.values()];
  }
  // I triangoli più piccoli di "area" passano in "minuti"; torna quello che resta
  senzaMinuti(area, minuti) {
    const resto = new Mesh(), { p, c, uv } = this;
    for (let t = 0, n = p.length / 9; t < n; t++) {
      const i = t * 9, ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
      const m = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2 < area ? minuti : resto;
      for (let k = i; k < i + 9; k++) { m.p.push(p[k]); m.c.push(c[k]); }
      for (let k = t * 6; k < t * 6 + 6; k++) m.uv.push(uv[k]);
    }
    return resto;
  }
  // Gli angoli doppi di uno stesso muro (stesso punto, colore, immagine e faccia) si mandano una
  // volta sola: si guardano solo i sei appena scritti, che basta per i riquadri. Immagine identica
  indicizza(g) {
    const nomi = ['position', 'color', 'uv', 'normal'], da = nomi.map(k => g.attributes[k]);
    const a = da.map(x => x.array), l = da.map(x => x.itemSize), idx = new Uint32Array(da[0].count);
    let n = 0;
    for (let i = 0; i < idx.length; i++) {
      let v = -1;
      for (let w = n - 1; v < 0 && w >= 0 && w >= n - 6; w--) {
        v = w;
        for (let j = 0; v >= 0 && j < 4; j++) for (let c = 0; c < l[j]; c++) if (a[j][i * l[j] + c] !== a[j][w * l[j] + c]) { v = -1; break; }
      }
      if (v < 0) {
        v = n++;
        for (let j = 0; j < 4; j++) for (let c = 0; c < l[j]; c++) a[j][v * l[j] + c] = a[j][i * l[j] + c];
      }
      idx[i] = v;
    }
    nomi.forEach((k, j) => g.setAttribute(k, new THREE.BufferAttribute(a[j].slice(0, n * l[j]), l[j])));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  build(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    // Passati alla scheda grafica, i numeri nella memoria della pagina non servono più (a Udine
    // sono un paio di centinaia di MB). Il volume che li contiene si calcola prima
    g.computeBoundingSphere();
    g.computeBoundingBox();
    // nella versione leggera (le forme che aggiungono altri dati, come le facciate, restano com'erano)
    if (INDICI && this.constructor === Mesh && this.p.length > 900) { this.indicizza(g); g.index.onUpload(butta); }
    for (const a of Object.values(g.attributes)) a.onUpload(butta);
    const m = new THREE.Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

// I pezzi fermi dentro "radice" diventano un disegno per materiale invece di uno a pezzo (ogni disegno
// costa, anche se è un bullone). Restano solo quelli visibili; chi si muove va tenuto fuori
export function compatta(radice) {
  radice.updateMatrixWorld(true);
  const inversa = radice.matrixWorld.clone().invert(), gruppi = new Map();
  radice.traverseVisible(m => {
    if (!m.isMesh) return;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(inversa.clone().multiply(m.matrixWorld));
    if (!gruppi.has(m.material)) gruppi.set(m.material, []);
    gruppi.get(m.material).push(g);
  });
  radice.clear();
  for (const [material, pezzi] of gruppi) {
    const g = new THREE.BufferGeometry();
    for (const [nome, lato] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      const dati = new Float32Array(pezzi.reduce((s, p) => s + p.attributes.position.count * lato, 0));
      let da = 0;
      for (const p of pezzi) { if (p.attributes[nome]) dati.set(p.attributes[nome].array, da); da += p.attributes.position.count * lato; }
      g.setAttribute(nome, new THREE.BufferAttribute(dati, lato));
    }
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = true;
    radice.add(mesh);
  }
}

// Orienta l'anello in modo che le facce dei muri guardino all'esterno (per il
// contorno) o verso il cortile (per i buchi)
export function oriented(ring, hole) {
  const pts = [];
  for (let i = 0; i < ring.length; i += 2) pts.push(new THREE.Vector2(ring[i], ring[i + 1]));
  if (THREE.ShapeUtils.isClockWise(pts) === hole) pts.reverse();
  return pts;
}

function segmentsCross(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

// Contorno rientrato di "d" metri, o null se la pianta è troppo stretta
export function inset(pts, d) {
  const n = pts.length, out = [];
  // normale verso l'interno: dipende dal verso dell'anello
  const s = THREE.ShapeUtils.area(pts) > 0 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n], p = pts[i], b = pts[(i + 1) % n];
    const e1 = p.clone().sub(a).normalize(), e2 = b.clone().sub(p).normalize();
    const n1 = new THREE.Vector2(-e1.y * s, e1.x * s), n2 = new THREE.Vector2(-e2.y * s, e2.x * s);
    const m = n1.clone().add(n2);
    const k = d / Math.max(0.35, 1 + n1.dot(n2));
    out.push(p.clone().addScaledVector(m, k));
  }
  for (let i = 0; i < n; i++) {
    // un lato che si capovolge o due lati che si incrociano = rientro impossibile
    const a = out[i], b = out[(i + 1) % n];
    if (b.clone().sub(a).dot(pts[(i + 1) % n].clone().sub(pts[i])) < 0) return null;
    for (let j = i + 2; j < n; j++)
      if (!(i === 0 && j === n - 1) && segmentsCross(a, b, out[j], out[(j + 1) % n])) return null;
  }
  return out;
}

// Tetto in coppi a falde su una pianta qualsiasi (con cornicione sporgente)
export function roof(mesh, plain, outer, holes, top, color, { depth = 3.6, slope = 0.42, eave = 0.45 } = {}) {
  const tile = (a, b, c, d) => {
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]) / 2.4;
    const run = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / 2.4;
    mesh.quad(a, b, c, d, color, [0, 0, len, 0, len, run, 0, run]);
  };
  const flat = (ring, hs, y) => {
    const all = ring.concat(...hs);
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(ring, hs))
      mesh.top([all[i].x, y, all[i].y], [all[j].x, y, all[j].y], [all[k].x, y, all[k].y], color,
        [all[i].x / 2.4, all[i].y / 2.4, all[j].x / 2.4, all[j].y / 2.4, all[k].x / 2.4, all[k].y / 2.4]);
  };
  let inner = null, d = depth;
  if (!holes.length && outer.length <= 40) while (d > 0.8 && !(inner = inset(outer, d))) d *= 0.65;
  const out = eave ? inset(outer, -eave) || outer : outer;
  const under = color.clone().multiplyScalar(0.45);
  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length;
    const P = v => [v.x, top, v.y];
    if (eave) plain.quad(P(outer[i]), P(out[i]), P(out[j]), P(outer[j]), under);
    if (inner) {
      const I = v => [v.x, top + d * slope, v.y];
      tile(P(out[i]), P(out[j]), I(inner[j]), I(inner[i]));
    }
  }
  if (inner) flat(inner, [], top + d * slope);
  else flat(outer, holes, top + 0.05);
}

// Solido di rotazione (cupole, colonne, fusti): profilo [[raggio, quota], ...]
export function lathe(mesh, x, z, y, profile, color, sides = 16, turn = 0) {
  for (let k = 0; k + 1 < profile.length; k++) {
    const [r0, h0] = profile[k], [r1, h1] = profile[k + 1];
    for (let i = 0; i < sides; i++) {
      const a = turn + i / sides * Math.PI * 2, b = turn + (i + 1) / sides * Math.PI * 2;
      const P = (r, h, t) => [x + Math.cos(t) * r, y + h, z + Math.sin(t) * r];
      mesh.quad(P(r0, h0, b), P(r0, h0, a), P(r1, h1, a), P(r1, h1, b), color);
    }
  }
}

export function box(mesh, x, y, z, w, h, d, color, angle = 0) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]
    .map(([u, v]) => new THREE.Vector2(x + u * c - v * s, z + u * s + v * c));
  const ring = oriented(pts.flatMap(p => [p.x, p.y]), false);
  for (let i = 0; i < 4; i++) mesh.wall(ring[i], ring[(i + 1) % 4], y, y + h, color);
  mesh.quad(...ring.map(p => [p.x, y + h, p.y]), color);
  mesh.quad(...ring.map(p => [p.x, y, p.y]).reverse(), color);
}
