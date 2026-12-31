// I modelli della corriera e del treno di chi gioca.
import { quandoServe } from './quando-serve.js';
import * as THREE from '../vendor/three.module.min.js';
import { Pezzi, guscio, tra, curva, cassa, palla, anello, disco, pneumatico, giunto, targa, vernice, cromo, metallo, plastica, gomma, vetro, fanale } from './officina.js';

import { guidatore } from './guidatore.js';

const mozzoScarico = () => cromo('#6c6660', 0.5);

// cerchio d'acciaio da autocarro: a tazza, coi fori, i dadi in cerchio e il mozzo sporgente
function ruotaGrande(R, lato, pneus, acciaio, mozzo) {
  const g = new THREE.Group(), p = new Pezzi(), r = R * 0.66;
  p.add(pneus, pneumatico(R, 0.34, r, 48));
  for (const d of [-0.07, 0, 0.07]) p.add(gomma('#08090a'), anello(R - 0.004, 0.007, d, 48));      // scolpiture
  const tazza = [[0.09, 0.1], [0.19, 0.1], [0.23, 0.05], [r * 0.82, 0.06], [r * 0.93, 0.15], [r, 0.16]];
  const coppa = new THREE.LatheGeometry(tazza.map(q => new THREE.Vector2(...q)), 40).rotateZ(-lato * Math.PI / 2);
  p.add(acciaio, coppa, anello(r, 0.016, lato * 0.16, 48));
  p.add(mozzo, disco(r, 0.02, -lato * 0.02, 32), disco(0.092, 0.08, lato * 0.12, 20));
  p.add(acciaio, palla(lato * 0.17, 0, 0, 0.035, 0.065, 0.065));
  for (let k = 0; k < 10; k++) {
    const a = k * Math.PI / 5, c = Math.cos(a), s = Math.sin(a);
    p.add(mozzo, disco(0.018, 0.035, lato * 0.115, 8).translate(0, c * 0.14, s * 0.14));
    if (k % 2 === 0) p.add(pneus, disco(0.043, 0.012, lato * 0.066, 14).translate(0, c * 0.262, s * 0.262));
  }
  p.in(g);
  g.rotation.order = 'YXZ';
  return g;
}

