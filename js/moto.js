// Le due moto: da strada (veloce, carenata, pieghe lunghe) e da cross (alta, leggera, salta).
// Si staccano da terra sulle rampe, sui dossi presi di slancio e col pulsante SALTA.
import { quandoServe } from './quando-serve.js';
import { fondo } from './guida.js';
import { postoMoto } from './posto.js';
import * as THREE from '../vendor/three.module.min.js';
import { Ride } from './mezzi.js';
import { Bike } from './bike.js';
import { VELOCITA, FRENO_MOTORE } from './velocita.js';
import { slide, Skid } from './derapata.js';
import { Mesh, rgb } from './geom.js';
import { Pezzi, guscio, tra, curva, cassa, palla as bolla, pneumatico, anello, disco, giunto, targa, vernice, cromo, metallo, plastica, gomma, vetro, fanale } from './officina.js';
import { guidatore } from './guidatore.js';

const G = 9.81, Y = new THREE.Vector3(0, 1, 0);
const TIPI = {
  motostrada: { colore: '#c8102e', ruota: 0.31, gomma: 0.075, asse: 0.71, spinta: [7, 9.5], piega: 0.82, salto: 3.3, fuori: 3.5, scarto: 1.5 },
  motocross: { colore: '#ff7a00', ruota: 0.36, gomma: 0.062, asse: 0.74, spinta: [6, 7.5], piega: 0.6, salto: 4.8, fuori: 0.3, scarto: 1.1 },
};

