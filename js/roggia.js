// La roggia di Viale Volontari della Libertà: corre rialzata di un metro
// accanto alla strada, tra muri in pietra, con prato, grandi alberi e il
// mulino con le ruote di ferro. Si sale a piedi dai gradini.
import * as THREE from '../vendor/three.module.min.js';
import { box, rgb } from './geom.js';
import { segmentDistance } from './data.js';

// l'asse del canale, da sud a nord (dai dati della mappa)
const AXIS = [[-47, -1010], [-42, -1125], [-37, -1247], [-37, -1257], [-36, -1300], [-35, -1328], [-32, -1405]];
const RISE = 1.15, WEST = -5.6, EAST = 4.4, MILL = -1268;      // distanze dall'asse: negative verso la strada

const WHITE = rgb('#ffffff'), COPING = rgb('#c9bfae'), BRICK = rgb('#d9b6a4'), RUST = rgb('#7a4328'), DARKRUST = rgb('#4e2c1c'), GRAVEL = rgb('#cbbfa6'), RAIL = rgb('#6b4a38');

// punti dell'asse ogni 2 m: posizione, direzione, normale verso est
function samples() {
  const out = [];
  for (let i = 0; i + 1 < AXIS.length; i++) {
    const [ax, az] = AXIS[i], [bx, bz] = AXIS[i + 1], len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 2));
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    for (let k = 0; k < n; k++) out.push({ x: ax + (bx - ax) * k / n, z: az + (bz - az) * k / n, dx, dz, ex: -dz, ez: dx });
  }
  return out;
}

// quota e distanza dall'asse di un punto dentro la fascia rialzata (null fuori)
function locate(city, x, z) {
  if (z < -1406 || z > -1009 || x < -55 || x > -24) return null;
  for (const s of city.roggia || []) {
    const rx = x - s.x, rz = z - s.z, a = rx * s.dx + rz * s.dz;
    if (a < -0.2 || a > 2.2) continue;
    const o = rx * s.ex + rz * s.ez;
    if (o >= WEST && o <= EAST) return { s, o };
  }
  return null;
}

