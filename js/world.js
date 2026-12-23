// Disegno della città a "tasselli" di 250 m, creati solo attorno al giocatore.
import * as THREE from '../vendor/three.module.min.js';

const CHUNK = 250;
const VIEW = 750;      // raggio dei tasselli visibili
const SHARP = 260;     // entro questo raggio il suolo è ad alta risoluzione
const HUGE = 90;       // lato oltre il quale un edificio non segue i tasselli

const AREA_COLORS = {
  green: '#7fa65a', wood: '#557f45', field: '#b7ab6c', paved: '#b9b2a6',
  pitch: '#6c9c63', water: '#5b93b8',
};
// colore, bordo, per tipo di strada (vedi ROADS in tools/build_udine.py)
const ROAD_STYLE = [
  ['#4b4d52', '#d9d5cc'], ['#55575c', '#d9d5cc'], ['#66686c', '#cbc6bb'], ['#7d7b77', null],
  ['#c9bba6', '#a5977f'], ['#cfc6b4', null], ['#a89a86', null], ['#a85a48', null], ['#b39b74', null],
];
const WALL_COLORS = ['#e8c9a0', '#e2a77c', '#efe0bd', '#d9896a', '#f0d294', '#e9ded0',
  '#cfae8e', '#f2e8d5', '#d8b4a0', '#c9d0c0'].map(c => new THREE.Color(c));
const ROOF_COLORS = ['#a84f35', '#b5613f', '#98472f', '#a96a4a'].map(c => new THREE.Color(c));
const KIND = {
  church: new THREE.Color('#e6dccb'), work: new THREE.Color('#c3c6c8'),
  shed: new THREE.Color('#b8a893'), loggia: new THREE.Color('#f1d9cf'),
  stripe: new THREE.Color('#c9776a'), castle: new THREE.Color('#d9c29a'),
  flat: new THREE.Color('#9d9890'),
};

const hash = (x, z) => Math.abs(Math.floor(x * 7.3 + z * 13.7));

function facadeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#d8d4cd'; g.fillRect(0, 122, 128, 6);          // marcapiano
  g.fillStyle = '#6f7f66'; g.fillRect(24, 30, 20, 66); g.fillRect(84, 30, 20, 66); // scuri
  g.fillStyle = '#e9e5de'; g.fillRect(42, 26, 44, 74);          // cornice
  g.fillStyle = '#3d4a58'; g.fillRect(47, 31, 34, 64);          // vetro
  g.fillStyle = '#e9e5de'; g.fillRect(62, 31, 4, 64); g.fillRect(47, 56, 34, 4);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

class Mesh {  // accumulatore di triangoli con colore per vertice
  constructor() { this.p = []; this.c = []; this.uv = []; }
  tri(a, b, c, color, uv) {
    this.p.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.c.push(color.r, color.g, color.b);
    if (uv) this.uv.push(...uv);
  }
  build(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.uv.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    return new THREE.Mesh(g, material);
  }
}

// Orienta l'anello in modo che le facce dei muri guardino all'esterno
function oriented(ring, hole) {
  const pts = [];
  for (let i = 0; i < ring.length; i += 2) pts.push(new THREE.Vector2(ring[i], ring[i + 1]));
  if (THREE.ShapeUtils.isClockWise(pts) !== hole) pts.reverse();
  return pts;
}

// Rettangolo minimo che contiene la pianta, per i tetti a falde
function hipFrame(pts) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = a.distanceTo(b);
    if (len < 1) continue;
    const u = new THREE.Vector2((b.x - a.x) / len, (b.y - a.y) / len), v = new THREE.Vector2(-u.y, u.x);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of pts) {
      const s = p.dot(u), t = p.dot(v);
      u0 = Math.min(u0, s); u1 = Math.max(u1, s); v0 = Math.min(v0, t); v1 = Math.max(v1, t);
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, u, v, u0, u1, v0, v1 };
  }
  return best;
}

