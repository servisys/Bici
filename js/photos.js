// Foto vere sulle facciate. L'elenco è in data/facciate.json (facoltativo):
// {file, p:[x,z], q:[x,z], h, edificio, nome, autore, licenza, licenza_url, fonte}
// p e q sono gli estremi a terra del tratto (p a sinistra guardando da fuori),
// h i metri coperti dalla foto, da terra. La foto è già raddrizzata.
import * as THREE from '../vendor/three.module.min.js';

const point = v => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite);
const valid = e => e && typeof e.file === 'string' && point(e.p) && point(e.q) && e.h > 0;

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

export function addPhotos(photos, city, scene) {
  const loader = new THREE.TextureLoader();
  for (const e of photos) {
    const [px, pz] = e.p, [qx, qz] = e.q;
    const len = Math.hypot(qx - px, qz - pz);
    if (len < 0.5) continue;
    // poco davanti al muro; di più dove c'è un modello a mano con colonne
    const off = city.buildings[e.edificio]?.landmark ? 0.6 : 0.18;
    const nx = -(qz - pz) / len * off, nz = (qx - px) / len * off;
    const yp = city.height(px, pz), yq = city.height(qx, qz), top = Math.min(yp, yq) + e.h;
    loader.load(e.file, map => {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([
        px + nx, yp, pz + nz, qx + nx, yq, qz + nz, qx + nx, top, qz + nz, px + nx, top, pz + nz], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      // la luce è già nella foto
      scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, toneMapped: false, alphaTest: 0.5 })));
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