export function roggia(city, M, scene) {
  const all = samples();
  // dove una strada attraversa, la fascia si interrompe
  const crossing = s => city.roads.some(r => {
    if (r.type > 4 || s.x < r.box[0] - 6 || s.x > r.box[2] + 6 || s.z < r.box[1] - 6 || s.z > r.box[3] + 6) return false;
    for (let i = 0; i + 3 < r.pts.length; i += 2)
      if (segmentDistance(s.x, s.z, r.pts[i], r.pts[i + 1], r.pts[i + 2], r.pts[i + 3]).d < r.w / 2 + 1.6) return true;
    return false;
  });
  for (const s of all) {
    s.open = crossing(s);
    s.ground = Math.max(...[WEST, 0, EAST].map(o => city.height(s.x + s.ex * o, s.z + s.ez * o)));
    s.top = s.ground + RISE;
  }
  city.roggia = all.filter(s => !s.open);
  city.raised = (x, z) => {
    const p = locate(city, x, z);
    return p ? p.s.top : null;
  };

  const P = (s, o, y) => [s.x + s.ex * o, y, s.z + s.ez * o];
  const V = (s, o) => new THREE.Vector2(s.x + s.ex * o, s.z + s.ez * o);
  const solid = (a, b, o, extra) => {
    const p = V(a, o), q = V(b, o), seg = [p.x, p.y, q.x, q.y];
    Object.assign(seg, { open: [], solid: true }, extra);
    city.walls.add(...seg, seg);
  };
  const strip = (mesh, a, b, o0, o1, y0, y1, color) => mesh.quad(P(a, o0, y0), P(b, o0, y1), P(b, o1, y1), P(a, o1, y0), color);
  const face = (mesh, a, b, o, lo0, lo1, hi0, hi1, color) => {           // muro, visibile dai due lati
    mesh.quad(P(a, o, lo0), P(b, o, lo1), P(b, o, hi1), P(a, o, hi0), color);
    mesh.quad(P(b, o, lo1), P(a, o, lo0), P(a, o, hi0), P(b, o, hi1), color);
  };

  const water = [], uv = [], index = [], trees = [];
  let along = 0;
  const millAt = all.reduce((m, s) => Math.abs(s.z - MILL) < Math.abs(m.z - MILL) ? s : m, all[0]);
  for (let i = 0; i + 1 < all.length; i++) {
    const a = all[i], b = all[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
    along += len;
    if (a.open || b.open) continue;
    const mill = Math.abs(a.z - MILL) < 6;
    const wa = a.top - 0.32, wb = b.top - 0.32;
    // acqua
    const n = water.length / 3;
    water.push(...P(a, -1.8, wa), ...P(b, -1.8, wb), ...P(b, 1.8, wb), ...P(a, 1.8, wa));
    uv.push(0, along / 4, 0, (along + len) / 4, 1, (along + len) / 4, 1, along / 4);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    // sponde in mattoni con la copertina
    for (const o of [-1.8, 1.8]) face(M.brick, a, b, o, wa - 0.5, wb - 0.5, a.top + 0.12, b.top + 0.12, BRICK);
    for (const [o0, o1] of [[-2.3, -1.8], [1.8, 2.3]]) strip(M.stone, a, b, o0, o1, a.top + 0.12, b.top + 0.12, COPING);
    // prato, vialetto e muri esterni; i gradini sono incassati nel muro,
    // così non occupano la pista ciclabile
    const stairs = i % 20 === 8 && !mill && !all[i - 1]?.open && !all[i + 2]?.open;
    const IN = WEST + 1.8;
    if (!stairs) {
      strip(M.lawn, a, b, WEST, -4.4, a.top, b.top, WHITE);
      strip(M.plain, a, b, -4.4, -3.2, a.top + 0.01, b.top + 0.01, GRAVEL);
      face(M.stone, a, b, WEST, a.ground - 2, b.ground - 2, a.top + 0.1, b.top + 0.1, WHITE);
    } else {
      strip(M.plain, a, b, IN, -3.2, a.top + 0.01, b.top + 0.01, GRAVEL);
      face(M.stone, a, b, IN, a.ground - 1, b.ground - 1, a.top, b.top, COPING);
      for (const s of [a, b]) {                             // fianchi della scala
        M.stone.quad(P(s, WEST, s.ground - 1), P(s, IN, s.ground - 1), P(s, IN, s.top + 0.1), P(s, WEST, s.top + 0.1), WHITE);
        M.stone.quad(P(s, IN, s.ground - 1), P(s, WEST, s.ground - 1), P(s, WEST, s.top + 0.1), P(s, IN, s.top + 0.1), WHITE);
        const p = V(s, WEST), q = V(s, IN), seg = [p.x, p.y, q.x, q.y];
        Object.assign(seg, { open: [], solid: true, keep: true });
        city.walls.add(...seg, seg);
      }
    }
    strip(M.lawn, a, b, -3.2, -2.3, a.top, b.top, WHITE);
    if (mill) {
      face(M.brick, a, b, 4.4, a.ground - 2, b.ground - 2, a.top + 0.25, b.top + 0.25, BRICK);
      const n2 = water.length / 3;
      water.push(...P(a, 2.3, wa), ...P(b, 2.3, wb), ...P(b, 4.3, wb), ...P(a, 4.3, wa));
      uv.push(0, along / 3, 0, (along + len) / 3, 0.6, (along + len) / 3, 0.6, along / 3);
      index.push(n2, n2 + 1, n2 + 2, n2, n2 + 2, n2 + 3);
    } else {
      strip(M.lawn, a, b, 2.3, EAST, a.top, b.top, WHITE);
      face(M.stone, a, b, EAST, a.ground - 2, b.ground - 2, a.top + 0.1, b.top + 0.1, WHITE);
    }
    // le testate dove la fascia si interrompe
    for (const [s, near] of [[a, all[i - 1]], [b, all[i + 2]]]) {
      if (near && !near.open) continue;
      M.stone.quad(P(s, WEST, s.ground - 2), P(s, EAST, s.ground - 2), P(s, EAST, s.top), P(s, WEST, s.top), WHITE);
      M.stone.quad(P(s, EAST, s.ground - 2), P(s, WEST, s.ground - 2), P(s, WEST, s.top), P(s, EAST, s.top), WHITE);
      const p = V(s, WEST), q = V(s, EAST), seg = [p.x, p.y, q.x, q.y];
      Object.assign(seg, { open: [], solid: true, keep: true });
      city.walls.add(...seg, seg);
    }

    // muri che fermano bici e auto; i gradini ogni 40 m lasciano salire a piedi
    solid(a, b, WEST, stairs ? { step: true } : {});
    solid(a, b, EAST, {});
    for (const o of [-2.05, 2.05]) solid(a, b, o, { keep: true });
    if (stairs) {
      for (let k = 0; k < 6; k++) {
        const o = WEST + k * 0.3, y = a.ground + (k + 1) * (a.top - a.ground) / 6;
        face(M.stone, a, b, o, a.ground - 1, b.ground - 1, y, y, COPING);
        strip(M.stone, a, b, o, o + 0.3, y, y, COPING);
      }
      const p = V(a, IN), u = [a.dx, a.dz];
      (city.stairs ||= []).push({ a: [p.x, p.y], u, out: [-a.ex, -a.ez], len, reach: 1.8, deep: 0.1, top: a.top, low: a.ground });
    }
    // grandi alberi: fitti dalla parte della strada
    if (i % 5 === 1 && !mill && !stairs && Math.abs(a.z - MILL) > 9) trees.push([a, -3.9]);
    if (i % 8 === 4 && Math.abs(a.z - MILL) > 9) trees.push([a, 3.4]);
  }

  // ---- acqua mossa
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#4f7f7a'; g.fillRect(0, 0, 256, 256);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 700; k++) {
    g.fillStyle = `rgba(${k % 3 ? '225,240,240' : '30,70,70'},${0.12 + rnd() * 0.3})`;
    g.beginPath(); g.ellipse(rnd() * 256, rnd() * 256, 1 + rnd() * 3, 5 + rnd() * 18, 0, 0, 7); g.fill();
  }
  const flow = new THREE.CanvasTexture(c);
  flow.colorSpace = THREE.SRGBColorSpace;
  flow.wrapS = flow.wrapT = THREE.RepeatWrapping;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(water, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const river = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: flow, side: THREE.DoubleSide }));
  river.onBeforeRender = () => { flow.offset.y = -(performance.now() / 1800) % 1; };
  scene.add(river);

  // ---- alberi
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.36, 1, 8), new THREE.MeshLambertMaterial({ color: '#6b5846' }), trees.length);
  const leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshLambertMaterial({ color: '#ffffff' }), trees.length * 7);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), k3 = new THREE.Vector3(), color = new THREE.Color();
  trees.forEach(([s, o], i) => {
    const [x, , z] = P(s, o, 0), h = 4 + rnd() * 1.6;
    trunk.setMatrixAt(i, m.compose(v.set(x, s.top + h / 2, z), q, k3.set(1, h, 1)));
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4, r = k ? 1.3 + rnd() : 0, size = 1.5 + rnd() * 0.9;
      leaves.setMatrixAt(i * 7 + k, m.compose(v.set(x + Math.cos(a) * r, s.top + h + 0.8 + rnd() * 2.2, z + Math.sin(a) * r), q, k3.set(size, size * 0.8, size)));
      leaves.setColorAt(i * 7 + k, color.setHSL(0.24 + rnd() * 0.05, 0.45, 0.2 + rnd() * 0.12));
    }
    const d = 0.3;
    for (const seg of [[x - d, z, x + d, z], [x, z - d, x, z + d]]) {
      Object.assign(seg, { open: [], solid: true, keep: true });
      city.walls.add(...seg, seg);
    }
  });
  trunk.castShadow = leaves.castShadow = true;
  scene.add(trunk, leaves);

  mulino(M, scene, millAt, P);
}

