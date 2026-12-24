// Lauzacco (Pavia di Udine): la sede di Layer 3 in viale Grado 54, il suo
// piazzale e una sorpresa nel cielo. Modellata guardando delle fotografie, usate
// solo come riferimento. Gli indici degli edifici valgono per il
// data/lauzacco.json attuale (la sede è il 370, il 369 il suo balcone): se si rigenera, vanno ricontrollati.
import * as THREE from '../vendor/three.module.min.js';
import { Mesh, lathe, box, rgb } from './geom.js';
import { carShape } from './carshape.js';
import { sheet, wallSeg } from './monumenti.js';
import { selvuzzis } from './selvuzzis.js';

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
  selvuzzis(city, M);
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
  stendi(-341, 372, -324.5, 446, ASFALTO);                // parcheggio davanti
  stendi(-371.5, 417, -341, 424, ASFALTO);                // il vialetto dalla statale
  stendi(-324.5, 439.5, -288, 448, ASFALTO);              // attorno
  stendi(-294, 376, -284, 439.5, ASFALTO);
  stendi(-365, 376, -343, 415.5, ERBA, 0.04);
  stendi(-365, 425.5, -343, 448, ERBA, 0.04);
  stendi(-343, 376, -341.3, 415.5, ERBA, 0.04);
  stendi(-343, 425.5, -341.3, 448, ERBA, 0.04);
  // le aiuole fra gli stalli e la facciata (che rientra a ogni corpo), coi vialetti
  for (const [z0, z1, muro, porta] of [[376, 398, -320, 388], [398, 418, -316.5, 408], [418, 439.5, -313.2, 428.5]]) {
    stendi(-324.5, z0, muro, porta - 1.2, ERBA);
    stendi(-324.5, porta + 1.2, muro, z1, ERBA);
    stendi(-324.5, porta - 1.2, muro, porta + 1.2, '#b9b6ae');
  }
  // gli stalli, larghi 2,6 m, in due file
  const STALLO = 2.6, PRIMO = 376;
  for (const [x0, x1] of [[-341, -336], [-329.5, -324.5]])
    for (let z = PRIMO; z <= 446; z += STALLO) {
      if (x0 < -330 && z > 414 && z < 426) continue;        // lì arriva il vialetto
      stendi(x0, z - 0.06, x1, z + 0.06, RIGA, 0.07);
    }
  const palo = rgb(NERO), globo = rgb('#efe9d2');
  for (const [x, z] of [[-364, 415], [-364, 426], [-342, 415], [-342, 426], [-342, 385], [-342, 442]]) {
    const y = city.height(x, z);
    lathe(M.plain, x, z, y, [[0.12, 0], [0.07, 4.3]], palo, 8);
    box(M.plain, x, y + 4.2, z, 0.1, 0.1, 1.1, palo);
    for (const d of [-0.55, 0.55])
      lathe(M.plain, x, z + d, y + 4.25, [[0.06, 0], [0.24, 0.2], [0.22, 0.42], [0.3, 0.46], [0.02, 0.62]], globo, 10);
  }
  for (const [x, z, r] of [[-345, 404, 1.3], [-346, 433, 0.8], [-355, 383, 1.0], [-345, 390, 0.7], [-357, 440, 1.1], [-322, 399, 0.5], [-318, 419.5, 0.5]]) {
    const y = city.height(x, z);
    lathe(M.plain, x, z, y, [[0.1, 0], [r * 0.8, r * 0.4], [r, r], [r * 0.7, r * 1.7], [0.05, r * 2]], rgb('#55732f'), 9);
  }
  const vernice = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  // auto in mezzo allo stallo: fila, numero, colore
  for (const [fila, n, colore] of [[0, 4, '#e9e9e6'], [0, 8, '#3b4048'], [0, 22, '#b9bec4'], [1, 6, '#1f2937'], [1, 21, '#a3252c']]) {
    const x = fila ? -327 : -338.5, z = PRIMO + (n + 0.5) * STALLO;
    const A = new Mesh();
    carShape(A, rgb(colore));
    const auto = A.build(vernice);
    auto.position.set(x, city.height(x, z) + 0.05, z);
    auto.rotation.y = fila ? Math.PI / 2 : -Math.PI / 2;     // il muso verso il bordo, non la corsia
    scene.add(auto);
    for (const dz of [-0.8, 0.8]) wallSeg(city, P2(x - 2, z + dz), P2(x + 2, z + dz));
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

// La sorpresa: una luna di metallo tutta nostra, coi pannelli, migliaia di
// finestrelle, il logo luminoso e l'anello che gira, alta sopra la sede.
function pelle() {
  const tele = [0, 1].map(() => Object.assign(document.createElement('canvas'), { width: 2048, height: 1024 }));
  const [c, l] = tele.map(t => t.getContext('2d'));
  let seme = 7;
  const caso = () => (seme = (seme * 16807) % 2147483647) / 2147483647;
  c.fillStyle = '#9aa0a8'; c.fillRect(0, 0, 2048, 1024);
  l.fillStyle = '#000'; l.fillRect(0, 0, 2048, 1024);
  for (let i = 0; i < 2600; i++) {                       // pannelli di misure diverse
    const x = caso() * 2048, y = caso() * 1024, w = 14 + caso() * caso() * 150, h = 8 + caso() * caso() * 70;
    const v = 122 + Math.floor(caso() * 70);
    c.fillStyle = `rgb(${v},${v + 4},${v + 11})`; c.fillRect(x, y, w, h);
    c.strokeStyle = 'rgba(30,34,42,.55)'; c.lineWidth = 1.5; c.strokeRect(x, y, w, h);
  }
  for (let i = 0; i < 620; i++) {                        // file di finestrelle
    const x = caso() * 2048, y = 40 + caso() * 944, quante = 2 + Math.floor(caso() * 12);
    l.fillStyle = caso() < 0.75 ? '#ffe9b0' : '#9fe4ff';
    for (let k = 0; k < quante; k++) if (caso() < 0.85) l.fillRect(x + k * 6, y, 3, 3);
  }
  return tele.map(t => {
    const map = new THREE.CanvasTexture(t);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  });
}

function stazione(scene, g) {
  const tutto = new THREE.Group(), R = 30;
  tutto.position.set(-307, g + 138, 408);
  const [metallo, finestre] = pelle();
  const scafo = new THREE.MeshLambertMaterial({ map: metallo, emissive: '#ffffff', emissiveMap: finestre, fog: false });
  const chiaro = new THREE.MeshLambertMaterial({ color: '#9aa2b0', emissive: '#20242c', fog: false });
  const luce = new THREE.MeshBasicMaterial({ color: '#8fe3ff', fog: false });
  const pezzo = (geo, mat, x = 0, y = 0, z = 0, dove = tutto) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    dove.add(m);
    return m;
  };
  const cuore = pezzo(new THREE.SphereGeometry(R, 64, 48), scafo);
  const anello = new THREE.Group();
  anello.rotation.x = 0.34;
  tutto.add(anello);
  const giro = new THREE.Group();
  anello.add(giro);
  pezzo(new THREE.TorusGeometry(R * 1.5, 1.9, 10, 72), chiaro, 0, 0, 0, giro).rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, raggio = pezzo(new THREE.BoxGeometry(R * 0.55, 1.1, 1.1), chiaro, Math.cos(a) * R * 1.22, 0, Math.sin(a) * R * 1.22, giro);
    raggio.rotation.y = -a;
    pezzo(new THREE.SphereGeometry(2.6, 12, 10), luce, Math.cos(a) * R * 1.5, 0, Math.sin(a) * R * 1.5, giro);
  }
  for (const [y, h] of [[R + 6, 14], [-R - 4, 10]]) {
    pezzo(new THREE.CylinderGeometry(0.5, 0.5, h, 8), chiaro, 0, y, 0);
    pezzo(new THREE.SphereGeometry(1.3, 8, 6), luce, 0, y + Math.sign(y) * h / 2, 0);
  }
  // il logo in un grande disco in rilievo, verso la statale e dalla parte opposta
  const marchio = tela(512, 512, (x, logo) => { if (logo) x.drawImage(logo, 0, 0, 512, 512); });
  const bollo = new THREE.MeshBasicMaterial({ map: marchio, transparent: true, alphaTest: 0.4, fog: false });
  for (const lato of [-1, 1]) {
    pezzo(new THREE.CylinderGeometry(14, 15, 4, 48), chiaro, lato * (R - 2.2), 0, 0).rotation.z = Math.PI / 2;
    pezzo(new THREE.TorusGeometry(13.3, 0.45, 8, 64), luce, lato * (R - 0.1), 0, 0).rotation.y = Math.PI / 2;
    pezzo(new THREE.CircleGeometry(12.6, 56), bollo, lato * (R + 0.1), 0, 0).rotation.y = lato * Math.PI / 2;
  }
  // gira piano da sola, mentre la si guarda
  cuore.onBeforeRender = () => { giro.rotation.y = performance.now() / 9000; };
  scene.add(tutto);
}
