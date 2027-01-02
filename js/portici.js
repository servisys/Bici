// I portici sono vuoti veri: ci si passa dentro in bici. Solidi restano solo
// le colonne (o i pilastri) e il muro di fondo.
import * as THREE from '../vendor/three.module.min.js';
import { oriented, rgb } from './geom.js';
import { covered, fotoMateriale } from './photos.js';

export const DEPTH = 3.4;
export const PORTICI = /Mercatovecchio|Vittorio Veneto|Matteotti|Mercatonuovo|Canciani|Rialto/;

const zone = (p, q, depth, front) => {
  const len = Math.hypot(q.x - p.x, q.y - p.y), dx = (q.x - p.x) / len, dz = (q.y - p.y) / len;
  return { px: p.x, pz: p.y, dx, dz, nx: dz, nz: -dx, len, depth, front };     // n: verso l'interno
};
const local = (o, x, z) => [(x - o.px) * o.dx + (z - o.pz) * o.dz, (x - o.px) * o.nx + (z - o.pz) * o.nz];
const inZone = (o, x, z, front = o.front) => {
  const [a, d] = local(o, x, z);
  return a > -(o.m0 ?? 0.3) && a < o.len + (o.m1 ?? 0.3) && d > -front && d < o.depth - 0.15;
};

// Tratti di a-b (frazioni) da tenere: un muro di un portico non deve sbarrare
// il portico che lo incrocia all'angolo
export function kept(city, own, ax, az, bx, bz) {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25)), out = [];
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    if (city.porticos.some(o => {
      if (o === own) return false;
      const [a, d] = local(o, x, z);
      return a > -(o.m0 ?? 0.3) && a < o.len + (o.m1 ?? 0.3) && d > -0.2 && d < o.depth - 0.35;
    })) continue;
    const last = out[out.length - 1];
    if (last && k / n - last[1] < 1e-6) last[1] = (k + 1) / n; else out.push([k / n, (k + 1) / n]);
  }
  return out;
}

function solid(city, o, a0, d0, a1, d1) {
  const P = (a, d) => [o.px + o.dx * a + o.nx * d, o.pz + o.dz * a + o.nz * d];
  const [ax, az] = P(a0, d0), [bx, bz] = P(a1, d1);
  // le colonne restano dove sono, i muri si interrompono
  const parts = Math.hypot(bx - ax, bz - az) > 0.6 ? kept(city, o, ax, az, bx, bz) : [[0, 1]];
  for (const [t0, t1] of parts) {
    const seg = [ax + (bx - ax) * t0, az + (bz - az) * t0, ax + (bx - ax) * t1, az + (bz - az) * t1];
    seg.open = []; seg.solid = true;
    seg.pigro = true;          // il portico si disegna col suo tassello, più tardi
    city.walls.add(...seg, seg);
  }
}

const passable = e => (e.portico?.luci || []).filter(l => l[2] >= 1.8);

// il portico continua oltre questo capo?
export const continues = (city, o, atEnd) => {
  const a = atEnd ? o.len + 0.8 : -0.8;
  const x = o.px + o.dx * a + o.nx * 1.7, z = o.pz + o.dz * a + o.nz * 1.7;
  return city.porticos.some(other => other !== o && inZone(other, x, z));
};

// Nella base nuova i portici hanno tutti la stessa altezza da terra
export const ALTO = 3.6;
// al di là di questo capo c'è aria (una laterale, una piazza) e non una casa: la testata resta aperta
export const libero = (city, o, atEnd) => [0.5, 1.2].every(oltre => [0.6, 1.7, 2.8].every(d => {
  const a = atEnd ? o.len + oltre : -oltre, x = o.px + o.dx * a + o.nx * d, z = o.pz + o.dz * a + o.nz * d;
  return !city.buildings.some(b => {
    if (x < b.box[0] || x > b.box[2] || z < b.box[1] || z > b.box[3]) return false;
    const r = b.rings[0];
    let dentro = false;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
      if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) dentro = !dentro;
    return dentro;
  });
}));
export const aperta = (city, o, atEnd) => continues(city, o, atEnd) || !!globalThis.XPLORE_BASE && libero(city, o, atEnd);

