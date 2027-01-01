// Le facciate dei monumenti modellate in 3D, per la prova che non attacca foto. Le misure sono lette
// dalle foto (in punti dell'immagine), la posizione e la larghezza sono quelle della foto nei dati
// (data/facciate.json), cioè il muro vero.
import * as THREE from '../vendor/three.module.min.js';
import { rgb, lathe } from './geom.js';

const PIETRA = rgb('#dcd8cd'), CHIARA = rgb('#ebe8df'), OMBRA = rgb('#b3ada0'), VETRO = rgb('#33383d'),
  BRONZO = rgb('#4f5a50'), BUGNA = [rgb('#d6d0c0'), rgb('#c5beae')], COTTO = rgb('#b98563'), LEGNO = rgb('#4a3224'),
  ORO = rgb('#d9d2b8');

// il piano di una facciata: W x H sono le misure dell'immagine, x e y i punti su di essa
function piano(city, M, e, [W, H], verso = 1) {
  const len = Math.hypot(e.q[0] - e.p[0], e.q[1] - e.p[1]), ux = (e.q[0] - e.p[0]) / len, uz = (e.q[1] - e.p[1]) / len;
  const nx = -uz * verso, nz = ux * verso, suolo = Math.min(city.height(...e.p), city.height(...e.q));
  const P = (x, y, o) => [e.p[0] + ux * x / W * len + nx * o, suolo + e.h * (1 - y / H), e.p[1] + uz * x / W * len + nz * o];
  const sx = len / W, sy = e.h / H;
  const quad = (a, b, c, d, colore, o, mesh = M.plain) => mesh.quad(P(...a, o), P(...b, o), P(...c, o), P(...d, o), colore);
  const rett = (x0, y0, x1, y1, colore, o, mesh) => quad([x0, y1], [x1, y1], [x1, y0], [x0, y0], colore, o, mesh);
  // un rilievo: la faccia davanti e i quattro fianchi
  const rilievo = (x0, y0, x1, y1, colore, o, da = 0, mesh) => {
    rett(x0, y0, x1, y1, colore, o, mesh);
    for (const [a, b] of [[[x0, y0], [x1, y0]], [[x1, y0], [x1, y1]], [[x1, y1], [x0, y1]], [[x0, y1], [x0, y0]]])
      M.plain.quad(P(...a, da), P(...b, da), P(...b, o), P(...a, o), colore.clone().multiplyScalar(0.8));
  };
  const tri = (a, b, c, colore, o) => M.plain.tri(P(...a, o), P(...b, o), P(...c, o), colore);
  // finestra o porta ad arco tondo: cx, imposta, mezza larghezza, piede
  const arco = (cx, imposta, r, piede, colore, o) => {
    rett(cx - r, imposta, cx + r, piede, colore, o);
    for (let k = 0; k < 10; k++) {
      const t = k / 10 * Math.PI, u = (k + 1) / 10 * Math.PI;
      tri([cx, imposta], [cx - Math.cos(t) * r, imposta - Math.sin(t) * r * sx / sy], [cx - Math.cos(u) * r, imposta - Math.sin(u) * r * sx / sy], colore, o);
    }
  };
  const tondo = (cx, cy, r, colore, o) => {
    for (let k = 0; k < 20; k++) {
      const t = k / 20 * Math.PI * 2, u = (k + 1) / 20 * Math.PI * 2;
      tri([cx, cy], [cx + Math.cos(t) * r, cy + Math.sin(t) * r * sx / sy], [cx + Math.cos(u) * r, cy + Math.sin(u) * r * sx / sy], colore, o);
    }
  };
  const statua = (x, y0, y1, o) => {
    const [px, py, pz] = P(x, y0, o), h = e.h * (y0 - y1) / H;
    lathe(M.plain, px, pz, py, [[h * 0.17, 0], [h * 0.13, h * 0.3], [h * 0.1, h * 0.6], [h * 0.14, h * 0.72], [h * 0.05, h * 0.8], [h * 0.09, h * 0.9], [0.01, h]], CHIARA, 8);
  };
  return { rett, rilievo, quad, tri, arco, tondo, statua, P };
}

