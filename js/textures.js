// Materiali fotografici (data/materiali.json, CC0) composti con finestre, porte e
// portoni disegnati qui. Se le foto mancano si usa la versione tutta disegnata.
import * as THREE from '../vendor/three.module.min.js';

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function canvas(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  return c;
}

function speckle(g, size, n, alpha, light = true) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = light && rnd() > 0.5 ? `rgba(255,255,255,${rnd() * alpha})` : `rgba(0,0,0,${rnd() * alpha})`;
    g.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}

function texture(c) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const rect = (g, color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };

// Finestra con cornice in pietra, vetro e persiane
function window_(g, x, y, w, h, shutter, open = true) {
  rect(g, 'rgba(0,0,0,.18)', x - 7, y + h + 6, w + 14, 6);
  rect(g, '#e4ded2', x - 7, y - 9, w + 14, h + 18);
  rect(g, '#cfc8ba', x - 11, y + h + 4, w + 22, 6);
  const glass = g.createLinearGradient(x, y, x + w, y + h);
  glass.addColorStop(0, '#7f97ab'); glass.addColorStop(0.45, '#34414f'); glass.addColorStop(1, '#1d242d');
  rect(g, glass, x, y, w, h);
  const deep = g.createLinearGradient(0, y, 0, y + h * 0.3);      // ombra dell'architrave: la finestra è incassata
  deep.addColorStop(0, 'rgba(0,0,0,.55)'); deep.addColorStop(1, 'rgba(0,0,0,0)');
  rect(g, deep, x, y, w, h * 0.3);
  rect(g, 'rgba(0,0,0,.35)', x, y, 6, h);
  rect(g, '#d9d4c8', x + w / 2 - 1.5, y, 3, h);
  rect(g, '#d9d4c8', x, y + h * 0.33, w, 3);
  if (!shutter) return;
  const sw = open ? w * 0.52 : w / 2;
  for (const sx of open ? [x - sw - 8, x + w + 8] : [x, x + w / 2]) {
    rect(g, shutter, sx, y - 2, sw, h + 4);
    for (let s = y + 4; s < y + h - 2; s += 7) rect(g, 'rgba(0,0,0,.28)', sx + 3, s, sw - 6, 2);
    rect(g, 'rgba(255,255,255,.12)', sx, y - 2, 2, h + 4);
  }
}

let photos = {};      // nome -> { img, metres }
let listed = 0;       // quante ne elenca data/materiali.json

async function loadMaterials() {
  try {
    const res = await fetch('data/materiali.json');
    if (!res.ok) return {};
    const list = await res.json();
    listed = list.length;
    const all = await Promise.all(list.map(async m => {
      const img = new Image();
      img.src = m.file;
      try { await img.decode(); } catch { return null; }
      return [m.nome, { img, metres: m.metri }];
    }));
    return Object.fromEntries(all.filter(Boolean));
  } catch {
    return {};
  }
}

// Schiarisce una foto e ne smorza colore e contrasto, così la tinta data dal gioco resta leggibile
function adjust(img, { mean, gain, saturation = 1, contrast = 1 }) {
  return canvas(img.width, (g, s) => {
    g.drawImage(img, 0, 0, s, s);
    const d = g.getImageData(0, 0, s, s), p = d.data, lum = i => 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2];
    let avg = 0;
    for (let i = 0; i < p.length; i += 4) avg += lum(i);
    avg /= p.length / 4;
    const to = mean ?? avg * gain;
    for (let i = 0; i < p.length; i += 4) {
      const l = lum(i);
      for (let c = 0; c < 3; c++) p[i + c] = to + ((l - avg) + (p[i + c] - l) * saturation) * contrast;
    }
    g.putImageData(d, 0, 0);
  });
}

// Texture ripetuta in scala reale: "metres" è il lato coperto da un'immagine
function metric(name, options) {
  const m = photos[name];
  if (!m) return null;
  const t = texture(options ? adjust(m.img, options) : m.img);
  t.userData.metres = m.metres;
  return t;
}

function plaster(g, s) {
  const p = photos.intonaco;
  if (p) {
    for (const x of [0, s / 2]) for (const y of [0, s / 2]) g.drawImage(p.img, x, y, s / 2, s / 2);
    return;
  }
  rect(g, '#f6f3ee', 0, 0, s, s);
  speckle(g, s, 2600, 0.07);
}

