// Lauzacco (Pavia di Udine): la sede di Layer 3 in viale Grado 54, il suo
// piazzale e una sorpresa nel cielo. Modellata guardando delle fotografie, usate
// solo come riferimento. Gli indici degli edifici valgono per il
// data/lauzacco.json attuale (la sede è il 345, il 344 il suo balcone): se si rigenera, vanno ricontrollati.
import * as THREE from '../vendor/three.module.min.js';
import { Mesh, lathe, box, rgb } from './geom.js';
import { carShape } from './carshape.js';
import { sheet, wallSeg } from './monumenti.js';

const P2 = (x, z) => new THREE.Vector2(x, z);
// i tre corpi accostati e sfalsati: Layer 3 è in quello di mezzo
const PIANTA = [[-302, 379], [-320, 378], [-320, 398], [-316, 398], [-317, 418], [-313, 418], [-314, 439], [-295, 439],
  [-295, 419], [-299, 419], [-298, 399], [-302, 399]];
const GRIGIO = '#a7a9aa', ROSSO = '#8a2f31', TELAIO = '#93343a', VETRO = '#39434d', NERO = '#22262a';

export function lauzacco(city, M, scene) {
  const punti = PIANTA.map(([x, z]) => P2(x, z));
  const g = Math.max(...punti.map(p => city.height(p.x, p.y)));
  palazzo(city, M, punti, g);
  piazzale(city, M, scene);
  insegna(scene, g);
  stazione(scene, g);
}

function palazzo(city, M, punti, g) {
  punti.forEach((a, i) => {
    const b = punti[(i + 1) % punti.length], f = sheet(M, a, b), L = f.len;
    const fronte = (b.y - a.y) > 10;                       // le tre facciate verso la statale
    wallSeg(city, a, b);
    f.quad(M.plain, 0, L, g - 1, g + 6.6, 0, GRIGIO);
    f.quad(M.plain, -0.45, L + 0.45, g + 6.3, g + 7.35, 0.45, ROSSO);          // fascia di copertura
    M.plain.quad(f.at(-0.45, g + 7.35, 0.45), f.at(L + 0.45, g + 7.35, 0.45), f.at(L, g + 7.35, 0), f.at(0, g + 7.35, 0), rgb(ROSSO));
    M.plain.quad(f.at(-0.45, g + 6.3, 0.45), f.at(L + 0.45, g + 6.3, 0.45), f.at(L, g + 6.3, 0), f.at(0, g + 6.3, 0), rgb('#6f2628'));
    if (L < 8) return;
    const n = Math.floor(L / 6), passo = L / n;
    for (let k = 0; k < n; k++) {
      const u = k * passo + passo / 2;
      // finestre del primo piano, a quattro ante
      f.quad(M.plain, u - 2.1, u + 2.1, g + 4.2, g + 5.9, 0.04, TELAIO);
      for (let j = 0; j < 4; j++) f.quad(M.plain, u - 2 + j * 1.02, u - 1.06 + j * 1.02, g + 4.3, g + 5.8, 0.07, VETRO);
      // vetrine al piano terra, con le grate rosse
      f.quad(M.plain, u - 2.2, u + 2.2, g + 0.1, g + 2.9, 0.04, TELAIO);
      f.quad(M.plain, u - 2.08, u + 2.08, g + 0.2, g + 2.8, 0.07, VETRO);
      for (let j = -2; j <= 2; j++) f.quad(M.plain, u + j * 0.83 - 0.04, u + j * 0.83 + 0.04, g + 0.2, g + 2.8, 0.1, TELAIO);
      f.quad(M.plain, u - 2.08, u + 2.08, g + 2.15, g + 2.23, 0.1, TELAIO);
    }
    for (let u = 0.4; u < L; u += 0.8) f.quad(M.plain, u, u + 0.03, g, g + 3.2, 0.02, '#8f9294');   // doghe
    if (!fronte) return;
    // il balcone continuo, rosso scuro
    f.quad(M.plain, -0.1, L + 0.1, g + 3.15, g + 4.3, 1.4, ROSSO);
    for (let u = 0.2; u < L; u += 0.25) f.quad(M.plain, u, u + 0.03, g + 3.2, g + 4.26, 1.415, '#76282a');
    for (const [y, c] of [[g + 3.15, '#6c6e70'], [g + 3.3, '#8d8f90']]) M.plain.quad(f.at(0, y, 0), f.at(L, y, 0), f.at(L, y, 1.4), f.at(0, y, 1.4), rgb(c));
    for (const u of [-0.1, L + 0.1]) M.plain.quad(f.at(u, g + 3.15, 0), f.at(u, g + 3.15, 1.4), f.at(u, g + 4.3, 1.4), f.at(u, g + 4.3, 0), rgb(ROSSO));
  });
  for (const t of THREE.ShapeUtils.triangulateShape(punti, []))
    M.plain.top(...t.map(i => [punti[i].x, g + 6.75, punti[i].y]), rgb('#c9cbcc'));
}

