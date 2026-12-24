// Il Principato di Ariis (albergo e ristorante) in via Chiesa: la facciata coperta di
// vite coi rami secchi che pendono dalla gronda, modellata su immagini di riferimento.
// L'edificio è il 3219.
import * as THREE from '../vendor/three.module.min.js';
import { box, lathe, roof, rgb, oriented } from './geom.js';
import { sheet, sides, ringOf, wallSeg } from './monumenti.js';

const A = new THREE.Vector2(-2286, 6336), B = new THREE.Vector2(-2259, 6328);
const L = A.distanceTo(B), D = B.clone().sub(A).normalize(), N = new THREE.Vector2(-D.y, D.x);
const PT = (u, n) => [A.x + D.x * u + N.x * n, A.y + D.y * u + N.y * n];
const PIETRA = '#b9b6ae', MARRONE = '#4a2c22', BIANCO = '#ece9e1';

// finestre: centro lungo la facciata, piano terra o primo piano, scuri aperti, balconcino
const TERRA = [[1.6], [4.4], [7.2], [14, true], [17, true], [25.2]];
const SOPRA = [[3], [7.2, false, true], [11.4], [15.8, false, true], [20.6], [25.2, false, true]];
const PORTE = [10.6, 21];

// a caso ma sempre uguale
let seme = 7;
const caso = () => (seme = seme * 16807 % 2147483647) / 2147483647;

