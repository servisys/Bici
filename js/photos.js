// Foto vere sulle facciate. L'elenco è in data/facciate.json (facoltativo):
// {file, p:[x,z], q:[x,z], h, edificio, nome, autore, licenza, licenza_url, fonte}
// p e q sono gli estremi a terra del tratto (p a sinistra guardando da fuori),
// h i metri coperti dalla foto, da terra. La foto è già raddrizzata.
import * as THREE from '../vendor/three.module.min.js';

const point = v => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite);
const valid = e => e && typeof e.file === 'string' && point(e.p) && point(e.q) && e.h > 0;

// Le foto hanno la luce di quando sono state scattate: chi ha le ore del giorno (la prova) le tinge
const conLaLuce = [], tinta = new THREE.Color('#ffffff');
export function fotoMateriale(m) {
  m.userData.base = m.color.clone();
  m.color.multiply(tinta);
  conLaLuce.push(m);
  return m;
}
export function tingiFoto(colore) {
  tinta.set(colore);
  for (const m of conLaLuce) m.color.copy(m.userData.base).multiply(tinta);
}

export async function loadPhotos(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const list = await res.json();
    return Array.isArray(list) ? list.filter(valid) : [];
  } catch {
    return [];       // senza elenco il gioco usa le facciate disegnate
  }
}

// Il muro da p a q (THREE.Vector2) sta dietro una foto?
export function covered(photos, p, q) {
  const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
  return photos.some(e => {
    const dx = e.q[0] - e.p[0], dz = e.q[1] - e.p[1], len = Math.hypot(dx, dz) || 1;
    const along = ((mx - e.p[0]) * dx + (my - e.p[1]) * dz) / len;
    const across = ((mx - e.p[0]) * -dz + (my - e.p[1]) * dx) / len;
    // stesso verso, non il retro di un altro muro
    const same = (q.x - p.x) * dx + (q.y - p.y) * dz > 0;
    return same && along > 0 && along < len && Math.abs(across) < 0.8;
  });
}

// Gli estremi del piano di una foto, "off" metri davanti alla linea p-q. Se
// un'altra foto continua da quello spigolo, i due piani si incontrano esattamente.
function ends(e, photos, off) {
  const line = f => {
    const dx = f.q[0] - f.p[0], dz = f.q[1] - f.p[1], len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len * off, nz = dx / len * off;
    return { a: [f.p[0] + nx, f.p[1] + nz], b: [f.q[0] + nx, f.q[1] + nz], d: [dx / len, dz / len] };
  };
  const me = line(e), near = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]) < 0.6;
  const meet = (other, fallback) => {
    const o = line(other), den = me.d[0] * o.d[1] - me.d[1] * o.d[0];
    if (Math.abs(den) < 0.2) return fallback;        // quasi allineate: niente spigolo
    const t = ((o.a[0] - me.a[0]) * o.d[1] - (o.a[1] - me.a[1]) * o.d[0]) / den;
    const x = [me.a[0] + me.d[0] * t, me.a[1] + me.d[1] * t];
    return Math.hypot(x[0] - fallback[0], x[1] - fallback[1]) < 2.5 ? x : fallback;
  };
  const before = photos.find(f => f !== e && near(f.q, e.p)), after = photos.find(f => f !== e && near(f.p, e.q));
  return [before ? meet(before, me.a) : me.a, after ? meet(after, me.b) : me.b];
}

// fin dove arrivano gli archi bucati di una foto, in metri da terra
export const arches = e => e.portico?.luci?.length ? Math.max(...e.portico.luci.map(l => l[2])) + 0.6 : /\/lionello-/.test(e.file) ? 6.6 : 0;

// Sul telefono le foto si riducono a 1024 punti: piene, in centro a Udine occupavano centinaia
// di MB e Safari ricaricava la pagina. Si fa solo quando una foto sta per essere disegnata
const MASSIMO = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 1024 : Infinity;
function riduci(map) {
  const img = map.image, lato = Math.max(img.width, img.height);
  if (map.userData.ridotta || !(lato > MASSIMO)) { map.userData.ridotta = true; return; }
  map.userData.ridotta = true;
  const tela = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * MASSIMO / lato), height: Math.round(img.height * MASSIMO / lato) });
  tela.getContext('2d').drawImage(img, 0, 0, tela.width, tela.height);
  map.image = tela;
  map.needsUpdate = true;
  map.onUpdate = () => { tela.width = tela.height = 0; map.onUpdate = null; };      // la tela ha fatto il suo
}

export function addPhotos(photos, city, scene) {
  const loader = new THREE.TextureLoader();
  for (const e of photos) {
    const [px, pz] = e.p, [qx, qz] = e.q;
    if (Math.hypot(qx - px, qz - pz) < 0.5) continue;
    const yp = city.height(px, pz), yq = city.height(qx, qz), top = Math.min(yp, yq) + e.h;
    loader.load(e.file, map => {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      // la luce è già nella foto
      const plane = (offs, height, material) => {
        const v = Math.min(1, height / e.h), pos = [], uv = [], index = [];
        for (const off of offs) {
          const [a, b] = ends(e, photos, off), n = pos.length / 3;
          pos.push(a[0], yp, a[1], b[0], yq, b[1], b[0], yq + (top - yq) * v, b[1], a[0], yp + (top - yp) * v, a[1]);
          uv.push(0, 0, 1, 0, 1, v, 0, v);
          index.push(n, n + 1, n + 2, n, n + 2, n + 3);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(index);
        const m = new THREE.Mesh(g, material);
        m.onBeforeRender = () => riduci(map);
        scene.add(m);
      };
      // davanti al muro e alla gronda, che sporge di 45 cm
      plane([0.6], e.h, fotoMateriale(new THREE.MeshBasicMaterial({ map, toneMapped: false, alphaTest: 0.5 })));
      // dietro gli archi qualche copia in ombra: muro e colonne hanno spessore
      const deep = arches(e);
      if (!deep) return;
      const shade = fotoMateriale(new THREE.MeshBasicMaterial({ map, color: '#b4aa9a', toneMapped: false, alphaTest: 0.5, side: THREE.DoubleSide }));
      plane([1, 2, 3, 4].map(k => 0.6 - k * 0.09), deep, shade);       // quattro copie, un disegno
    });
  }
}

// Autore e licenza di ogni foto, nel menu
export function showCredits(photos, box) {
  if (!photos.length) return;
  const link = (text, url) => {
    if (!/^https?:\/\//.test(url || '')) return document.createTextNode(text);
    const a = document.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = text;
    return a;
  };
  const list = box.querySelector('ul'), seen = new Set();
  for (const e of photos) {
    const key = `${e.fonte}|${e.nome}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const li = document.createElement('li');
    li.append(link(e.nome || 'Foto', e.fonte), ` di ${e.autore || 'autore non indicato'}, `,
      link(e.licenza || '', e.licenza_url));
    list.append(li);
  }
  box.hidden = false;
}