// asfalto, stalli, aiuole, lampioni a due globi e qualche auto
function piazzale(city, M, scene) {
  const stendi = (x0, z0, x1, z1, colore, su = 0.05) => {
    const nx = Math.ceil((x1 - x0) / 4), nz = Math.ceil((z1 - z0) / 4);
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const P = (a, b) => { const x = x0 + (x1 - x0) * a / nx, z = z0 + (z1 - z0) * b / nz; return [x, city.height(x, z) + su, z]; };
        M.plain.top(P(i, j), P(i + 1, j), P(i + 1, j + 1), rgb(colore));
        M.plain.top(P(i, j), P(i + 1, j + 1), P(i, j + 1), rgb(colore));
      }
  };
  const ASFALTO = '#6d6f72', ERBA = '#6f8a45', RIGA = '#e8e8e4';
  stendi(-341, 372, -321, 446, ASFALTO);                  // parcheggio davanti
  stendi(-371.5, 417, -341, 424, ASFALTO);                // il vialetto dalla statale
  stendi(-321, 439.5, -288, 448, ASFALTO);                // attorno
  stendi(-294, 376, -284, 439.5, ASFALTO);
  stendi(-365, 376, -343, 415.5, ERBA, 0.04);
  stendi(-365, 425.5, -343, 448, ERBA, 0.04);
  for (let z = 376; z <= 446; z += 2.6) {
    if (z > 415 && z < 426) continue;
    stendi(-341, z, -336, z + 0.12, RIGA, 0.07);
    stendi(-327, z, -322.5, z + 0.12, RIGA, 0.07);
  }
  const palo = rgb(NERO), globo = rgb('#efe9d2');
  for (const [x, z] of [[-364, 415], [-364, 426], [-342, 415], [-342, 426], [-342, 385], [-342, 442]]) {
    const y = city.height(x, z);
    lathe(M.plain, x, z, y, [[0.12, 0], [0.07, 4.3]], palo, 8);
    box(M.plain, x, y + 4.2, z, 0.1, 0.1, 1.1, palo);
    for (const d of [-0.55, 0.55])
      lathe(M.plain, x, z + d, y + 4.25, [[0.06, 0], [0.24, 0.2], [0.22, 0.42], [0.3, 0.46], [0.02, 0.62]], globo, 10);
  }
  for (const [x, z, r] of [[-345, 404, 1.3], [-346, 433, 0.8], [-355, 383, 1.0], [-345, 390, 0.7], [-357, 440, 1.1], [-323.5, 399, 0.5], [-320, 419.5, 0.5]]) {
    const y = city.height(x, z);
    lathe(M.plain, x, z, y, [[0.1, 0], [r * 0.8, r * 0.4], [r, r], [r * 0.7, r * 1.7], [0.05, r * 2]], rgb('#55732f'), 9);
  }
  const vernice = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  for (const [x, z, colore, giro] of [[-338.6, 387.7, '#e9e9e6', 0], [-338.6, 398, '#3b4048', 0], [-338.6, 434.4, '#b9bec4', 0],
    [-324.8, 392.9, '#1f2937', Math.PI], [-324.8, 431.8, '#a3252c', Math.PI]]) {
    const A = new Mesh();
    carShape(A, rgb(colore));
    const auto = A.build(vernice);
    auto.position.set(x, city.height(x, z) + 0.05, z);
    auto.rotation.y = giro;                               // muso o coda verso l'edificio
    scene.add(auto);
    for (const dx of [-1, 1]) wallSeg(city, P2(x + dx * 2, z - 0.8), P2(x + dx * 2, z + 0.8));
  }
}

function tela(w, h, disegna) {
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = w; c.height = h;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const logo = new Image();
  logo.onload = () => { disegna(x, logo); map.needsUpdate = true; };
  disegna(x, null);
  logo.src = 'assets/brand/layer3.svg';
  return map;
}

