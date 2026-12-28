// La carta del Friuli (data/friuli.json + friuli.jpg): quote e maglia del
// terreno, usate sia dalla carta percorribile sia dallo sfondo delle città.
import * as THREE from '../vendor/three.module.min.js';
import { loadConfini, inMetri, tratteggia } from './confine.js';
import { ondeggia } from './mare.js';

// "tratto" e "alfa" assottigliano e sbiadiscono i confini dipinti sulla carta
export async function loadRegione({ tratto = 1, alfa = 1 } = {}) {
  let [data, map, confini] = await Promise.all([
    window.avvio ? window.avvio.dati('data/friuli.json') : fetch('data/friuli.json').then(r => { if (!r.ok) throw new Error('Carta del Friuli non disponibile'); return r.json(); }),
    new THREE.TextureLoader().loadAsync('data/friuli.jpg'),
    loadConfini(),
  ]);
  // i confini si disegnano sulla carta: li vedono la carta, la mappa e lo sfondo
  const linee = [];
  if (confini) {
    const tela = document.createElement('canvas'), img = map.image;
    tela.width = img.width; tela.height = img.height;
    const g = tela.getContext('2d'), perM = tela.width / data.tex[0];
    g.drawImage(img, 0, 0);
    for (const [chi, spessore, colore] of [['veneto', 1.8, '#6a4a9c'], ['si', 2.6, '#c0282d'], ['at', 2.6, '#c0282d']])
      for (const l of confini[chi] || []) {
        const punti = inMetri(l, ...data.origin);
        linee.push({ punti, spessore, colore });
        g.globalAlpha = alfa;
        tratteggia(g, punti.map(([x, z]) => [(x - data.x0) * perM, (z - data.z0) * perM]), spessore * tratto, colore);
      }
    map.dispose();
    map = new THREE.CanvasTexture(tela);
  }
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = 8;
  const { nx, nz, cell, x0, z0 } = data, h = new Int16Array(nx * nz);
  for (let j = 0, k = 0; j < nz; j++)
    for (let i = 0, v = 0; i < nx; i++, k++) h[k] = v += data.h[k];
  data.h = null;
  const at = (i, j) => h[Math.max(0, Math.min(nz - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))];
  const ground = (x, z) => {
    const gx = Math.max(0, Math.min(nx - 1.001, (x - x0) / cell)), gz = Math.max(0, Math.min(nz - 1.001, (z - z0) / cell));
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * nx + i;
    const a = h[k], b = h[k + 1], c = h[k + nx], d = h[k + nx + 1];
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  };
  // le trincee della ferrovia: i nodi della cella sotto il punto non stanno più in alto di così
  const scava = (x, z, quota) => {
    const i = Math.max(0, Math.min(nx - 2, Math.floor((x - x0) / cell))), j = Math.max(0, Math.min(nz - 2, Math.floor((z - z0) / cell)));
    const y = Math.floor(quota);
    for (const k of [j * nx + i, j * nx + i + 1, (j + 1) * nx + i, (j + 1) * nx + i + 1]) if (h[k] > y) h[k] = y;
  };
  return { ...data, map, ground, at, scava, linee };
}

// Le frazioni di un segmento in cui passa da un triangolo del terreno all'altro: fra una e la
// successiva il suolo è piano, e una striscia appoggiata lì non resta sepolta
export function tagli(R, ax, az, bx, bz) {
  const out = [0, 1], u0 = (ax - R.x0) / R.cell, u1 = (bx - R.x0) / R.cell, v0 = (az - R.z0) / R.cell, v1 = (bz - R.z0) / R.cell;
  for (const [a, b] of [[u0, u1], [v0, v1], [u0 + v0, u1 + v1]])
    for (let k = Math.floor(Math.min(a, b)) + 1; k < Math.max(a, b); k++) out.push((k - a) / (b - a));
  return out.sort((p, q) => p - q);
}

// Un riquadro di terreno di n×n celle a partire dal nodo (i0, j0), una quota
// ogni "step". Le coordinate sono relative al suo angolo, per non perdere
// precisione a decine di chilometri dall'origine. Il bordo scende un po'
// (grembiule), così fra riquadri di finezza diversa non si aprono fessure.
export function tileGeometry(R, i0, j0, n, step, skirt = 150) {
  const m = Math.ceil(n / step), pos = [], uv = [], idx = [];
  const i1 = Math.min(i0 + n, R.nx - 1), j1 = Math.min(j0 + n, R.nz - 1);
  const vertex = (a, b, drop) => {
    const i = Math.min(i0 + a * step, i1), j = Math.min(j0 + b * step, j1);
    pos.push((i - i0) * R.cell, R.at(i, j) - drop, (j - j0) * R.cell);
    uv.push(i * R.cell / R.tex[0], j * R.cell / R.tex[1]);
    return pos.length / 3 - 1;
  };
  for (let b = 0; b <= m; b++) for (let a = 0; a <= m; a++) vertex(a, b, 0);
  for (let b = 0; b < m; b++)
    for (let a = 0; a < m; a++) {
      const p = b * (m + 1) + a;
      idx.push(p, p + m + 1, p + 1, p + 1, p + m + 1, p + m + 2);
    }
  const normals = idx.length;
  for (const edge of [a => [a, 0], a => [m, a], a => [m - a, m], a => [0, m - a]]) {
    let top = null, low = null;
    for (let a = 0; a <= m; a++) {
      const [u, v] = edge(a), t = v * (m + 1) + u, l = vertex(u, v, skirt);
      if (a) idx.push(top, t, low, low, t, l);
      top = t; low = l;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // le normali si calcolano solo sulla superficie, senza il grembiule
  g.setIndex(idx.slice(0, normals));
  g.computeVertexNormals();
  g.setIndex(idx);
  const nrm = g.attributes.normal;
  for (let k = (m + 1) * (m + 1); k < nrm.count; k++) nrm.setXYZ(k, 0, 1, 0);
  return g;
}

export function groundMaterial(R) {
  const material = new THREE.MeshLambertMaterial({ map: R.map, side: THREE.DoubleSide });
  // grana minuta: da vicino la carta (un pixel = 30 m) sarebbe tutta sfocata
  material.onBeforeCompile = shader => {
    shader.fragmentShader = `float grana(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        #define H(o) fract(sin(dot(mod(i + o, 289.0), vec2(127.1, 311.7))) * 43758.5453)
        return mix(mix(H(vec2(0, 0)), H(vec2(1, 0)), f.x), mix(H(vec2(0, 1)), H(vec2(1, 1)), f.x), f.y); }
      ` + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec2 m = vMapUv * vec2(${R.tex[0].toFixed(1)}, ${R.tex[1].toFixed(1)});
        float g = grana(m / 37.0) * 0.5 + grana(m / 9.0) * 0.3 + grana(m / 2.3) * 0.2;
        diffuseColor.rgb *= 0.78 + 0.45 * g;
      }`);
  };
  return ondeggia(material);
}