// Chiesa di San Giacomo: due ordini di pilastri, finestre e portali, il frontone con l'orologio a
// sinistra e la balaustra con le statue a destra
export function sanGiacomoFronte(city, M, e) {
  const F = piano(city, M, e, [700, 496]);
  F.rett(0, 150, 700, 496, PIETRA, 0.08);
  F.rett(110, 15, 270, 150, PIETRA, 0.08);
  F.tri([10, 150], [110, 65], [110, 150], PIETRA, 0.08);
  F.tri([370, 150], [270, 65], [270, 150], PIETRA, 0.08);
  F.rilievo(105, 12, 275, 24, CHIARA, 0.4);
  F.tondo(188, 85, 40, CHIARA, 0.14);
  F.tondo(188, 85, 33, BRONZO, 0.18);
  F.rett(186, 58, 190, 86, ORO, 0.21);
  F.rett(188, 83, 210, 88, ORO, 0.21);
  F.rilievo(385, 106, 700, 115, CHIARA, 0.35);
  for (let x = 392; x < 696; x += 10) F.rilievo(x, 115, x + 5, 140, CHIARA, 0.22);
  F.rilievo(385, 140, 700, 150, CHIARA, 0.3);
  for (const x of [400, 488, 590, 682]) F.statua(x, 106, 38, 0.2);
  for (const [y0, y1] of [[150, 163], [330, 347]]) F.rilievo(0, y0, 700, y1, CHIARA, 0.38);
  for (const x of [3, 118, 238, 346, 370, 490, 580, 686]) {
    F.rilievo(x, 163, x + 13, 330, CHIARA, 0.22);
    F.rilievo(x, 347, x + 13, 496, CHIARA, 0.22);
  }
  const timpano = (cx, y, w) => { F.rilievo(cx - w, y, cx + w, y + 6, CHIARA, 0.25); F.tri([cx - w, y], [cx + w, y], [cx, y - 24], OMBRA, 0.2); };
  for (const x of [80, 303, 450, 643]) { F.arco(x, 262, 23, 318, CHIARA, 0.12); F.arco(x, 262, 17, 315, VETRO, 0.16); timpano(x, 226, 32); }
  F.arco(193, 225, 16, 262, OMBRA, 0.12);
  F.statua(193, 262, 215, 0.2);
  F.rilievo(130, 292, 258, 302, CHIARA, 0.9);
  F.rilievo(130, 262, 258, 268, CHIARA, 0.9, 0.75);
  for (let x = 133; x < 256; x += 11) F.rilievo(x, 268, x + 5, 292, CHIARA, 0.85, 0.75);
  F.arco(548, 240, 24, 296, OMBRA, 0.12);
  F.statua(548, 292, 222, 0.28);
  timpano(548, 212, 40);
  for (const x of [195, 555]) { F.rilievo(x - 40, 385, x + 40, 496, CHIARA, 0.2); F.rett(x - 32, 394, x + 32, 496, BRONZO, 0.24); timpano(x, 382, 45); }
  for (const x of [80, 307, 455, 657]) { F.rett(x - 24, 408, x + 24, 482, CHIARA, 0.13); F.rett(x - 18, 415, x + 18, 476, VETRO, 0.17); timpano(x, 400, 28); }
}

// Arco Bollani: pilastri a bugne, ghiera a conci, fregio, cornice e il leone; si vede dai due lati
export function bollaniFronte(city, M, e) {
  for (const verso of [1, -1]) {
    const F = piano(city, M, e, [503, 700], verso);
    for (const [x0, x1] of [[25, 140], [362, 478]])
      for (let y = 245, k = 0; y < 695; y += 45, k++) {
        const rientro = k % 2 ? 12 : 0;
        F.rilievo(x0 + (x0 < 200 ? 0 : rientro), y + 3, x1 - (x0 < 200 ? rientro : 0), Math.min(700, y + 43), BUGNA[k % 2], 0.55, 0.4);
      }
    const cx = 251, cy = 425, dentro = 111, fuori = 180;
    for (let k = 0; k < 9; k++) {
      const t = (k + 0.04) / 9 * Math.PI, u = (k + 0.96) / 9 * Math.PI;
      const Q = (a, r) => [cx - Math.cos(a) * r, cy - Math.sin(a) * r];
      F.quad(Q(t, dentro), Q(u, dentro), Q(u, fuori), Q(t, fuori), BUGNA[k % 2], 0.5);
    }
    F.tondo(251, 275, 24, CHIARA, 0.6);
    F.rilievo(20, 178, 483, 245, PIETRA, 0.5, 0.4);
    for (let x = 45; x < 470; x += 62) { F.rett(x, 190, x + 6, 232, OMBRA, 0.53); F.tondo(x + 32, 211, 13, OMBRA, 0.53); }
    F.rilievo(12, 112, 491, 140, CHIARA, 0.85, 0.4);
    F.rilievo(30, 140, 475, 178, PIETRA, 0.55, 0.4);
  }
  // il leone di San Marco, in cima
  const F = piano(city, M, e, [503, 700]);
  F.rilievo(160, 88, 340, 112, PIETRA, 0.35, -0.35);
  F.rilievo(185, 45, 300, 88, CHIARA, 0.2, -0.2);
  F.rilievo(270, 15, 330, 70, CHIARA, 0.25, -0.25);
  F.rilievo(160, 25, 230, 52, OMBRA, 0.05, -0.05);
}