// Sceglie quali tratti di facciata hanno il portico e prepara muri e passaggi
// `solo` (la prova): un portico esiste solo dove c'è una fonte, cioè nelle vie che dice lui e nelle
// foto; il gioco lo mette anche su ogni lato delle case fatte a mano
export function planPortici(city, photos, isLandmark, solo) {
  const list = city.porticos = [];
  // davanti a una foto col portico il modello non ne fa un secondo
  const photoZones = photos.filter(e => !e.portico?.base && passable(e).length)
    .map(e => zone({ x: e.p[0], y: e.p[1] }, { x: e.q[0], y: e.q[1] }, e.portico.prof || DEPTH, 1));
  const doubled = (x, z, q, p) => photoZones.some(o => {
    const [a, d] = local(o, x, z);
    return a > 0 && a < o.len && d > -1.5 && d < o.depth + 1.5 && (q.x - p.x) * o.dx + (q.y - p.y) * o.dz > 0;
  });
  city.buildings.forEach(b => {
    if (b.skip || isLandmark(b)) return;
    const [x0, z0] = b.rings[0], dist = Math.hypot(x0, z0);
    if (dist > 700) return;
    const industrial = b.kind === 2 && dist > 900;
    if (!b.style && !((b.kind === 0 || b.kind === 2 && !industrial) && b.h >= 5.5)) return;
    const ring = oriented(b.rings[0], false);
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], len = p.distanceTo(q);
      if (len <= 4 || covered(photos, p, q) || city.openings(p.x, p.y, q.x, q.y).length) return;
      const mx = (p.x + q.x) / 2, mz = (p.y + q.y) / 2;
      const near = city.nearestRoad(mx, mz, 15, r => r.type <= 4 && r.name > 0);
      if (!near || (near.x - mx) * -(q.y - p.y) + (near.z - mz) * (q.x - p.x) <= 0) return;
      if (solo ? !solo(city.names[near.road.name], b.i, mz) : b.style ? !b.style.portico : !PORTICI.test(city.names[near.road.name])) return;
      if (doubled(mx, mz, q, p)) return;
      (b.portici ||= new Map()).set(i, list[list.push(zone(p, q, DEPTH, 0.8)) - 1]);
    });
  });
  // portici letti dalle foto: {prof, luci: [[s0, s1, h], ...]}
  for (const e of photos) {
    // "base": loggia rialzata, non ci si arriva; luci troppo basse restano chiuse
    if (e.portico?.base || !passable(e).length) continue;
    const o = zone({ x: e.p[0], y: e.p[1] }, { x: e.q[0], y: e.q[1] }, e.portico.prof || DEPTH, 1);
    o.photo = e;
    list.push(o);
  }
  // sulla testata libera il fianco della casa si apre un po' oltre il capo, anche dove l'angolo è di sbieco
  if (globalThis.XPLORE_BASE)
    for (const [o, m0, m1] of list.map(o => [o, aperta(city, o, false), aperta(city, o, true)])) {
      if (m0) o.m0 = 1.4;
      if (m1) o.m1 = 1.4;
    }
  for (const o of list) {
    solid(city, o, 0, o.depth, o.len, o.depth);                    // muro di fondo
    for (const end of [false, true])
      if (!aperta(city, o, end)) solid(city, o, end ? o.len : 0, 0.25, end ? o.len : 0, o.depth);
    if (o.photo) {                                                 // pilastri tra una luce e l'altra
      let from = 0;
      for (const [s0, s1] of [...passable(o.photo), [o.len, o.len]]) {
        if (s0 - from > 0.05) solid(city, o, from, 0, s0, 0);
        from = s1;
      }
    } else {
      const n = Math.max(1, Math.round(o.len / 3.4));              // come le colonne disegnate
      // nella base nuova le colonne stanno arretrate dal filo (js/landmarks.js, ARRETRO)
      const d = globalThis.XPLORE_GRAFICA ? 0.27 : 0.1;
      for (let k = 0; k <= n; k++) solid(city, o, k * o.len / n - 0.18, d, k * o.len / n + 0.18, d);
    }
  }
  city.inPortico = (x, z) => list.some(o => inZone(o, x, z));
}

// Tratti (frazioni di p-q) di un muro che attraversa un portico: al piano terra va tolto
export function porticoCuts(city, p, q) {
  const len = p.distanceTo(q);
  if (len < 0.3) return [];
  const mx = (p.x + q.x) / 2, mz = (p.y + q.y) / 2;
  const near = city.porticos.filter(o => Math.hypot(o.px + o.dx * o.len / 2 - mx, o.pz + o.dz * o.len / 2 - mz) < (o.len + len) / 2 + o.depth);
  if (!near.length) return [];
  const out = [], n = Math.ceil(len / 0.25);
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n, x = p.x + (q.x - p.x) * t, z = p.y + (q.y - p.y) * t;
    const inside = near.filter(o => inZone(o, x, z, o.photo ? 1 : -0.05));
    if (!inside.length) continue;
    // il varco arriva fino alla cima degli archi
    // nella base nuova il soffitto sta a 3,6 m da terra e il piede del muro 30 cm sotto: il varco arriva lì
    const h = Math.max(...inside.map(o => o.photo ? Math.max(...o.photo.portico.luci.map(l => l[2])) + 0.3 : globalThis.XPLORE_BASE ? 4.1 : 3.6));
    const last = out[out.length - 1];
    if (last && k / n - last[1] < 1e-6) { last[1] = (k + 1) / n; last[2] = Math.max(last[2], h); }
    else out.push([k / n, (k + 1) / n, h]);
  }
  return out;
}

