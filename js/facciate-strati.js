// I disegni delle facciate nuove: un "modulo" è una campata per un piano. Stanno tutti in una
// sola pila di immagini (DataArrayTexture): un materiale, una chiamata di disegno per tassello.
// Ogni punto non ha un colore ma dice di che cosa è fatto: R = chiaroscuro, G = muro,
// B = scuri/tende, A = vetro; quel che resta è pietra o telaio. I colori li mette ogni casa,
// così con pochi disegni si fanno moltissime case diverse.
import * as THREE from '../vendor/three.module.min.js';

const L = 256;
const BASE = 212;                       // chiaroscuro "neutro"
const CHI = { muro: '#f00', scuro: '#0f0', vetro: '#00f', pietra: '#000' };

function tela() {
  const c = document.createElement('canvas');
  c.width = c.height = L;
  return c.getContext('2d', { willReadFrequently: true });
}

// pennello che disegna insieme il chiaroscuro e il materiale
function pennello() {
  const l = tela(), m = tela();
  l.fillStyle = `rgb(${BASE},${BASE},${BASE})`; l.fillRect(0, 0, L, L);
  m.fillStyle = CHI.muro; m.fillRect(0, 0, L, L);
  const grigio = v => `rgb(${v},${v},${v})`;
  const forma = (g, disegna) => { g.beginPath(); disegna(g); g.fill(); };
  const P = {
    l, m,
    rett(chi, v, x, y, w, h) { P.figura(chi, v, g => g.rect(x, y, w, h)); },
    figura(chi, v, disegna) {
      l.fillStyle = grigio(v); forma(l, disegna);
      m.fillStyle = CHI[chi]; forma(m, disegna);
    },
    arco(chi, v, x, y, w, h) {          // rettangolo con la testa tonda
      P.figura(chi, v, g => { g.moveTo(x, y + h); g.lineTo(x, y + w / 2); g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath(); });
    },
    ombra(a, x, y, w, h) { l.fillStyle = `rgba(0,0,0,${a})`; l.fillRect(x, y, w, h); },
    luce(a, x, y, w, h) { l.fillStyle = `rgba(255,255,255,${a})`; l.fillRect(x, y, w, h); },
    colatura(x, y, w, h, a = 0.12) {
      const g = l.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      l.fillStyle = g; l.fillRect(x, y, w, h);
    },
  };
  return P;
}

// vetro con telaio, riflesso e ombra dell'architrave: la finestra è incassata
function vetro(P, x, y, w, h, { ante = 2, traverso = 0.3, telaio = 236 } = {}) {
  P.rett('vetro', 205, x, y, w, h);
  const g = P.l.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, 'rgba(255,255,255,.45)'); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)');
  P.l.fillStyle = g; P.l.fillRect(x, y, w, h);
  P.colatura(x, y, w, h * 0.3, 0.6);
  P.ombra(0.4, x, y, 5, h);
  for (let i = 1; i < ante; i++) P.rett('pietra', telaio, x + w * i / ante - 2, y, 4, h);
  if (traverso) P.rett('pietra', telaio, x, y + h * traverso, w, 4);
}

function cornice(P, x, y, w, h, s = 8, davanzale = true) {
  P.ombra(0.22, x - s, y + h + s - 2, w + 2 * s, 7);
  P.rett('pietra', 214, x - s, y - s, w + 2 * s, h + 2 * s);
  P.luce(0.16, x - s, y - s, w + 2 * s, 2);
  P.ombra(0.2, x + w + s - 2, y - s, 2, h + 2 * s);
  if (davanzale) {
    P.rett('pietra', 228, x - s - 5, y + h + s - 3, w + 2 * s + 10, 8);
    P.colatura(x - s, y + h + s + 5, w + 2 * s, 36);
  }
}

// scuro di legno a doghe orizzontali o a tavole
function anta(P, x, y, w, h, doghe = true) {
  P.ombra(0.2, x + 3, y + 4, w, h);
  P.rett('scuro', 205, x, y, w, h);
  if (doghe) for (let s = y + 8; s < y + h - 6; s += 7) P.ombra(0.34, x + 4, s, w - 8, 2);
  else for (let s = x + w / 3; s < x + w - 2; s += w / 3) P.ombra(0.34, s, y, 2, h);
  P.luce(0.2, x, y, 2, h);
  P.ombra(0.2, x, y + h - 3, w, 3);
}