// Duomo: facciata a salienti in mattoni, rosone, archetti, tre portali con il protiro al centro
export function duomoFronte(city, M, e) {
  const F = piano(city, M, e, [700, 392]), d = 0.1;
  const giallo = rgb('#d5b98a');
  F.rett(0, 245, 95, 392, giallo, d, M.brick);
  F.rett(605, 245, 700, 392, giallo, d, M.brick);
  F.tri([0, 247], [95, 213], [95, 247], giallo, d);
  F.tri([700, 247], [605, 213], [605, 247], giallo, d);
  F.rett(95, 180, 605, 392, COTTO, d + 0.02, M.brick);
  F.quad([95, 180], [255, 105], [445, 105], [605, 180], COTTO, d + 0.02, M.brick);
  F.rett(255, 30, 445, 106, COTTO, d + 0.03, M.brick);
  F.tri([255, 31], [445, 31], [350, 2], COTTO, d + 0.03);
  const ghiera = (a, b, n) => {                       // cornice inclinata con gli archetti sotto
    F.quad([a[0], a[1] + 9], [b[0], b[1] + 9], b, a, CHIARA, 0.34);
    for (let k = 0; k < n; k++) {
      const x = a[0] + (b[0] - a[0]) * (k + 0.5) / n, y = a[1] + (b[1] - a[1]) * (k + 0.5) / n;
      F.arco(x, y + 17, 5, y + 22, CHIARA, 0.22);
      F.arco(x, y + 18, 3, y + 23, COTTO, 0.25);
    }
  };
  ghiera([255, 30], [350, 2], 7); ghiera([350, 2], [445, 30], 7);
  ghiera([95, 178], [230, 112], 11); ghiera([470, 112], [605, 178], 11);
  ghiera([0, 245], [95, 212], 7); ghiera([605, 212], [700, 245], 7);
  F.rilievo(298, 42, 402, 130, PIETRA, 0.28);
  F.tondo(350, 86, 36, OMBRA, 0.31);
  F.tondo(350, 86, 22, VETRO, 0.34);
  for (let k = 0; k < 4; k++) {
    const t = k / 4 * Math.PI, c = Math.cos(t) * 22, s = Math.sin(t) * 22;
    F.quad([350 - c, 86 - s - 1], [350 + c, 86 + s - 1], [350 + c, 86 + s + 1], [350 - c, 86 - s + 1], PIETRA, 0.37);
  }
  for (const x of [165, 535]) { F.tondo(x, 150, 24, CHIARA, 0.26); F.tondo(x, 150, 18, COTTO, 0.29); F.tondo(x, 150, 11, VETRO, 0.32); }
  F.rilievo(195, 122, 505, 130, CHIARA, 0.3);
  F.rilievo(195, 172, 505, 178, CHIARA, 0.3);
  for (let x = 204; x < 500; x += 21) { F.arco(x, 142, 8, 172, CHIARA, 0.2); F.arco(x, 143, 5, 172, COTTO, 0.23); }
  for (const x of [163, 537]) { F.arco(x, 205, 13, 270, CHIARA, 0.22); F.arco(x, 207, 8, 266, VETRO, 0.26); F.rett(x - 1.5, 202, x + 1.5, 266, CHIARA, 0.29); }
  for (const x of [163, 537]) { F.arco(x, 358, 28, 392, PIETRA, 0.25); F.arco(x, 360, 20, 392, CHIARA, 0.29); F.rett(x - 13, 362, x + 13, 392, LEGNO, 0.33); }
  // il protiro: arco acuto, cuspide e portale strombato
  F.rilievo(295, 262, 315, 392, PIETRA, 1.1);
  F.rilievo(385, 262, 405, 392, PIETRA, 1.1);
  F.tri([295, 262], [405, 262], [350, 222], PIETRA, 1.1);
  F.rilievo(315, 250, 385, 262, PIETRA, 1.0);
  F.arco(350, 320, 35, 392, OMBRA, 0.3);
  F.arco(350, 325, 27, 392, CHIARA, 0.34);
  F.arco(350, 330, 20, 392, OMBRA, 0.38);
  F.rett(333, 345, 367, 392, LEGNO, 0.42);
  F.tri([305, 262], [395, 262], [350, 200], CHIARA, 0.4);
  for (const x of [52, 88, 612, 648]) { F.arco(x, 333, 8, 372, CHIARA, 0.2); F.arco(x, 334, 5, 370, VETRO, 0.24); }
  for (const x of [54, 646]) F.tondo(x, 268, 10, VETRO, 0.2);
}