// Dietro le facciate fotografate con i vani aperti: parete di fondo (la foto
// piena, arretrata, così dà profondità), soffitto e fianchi dove il portico finisce
export function photoPortici(city, photos, M, scene, senzaFoto) {
  const loader = new THREE.TextureLoader(), textures = new Map();
  for (const e of photos) {
    if (!e.portico?.luci?.length) continue;
    const o = zone({ x: e.p[0], y: e.p[1] }, { x: e.q[0], y: e.q[1] }, e.portico.prof || DEPTH, 1);
    const P = (a, d, y) => [o.px + o.dx * a + o.nx * d, y, o.pz + o.dz * a + o.nz * d];
    const y0 = city.height(...e.p), y1 = city.height(...e.q);
    const top = Math.min(y0, y1) + Math.max(...e.portico.luci.map(l => l[2])) + 0.15;
    M.plain.quad(P(0, 0, top), P(o.len, 0, top), P(o.len, o.depth, top), P(0, o.depth, top), rgb('#6e6255'));
    for (const end of [false, true]) {
      const a = end ? o.len : 0;
      if (!e.portico.base && !aperta(city, city.porticos.find(z => z.photo === e) || o, end))
        M.plain.quad(P(a, 0.1, (end ? y1 : y0) - 0.3), P(a, o.depth, (end ? y1 : y0) - 0.3), P(a, o.depth, top), P(a, 0.1, top), rgb('#a89c88'));
    }
    // la prova non attacca le foto: in fondo al portico le vetrine disegnate
    if (senzaFoto) {
      const own = city.porticos.find(z => z.photo === e), [ax, , az] = P(0, o.depth, 0), [bx, , bz] = P(o.len, o.depth, 0);
      const p = new THREE.Vector2(ax, az), q = new THREE.Vector2(bx, bz), bays = o.len / 3.2;
      for (const [t0, t1] of kept(city, own, ax, az, bx, bz)) {
        const a = p.clone().lerp(q, t0), b = p.clone().lerp(q, t1), y = y0 + (y1 - y0) * (t0 + t1) / 2;
        M.shop.wall(a, b, y - 0.2, y + 3.6, rgb('#d8d0c4'), bays * t0, bays * t1, 0, 1);
        if (top > y + 3.6) M.plain.wall(a, b, y + 3.6, top, rgb('#a89c88'));
      }
      // sul filo della via i pilastri fra una luce e l'altra (nella foto c'erano, ed è lì che si urta) e
      // l'architrave sopra ogni luce; le logge rialzate hanno le loro colonne
      if (e.portico.base) continue;
      const pietra = rgb('#d8d0c4'), suolo = a => y0 + (y1 - y0) * a / o.len;
      const lastra = (mesh, a0, d0, a1, d1, b0, b1, t) => {      // nei due versi: si vede da dentro e da fuori
        mesh.quad(P(a0, d0, b0), P(a1, d1, b1), P(a1, d1, t), P(a0, d0, t), pietra);
        mesh.quad(P(a1, d1, b1), P(a0, d0, b0), P(a0, d0, t), P(a1, d1, t), pietra);
      };
      let da = 0;
      for (const [s0, s1, h] of [...e.portico.luci.filter(l => l[2] >= 1.8), [o.len, o.len, 0]]) {
        if (s0 - da > 0.05) {
          for (const d of [0.02, 0.45]) lastra(M.stone, da, d, s0, d, suolo(da) - 0.3, suolo(s0) - 0.3, top);
          for (const a of [da, s0]) lastra(M.stone, a, 0.02, a, 0.45, suolo(a) - 0.3, suolo(a) - 0.3, top);
        }
        const cima = Math.min(y0, y1) + h;
        if (s1 > s0 && top > cima) for (const d of [0.02, 0.45]) lastra(M.plain, s0, d, s1, d, cima, cima, top);
        da = s1;
      }
      continue;
    }
    const back = map => {
      const g = new THREE.BufferGeometry();
      const pos = [], uv = [], index = [];
      const own = city.porticos.find(z => z.photo === e), [ax, , az] = P(0, o.depth, 0), [bx, , bz] = P(o.len, o.depth, 0);
      for (const [t0, t1] of kept(city, own, ax, az, bx, bz)) {
        const n = pos.length / 3;
        for (const [t, y, v] of [[t0, y0 + (y1 - y0) * t0, 0], [t1, y0 + (y1 - y0) * t1, 0], [t1, top, (top - y1) / e.h], [t0, top, (top - y0) / e.h]]) { pos.push(...P(o.len * t, o.depth, y)); uv.push(t, v); }
        index.push(n, n + 1, n + 2, n, n + 2, n + 3);
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(index);
      // in ombra: è il fondo del portico
      scene.add(new THREE.Mesh(g, fotoMateriale(new THREE.MeshBasicMaterial({ map, color: '#9a9288', toneMapped: false, side: THREE.DoubleSide }))));
    };
    const file = e.portico.fondo;
    if (!file) continue;
    if (!textures.has(file)) textures.set(file, new Promise(done => loader.load(file, t => { t.colorSpace = THREE.SRGBColorSpace; done(t); })));
    textures.get(file).then(back);
  }
}