export function modelloCorriera() {
  const blu = vernice('#12508f'), bianco = vernice('#e9ebee', { metalness: 0.1 }), scuro = vernice('#0b1722', { metalness: 0.75, roughness: 0.06 });
  const nero = plastica(), lucido = cromo(), alu = metallo('#b6bcc2'), parabrezza = vetro('#8db3c9', 0.28), sedile = gomma('#27304a'), giallo = vernice('#e8a21a');
  const root = new THREE.Group(), p = new Pezzi();
  const assi = [3.7, -3.1], R = 0.52;
  const arco = (z, y0) => { for (const c of assi) if (Math.abs(z - c) < 0.66) return Math.max(y0, R + Math.sqrt(0.66 * 0.66 - (z - c) ** 2)); return y0; };
  p.add(blu, guscio([[-5.5, 1.16, 0.55, 1.76, 6], [-5.3, 1.255, 0.45, 1.78, 10], [-2, 1.26, 0.45, 1.78, 12], [2, 1.26, 0.45, 1.78, 12], [5.15, 1.255, 0.45, 1.76, 10], [5.42, 1.2, 0.5, 1.7, 6], [5.53, 1.05, 0.6, 1.62, 4]], { passi: 14, giro: 44, taglio: arco }));
  p.add(scuro, guscio([[-5.46, 1.12, 1.72, 2.85, 6], [-5.25, 1.23, 1.72, 2.88, 10], [0, 1.235, 1.72, 2.88, 12], [4.45, 1.23, 1.72, 2.88, 10]], { passi: 5, giro: 40 }));
  p.add(parabrezza, guscio([[4.45, 1.225, 1.7, 2.87, 8], [5.1, 1.21, 1.66, 2.85, 8], [5.38, 1.15, 1.62, 2.76, 5], [5.47, 1.0, 1.62, 2.6, 3.5]], { passi: 6, giro: 40 }));
  p.add(bianco, guscio([[-5.48, 1.05, 2.86, 3.08, 4], [-5.2, 1.25, 2.84, 3.2, 5], [0, 1.262, 2.84, 3.22, 6], [4.9, 1.25, 2.84, 3.2, 5], [5.42, 1.04, 2.82, 3.08, 3.5]], { passi: 8, giro: 40 }));
  p.add(bianco, guscio([[-3.6, 0.7, 3.18, 3.34, 4], [-3.3, 0.95, 3.18, 3.45, 5], [-0.6, 0.95, 3.18, 3.45, 5], [-0.1, 0.7, 3.18, 3.34, 4]], { passi: 4, giro: 28 }));     // il condizionatore
  for (let z = -4.6; z <= -2.3; z += 0.18) p.add(nero, cassa(0, 3.455, z, 1.3, 0.012, 0.07));
  for (const s of [-1, 1]) {
    for (let z = -5.2; z <= 4.5; z += 1.6) p.add(nero, cassa(s * 1.24, 2.3, z, 0.02, 1.14, 0.09));                        // montanti
    p.add(lucido, cassa(s * 1.262, 1.76, -0.5, 0.012, 0.03, 9.9), cassa(s * 1.262, 2.86, -0.5, 0.012, 0.025, 9.9));
    p.add(giallo, cassa(s * 1.262, 1.46, 0.3, 0.012, 0.1, 5.3));
    p.add(nero, cassa(s * 1.25, 0.56, 0.3, 0.04, 0.2, 5.3));
    for (const z of assi) p.add(nero, curva(Array.from({ length: 13 }, (_, i) => { const a = 0.03 + i / 12 * (Math.PI - 0.06); return [s * 1.255, R + Math.sin(a) * 0.66, z + Math.cos(a) * 0.66]; }), 0.045, 6, 24), cassa(s * 0.82, 0.85, z, 0.1, 0.75, 1.36));
    for (const z of [-4.6, -1.2, 0.9]) p.add(nero, cassa(s * 1.262, 1.12, z, 0.008, 0.008, 0.9), cassa(s * 1.262, 0.72, z, 0.008, 0.008, 0.9));      // sportelli
    // specchietti a corna
    p.add(nero, curva([[s * 1.0, 2.95, 5.2], [s * 1.35, 3.0, 5.7], [s * 1.47, 2.72, 5.82]], 0.03, 8, 16), palla(s * 1.48, 2.42, 5.82, 0.09, 0.3, 0.08));
    p.add(lucido, cassa(s * 1.48, 2.45, 5.75, 0.12, 0.44, 0.012));
    // fari e fanali
    p.add(nero, cassa(s * 0.82, 0.88, 5.49, 0.52, 0.24, 0.05));
    p.add(fanale('#eaf3ff', 0.55), palla(s * 0.9, 0.89, 5.52, 0.11, 0.075, 0.03), palla(s * 0.68, 0.89, 5.52, 0.075, 0.06, 0.03));
    p.add(fanale('#ffa514', 0.35), cassa(s * 1.03, 0.89, 5.475, 0.07, 0.17, 0.03));
    p.add(nero, cassa(s * 0.92, 1.1, -5.51, 0.2, 0.62, 0.03));
    p.add(fanale('#c4120c', 0.6), cassa(s * 0.92, 1.25, -5.53, 0.14, 0.18, 0.02));
    p.add(fanale('#ffa514', 0.3), cassa(s * 0.92, 1.04, -5.53, 0.14, 0.14, 0.02));
  }
  // le porte, a destra di chi guida
  for (const z of [4.0, 0.1]) {
    p.add(lucido, cassa(-1.268, 1.65, z, 0.016, 2.34, 1.2));
    p.add(scuro, cassa(-1.272, 1.67, z - 0.29, 0.018, 2.22, 0.52), cassa(-1.272, 1.67, z + 0.29, 0.018, 2.22, 0.52));
    p.add(nero, cassa(-1.285, 1.5, z - 0.04, 0.02, 0.6, 0.03), cassa(-1.285, 1.5, z + 0.04, 0.02, 0.6, 0.03), cassa(-1.2, 0.46, z, 0.2, 0.06, 1.2));
  }
  // paraurti, mascherina, tergicristalli, griglia del motore dietro
  for (const [z, v] of [[5.45, 1], [-5.45, -1]])
    p.add(nero, curva([[-1.24, 0.55, z - v * 0.3], [-1.0, 0.55, z + v * 0.04], [-0.4, 0.55, z + v * 0.11], [0.4, 0.55, z + v * 0.11], [1.0, 0.55, z + v * 0.04], [1.24, 0.55, z - v * 0.3]], 0.11, 10, 40));
  for (const y of [1.2, 1.3, 1.4]) p.add(lucido, cassa(0, y, 5.535, 0.62, 0.02, 0.012));
  for (const x of [0.55, -0.35]) p.add(nero, tra([x, 1.7, 5.52], [x - 0.5, 2.3, 5.49], 0.014));
  for (let y = 0.95; y < 1.6; y += 0.11) p.add(nero, cassa(0, y, -5.51, 1.3, 0.05, 0.03));
  // sul tetto le luci d'ingombro, le botole; sotto lo scarico e i paraspruzzi
  for (const x of [-0.95, -0.55, 0.55, 0.95]) {
    p.add(fanale('#ffa514', 0.45), palla(x, 3.17, 5.2, 0.05, 0.028, 0.035));
    p.add(fanale('#c4120c', 0.45), palla(x, 3.17, -5.3, 0.05, 0.028, 0.035));
  }
  for (const z of [1.3, 3.2]) p.add(nero, cassa(0, 3.225, z, 0.86, 0.04, 0.86)), p.add(alu, cassa(0, 3.255, z, 0.72, 0.035, 0.72));
  p.add(mozzoScarico(), tra([0.8, 0.45, -4.9], [0.8, 0.43, -5.62], 0.075, 0.075, 16));
  for (const s of [-1, 1]) p.add(nero, cassa(s * 1.08, 0.36, assi[1] - 0.68, 0.34, 0.42, 0.025), cassa(s * 1.08, 0.36, assi[0] - 0.68, 0.34, 0.42, 0.025));
  // guarnizioni e finestrini apribili
  for (const s of [-1, 1]) {
    p.add(nero, cassa(s * 1.256, 2.3, -0.4, 0.01, 0.045, 9.7), cassa(s * 1.256, 1.74, -0.4, 0.01, 0.05, 9.8));
    for (let z = -4.4; z <= 3.6; z += 1.6) p.add(alu, cassa(s * 1.263, 2.6, z, 0.008, 0.022, 1.2), cassa(s * 1.265, 2.66, z + 0.1, 0.012, 0.09, 0.025));
  }
  // dentro: il posto di guida e le prime file
  p.add(nero, cassa(0.0, 1.72, 5.22, 2.2, 0.12, 0.3), cassa(0.72, 1.82, 5.12, 0.6, 0.1, 0.14));
  p.add(sedile, cassa(0.72, 1.48, 4.55, 0.55, 0.16, 0.5), cassa(0.72, 1.9, 4.28, 0.52, 0.8, 0.14, -0.1));
  p.in(root);
  const volante = new THREE.Group();
  new Pezzi().add(nero, new THREE.TorusGeometry(0.24, 0.028, 8, 32), cassa(0, 0, 0, 0.46, 0.05, 0.03)).in(volante);
  volante.position.set(0.72, 1.86, 5.02); volante.rotation.x = -1.0;
  root.add(volante);
  const guida = guidatore({ tuta: '#cfd6de', fascia: '#cfd6de', guanto: '#d9a183', scarpa: '#1b1c20' }, { imbrago: false, casco: 'no' });
  root.add(guida.root);
  const bacino = [0.72, 1.6, 4.55];
  guida.posa({
    bacino, busto: [0.02, 0, 0],
    lati: [-1, 1].map(s => {
      const mano = [0.72 + s * 0.21, 1.9, 4.97], piede = [0.72 + s * 0.14, 1.2, 5.1];
      return { mano, gomito: giunto([0.72 + s * 0.19, 2.07, 4.56], mano, 0.29, 0.27, [s, -1, 0]), piede, ginocchio: giunto([0.72 + s * 0.09, 1.6, 4.55], piede, 0.44, 0.43, [0, 1, 0.4]) };
    }),
  });
  const insegna = targa('XPLORE  ·  UDINE CENTRO', 1.9, 0.24, '#0c0d0f', '#ffb12b');
  insegna.position.set(0, 3.02, 5.47); insegna.rotation.x = -0.05;
  const dietro = targa('XPLORE', 1.3, 0.28);
  dietro.position.set(0, 1.68, -5.53); dietro.rotation.y = Math.PI;
  root.add(insegna, dietro);
  for (const s of [-1, 1]) {
    const nome = targa('XPLORE', 2.6, 0.42, '#12508f', '#ffffff');
    nome.position.set(s * 1.272, 1.22, -2.0 + s * 0.2); nome.rotation.y = s * Math.PI / 2;
    root.add(nome);
  }
  const pneus = gomma(), acciaio = metallo('#aeb4ba'), mozzo = metallo('#4c5156'), wheels = [];
  for (const x of [-1.1, 1.1]) for (const z of assi) {
    const w = ruotaGrande(R, Math.sign(x), pneus, acciaio, mozzo);
    w.position.set(x, R, z);
    root.add(w);
    wheels.push(w);
  }
  // la cassa è tutto meno le ruote: dondola sulle molle (js/peso.js)
  const scocca = new THREE.Group();
  scocca.add(...root.children.filter(o => !wheels.includes(o)));
  root.add(scocca);
  // il modello vero (js/corriera-vera.js) sostituisce quella disegnata quando arriva; sennò resta questa
  quandoServe(root, () => import('./corriera-vera.js').then(m => m.monta({ root: scocca, wheels, guida })).catch(e => console.warn('corriera', e)));
  return { root, scocca, wheels, volante };
}