// Un modulo = una campata (circa 3,4 m) per un piano (3,1 m)
const facade = (shutter, open) => canvas(256, (g, s) => {
  plaster(g, s);
  rect(g, 'rgba(0,0,0,.10)', 0, s - 8, s, 3);
  window_(g, 92, 52, 72, 140, shutter, open);
});

// finestra ad arco con cornice chiara
const arched = () => canvas(256, (g, s) => {
  plaster(g, s);
  const frame = (x, y, w, h, color) => {
    g.fillStyle = color;
    g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + w / 2);
    g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.fill();
  };
  frame(78, 34, 100, 174, '#efe8d8');
  frame(90, 46, 76, 156, '#26303a');
  rect(g, '#d8d0c0', 126, 60, 4, 142);
  rect(g, '#d8d0c0', 90, 118, 76, 4);
  rect(g, '#cfc6b3', 70, 204, 116, 12);
});

// pietra: finestre alte tra colonnine
const stoneBay = () => canvas(256, (g, s) => {
  plaster(g, s);
  for (let y = 0; y < s; y += 32) rect(g, 'rgba(0,0,0,.12)', 0, y, s, 2);
  rect(g, '#26303a', 66, 34, 124, 190);
  rect(g, '#d9d4c8', 122, 34, 12, 190);
  for (const x of [30, 204]) {
    rect(g, '#e6e1d5', x, 30, 22, 198);
    rect(g, 'rgba(0,0,0,.25)', x + 16, 30, 6, 198);
    rect(g, '#efeade', x - 6, 18, 34, 14);
  }
  rect(g, '#d9d4c8', 0, 228, s, 14);
});

// Di notte: le finestre accese. Un'immagine copre 4×4 moduli, così non si illuminano tutte uguali.
// I rettangoli sono i vetri dei disegni qui sopra, in pixel su 256.
function lit(vetri, quante, arco = false) {
  const t = texture(canvas(512, (g, s) => {
    rect(g, '#000', 0, 0, s, s);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        if (rnd() > quante) continue;
        g.fillStyle = ['#ffffff', '#f0d8a8', '#c8a878', '#d8e4f0'][Math.floor(rnd() * 3.4)];
        for (const [x, y, w, h] of vetri) {
          const X = i * 128 + x / 2, Y = j * 128 + y / 2;
          g.beginPath();
          if (arco) { g.moveTo(X, Y + h / 2); g.lineTo(X, Y + w / 4); g.arc(X + w / 4, Y + w / 4, w / 4, Math.PI, 0); g.lineTo(X + w / 2, Y + h / 2); }
          else g.rect(X, Y, w / 2, h / 2);
          g.fill();
        }
      }
  }));
  t.repeat.set(0.25, 0.25);
  return t;
}

