// Spazio35, via Caterina Percoto 6: il palazzo d'angolo con via Nievo (edificio 14894), l'ingresso,
// la vetrofania e l'insegnina col marchio. Forme dalle foto, marchio ridisegnato. Niente ritagli di foto.
import * as THREE from '../vendor/three.module.min.js';
import { Mesh, box, rgb, inset, oriented } from './geom.js';
import { luci } from './meteo.js';

const PALAZZO = 14894, BASSO = 4.8, PIANO = 4.4, CAMPATA = 4.36, PX = 32;       // metri; punti per metro
const GIALLO = '#e9d08f', BIANCO = '#ece9df', PIETRA = '#bdbcb6', SCURI = '#3f9a8c', LEGNO = '#6a3f28';
// su via Percoto, contando le campate dall'angolo: cosa c'è al piano terra e sopra
const SOTTO = ['serranda', 'serranda', 'ingresso', 'vetrina', 'vetrina', 'portone'];
const SOPRA = ['una', 'una', 'una', 'due', 'due', 'balcone'];

function tela(w, h, disegna) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  disegna(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// il marchio: scritta geometrica nera e la griglia di cerchi e quadrati colorati
function marchio(g, x, y, alto) {
  const p = alto / 3, punto = (i, j, colore, forma) => {
    const cx = x + i * p + p / 2, cy = y + j * p + p / 2, r = p * 0.29;
    g.fillStyle = colore;
    if (!forma) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); return; }
    g.save(); g.translate(cx, cy); if (forma > 1) g.rotate(0.32); g.fillRect(-r, -r, 2 * r, 2 * r); g.restore();
  };
  for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) punto(i, j, '#96c0e6');
  punto(2, 0, '#b279ae', 2); punto(2, 1, '#d65842'); punto(2, 2, '#f1c143', 1);
  g.fillStyle = '#0c0c0c'; g.font = `500 ${alto * 0.62}px Futura, "Century Gothic", "Trebuchet MS", sans-serif`;
  g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillText('Spazio35', x + alto * 1.18, y + alto * 0.54, alto * 3);
}

const tondo = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, [r, r, 0, 0]) : g.rect(x, y, w, h); g.fill(); };

// una facciata intera disegnata: larga l metri, alta a metri
function facciata(l, a, campate) {
  return tela(Math.round(l * PX), Math.round(a * PX), g => {
    const Y = m => (a - m) * PX;                                      // metri da terra
    const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x * PX, Y(y + h), w * PX, h * PX); };
    R(0, 0, l, a, GIALLO);
    for (let y = 0.45; y < a - 0.8; y += 0.45) R(0, y, l, 0.045, 'rgba(120,84,20,0.28)');        // fasce a intonaco
    for (let k = 0; k < campate.length; k++) {
      const [sotto, sopra] = campate[k], x = k * l / campate.length, w = l / campate.length, m = x + w / 2;
      // piano terra: cornice bianca ad angoli tondi e serramento
      const larga = sotto === 'portone' ? 1.5 : sotto === 'finestra' ? 1.3 : 3, alta = sotto === 'finestra' ? 2.4 : 3.75, da = sotto === 'finestra' ? 1.1 : 0;
      g.fillStyle = BIANCO; tondo(g, (m - larga / 2 - 0.22) * PX, Y(da + alta + 0.22), (larga + 0.44) * PX, (alta + 0.22) * PX, 0.45 * PX);
      g.fillStyle = sotto === 'serranda' ? '#a7a9a8' : sotto === 'finestra' ? '#35404a' : LEGNO;
      tondo(g, (m - larga / 2) * PX, Y(da + alta), larga * PX, alta * PX, 0.3 * PX);
      if (sotto === 'serranda') for (let y = 0.2; y < alta - 0.2; y += 0.16) R(m - larga / 2, y, larga, 0.035, '#80837f');
      if (sotto === 'vetrina' || sotto === 'ingresso') {
        const n = sotto === 'ingresso' ? 2 : 4, lw = (larga - 0.3) / n;
        for (let i = 0; i < n; i++) {
          R(m - larga / 2 + 0.15 + i * lw + 0.07, 0.85, lw - 0.14, 1.95, '#a9bcc4');
          R(m - larga / 2 + 0.15 + i * lw + 0.07, 2.98, lw - 0.14, 0.58, '#93a8b3');
          R(m - larga / 2 + 0.15 + i * lw + 0.12, 0.18, lw - 0.24, 0.5, '#523020');
        }
      }
      if (sotto === 'finestra') { R(m - 0.03, da, 0.06, alta, BIANCO); R(m - 0.85, da - 0.2, 1.7, 0.14, BIANCO); }
      // lesena bugnata fra le campate
      for (const [px, pw] of k ? [[x - 0.45, 0.9]] : [[0, 0.45]]) {
        R(px, 0, pw, BASSO - 0.55, PIETRA);
        for (let y = 0.9; y < BASSO - 0.8; y += 0.5) R(px, y, pw, 0.05, '#8f8e88');
        R(px - 0.06, BASSO - 0.75, pw + 0.12, 0.22, BIANCO);
      }
      // piani alti
      for (let piano = 0; piano < 3; piano++) {
        const base = BASSO + piano * PIANO + 1.05;
        if (base + 2.6 > a - 0.9) break;
        const fin = sopra === 'due' ? [m - 0.78, m + 0.78] : [m];
        for (const f of fin) {
          const bal = sopra === 'balcone' && piano < 2, giu = bal ? base - 0.95 : base, h = base + 2.45 - giu;
          R(f - 0.72, giu - 0.1, 1.44, h + 0.32, BIANCO);
          R(f - 0.95, base + 2.75, 1.9, 0.18, BIANCO);                       // cappello
          R(f - 0.55, giu, 1.1, h, SCURI);
          R(f - 0.025, giu, 0.05, h, '#2b6b61');
          for (let y = giu + 0.12; y < giu + h - 0.08; y += 0.13) R(f - 0.48, y, 0.96, 0.035, '#2f7a6f');
          if ((k + piano) % 4 === 1) { R(f - 0.3, giu, 0.6, h, '#33404c'); R(f - 0.02, giu, 0.04, h, BIANCO); }    // uno scuro aperto
          if (!bal) { R(f - 0.82, base - 0.28, 1.64, 0.18, BIANCO); if (!piano) R(f - 0.68, BASSO + 0.25, 1.36, 0.55, BIANCO); }
        }
      }
    }
    R(0, 0, l, 0.55, '#8d8c87');                                            // zoccolo
    R(0, BASSO - 0.5, l, 0.5, BIANCO); R(0, BASSO - 0.55, l, 0.07, '#a9a69c');
    R(0, BASSO + 1.0, l, 0.14, BIANCO);
    R(0, a - 0.75, l, 0.75, BIANCO); R(0, a - 0.8, l, 0.07, '#a9a69c');
  });
}