let M = null;
const materiali = () => M ||= {
  rosso: vernice('#a8141c'), bianco: vernice('#e8eaed', { metalness: 0.15 }), vetri: vernice('#0b1824', { metalness: 0.75, roughness: 0.05 }),
  nero: plastica('#141518'), grigio: metallo('#767d85'), lucido: cromo(), ferro: metallo('#4a4d52'), gomme: gomma('#202124'),
};

export function carrozza(lunga, locomotiva) {
  const m = materiali(), g = new THREE.Group(), h = lunga / 2, p = new Pezzi();
  const base = locomotiva ? m.rosso : m.bianco;
  const fianco = 1.45, coda = [[-h, 1.28, 1.2, 3.86, 5], [-h + 0.22, fianco, 1.1, 3.98, 7]];
  const corpo = locomotiva
    ? [...coda, [h - 3.2, fianco, 1.1, 3.98, 7], [h - 2.0, 1.43, 1.1, 3.82, 6], [h - 0.9, 1.34, 1.1, 3.05, 5], [h - 0.25, 1.16, 1.12, 2.45, 4], [h, 0.8, 1.3, 2.1, 3]]
    : [...coda, [0, fianco, 1.1, 3.98, 7], [h - 0.22, fianco, 1.1, 3.98, 7], [h, 1.28, 1.2, 3.86, 5]];
  p.add(base, guscio(corpo, { passi: 8, giro: 44 }));
  const fine = locomotiva ? h - 3.3 : h - 0.3;
  p.add(m.grigio, guscio([[-h + 0.35, 0.9, 3.9, 4.04, 4], [-h + 0.9, 1.15, 3.9, 4.16, 4], [fine - 0.6, 1.15, 3.9, 4.16, 4], [fine, 0.9, 3.9, 4.04, 4]], { passi: 4, giro: 24 }));
  for (const s of [-1, 1]) {
    const x = s * (fianco + 0.004);
    const porte = locomotiva ? [-h + 1.3] : [-h + 1.3, h - 1.3];
    for (const z of porte) {
      p.add(m.grigio, cassa(x, 2.25, z, 0.014, 2.2, 1.25));
      p.add(m.vetri, cassa(x + s * 0.006, 2.7, z - 0.29, 0.014, 0.95, 0.42), cassa(x + s * 0.006, 2.7, z + 0.29, 0.014, 0.95, 0.42));
      p.add(m.nero, cassa(x + s * 0.008, 2.2, z, 0.01, 2.2, 0.025), cassa(x, 1.05, z, 0.14, 0.08, 1.25));
      p.add(m.lucido, cassa(x + s * 0.03, 2.1, z - 0.7, 0.03, 1.0, 0.03));
    }
    const da = -h + 2.2, a = locomotiva ? h - 4.6 : h - 2.2, n = Math.floor((a - da) / 1.75), passo = (a - da) / n;
    p.add(m.nero, cassa(x - s * 0.001, 2.82, (da + a) / 2, 0.01, 1.04, a - da + 0.1));
    for (let i = 0; i < n; i++) {
      const z = da + passo * (i + 0.5), w = passo - 0.14;
      p.add(m.vetri, cassa(x + s * 0.006, 2.82, z, 0.012, 0.92, w));
      for (const y of [2.355, 3.285]) p.add(m.lucido, cassa(x + s * 0.012, y, z, 0.008, 0.022, w + 0.03));           // cornici
      for (const d of [-w / 2, w / 2]) p.add(m.lucido, cassa(x + s * 0.012, 2.82, z + d, 0.008, 0.95, 0.022));
      p.add(m.lucido, cassa(x + s * 0.014, 3.05, z, 0.006, 0.016, w));                                                // il vasistas
    }
    for (const y of [1.45, 3.62]) p.add(m.grigio, cassa(x - s * 0.002, y, (da + a) / 2, 0.012, 0.018, a - da + 0.6));   // giunte della lamiera
    p.add(locomotiva ? m.bianco : m.rosso, cassa(x, 1.92, (da + a) / 2, 0.014, 0.2, a - da + 0.1));
    if (locomotiva) {
      for (let y = 2.3; y < 3.4; y += 0.12) p.add(m.nero, cassa(x, y, h - 4.1, 0.012, 0.05, 0.75));          // griglie
      p.add(m.vetri, cassa(s * 1.4, 2.95, h - 2.55, 0.05, 0.6, 0.75));                                       // finestrino di cabina
    }
    // cassoni sotto il pianale
    p.add(m.ferro, cassa(s * 0.95, 0.78, -lunga * 0.13, 0.75, 0.52, lunga * 0.18), cassa(s * 0.95, 0.82, lunga * 0.14, 0.75, 0.42, lunga * 0.13));
  }
  p.add(m.ferro, cassa(0, 1.02, 0, 2.4, 0.2, lunga - (locomotiva ? 1.6 : 0.6)));
  // sul tetto: le nervature e le casse dell'aria, con le grate tonde
  for (let z = -h + 1.6; z < fine - 1; z += 1.1) p.add(m.grigio, cassa(0, 4.165, z, 2.2, 0.025, 0.06));
  for (const z of locomotiva ? [0.5] : [-lunga * 0.22, lunga * 0.22]) {
    p.add(m.lucido, cassa(0, 4.24, z, 1.5, 0.16, 2.0));
    for (const d of [-0.5, 0.5]) p.add(m.nero, disco(0.38, 0.03, 0, 24).rotateZ(Math.PI / 2).translate(0, 4.33, z + d));
  }
  // i carrelli: telaio, molle, due sale per carrello
  for (const c of [-h + 3, h - 3.2]) {
    p.add(m.nero, cassa(0, 0.62, c, 1.6, 0.18, 0.4));
    for (const s of [-1, 1]) {
      p.add(m.ferro, cassa(s * 0.93, 0.56, c, 0.1, 0.2, 2.5));
      for (const d of [-0.8, 0.8]) {
        p.add(m.grigio, disco(0.46, 0.13, s * 0.75).translate(0, 0.46, c + d), disco(0.5, 0.03, s * 0.69).translate(0, 0.46, c + d));
        p.add(m.ferro, disco(0.16, 0.16, s * 0.93).translate(0, 0.46, c + d));
        p.add(m.lucido, disco(0.07, 0.03, s * 1.02).translate(0, 0.46, c + d));
      }
      for (const d of [-0.22, 0.22]) p.add(m.lucido, tra([s * 0.93, 0.66, c + d], [s * 0.93, 0.98, c + d], 0.09));
    }
  }
  // soffietti fra le carrozze
  p.add(m.gomme, cassa(0, 2.35, -h - 0.22, 1.55, 2.5, 0.46));
  for (let z = 0.06; z < 0.45; z += 0.11) p.add(m.nero, cassa(0, 2.35, -h - z, 1.66, 2.62, 0.035));
  if (locomotiva) {
    p.add(m.vetri, guscio([[h - 2.35, 1.3, 2.75, 3.9, 6], [h - 2.0, 1.36, 2.6, 3.86, 6], [h - 0.95, 1.27, 2.55, 3.11, 5], [h - 0.62, 1.14, 2.5, 2.8, 4]], { passi: 6, giro: 36 }));
    for (const x of [-0.45, 0.4]) p.add(m.nero, tra([x, 2.62, h - 0.58], [x - 0.35, 3.08, h - 1.0], 0.018));
    p.add(m.nero, cassa(0, 0.72, h - 0.35, 2.5, 0.5, 0.35, 0.25));                                       // il cacciapietre
    for (const x of [-0.85, 0.85]) {
      p.add(m.ferro, tra([x, 1.05, h - 0.4], [x, 1.05, h + 0.2], 0.09), disco(0.19, 0.06).rotateY(Math.PI / 2).translate(x, 1.05, h + 0.2));
      p.add(fanale('#eef6ff', 0.8), palla(x * 0.75, 1.62, h - 0.03, 0.13, 0.075, 0.05));
      p.add(fanale('#c4120c', 0.5), palla(x * 0.95, 1.62, h - 0.1, 0.06, 0.05, 0.05));
    }
    p.add(fanale('#eef6ff', 0.8), palla(0, 3.93, h - 2.5, 0.12, 0.05, 0.06));
    // il pantografo
    const z = -h + 3.5;
    for (const x of [-0.55, 0.55]) p.add(m.nero, tra([x, 4.12, z - 0.5], [x, 4.28, z - 0.5], 0.05), tra([x, 4.12, z + 0.5], [x, 4.28, z + 0.5], 0.05));
    p.add(m.ferro, cassa(0, 4.3, z, 1.2, 0.06, 1.2), tra([0, 4.33, z - 0.4], [0, 4.68, z + 0.45], 0.04), tra([0, 4.68, z + 0.45], [0, 5.02, z], 0.028));
    p.add(m.nero, curva([[-0.95, 4.94, z], [-0.7, 5.03, z], [0.7, 5.03, z], [0.95, 4.94, z]], 0.03, 8, 20));
  }
  p.in(g);
  for (const lato of [-1, 1]) {
    const f = targa(locomotiva ? 'XPLORE' : 'XPLORE  REGIONALE', locomotiva ? 4.2 : 3.4, locomotiva ? 0.62 : 0.3, locomotiva ? '#a8141c' : '#e8eaed', locomotiva ? '#ffffff' : '#a8141c');
    f.position.set(lato * (fianco + 0.02), locomotiva ? 1.55 : 1.45, 0);
    f.rotation.y = lato * Math.PI / 2;
    g.add(f);
  }
  return g;
}
