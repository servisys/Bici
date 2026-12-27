// Le forme del traffico: auto (tre carrozzerie), furgone, corriera, bicicletta e le persone a
// pezzi. Un colore per vertice e pochi disegni per tutti, per non pesare sul telefono. Le auto
// in sosta usano le stesse carrozzerie (js/carshape.js). Disegni nostri, senza marchi.
import * as THREE from '../vendor/three.module.min.js';
import { rgb } from './geom.js';

const VETRO = rgb('#1b2a36'), VETRO_ALTO = rgb('#46647c'), NERO = rgb('#101113'), GOMMA = rgb('#141416'),
  PLASTICA = rgb('#1e2023'), LEGA = rgb('#aeb4ba'), CROMO = rgb('#d5d9de'), FARO = rgb('#e8eef5'), STOP = rgb('#8e0f0c'),
  FRECCIA = rgb('#d9820f'), TARGA = rgb('#eceeef'), BLU = rgb('#14408c'), BIANCO = rgb('#dfe2e4'), PELLE = rgb('#ffffff');

// ---- raccoglie triangoli; "tinta" 1 = prende il colore del singolo mezzo (carrozzeria, telaio)
class Forma {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; }
  add(geo, colore, tinta = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position.array, n = g.attributes.normal.array;
    const c = colore || rgb('#ffffff');
    for (let i = 0; i < p.length; i += 3) {
      this.p.push(p[i], p[i + 1], p[i + 2]);
      this.n.push(n[i], n[i + 1], n[i + 2]);
      this.c.push(c.r, c.g, c.b);
      this.t.push(tinta);
    }
    return this;
  }
  paint(geo) { return this.add(geo, null, 1); }
  fine() {
    const g = new THREE.BufferGeometry();
    for (const [nome, a, k] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['tinta', this.t, 1]])
      g.setAttribute(nome, new THREE.Float32BufferAttribute(a, k));
    g.computeBoundingSphere();
    return g;
  }
}

// il materiale dei mezzi: il colore del singolo mezzo va solo dove "tinta" lo dice, così
// vetri, gomme e fari restano del loro colore anche quando il disegno è uno per tutti
export function verniceTraffico() {
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: '#4d5560', side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.vertexShader = 'attribute float tinta;\n' + s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      #ifdef USE_INSTANCING_COLOR
        vColor.rgb = color.rgb * mix(vec3(1.0), instanceColor.rgb, tinta);
      #endif`);
  };
  m.customProgramCacheKey = () => 'traffico';
  return m;
}

const scatola = (x, y, z, w, h, d, rx = 0, ry = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  return g.translate(x, y, z);
};
const Y = new THREE.Vector3(0, 1, 0);
const tubo = (a, b, r, lati = 6) => {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length();
  return new THREE.CylinderGeometry(r, r, l, lati, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.normalize())).translate(...A.addScaledVector(d, l / 2).toArray());
};

// valore di una tabella [z, v] a una certa z
const interp = (t, z) => {
  if (z <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++)
    if (z <= t[i][0]) return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * (z - t[i - 1][0]) / (t[i][0] - t[i - 1][0] || 1);
  return t.at(-1)[1];
};

