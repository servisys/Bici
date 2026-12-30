// Il posto di guida visto da chi guida: volante o manubrio con le mani, cruscotto con gli
// strumenti che si muovono, cofano e montanti. Coordinate dell’occhio: x a destra, y in alto,
// z negativo in avanti. La parte bassa resta piccola, perché si deve vedere la strada.
import { NUOVI } from './personaggi.js';
import * as THREE from '../vendor/three.module.min.js';
import { vernice, cromo, plastica, gomma, vetro, fanale, guscio, tra, curva, cassa, palla, Pezzi } from './officina.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Y = V(0, 1, 0);
const pelle = () => new THREE.MeshStandardMaterial({ color: '#c99371', roughness: 0.6 });
// chi guida è il protagonista: le maniche sono quelle del suo maglione
const manica = color => new THREE.MeshStandardMaterial({ color: NUOVI ? '#c4b7a2' : color, roughness: 0.9 });
const tubo = (punti, r, lati = 8, seg = 32) => curva(punti, r, lati, seg);

// una mano chiusa sull’impugnatura: dorso, quattro dita che girano attorno e il pollice
function mano(materiale, s) {
  const g = new THREE.Group(), p = new Pezzi();
  p.add(materiale, palla(0, 0.012, 0.028, 0.038, 0.022, 0.04));
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.019;
    p.add(materiale, tubo([[x, 0.026, 0.02], [x, 0.027, -0.012], [x, 0.004, -0.027], [x, -0.02, -0.012]], 0.0095, 8, 12), palla(x, -0.02, -0.012, 0.0095));
  }
  p.add(materiale, tubo([[-s * 0.03, 0.005, 0.035], [-s * 0.047, -0.012, 0.012], [-s * 0.04, -0.022, -0.008]], 0.012, 8, 8), palla(-s * 0.04, -0.022, -0.008, 0.012));
  p.in(g);
  return g;
}
// avambraccio: si allunga dal gomito (fermo) fino alla mano, che si muove col volante
function braccio(root, gomito, mano_, stoffa, carne) {
  const g = new THREE.Group();
  const manicaG = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.058, 0.82, 14).translate(0, 0.41, 0), stoffa);
  const polso = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.034, 0.2, 12).translate(0, 0.9, 0), carne);
  g.add(manicaG, polso);
  root.add(g);
  const a = V(...gomito), b = V(0, 0, 0);
  g.position.copy(a);
  return () => {
    mano_.updateWorldMatrix(true, false);
    root.worldToLocal(b.setFromMatrixPosition(mano_.matrixWorld));
    b.z += 0.03;
    b.sub(a);
    g.scale.y = b.length();
    g.quaternion.setFromUnitVectors(Y, b.normalize());
  };
}
// quadro strumenti disegnato: tachimetro a lancetta e velocità in cifre, aggiornato da sé
function quadro(ride, largo, massimo, scritta) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d'), t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  let ultima = -1;
  const quadrante = (cx, valore, max, unita, tacche) => {
    g.strokeStyle = '#8b97a6'; g.lineWidth = 5;
    g.beginPath(); g.arc(cx, 132, 108, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
    g.fillStyle = '#e8edf3'; g.textAlign = 'center'; g.font = 'bold 22px system-ui, sans-serif';
    for (let i = 0; i <= tacche; i++) {
      const a = Math.PI * (0.75 + 1.5 * i / tacche);
      g.fillRect(cx + Math.cos(a) * 98 - 3, 132 + Math.sin(a) * 98 - 3, 6, 6);
      g.fillText(Math.round(max * i / tacche), cx + Math.cos(a) * 76, 140 + Math.sin(a) * 76);
    }
    const a = Math.PI * (0.75 + 1.5 * Math.min(1, valore / max));
    g.strokeStyle = '#ff4a38'; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx, 132); g.lineTo(cx + Math.cos(a) * 92, 132 + Math.sin(a) * 92); g.stroke();
    g.fillStyle = '#c3c9cf'; g.beginPath(); g.arc(cx, 132, 11, 0, 7); g.fill();
    g.fillStyle = '#9fd8ff'; g.fillText(unita, cx, 228);
  };
  const disegna = kmh => {
    g.fillStyle = '#0c1015'; g.fillRect(0, 0, 512, 256);
    quadrante(128, kmh, massimo, 'km/h', 6);
    quadrante(384, kmh ? 1.2 + (kmh % (massimo / 4)) / (massimo / 4) * 3 : 0.8, 8, scritta, 8);
    g.fillStyle = '#eef4fa'; g.textAlign = 'center'; g.font = 'bold 46px system-ui, sans-serif';
    g.fillText(kmh, 128, 196);
    t.needsUpdate = true;
  };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(largo, largo / 2), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
  m.frustumCulled = false;
  m.onBeforeRender = () => {
    const kmh = Math.round(Math.abs(ride.speed || 0) * 3.6);
    if (kmh !== ultima) disegna(ultima = kmh);
  };
  disegna(ultima = 0);
  return m;
}
// plancia imbottita: un profilo tondo tirato da un lato all’altro
function plancia(p, materiale, mezza, y, z) {
  p.add(materiale, guscio([[-mezza, 0.11, y - 0.14, y, 3], [-mezza * 0.5, 0.13, y - 0.15, y + 0.015, 3], [0, 0.13, y - 0.15, y + 0.01, 3], [mezza * 0.5, 0.13, y - 0.15, y + 0.015, 3], [mezza, 0.11, y - 0.14, y, 3]], { giro: 20 }).rotateY(Math.PI / 2).translate(0, 0, z));
}
function volante(r, spessore, razze, materiale, lucido) {
  const g = new THREE.Group(), p = new Pezzi();
  p.add(materiale, new THREE.TorusGeometry(r, spessore, 12, 48), palla(0, 0, 0, r * 0.32, r * 0.25, 0.03));
  for (const a of razze) p.add(materiale, tra([0, 0, 0], [Math.cos(a) * r, Math.sin(a) * r, 0], spessore * 0.9));
  p.add(lucido, new THREE.TorusGeometry(r * 0.13, 0.004, 8, 24).translate(0, 0, 0.032));
  p.in(g);
  return g;
}
// volante con le due mani alle dieci e dieci: le mani seguono il giro a metà, sennò si incrocerebbero
function guida(root, centro, r, spessore, razze, gomiti, stoffa, lucido) {
  const perno = new THREE.Group();
  perno.position.set(...centro);
  perno.rotation.x = -0.35;
  root.add(perno);
  const cerchio = volante(r, spessore, razze, plastica('#17181b'), lucido), mani = new THREE.Group();
  perno.add(cerchio, mani);
  const carne = pelle(), aggiorna = [];
  [-1, 1].forEach((s, i) => {
    const m = mano(carne, s);
    m.position.set(s * r * 0.9, r * 0.42, 0.012);
    m.rotation.z = -s * 1.1;
    m.scale.setScalar(1.05);
    mani.add(m);
    aggiorna.push(braccio(root, gomiti[i], m, stoffa, carne));
  });
  const giro = new THREE.Object3D();          // è questo che il mezzo ruota
  perno.add(giro);
  const tieni = cerchio.children[0];
  tieni.frustumCulled = false;
  tieni.onBeforeRender = () => {
    cerchio.rotation.z = giro.rotation.z;
    mani.rotation.z = giro.rotation.z * 0.5;
    for (const f of aggiorna) f();
  };
  return giro;
}