export function spazio35(city, scene) {
  const b = city.buildings[PALAZZO], pts = oriented(b.rings[0], false), n = pts.length;
  const area = THREE.ShapeUtils.area(pts);
  const Y0 = Math.min(...pts.map(p => city.height(p.x, p.y))), H = b.h - 0.6, cima = Y0 + H;
  const muri = new Mesh(), solidi = new Mesh(), tetto = new Mesh();
  const strada = [225.7, 640.3], angolo = [246, 698];              // il lato su via Percoto, da nord all'angolo
  let fronte = null;
  for (let i = 0; i < n; i++) {
    let p = pts[i], q = pts[(i + 1) % n];
    const l = p.distanceTo(q);
    if (l < 0.05) continue;
    const s = area > 0 ? 1 : -1, nx = s * (q.y - p.y) / l, nz = -s * (q.x - p.x) / l;       // verso fuori
    if ((q.x - p.x) * nz - (q.y - p.y) * nx < 0) [p, q] = [q, p];                          // da sinistra a destra
    const percoto = Math.hypot(p.x - strada[0], p.y - strada[1]) < 2 && Math.hypot(q.x - angolo[0], q.y - angolo[1]) < 2;
    const nc = Math.max(1, Math.round(l / CAMPATA));
    const campate = Array.from({ length: nc }, (_, k) => {
      const d = nc - 1 - k;                                                             // campate dall'angolo
      if (l < 2.5) return ['niente', 'niente'];
      if (percoto) return [SOTTO[d] || ['vetrina', 'serranda', 'finestra'][d % 3], SOPRA[d] || ['due', 'una', 'due', 'balcone'][d % 4]];
      return [['serranda', 'finestra'][k % 2], k % 2 ? 'una' : 'due'];
    });
    const tex = l < 2.5 ? null : facciata(l, H, campate);
    const m = new Mesh();
    m.quad([p.x, Y0 - 0.6, p.y], [q.x, Y0 - 0.6, q.y], [q.x, cima, q.y], [p.x, cima, p.y], rgb(tex ? '#ffffff' : GIALLO), [0, -0.6 / H, 1, -0.6 / H, 1, 1, 0, 1]);
    scene.add(m.build(new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, side: THREE.DoubleSide, emissive: tex ? '#3a352a' : '#000000', emissiveMap: tex })));
    // marciapiano e cornicione in rilievo
    const t = [(q.x - p.x) / l, (q.y - p.y) / l], giro = Math.atan2(t[1], t[0]);
    const P = (s, y, o) => [p.x + t[0] * s + nx * o, y, p.y + t[1] * s + nz * o];
    for (const [y, h, o, c] of [[Y0 + BASSO - 0.32, 0.24, 0.16, BIANCO], [cima - 0.3, 0.45, 0.45, BIANCO]])
      box(solidi, ...P(l / 2, y, o / 2), l, h, o + 0.05, rgb(c), giro);
    if (percoto) fronte = { l, nc, P, giro, campate };
  }
  // tetto a padiglione in coppi
  const dentro = inset(pts, 3.2) || inset(pts, 1.4) || pts;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tetto.quad([pts[i].x, cima + 0.1, pts[i].y], [pts[j].x, cima + 0.1, pts[j].y], [dentro[j].x, cima + 1.9, dentro[j].y], [dentro[i].x, cima + 1.9, dentro[i].y], rgb(i % 2 ? '#a9553a' : '#b25c3e'));
  }
  for (const f of THREE.ShapeUtils.triangulateShape(dentro, [])) tetto.top(...f.map(k => [dentro[k].x, cima + 1.9, dentro[k].y]), rgb('#9f5138'));

  if (fronte) {
    const { l, nc, P, giro, campate } = fronte, w = l / nc, centro = d => l - (d + 0.5) * w;      // d = campata dall'angolo
    // balconcini con balaustra
    campate.forEach(([, sopra], k) => {
      if (sopra !== 'balcone') return;
      for (let piano = 0; piano < 2; piano++) {
        const y = Y0 + BASSO + piano * PIANO, x = (k + 0.5) * w;
        box(solidi, ...P(x, y - 0.05, 0.45), 2.4, 0.2, 0.9, rgb(BIANCO), giro);
        box(solidi, ...P(x, y + 1.05, 0.82), 2.4, 0.14, 0.18, rgb(BIANCO), giro);
        for (let i = 0; i <= 10; i++) box(solidi, ...P(x - 1.1 + i * 0.22, y + 0.15, 0.82), 0.09, 0.9, 0.09, rgb(BIANCO), giro);
        for (const dx of [-0.8, 0.8]) box(solidi, ...P(x + dx, y - 0.55, 0.2), 0.2, 0.5, 0.4, rgb(BIANCO), giro);
      }
    });
    // pluviale accanto all'ingresso
    box(solidi, ...P(l - 3 * w, Y0, 0.14), 0.13, H - 0.4, 0.13, rgb('#77797a'), giro);
    // vetri illuminati di sera: l'ingresso e le due vetrine
    const vetro = tela(64, 128, g => { g.fillStyle = '#8fa9b5'; g.fillRect(0, 0, 64, 128); g.fillStyle = '#c4d4da'; g.fillRect(8, 0, 12, 128); g.fillStyle = LEGNO; g.fillRect(29, 0, 6, 128); });
    const luce = new THREE.MeshLambertMaterial({ map: vetro, emissive: '#000000', emissiveMap: vetro, side: THREE.DoubleSide });
    luci.finestre.push(luce);
    const piatto = (mat, x, y, o, lw, lh) => {
      const m = new Mesh();
      m.quad(P(x - lw / 2, y, o), P(x + lw / 2, y, o), P(x + lw / 2, y + lh, o), P(x - lw / 2, y + lh, o), rgb('#ffffff'));
      scene.add(m.build(mat));
    };
    for (const [d, ante] of [[2, 2], [3, 4], [4, 4]]) {
      const lw = 2.7 / ante;
      for (let i = 0; i < ante; i++) piatto(luce, centro(d) - 1.35 + (i + 0.5) * lw, Y0 + 0.85, 0.05, lw - 0.16, 1.93);
    }
    // vetrofania sulla porta e insegnina sulla lesena accanto
    const targa = (tex, x, y, lw, lh) => piatto(new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, side: THREE.DoubleSide, emissive: '#555555', emissiveMap: tex }), x, y, 0.09, lw, lh);
    const bianca = tela(512, 160, g => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 160); marchio(g, 26, 26, 108); });
    targa(bianca, centro(2) - 0.66, Y0 + 1.45, 1.15, 0.36);
    targa(bianca, l - 2 * w, Y0 + 2.1, 0.88, 0.5 * 0.56);
    city.spazio35 = P(centro(2), Y0, 0);
  }
  scene.add(solidi.build(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#26241f' })));
  scene.add(tetto.build(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
}
