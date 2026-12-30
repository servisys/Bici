// L’auto di chi gioca: una compatta di disegno nostro, con carrozzeria curva verniciata, vetri
// da cui si vede dentro, ruote in lega, fari, interni e conducente.
import { quandoServe } from './quando-serve.js';
import * as THREE from '../vendor/three.module.min.js';
import { Pezzi, guscio, tra, curva, cassa, palla, pneumatico, anello, disco, giunto, targa, vernice, cromo, metallo, plastica, gomma, vetro, fanale } from './officina.js';
import { guidatore } from './guidatore.js';

// ---- la linea, usata anche (in versione leggera) dalle auto in sosta e nel traffico
export const RUOTA = { x: 0.775, z: 1.32, r: 0.34 };
const ARCO = 0.42;
export const passaruota = (z, y0) => {
  for (const c of [-RUOTA.z, RUOTA.z]) if (Math.abs(z - c) < ARCO) return Math.max(y0, RUOTA.r + Math.sqrt(ARCO * ARCO - (z - c) ** 2));
  return y0;
};
// [z, mezza larghezza, sotto, sopra, squadratura]
export const SCOCCA = [[-2.05, 0.66, 0.52, 0.86, 4], [-1.94, 0.82, 0.38, 1.0, 4.5], [-1.45, 0.89, 0.3, 1.04, 5], [-0.6, 0.875, 0.27, 1.02, 5],
  [0.5, 0.875, 0.27, 0.99, 5], [1.05, 0.88, 0.29, 0.95, 4.5], [1.6, 0.875, 0.31, 0.85, 4], [1.92, 0.82, 0.33, 0.75, 3.6], [2.08, 0.62, 0.42, 0.66, 3]];
export const VETRI = [[-1.8, 0.71, 0.84, 1.06, 5], [-1.56, 0.745, 0.84, 1.37, 5], [-1.15, 0.735, 0.84, 1.51, 5], [-0.4, 0.745, 0.84, 1.55, 5],
  [0.2, 0.735, 0.84, 1.52, 5], [0.62, 0.755, 0.84, 1.31, 5], [1.12, 0.775, 0.82, 0.985, 5]];
export const TETTO = [[-1.42, 0.69, 1.38, 1.47, 4], [-1.32, 0.72, 1.41, 1.52, 4], [-1.15, 0.73, 1.43, 1.555, 4], [-0.4, 0.745, 1.46, 1.6, 4], [0.2, 0.73, 1.43, 1.57, 4], [0.45, 0.67, 1.35, 1.47, 3.5]];
export const MONTANTI = [[[0.775, 0.96, 1.08], [0.69, 1.47, 0.36]], [[0.76, 0.96, -0.42], [0.72, 1.5, -0.44]], [[0.74, 0.96, -1.66], [0.67, 1.46, -1.28]]];

export function ruota(cerchioMat, pneus, disc) {
  const g = new THREE.Group(), p = new Pezzi();
  p.add(pneus, pneumatico(RUOTA.r, 0.21, 0.235));
  p.add(disc, disco(0.15, 0.03, -0.02), disco(0.232, 0.09));
  for (const x of [0.092, -0.092]) {
    p.add(cerchioMat, anello(0.232, 0.014, x), anello(0.215, 0.01, x * 0.9), disco(0.06, 0.03, x * 0.85));
    for (let k = 0; k < 5; k++) for (const d of [-0.11, 0.11]) {
      const a = k * Math.PI * 0.4;
      p.add(cerchioMat, tra([x * 0.85, Math.cos(a) * 0.05, Math.sin(a) * 0.05], [x * 0.95, Math.cos(a + d) * 0.222, Math.sin(a + d) * 0.222], 0.019, 0.012, 6));
    }
    p.add(plastica(), disco(0.022, 0.02, x * 1.05));
    for (let k = 0; k < 5; k++) p.add(plastica('#6d737a'), disco(0.008, 0.02, x * 1.04).translate(0, Math.cos(k * 1.2566 + 0.6) * 0.04, Math.sin(k * 1.2566 + 0.6) * 0.04));
  }
  p.in(g);
  g.rotation.order = 'YXZ';
  return g;
}