export function postoAuto(ride) {
  const root = new THREE.Group(), p = new Pezzi();
  const rosso = vernice('#c8102e'), scuro = plastica('#24272d'), morbido = plastica('#33373e'), lucido = cromo(), nero = plastica('#111215');
  // cofano bombato con le due nervature
  p.add(rosso, guscio([[-2.55, 0.42, -0.86, -0.72, 3], [-2.2, 0.62, -0.88, -0.66, 3.5], [-1.6, 0.72, -0.9, -0.615, 4], [-1.05, 0.76, -0.9, -0.6, 4]], { giro: 40 }));
  for (const s of [-1, 1]) p.add(rosso, tubo([[s * 0.34, -0.71, -2.45], [s * 0.45, -0.625, -1.8], [s * 0.53, -0.595, -1.05]], 0.012));
  plancia(p, morbido, 1.05, -0.45, -0.9);
  p.add(nero, tubo([[-1.02, -0.45, -0.8], [0, -0.438, -0.775], [1.02, -0.45, -0.8]], 0.006));
  // palpebra del quadro e bocchette
  p.add(scuro, guscio([[-0.92, 0.17, -0.47, -0.385, 2.6], [-0.8, 0.19, -0.47, -0.37, 2.6]], { giro: 24 }).translate(-0.12, 0, 0));
  for (const x of [-0.62, 0.3, 0.46]) {
    p.add(nero, cassa(x, -0.505, -0.765, 0.13, 0.055, 0.02));
    for (let i = -1; i <= 1; i++) p.add(lucido, cassa(x, -0.505 + i * 0.015, -0.752, 0.12, 0.004, 0.006));
  }
  p.add(nero, cassa(0.14, -0.51, -0.764, 0.15, 0.085, 0.015));        // lo schermo al centro
  p.add(fanale('#2b6f9e', 0.9), cassa(0.14, -0.51, -0.754, 0.13, 0.068, 0.004));
  // montanti, traversa del tetto e specchietto
  for (const s of [-1, 1]) {
    p.add(scuro, tubo([[s * 1.12, -0.52, -0.92], [s * 0.93, -0.02, -0.8], [s * 0.72, 0.5, -0.62]], 0.042, 10));
    p.add(nero, tubo([[s * 1.08, -0.5, -0.96], [s * 0.89, -0.01, -0.84], [s * 0.69, 0.5, -0.66]], 0.014, 6));
    // specchi laterali: guscio verniciato e vetro
    p.add(rosso, palla(s * 1.16, -0.37, -0.95, 0.11, 0.07, 0.07));
    p.add(cromo('#b9c8d6', 0.03), palla(s * 1.16, -0.37, -0.885, 0.092, 0.055, 0.012));
  }
  p.add(scuro, tubo([[-0.74, 0.5, -0.62], [0, 0.56, -0.66], [0.74, 0.5, -0.62]], 0.045, 10), tra([0.12, 0.53, -0.66], [0.13, 0.45, -0.68], 0.009));
  p.add(scuro, palla(0.13, 0.43, -0.69, 0.11, 0.035, 0.025));
  p.add(cromo('#b9c8d6', 0.03), palla(0.13, 0.43, -0.672, 0.095, 0.026, 0.01));
  p.in(root);
  const q = quadro(ride, 0.27, 180, 'giri ×1000');
  q.position.set(-0.12, -0.425, -0.765);
  q.rotation.x = -0.18;
  root.add(q);
  const wheel = guida(root, [-0.12, -0.515, -0.64], 0.16, 0.019, [0, Math.PI, -Math.PI / 2], [[-0.4, -0.72, -0.28], [0.17, -0.72, -0.28]], manica('#2a2f38'), lucido);
  root.visible = false;
  return { root, wheel };
}