export class World {
  constructor(city, scene) {
    this.city = city;
    this.scene = scene;
    this.chunks = new Map();
    this.index = new Map();
    this.wallMat = new THREE.MeshLambertMaterial({ map: facadeTexture(), vertexColors: true });
    this.roofMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.trunkGeo = new THREE.CylinderGeometry(0.15, 0.22, 2.4, 5).translate(0, 1.2, 0);
    this.crownGeo = new THREE.IcosahedronGeometry(1.9, 0).translate(0, 3.6, 0);
    this.trunkMat = new THREE.MeshLambertMaterial({ color: '#6b4f37' });
    this.crownMat = new THREE.MeshLambertMaterial({ color: '#4f7d3c', flatShading: true });
    this.sort();
  }

  // Assegna ogni elemento ai tasselli che tocca
  sort() {
    const put = (box, margin, list, item) => {
      for (let i = Math.floor((box[0] - margin) / CHUNK); i <= Math.floor((box[2] + margin) / CHUNK); i++)
        for (let j = Math.floor((box[1] - margin) / CHUNK); j <= Math.floor((box[3] + margin) / CHUNK); j++)
          this.cell(i, j)[list].push(item);
    };
    const c = this.city;
    // Ogni edificio sta in un solo tassello. Quelli molto lunghi sporgerebbero
    // da un tassello rimosso mentre sono ancora in vista: restano sempre disegnati.
    const huge = [];
    for (const b of c.buildings) {
      if (Math.max(b.box[2] - b.box[0], b.box[3] - b.box[1]) > HUGE) huge.push(b);
      else this.cell(Math.floor(b.rings[0][0] / CHUNK), Math.floor(b.rings[0][1] / CHUNK)).buildings.push(b);
    }
    this.addBuildings(huge, this.scene);
    for (const a of c.areas) put(a.box, 0, 'areas', a);
    for (const r of c.roads) put(r.box, 8, 'roads', r);
    for (const w of c.waterways) put(w.box, 8, 'water', w);
    for (const r of c.rails) put(r.box, 3, 'rails', r);
    for (let i = 0; i < c.trees.length; i += 2)
      this.cell(Math.floor(c.trees[i] / CHUNK), Math.floor(c.trees[i + 1] / CHUNK)).trees.push([c.trees[i], c.trees[i + 1]]);
  }

  cell(i, j) {
    const k = `${i},${j}`;
    let c = this.index.get(k);
    if (!c) this.index.set(k, c = { i, j, buildings: [], areas: [], roads: [], water: [], rails: [], trees: [] });
    return c;
  }