// finestra con scuri: stato 0 aperti, 1 uno accostato, 2 chiusi
function conScuri(P, x, y, w, h, stato, { pietra = true, doghe = true } = {}) {
  if (pietra) cornice(P, x, y, w, h); else { P.rett('pietra', 200, x - 3, y - 3, w + 6, h + 6); P.rett('pietra', 225, x - 8, y + h + 1, w + 16, 7); }
  vetro(P, x, y, w, h);
  const s = w * 0.5;
  if (stato === 2) { anta(P, x, y, s, h, doghe); anta(P, x + s, y, s, h, doghe); P.ombra(0.5, x + s - 1, y, 2, h); return; }
  anta(P, x - s - 8, y - 2, s, h + 4, doghe);
  if (stato === 0) anta(P, x + w + 8, y - 2, s, h + 4, doghe);
  else anta(P, x + s, y, s, h, doghe);
}

// finestra con avvolgibile: "giu" da 0 (su) a 1 (chiusa)
function conTapparella(P, x, y, w, h, giu, ante = 2) {
  P.ombra(0.2, x - 4, y + h + 5, w + 8, 6);
  P.rett('pietra', 190, x - 4, y - 4, w + 8, h + 8);
  vetro(P, x, y, w, h, { ante, traverso: 0 });
  P.rett('pietra', 205, x - 4, y - 16, w + 8, 14);                      // cassonetto
  const b = h * giu;
  if (b > 0) {
    P.rett('scuro', 215, x, y, w, b);
    for (let s = y + 6; s < y + b; s += 6) P.ombra(0.22, x, s, w, 1.5);
    P.ombra(0.3, x, y + b, w, 4);
  }
  P.rett('pietra', 225, x - 8, y + h + 2, w + 16, 7);
  P.colatura(x - 4, y + h + 9, w + 8, 30);
}

function inferriata(P, x, y, w, h) {
  for (let i = x + 8; i < x + w - 4; i += 13) P.rett('pietra', 75, i, y - 3, 3, h + 6);
  for (const j of [y + h * 0.25, y + h * 0.75]) P.rett('pietra', 75, x - 3, j, w + 6, 3);
}

function zoccolo(P, h = 34) {
  P.rett('pietra', 190, 0, L - h, L, h);
  P.luce(0.18, 0, L - h, L, 3);
  P.ombra(0.18, 0, L - 8, L, 8);
}

