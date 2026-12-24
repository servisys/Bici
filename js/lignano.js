// Lignano Sabbiadoro: la Terrazza a Mare, il faro rosso di Punta Faro, gli
// ombrelloni sulla spiaggia, le barche in darsena e la fontana in piazza.
// Modelli provvisori, senza immagini di riferimento; gli edifici si cercano per
// nome, così restano giusti anche se i dati vengono rigenerati.
import * as THREE from '../vendor/three.module.min.js';
import { box, lathe, rgb, hash } from './geom.js';
import { wallSeg } from './monumenti.js';
import { barche } from './costiera.js';

const P = (x, z) => new THREE.Vector2(x, z);
const caso = (a, b) => hash(a, b) % 100 / 100;          // a caso ma sempre uguale
const BIANCO = '#e9e6dc', VETRO = '#4f6b78';
const TERRAZZA = [984, -942], FARO = [1513, -2046], FONTANA = [796, -1169.5];

export function lignanoPrima(city) {
  city.landmarks.forEach((nome, i) => { if (nome === 'Terrazza a Mare') city.buildings[i].skip = true; });
}

// la conchiglia sul mare: piattaforma a filo d'acqua (ci si arriva in bici), corpo tondo a vetrate e il tetto
// a ventaglio con le nervature che salgono verso il mare
function terrazza(city, M) {
  const [cx, cz] = TERRAZZA, y = -3, mare = Math.atan2(0.83, 0.56);      // direzione (x, z) verso il largo
  const Q = (a, r, h) => [cx + Math.cos(mare + a) * r, y + h, cz + Math.sin(mare + a) * r];
  const spicchi = 28, R = 27;
  for (let k = 0; k < spicchi; k++) {
    const a = k / spicchi * Math.PI * 2, b = (k + 1) / spicchi * Math.PI * 2;
    M.stone.quad(Q(a, R, 2), Q(b, R, 2), Q(b, R, 3.12), Q(a, R, 3.12), rgb('#cfccc2'), [0, 0, 3, 0, 3, 0.3, 0, 0.3]);
    M.plain.tri(Q(0, 0, 3.12), Q(a, R, 3.12), Q(b, R, 3.12), rgb('#cdc3ab'));
    M.plain.quad(Q(a, 17, 3.2), Q(b, 17, 3.2), Q(b, 17, 7), Q(a, 17, 7), rgb(k % 2 ? VETRO : '#5d7b88'));
    M.plain.quad(Q(a, 18, 7), Q(b, 18, 7), Q(b, 18, 7.6), Q(a, 18, 7.6), rgb(BIANCO));
    M.plain.tri(Q(0, 0, 7.6), Q(a, 18, 7.6), Q(b, 18, 7.6), rgb(BIANCO));
    if (k % 2 === 0) box(M.plain, Q(a, R - 0.3, 0)[0], y + 3.2, Q(a, R - 0.3, 0)[2], 0.12, 1.1, 0.12, rgb(BIANCO), 0);
    M.plain.quad(Q(a, R - 0.3, 4.2), Q(b, R - 0.3, 4.2), Q(b, R - 0.3, 4.32), Q(a, R - 0.3, 4.32), rgb(BIANCO));
  }
  const costole = 14, apertura = 2.3;
  const punta = Q(Math.PI, 9, 8);
  for (let k = 0; k < costole; k++) {
    const a = -apertura / 2 + apertura * k / costole, b = -apertura / 2 + apertura * (k + 1) / costole, m = (a + b) / 2;
    const alto = t => 13 + 5 * Math.cos(t * 1.2);
    for (const [p, q] of [[a, m], [m, b]]) {
      const hp = alto(p) + (p === m ? 1.1 : 0), hq = alto(q) + (q === m ? 1.1 : 0);
      M.plain.tri(punta, Q(p, 21, hp), Q(q, 21, hq), rgb(p === a ? BIANCO : '#d7d4ca'));
    }
    M.plain.quad(Q(a, 17, 7.6), Q(b, 17, 7.6), Q(b, 21, alto(b)), Q(a, 21, alto(a)), rgb(k % 2 ? VETRO : '#5d7b88'));
  }
  // il corpo è chiuso: ci si gira attorno sulla piattaforma
  for (let k = 0; k < 12; k++) {
    const p = Q(k / 12 * Math.PI * 2, 17.3, 0), q = Q((k + 1) / 12 * Math.PI * 2, 17.3, 0);
    wallSeg(city, P(p[0], p[2]), P(q[0], q[2]));
  }
}

