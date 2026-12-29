// Controllo della geometria del mondo: funzioni senza dipendenze, usate dal gioco (anelli delle
// case in js/carreggiate.js, vista di prova ?prova=mondo) e dai test (tools/controlla_mondo.mjs).
// Gli anelli sono elenchi piatti [x0, z0, x1, z1, ...] in metri, chiusi senza ripetere il primo.

export const DOPPIO = 0.05;       // due vertici più vicini di così sono lo stesso punto
export const SOTTILE = 0.3;       // un'ala o una gola più stretta di così è un muro senza spessore

export function areaAnello(r) {
  let s = 0;
  for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; s += r[i] * r[j + 1] - r[j] * r[i + 1]; }
  return s / 2;
}

const verso = (ax, az, bx, bz, cx, cz) => { const v = (bx - ax) * (cz - az) - (bz - az) * (cx - ax); return v > 1e-6 ? 1 : v < -1e-6 ? -1 : 0; };

function distanza(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0;
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

// Difetti di un anello: quanti per tipo, e il primo punto di ognuno
export function difettiAnello(r) {
  const out = { pochi: 0, areaNulla: 0, doppi: 0, incroci: 0, sottili: 0 }, dove = {};
  const segna = (tipo, x, z) => { out[tipo]++; dove[tipo] ||= [x, z]; };
  const n = r.length;
  if (n < 6) { segna('pochi', r[0] ?? 0, r[1] ?? 0); return { ...out, dove }; }
  if (Math.abs(areaAnello(r)) < 1) segna('areaNulla', r[0], r[1]);
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    if (Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]) < DOPPIO) segna('doppi', r[i], r[i + 1]);
  }
  if (n > 1200) return { ...out, dove };                 // contorni enormi: troppo costosi, non capita
  for (let i = 0; i < n; i += 2) {
    const i2 = (i + 2) % n, ax = r[i], az = r[i + 1], bx = r[i2], bz = r[i2 + 1];
    for (let j = i + 4; j < n; j += 2) {
      const j2 = (j + 2) % n;
      if (j2 === i) continue;
      const cx = r[j], cz = r[j + 1], dx = r[j2], dz = r[j2 + 1];
      if (verso(ax, az, bx, bz, cx, cz) * verso(ax, az, bx, bz, dx, dz) < 0 && verso(cx, cz, dx, dz, ax, az) * verso(cx, cz, dx, dz, bx, bz) < 0) segna('incroci', cx, cz);
    }
    // un vertice quasi appoggiato a un lato che non è suo (né dei due vicini)
    for (let k = 0; k < n; k += 2) {
      if (k === i || k === i2 || k === (i + n - 2) % n || k === (i2 + 2) % n) continue;
      if (distanza(r[k], r[k + 1], ax, az, bx, bz) < SOTTILE) segna('sottili', r[k], r[k + 1]);
    }
  }
  return { ...out, dove };
}

// Vero se "dopo" ha più difetti di "prima": lo spostamento ha rovinato la sagoma
export function peggiorato(prima, dopo) {
  const a = difettiAnello(prima), b = difettiAnello(dopo);
  return ['areaNulla', 'doppi', 'incroci', 'sottili'].some(t => b[t] > a[t]);
}

// Riporta verso l'originale un anello che lo spostamento ha rovinato: tutto, metà, un quarto, niente
export function riparaAnello(originale, spostato) {
  if (originale.every((v, i) => v === spostato[i]) || !peggiorato(originale, spostato)) return false;
  for (const f of [0.5, 0.25, 0]) {
    const prova = originale.map((v, i) => v + (spostato[i] - v) * f);
    if (!f || !peggiorato(originale, prova)) { spostato.set(prova); return true; }
  }
}

// Di quanto il terreno scende sotto la linea dritta fra i due piedi di un muro (0 se non scende)
export function affondo(height, ax, az, bx, bz) {
  const len = Math.hypot(bx - ax, bz - az);
  if (len < 2) return 0;
  const ya = height(ax, az), yb = height(bx, bz), n = Math.ceil(len);
  let out = 0;
  for (let k = 1; k < n; k++) {
    const t = k / n;
    out = Math.max(out, ya + (yb - ya) * t - height(ax + (bx - ax) * t, az + (bz - az) * t));
  }
  return out;
}
