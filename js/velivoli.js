// L’aereo da turismo e l’elicottero: disegni nostri, con carlinghe curve, vetri, pilota e meccanica.
import { quandoServe } from './quando-serve.js';
import * as THREE from '../vendor/three.module.min.js';
import { Pezzi, guscio, tra, curva, cassa, palla, anello, disco, giunto, targa, pneumatico, vernice, cromo, metallo, plastica, gomma, vetro, fanale } from './officina.js';
import { guidatore } from './guidatore.js';
import { NUOVI } from './personaggi.js';
import { compatta } from './geom.js';

// un profilo alare: sezioni [x lungo l’apertura, mezza corda, y sotto, y sopra, z del centro]
export function ala(sezioni, n = 2.2) {
  const g = guscio(sezioni.map(([x, c, y0, y1]) => [x, c, y0, y1, n]), { passi: 3, giro: 28 }).rotateY(Math.PI / 2);
  const p = g.attributes.position, xs = sezioni.map(s => s[0]);
  for (let i = 0; i < p.count; i++) {                      // freccia: ogni sezione ha il suo centro
    const x = p.getX(i);
    let k = 0;
    while (k < xs.length - 2 && x > xs[k + 1]) k++;
    const t = Math.max(0, Math.min(1, (x - xs[k]) / (xs[k + 1] - xs[k])));
    p.setZ(i, p.getZ(i) + sezioni[k][4] * (1 - t) + sezioni[k + 1][4] * t);
  }
  g.computeVertexNormals();
  return g;
}
// una deriva: sezioni [y, mezza corda, mezzo spessore, z del centro]
export const deriva = sezioni => ala(sezioni.map(([y, c, s, z]) => [y, c, -s, s, z])).rotateZ(Math.PI / 2);
const disco3 = (colore, o) => new THREE.MeshBasicMaterial({ color: colore, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false });

function pilota(root, x, y, z, colori) {
  const o = guidatore(colori, { imbrago: false, casco: 'volo' });
  root.add(o.root);
  o.paracadute(false);
  o.posa({
    bacino: [x, y, z], busto: [-0.05, 0, 0],
    lati: [-1, 1].map(s => {
      const mano = [x + s * 0.09, y + 0.2, z + 0.4], piede = [x + s * 0.13, y - 0.2, z + 0.65];
      return { mano, gomito: giunto([x + s * 0.19, y + 0.47, z - 0.02], mano, 0.29, 0.27, [s, -1, 0]), piede, ginocchio: giunto([x + s * 0.09, y, z], piede, 0.44, 0.43, [0, 1, 0.3]) };
    }),
  });
  if (!NUOVI) compatta(o.root);     // seduto non si muove più (il protagonista è già un pezzo solo)
}