// l'insegna sul corpo di mezzo e il totem all'ingresso
function insegna(scene, g) {
  const scritta = tela(1024, 192, (x, logo) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, 1024, 192);
    if (logo) x.drawImage(logo, 120, 14, 164, 164);
    x.fillStyle = '#111'; x.font = 'bold 130px system-ui'; x.textBaseline = 'middle';
    x.fillText('Layer 3', 330, 102);
  });
  const targa = (w, h, map) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, color: '#d9d9d9' }));
  // sulla facciata di mezzo, da (-316,398) a (-317,418)
  const n = new THREE.Vector2(-20, -1).normalize();
  const m = targa(6.4, 1.2, scritta);
  m.position.set(-316.5 + n.x * 1.46, g + 3.73, 408 + n.y * 1.46);
  m.rotation.y = Math.atan2(n.x, n.y);
  scene.add(m);

  const totem = tela(256, 448, (x, logo) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 448);
    if (logo) x.drawImage(logo, 28, 36, 200, 200);
    x.fillStyle = '#111'; x.textAlign = 'center'; x.font = 'bold 60px system-ui';
    x.fillText('Layer 3', 128, 320);
    x.font = '34px system-ui'; x.fillText('viale Grado 54', 128, 390);
  });
  const x = -361, z = 413.5, fusto = new THREE.MeshLambertMaterial({ color: '#8a8d91' });
  for (const lato of [-1, 1]) {
    const t = targa(1.8, 3.15, totem);
    t.position.set(x + lato * 0.06, g + 2.7, z);
    t.rotation.y = lato * Math.PI / 2;
    scene.add(t);
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 4.3, 0.1), fusto);
    p.position.set(x, g + 2.15, z + lato * 0.95);
    scene.add(p);
  }
}

// La sorpresa: una stazione spaziale di fantasia, con l'anello che gira, alta
// sopra la sede. Ci si arriva volando.
function stazione(scene, g) {
  const tutto = new THREE.Group(), R = 17;
  tutto.position.set(-307, g + 120, 408);
  const scuro = new THREE.MeshLambertMaterial({ color: '#4a505c', emissive: '#14171d', fog: false, flatShading: true });
  const chiaro = new THREE.MeshLambertMaterial({ color: '#8b93a3', emissive: '#20242c', fog: false });
  const luce = new THREE.MeshBasicMaterial({ color: '#8fe3ff', fog: false });
  const pezzo = (geo, mat, x = 0, y = 0, z = 0, dove = tutto) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    dove.add(m);
    return m;
  };
  pezzo(new THREE.IcosahedronGeometry(R, 2), scuro);
  // oblò su tre fasce
  for (const [alt, quanti] of [[-0.45, 26], [0.28, 30], [0.62, 20]])
    for (let i = 0; i < quanti; i++) {
      const a = i / quanti * Math.PI * 2, r = Math.sqrt(1 - alt * alt) * R;
      pezzo(new THREE.BoxGeometry(0.9, 0.55, 0.9), luce, Math.cos(a) * r, alt * R, Math.sin(a) * r);
    }
  const anello = new THREE.Group();
  anello.rotation.x = 0.28;
  tutto.add(anello);
  const giro = new THREE.Group();
  anello.add(giro);
  pezzo(new THREE.TorusGeometry(R * 1.55, 1.3, 8, 56), chiaro, 0, 0, 0, giro).rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, raggio = pezzo(new THREE.BoxGeometry(R * 0.6, 0.7, 0.7), chiaro, Math.cos(a) * R * 1.26, 0, Math.sin(a) * R * 1.26, giro);
    raggio.rotation.y = -a;
    pezzo(new THREE.SphereGeometry(1.7, 10, 8), luce, Math.cos(a) * R * 1.55, 0, Math.sin(a) * R * 1.55, giro);
  }
  for (const [y, h] of [[R + 4, 9], [-R - 3, 7]]) {
    pezzo(new THREE.CylinderGeometry(0.35, 0.35, h, 8), chiaro, 0, y, 0);
    pezzo(new THREE.SphereGeometry(0.9, 8, 6), luce, 0, y + Math.sign(y) * h / 2, 0);
  }
  // il logo tondo sui quattro lati
  const marchio = tela(256, 256, (x, logo) => { if (logo) x.drawImage(logo, 0, 0, 256, 256); });
  const bollo = new THREE.MeshBasicMaterial({ map: marchio, transparent: true, alphaTest: 0.4, fog: false });
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, m = pezzo(new THREE.CircleGeometry(6.2, 40), bollo, Math.sin(a) * (R + 0.35), 0, Math.cos(a) * (R + 0.35));
    m.rotation.y = a;
  }
  // gira piano da sola, mentre la si guarda
  const cuore = tutto.children[0];
  cuore.onBeforeRender = () => { giro.rotation.y = performance.now() / 9000; };
  scene.add(tutto);
}
