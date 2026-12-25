// Oltre le strade di una città il suolo continua con la carta del Friuli (campi, boschi,
// fiumi e strade principali), così volando fuori non si vede un piano vuoto.
import * as THREE from '../vendor/three.module.min.js';
import { hash, rgb } from './geom.js';
import { segmentDistance } from './data.js';
import { SUOLI } from './aree.js';
import { LUOGHI, LUOGO } from './luogo.js';

const STRADE = [[14, '#55585e'], [9, '#616369'], [8, '#6b6c70'], [6, '#83817b']];     // come sulla carta

// "asfalto": un colore solo, scuro, per tutte le strade (nella carta unica lo shader le riconosce così)
export function dintorni(R, city, luogo = LUOGO, asfalto) {
  const here = LUOGHI[luogo], cos = g => Math.cos(g * Math.PI / 180);
  // origine della città in coordinate della carta, e rapporto fra le due scale est-ovest
  const ox = (here.lon - R.origin[0]) * 111320 * cos(R.origin[1]), oz = (R.origin[1] - here.lat) * 111132;
  const k = cos(R.origin[1]) / cos(city.origin[1]);
  const T = city.terrain, orlo = 3000;
  const x0 = T.x0 - orlo, z0 = T.z0 - orlo, x1 = T.x0 + (T.nx - 1) * T.cell + orlo, z1 = T.z0 + (T.nz - 1) * T.cell + orlo;

  const strade = [[], [], [], []];
  for (const [kind, , a] of R.roads) {
    const p = [];
    let dentro = false;
    for (let i = 0, x = 0, z = 0; i < a.length; i += 2) {
      x += a[i]; z += a[i + 1];
      const cx = (x / 10 - ox) / k, cz = z / 10 - oz;
      p.push(cx, cz);
      dentro ||= cx > x0 && cx < x1 && cz > z0 && cz < z1;
    }
    if (dentro) strade[kind].push(p);
  }

  // il pezzo di carta che serve. Il colore dell'abitato, da vicino, sembra un piazzale
  // di ghiaia: lì si mette il prato, e sopra ci stanno le case
  const scala = R.map.image.width / R.tex[0];
  const u0 = Math.max(0, Math.floor((ox + x0 * k - R.x0) * scala)), v0 = Math.max(0, Math.floor((oz + z0 - R.z0) * scala));
  const carta = document.createElement('canvas');
  carta.width = Math.min(R.map.image.width - u0, Math.ceil((x1 - x0) * k * scala));
  carta.height = Math.min(R.map.image.height - v0, Math.ceil((z1 - z0) * scala));
  {
    const g = carta.getContext('2d', { willReadFrequently: true });
    g.drawImage(R.map.image, u0, v0, carta.width, carta.height, 0, 0, carta.width, carta.height);
    const img = g.getImageData(0, 0, carta.width, carta.height), p = img.data;
    for (let i = 0; i < p.length; i += 4)
      if (Math.abs(p[i] - 198) < 15 && Math.abs(p[i + 1] - 184) < 15 && Math.abs(p[i + 2] - 166) < 15) { p[i] = 176; p[i + 1] = 178; p[i + 2] = 116; }
    g.putImageData(img, 0, 0);
  }
  // sulle mappe piccole l'acqua della carta prende lo stesso azzurro di quella della città,
  // sennò accanto al mare resta una macchia sfocata col bordo netto
  const cartina = document.createElement('canvas');
  cartina.width = carta.width; cartina.height = carta.height;
  {
    const g = cartina.getContext('2d', { willReadFrequently: true });
    g.drawImage(carta, 0, 0);
    const img = g.getImageData(0, 0, carta.width, carta.height), p = img.data;
    for (let i = 0; i < p.length; i += 4)
      if (p[i + 2] > p[i] + 30) { p[i] = 143; p[i + 1] = 188; p[i + 2] = 216; }
    g.putImageData(img, 0, 0);
  }

  // tutto il piano meno la città
  const fuori = new Path2D();
  fuori.rect(-2e5, -2e5, 4e5, 4e5);
  for (const anello of SUOLI[luogo] || []) {
    for (let i = 0; i < anello.length; i += 2) {
      const [x, z] = city.fromLonLat(anello[i], anello[i + 1]);
      if (i) fuori.lineTo(x, z); else fuori.moveTo(x, z);
    }
    fuori.closePath();
  }

  // le case della carta (un corpo e un tetto, ripetuti), solo fuori città e lontano dalle strade
  function case_() {
    const prova = document.createElement('canvas').getContext('2d');
    const vicine = new Map();                          // tratti di strada per caselle di 100 m
    for (const p of strade.flat())
      for (let i = 0; i + 3 < p.length; i += 2) {
        const s = p.slice(i, i + 4);
        for (let a = Math.floor(Math.min(s[0], s[2]) / 100 - 0.2); a <= Math.floor(Math.max(s[0], s[2]) / 100 + 0.2); a++)
          for (let b = Math.floor(Math.min(s[1], s[3]) / 100 - 0.2); b <= Math.floor(Math.max(s[1], s[3]) / 100 + 0.2); b++) {
            const key = a * 100000 + b;
            if (!vicine.has(key)) vicine.set(key, []);
            vicine.get(key).push(s);
          }
      }
    const libero = (x, z) => !(vicine.get(Math.floor(x / 100) * 100000 + Math.floor(z / 100)) || []).some(s => segmentDistance(x, z, ...s).d < 14);
    // fuori Udine il terreno oltre il riquadro è quello dei monti lontani: lì niente case
    const M = LUOGO === 'udine' ? orlo : 0;
    const list = [];
    for (const [i, j, n] of R.houses) {
      const cx = (i * 180 + 90 - ox) / k, cz = j * 180 + 90 - oz;
      if (cx < T.x0 - M || cx > x1 - orlo + M || cz < T.z0 - M || cz > z1 - orlo + M) continue;
      for (let q = 0; q < Math.min(8, Math.ceil(n / 4)); q++) {
        const h = hash(i * 31 + q * 977, j * 53 + q * 131);
        const x = (i * 180 + 15 + hash(q * 71 + i, j) % 150 - ox) / k, z = j * 180 + 15 + hash(j, q * 113 + i) % 150 - oz;
        if (prova.isPointInPath(fuori, x, z, 'evenodd') && libero(x, z)) list.push([x, z, h]);
      }
    }
    if (!list.length) return null;
    const body = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const top = new THREE.ConeGeometry(0.75, 0.5, 4).rotateY(Math.PI / 4).translate(0, 1.25, 0);
    const walls = new THREE.InstancedMesh(body, new THREE.MeshLambertMaterial({ emissive: '#2a241c' }), list.length);
    const roofs = new THREE.InstancedMesh(top, new THREE.MeshLambertMaterial({ flatShading: true }), list.length);
    const WALLS = ['#f0d3a4', '#eab08a', '#f7e7c4', '#de9274', '#f1e6d8', '#dcbb98', '#fbf1dd'].map(rgb);
    const ROOFS = ['#b4603f', '#c2704a', '#a35038', '#99604a'].map(rgb);
    const dummy = new THREE.Object3D();
    list.forEach(([x, z, h], q) => {
      dummy.position.set(x, city.ground(x, z) - 0.5, z);
      dummy.rotation.set(0, (h % 16) / 16 * Math.PI, 0);
      dummy.scale.set(8 + h % 7, 5.5 + h % 4, 8 + h % 5);
      dummy.updateMatrix();
      walls.setMatrixAt(q, dummy.matrix);
      roofs.setMatrixAt(q, dummy.matrix);
      walls.setColorAt(q, WALLS[h % WALLS.length]);
      roofs.setColorAt(q, ROOFS[h % ROOFS.length]);
    });
    const group = new THREE.Group();
    group.add(walls, roofs);
    return group;
  }

  return {
    case: case_,
    // "g" disegna in metri della città; "largo" ingrossa le strade sulle mappe piccole
    disegna(g, largo = 0) {
      g.save();
      g.clip(fuori, 'evenodd');
      g.drawImage(largo ? cartina : carta, (R.x0 + u0 / scala - ox) / k, R.z0 + v0 / scala - oz, carta.width / scala / k, carta.height / scala);
      g.lineCap = g.lineJoin = 'round';
      g.setLineDash([]);
      for (const kind of [3, 2, 1, 0]) {
        g.strokeStyle = largo ? '#ffffff' : asfalto || STRADE[kind][1];
        g.lineWidth = Math.max(STRADE[kind][0], largo);
        g.beginPath();
        for (const p of strade[kind]) {
          g.moveTo(p[0], p[1]);
          for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
        }
        g.stroke();
      }
      g.restore();
    },
  };
}