export function postoCorriera(ride) {
  const root = new THREE.Group(), p = new Pezzi();
  const scuro = plastica('#2c3440'), nero = plastica('#111215'), giallo = vernice('#e6a800'), lucido = cromo(), montante = plastica('#3a4049');
  plancia(p, scuro, 1.3, -0.5, -0.92);
  p.add(giallo, guscio([[-1.2, 1.15, -0.75, -0.62, 6], [-1.03, 1.2, -0.75, -0.585, 6]], { giro: 32 }));
  p.add(scuro, guscio([[-0.92, 0.2, -0.52, -0.42, 2.6], [-0.8, 0.22, -0.52, -0.4, 2.6]], { giro: 24 }).translate(-0.1, 0, 0));
  // pulsantiera a destra
  for (let i = 0; i < 6; i++) p.add(nero, cassa(0.36 + i * 0.075, -0.502, -0.79, 0.055, 0.03, 0.03, -0.6));
  for (let i = 0; i < 6; i++) p.add(fanale(['#2fbf5a', '#ffb020', '#2fbf5a', '#d63a2a', '#3a8fe0', '#ffb020'][i], 0.8), cassa(0.36 + i * 0.075, -0.49, -0.775, 0.02, 0.008, 0.006, -0.6));
  for (const x of [-1.22, 1.22]) p.add(montante, tra([x, -0.55, -0.98], [x * 0.95, 0.72, -0.95], 0.04));
  p.add(montante, tra([0, -0.55, -1.22], [0, 0.7, -1.16], 0.022), tra([-1.16, 0.72, -0.95], [1.16, 0.72, -0.95], 0.06));
  p.add(nero, cassa(0, 0.69, -0.93, 0.62, 0.11, 0.03));                 // il cartello visto da dietro
  for (const s of [-1, 1]) p.add(nero, tubo([[s * 0.2, -0.56, -1.16], [s * 0.55, -0.46, -1.17], [s * 0.8, -0.36, -1.16]], 0.008, 6, 8));
  for (const s of [-1, 1]) {                                             // specchi a braccio
    p.add(montante, tubo([[s * 1.2, 0.4, -0.96], [s * 1.38, 0.34, -1.02], [s * 1.4, 0.16, -1.02]], 0.014));
    p.add(giallo, cassa(s * 1.4, 0.0, -1.02, 0.12, 0.3, 0.07));
    p.add(cromo('#b9c8d6', 0.03), cassa(s * 1.4, 0.0, -0.982, 0.095, 0.27, 0.008));
  }
  p.in(root);
  const q = quadro(ride, 0.26, 120, 'giri ×100');
  q.position.set(-0.1, -0.455, -0.766);
  q.rotation.x = -0.2;
  root.add(q);
  const wheel = guida(root, [-0.1, -0.555, -0.68], 0.23, 0.024, [-0.25, Math.PI + 0.25, -Math.PI / 2], [[-0.48, -0.82, -0.3], [0.28, -0.82, -0.3]], manica('#dfe4ea'), lucido);
  root.visible = false;
  return { root, wheel };
}