export function modelloAereo(root) {
  const bianco = vernice('#eceef1', { metalness: 0.15 }), rosso = vernice('#b31221'), blu = vernice('#14315c'), vetri = vetro('#8fb6cf', 0.34);
  const nero = plastica(), lucido = cromo(), alu = metallo('#b6bcc2'), pneus = gomma(), stoffa = gomma('#2b2f38');
  const p = new Pezzi();
  // fusoliera: muso, cabina (parte bassa) e coda
  p.add(bianco, guscio([[-4.1, 0.05, 1.5, 1.62, 2.4], [-3.4, 0.16, 1.3, 1.74, 2.6], [-2.2, 0.32, 1.02, 1.76, 2.8], [-1.1, 0.55, 0.76, 1.62, 3.2], [0.2, 0.62, 0.68, 1.5, 3.6], [1.3, 0.6, 0.7, 1.52, 3.4], [2.3, 0.53, 0.78, 1.6, 3]], { passi: 10, giro: 40 }));
  p.add(rosso, guscio([[2.3, 0.53, 0.78, 1.6, 3], [2.9, 0.47, 0.85, 1.55, 2.7], [3.35, 0.36, 0.94, 1.48, 2.4]], { passi: 8, giro: 40 }));
  p.add(lucido, new THREE.LatheGeometry([[0.19, 0], [0.16, 0.17], [0.09, 0.32], [0, 0.4]].map(q => new THREE.Vector2(...q)), 24).rotateX(Math.PI / 2).translate(0, 1.21, 3.38));
  for (const x of [-0.22, 0.22]) p.add(nero, palla(x, 1.3, 3.31, 0.1, 0.055, 0.05));                    // prese d’aria
  p.add(metallo('#6f747a'), tra([0.3, 0.85, 2.5], [0.34, 0.66, 2.2], 0.045));
  // abitacolo vetrato e tetto
  p.add(vetri, guscio([[-1.3, 0.34, 1.45, 1.76, 3], [-0.7, 0.55, 1.42, 2.06, 4], [0.4, 0.58, 1.42, 2.08, 4], [1.05, 0.54, 1.44, 2.02, 3.5], [1.62, 0.46, 1.46, 1.6, 3]], { passi: 7, giro: 36 }));
  p.add(bianco, guscio([[-0.85, 0.5, 2.0, 2.1, 3], [-0.4, 0.6, 2.02, 2.17, 3.5], [0.7, 0.6, 2.02, 2.17, 3.5], [1.0, 0.52, 1.98, 2.06, 3]], { passi: 5, giro: 30 }));
  for (const s of [-1, 1]) {
    for (const [a, b] of [[[0.56, 1.46, 1.58], [0.5, 2.05, 0.98]], [[0.6, 1.45, 0.25], [0.57, 2.06, 0.25]], [[0.58, 1.46, -0.72], [0.53, 2.05, -0.7]]])
      p.add(bianco, tra([s * a[0], a[1], a[2]], [s * b[0], b[1], b[2]], 0.035));
    p.add(blu, curva([[s * 0.5, 1.1, 2.9], [s * 0.64, 1.22, 1.2], [s * 0.63, 1.24, -0.2], [s * 0.4, 1.34, -2.0], [s * 0.17, 1.52, -3.4]], 0.035, 8, 40));
    p.add(rosso, curva([[s * 0.52, 0.98, 2.7], [s * 0.63, 1.06, 1.2], [s * 0.61, 1.08, -0.3], [s * 0.36, 1.26, -2.0]], 0.022, 8, 30));
    // ala alta, alettoni, montanti, luci di navigazione
    p.add(bianco, ala([[s * 0, 0.78, 2.1, 2.3, 0.2], [s * 3, 0.76, 2.17, 2.34, 0.18], [s * 5.0, 0.6, 2.22, 2.34, 0.12], [s * 5.45, 0.5, 2.24, 2.32, 0.08]].sort((a, b) => a[0] - b[0])));
    p.add(rosso, ala([[s * 4.75, 0.66, 2.205, 2.352, 0.135], [s * 5.47, 0.51, 2.235, 2.33, 0.08]].sort((a, b) => a[0] - b[0])));
    p.add(nero, cassa(s * 3.4, 2.24, -0.54, 2.2, 0.012, 0.012));
    p.add(alu, tra([s * 0.58, 0.9, 0.5], [s * 2.7, 2.18, 0.35], 0.04));
    p.add(fanale(s > 0 ? '#e0231a' : '#12b04a', 0.8), palla(s * 5.48, 2.28, 0.25, 0.05, 0.04, 0.09));
    // carrello con le carenature
    p.add(bianco, curva([[s * 0.4, 0.78, 0.55], [s * 0.85, 0.55, 0.52], [s * 1.14, 0.33, 0.5]], 0.055, 8, 12));
    p.add(pneus, pneumatico(0.22, 0.14, 0.11, 24).translate(s * 1.18, 0.22, 0.5));
    p.add(lucido, disco(0.1, 0.16, s * 1.18).translate(0, 0.22, 0.5));
    p.add(rosso, guscio([[0.14, 0.04, 0.3, 0.4, 2.2], [0.4, 0.13, 0.24, 0.5, 2.6], [0.65, 0.12, 0.26, 0.48, 2.4], [0.95, 0.02, 0.33, 0.37, 2]], { passi: 6, giro: 18 }).translate(s * 1.18, 0, 0));
    // piani di coda
    p.add(bianco, ala([[s * 0, 0.52, 1.56, 1.68, -3.55], [s * 1.5, 0.4, 1.59, 1.66, -3.65], [s * 1.9, 0.28, 1.6, 1.65, -3.72]].sort((a, b) => a[0] - b[0])));
    p.add(nero, cassa(s * 0.95, 1.62, -3.9, 1.6, 0.01, 0.01));
  }
  p.add(rosso, deriva([[1.62, 0.62, 0.06, -3.5], [2.4, 0.44, 0.045, -3.78], [3.0, 0.3, 0.03, -3.98]]));
  p.add(fanale('#f4f6ff', 0.6), palla(0, 3.02, -3.98, 0.04, 0.04, 0.06));
  p.add(pneus, pneumatico(0.19, 0.12, 0.09, 22).translate(0, 0.19, 2.55));
  p.add(alu, tra([0, 0.85, 2.45], [0, 0.22, 2.55], 0.035), disco(0.03, 0.2).translate(0, 0.19, 2.55));
  // dentro: sedili e cruscotto
  p.add(nero, cassa(0, 1.5, 1.2, 0.95, 0.16, 0.22));
  for (const x of [-0.27, 0.27]) p.add(stoffa, cassa(x, 1.08, 0.1, 0.4, 0.1, 0.4), cassa(x, 1.42, -0.14, 0.4, 0.6, 0.09, -0.1));
  p.in(root);
  pilota(root, 0.27, 1.14, 0.12, { tuta: '#27384f', fascia: '#27384f', casco: '#eceee8' });
  for (const s of [-1, 1]) {
    const sigla = targa('I-XPLR', 1.05, 0.26, '#eceef1', '#14315c');
    sigla.position.set(s * 0.47, 1.3, -1.55);
    sigla.rotation.y = s * (Math.PI / 2 - 0.14);
    root.add(sigla);
  }
  const elica = new THREE.Group(), e = new Pezzi();
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI * 2 / 3, q = (r, z) => [Math.sin(a) * r, Math.cos(a) * r, z];
    e.add(plastica('#26282d'), tra(q(0.12, 0), q(0.6, 0.015), 0.04, 0.065, 8), tra(q(0.6, 0.015), q(0.98, 0), 0.065, 0.03, 8));
    e.add(vernice('#f2c41d'), tra(q(0.9, 0.003), q(1.02, 0), 0.047, 0.028, 8));
  }
  e.in(elica);
  elica.add(new THREE.Mesh(new THREE.CircleGeometry(1.02, 40), disco3('#c8ced4', 0.1)));
  elica.position.set(0, 1.21, 3.52);
  root.add(elica);
  // il modello vero (js/aereo-vero.js) sostituisce quello disegnato quando arriva; sennò resta questo
  quandoServe(root, () => import('./aereo-vero.js').then(m => m.monta({ root, elica })).catch(e => console.warn('aereo', e)));
  return elica;
}

