// Le due moto: da strada (veloce, carenata, pieghe lunghe) e da cross (alta, leggera, salta).
// Si staccano da terra sulle rampe, sui dossi presi di slancio e col pulsante SALTA.
import * as THREE from '../vendor/three.module.min.js';
import { Ride } from './mezzi.js';
import { Bike } from './bike.js';
import { VELOCITA } from './velocita.js';
import { slide, Skid } from './derapata.js';
import { Mesh, rgb } from './geom.js';
import { Pezzi, guscio, tra, curva, cassa, palla as bolla, pneumatico, anello, disco, giunto, targa, vernice, cromo, metallo, plastica, gomma, vetro, fanale } from './officina.js';
import { omino } from './omino.js';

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

function modello(tipo) {
  const T = TIPI[tipo], cross = tipo === 'motocross', R = T.ruota, A = T.asse;
  const carena = vernice(cross ? '#e86500' : '#a90f1f'), bianco = vernice('#e8eaec', { metalness: 0.1 }), nero = plastica(), opaco = gomma('#1c1d21');
  const lucido = cromo(), alu = metallo('#b6bcc2'), ghisa = metallo('#4b4f55'), pneus = gomma(), oro = cromo('#c99a3c', 0.28);
  const root = new THREE.Group(), p = new Pezzi();
  const ruota = davanti => {
    const g = new THREE.Group(), q = new Pezzi(), rc = R - T.gomma * 2;
    q.add(pneus, pneumatico(R - (cross ? 0.012 : 0), T.gomma * 2, rc, 48));
    q.add(cross ? nero : ghisa, anello(rc, 0.016, 0, 48));
    q.add(lucido, anello(rc - 0.012, 0.006, 0.028, 48), anello(rc - 0.012, 0.006, -0.028, 48));
    q.add(ghisa, disco(0.045, 0.14));
    q.add(alu, disco(0.02, 0.2), anello(cross ? 0.11 : 0.14, 0.012, 0.075, 36));              // il disco del freno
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
  if (cross) {
    s2.add(carena, curva([[0, R + 0.36, 0.02], [0, R + 0.47, 0.25], [0, R + 0.46, 0.45], [0, R + 0.38, 0.66]], 0.05, 10, 24).scale(2, 0.45, 1).translate(0, (R + 0.45) * 0.55, 0));
    s2.add(bianco, guscio([[0.02, 0.09, alto - 0.28, alto - 0.02, 4], [0.075, 0.12, alto - 0.25, alto + 0.02, 4], [0.11, 0.08, alto - 0.2, alto - 0.04, 3]], { passi: 4, giro: 20 }));
  } else {
    s2.add(carena, curva(Array.from({ length: 9 }, (_, i) => { const t = 0.55 + i * 0.22; return [0, R + Math.sin(t) * (R + 0.03), 0.3 + Math.cos(t) * (R + 0.03)]; }), 0.03, 10, 24).scale(2.6, 1, 1));
    // il cupolino col faro e il plexiglas
    s2.add(carena, guscio([[0.0, 0.17, 0.66, 1.0, 3], [0.12, 0.2, 0.68, 1.0, 3], [0.26, 0.17, 0.72, 0.95, 3], [0.36, 0.08, 0.76, 0.89, 2.4]], { passi: 6, giro: 28 }));
    s2.add(vetro('#5d7a92', 0.45), guscio([[0.02, 0.15, 0.96, 1.16, 2.4], [0.13, 0.15, 0.96, 1.09, 2.4], [0.25, 0.11, 0.93, 0.97, 2.4]], { passi: 5, giro: 22 }));
    for (const x of [-0.07, 0.07]) s2.add(fanale('#eaf4ff', 0.5), bolla(x, 0.83, 0.345, 0.06, 0.03, 0.028));
    for (const s of [-1, 1]) {
      s2.add(nero, tra([s * 0.15, 0.98, 0.14], [s * 0.3, 1.1, 0.08], 0.01));
      s2.add(carena, bolla(s * 0.33, 1.11, 0.08, 0.075, 0.04, 0.03));
      s2.add(fanale('#ffa514', 0.4), bolla(s * 0.2, 0.76, 0.24, 0.035, 0.018, 0.025));
    }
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
  // serbatoio, sella, codone, fanale e targa
  p.add(carena, guscio([[-0.06, 0.09, sella - 0.06, sella + 0.08, 3], [0.1, cross ? 0.12 : 0.18, sella - 0.14, sella + (cross ? 0.13 : 0.17), 3], [0.26, cross ? 0.11 : 0.17, sella - 0.14, sella + (cross ? 0.12 : 0.15), 3], [0.37, 0.08, sella - 0.08, sella + 0.08, 2.5]], { passi: 7, giro: 28 }));
  p.add(lucido, disco(0.03, 0.012).rotateZ(Math.PI / 2).translate(0, sella + (cross ? 0.135 : 0.17), 0.17));
  p.add(opaco, guscio([[-0.66, 0.08, sella - 0.02, sella + 0.05, 4], [-0.45, 0.1, sella - 0.06, sella + 0.03, 4], [-0.2, 0.11, sella - 0.08, sella + 0.02, 4], [-0.02, 0.08, sella - 0.04, sella + 0.08, 3]], { passi: 5, giro: 20 }));
  p.add(carena, guscio([[-0.93, 0.03, sella + 0.05, sella + 0.11, 3], [-0.74, 0.1, sella - 0.04, sella + 0.09, 3.5], [-0.5, 0.13, sella - 0.13, sella, 3.5], [-0.22, 0.12, sella - 0.2, sella - 0.06, 3]], { passi: 6, giro: 24 }));
  p.add(fanale('#d8140d', 0.7), bolla(0, sella + 0.065, -0.93, 0.05, 0.022, 0.02));
  if (cross) {
    for (const x of [-0.15, 0.15]) p.add(carena, guscio([[-0.02, 0.012, 0.68, 0.98, 3], [0.2, 0.02, 0.62, 1.02, 3], [0.36, 0.012, 0.72, 0.96, 3]], { passi: 5, giro: 14 }).translate(x, 0, 0));
    for (const x of [-0.14, 0.14]) p.add(bianco, cassa(x, sella - 0.1, -0.5, 0.012, 0.13, 0.26, -0.15));
  } else {
    p.add(carena, guscio([[-0.04, 0.14, 0.3, 0.68, 3], [0.14, 0.2, 0.24, 0.8, 4], [0.33, 0.2, 0.3, 0.86, 3.5], [0.46, 0.11, 0.55, 0.84, 2.6]], { passi: 7, giro: 30 }));
    for (const x of [-0.204, 0.204]) p.add(bianco, curva([[x * 0.8, 0.42, -0.02], [x, 0.55, 0.16], [x, 0.68, 0.34]], 0.014, 6, 14));
  }
  p.add(nero, tra([0, sella - 0.02, -0.8], [0, sella - 0.14, -0.96], 0.015));
  p.in(root);
  const bollo = targa(cross ? 'XPLORE 7' : 'XPLORE', 0.19, 0.09);
  bollo.position.set(0, sella - 0.14, -0.975);
  bollo.rotation.y = Math.PI;
  root.add(bollo);
  for (const s of [-1, 1]) {
    const nome = targa('XPLORE', 0.22, 0.05, cross ? '#e86500' : '#a90f1f', '#ffffff');
    nome.position.set(s * (cross ? 0.174 : 0.206), cross ? 0.83 : 0.6, cross ? 0.18 : 0.17);
    nome.rotation.y = s * Math.PI / 2;
    root.add(nome);
  }
  // il pilota col casco: piegato sulla strada, dritto sul cross
  const pilota = omino(cross ? { tuta: '#1d4fa8', fascia: '#f2f2ee', casco: '#e86500', scarpa: '#17181b' } : { tuta: '#1d1e24', fascia: '#c8102e', casco: '#c8102e', scarpa: '#141519' }, { imbrago: false, casco: 'moto' });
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
  return { root, sterzo, wheels: [dietro, davanti] };
}

// quello che si vede in sella (coordinate dell'occhio)
function cabina(tipo) {
  const root = new THREE.Group(), bars = new THREE.Group(), T = TIPI[tipo];
  const nero = liscio('#16171a', 20), carena = liscio(T.colore), cromo = liscio('#c3c9cf', 140);
  bars.position.set(0, -0.34, -0.66);
  root.add(bars);
  tubo(bars, nero, [-0.36, 0, 0.02], [0.36, 0, 0.02], 0.018);
  for (const s of [-1, 1]) {
    tubo(bars, nero, [s * 0.27, 0, 0.02], [s * 0.38, 0, 0.02], 0.028);
    palla(bars, nero, s * 0.31, 0.012, 0.05, 0.05, 0.038, 0.055);
    tubo(bars, liscio(tipo === 'motocross' ? '#1d4fa8' : '#1c1d22', 25), [s * 0.31, 0, 0.09], [s * 0.42, -0.12, 0.36], 0.045, 0.06);
    tubo(bars, cromo, [s * 0.09, -0.02, 0], [s * 0.1, -0.3, -0.08], 0.022);
  }
  palla(bars, carena, 0, -0.09, -0.06, 0.13, 0.07, 0.16);
  pezzo(bars, new THREE.CylinderGeometry(0.055, 0.055, 0.015, 20), liscio('#eeeae0'), 0, 0.02, -0.03).rotation.x = 0.7;
  if (tipo === 'motostrada') pezzo(bars, new THREE.BoxGeometry(0.34, 0.09, 0.012), new THREE.MeshPhongMaterial({ color: '#7fa3bd', transparent: true, opacity: 0.35 }), 0, 0.07, -0.14).rotation.x = -0.6;
  root.visible = false;
  return { root, bars };
}

export class Moto extends Ride {
  constructor(city, scene, tipo) {
    super(city, scene);
    Object.assign(this, { tipo, eye: tipo === 'motocross' ? 1.6 : 1.35, chase: { dist: 4.8, height: 1.9 }, drives: true, skids: true, jumps: true, dietro: true, drift: 0, loose: 0, vy: 0, alto: 0, air: false, message: null });
    this.marks = new Skid(city, scene, [[0, -TIPI[tipo].asse]], 0.1);
    this.tilt = new THREE.Group();
    this.model.root.add(this.tilt);
    this.moto = modello(tipo);
    this.tilt.add(this.moto.root);
    const c = cabina(tipo);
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
      const top = (input.sprint ? massima : avanti) * (strada || this.tipo === 'motocross' ? 1 : 0.6);
      next = v < 0 ? Math.min(0, v + 9 * dt) : v > top ? Math.max(top, v - 5 * dt)
        : Math.min(top, v + T.spinta[input.sprint ? 1 : 0] * (1 - v / (top * 1.12)) * dt);
    }
    else if (input.brake) next = v > 0.1 ? Math.max(0, v - 9 * dt) : Math.max(-1.4, v - 2 * dt);
    else next = Math.abs(v) < 0.3 && Math.abs(slope) < 0.05 ? 0 : v - Math.sign(v) * (0.6 + 0.001 * v * v) * dt - slope * G * 0.3 * dt;
    if (!this.air && !strada && v > 1) next -= T.fuori * 0.25 * dt;         // fuori strada la gomma liscia affonda
    this.speed = Math.max(-1.4, Math.min(VELOCITA[this.tipo].vera[1], next));
    this.steer += (input.steer - this.steer) * Math.min(1, dt * 6);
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
    if (city.inPortico?.(this.x, this.z) && !city.onRoad(this.x, this.z)) { this.x = px; this.z = pz; this.speed *= -0.2; }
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
