// Il mare e la laguna nella base nuova: l'acqua è quella di OpenStreetMap (i poligoni dei tasselli),
// a livello del mare; sotto, il terreno disegnato si abbassa e la riva si segue a maglia fitta.
// Le onde sono quelle del gioco (js/mare.js), le barche leggono city.areas come nel gioco.
import * as THREE from '../vendor/three.module.min.js';
import { MARE, ondeggia } from './mare.js';

// quota del mare rispetto al terreno di ogni città (è -terrain.base dei dati del gioco)
const LIVELLO = { grado: -0.6, lignano: 0, trieste: -0.9, costiera: -9.6, aquileia: -3.6 };
const FASCIA = 20;

export async function caricaMare(citta, indice, leggi) {
  const livello = LIVELLO[citta];
  if (livello === undefined) return null;
  const areas = [], fasce = new Map();
  const { passo, celle, tasselli } = indice, dati = await Promise.all(tasselli.map(leggi));
  for (const [n, d] of dati.entries()) {
    // l'acqua in quota (vasche, laghetti del Carso, fiumi a monte) non è mare: lì il terreno resta
    const [ti, tj] = tasselli[n].split('_').map(Number);
    const alto = (x, z) => {
      const i = Math.max(0, Math.min(celle, Math.round(x / passo - ti * celle))), j = Math.max(0, Math.min(celle, Math.round(z / passo - tj * celle)));
      return d.quote[j * (celle + 1) + i] / 10;
    };
    for (const anelli of d.areas.water) {
      const rings = anelli.map(r => r.map(v => v / 10));
      const quote = rings[0].flatMap((x, i) => (i % 2 ? [] : [alto(x, rings[0][i + 1])])).sort((a, b) => a - b);
      if (quote[quote.length >> 2] > livello + 2) continue;
      const xs = rings[0].filter((_, i) => !(i % 2)), zs = rings[0].filter((_, i) => i % 2);
      const a = { kind: 'water', rings, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
      areas.push(a);
      for (const r of rings)
        for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
          for (let k = Math.floor(Math.min(r[i + 1], r[j + 1]) / FASCIA); k <= Math.floor(Math.max(r[i + 1], r[j + 1]) / FASCIA); k++) {
            if (!fasce.has(k)) fasce.set(k, []);
            fasce.get(k).push([a, r[i], r[i + 1], r[j], r[j + 1]]);
          }
    }
  }
  const bagnato = (x, z) => {
    const dentro = new Map();
    for (const [a, ax, az, bx, bz] of fasce.get(Math.floor(z / FASCIA)) ?? [])
      if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) dentro.set(a, !dentro.get(a));
    return [...dentro.values()].some(Boolean);
  };
  return { citta, livello, areas, bagnato };
}