// ---- i disegni. L'ordine delle varianti (aperta, accostata, chiusa) deve restare di seguito.
const DISEGNI = {
  // centro storico: finestra alta con cornice in pietra e scuri
  storico0: P => conScuri(P, 92, 52, 72, 148, 0),
  storico1: P => conScuri(P, 92, 52, 72, 148, 1),
  storico2: P => conScuri(P, 92, 52, 72, 148, 2),
  // piano nobile: cornice più ricca con cimasa o timpano
  nobile0: P => {
    conScuri(P, 92, 60, 72, 148, 0);
    P.rett('pietra', 232, 76, 34, 104, 12); P.ombra(0.3, 76, 46, 104, 5);
    P.rett('pietra', 214, 84, 46, 88, 8);
  },
  nobile1: P => {
    conScuri(P, 92, 66, 72, 142, 1);
    P.figura('pietra', 228, g => { g.moveTo(74, 46); g.lineTo(128, 14); g.lineTo(182, 46); g.closePath(); });
    P.rett('pietra', 236, 72, 44, 112, 9); P.ombra(0.3, 72, 53, 112, 5);
  },
  arco: P => {
    P.arco('pietra', 222, 76, 30, 104, 176);
    P.arco('vetro', 200, 90, 44, 76, 156);
    P.colatura(90, 44, 76, 60, 0.5);
    P.rett('pietra', 236, 126, 58, 4, 142); P.rett('pietra', 236, 90, 120, 76, 4);
    P.rett('pietra', 228, 66, 204, 124, 11); P.colatura(76, 215, 104, 30);
  },
  // palazzo senza scuri
  signorile: P => { cornice(P, 90, 50, 76, 156, 12); vetro(P, 90, 50, 76, 156); P.rett('pietra', 232, 72, 26, 112, 11); P.ombra(0.3, 72, 37, 112, 5); },
  // borgo: finestre più piccole, scuri a tavole, cornice sottile
  borgo0: P => conScuri(P, 98, 76, 60, 108, 0, { pietra: false, doghe: false }),
  borgo1: P => conScuri(P, 98, 76, 60, 108, 1, { pietra: false, doghe: false }),
  borgo2: P => conScuri(P, 98, 76, 60, 108, 2, { pietra: false, doghe: false }),
  semplice: P => { cornice(P, 98, 78, 60, 104, 6); vetro(P, 98, 78, 60, 104); },
  // sottotetto: finestrelle
  solaio0: P => { cornice(P, 104, 96, 48, 48, 6); vetro(P, 104, 96, 48, 48, { traverso: 0 }); },
  solaio1: P => { P.rett('pietra', 200, 102, 92, 52, 56); anta(P, 106, 96, 44, 48, false); },
  // condominio con avvolgibili
  tapp0: P => conTapparella(P, 78, 62, 100, 128, 0.12),
  tapp1: P => conTapparella(P, 78, 62, 100, 128, 0.55),
  tapp2: P => conTapparella(P, 78, 62, 100, 128, 0.95),
  larga0: P => conTapparella(P, 48, 66, 160, 118, 0.2, 3),
  larga1: P => conTapparella(P, 48, 66, 160, 118, 0.6, 3),
  larga2: P => conTapparella(P, 48, 66, 160, 118, 1, 3),
  portafinestra: P => { cornice(P, 90, 46, 76, 196, 6, false); vetro(P, 90, 46, 76, 196, { traverso: 0 }); P.rett('scuro', 215, 90, 46, 76, 34); },
  // villette
  villa0: P => conScuri(P, 90, 74, 76, 108, 0, { pietra: false }),
  villa1: P => conScuri(P, 90, 74, 76, 108, 2, { pietra: false }),
  // edifici moderni
  nastro: P => {
    P.rett('pietra', 195, 0, 62, L, 118); vetro(P, 0, 70, L, 100, { ante: 4, traverso: 0, telaio: 185 });
    P.ombra(0.25, 0, 180, L, 8); P.luce(0.18, 0, 58, L, 4);
  },
  vetrata: P => { P.rett('pietra', 170, 0, 0, L, L); vetro(P, 5, 8, 246, 190, { ante: 3, traverso: 0, telaio: 170 }); P.rett('vetro', 150, 5, 204, 246, 46); },
  pubblico: P => {
    cornice(P, 46, 40, 164, 170, 9);
    vetro(P, 46, 40, 164, 170, { ante: 3, traverso: 0.28 });
    P.rett('pietra', 232, 46, 150, 164, 3);
  },
  cieca: P => { P.colatura(20, 0, 60, 120, 0.05); P.colatura(170, 40, 40, 150, 0.05); },
  // capannoni
  pannelli: P => {
    for (let x = 0; x < L; x += 64) { P.ombra(0.16, x, 0, 3, L); P.luce(0.12, x + 3, 0, 2, L); }
    P.ombra(0.14, 0, 0, L, 3);
  },
  lucernari: P => {
    for (let x = 0; x < L; x += 64) P.ombra(0.16, x, 0, 3, L);
    P.rett('pietra', 180, 12, 44, 232, 66); vetro(P, 18, 50, 220, 54, { ante: 5, traverso: 0, telaio: 180 });
  },
  // campagna: finestrella nel muro a vista, e arco del fienile con il graticcio
  rurale: P => { P.rett('pietra', 215, 90, 76, 76, 14); vetro(P, 98, 90, 60, 86); P.rett('pietra', 222, 90, 176, 76, 11); inferriata(P, 98, 90, 60, 86); },
  fienile: P => {
    P.arco('pietra', 195, 30, 20, 196, 216);
    P.arco('vetro', 70, 46, 36, 164, 200);
    for (let y = 80; y < 230; y += 30) for (let x = 58 + (y / 30 % 2) * 18; x < 190; x += 36) P.rett('muro', 185, x, y, 22, 14);
  },

  // ---- piano terra
  vetrina: P => {
    zoccolo(P, 20);
    P.rett('pietra', 110, 24, 62, 208, 180);
    vetro(P, 32, 72, 130, 162, { ante: 1, traverso: 0.18, telaio: 110 });
    vetro(P, 176, 72, 48, 170, { ante: 1, traverso: 0.18, telaio: 110 });
    P.ombra(0.35, 24, 62, 208, 14);
    P.rett('scuro', 210, 24, 24, 208, 34); P.ombra(0.25, 24, 58, 208, 5);        // insegna senza scritte
  },
  tenda: P => {
    zoccolo(P, 20);
    cornice(P, 36, 76, 184, 164, 8, false);
    vetro(P, 36, 76, 184, 164, { ante: 3, traverso: 0.2 });
    P.figura('scuro', 225, g => { g.moveTo(24, 62); g.lineTo(232, 62); g.lineTo(246, 108); g.lineTo(10, 108); g.closePath(); });
    for (let x = 24; x < 232; x += 36) P.ombra(0.12, x, 62, 18, 46);
    P.ombra(0.4, 10, 108, 236, 16);
  },
  bottega: P => {
    zoccolo(P, 24);
    P.arco('pietra', 214, 26, 26, 204, 218);
    P.arco('scuro', 170, 40, 40, 176, 204);
    vetro(P, 52, 104, 92, 110, { ante: 2, traverso: 0 });
    vetro(P, 160, 104, 46, 132, { ante: 1, traverso: 0 });
  },
  portone: P => {
    zoccolo(P);
    P.arco('pietra', 218, 52, 22, 152, 234);
    P.arco('scuro', 130, 68, 40, 120, 216);
    P.ombra(0.45, 126, 40, 4, 216);
    for (let y = 130; y < 240; y += 52) for (const x of [78, 138]) { P.ombra(0.2, x, y, 40, 40); P.luce(0.12, x, y + 40, 40, 3); }
    P.rett('vetro', 120, 82, 60, 92, 34);
    for (let x = 90; x < 170; x += 12) P.rett('pietra', 70, x, 60, 3, 34);
  },
  porta: P => {
    zoccolo(P);
    cornice(P, 96, 80, 66, 176, 9, false);
    P.rett('scuro', 160, 96, 80, 66, 176);
    P.rett('vetro', 190, 106, 90, 46, 36);
    P.ombra(0.25, 106, 146, 46, 90);
    P.rett('pietra', 190, 96, 244, 66, 12);
  },
  inferriata: P => {
    zoccolo(P);
    cornice(P, 94, 74, 68, 112, 9);
    vetro(P, 94, 74, 68, 112);
    inferriata(P, 94, 74, 68, 112);
  },
  bugnato: P => {
    for (let y = 0, r = 0; y < L; y += 37, r++) {
      P.rett('pietra', 200, 0, y, L, 37);
      P.ombra(0.34, 0, y + 33, L, 4); P.luce(0.2, 0, y, L, 3);
      for (let x = (r % 2) * 46; x < L; x += 92) P.ombra(0.3, x, y, 4, 34);
    }
    cornice(P, 94, 68, 68, 108, 10);
    vetro(P, 94, 68, 68, 108);
    inferriata(P, 94, 68, 68, 108);
  },
  garage: P => {
    zoccolo(P, 14);
    P.rett('pietra', 180, 34, 74, 188, 182);
    P.rett('scuro', 200, 44, 84, 168, 172);
    for (let y = 100; y < L; y += 22) { P.ombra(0.3, 44, y, 168, 3); P.luce(0.12, 44, y + 3, 168, 2); }
    P.ombra(0.4, 44, 84, 168, 10);
  },
  ingresso: P => {
    zoccolo(P, 16);
    P.rett('pietra', 200, 26, 48, 204, 14); P.ombra(0.4, 36, 62, 184, 22);
    vetro(P, 54, 66, 148, 190, { ante: 3, traverso: 0, telaio: 150 });
    P.rett('pietra', 150, 54, 240, 148, 16);
  },
  carraio: P => {
    for (let x = 0; x < L; x += 64) P.ombra(0.16, x, 0, 3, L);
    P.rett('pietra', 150, 20, 26, 216, 230);
    P.rett('scuro', 190, 30, 36, 196, 220);
    for (let x = 44; x < 226; x += 14) P.ombra(0.22, x, 36, 3, 220);
  },
  basso: P => { zoccolo(P); P.colatura(0, L - 34 - 70, L, 0, 0); },
  // ferro battuto: dove il chiaroscuro è quasi zero non si disegna (vedi il materiale)
  ringhiera: P => {
    P.rett('pietra', 0, 0, 0, L, L);
    P.rett('pietra', BASE, 0, 0, L, 16);
    P.rett('pietra', BASE, 0, L - 44, L, 10);
    for (let x = 10; x < L; x += 32) P.rett('pietra', BASE, x, 0, 9, L - 30);
  },
  pieno: () => {},
};