function faro(city, M) {
  const [x, z] = FARO;
  // la scogliera che lo lega alla riva
  for (let k = 0; k <= 40; k++) {
    const t = k / 40, px = 1362 + (x - 1362) * t, pz = -2001 + (z + 2001) * t;
    for (let j = -1; j <= 1; j++) box(M.stone, px + j * 0.4 + caso(k, j) * 1.2, city.height(px, pz + j * 1.3) - 0.7, pz + j * 1.3, 1.7, 0.8 + caso(k + 50, j) * 0.6, 1.6, rgb(j ? '#b5b0a2' : '#d3cec0'), caso(k, j + 9) * 3);
  }
  lathe(M.stone, x, z, 0, [[3.2, 0], [3.2, 1.4], [0.1, 1.45]], rgb('#b9b5a9'), 14);
  lathe(M.plain, x, z, 1.4, [[1.25, 0], [1, 6.5], [1.45, 6.6], [1.45, 6.9], [0.1, 6.95]], rgb('#c3352b'), 14);
  lathe(M.plain, x, z, 8.3, [[0.75, 0], [0.75, 1.3]], rgb('#dfe7ea'), 10);
  lathe(M.plain, x, z, 9.6, [[1, 0], [0.6, 0.5], [0.08, 1]], rgb('#c3352b'), 10);
  for (let k = 0; k < 10; k++) box(M.plain, x + Math.cos(k / 10 * Math.PI * 2) * 1.35, 8.3, z + Math.sin(k / 10 * Math.PI * 2) * 1.35, 0.08, 0.9, 0.08, rgb('#7e231d'), 0);
}

function fontana(city, M) {
  const [x, z] = FONTANA, y = city.height(x, z);
  lathe(M.stone, x, z, y, [[6.2, 0], [6.2, 0.55], [5.6, 0.6], [5.6, 0.3]], rgb('#d5d1c4'), 24);
  lathe(M.plain, x, z, y + 0.3, [[5.6, 0], [0.1, 0.02]], rgb('#5fa8c4'), 24);
  lathe(M.stone, x, z, y + 0.3, [[1, 0], [0.45, 0.4], [0.35, 1.5], [1.5, 1.8], [0.2, 2], [0.15, 2.8], [0.02, 2.9]], rgb('#d5d1c4'), 14);
}

// file di ombrelloni sulle spiagge grandi, un colore per ogni stabilimento;
// divisi a riquadri, così la scheda disegna solo quelli inquadrati
function ombrelloni(city, scene) {
  const colori = ['#2f6fb5', '#d8483c', '#f0c33c', '#3f9a66', '#e8822f', '#e9e6dc'];
  const riquadri = new Map();
  for (const a of city.areas) {
    if (a.kind !== 'sand') continue;
    const [x0, z0, x1, z1] = a.box;
    if ((x1 - x0) * (z1 - z0) < 6000) continue;                  // le buche del golf restano vuote
    const anelli = a.rings, dentro = (x, z) => anelli.reduce((n, r) => {
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
        if (r[i + 1] > z !== r[j + 1] > z && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) n = !n;
      return n;
    }, false);
    for (let x = Math.ceil(x0 / 7) * 7; x < x1; x += 7)
      for (let z = Math.ceil(z0 / 7) * 7; z < z1; z += 7) {
        if (Math.hypot(x - FARO[0], z - FARO[1]) < 190 || !dentro(x, z) || !dentro(x + 3, z + 3) || !dentro(x - 3, z - 3)) continue;
        const k = `${Math.floor(x / 280)},${Math.floor(z / 280)}`;
        if (!riquadri.has(k)) riquadri.set(k, new Map());
        riquadri.get(k).set(`${x},${z}`, [x, z]);
      }
  }
  const telo = new THREE.ConeGeometry(1.45, 0.6, 8, 1, true).translate(0, 2.25, 0);
  const palo = new THREE.CylinderGeometry(0.04, 0.04, 2.2, 3, 1, true).translate(0, 1.1, 0);
  const stoffa = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading: true }), legno = new THREE.MeshLambertMaterial({ color: '#d9d5cc' });
  const posa = new THREE.Object3D(), tinta = new THREE.Color();
  for (const posti of riquadri.values()) {
    const tetti = new THREE.InstancedMesh(telo, stoffa, posti.size), pali = new THREE.InstancedMesh(palo, legno, posti.size);
    let n = 0;
    for (const [x, z] of posti.values()) {
      posa.position.set(x, city.height(x, z), z); posa.updateMatrix();
      tetti.setMatrixAt(n, posa.matrix); pali.setMatrixAt(n, posa.matrix);
      tetti.setColorAt(n, tinta.set(colori[Math.abs(Math.floor((x - z) / 190)) % colori.length]));
      n++;
    }
    for (const m of [tetti, pali]) { m.computeBoundingSphere(); scene.add(m); }
  }
}

export function lignano(city, M, scene) {
  terrazza(city, M);
  faro(city, M);
  fontana(city, M);
  ombrelloni(city, scene);
  for (const [x, z, r] of [[770, -1760, 130], [1330, -1930, 120]]) barche(city, M, x, z, r);
}