export async function makeTextures() {
  photos = await loadMaterials();
  const modern = canvas(256, (g, s) => {
    plaster(g, s);
    rect(g, '#d8d5cf', 40, 50, 176, 130);
    rect(g, '#2c3844', 48, 58, 160, 122);
    for (const x of [100, 152]) rect(g, '#cfd2d4', x, 58, 5, 122);
    rect(g, 'rgba(160,190,215,.35)', 48, 58, 60, 122);
    rect(g, '#bdb6aa', 48, 58, 160, 30);
    rect(g, '#d9d7d2', 0, 196, s, 14);                       // balcone
    for (let x = 8; x < s; x += 18) rect(g, '#6b6f74', x, 152, 4, 46);
    rect(g, '#6b6f74', 0, 148, s, 6);
    rect(g, 'rgba(0,0,0,.25)', 0, 210, s, 10);
  });
  const shop = canvas(256, (g, s) => {
    plaster(g, s);
    rect(g, '#c9c2b4', 0, 0, s, 20);
    rect(g, '#3b3430', 26, 70, 204, 186);
    const glass = g.createLinearGradient(0, 80, 0, 256);
    glass.addColorStop(0, '#2b3640'); glass.addColorStop(1, '#6e8394');
    rect(g, glass, 36, 80, 118, 160);
    rect(g, '#1f262d', 166, 80, 54, 176);
    rect(g, 'rgba(255,230,170,.35)', 46, 180, 90, 50);
    rect(g, '#d8d0c0', 26, 30, 204, 34);
    for (let x = 44; x < 210; x += 20) rect(g, '#6d6258', x, 40, 12, 14);   // insegna
    rect(g, '#b7b0a2', 0, 244, s, 12);
  });
  const door = canvas(256, (g, s) => {
    plaster(g, s);
    rect(g, '#d8d2c6', 30, 70, 84, 186); rect(g, '#5a3d2b', 40, 82, 64, 174);
    rect(g, 'rgba(0,0,0,.3)', 70, 82, 3, 174);
    window_(g, 156, 92, 66, 96, null);
    for (let x = 164; x < 224; x += 14) rect(g, '#33373b', x, 92, 3, 96);
    rect(g, '#aaa397', 0, 232, s, 24);
  });
  const portico = canvas(256, (g, s) => {
    plaster(g, s);
    g.fillStyle = '#2b2723';
    g.beginPath(); g.moveTo(34, s); g.lineTo(34, 120); g.arc(128, 120, 94, Math.PI, 0); g.lineTo(222, s); g.fill();
    const inner = g.createLinearGradient(0, 40, 0, s);
    inner.addColorStop(0, 'rgba(0,0,0,0)'); inner.addColorStop(1, 'rgba(180,160,130,.45)');
    g.fillStyle = inner; g.fill();
    g.strokeStyle = '#e6dfd0'; g.lineWidth = 12;
    g.beginPath(); g.arc(128, 120, 94, Math.PI, 0); g.stroke();
    for (const x of [14, 222]) { rect(g, '#e6dfd0', x, 112, 20, 144); rect(g, '#cdc5b4', x - 6, 112, 32, 12); }
    rect(g, '#4d5a66', 96, 150, 64, 106);
  });
  const work = canvas(256, (g, s) => {
    plaster(g, s);
    for (let x = 0; x < s; x += 22) rect(g, 'rgba(0,0,0,.07)', x, 0, 6, s);
    rect(g, '#46535f', 28, 50, 200, 46);
    for (let x = 28; x < 228; x += 40) rect(g, '#c4c8cb', x, 50, 4, 46);
  });
  const brick = canvas(256, (g, s) => {
    rect(g, '#d8c4ae', 0, 0, s, s);
    for (let y = 0, row = 0; y < s; y += 12, row++)
      for (let x = -(row % 2) * 16; x < s; x += 32) {
        const l = 34 + rnd() * 20;
        rect(g, `hsl(${14 + rnd() * 10},${38 + rnd() * 14}%,${l + 8}%)`, x + 1, y + 1, 30, 10);
      }
    speckle(g, s, 900, 0.18);
  });
  // Facciata rinascimentale chiara (Castello, palazzi monumentali)
  const palace = canvas(256, (g, s) => {
    plaster(g, s);
    rect(g, '#d5ccba', 0, s - 20, s, 9); rect(g, 'rgba(0,0,0,.15)', 0, s - 11, s, 4);
    rect(g, '#d9d0bd', 76, 30, 104, 14);
    window_(g, 92, 58, 72, 150, null);
  });
  const stripes = canvas(256, (g, s) => {
    for (let y = 0, i = 0; y < s; y += 32, i++) rect(g, i % 2 ? '#c98678' : '#efe4da', 0, y, s, 32);
    for (let y = 0; y < s; y += 32) rect(g, 'rgba(0,0,0,.08)', 0, y, s, 2);
    speckle(g, s, 1800, 0.08);
  });
  const stone = canvas(256, (g, s) => {
    rect(g, '#e9e4d8', 0, 0, s, s);
    for (let y = 0, row = 0; y < s; y += 42, row++) {
      rect(g, 'rgba(0,0,0,.13)', 0, y, s, 2);
      for (let x = (row % 2) * 40; x < s; x += 85) rect(g, 'rgba(0,0,0,.10)', x, y, 2, 42);
    }
    speckle(g, s, 2200, 0.09);
  });
  const tiles = canvas(256, (g, s) => {
    rect(g, '#d6d0cc', 0, 0, s, s);
    for (let x = 0; x < s; x += 21.34) {
      const grad = g.createLinearGradient(x, 0, x + 21.34, 0);
      grad.addColorStop(0, 'rgba(0,0,0,.42)'); grad.addColorStop(0.45, 'rgba(255,255,255,.25)'); grad.addColorStop(1, 'rgba(0,0,0,.3)');
      rect(g, grad, x, 0, 21.34, s);
      for (let y = rnd() * 30; y < s; y += 32) {
        rect(g, 'rgba(0,0,0,.35)', x, y, 21.34, 4);
        rect(g, `rgba(${rnd() > 0.5 ? '255,220,180' : '60,30,20'},${rnd() * 0.3})`, x, y + 4, 21.34, 28);
      }
    }
    speckle(g, s, 1500, 0.15);
  });

  // Motivi per il suolo
  const asphalt = canvas(256, (g, s) => { rect(g, '#46484c', 0, 0, s, s); speckle(g, s, 7000, 0.2); });
  const cobble = canvas(256, (g, s) => {       // cubetti di porfido
    rect(g, '#6f665f', 0, 0, s, s);
    for (let y = 0, row = 0; y < s; y += 16, row++)
      for (let x = -(row % 2) * 8; x < s; x += 16) {
        rect(g, `hsl(${8 + rnd() * 28},${8 + rnd() * 12}%,${44 + rnd() * 18}%)`, x + 1, y + 1, 14, 14);
        rect(g, 'rgba(255,255,255,.12)', x + 2, y + 2, 11, 3);
      }
  });
  const paving = canvas(256, (g, s) => {
    rect(g, '#bdb6aa', 0, 0, s, s); speckle(g, s, 2500, 0.12);
    for (let x = 0; x < s; x += 32) { rect(g, 'rgba(0,0,0,.14)', x, 0, 2, s); rect(g, 'rgba(0,0,0,.14)', 0, x, s, 2); }
  });
  const soil = canvas(256, (g, s) => { rect(g, '#a7a291', 0, 0, s, s); speckle(g, s, 5000, 0.14); });
  const grass = canvas(256, (g, s) => {
    rect(g, '#6f9446', 0, 0, s, s);
    for (let i = 0; i < 6000; i++) rect(g, `hsla(${70 + rnd() * 45},${35 + rnd() * 25}%,${25 + rnd() * 30}%,.55)`, rnd() * s, rnd() * s, 2, 4);
  });
  const gravel = canvas(256, (g, s) => { rect(g, '#bfae8c', 0, 0, s, s); speckle(g, s, 5000, 0.22); });

  // suolo: foto quando c'è, altrimenti il disegno (con il lato in metri)
  const floor = (name, drawn, metres) => photos[name] ? { img: photos[name].img, metres: photos[name].metres } : { img: drawn, metres };
  const detail = name => metric(name);

  return {
    loaded: Object.keys(photos).length,     // quante foto di materiali sono arrivate
    total: listed,
    facades: [facade('#5d7a55', true), facade('#7a5236', true), facade('#56718a', false), facade('#8b8f7a', true), modern,
      facade('#1f2023', true), facade('#8fa6bd', true), facade('#e9e6dc', true), facade('#5f9a8c', true), arched(), stoneBay()].map(texture),
    // nello stesso ordine di facades, poi negozio e portone
    night: [
      ...[0, 1, 2, 3].map(() => lit([[92, 52, 72, 140]], 0.3)), lit([[48, 88, 160, 92]], 0.3),
      ...[5, 6, 7, 8].map(() => lit([[92, 52, 72, 140]], 0.3)), lit([[90, 46, 76, 156]], 0.3, true), lit([[66, 34, 124, 190]], 0.25),
    ],
    nightShop: lit([[36, 80, 118, 160]], 0.75), nightDoor: lit([[156, 92, 66, 96]], 0.3),
    shop: texture(shop), door: texture(door), portico: texture(portico), work: texture(work),
    plaster: metric('intonaco') || texture(canvas(256, plaster)),
    lawn: metric('erba') || texture(grass),
    brick: metric('mattoni', { gain: 1.55, saturation: 0.8 }) || texture(brick), palace: texture(palace), stripes: texture(stripes),
    piazza: metric('lastre-piazza') || metric('lastre') || texture(stone),
    stone: metric('pietra', { mean: 228, saturation: 0.35, contrast: 0.55 }) || texture(stone),
    tiles: metric('coppi', { mean: 218, saturation: 0.2 }) || texture(tiles),
    ground: {
      asphalt: floor('asfalto', asphalt, 7), cobble: floor('porfido', cobble, 2.2), paving: floor('lastre', paving, 3.2),
      soil: floor(null, soil, 9), grass: floor('erba', grass, 6), gravel: floor('ghiaia', gravel, 4),
    },
    // le stesse foto a piena risoluzione, per il suolo vicino alla bici
    detail: photos.asfalto && photos.porfido && photos.lastre && photos.erba && photos.terra
      ? { asphalt: detail('asfalto'), cobble: detail('porfido'), paving: detail('lastre'), grass: detail('erba'), earth: detail('terra') }
      : null,
  };
}