export const STRATO = Object.fromEntries(Object.keys(DISEGNI).map((n, i) => [n, i]));
const DISEGNATI = Object.keys(DISEGNI).length;
// le grane del muro: intonaco, mattoni, pietra, clinker. Lato in metri di ognuna
export const GRANE = { intonaco: 0, mattoni: 1, pietra: 2, clinker: 3 };
export const METRI = [2.2, 1.5, 2.2, 1.3];

// chiaroscuro di una foto, riportato attorno al neutro
function grana(img, contrasto) {
  const g = tela();
  g.drawImage(img, 0, 0, L, L);
  const d = g.getImageData(0, 0, L, L).data, out = new Uint8Array(L * L);
  let media = 0;
  for (let i = 0; i < d.length; i += 4) media += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
  media /= L * L;
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, BASE + (0.3 * d[4 * i] + 0.59 * d[4 * i + 1] + 0.11 * d[4 * i + 2] - media) * contrasto));
  return out;
}

function clinker() {
  const g = tela();
  g.fillStyle = '#ddd'; g.fillRect(0, 0, L, L);
  let s = 5;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let y = 0, r = 0; y < L; y += 16, r++)
    for (let x = -(r % 2) * 24; x < L; x += 48) {
      const v = 120 + rnd() * 80 | 0;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x + 1, y + 1, 46, 13);
    }
  return g.canvas;
}