// ---- carrozzeria: sezioni lungo z (dalla coda al muso), ognuna divisa in fasce (fondo,
// minigonna, fiancata, vetri, tetto). Dentro una fascia la superficie è morbida, fra le fasce
// lo spigolo è netto: così vetri, linea di cintura e parafanghi si leggono.
function scocca(F, S) {
  const arco = S.ruote.r + 0.08;
  const zz = new Set([...S.larghezza, ...S.cintura, ...S.tetto, ...S.sotto].map(v => v[0]));
  for (const c of S.ruote.z) for (const k of [-1, -0.92, -0.7, -0.38, 0, 0.38, 0.7, 0.92, 1]) zz.add(+(c + k * arco).toFixed(3));
  for (const [a, b] of [...(S.montanti || []), ...(S.parabrezza || []), ...(S.finestre || [])]) { zz.add(a); zz.add(b); }
  const Z = [...zz].sort((a, b) => a - b);
  const sezione = z => {
    const w = interp(S.larghezza, z), ys = interp(S.cintura, z), yr = Math.max(ys + 0.012, interp(S.tetto, z));
    let y0 = interp(S.sotto, z);
    for (const c of S.ruote.z) if (Math.abs(z - c) < arco) y0 = Math.max(y0, S.ruote.r + Math.sqrt(arco * arco - (z - c) ** 2) - 0.02);
    const su = Math.min(1, (yr - ys) / 0.3), wr = w * (0.86 - (0.86 - S.spalle) * su), wm = w * (0.95 - (0.95 - S.spalle) * su);
    return [[0, y0], [w * 0.86, y0], [w * 0.975, Math.max(y0 + 0.04, 0.46)], [w, Math.max(y0 + 0.1, ys - 0.24)], [w * 0.965, ys],
      [wr, yr - Math.min(0.07, (yr - ys) * 0.5)], [wr * 0.86, yr], [0, yr + 0.035]];
  };
  const P = Z.map(sezione);
  const in_ = (lista, z) => (lista || []).some(([a, b]) => z > a && z < b);
  const dentroCabina = z => interp(S.tetto, z) - interp(S.cintura, z) > 0.12;
  const fasce = [[0, 1], [1, 2], [2, 4], [4, 5], [5, 7]];
  fasce.forEach(([da, a], f) => {
    for (const s of [1, -1]) {
      const n = a - da + 1, pos = [], idx = [];
      Z.forEach((z, i) => { for (let k = da; k <= a; k++) pos.push(s * P[i][k][0], P[i][k][1], z); });
      for (let i = 0; i + 1 < Z.length; i++)
        for (let k = 0; k < n - 1; k++) {
          const v = i * n + k, q = v + n;
          s > 0 ? idx.push(v, v + 1, q + 1, v, q + 1, q) : idx.push(v, q + 1, v + 1, v, q, q + 1);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const piatta = g.toNonIndexed(), p = piatta.attributes.position.array, nor = piatta.attributes.normal.array;
      let j = 0;
      for (let i = 0; i + 1 < Z.length; i++) {
        const z = (Z[i] + Z[i + 1]) / 2, cab = dentroCabina(z);
        for (let k = da; k < a; k++) {
          let col = null, tinta = 1;
          if (f === 0) { col = NERO; tinta = 0; }
          else if (f === 1) { col = PLASTICA; tinta = 0; }
          else if (f === 3 && cab && !in_(S.montanti, z) && (!S.finestre || in_(S.finestre, z))) { col = VETRO; tinta = 0; }
          else if (f === 4 && k === 6 && in_(S.parabrezza, z)) { col = VETRO_ALTO; tinta = 0; }
          else if (S.fascia && f === 2 && k === 2) col = S.fascia, tinta = 0;
          const c = col || BIANCO;
          for (let v = 0; v < 6; v++, j += 3) {
            F.p.push(p[j], p[j + 1], p[j + 2]);
            F.n.push(nor[j], nor[j + 1], nor[j + 2]);
            F.c.push(...(tinta ? [1, 1, 1] : [c.r, c.g, c.b]));
            F.t.push(tinta);
          }
        }
      }
    }
  });
  // muso e coda: chiusi a ventaglio
  for (const [i, verso] of [[0, -1], [Z.length - 1, 1]]) {
    const anello = [...P[i].map(([x, y]) => [x, y]), ...P[i].slice(1, -1).reverse().map(([x, y]) => [-x, y])];
    const cy = (P[i][0][1] + P[i].at(-1)[1]) / 2;
    for (let k = 0; k < anello.length; k++) {
      const a = anello[k], b = anello[(k + 1) % anello.length];
      const tri = verso > 0 ? [[0, cy], a, b] : [[0, cy], b, a];
      for (const [x, y] of tri) { F.p.push(x, y, Z[i]); F.n.push(0, 0, verso); F.c.push(1, 1, 1); F.t.push(1); }
    }
  }
}

// ruota con pneumatico, cerchio in lega a razze e mozzo; l'asse è x
function ruota(F, x, y, z, r, largo) {
  const s = Math.sign(x), h = largo / 2, c = r * 0.66;
  const profilo = [[c, -h], [r - 0.035, -h], [r, -h * 0.6], [r, h * 0.6], [r - 0.035, h], [c, h]].map(q => new THREE.Vector2(...q));
  F.add(new THREE.LatheGeometry(profilo, 16).rotateZ(Math.PI / 2).translate(x, y, z), GOMMA);
  const faccia = x + s * (h - 0.02);
  F.add(new THREE.CircleGeometry(c, 16).rotateY(s * Math.PI / 2).translate(faccia - s * 0.03, y, z), NERO);
  F.add(new THREE.RingGeometry(c * 0.82, c, 16).rotateY(s * Math.PI / 2).translate(faccia, y, z), LEGA);
  for (let k = 0; k < 5; k++)
    F.add(new THREE.PlaneGeometry(c * 0.2, c * 0.86).translate(0, c * 0.43, 0).rotateZ(k * Math.PI * 0.4).rotateY(s * Math.PI / 2).translate(faccia, y, z), LEGA);
  F.add(new THREE.CircleGeometry(c * 0.24, 10).rotateY(s * Math.PI / 2).translate(faccia + s * 0.012, y, z), CROMO);
}

// targa senza scritte, con le due fasce blu
function targa(F, y, z, verso) {
  const ry = verso > 0 ? 0 : Math.PI, piano = (w, x, dz, col) => F.add(new THREE.PlaneGeometry(w, 0.11).rotateY(ry).translate(x, y, z + verso * dz), col);
  piano(0.5, 0, 0, TARGA);
  for (const x of [-0.225, 0.225]) piano(0.05, x, 0.004, BLU);
}

function accessori(F, S, o) {
  const [z0, z1] = [S.larghezza[0][0], S.larghezza.at(-1)[0]], w = z => interp(S.larghezza, z);
  for (const x of [-1, 1]) for (const z of S.ruote.z) {
    ruota(F, x * (w(z) - S.ruote.l / 2 - 0.005), S.ruote.r, z, S.ruote.r, S.ruote.l);
    F.add(scatola(x * (w(z) - S.ruote.l - 0.05), S.ruote.r * 1.5, z, 0.04, S.ruote.r * 1.3, S.ruote.r * 1.8), NERO);      // il vano ruota
  }
  const yf = interp(S.cintura, z1) - 0.09, yc = interp(S.cintura, z0) - 0.1;
  for (const x of [-1, 1]) {
    F.add(scatola(x * w(z1) * 0.68, yf, z1 + 0.004, w(z1) * 0.42, o.faro || 0.1, 0.02), FARO);
    F.add(scatola(x * w(z1) * 0.91, yf, z1 - 0.03, 0.05, o.faro || 0.1, 0.07), FRECCIA);
    F.add(scatola(x * w(z0) * 0.76, yc, z0 - 0.004, w(z0) * 0.24, o.stop || 0.2, 0.02), STOP);
    F.add(scatola(x * w(z0) * 0.76, yc - (o.stop || 0.2) / 2 - 0.025, z0 - 0.004, w(z0) * 0.24, 0.04, 0.02), FRECCIA);
    // specchietto, maniglie, fessure delle portiere, cornice sotto i vetri
    const zs = o.specchio, ys = interp(S.cintura, zs);
    F.add(tubo([x * w(zs) * 0.94, ys, zs], [x * (w(zs) + 0.1), ys + 0.05, zs], 0.022), PLASTICA);
    F.paint(scatola(x * (w(zs) + 0.13), ys + 0.09, zs, o.grande ? 0.12 : 0.15, o.grande ? 0.3 : 0.11, 0.09));
    F.add(scatola(x * (w(zs) + 0.13), ys + 0.09, zs - 0.048, 0.11, o.grande ? 0.25 : 0.08, 0.006), CROMO);
    for (const z of o.porte || []) {
      const hi = interp(S.cintura, z), lo = interp(S.sotto, z) + 0.14;
      F.add(scatola(x * (w(z) - 0.004), (hi + lo) / 2 - 0.02, z, 0.012, hi - lo - 0.06, 0.012), NERO);
    }
    for (const z of o.maniglie || []) F.add(scatola(x * (w(z) - 0.006), interp(S.cintura, z) - 0.1, z, 0.025, 0.032, 0.15), o.cromate ? CROMO : PLASTICA);
  }
  F.add(scatola(0, yf - 0.02, z1 + 0.002, w(z1) * 0.78, o.griglia || 0.13, 0.015), NERO);
  for (let k = 0; k < 3; k++) F.add(scatola(0, yf - 0.06 + k * 0.04, z1 + 0.012, w(z1) * 0.7, 0.008, 0.006), LEGA);
  F.add(scatola(0, 0.44, z1 - 0.02, w(z1) * 1.7, 0.16, 0.07), PLASTICA);
  F.add(scatola(0, 0.48, z0 + 0.02, w(z0) * 1.75, 0.18, 0.07), PLASTICA);
  targa(F, 0.47, z1 + 0.02, 1);
  targa(F, o.targaDietro ?? yc, z0 - 0.022, -1);
}

const RUOTE = { z: [-1.32, 1.32], r: 0.34, l: 0.21 };
const COFANO = [[-2.05, 0.9], [-1.5, 0.99], [-0.4, 0.98], [0.9, 0.95], [1.3, 0.9], [1.85, 0.79], [2.08, 0.66]];
const PIANTA = [[-2.05, 0.74], [-1.93, 0.84], [-1.5, 0.89], [0.8, 0.89], [1.6, 0.87], [1.95, 0.8], [2.08, 0.66]];
const FONDO = [[-2.05, 0.46], [-1.8, 0.3], [1.8, 0.28], [2.08, 0.4]];
const AUTO = {
  // due volumi
  compatta: { ruote: RUOTE, larghezza: PIANTA, sotto: FONDO, spalle: 0.72, cintura: COFANO,
    tetto: [[-2.05, 0.9], [-1.92, 1.1], [-1.55, 1.45], [-1.0, 1.52], [-0.2, 1.53], [0.25, 1.48], [1.12, 0.96]],
    montanti: [[-1.55, -1.28], [-0.42, -0.3]], parabrezza: [[0.25, 1.12], [-1.92, -1.55]] },
  // tre volumi, con il baule
  berlina: { ruote: RUOTE, larghezza: PIANTA, sotto: FONDO, spalle: 0.7, cintura: COFANO,
    tetto: [[-2.05, 0.92], [-1.55, 1.02], [-1.3, 1.05], [-0.7, 1.41], [-0.3, 1.46], [0.2, 1.43], [1.05, 0.96]],
    montanti: [[-0.82, -0.66], [-0.14, -0.02]], parabrezza: [[0.2, 1.05], [-1.3, -0.7]] },
  // familiare alta, da famiglia
  familiare: { ruote: { z: [-1.32, 1.32], r: 0.36, l: 0.22 }, larghezza: PIANTA, spalle: 0.76,
    sotto: [[-2.05, 0.52], [-1.8, 0.36], [1.8, 0.34], [2.08, 0.46]], cintura: [[-2.05, 1.02], [-1.5, 1.07], [-0.4, 1.05], [0.95, 1.02], [1.35, 0.99], [1.85, 0.9], [2.08, 0.76]],
    tetto: [[-2.05, 1.12], [-1.88, 1.62], [-1.4, 1.69], [-0.2, 1.69], [0.3, 1.63], [1.15, 1.03]],
    montanti: [[-1.86, -1.62], [-0.95, -0.85], [-0.12, -0.02]], parabrezza: [[0.3, 1.15], [-2.05, -1.88]] },
};

export function formaAuto(tipo = 'compatta') {
  const S = AUTO[tipo], F = new Forma();
  scocca(F, S);
  accessori(F, S, { specchio: 0.95, porte: [0.84, -0.22, -0.86], maniglie: [0.0, -0.7], cromate: tipo === 'berlina' });
  if (tipo === 'familiare') for (const x of [-0.6, 0.6]) F.add(tubo([x, 1.76, -1.4], [x, 1.76, 0.0], 0.025), LEGA);
  F.add(tubo([0, 1.5, -1.0], [0, 1.78, -1.28], 0.008, 4), NERO);        // antenna
  return F.fine();
}

export function formaFurgone() {
  const S = {
    ruote: { z: [-1.6, 1.62], r: 0.36, l: 0.23 }, spalle: 0.9,
    larghezza: [[-2.5, 0.93], [-2.4, 0.99], [1.5, 0.99], [2.1, 0.96], [2.45, 0.84]],
    sotto: [[-2.5, 0.52], [-2.3, 0.38], [2.2, 0.36], [2.45, 0.46]],
    cintura: [[-2.5, 1.25], [1.3, 1.25], [1.9, 1.16], [2.3, 0.98], [2.45, 0.82]],
    tetto: [[-2.5, 2.2], [-2.4, 2.34], [0.9, 2.36], [1.35, 2.25], [2.05, 1.22]],
    finestre: [[0.62, 2.0]], parabrezza: [[1.35, 2.05]], montanti: [[1.5, 1.56]],
  };
  const F = new Forma();
  scocca(F, S);
  accessori(F, S, { specchio: 1.82, grande: true, porte: [1.72, 0.58, -0.75], maniglie: [0.75, 0.4], stop: 0.5, targaDietro: 0.66, faro: 0.13 });
  F.add(scatola(0, 1.4, -2.505, 0.012, 1.6, 0.01), NERO);                // le due porte dietro
  F.add(scatola(0, 0.62, 0, 1.99, 0.09, 2.3), PLASTICA);
  return F.fine();
}

export function formaCorriera() {
  const passo = 1.45, finestre = [], montanti = [];
  for (let z = -5.0; z < 4.4; z += passo) finestre.push([z + 0.05, z + passo - 0.05]);
  finestre.push([4.66, 5.5]);
  const S = {
    ruote: { z: [-3.1, 3.55], r: 0.48, l: 0.3 }, spalle: 0.96,
    larghezza: [[-5.5, 1.16], [-5.35, 1.25], [5.1, 1.25], [5.35, 1.22], [5.5, 1.12]],
    sotto: [[-5.5, 0.55], [-5.3, 0.36], [5.3, 0.36], [5.5, 0.5]],
    cintura: [[-5.5, 1.42], [4.4, 1.42], [4.9, 1.18], [5.5, 1.12]],
    tetto: [[-5.5, 2.95], [-5.35, 3.12], [4.9, 3.12], [5.3, 2.98], [5.5, 2.55]],
    finestre, montanti, parabrezza: [[5.3, 5.5]], fascia: rgb('#d8dadd'),
  };
  const F = new Forma();
  scocca(F, S);
  accessori(F, S, { specchio: 5.3, grande: true, stop: 0.5, targaDietro: 0.85, faro: 0.16, griglia: 0.2 });
  // parabrezza, lunotto, cartello di linea, porte a destra di chi guida e condizionatore
  F.add(scatola(0, 1.9, 5.505, 2.12, 1.45, 0.012), VETRO);
  F.add(scatola(0, 1.9, 5.515, 0.03, 1.45, 0.006), NERO);
  F.add(scatola(0, 2.78, 5.506, 1.5, 0.24, 0.012), NERO);
  F.add(scatola(0, 2.78, 5.514, 1.1, 0.09, 0.006), FRECCIA);
  F.add(scatola(0, 2.3, -5.505, 1.9, 0.8, 0.012), VETRO);
  for (const z of [4.6, -0.2]) {
    F.add(scatola(-1.252, 1.55, z, 0.012, 2.3, 1.15), NERO);
    for (const k of [-0.27, 0.27]) F.add(scatola(-1.262, 1.62, z + k, 0.008, 2.0, 0.46), VETRO);
  }
  F.add(scatola(0, 3.24, -1.6, 1.8, 0.2, 3.2), BIANCO).add(scatola(0, 3.2, 2.6, 1.6, 0.12, 1.4), BIANCO);
  return F.fine();
}

// bicicletta da città; il telaio prende il colore del singolo mezzo
export function formaBici() {
  const F = new Forma();
  for (const z of [-0.55, 0.55]) {
    F.add(new THREE.TorusGeometry(0.325, 0.022, 5, 22).rotateY(Math.PI / 2).translate(0, 0.35, z), GOMMA);
    F.add(new THREE.TorusGeometry(0.295, 0.008, 3, 22).rotateY(Math.PI / 2).translate(0, 0.35, z), LEGA);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 6, c = Math.cos(a) * 0.29, s = Math.sin(a) * 0.29;
      F.add(tubo([0, 0.35 - s, z - c], [0, 0.35 + s, z + c], 0.0035, 3), LEGA);
    }
    F.add(new THREE.TorusGeometry(0.36, 0.012, 3, 14, Math.PI * 0.62).rotateZ(Math.PI * 0.19).rotateY(Math.PI / 2).translate(0, 0.35, z), PLASTICA);      // parafango
  }
  const post = [0, 0.35, -0.55], ant = [0, 0.35, 0.55], mc = [0, 0.3, -0.08], sella = [0, 0.82, -0.22], sterzo = [0, 0.82, 0.36], man = [0, 1.02, 0.33];
  for (const [a, b] of [[post, mc], [post, sella], [mc, sella], [mc, sterzo], [sella, sterzo], [sterzo, ant], [sterzo, man]]) F.paint(tubo(a, b, 0.019));
  F.add(tubo([-0.25, 1.03, 0.3], [0.25, 1.03, 0.3], 0.014), PLASTICA);
  for (const x of [-0.23, 0.23]) F.add(tubo([x - 0.05, 1.03, 0.3], [x + 0.05, 1.03, 0.3], 0.022), NERO);
  F.add(tubo(sella, [0, 0.9, -0.24], 0.014), LEGA).add(scatola(0, 0.92, -0.23, 0.11, 0.035, 0.24), NERO);
  F.add(new THREE.TorusGeometry(0.085, 0.01, 4, 16).rotateY(Math.PI / 2).translate(0.035, mc[1], mc[2]), PLASTICA);
  F.add(scatola(0, 0.72, 0.58, 0.06, 0.05, 0.05), FARO).add(scatola(0, 0.72, -0.82, 0.05, 0.04, 0.03), STOP);
  return F.fine();
}

