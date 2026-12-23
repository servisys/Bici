// Il confine di Stato (e quello col Veneto), da data/confini.json: OpenStreetMap,
// vedi tools/build_confini.py. Si attraversa liberamente: è solo disegnato.
import * as THREE from '../vendor/three.module.min.js';

export const loadConfini = () => fetch('data/confini.json').then(r => r.ok ? r.json() : null).catch(() => null);

export const inMetri = (linea, lon0, lat0) => {
  const k = 111320 * Math.cos(lat0 * Math.PI / 180), out = [];
  for (let i = 0; i < linea.length; i += 2) out.push([(linea[i] - lon0) * k, (lat0 - linea[i + 1]) * 111132]);
  return out;
};

// tratto su una mappa 2D: fondo bianco e tratteggio rosso
export function tratteggia(g, punti, spessore, colore = '#c0282d') {
  g.lineCap = 'butt';
  g.lineJoin = 'round';
  g.beginPath();
  punti.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
  g.strokeStyle = '#fff'; g.lineWidth = spessore; g.setLineDash([]); g.stroke();
  g.strokeStyle = colore; g.lineWidth = spessore * 0.6; g.setLineDash([spessore * 2.2, spessore]); g.stroke();
  g.setLineDash([]);
  g.lineCap = 'round';
}

// gli Stati oltre confine: l'Italia sta a ovest della Slovenia e a sud dell'Austria
const STATI = {
  si: { cartello: 'SLOVENIJA', sotto: 'Slovenia', avviso: 'Sei in Slovenia · Slovenija', asse: 1 },
  at: { cartello: 'ÖSTERREICH', sotto: 'Austria', avviso: 'Sei in Austria · Österreich', asse: 0 },
};

function cartello(testo, sotto) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 320; c.height = 220;
  g.fillStyle = '#1f4fa0'; g.fillRect(0, 0, 320, 220);
  g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(10, 10, 300, 200);
  g.fillStyle = '#ffd617';                                   // le dodici stelle
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2, x = 160 + Math.cos(a) * 62, y = 96 + Math.sin(a) * 62;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 4 : 10, b = i / 10 * Math.PI * 2 - Math.PI / 2;
      g.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r);
    }
    g.fill();
  }
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${testo.length > 7 ? 38 : 46}px system-ui`;
  g.fillText(testo, 160, 96);
  g.font = 'bold 26px system-ui';
  g.fillText(sotto, 160, 188);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map });
}

function incrocio(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
  if (!den) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + r[0] * t, a[1] + r[1] * t] : null;
}

// Per una città di confine (con la Slovenia o con l'Austria): linea a terra, cartelli dove le
// strade la attraversano, e da che parte si è.
export async function confineCitta(city, scene, luogo) {
  const C = await loadConfini();
  if (!C) return null;
  const T = city.terrain, x1 = T.x0 + (T.nx - 1) * T.cell, z1 = T.z0 + (T.nz - 1) * T.cell;
  const stato = STATI[luogo.confine], asse = stato.asse;
  const tutta = inMetri(C[luogo.confine][0], luogo.lon, luogo.lat);
  if (tutta[0][asse] > tutta.at(-1)[asse]) tutta.reverse();
  // il pezzo attorno alla città, chiuso lontano dalla parte italiana: dentro è Italia
  const vicini = tutta.map((p, i) => p[1] > T.z0 - 3000 && p[1] < z1 + 3000 && p[0] > T.x0 - 5000 && p[0] < x1 + 5000 ? i : -1).filter(i => i >= 0);
  if (!vicini.length) return null;
  const linea = tutta.slice(vicini[0], vicini.at(-1) + 1);
  const italia = asse ? [...linea, [-1e5, linea.at(-1)[1]], [-1e5, linea[0][1]]]
    : [...linea, [linea.at(-1)[0], 1e5], [linea[0][0], 1e5]];
  const inItalia = (x, z) => {
    let dentro = false;
    for (let i = 0, j = italia.length - 1; i < italia.length; j = i++) {
      const a = italia[i], b = italia[j];
      if (a[1] > z !== b[1] > z && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) dentro = !dentro;
    }
    return dentro;
  };
  const inCitta = ([x, z]) => x > T.x0 && x < x1 && z > T.z0 && z < z1;
  const vicino = (x, z, r) => linea.some((b, i) => {
    if (!i) return false;
    const a = linea[i - 1], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < r;
  });

  // a terra: tratti bianchi e rossi larghi 70 cm
  const pos = [], col = [], bianco = new THREE.Color('#f4f1e8'), rosso = new THREE.Color('#c0282d');
  let corsa = 0;
  for (let i = 1; i < linea.length; i++) {
    const a = linea[i - 1], b = linea[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.05 || !(inCitta(a) || inCitta(b))) continue;
    const nx = -(b[1] - a[1]) / len * 0.35, nz = (b[0] - a[0]) / len * 0.35;
    const n = Math.ceil(len / 2.5);
    for (let k = 0; k < n; k++, corsa++) {
      const P = (t, lato) => {
        const x = a[0] + (b[0] - a[0]) * t + nx * lato, z = a[1] + (b[1] - a[1]) * t + nz * lato;
        return [x, city.height(x, z) + 0.12, z];
      };
      const q = [P(k / n, -1), P((k + 1) / n, -1), P((k + 1) / n, 1), P(k / n, 1)], c = corsa % 2 ? rosso : bianco;
      for (const v of [0, 1, 2, 0, 2, 3]) { pos.push(...q[v]); col.push(c.r, c.g, c.b); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 })));

  // cartelli: chi arriva legge il nome dello Stato in cui sta entrando
  const messi = [], palo = new THREE.MeshLambertMaterial({ color: '#8a8d91' });
  const facce = [[cartello(stato.cartello, stato.sotto), -1], [cartello('ITALIA', 'Italia'), 1]];
  const lastra = new THREE.PlaneGeometry(1.3, 0.9), asta = new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8).translate(0, 1.3, 0);
  for (const r of city.roads) {
    if (r.type > 4) continue;
    for (let i = 2; i < r.pts.length; i += 2) {
      const c = [r.pts[i - 2], r.pts[i - 1]], d = [r.pts[i], r.pts[i + 1]];
      for (let j = 1; j < linea.length; j++) {
        const p = incrocio(c, d, linea[j - 1], linea[j]);
        if (!p || !inCitta(p) || messi.some(m => Math.hypot(m[0] - p[0], m[1] - p[1]) < 45)) continue;
        const len = Math.hypot(d[0] - c[0], d[1] - c[1]);
        let ux = (d[0] - c[0]) / len, uz = (d[1] - c[1]) / len;      // verso l'estero
        if (!inItalia(p[0] - ux * 0.5, p[1] - uz * 0.5)) ux = -ux, uz = -uz;
        const lato = (r.w || 6) / 2 + 0.9, x = p[0] - uz * lato, z = p[1] + ux * lato, y = city.height(x, z);
        const g = new THREE.Group();
        g.add(new THREE.Mesh(asta, palo));
        for (const [faccia, verso] of facce) {
          const m = new THREE.Mesh(lastra, faccia);
          m.position.set(ux * verso * 0.06, 2.6, uz * verso * 0.06);
          m.rotation.y = Math.atan2(ux * verso, uz * verso);
          g.add(m);
        }
        g.position.set(x, y, z);
        scene.add(g);
        messi.push(p);
      }
    }
  }
  return { linea, inItalia, vicino, avviso: stato.avviso, cartelli: messi.length };
}