// ---- le rampe: [x, z, direzione]; lunghe 5 m, alte 1,2
const LUNGA = 5, LARGA = 3.2, ALTA = 1.2;
const rampe = city => city.rampe || [];
// a Udine: nei due parcheggi dello stadio, in Piazza I Maggio e al Parco del Cormor, sempre fuori strada
export const RAMPE_UDINE = [[-2534, -2030, 1.284], [-2540, -1840, 0], [209, -322, 1.57], [-2196, -1172, 1.57]];
export function quotaRampa(city, x, z) {
  for (const [rx, rz, h] of rampe(city)) {
    const dx = x - rx, dz = z - rz, avanti = dx * Math.sin(h) + dz * Math.cos(h), lato = dx * Math.cos(h) - dz * Math.sin(h);
    if (avanti >= 0 && avanti <= LUNGA && Math.abs(lato) <= LARGA / 2) return ALTA * avanti / LUNGA;
  }
  return 0;
}
export function disegnaRampe(city, scene, posti) {
  city.rampe = posti;
  if (!posti.length) return;
  const M = new Mesh();
  for (const [x, z, h] of rampe(city)) {
    const s = Math.sin(h), c = Math.cos(h), y = city.height(x, z);
    const P = (a, l, q) => [x + s * a + c * l, y + q, z + c * a - s * l];
    for (let i = 0; i < 10; i++) {
      const a = i * LUNGA / 10, b = a + LUNGA / 10;
      M.quad(P(a, -LARGA / 2, ALTA * a / LUNGA + 0.03), P(a, LARGA / 2, ALTA * a / LUNGA + 0.03), P(b, LARGA / 2, ALTA * b / LUNGA + 0.03), P(b, -LARGA / 2, ALTA * b / LUNGA + 0.03), rgb(i % 2 ? '#b07a3c' : '#c58c48'));
    }
    for (const l of [-LARGA / 2, LARGA / 2]) M.tri(P(0, l, 0), P(LUNGA, l, -0.1), P(LUNGA, l, ALTA), rgb('#7a5228'));
    M.quad(P(LUNGA, -LARGA / 2, -0.1), P(LUNGA, LARGA / 2, -0.1), P(LUNGA, LARGA / 2, ALTA), P(LUNGA, -LARGA / 2, ALTA), rgb('#5f3f1e'));
    M.quad(P(LUNGA - 0.25, -LARGA / 2, ALTA + 0.035), P(LUNGA - 0.25, LARGA / 2, ALTA + 0.035), P(LUNGA, LARGA / 2, ALTA + 0.035), P(LUNGA, -LARGA / 2, ALTA + 0.035), rgb('#f2f2ee'));
  }
  scene.add(M.build(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
}

// ---- il modello
const liscio = (color, shininess = 60) => new THREE.MeshPhongMaterial({ color, shininess, specular: '#555555', side: THREE.DoubleSide });
function pezzo(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
function tubo(parent, material, a, b, r, r1 = r) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length();
  const m = pezzo(parent, new THREE.CylinderGeometry(r1, r, l, 10), material);
  m.position.copy(A).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(Y, d.normalize());
  return m;
}
const palla = (parent, material, x, y, z, rx, ry = rx, rz = rx) => {
  const m = pezzo(parent, new THREE.SphereGeometry(1, 14, 10), material, x, y, z);
  m.scale.set(rx, ry, rz);
  return m;
};

// le carene: fra una riga di punti e la successiva una fascia tesa, curva e liscia lungo la riga,
// con la piega netta da una fascia all’altra. Ogni riga è [[x, y, z]…]; "specchio" fa anche l’altro lato
function falde(righe, specchio = true) {
  const passi = 6, pos = [], nor = [];
  const curve = righe.map(r => {
    const punti = r.map(p => new THREE.Vector3(...p));
    return punti.length > 2 ? new THREE.CatmullRomCurve3(punti, false, 'centripetal') : new THREE.LineCurve3(...punti);
  });
  const n = passi * (righe[0].length - 1);
  for (const k of specchio ? [1, -1] : [1])
    for (let i = 0; i + 1 < curve.length; i++) {
      const v = [], idx = [];
      for (const c of [curve[i], curve[i + 1]])
        for (let j = 0; j <= n; j++) { const p = c.getPoint(j / n); v.push(p.x * k, p.y, p.z); }
      for (let j = 0; j < n; j++) {
        const a = j, b = n + 1 + j;
        idx.push(...k > 0 ? [a, b, b + 1, a, b + 1, a + 1] : [a, b + 1, b, a, a + 1, b + 1]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const t = g.toNonIndexed();
      pos.push(...t.attributes.position.array);
      nor.push(...t.attributes.normal.array);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
// il disco del freno, forato
function ghiera(r0, r1, x) {
  const forma = new THREE.Shape().absarc(0, 0, r1, 0, Math.PI * 2);
  forma.holes.push(new THREE.Path().absarc(0, 0, r0, 0, Math.PI * 2, true));
  for (let i = 0; i < 18; i++) forma.holes.push(new THREE.Path().absarc(Math.cos(i * Math.PI / 9) * (r0 + r1) / 2, Math.sin(i * Math.PI / 9) * (r0 + r1) / 2, (r1 - r0) * 0.17, 0, Math.PI * 2, true));
  return new THREE.ExtrudeGeometry(forma, { depth: 0.006, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.003).rotateY(Math.PI / 2).translate(x, 0, 0);
}

function modello(tipo) {
  const T = TIPI[tipo], cross = tipo === 'motocross', R = T.ruota, A = T.asse;
  const doppia = { side: THREE.DoubleSide };
  const tinta = vernice(cross ? '#d95f00' : '#9d0b1a', { ...doppia, metalness: 0.5, roughness: 0.3 }), chiara = vernice('#e8eaec', { ...doppia, metalness: 0.1 });
  const carbonio = vernice('#0f1012', { ...doppia, metalness: 0.4, roughness: 0.45 }), fumo = vetro('#1d2a35', 0.6), pinza = vernice('#c99a2e', { metalness: 0.6 }), spalla = gomma('#2a2b2e');
  const carena = tinta, bianco = chiara, nero = plastica(), opaco = gomma('#1c1d21');
  const lucido = cromo(), alu = metallo('#b6bcc2'), ghisa = metallo('#4b4f55'), pneus = gomma(), oro = cromo('#c99a3c', 0.28);
  const root = new THREE.Group(), p = new Pezzi();
  const ruota = davanti => {
    const g = new THREE.Group(), q = new Pezzi(), rc = R - T.gomma * 2;
    q.add(pneus, pneumatico(R - (cross ? 0.012 : 0), T.gomma * 2, rc, 48));
    q.add(cross ? nero : ghisa, anello(rc, 0.016, 0, 48));
    q.add(lucido, anello(rc - 0.012, 0.006, 0.028, 48), anello(rc - 0.012, 0.006, -0.028, 48));
    q.add(ghisa, disco(0.045, 0.14));
    q.add(alu, disco(0.02, 0.2));
    for (const x of davanti && !cross ? [-0.078, 0.078] : [0.075]) q.add(alu, ghiera((cross ? 0.075 : davanti ? 0.11 : 0.07), (cross ? 0.12 : davanti ? 0.162 : 0.11), x));
    for (const x of [-1, 1]) q.add(spalla, anello(rc + T.gomma * 0.95, 0.004, x * T.gomma * 0.93, 48));        // rilievo sul fianco
    if (!cross) for (const x of [-1, 1]) q.add(tinta, anello(rc + 0.004, 0.0055, x * 0.036, 48));              // il filetto sul cerchio
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3;
      q.add(ghisa, tra([0.07, Math.cos(a) * 0.04, Math.sin(a) * 0.04], [0.075, Math.cos(a + 0.5) * (cross ? 0.11 : 0.14), Math.sin(a + 0.5) * (cross ? 0.11 : 0.14)], 0.009, 0.009, 5));
    }
    if (cross) {
      for (let i = 0; i < 32; i++) {                                          // raggi
        const a = i * Math.PI / 16, x = i % 2 ? 0.055 : -0.055, b = a + (i % 4 < 2 ? 0.7 : -0.7);
        q.add(lucido, tra([x, Math.sin(b) * 0.05, Math.cos(b) * 0.05], [0, Math.sin(a) * (rc - 0.012), Math.cos(a) * (rc - 0.012)], 0.0028, 0.0028, 3));
      }
      for (let i = 0; i < 30; i++) {                                          // tasselli
        const a = i / 30 * Math.PI * 2;
        for (const x of i % 2 ? [-0.035, 0.035] : [0]) q.add(pneus, cassa(x, Math.sin(a) * (R - 0.008), Math.cos(a) * (R - 0.008), 0.045, 0.026, 0.035, Math.PI / 2 - a));
      }
    } else for (let k = 0; k < 5; k++) for (const d of [-0.12, 0.12]) {          // cerchio in lega a razze sdoppiate
      const a = k * Math.PI * 0.4;
      q.add(ghisa, tra([0, Math.cos(a) * 0.05, Math.sin(a) * 0.05], [0, Math.cos(a + d) * (rc - 0.01), Math.sin(a + d) * (rc - 0.01)], 0.022, 0.011, 6));
    }
    q.in(g);
    return g;
  };
  const dietro = ruota(false);
  dietro.position.set(0, R, -A);
  root.add(dietro);
  const sterzo = new THREE.Group(), s2 = new Pezzi(), dz = A - 0.3;
  sterzo.position.z = dz;
  root.add(sterzo);
  const davanti = ruota(true);
  davanti.position.set(0, R, 0.3);
  sterzo.add(davanti);
  const alto = cross ? 1.12 : 0.94;                                        // altezza del manubrio
  for (const x of [-0.11, 0.11]) {                                          // forcella a steli rovesciati
    s2.add(lucido, tra([x, R, 0.3], [x * 0.92, R + (alto - R) * 0.5, 0.14], 0.022));
    s2.add(cross ? ghisa : oro, tra([x * 0.92, R + (alto - R) * 0.45, 0.156], [x * 0.85, alto - 0.03, 0], 0.034));
    s2.add(cross ? carena : ghisa, curva([[x * 1.18, R + 0.24, 0.24], [x * 1.18, R + 0.08, 0.3], [x * 1.1, R - 0.03, 0.31]], 0.022, 6, 10));
  }
  s2.add(ghisa, cassa(0, alto - 0.05, 0, 0.24, 0.05, 0.08), cassa(0, alto - 0.21, 0.055, 0.24, 0.04, 0.08));
  const ym = alto + (cross ? 0.08 : -0.01);
  s2.add(alu, curva([[-0.37, ym, -0.07], [-0.17, ym + (cross ? 0.02 : -0.02), -0.03], [0, alto, -0.02], [0.17, ym + (cross ? 0.02 : -0.02), -0.03], [0.37, ym, -0.07]], 0.014, 8, 20));
  for (const s of [-1, 1]) {
    s2.add(opaco, tra([s * 0.27, ym - 0.005, -0.055], [s * 0.39, ym, -0.075], 0.024));
    s2.add(lucido, curva([[s * 0.22, ym, -0.02], [s * 0.26, ym - 0.02, 0.04], [s * 0.37, ym - 0.01, 0.0]], 0.006, 6, 10));
    s2.add(nero, curva([[s * 0.2, ym, -0.02], [s * 0.1, alto - 0.05, 0.13], [s * 0.13, R + 0.2, 0.3], [s * 0.1, R + 0.05, 0.36]], 0.006, 5, 20));
  }
  // le pinze dei freni, fisse sugli steli
  for (const x of cross ? [0.085] : [-0.09, 0.09]) s2.add(pinza, cassa(x, R + 0.02, 0.3 - (cross ? 0.11 : 0.145), 0.035, 0.11, 0.055, 0.15));
  if (cross) {
    s2.add(tinta, falde([[[0, R + 0.46, 0.06], [0, R + 0.51, 0.3], [0, R + 0.48, 0.52], [0, R + 0.4, 0.72]],
      [[0.085, R + 0.43, 0.06], [0.1, R + 0.47, 0.3], [0.08, R + 0.44, 0.52], [0.025, R + 0.39, 0.72]],
      [[0.1, R + 0.37, 0.08], [0.115, R + 0.42, 0.28], [0.09, R + 0.4, 0.48], [0.025, R + 0.38, 0.7]]]));
    // mascherina portanumero col faro
    s2.add(chiara, falde([[[0, alto + 0.05, 0.05], [0, alto - 0.08, 0.115], [0, alto - 0.3, 0.11]],
      [[0.11, alto + 0.01, 0.03], [0.13, alto - 0.09, 0.085], [0.07, alto - 0.29, 0.085]]]));
    s2.add(fanale('#f4f8ff', 0.35), cassa(0, alto - 0.2, 0.117, 0.09, 0.07, 0.008));
  } else {
    const giro = (r, x) => Array.from({ length: 6 }, (_, i) => { const t = 0.65 + i * 0.3; return [x, R + Math.sin(t) * r, 0.3 + Math.cos(t) * r]; });
    s2.add(tinta, falde([giro(R + 0.052, 0), giro(R + 0.045, 0.06), giro(R + 0.012, 0.088), giro(R - 0.04, 0.095)]));       // parafango
  }
  s2.in(sterzo);
  // telaio, forcellone, motore con le alette, scarico, pedane, catena
  const sella = cross ? 0.95 : 0.8;
  for (const x of [-0.1, 0.1]) {
    p.add(alu, tra([x, R, -A], [x, 0.46, -0.14], 0.032, 0.045));
    p.add(cross ? alu : carena, curva([[x * 0.8, alto - 0.12, A - 0.34], [x * 1.3, 0.66, 0.05], [x, 0.46, -0.14]], 0.033, 8, 16));
    p.add(ghisa, curva([[x * 0.8, alto - 0.16, A - 0.33], [x, 0.36, 0.22], [x, 0.3, -0.05], [x, 0.46, -0.14]], 0.022, 6, 20));
    p.add(nero, tra([x * 2.3, 0.36, -0.06], [x, 0.38, -0.08], 0.014));
  }
  p.add(lucido, tra([0, 0.46, -0.2], [0, sella - 0.1, -0.34], 0.03));                  // ammortizzatore
  p.add(carena, tra([0, 0.54, -0.23], [0, 0.7, -0.29], 0.042));
  p.add(ghisa, guscio([[-0.14, 0.11, 0.3, 0.52, 3], [0.0, 0.14, 0.27, 0.56, 4], [0.2, 0.12, 0.3, 0.52, 3]], { passi: 4, giro: 24 }), tra([0, 0.45, 0.08], [0, 0.68, 0.17], 0.085));
  for (let k = 0; k < 6; k++) p.add(alu, cassa(0, 0.52 + k * 0.03, 0.105 + k * 0.012, 0.23 - k * 0.008, 0.008, 0.2, 0.36));
  for (const s of [-1, 1]) p.add(alu, disco(0.085, 0.03, s * 0.14).translate(0, 0.4, 0.02));
  p.add(metallo('#8a7a62'), curva([[0.08, 0.52, 0.22], [0.13, 0.3, 0.3], [0.15, 0.27, 0.0], [0.16, cross ? 0.55 : 0.36, -0.32], [0.17, cross ? 0.72 : 0.4, -0.5]], 0.028, 8, 32));
  p.add(lucido, tra([0.17, cross ? 0.72 : 0.4, -0.48], [0.18, cross ? 0.84 : 0.52, -0.92], 0.055, 0.065, 18));
  p.add(nero, tra([0.18, cross ? 0.838 : 0.518, -0.915], [0.182, cross ? 0.852 : 0.532, -0.945], 0.042));
  p.add(ghisa, tra([-0.11, 0.42, -0.02], [-0.1, R + 0.09, -A], 0.008), tra([-0.11, 0.33, -0.02], [-0.1, R - 0.09, -A], 0.008), disco(0.1, 0.012, -0.1).translate(0, R, -A));
  // serbatoio, sella, codone, carene
  const serb = cross ? 0.13 : 0.17;
  p.add(tinta, falde([[[0, sella + serb - 0.01, 0.26], [0, sella + serb + 0.07, 0.1], [0, sella + serb + 0.02, -0.06], [0, sella + 0.05, -0.17]],
    [[0.085, sella + serb - 0.02, 0.27], [0.11, sella + serb + 0.045, 0.1], [0.09, sella + serb, -0.06], [0.06, sella + 0.05, -0.18]],
    [[0.13, sella + serb - 0.08, 0.29], [cross ? 0.13 : 0.19, sella + serb - 0.04, 0.09], [0.12, sella + serb - 0.08, -0.08], [0.085, sella + 0.02, -0.2]],
    [[0.12, sella - 0.02, 0.27], [0.14, sella - 0.07, 0.07], [0.11, sella - 0.04, -0.09], [0.09, sella - 0.02, -0.2]]]));
  p.add(lucido, disco(0.03, 0.012).rotateZ(Math.PI / 2).translate(0, sella + serb + 0.066, 0.11));
  p.add(opaco, guscio([[-0.62, 0.075, sella - 0.01, sella + 0.045, 4], [-0.45, 0.095, sella - 0.06, sella + 0.03, 4], [-0.28, 0.1, sella - 0.08, sella + 0.02, 4], [-0.14, 0.075, sella - 0.04, sella + 0.06, 3]], { passi: 5, giro: 20 }));
  if (cross) {
    // fiancate portanumero, convogliatori del radiatore e parafango posteriore alto
    p.add(tinta, falde([[[0.1, sella + 0.1, 0.16], [0.17, sella + 0.03, 0.33], [0.12, sella - 0.1, 0.44]],
      [[0.13, sella - 0.01, -0.02], [0.19, sella - 0.14, 0.24], [0.14, sella - 0.24, 0.38]],
      [[0.12, sella - 0.1, -0.04], [0.14, sella - 0.34, 0.14], [0.11, sella - 0.34, 0.3]]]));
    p.add(chiara, falde([[[0.11, sella - 0.02, -0.24], [0.11, sella - 0.02, -0.56]], [[0.14, sella - 0.14, -0.2], [0.13, sella - 0.08, -0.56]], [[0.11, sella - 0.24, -0.3], [0.1, sella - 0.14, -0.52]]]));
    p.add(tinta, falde([[[0, sella + 0.05, -0.55], [0, sella + 0.09, -0.74], [0, sella + 0.15, -1.0]],
      [[0.1, sella + 0.02, -0.55], [0.095, sella + 0.06, -0.74], [0.045, sella + 0.135, -1.0]],
      [[0.11, sella - 0.06, -0.55], [0.09, sella + 0.02, -0.74], [0.04, sella + 0.12, -0.98]]]));
  } else {
    // codino appuntito, con la presa nera sotto
    p.add(tinta, falde([[[0, sella + 0.09, -0.62], [0, sella + 0.16, -0.8], [0, sella + 0.19, -0.97]],
      [[0.095, sella + 0.055, -0.6], [0.085, sella + 0.135, -0.8], [0.02, sella + 0.185, -0.97]],
      [[0.135, sella - 0.015, -0.46], [0.11, sella + 0.075, -0.76], [0.02, sella + 0.165, -0.95]]]));
    p.add(tinta, falde([[[0.1, sella + 0.02, -0.26], [0.095, sella + 0.055, -0.6]], [[0.135, sella - 0.07, -0.24], [0.135, sella - 0.015, -0.46]]]));
    p.add(chiara, falde([[[0.135, sella - 0.07, -0.24], [0.135, sella - 0.015, -0.46], [0.11, sella + 0.075, -0.76]], [[0.13, sella - 0.1, -0.24], [0.128, sella - 0.055, -0.46], [0.1, sella + 0.045, -0.76]]]));
    p.add(carbonio, falde([[[0.13, sella - 0.1, -0.24], [0.128, sella - 0.055, -0.46], [0.1, sella + 0.045, -0.76], [0.02, sella + 0.165, -0.95]],
      [[0.105, sella - 0.17, -0.26], [0.09, sella - 0.1, -0.5], [0.06, sella + 0.02, -0.74], [0.01, sella + 0.15, -0.93]]]));
    // muso e fiancate: tre fasce a spigoli, rossa sopra, filetto chiaro e puntale in carbonio
    const l0 = [[0.055, 1.005, 0.56], [0.15, 0.985, 0.43], [0.2, 0.925, 0.24], [0.195, 0.87, 0.06]];
    const l1 = [[0.085, 0.855, 0.66], [0.225, 0.81, 0.47], [0.255, 0.755, 0.23], [0.2, 0.68, 0.02]];
    const l2 = [[0.065, 0.74, 0.57], [0.19, 0.6, 0.44], [0.23, 0.49, 0.23], [0.175, 0.46, 0.0]];
    const l2b = [[0.06, 0.715, 0.555], [0.185, 0.565, 0.43], [0.222, 0.455, 0.22], [0.17, 0.43, 0.0]];
    const l3 = [[0.03, 0.62, 0.46], [0.13, 0.37, 0.37], [0.14, 0.23, 0.19], [0.09, 0.25, -0.1]];
    p.add(tinta, falde([l0, l1, l2]));
    p.add(chiara, falde([l2, l2b]));
    p.add(carbonio, falde([l2b, l3]));
    p.add(carbonio, falde([[l3[1], l3[2], l3[3]], [[-0.13, 0.37, 0.37], [-0.14, 0.23, 0.19], [-0.09, 0.25, -0.1]]], false));      // sotto il puntale
    p.add(tinta, falde([[[0, 1.02, 0.57], [0, 0.93, 0.7], [0, 0.85, 0.68], [0, 0.74, 0.58]], [l0[0], [0.075, 0.93, 0.645], l1[0], l2[0]]]));
    // prese d’aria, fari a fessura, plexiglas, frecce e specchi
    p.add(carbonio, falde([[[0.228, 0.73, 0.4], [0.262, 0.7, 0.22]], [[0.212, 0.62, 0.4], [0.246, 0.57, 0.22]]]));
    p.add(fanale('#eef6ff', 0.8), falde([[[0.012, 0.915, 0.705], [0.082, 0.948, 0.648]], [[0.016, 0.885, 0.708], [0.084, 0.925, 0.653]]]));
    p.add(carbonio, falde([[[0, 0.868, 0.693], [0.06, 0.88, 0.675]], [[0, 0.845, 0.69], [0.055, 0.855, 0.675]]]));
    p.add(fumo, falde([[[0, 1.02, 0.57], [0.055, 1.005, 0.56], [0.15, 0.985, 0.43]], [[0, 1.13, 0.46], [0.05, 1.115, 0.45], [0.115, 1.06, 0.37]], [[0, 1.19, 0.34], [0.04, 1.175, 0.34], [0.085, 1.12, 0.3]]]));
    for (const k of [-1, 1]) {
      p.add(carbonio, tra([k * 0.16, 0.98, 0.42], [k * 0.3, 1.07, 0.36], 0.012, 0.008));
      p.add(tinta, falde([[[k * 0.27, 1.09, 0.385], [k * 0.385, 1.095, 0.345]], [[k * 0.285, 1.055, 0.39], [k * 0.37, 1.055, 0.355]]], false));
      p.add(carbonio, cassa(k * 0.328, 1.074, 0.358, 0.11, 0.036, 0.006, 0, k * 0.34));
      p.add(fanale('#ffa514', 0.5), falde([[[k * 0.224, 0.815, 0.47], [k * 0.242, 0.785, 0.37]], [[k * 0.228, 0.795, 0.47], [k * 0.246, 0.765, 0.37]]], false));
    }
    // radiatore dietro la ruota davanti
    p.add(nero, cassa(0, 0.53, 0.31, 0.3, 0.3, 0.035, -0.18));
    for (let k = 0; k < 7; k++) p.add(metallo('#2c2f34'), cassa(0, 0.41 + k * 0.04, 0.33 - k * 0.0072, 0.28, 0.006, 0.012, -0.18));
  }
  p.add(fanale('#d8140d', 0.7), cassa(0, sella + (cross ? 0.12 : 0.165), cross ? -0.985 : -0.955, 0.055, 0.022, 0.014));
  // pedane del pilota e del passeggero con le loro piastre
  for (const k of [-1, 1]) p.add(alu, tra([k * 0.12, 0.45, -0.17], [k * 0.14, 0.42, -0.06], 0.018), tra([k * 0.13, 0.42, -0.06], [k * 0.24, 0.42, -0.06], 0.014), tra([k * 0.1, 0.6, -0.3], [k * 0.19, 0.55, -0.42], 0.011));
  p.add(nero, tra([0, sella - 0.02, -0.8], [0, sella - 0.14, -0.96], 0.015));
  p.in(root);
  const bollo = targa(cross ? 'XPLORE 7' : 'XPLORE', 0.19, 0.09);
  bollo.position.set(0, sella - 0.14, -0.975);
  bollo.rotation.y = Math.PI;
  root.add(bollo);
  for (const s of [-1, 1]) {
    const nome = targa('XPLORE', 0.2, 0.045, cross ? '#d95f00' : '#9d0b1a', '#ffffff');
    nome.position.set(s * (cross ? 0.19 : 0.264), cross ? 0.76 : 0.775, cross ? 0.2 : 0.21);
    nome.rotation.y = s * (Math.PI / 2 + 0.06);
    root.add(nome);
  }
  // il pilota col casco: piegato sulla strada, dritto sul cross
  const pilota = guidatore(cross ? { tuta: '#1d4fa8', fascia: '#f2f2ee', casco: '#e86500', scarpa: '#17181b' } : { tuta: '#1d1e24', fascia: '#c8102e', casco: '#c8102e', scarpa: '#141519' }, { imbrago: false, casco: 'moto' });
  root.add(pilota.root);
  const bacino = cross ? [0, 1.05, -0.24] : [0, 0.92, -0.3], busto = cross ? 0.42 : 0.8;
  pilota.posa({
    bacino, busto: [busto, 0, 0], testa: -busto * 0.75,
    lati: [-1, 1].map(s => {
      const spalla = [s * 0.19, bacino[1] + Math.cos(busto) * 0.47, bacino[2] + Math.sin(busto) * 0.47], anca = [s * 0.09, bacino[1], bacino[2]];
      const mano = [s * 0.32, ym + 0.02, dz - 0.07], piede = [s * 0.21, 0.43, -0.05];
      return { mano, gomito: giunto(spalla, mano, 0.29, 0.27, [s, -0.3, -0.5]), piede, ginocchio: giunto(anca, piede, 0.44, 0.43, [s * 0.35, 0.3, 1]), punta: 0.05 };
    }),
  });
  // il modello vero (js/moto-vera.js) sostituisce la moto qui sopra quando arriva; sennò resta questa
  quandoServe(root, () => import('./moto-vera.js').then(m => m.monta({ tipo, root, sterzo, wheels: [dietro, davanti], pilota })).catch(e => console.warn('moto', e)));
  return { root, sterzo, wheels: [dietro, davanti] };
}

// quello che si vede in sella (coordinate dell'occhio)
export class Moto extends Ride {
  constructor(city, scene, tipo) {
    super(city, scene);
    Object.assign(this, { tipo, eye: tipo === 'motocross' ? 1.6 : 1.35, chase: { dist: 4.8, height: 1.9 }, drives: true, skids: true, jumps: true, dietro: true, drift: 0, loose: 0, vy: 0, alto: 0, air: false, message: null });
    this.marks = new Skid(city, scene, [[0, -TIPI[tipo].asse]], 0.1);
    this.tilt = new THREE.Group();
    this.model.root.add(this.tilt);
    this.moto = modello(tipo);
    this.tilt.add(this.moto.root);
    const c = postoMoto(this, tipo, TIPI[tipo].colore);
    this.cabin = c.root;
    this.bars = c.bars;
  }

  suolo(x, z) { return this.city.height(x, z) + quotaRampa(this.city, x, z); }

  place(x, z, heading) {
    Object.assign(this, { x, z, heading, speed: 0, steer: 0, drift: 0, loose: 0, lean: 0, vy: 0, air: false, alto: this.suolo(x, z), pendenza: 0 });
    this.marks.lift();
    this.sync();
  }

  update(dt, input) {
    // passi corti, sennò a velocità vera si salterebbero i muri
    const passi = Math.min(10, Math.max(1, Math.ceil(Math.max(Math.abs(this.speed) * dt / 0.4, dt / 0.02))));
    for (let i = 0; i < passi; i++) this.passo(dt / passi, input);
  }

  passo(dt, input) {
    const city = this.city, v = this.speed, T = TIPI[this.tipo];
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const slope = Math.max(-0.3, Math.min(0.3, (this.suolo(this.x + fx * 0.7, this.z + fz * 0.7) - this.suolo(this.x - fx * 0.7, this.z - fz * 0.7)) / 1.4));
    const [avanti, massima] = VELOCITA[this.tipo][input.slow ? 'piano' : 'vera'];
    const strada = city.onRoad(this.x, this.z);
    let next = v;
    if (this.air || input.hand) next = v;                        // in volo né gas né freno
    else if (input.pedal) {
      const top = (input.sprint ? massima : avanti * (input.gas ?? 1)) * (strada || this.tipo === 'motocross' ? 1 : 0.6);
      next = v < 0 ? Math.min(0, v + 9 * dt) : v > top ? Math.max(top, v - 5 * dt)
        : Math.min(top, v + T.spinta[input.sprint ? 1 : 0] * (1 - v / (top * 1.12)) * dt);
    }
    else if (input.brake) next = v > 0.1 ? Math.max(0, v - 9 * fondo.k * dt) : Math.max(-1.4, v - 2 * dt);
    else if (input.aria) next = v;
    else next = Math.abs(v) < 0.3 && Math.abs(slope) < 0.05 ? 0 : v - Math.sign(v) * (FRENO_MOTORE.moto + 0.001 * v * v) * dt - slope * G * 0.3 * dt;
    if (!this.air && !strada && v > 1) next -= T.fuori * 0.25 * dt;         // fuori strada la gomma liscia affonda
    this.speed = Math.max(-1.4, Math.min(VELOCITA[this.tipo].vera[1], next));
    this.steer += (input.steer - this.steer) * Math.min(1, dt * (input.steer ? 4.8 : 6));
    const s = this.speed;
    let yaw = this.steer * Math.min(1.5, 9 / Math.max(Math.abs(s), 0.1)) * Math.min(1, Math.abs(s) / 2) * Math.sign(s);
    if (this.air) yaw *= 0.3;
    const travel = this.air ? (this.heading -= yaw * dt, this.heading) : slide(this, dt, input, yaw, { boost: 1.7, max: 0.95, grip: 1.4, recover: 2, decel: 7 });
    const piega = this.loose ? this.steer * 0.3 : Math.max(-T.piega, Math.min(T.piega, Math.atan(s * yaw / G)));
    this.lean += (piega - this.lean) * Math.min(1, dt * 6);
    const px = this.x, pz = this.z;
    this.da0x = px; this.da0z = pz;
    this.x += Math.sin(travel) * this.speed * dt;
    this.z += Math.cos(travel) * this.speed * dt;
    Bike.prototype.collide.call(this, travel);
    if (city.inPortico?.(this.x, this.z) && !city.inPortico(px, pz) && !city.onRoad(this.x, this.z)) { this.x = px; this.z = pz; this.speed *= -0.2; }
    this.distance += Math.hypot(this.x - px, this.z - pz);
    if (!this.air && Math.abs(this.speed) > 1.5 && (input.hand || Math.abs(this.drift) > 0.15)) this.marks.draw(this.x, this.z, this.heading);
    else this.marks.lift();
    for (const [i, w] of this.moto.wheels.entries()) if (i || !input.hand) w.rotation.x += s * dt / T.ruota;
    // muso su o giù: segue il terreno, in aria segue la parabola
    const mira = this.air ? Math.max(-0.5, Math.min(0.5, Math.atan2(this.vy, Math.max(8, this.speed)))) : Math.atan(slope);
    this.pendenza = (this.pendenza || 0) + (mira - (this.pendenza || 0)) * Math.min(1, dt * 10);
    this.sync();
  }

  sync() {
    this.object.position.set(this.x, this.air ? this.alto : this.suolo(this.x, this.z), this.z);
    this.object.rotation.y = this.heading;
    this.tilt.rotation.set(-(this.pendenza || 0), 0, this.lean, 'YXZ');
    this.moto.sterzo.rotation.y = -this.steer * 0.3;
    this.bars.rotation.y = -this.steer * 0.3;
  }
}