export function postoTreno(ride) {
  const root = new THREE.Group(), p = new Pezzi();
  const banco = plastica('#39404a'), nero = plastica('#14161a'), telaio = plastica('#2b3038'), lucido = cromo(), rosso = vernice('#b31221');
  plancia(p, banco, 1.3, -0.47, -0.92);
  p.add(rosso, guscio([[-1.22, 1.05, -0.76, -0.64, 5], [-1.03, 1.18, -0.76, -0.56, 5]], { giro: 32 }));
  for (const x of [-1.16, -0.42, 0.42, 1.16]) p.add(telaio, tra([x, -0.52, -0.99], [x * 0.93, 0.62, -0.95], Math.abs(x) > 1 ? 0.055 : 0.026));
  p.add(telaio, tra([-1.12, 0.63, -0.95], [1.12, 0.63, -0.95], 0.075));
  for (const x of [-0.8, 0, 0.8]) p.add(nero, tubo([[x - 0.18, -0.46, -0.99], [x, -0.3, -0.99], [x + 0.16, -0.2, -0.98]], 0.007, 6, 8));   // tergicristalli
  // leva di trazione, rubinetto del freno e pulsanti
  p.add(nero, cassa(-0.42, -0.465, -0.77, 0.13, 0.03, 0.12, 0.3), cassa(0.42, -0.465, -0.77, 0.13, 0.03, 0.12, 0.3));
  p.add(lucido, tra([0.42, -0.46, -0.77], [0.42, -0.37, -0.72], 0.012));
  p.add(rosso, palla(0.42, -0.36, -0.715, 0.03));
  for (let i = 0; i < 5; i++) p.add(fanale(['#2fbf5a', '#ffb020', '#d63a2a', '#3a8fe0', '#eef0f2'][i], 0.8), palla(0.6 + i * 0.07, -0.475, -0.78, 0.017, 0.012, 0.017));
  p.in(root);
  const q = quadro(ride, 0.3, 180, 'bar');
  q.position.set(0, -0.43, -0.766);
  q.rotation.x = -0.2;
  root.add(q);
  // la mano sinistra sulla leva di trazione
  const carne = pelle(), m = mano(carne, -1);
  m.position.set(-0.42, -0.4, -0.73);
  root.add(m);
  p.add(lucido, tra([-0.42, -0.46, -0.77], [-0.42, -0.4, -0.73], 0.012)).add(nero, tra([-0.47, -0.4, -0.73], [-0.37, -0.4, -0.73], 0.022)).in(root);
  const piega = braccio(root, [-0.55, -0.68, -0.32], m, manica('#1f3350'), carne);
  const primo = root.children[0];
  primo.frustumCulled = false;
  primo.onBeforeRender = piega;
  root.visible = false;
  return root;
}