export function modelloAuto(colore = '#a5101c') {
  const carro = vernice(colore), vetri = vetro('#7fa6bd', 0.3), nero = plastica(), lucido = cromo(), lega = cromo('#c9ced3', 0.3), pneus = gomma(), disc = metallo('#4c5156');
  const stoffa = gomma('#2c2f36'), cuoio = gomma('#1b1c20');
  // scocca: tutto quello che non sono le ruote; l'auto vera (js/auto-vera.js) lo sostituisce quando arriva
  const root = new THREE.Group(), scocca = new THREE.Group(), p = new Pezzi();
  root.add(scocca);
  p.add(carro, guscio(SCOCCA, { passi: 12, giro: 40, taglio: passaruota }));
  p.add(carro, guscio(TETTO, { passi: 6, giro: 32 }));
  p.add(vetri, guscio(VETRI, { passi: 6, giro: 32 }));
  // il lunotto, scuro, dal tetto al portellone
  p.add(vetro('#0d1a24', 0.88), guscio([[-1.83, 0.69, 0.98, 1.09, 5], [-1.6, 0.73, 1.0, 1.37, 5], [-1.36, 0.735, 1.05, 1.485, 5]], { passi: 8, giro: 32 }));
  for (const s of [-1, 1]) {
    for (const [a, b] of MONTANTI) p.add(a[2] < -0.5 || a[2] > 0.5 ? carro : nero, tra([s * a[0], a[1], a[2]], [s * b[0], b[1], b[2]], a[2] < -0.5 ? 0.1 : 0.058, a[2] < -0.5 ? 0.075 : 0.048, 10));
    // cornice dei vetri, portiere, maniglie, minigonne, specchietti, passaruota
    p.add(lucido, curva([[s * 0.775, 1.015, 1.05], [s * 0.8, 1.05, -0.4], [s * 0.77, 1.055, -1.7]], 0.011, 6, 30));
    for (const z of [0.98, -0.42, -1.45]) p.add(nero, curva([[s * 0.883, 0.4, z], [s * 0.892, 0.7, z], [s * 0.868, 0.98, z - 0.02]], 0.005, 4, 10));
    for (const z of [0.0, -1.1]) p.add(lucido, cassa(s * 0.892, 0.84, z, 0.022, 0.035, 0.17));
    p.add(nero, cassa(s * 0.83, 0.3, 0, 0.1, 0.13, 1.78));
    p.add(nero, tra([s * 0.8, 0.98, 0.9], [s * 0.95, 1.04, 0.88], 0.025));
    p.add(carro, palla(s * 0.99, 1.07, 0.87, 0.085, 0.075, 0.11));
    p.add(lucido, cassa(s * 0.99, 1.07, 0.775, 0.13, 0.09, 0.008));
    for (const z of [-RUOTA.z, RUOTA.z]) {
      p.add(nero, curva(Array.from({ length: 13 }, (_, i) => { const a = 0.06 + i / 12 * (Math.PI - 0.12); return [s * 0.865, RUOTA.r + Math.sin(a) * ARCO, z + Math.cos(a) * ARCO]; }), 0.03, 6, 24));
      p.add(nero, cassa(s * 0.6, 0.58, z, 0.06, 0.5, 0.9));
    }
    // fari a lente con la palpebra cromata, fendinebbia, frecce, gruppi ottici dietro
    p.add(fanale('#b9cbda', 0.18), palla(s * 0.56, 0.69, 1.975, 0.16, 0.036, 0.062));
    p.add(lucido, curva([[s * 0.37, 0.735, 2.04], [s * 0.57, 0.752, 2.025], [s * 0.74, 0.725, 1.93]], 0.012, 6, 12));
    p.add(fanale('#ffa514', 0.35), palla(s * 0.755, 0.69, 1.9, 0.035, 0.035, 0.07));
    p.add(fanale('#f6f8ff', 0.2), palla(s * 0.6, 0.45, 2.045, 0.07, 0.035, 0.03));
    p.add(nero, cassa(s * 0.49, 0.84, -2.045, 0.25, 0.13, 0.02));
    p.add(fanale('#c4120c', 0.55), cassa(s * 0.49, 0.86, -2.058, 0.21, 0.065, 0.012));
    p.add(fanale('#ffa514', 0.3), cassa(s * 0.49, 0.805, -2.058, 0.21, 0.025, 0.012));
    // tergicristalli e barre sul tetto
    p.add(nero, tra([s * 0.34, 1.0, 1.07], [s * 0.34 - 0.36, 1.08, 0.96], 0.008));
    p.add(metallo(), curva([[s * 0.55, 1.55, 0.2], [s * 0.57, 1.63, -0.1], [s * 0.57, 1.63, -0.85], [s * 0.55, 1.54, -1.15]], 0.017, 8, 24));
  }
  // mascherina, prese d’aria, paraurti, scarico, antenna, fondo
  p.add(nero, cassa(0, 0.62, 2.045, 0.64, 0.14, 0.05), cassa(0, 0.3, 0, 1.2, 0.08, 3.4));
  for (const [z, verso] of [[-2.0, -1], [1.96, 1]])
    p.add(nero, curva([[-0.86, 0.45, z - verso * 0.22], [-0.7, 0.45, z + verso * 0.02], [-0.3, 0.45, z + verso * 0.1], [0.3, 0.45, z + verso * 0.1], [0.7, 0.45, z + verso * 0.02], [0.86, 0.45, z - verso * 0.22]], 0.085, 10, 40));
  for (const y of [0.585, 0.62, 0.655]) p.add(lucido, cassa(0, y, 2.075, 0.56, 0.01, 0.01));
  p.add(lucido, anello(0.045, 0.008).rotateY(Math.PI / 2).translate(0, 0.705, 2.06), tra([-0.5, 0.36, -1.9], [-0.5, 0.36, -2.12], 0.045), tra([-0.6, 0.99, 2.0], [-0.6, 0.99, 2.001], 0.001));
  p.add(nero, tra([0, 1.55, -1.0], [0, 1.82, -1.25], 0.006));
  // ---- interni: plancia, sedili, volante
  p.add(cuoio, cassa(0, 0.93, 0.82, 1.45, 0.14, 0.34), cassa(0.38, 1.02, 0.7, 0.34, 0.09, 0.12), cassa(0, 0.62, 0.3, 0.22, 0.2, 1.0));
  for (const x of [-0.38, 0.38]) {
    p.add(stoffa, cassa(x, 0.55, -0.16, 0.5, 0.13, 0.52), cassa(x, 0.9, -0.48, 0.48, 0.66, 0.13, -0.2), palla(x, 1.3, -0.6, 0.11, 0.1, 0.06));
  }
  p.add(stoffa, cassa(0, 0.6, -1.2, 1.4, 0.16, 0.5), cassa(0, 0.9, -1.5, 1.42, 0.55, 0.14, -0.2));
  p.in(scocca);
  const volante = new THREE.Group();
  new Pezzi().add(cuoio, new THREE.TorusGeometry(0.165, 0.022, 10, 32), cassa(0, 0, 0, 0.31, 0.04, 0.025), cassa(0, -0.08, 0, 0.035, 0.15, 0.025)).add(lucido, palla(0, 0, 0, 0.045, 0.045, 0.02)).in(volante);
  volante.position.set(0.38, 0.99, 0.42);
  volante.rotation.x = -0.35;
  scocca.add(volante);
  // le targhe
  const davanti = targa('XPLORE', 0.46, 0.11);
  davanti.position.set(0, 0.45, 2.085);
  const dietro = targa('XPLORE', 0.46, 0.11);
  dietro.position.set(0, 0.7, -2.075); dietro.rotation.y = Math.PI;
  scocca.add(davanti, dietro);
  // il conducente, al posto di sinistra
  const guida = guidatore({ tuta: '#35566f', fascia: '#35566f', guanto: '#d9a183', scarpa: '#26221f' }, { imbrago: false, casco: 'no' });
  guida.root.scale.setScalar(0.93);
  scocca.add(guida.root);
  let vera = null;                       // l'auto modellata, quando è caricata
  const siedi = sterzo => {
    if (vera) return vera.siedi(sterzo);
    const k = 1 / 0.93, P = v => v.map(n => n * k), bacino = [0.38, 0.68, -0.18];
    guida.posa({
      bacino: P(bacino), busto: [-0.16, 0, 0], testa: 0.1,
      lati: [-1, 1].map(s => {
        const a = (s > 0 ? 0.35 : Math.PI - 0.35) - sterzo * 1.4;
        const mano = [0.38 + Math.cos(a) * 0.165, 0.99 + Math.sin(a) * 0.155, 0.42 - Math.sin(a) * 0.055];
        const spalla = [0.38 + s * 0.18, 1.11, -0.25], anca = [0.38 + s * 0.09, 0.68, -0.18], piede = [0.38 + s * 0.13, 0.42, 0.62];
        return { mano: P(mano), gomito: P(giunto(spalla, mano, 0.29, 0.27, [s, -1, -0.2])), piede: P(piede), ginocchio: P(giunto(anca, piede, 0.42, 0.41, [s * 0.2, 1, 0.3])), punta: -0.2 };
      }),
    });
  };
  siedi(0);
  const wheels = [];
  for (const x of [-RUOTA.x, RUOTA.x]) for (const z of [-RUOTA.z, RUOTA.z]) {
    const w = ruota(lega, pneus, disc);
    w.position.set(x, RUOTA.r, z);
    root.add(w);
    wheels.push(w);
  }
  let ultimo = 0;
  const sterza = sterzo => {
    volante.rotation.z = sterzo * 1.4;
    vera?.volante(sterzo);
    for (const w of wheels) if (w.position.z > 0) w.rotation.y = -sterzo * 0.45;
    if (Math.abs(sterzo - ultimo) > 0.04) siedi(ultimo = sterzo);
  };
  quandoServe(root, () => import('./auto-vera.js').then(async m => {
    vera = await m.monta({ scocca, wheels, guida });
    siedi(ultimo);
    vera.volante(ultimo);
  }).catch(e => console.warn('auto', e)));      // se non si carica resta l'auto disegnata qui sopra
  return { root, wheels, sterza };
}