/** textures: quelle di makeTextures(), per le grane fotografiche (CC0, data/materiali.json) */
export function pila(textures) {
  const grane = [
    grana(textures.plaster.image, 0.9), grana(textures.brick.image, 0.9),
    grana(textures.stone.image, 1.1), grana(clinker(), 0.7),
  ];
  const n = DISEGNATI + grane.length, data = new Uint8Array(L * L * 4 * n);
  const riga = (y) => L - 1 - y;                       // nella pila la riga 0 sta in basso
  Object.values(DISEGNI).forEach((disegna, k) => {
    const P = pennello();
    disegna(P);
    const l = P.l.getImageData(0, 0, L, L).data, m = P.m.getImageData(0, 0, L, L).data;
    for (let y = 0; y < L; y++)
      for (let x = 0; x < L; x++) {
        const i = (y * L + x) * 4, o = (k * L * L + riga(y) * L + x) * 4;
        data[o] = l[i]; data[o + 1] = m[i]; data[o + 2] = m[i + 1]; data[o + 3] = m[i + 2];
      }
    P.l.canvas.width = P.m.canvas.width = 0;
  });
  grane.forEach((v, k) => {
    for (let i = 0; i < L * L; i++) data[((DISEGNATI + k) * L * L + i) * 4] = v[i];
  });
  const t = new THREE.DataArrayTexture(data, L, L, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  t.userData.primaGrana = DISEGNATI;
  t.userData.byte = data.length * 4 / 3;
  // caricata sulla scheda grafica, la copia nella memoria della pagina non serve più (geom.js ricarica
  // la pagina se il telefono perde la scheda grafica)
  t.onUpdate = () => { t.image.data = null; t.onUpdate = null; };
  return t;
}