// I pezzi fermi di una ruota (girano tutti insieme) diventano un disegno per colore, non uno a pezzo
function unisci(w) {
  const gruppi = new Map();
  for (const mesh of w.children) {
    mesh.updateMatrix();
    const g = mesh.geometry.toNonIndexed().applyMatrix4(mesh.matrix);
    if (!gruppi.has(mesh.material)) gruppi.set(mesh.material, []);
    gruppi.get(mesh.material).push(g);
  }
  w.clear();
  for (const [material, pezzi] of gruppi) {
    const g = new THREE.BufferGeometry();
    for (const nome of ['position', 'normal', 'uv']) {
      const dati = new Float32Array(pezzi.reduce((s, p) => s + p.attributes[nome].array.length, 0));
      let da = 0;
      for (const p of pezzi) { dati.set(p.attributes[nome].array, da); da += p.attributes[nome].array.length; }
      g.setAttribute(nome, new THREE.BufferAttribute(dati, nome === 'uv' ? 2 : 3));
    }
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = true;
    w.add(mesh);
  }
}

// Due ruote a pale nel canale di destra, la grande ruota dentata dall'altra
// parte, l'albero che le unisce e il ponticello dietro.
function mulino(M, scene, s, P) {
  const iron = new THREE.MeshLambertMaterial({ color: '#7a4328' }), dark = new THREE.MeshLambertMaterial({ color: '#4e2c1c' });
  const turn = Math.atan2(s.ex, s.ez);                  // l'asse delle ruote va attraverso il canale
  const across = Math.atan2(s.ez, s.ex);
  const axle = s.top + 0.85;
  const spin = [];
  const wheel = (along, o, radius, width, build) => {
    const holder = new THREE.Group(), w = new THREE.Group();
    const [x, , z] = P(s, o, 0);
    holder.position.set(x + s.dx * along, axle, z + s.dz * along);
    holder.rotation.y = turn;                           // z locale = asse della ruota
    holder.add(w);
    build(w, radius, width);
    scene.add(holder);
    spin.push(w);
    return w;
  };
  const add = (w, geometry, material, x, y, z, angle = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.z = angle;
    mesh.castShadow = true;
    w.add(mesh);
    return mesh;
  };
  const paddles = (w, r, width) => {
    for (const z of [-width / 2, width / 2]) add(w, new THREE.TorusGeometry(r * 0.78, 0.07, 6, 32), dark, 0, 0, z);
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * Math.PI * 2;
      for (const z of [-width / 2, width / 2]) add(w, new THREE.BoxGeometry(r, 0.09, 0.07), dark, Math.cos(a) * r / 2, Math.sin(a) * r / 2, z, a);
      add(w, new THREE.BoxGeometry(0.55, 0.06, width + 0.15), iron, Math.cos(a) * (r - 0.2), Math.sin(a) * (r - 0.2), 0, a);
    }
  };
  const gear = (w, r) => {
    add(w, new THREE.TorusGeometry(r, 0.11, 8, 48), iron, 0, 0, 0);
    for (let k = 0; k < 40; k++) {
      const a = k / 40 * Math.PI * 2;
      add(w, new THREE.BoxGeometry(0.16, 0.08, 0.16), iron, Math.cos(a) * (r + 0.15), Math.sin(a) * (r + 0.15), 0, a);
    }
    for (let k = 0; k < 4; k++) add(w, new THREE.BoxGeometry(r * 2, 0.13, 0.1), iron, 0, 0, 0, k * Math.PI / 4);
  };
  wheel(0, 3.3, 1.55, 1.3, paddles);
  wheel(6, 3.3, 1.55, 1.3, paddles);
  wheel(0, -2.75, 1.05, 0.2, gear);
  for (const w of spin) unisci(w);
  const clock = mesh => { mesh.onBeforeRender = () => { for (const w of spin) w.rotation.z = performance.now() / 1400; }; };
  const [x0, , z0] = P(s, -2.75, 0), [x1, , z1] = P(s, 3.3, 0);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 6.4, 10), dark);
  shaft.position.set((x0 + x1) / 2, axle, (z0 + z1) / 2);
  shaft.rotation.order = 'YXZ';
  shaft.rotation.set(Math.PI / 2, turn, 0);
  clock(shaft);
  scene.add(shaft);
  // pilastri in mattoni sotto l'albero e ponticello con ringhiera
  for (const o of [-2.05, 2.05]) { const [x, , z] = P(s, o, 0); box(M.brick, x, s.top - 0.6, z, 0.55, 1.3, 1.1, BRICK, across); }
  const back = 10, B = (o, y, d = 0) => { const [x, , z] = P(s, o, 0); return [x + s.dx * (back + d), y, z + s.dz * (back + d)]; };
  M.plain.quad(B(-2.3, s.top + 0.2, -0.7), B(2.3, s.top + 0.2, -0.7), B(2.3, s.top + 0.2, 0.7), B(-2.3, s.top + 0.2, 0.7), RAIL);
  for (const d of [-0.7, 0.7]) {
    for (let o = -2.3; o <= 2.31; o += 0.575) { const [x, y, z] = B(o, s.top + 0.2, d); box(M.plain, x, y, z, 0.08, 0.95, 0.08, RAIL, across); }
    const [x, y, z] = B(0, s.top + 1.15, d);
    box(M.plain, x, y, z, 4.7, 0.09, 0.1, RUST, across);
  }
}