// ---- le persone, a pezzi: ogni pezzo ha l'origine nella giuntura e pende verso il basso,
// il colore lo dà chi lo usa (bianco = tinta unita)
const tornio = (punti, lati = 10, schiaccia = 1) => {
  const g = new THREE.LatheGeometry(punti.map(([r, y]) => new THREE.Vector2(r, y)), lati);
  if (schiaccia !== 1) { g.scale(1, 1, schiaccia); g.computeVertexNormals(); }
  return g;
};
const unisci = (...parti) => {
  const F = new Forma();
  for (const [g, c] of parti) F.add(g, c || PELLE);
  return F.fine();
};
const osso = (lungo, r0, pancia, r1) => tornio([[0.001, -lungo - r1 * 0.6], [r1, -lungo], [r1 * 1.05, -lungo * 0.8], [pancia, -lungo * 0.35], [r0, -lungo * 0.08], [r0 * 0.85, r0 * 0.5], [0.001, r0 * 0.75]], 8);
const ell = (x, y, z, rx, ry, rz, a = 10, b = 8) => new THREE.SphereGeometry(1, a, b).scale(rx, ry, rz).translate(x, y, z);

export function formePersona() {
  return {
    // busto con la giacca: dal bacino (0) alle spalle, con il collo della giacca
    busto: unisci([tornio([[0.001, -0.035], [0.154, -0.035], [0.14, 0.13], [0.152, 0.27], [0.18, 0.39], [0.2, 0.455], [0.19, 0.505], [0.14, 0.548], [0.07, 0.585], [0.055, 0.58]], 12, 0.64)]),
    cappotto: unisci([tornio([[0.172, -0.36], [0.158, -0.18], [0.144, 0.04], [0.135, 0.12]], 12, 0.72)]),
    bacino: unisci([tornio([[0.001, -0.14], [0.08, -0.12], [0.146, -0.045], [0.14, 0.02], [0.11, 0.06], [0.001, 0.06]], 12, 0.64)]),
    // testa, collo, naso e orecchie; occhi e bocca appena accennati
    testa: unisci([tornio([[0.05, -0.12], [0.048, -0.05]], 8)], [ell(0, 0.035, 0.005, 0.084, 0.11, 0.096, 12, 10)],
      [ell(0, 0.02, 0.102, 0.016, 0.028, 0.018, 6, 4)], [ell(-0.084, 0.03, -0.005, 0.012, 0.028, 0.018, 6, 4)], [ell(0.084, 0.03, -0.005, 0.012, 0.028, 0.018, 6, 4)],
      [ell(-0.03, 0.048, 0.092, 0.011, 0.006, 0.006, 6, 4), rgb('#2a2224')], [ell(0.03, 0.048, 0.092, 0.011, 0.006, 0.006, 6, 4), rgb('#2a2224')],
      [ell(0, -0.022, 0.09, 0.024, 0.006, 0.008, 6, 4), rgb('#9a6660')]),
    corti: unisci([new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.092, 0.11, 0.106).rotateX(-0.42).translate(0, 0.045, -0.004)]),
    lunghi: unisci([new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(0.097, 0.114, 0.11).rotateX(-0.45).translate(0, 0.043, -0.004)],
      [ell(0, -0.045, -0.055, 0.092, 0.14, 0.055, 10, 8)]),
    berretto: unisci([new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.098, 0.12, 0.112).rotateX(-0.28).translate(0, 0.058, -0.004)],
      [new THREE.TorusGeometry(0.093, 0.011, 4, 16).rotateX(Math.PI / 2).scale(1, 1, 1.14).rotateX(-0.28).translate(0, 0.058, -0.004)]),
    coscia: unisci([osso(0.43, 0.082, 0.072, 0.052)]),
    stinco: unisci([osso(0.42, 0.054, 0.056, 0.037)]),
    scarpa: unisci([ell(0, -0.025, 0.055, 0.056, 0.045, 0.13, 10, 6)], [scatola(0, -0.062, 0.055, 0.108, 0.022, 0.245), rgb('#6a6a6a')]),
    omero: unisci([osso(0.3, 0.05, 0.047, 0.036)]),
    avambraccio: unisci([osso(0.27, 0.038, 0.038, 0.027)]),
    mano: unisci([ell(0, -0.045, 0, 0.026, 0.058, 0.038, 8, 6)]),
    zaino: unisci([ell(0, 0.31, -0.155, 0.125, 0.18, 0.082, 10, 8)], [scatola(-0.09, 0.4, 0.107, 0.024, 0.25, 0.012), rgb('#999999')], [scatola(0.09, 0.4, 0.107, 0.024, 0.25, 0.012), rgb('#999999')]),
    borsa: unisci([scatola(0, -0.16, 0, 0.09, 0.22, 0.3)], [new THREE.TorusGeometry(0.07, 0.008, 4, 10, Math.PI).rotateY(Math.PI / 2).translate(0, -0.05, 0), rgb('#777777')]),
  };
}