function tela(w, h, disegna) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  disegna(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// la vite: foglioline e rami, con i vani di porte e finestre lasciati liberi
function vite(x, W, H) {
  const k = W / L, Y = y => H - y * (H / 7);
  x.strokeStyle = '#6d5136'; x.lineWidth = 1.5;
  for (let i = 0; i < 90; i++) {
    let px = caso() * W, py = H;
    x.beginPath(); x.moveTo(px, py);
    while (py > H * (0.05 + caso() * 0.4)) { px += (caso() - 0.5) * 26; py -= 8 + caso() * 14; x.lineTo(px, py); }
    x.stroke();
  }
  const verdi = ['#8fae3c', '#a7c24a', '#779a33', '#bccd58', '#668a2e', '#9a9a3c'];
  for (let i = 0; i < 520; i++) {
    const cx = caso() * W, cy = H * 0.12 + caso() * H * 0.86, r = 9 + caso() * 20;
    if (caso() < 0.18) continue;
    for (let j = 0; j < 22; j++) {
      x.fillStyle = verdi[(caso() * verdi.length) | 0];
      x.beginPath(); x.ellipse(cx + (caso() - 0.5) * r * 2, cy + (caso() - 0.5) * r * 2, 2.2 + caso() * 2.2, 1.6 + caso() * 1.6, caso() * 3, 0, 7); x.fill();
    }
  }
  const libera = (u, y0, y1, w) => x.clearRect((u - w / 2) * k, Y(y1), w * k, Y(y0) - Y(y1));
  for (const [u] of TERRA) libera(u, 1, 2.9, 1.45);
  for (const [u] of SOPRA) libera(u, 3.95, 6, 1.45);
  for (const u of PORTE) libera(u, 0, 2.9, 1.5);
  libera(21, 3.05, 4.3, 0.95);
}

function frangia(x, W, H) {
  for (let i = 0; i < 1100; i++) {
    let px = caso() * W, py = 0;
    const fondo = H * (0.25 + caso() * caso() * 0.75);
    x.strokeStyle = caso() < 0.75 ? '#7b6840' : '#8d8a45'; x.lineWidth = 1 + caso() * 1.3;
    x.beginPath(); x.moveTo(px, py);
    while (py < fondo) { px += (caso() - 0.5) * 5; py += 6 + caso() * 7; x.lineTo(px, py); }
    x.stroke();
    x.fillStyle = x.strokeStyle;
    for (let q = 8; q < fondo; q += 9) x.fillRect(px + (caso() - 0.5) * 8 - 1.5, q, 3, 3);
  }
}

export function principato(city, M, scene) {
  seme = 7;
  const i = 3219, anello = oriented(city.buildings[i].rings[0], false), y = city.height(...PT(14, 0));
  const ROSA = '#e3c3ac', H = 6.5;
  for (const [a, b] of sides(anello)) {
    const f = sheet(M, a, b);
    f.quad(M.plain, 0, f.len, y - 1.5, y + H, 0, ROSA);
    wallSeg(city, a, b);
    const fronte = a.distanceTo(A) + b.distanceTo(B) < 3 || a.distanceTo(B) + b.distanceTo(A) < 3;
    if (fronte || f.len < 4) continue;
    for (let j = 0; j < Math.floor(f.len / 3.6); j++) for (const q of [1.2, 4.2]) f.quad(M.plain, (j + 0.5) * 3.6 - 0.45, (j + 0.5) * 3.6 + 0.45, y + q, y + q + 1.5, 0.05, MARRONE);
  }
  roof(M.tiles, M.plain, anello, [], y + H, rgb('#8d5a45'), { depth: 4.5, slope: 0.33, eave: 0.9 });
  const turn = Math.atan2(D.y, D.x);
  const cubo = (mesh, u, n, q, w, h, d, colore, extra = 0) => { const [x, z] = PT(u, n); box(mesh, x, y + q, z, w, h, d, rgb(colore), turn + extra); };
  // gronda scura molto sporgente col sottogronda aranciato; a destra il corpo è più alto
  const f = sheet(M, A, B);
  f.quad(M.plain, 11.8, L, y + H - 0.1, y + 7.1, 0.02, ROSA);
  cubo(M.plain, 5.9, 0.5, H - 0.05, 12, 0.12, 1.1, '#c98a58');
  cubo(M.plain, 5.9, 1.05, H - 0.02, 12, 0.22, 0.12, '#2e2420');
  cubo(M.plain, (11.8 + L) / 2, 0.55, 7.05, L - 11.8, 0.12, 1.2, '#c98a58');
  cubo(M.plain, (11.8 + L) / 2, 1.15, 7.08, L - 11.8 + 0.3, 0.24, 0.12, '#2e2420');
  cubo(M.tiles, (11.8 + L) / 2, 0.1, 7.17, L - 11.8 + 0.3, 0.2, 2.1, '#8d5a45');

  const finestra = (u, q, h, aperti) => {
    f.quad(M.stone, u - 0.68, u + 0.68, y + q - 0.18, y + q + h + 0.18, 0.05, PIETRA);
    f.quad(M.plain, u - 0.5, u + 0.5, y + q, y + q + h, 0.09, aperti ? '#4d6470' : MARRONE);
    f.quad(M.plain, u - 0.025, u + 0.025, y + q, y + q + h, 0.12, aperti ? BIANCO : '#2b1812');
    if (aperti) for (const s of [-1, 1]) f.quad(M.plain, u + s * 0.98 - 0.27, u + s * 0.98 + 0.27, y + q, y + q + h, 0.2, MARRONE);
  };
  const fiori = (u, q, colore) => {
    cubo(M.plain, u, 0.32, q, 0.95, 0.2, 0.26, '#a8583c');
    for (let j = 0; j < 14; j++) cubo(M.plain, u - 0.42 + caso() * 0.84, 0.3 + caso() * 0.16, q + 0.16 + caso() * 0.16, 0.13, 0.12, 0.13, j % 3 ? colore : '#6f8f3a', caso() * 3);
  };
  for (const [u, aperti] of TERRA) { finestra(u, 1.15, 1.55, aperti); fiori(u, 0.82, u % 3 > 1.5 ? '#f4f2ea' : '#efd23c'); }
  for (const [u, , balcone] of SOPRA) {
    finestra(u, 4.15, 1.65, false);
    if (!balcone) continue;
    cubo(M.stone, u, 0.3, 3.55, 1.6, 0.14, 0.6, BIANCO);
    for (let du = -0.6; du <= 0.61; du += 0.3) { const [x, z] = PT(u + du, 0.48); lathe(M.plain, x, z, y + 3.69, [[0.06, 0], [0.11, 0.22], [0.05, 0.5], [0.07, 0.66]], rgb(BIANCO), 8); }
    cubo(M.stone, u, 0.48, 4.35, 1.6, 0.12, 0.2, BIANCO);
    fiori(u, 4.47, '#d8574a');
  }
  // il portoncino dell'albergo, ad arco, in legno con vetro e ferro battuto, e lo stemma
  f.arch(21, y, 0.72, 2.15, 0.06, PIETRA); f.arch(21, y, 0.55, 2.1, 0.1, '#5b3423');
  f.quad(M.plain, 20.73, 21.27, y + 1, y + 2.15, 0.14, '#9fb2b8');
  for (let du = -0.2; du <= 0.21; du += 0.1) f.quad(M.plain, 21 + du - 0.015, 21 + du + 0.015, y + 1, y + 2.15, 0.17, '#1d1a18');
  for (const q of [1.3, 1.65, 1.95]) f.disc(21, y + q, 0.13, 0.16, '#2a2522');
  f.quad(M.stone, 20.55, 21.45, y + 3.1, y + 4.25, 0.14, '#8d8a82'); f.disc(21, y + 3.6, 0.28, 0.18, '#b3b0a6'); f.tri(M.plain, [20.82, y + 3.85], [21.18, y + 3.85], [21, y + 4.15], 0.2, '#a19e95');
  for (const du of [-1.05, 1.05]) cubo(M.plain, 21 + du, 0.2, 2.2, 0.2, 0.32, 0.2, '#22262a');
  // l'ingresso del ristorante
  f.quad(M.stone, 9.8, 11.4, y, y + 2.85, 0.05, PIETRA);
  f.quad(M.plain, 10.05, 11.15, y, y + 2.55, 0.1, '#3c2318');
  f.quad(M.plain, 10.2, 11, y + 0.9, y + 2.35, 0.13, '#56707a');

  // la vite sulla facciata e la frangia secca sotto la gronda
  const telo = (u0, u1, y0, y1, n, mappa) => {
    const [x, z] = PT((u0 + u1) / 2, n);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(u1 - u0, y1 - y0), new THREE.MeshLambertMaterial({ map: mappa, alphaTest: 0.45, side: THREE.DoubleSide }));
    m.position.set(x, y + (y0 + y1) / 2, z); m.rotation.y = Math.atan2(N.x, N.y);
    scene.add(m);
    return m;
  };
  telo(0, L, 0, 7, 0.24, tela(1024, 256, x => vite(x, 1024, 256)));
  const secchi = tela(1024, 64, x => frangia(x, 1024, 64));
  telo(0, 11.8, H - 1.55, H, 0.75, secchi);
  telo(11.8, L + 0.2, 7.05 - 1.75, 7.05, 0.85, secchi);
  // qualche ciuffo in rilievo
  const ciuffi = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.24, 0), new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), 130);
  const posa = new THREE.Object3D(), tinte = ['#8cab3b', '#a2bd47', '#739531', '#b4c653'];
  const occupato = (u, q) => TERRA.some(([v]) => Math.abs(u - v) < 1 && q < 3.2) || SOPRA.some(([v]) => Math.abs(u - v) < 1.1 && q > 3.3) || PORTE.some(v => Math.abs(u - v) < 1.1 && q < 4.4);
  let n = 0;
  for (let t = 0; t < 900 && n < 130; t++) {
    const u = 0.3 + caso() * (L - 0.6), q = 0.2 + caso() * 5.6;
    if (occupato(u, q)) continue;
    const [x, z] = PT(u, 0.22);
    posa.position.set(x, y + q, z); posa.rotation.set(caso() * 3, caso() * 3, caso() * 3); posa.scale.set(0.6 + caso(), 0.5 + caso() * 0.8, 0.55);
    posa.updateMatrix(); ciuffi.setMatrixAt(n, posa.matrix); ciuffi.setColorAt(n, new THREE.Color(tinte[n % 4])); n++;
  }
  ciuffi.count = n; scene.add(ciuffi);

  // le insegne: quella tonda a bandiera, il nome sul ristorante, la via sull'angolo
  const tonda = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, map: tela(256, 256, x => {
    x.fillStyle = '#b5232b'; x.beginPath(); x.arc(128, 128, 126, 0, 7); x.fill();
    x.fillStyle = '#f4f2ec'; x.beginPath(); x.arc(128, 128, 100, 0, 7); x.fill();
    x.fillStyle = '#b5232b'; x.textAlign = 'center'; x.font = 'bold 44px sans-serif'; x.fillText('★★★', 128, 100);
    x.font = 'bold 60px sans-serif'; x.fillText('HOTEL', 128, 170);
  }) });
  for (const lato of [-1, 1]) {
    const [x, z] = PT(22.6 + lato * 0.02, 1.15), disco = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshBasicMaterial({ map: tonda.map, alphaTest: 0.5 }));
    disco.position.set(x, y + 4.6, z);
    disco.rotation.y = Math.atan2(D.x * lato, D.y * lato);
    scene.add(disco);
  }
  cubo(M.plain, 22.6, 0.6, 5.2, 0.05, 0.05, 1.2, '#22262a');
  const targa = (u, n, q, w, h, sfondo, inchiostro, righe) => {
    const [x, z] = PT(u, n), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: '#dddddd', map: tela(512, Math.round(512 * h / w), c => {
      const alto = c.canvas.height;
      c.fillStyle = sfondo; c.fillRect(0, 0, 512, alto);
      c.fillStyle = inchiostro; c.textAlign = 'center'; c.textBaseline = 'middle';
      righe.forEach(([testo, font], k) => { c.font = font; c.fillText(testo, 256, alto * (k + 0.5) / righe.length, 490); });
    }) }));
    m.position.set(x, y + q, z); m.rotation.y = Math.atan2(N.x, N.y);
    scene.add(m);
  };
  targa(10.6, 0.8, 3.25, 3, 0.7, '#4a1f27', '#f0e2c0', [['Principato di Ariis', 'italic 56px serif']]);
  targa(26.9, 0.3, 3.4, 1.15, 0.45, '#f2f0e8', '#22304a', [['via Chiesa', '110px sans-serif']]);
  // il pannello vicino al portone, sui suoi pali
  for (const du of [-0.4, 0.4]) cubo(M.plain, 23 + du, 1.1, 0, 0.06, 1, 0.06, '#8d9096');
  cubo(M.plain, 23, 1.08, 0.8, 0.98, 1.5, 0.06, '#9a9da0');
  targa(23, 1.13, 1.55, 0.9, 1.42, '#efeee8', '#3a2a22', [['Principato', 'italic 84px serif'], ['di Ariis', 'italic 84px serif'], ['ristorante', '60px serif'], ['★★★', '60px serif'], ['HOTEL', 'bold 80px sans-serif']]);

  // tavolini con la tovaglia rossa, sedie e vasi sul marciapiede
  for (const u of [17.6, 19.3]) {
    cubo(M.plain, u, 1.3, 0, 0.08, 0.72, 0.08, '#2a2a2a');
    cubo(M.plain, u, 1.3, 0.72, 0.85, 0.06, 0.85, '#c02f3a'); cubo(M.plain, u, 1.3, 0.45, 0.8, 0.28, 0.8, '#b02a35');
    for (const s of [-0.68, 0.68]) {
      cubo(M.plain, u + s, 1.3, 0.42, 0.4, 0.05, 0.4, '#2e2e30'); cubo(M.plain, u + s * 1.27, 1.3, 0.45, 0.05, 0.5, 0.4, '#2e2e30');
      for (const [a, b] of [[-0.16, -0.16], [-0.16, 0.16], [0.16, -0.16], [0.16, 0.16]]) cubo(M.plain, u + s + a, 1.3 + b, 0, 0.04, 0.43, 0.04, '#2e2e30');
    }
  }
  for (const [u, r] of [[9.2, 0.24], [12.2, 0.2], [19.9, 0.22], [22, 0.3], [27.4, 0.45]]) {
    const [x, z] = PT(u, 0.65);
    lathe(M.plain, x, z, y, [[r * 0.6, 0], [r, r * 2], [r * 0.9, r * 2.1]], rgb('#a5603f'), 10);
    lathe(M.plain, x, z, y + r * 2, [[r, 0], [r * 1.25, r], [r * 0.7, r * 2.1], [0.02, r * 2.5]], rgb('#557a32'), 9);
  }
}

// il marciapiede in ciottoli
export function principatoPrima(city) {
  const p = [PT(-1, 0), PT(L + 1, 0), PT(L + 1, 2.6), PT(-1, 2.6)];
  const x = p.map(q => q[0]), z = p.map(q => q[1]);
  city.areas.push({ kind: 'paved', rings: [p.flat()], box: [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)] });
}