export function postoMoto(ride, tipo, colore) {
  const root = new THREE.Group(), bars = new THREE.Group(), p = new Pezzi(), f = new Pezzi();
  const cross = tipo === 'motocross';
  const nero = plastica('#15161a'), presa = gomma('#1c1d20'), lucido = cromo(), alu = cromo('#9aa1a8', 0.34), carena = vernice(colore);
  const guanto = plastica(cross ? '#1d4fa8' : '#202126'), tuta = manica(cross ? '#1d4fa8' : '#1c1d22');
  bars.position.set(0, -0.34, -0.66);
  root.add(bars);
  // manubrio, manopole, leve, piastra di sterzo e steli
  p.add(alu, tubo(cross ? [[-0.37, 0.02, 0.05], [-0.24, 0.02, 0.01], [-0.1, -0.03, -0.01], [0.1, -0.03, -0.01], [0.24, 0.02, 0.01], [0.37, 0.02, 0.05]]
    : [[-0.33, -0.01, 0.06], [-0.2, -0.03, 0], [0, -0.07, -0.03], [0.2, -0.03, 0], [0.33, -0.01, 0.06]], 0.015, 10));
  const y = cross ? 0.02 : -0.012;
  for (const s of [-1, 1]) {
    p.add(presa, tra([s * 0.25, y, cross ? 0.02 : 0.025], [s * 0.38, y, 0.06], 0.022));
    p.add(lucido, palla(s * 0.385, y, 0.062, 0.018), tubo([[s * 0.21, y, -0.01], [s * 0.28, y + 0.004, -0.045], [s * 0.36, y - 0.004, -0.03]], 0.006, 6, 12));
    p.add(nero, cassa(s * 0.21, y, 0.012, 0.05, 0.035, 0.045));
    p.add(lucido, tra([s * 0.1, -0.04, -0.01], [s * 0.115, -0.34, -0.12], 0.024));
    const m = mano(guanto, s);
    m.position.set(s * 0.31, y, 0.047);
    m.scale.setScalar(1.15);
    bars.add(m);
    p.add(tuta, tra([s * 0.33, y - 0.005, 0.1], [s * 0.44, -0.13, 0.4], 0.04, 0.062), palla(s * 0.44, -0.13, 0.4, 0.062));
    p.add(nero, tra([s * 0.322, y, 0.075], [s * 0.34, y - 0.012, 0.13], 0.034, 0.042));
    if (!cross) {                                     // gli specchietti sugli steli
      p.add(nero, tra([s * 0.2, -0.03, -0.1], [s * 0.34, 0.075, -0.13], 0.008));
      p.add(carena, palla(s * 0.36, 0.085, -0.135, 0.062, 0.038, 0.028));
      p.add(cromo('#b9c8d6', 0.03), palla(s * 0.36, 0.085, -0.11, 0.052, 0.03, 0.006));
    }
  }
  p.add(nero, cassa(0, -0.075, -0.02, 0.24, 0.035, 0.07));
  p.add(lucido, palla(0, -0.055, -0.02, 0.018, 0.008, 0.018));
  if (cross) p.add(presa, tra([-0.07, 0.0, -0.01], [0.07, 0.0, -0.01], 0.026)).add(carena, guscio([[-0.28, 0.035, -0.11, -0.08, 2.5], [-0.14, 0.11, -0.1, -0.035, 3], [-0.07, 0.12, -0.11, -0.04, 3]], { giro: 24 }));
  else {
    p.add(carena, guscio([[-0.24, 0.05, -0.13, -0.075, 2.4], [-0.16, 0.15, -0.15, -0.04, 2.8], [-0.09, 0.13, -0.15, -0.05, 2.8]], { giro: 32 }));
    p.add(vetro('#9bbdd4', 0.22), guscio([[-0.21, 0.11, -0.06, -0.01, 2.2], [-0.13, 0.13, -0.05, 0.07, 2.2]], { giro: 24 }));
  }
  p.in(bars);
  const q = quadro(ride, cross ? 0.1 : 0.16, cross ? 120 : 240, 'giri ×1000');
  q.position.set(0, cross ? 0.03 : -0.015, -0.055);
  q.rotation.x = -0.6;
  bars.add(q);
  // il serbatoio sotto, fermo col telaio
  f.add(carena, guscio([[-0.62, 0.09, -0.68, -0.55, 2.4], [-0.45, 0.19, -0.7, -0.47, 2.8], [-0.25, 0.14, -0.7, -0.5, 2.6], [-0.12, 0.07, -0.7, -0.57, 2.4]], { giro: 32 }));
  f.add(lucido, palla(0, -0.468, -0.46, 0.035, 0.012, 0.035));
  f.in(root);
  root.visible = false;
  return { root, bars };
}