  paint(data, size) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d');
    g.fillStyle = '#a3a184'; g.fillRect(0, 0, size, size);
    const s = size / CHUNK;
    g.setTransform(s, 0, 0, s, -data.i * CHUNK * s, -data.j * CHUNK * s);
    const trace = (pts, close) => {
      g.moveTo(pts[0], pts[1]);
      for (let k = 2; k < pts.length; k += 2) g.lineTo(pts[k], pts[k + 1]);
      if (close) g.closePath();
    };
    const order = ['field', 'green', 'wood', 'paved', 'pitch', 'water'];
    for (const a of [...data.areas].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))) {
      g.fillStyle = AREA_COLORS[a.kind];
      g.beginPath();
      for (const r of a.rings) trace(r, true);
      g.fill('evenodd');
    }
    g.lineJoin = g.lineCap = 'round';
    const stroke = (pts, width, color) => {
      g.strokeStyle = color; g.lineWidth = width;
      g.beginPath(); trace(pts); g.stroke();
    };
    for (const w of data.water) stroke(w.pts, w.w, AREA_COLORS.water);
    const roads = [...data.roads].sort((a, b) => a.bridge - b.bridge || b.type - a.type);
    for (const r of roads) if (ROAD_STYLE[r.type][1]) stroke(r.pts, r.w + 1.6, ROAD_STYLE[r.type][1]);
    for (const r of roads) stroke(r.pts, r.w, ROAD_STYLE[r.type][0]);
    g.setLineDash([3, 4]);
    for (const r of roads) if (r.type < 3 && r.w >= 7) stroke(r.pts, 0.18, '#e8e6df');
    g.setLineDash([0.5, 0.5]);
    for (const r of roads) if (r.type === 6) stroke(r.pts, r.w, '#776a58');
    g.setLineDash([]);
    for (const r of data.rails) { stroke(r.pts, 3, '#8a7f72'); stroke(r.pts, 1.5, '#4a4540'); stroke(r.pts, 1.1, '#8a7f72'); }
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.flipY = false;
    return t;
  }

  ground(data) {
    const n = 10, step = CHUNK / n, pos = [], uv = [], idx = [];
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const x = data.i * CHUNK + i * step, z = data.j * CHUNK + j * step;
        pos.push(x, this.city.height(x, z), z);
        uv.push(i / n, j / n);
      }
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return new THREE.Mesh(g, new THREE.MeshLambertMaterial());
  }

  building(b, walls, roofs) {
    const rings = b.rings.map((r, i) => oriented(r, i > 0));
    let lo = Infinity, hi = -Infinity;
    for (const p of rings[0]) {
      const y = this.city.height(p.x, p.y);
      lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    const seed = hash(b.rings[0][0], b.rings[0][1]);
    const color = [WALL_COLORS[seed % WALL_COLORS.length], KIND.church, KIND.work, KIND.shed, KIND.loggia, KIND.castle][b.kind];
    // l'altezza nei dati arriva al colmo: per i tetti in coppi la gronda sta più in basso
    const monument = b.kind === 1 || b.kind === 5;
    const pitched = (b.kind === 0 || monument) && (monument || b.h <= 20);
    const eaves = pitched ? Math.max(2.8, b.h - 2) : b.h;
    // chiese e castello hanno piani alti e poche finestre
    const storey = monument ? 6.5 : 3.1, bay = monument ? 6 : 3.4;
    const top = hi + eaves, floors = Math.max(1, Math.round(eaves / storey));
    for (const ring of rings)
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i], q = ring[(i + 1) % ring.length];
        const len = p.distanceTo(q), bays = len < 2 ? 0 : Math.round(len / bay) || 1;
        const quad = (y0, y1, col, v0, v1) => {
          const u = b.kind === 2 || b.kind === 3 ? 0 : bays;   // capannoni senza finestre
          walls.tri([p.x, y0, p.y], [q.x, y0, q.y], [q.x, y1, q.y], col, [0, v0, u, v0, u, v1]);
          walls.tri([p.x, y0, p.y], [q.x, y1, q.y], [p.x, y1, p.y], col, [0, v0, u, v1, 0, v1]);
        };
        if (b.kind === 4) {   // Loggia del Lionello: fasce bianche e rosa
          const bands = 14, h = (top - lo) / bands;
          for (let k = 0; k < bands; k++) quad(lo + k * h, lo + (k + 1) * h, k % 2 ? KIND.stripe : KIND.loggia, 0.02, 0.02);
        } else quad(lo, top, color, -(hi - lo) / storey, floors);
      }

    const outer = rings[0], holes = rings.slice(1);
    const roof = ROOF_COLORS[seed % ROOF_COLORS.length];
    const faces = THREE.ShapeUtils.triangulateShape(outer, holes);
    const all = outer.concat(...holes);
    const area = Math.abs(THREE.ShapeUtils.area(outer));
    const tiled = pitched && (monument || area < 900);
    const f = tiled && !monument && !holes.length && outer.length <= 12 ? hipFrame(outer) : null;
    if (f && area / f.area > 0.82) {
      // tetto a quattro falde sul rettangolo che contiene la pianta
      let { u, v, u0, u1, v0, v1 } = f;
      if (v1 - v0 > u1 - u0) [u, v, u0, u1, v0, v1] = [v, u, v0, v1, u0, u1];
      const half = (v1 - v0) / 2, mid = (v0 + v1) / 2, rise = Math.min(2.6, half * 0.5);
      const at = (s, t, y) => [u.x * s + v.x * t, y, u.y * s + v.y * t];
      const e = 0.35;
      const A = at(u0 - e, v0 - e, top), B = at(u1 + e, v0 - e, top), C = at(u1 + e, v1 + e, top), D = at(u0 - e, v1 + e, top);
      const R = at(u0 + half, mid, top + rise), S = at(u1 - half, mid, top + rise);
      const dark = roof.clone().multiplyScalar(0.82);
      roofs.tri(A, B, S, roof); roofs.tri(A, S, R, roof);
      roofs.tri(C, D, R, dark); roofs.tri(C, R, S, dark);
      roofs.tri(B, C, S, roof); roofs.tri(D, A, R, dark);
    }
    const cap = tiled ? roof : KIND.flat;
    for (const [i, j, k] of faces) roofs.tri([all[i].x, top, all[i].y], [all[j].x, top, all[j].y], [all[k].x, top, all[k].y], cap);
  }

  addBuildings(list, parent) {
    const walls = new Mesh(), roofs = new Mesh();
    for (const b of list) this.building(b, walls, roofs);
    if (walls.p.length) parent.add(walls.build(this.wallMat), roofs.build(this.roofMat));
  }

  create(data) {
    const group = new THREE.Group();
    const ground = this.ground(data);
    group.add(ground);
    this.addBuildings(data.buildings, group);
    if (data.trees.length) {
      const trunks = new THREE.InstancedMesh(this.trunkGeo, this.trunkMat, data.trees.length);
      const crowns = new THREE.InstancedMesh(this.crownGeo, this.crownMat, data.trees.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      data.trees.forEach(([x, z], i) => {
        const s = 0.75 + (hash(x, z) % 60) / 100;
        q.setFromAxisAngle(up, hash(z, x) % 6);
        m.compose(new THREE.Vector3(x, this.city.height(x, z), z), q, new THREE.Vector3(s, s, s));
        trunks.setMatrixAt(i, m);
        crowns.setMatrixAt(i, m);
      });
      group.add(trunks, crowns);
    }
    this.scene.add(group);
    return { group, ground, data, sharp: null };
  }

  remove(chunk) {
    this.scene.remove(chunk.group);
    chunk.ground.material.map?.dispose();
    chunk.ground.material.dispose();
    chunk.group.traverse(o => {
      if (o.isInstancedMesh) o.dispose();
      else if (o.isMesh) o.geometry.dispose();
    });
  }

  // Crea/elimina i tasselli attorno a (x, z). "budget" limita il lavoro per fotogramma.
  update(x, z, budget = 1) {
    const wanted = [];
    const r = Math.ceil(VIEW / CHUNK);
    const ci = Math.floor(x / CHUNK), cj = Math.floor(z / CHUNK);
    for (let i = ci - r; i <= ci + r; i++)
      for (let j = cj - r; j <= cj + r; j++) {
        const d = Math.hypot((i + 0.5) * CHUNK - x, (j + 0.5) * CHUNK - z);
        if (d < VIEW) wanted.push({ k: `${i},${j}`, i, j, d });
      }
    wanted.sort((a, b) => a.d - b.d);
    for (const w of wanted) {
      if (budget <= 0) break;
      let chunk = this.chunks.get(w.k);
      if (!chunk) {
        this.chunks.set(w.k, chunk = this.create(this.cell(w.i, w.j)));
        budget--;
      }
      const sharp = w.d < SHARP;
      // isteresi: si torna in bassa risoluzione solo un po' più lontano
      if (chunk.sharp === null || (sharp && !chunk.sharp) || (chunk.sharp && w.d > SHARP + 120)) {
        const m = chunk.ground.material;
        m.map?.dispose();
        m.map = this.paint(chunk.data, sharp ? 1024 : 256);
        m.needsUpdate = true;
        chunk.sharp = sharp;
        budget -= 0.5;
      }
    }
    for (const [k, chunk] of this.chunks) {
      const d = Math.hypot((chunk.data.i + 0.5) * CHUNK - x, (chunk.data.j + 0.5) * CHUNK - z);
      if (d > VIEW + CHUNK) { this.remove(chunk); this.chunks.delete(k); }
    }
    return wanted.every(w => this.chunks.has(w.k));
  }
}