// Un piano terra arretrato rispetto alla sagoma (data/prova-portici.json): colonne sul filo della
// carreggiata, dietro il portico e le vetrine; sopra, il soffitto e i piani come li danno i dati.
// Quello che si disegna è anche quello che ferma (js/prova-solidi.js)
export function porticoArretrato(city, M, b, dati) {
  const [[ax, az], [bx, bz]] = dati.asse, l = Math.hypot(bx - ax, bz - az);
  let nx = -(bz - az) / l, nz = (bx - ax) / l;
  if ((dati.lato[0] - ax) * nx + (dati.lato[1] - az) * nz < 0) { nx = -nx; nz = -nz; }
  const quanto = (p, d) => (p[0] - ax) * nx + (p[1] - az) * nz - d;
  const ring = Array.from({ length: b.rings[0].length / 2 }, (_, i) => [b.rings[0][2 * i], b.rings[0][2 * i + 1]]);
  const taglio = d => ring.flatMap((p, i) => {
    const q = ring[(i + 1) % ring.length], u = quanto(p, d), v = quanto(q, d), out = u >= 0 ? [p] : [];
    if (u >= 0 !== v >= 0) out.push([p[0] + (q[0] - p[0]) * u / (u - v), p[1] + (q[1] - p[1]) * u / (u - v)]);
    return out;
  });
  const suoli = ring.map(p => city.height(...p)), sopra = b.soffitto;
  const filo = dati.carreggiata / 2, fondo = taglio(filo + dati.portico);
  fondo.forEach((p, i) => {
    const q = fondo[(i + 1) % fondo.length], P = new THREE.Vector2(...p), Q = new THREE.Vector2(...q), n = Math.max(1, Math.round(P.distanceTo(Q) / 3.2));
    M.shop.wall(P, Q, Math.min(city.height(...p), city.height(...q)) - 0.3, sopra, rgb('#d8d0c4'), 0, n, 0, 1);
  });
  for (const t of THREE.ShapeUtils.triangulateShape(ring.map(p => new THREE.Vector2(...p)), []))
    M.plain.tri(...t.map(i => [ring[i][0], sopra, ring[i][1]]), OMBRA);
  // le colonne: lungo il taglio della carreggiata, dentro la sagoma
  const davanti = taglio(filo + 0.3);
  davanti.forEach((p, i) => {
    const q = davanti[(i + 1) % davanti.length];
    if (Math.abs(quanto(p, filo + 0.3)) > 0.01 || Math.abs(quanto(q, filo + 0.3)) > 0.01) return;
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(len / 3.2));
    for (let k = 0; k <= n; k++) {
      const x = p[0] + (q[0] - p[0]) * k / n, z = p[1] + (q[1] - p[1]) * k / n, y = city.height(x, z) - 0.2;
      lathe(M.stone, x, z, y, [[0.34, 0], [0.34, 0.3], [0.24, 0.45], [0.22, sopra - y - 0.35], [0.36, sopra - y - 0.15], [0.36, sopra - y]], CHIARA, 10);
    }
    M.plain.wall(new THREE.Vector2(...p), new THREE.Vector2(...q), sopra - 0.25, sopra, CHIARA);
  });
  return Math.min(...suoli);
}