export function montaMare({ mare, city, scene, lontano, strada }) {
  const { citta, livello, areas, bagnato } = mare, FONDO = livello - 1.5, RIVA = livello + 0.35;
  // l'argine e i ponti stanno dentro l'acqua dei dati: dove c'è una via il terreno resta
  const inAcqua = (x, z) => bagnato(x, z) && !strada(x, z);
  // sui golfi alti il mare di OpenStreetMap finisce col riquadro: lì il suolo a quota mare è mare
  const golfo = citta === 'costiera' || citta === 'trieste';
  const largo = y => golfo && y < livello + 0.3;
  // il terreno disegnato si ritira un metro e mezzo dalla riva: lì sta il ciglio di pietra, dritto
  // quanto il contorno dei dati (sennò la riva viene a denti di sega)
  const giu = (x, z) => !strada(x, z) && (bagnato(x, z) || bagnato(x + 1.4, z) || bagnato(x - 1.4, z) || bagnato(x, z + 1.4) || bagnato(x, z - 1.4));
  const pietra = new THREE.MeshLambertMaterial({ color: '#b3ac9d', side: THREE.DoubleSide });
  // un punto appena dentro l'acqua accanto al lato (i, j) di un anello
  const dentroVia = (r, i, j) => {
    const ax = r[j] / 10, az = r[j + 1] / 10, bx = r[i] / 10, bz = r[i + 1] / 10, l = Math.hypot(bx - ax, bz - az) || 1;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, nx = -(bz - az) / l * 0.4, nz = (bx - ax) / l * 0.4;
    return bagnato(mx + nx, mz + nz) ? [mx + nx, mz + nz] : [mx - nx, mz - nz];
  };
  function ciglio(t, lato) {
    const pos = [], x0 = t.i * lato, z0 = t.j * lato, sulTaglio = (a, b, c) => Math.abs(a - c) < 0.15 && Math.abs(b - c) < 0.15;
    const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (const anelli of t.areas.water)
      for (const r of anelli)
        for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
          if (!bagnato(...dentroVia(r, i, j))) continue;                // acqua in quota: niente ciglio
          const ax = r[j] / 10, az = r[j + 1] / 10, bx = r[i] / 10, bz = r[i + 1] / 10, l = Math.hypot(bx - ax, bz - az);
          // i lati sul bordo del tassello sono il taglio, non la riva
          if (l < 0.1 || [x0, x0 + lato].some(c => sulTaglio(ax, bx, c)) || [z0, z0 + lato].some(c => sulTaglio(az, bz, c))) continue;
          let nx = -(bz - az) / l, nz = (bx - ax) / l;
          if (bagnato((ax + bx) / 2 + nx * 0.4, (az + bz) / 2 + nz * 0.4)) { nx = -nx; nz = -nz; }     // verso terra
          const n = Math.ceil(l / 3);
          for (let k = 0; k < n; k++) {
            const [u, v] = [k, k + 1].map(q => [ax + (bx - ax) * q / n, az + (bz - az) * q / n]);
            const mx = (u[0] + v[0]) / 2, mz = (u[1] + v[1]) / 2;
            if (strada(mx, mz)) continue;
            const y = RIVA + 0.03, U = [u[0] + nx * 2.6, y, u[1] + nz * 2.6], V = [v[0] + nx * 2.6, y, v[1] + nz * 2.6];
            quad([u[0], y, u[1]], [v[0], y, v[1]], V, U);
            quad([u[0], FONDO, u[1]], [v[0], FONDO, v[1]], [v[0], y, v[1]], [u[0], y, u[1]]);
          }
        }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, pietra);
  }
  const L = lontano;
  Object.assign(city, {
    areas, waterways: [], mare: MARE, luogo: citta,
    terrain: { x0: L.x0, z0: L.z0, nx: L.nx, nz: L.nz, cell: L.passo },
  });
  // le barche galleggiano al livello del mare, non sul fondo o sulla riva
  const suolo = city.ground;
  city.sottoPontili = (x, z) => (bagnato(x, z) ? livello : suolo(x, z));

  const materiale = ondeggia(new THREE.MeshLambertMaterial({ color: MARE }), true, citta === 'grado' ? -900 : null);
  // il mare arriva ben oltre il riquadro, che in Costiera è lungo più di 16 km
  const lato = Math.max((L.nx - 1) * L.passo, (L.nz - 1) * L.passo) + 14000;
  const acqua = new THREE.Mesh(new THREE.PlaneGeometry(lato, lato, 64, 64).rotateX(-Math.PI / 2), materiale);
  acqua.position.set(L.x0 + (L.nx - 1) * L.passo / 2, livello, L.z0 + (L.nz - 1) * L.passo / 2);
  scene.add(acqua);

  return {
    ciglio,
    /** Il terreno visto da lontano: la terra sta sopra il mare, il fondo sotto. */
    lontano: (x, z, y) => (bagnato(x, z) || largo(y) ? FONDO : RIVA),
    /** La terra di un tassello non va sotto il mare; le celle sulla riva si dividono. */
    tassello(t, { PASSO, CELLE, FITTO, grosso }) {
      const x0 = t.i * CELLE * PASSO, z0 = t.j * CELLE * PASSO;
      const terra = (x, z, y) => (inAcqua(x, z) || largo(y) ? y : Math.max(y, RIVA));
      for (let j = 0; j <= CELLE; j++) for (let i = 0; i <= CELLE; i++) {
        const k = j * (CELLE + 1) + i;
        t.quote[k] = terra(x0 + i * PASSO, z0 + j * PASSO, t.quote[k]);
      }
      for (const [k, h] of t.fitte)
        for (let n = 0; n < h.length; n++)
          h[n] = terra(x0 + (k % CELLE + (n % (FITTO + 1)) / FITTO) * PASSO, z0 + (Math.floor(k / CELLE) + Math.floor(n / (FITTO + 1)) / FITTO) * PASSO, h[n]);
      for (let j = 0; j < CELLE; j++) for (let i = 0; i < CELLE; i++) {
        if (t.fitte.has(j * CELLE + i)) continue;
        const angoli = [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]].map(([a, b]) => giu(x0 + (i + a) * PASSO, z0 + (j + b) * PASSO));
        if (angoli.every(v => v === angoli[0])) continue;
        t.fitte.set(j * CELLE + i, Float32Array.from({ length: (FITTO + 1) ** 2 }, (_, n) =>
          grosso(t, x0 + (i + (n % (FITTO + 1)) / FITTO) * PASSO, z0 + (j + Math.floor(n / (FITTO + 1)) / FITTO) * PASSO)));
      }
    },
    /** La quota del terreno disegnato: in acqua è il fondo. */
    disegnato: (x, z, y) => (giu(x, z) || largo(y) && !strada(x, z) ? FONDO : y),
  };
}