export function modelloElicottero(root) {
  const rosso = vernice('#b41220'), bianco = vernice('#eceef1', { metalness: 0.15 }), vetri = vetro('#86b2cf', 0.3);
  const nero = plastica(), lucido = cromo(), alu = metallo('#aeb4ba'), ghisa = metallo('#4c5157'), stoffa = gomma('#2b2f38'), pale = plastica('#2a2d33'), giallo = vernice('#f2c41d');
  const p = new Pezzi();
  // cabina: fondo verniciato e grande bolla di vetro
  p.add(rosso, guscio([[-1.25, 0.4, 1.15, 1.9, 2.6], [-0.6, 0.82, 0.62, 1.62, 3], [0.4, 0.93, 0.55, 1.45, 3], [1.4, 0.82, 0.62, 1.4, 2.8], [2.05, 0.4, 0.86, 1.34, 2.4], [2.22, 0.08, 1.02, 1.2, 2]], { passi: 10, giro: 40 }));
  p.add(vetri, guscio([[-0.25, 0.86, 1.3, 2.62, 2.6], [0.45, 0.9, 1.3, 2.66, 2.4], [1.3, 0.79, 1.25, 2.45, 2.3], [1.95, 0.46, 1.12, 1.98, 2.2], [2.2, 0.1, 1.12, 1.36, 2]], { passi: 9, giro: 40 }));
  p.add(rosso, guscio([[-1.55, 0.3, 1.45, 2.2, 2.6], [-1.0, 0.7, 1.35, 2.6, 2.8], [-0.2, 0.86, 1.3, 2.64, 2.6]], { passi: 8, giro: 36 }));
  p.add(bianco, guscio([[-1.35, 0.25, 2.35, 2.75, 2.6], [-0.8, 0.45, 2.4, 3.0, 3], [0.15, 0.42, 2.45, 2.94, 3], [0.55, 0.15, 2.5, 2.72, 2.4]], { passi: 7, giro: 28 }));     // cofano del motore
  for (const s of [-1, 1]) {
    p.add(nero, palla(s * 0.4, 2.72, -0.3, 0.07, 0.13, 0.32));
    p.add(nero, curva([[s * 0.06, 1.3, 2.18], [s * 0.5, 2.12, 1.55], [s * 0.62, 2.6, 0.5], [s * 0.6, 2.62, -0.15]], 0.028, 8, 30));
    p.add(nero, curva([[s * 0.88, 1.32, 0.0], [s * 0.9, 2.0, -0.05], [s * 0.66, 2.55, -0.2]], 0.03, 8, 16), cassa(s * 0.925, 1.3, 0.55, 0.02, 0.03, 1.4));
    p.add(lucido, cassa(s * 0.945, 1.22, 0.2, 0.03, 0.03, 0.16));
    p.add(bianco, curva([[s * 0.6, 0.9, 1.6], [s * 0.945, 0.98, 0.4], [s * 0.86, 1.05, -0.6], [s * 0.45, 1.45, -1.2]], 0.035, 8, 30));
    // pattini
    p.add(ghisa, curva([[s * 1.05, 0.34, 1.9], [s * 1.05, 0.12, 1.55], [s * 1.05, 0.08, 0.8], [s * 1.05, 0.08, -0.9], [s * 1.05, 0.1, -1.2]], 0.06, 10, 30));
    for (const z of [-0.55, 0.95]) p.add(ghisa, curva([[s * 1.05, 0.1, z], [s * 0.86, 0.5, z], [s * 0.4, 0.72, z]], 0.05, 8, 14));
    p.add(fanale(s > 0 ? '#e0231a' : '#12b04a', 0.8), palla(s * 0.95, 1.05, 0.6, 0.04, 0.04, 0.07));
  }
  // trave di coda, deriva, stabilizzatore
  p.add(bianco, tra([0, 1.85, -1.3], [0, 2.15, -5.1], 0.29, 0.1, 24));
  p.add(rosso, deriva([[1.45, 0.16, 0.025, -5.25], [2.15, 0.32, 0.05, -5.1], [3.05, 0.2, 0.03, -5.45]]));
  p.add(rosso, ala([[-0.9, 0.16, 1.98, 2.03, -3.9], [0, 0.26, 1.96, 2.05, -3.8], [0.9, 0.16, 1.98, 2.03, -3.9]]));
  p.add(ghisa, tra([0, 2.15, -5.02], [0.2, 2.2, -5.02], 0.09), curva([[0, 1.62, -4.4], [0, 1.45, -5.0], [0, 1.55, -5.4]], 0.02, 6, 10));
  p.add(fanale('#e0231a', 0.9), palla(0, 3.08, -5.45, 0.05, 0.05, 0.06));
  // albero del rotore
  p.add(ghisa, tra([0, 2.85, -0.25], [0, 3.32, -0.2], 0.09, 0.07), disco(0.16, 0.06).rotateZ(Math.PI / 2).translate(0, 3.05, -0.22));
  for (const s of [-1, 1]) p.add(lucido, tra([s * 0.13, 2.9, -0.22], [s * 0.18, 3.27, -0.2], 0.018));
  // dentro: plancia e sedili
  p.add(nero, cassa(0, 1.38, 1.5, 0.75, 0.3, 0.22), cassa(0, 1.15, 1.45, 0.22, 0.4, 0.25));
  for (const x of [-0.4, 0.4]) p.add(stoffa, cassa(x, 1.12, 0.35, 0.46, 0.12, 0.46), cassa(x, 1.55, 0.08, 0.46, 0.75, 0.1, -0.1));
  p.in(root);
  pilota(root, 0.4, 1.2, 0.4, { tuta: '#27384f', fascia: '#27384f', casco: '#f2c41d' });
  for (const s of [-1, 1]) {
    const nome = targa('XPLORE', 1.3, 0.24, '#eceef1', '#b41220');
    nome.position.set(s * 0.245, 1.98, -2.6);
    nome.rotation.y = s * (Math.PI / 2 + 0.05);
    root.add(nome);
  }
  const rotore = new THREE.Group(), r = new Pezzi();
  r.add(ghisa, new THREE.CylinderGeometry(0.17, 0.17, 0.12, 20), palla(0, 0.09, 0, 0.11, 0.07, 0.11));
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI * 2 / 3, al = (g, da, dove) => g.translate(da, 0, 0).rotateY(a + dove);
    r.add(alu, al(new THREE.BoxGeometry(0.55, 0.05, 0.1), 0.38, 0));
    r.add(pale, al(new THREE.BoxGeometry(4.2, 0.028, 0.27), 2.7, 0));
    r.add(giallo, al(new THREE.BoxGeometry(0.28, 0.03, 0.275), 4.94, 0));
  }
  r.in(rotore);
  rotore.add(new THREE.Mesh(new THREE.CircleGeometry(5.05, 56).rotateX(-Math.PI / 2), disco3('#9aa2aa', 0.07)));
  rotore.position.set(0, 3.34, -0.2);
  const coda = new THREE.Group(), c = new Pezzi();
  c.add(ghisa, disco(0.07, 0.1));
  for (let k = 0; k < 2; k++) {
    c.add(pale, cassa(0, 0, 0, 0.025, 1.6, 0.13, k * Math.PI / 2));
    for (const s of [-1, 1]) c.add(giallo, cassa(0, Math.cos(k * Math.PI / 2) * s * 0.72, Math.sin(k * Math.PI / 2) * s * 0.72, 0.028, 0.16, 0.133, k * Math.PI / 2));
  }
  c.in(coda);
  coda.add(new THREE.Mesh(new THREE.CircleGeometry(0.8, 32).rotateY(Math.PI / 2), disco3('#9aa2aa', 0.1)));
  coda.position.set(0.24, 2.2, -5.02);
  root.add(rotore, coda);
  return { rotore, coda };
}
