// Ponti e argini: dove nei dati una strada passa sull'acqua, la si solleva su un
// impalcato con parapetti e piloni. La quota parte e arriva a quella delle due
// rive, così non ci sono gradini per nessun mezzo né per il traffico.
import * as THREE from '../vendor/three.module.min.js';
import { Mesh, lathe, box, rgb } from './geom.js';
import { wallSeg } from './monumenti.js';

const P = (x, z) => new THREE.Vector2(x, z);
// Udine ha i suoi piani, Cividale il suo Ponte del Diavolo
const ESCLUSI = ['udine', 'cividale'];
// l'ingresso di Grado dalla laguna: argine e ponte per tutta la sua lunghezza
const INTERE = { grado: ['Strada Mosconi'] };

// La campata alta, dove passano le barche. A Grado è il ponte Matteotti: girevole, 2,80 m
// liberi sul livello medio del mare (grado.it), e si apre per chi è più alto. Quote dal LiDAR
// (data/misure/grado.json): le rampe arrivano a 4,1 m s.l.m. e fra loro ci sono 213 m di ponte;
// piano = y dell'impalcato, sud e nord = [dove cominciano le rampe, pendenza] dalla campata
const CAMPATE = { grado: { x: -673.7, z: -563, piano: 3.5, sud: [103, 0.025], nord: [110, 0.011] } };
const SPESSORE = 1.3;                                    // impalcato: sotto restano i 2,80 m
const VARCO = 8;                                         // mezza lunghezza della parte che gira
// l'asse dell'argine (verso nord) alla campata
const UX = -0.094, UZ = -0.996;
const lungoArgine = (c, x, z) => (x - c.x) * UX + (z - c.z) * UZ;

// sotto il ponte di Grado c'è la laguna: la spianatura delle strade (livella.js) non deve
// tirare su il fondo fra le due rampe
export function acquaSottoPonte(T, piatta) {
  const c = CAMPATE.grado;
  for (let k = 0; k < piatta.length; k++) {
    if (piatta[k] > -6) continue;             // decimetri: il mare sta a -0,6
    const x = T.x0 + (k % T.nx) * T.cell, z = T.z0 + Math.floor(k / T.nx) * T.cell, d = lungoArgine(c, x, z);
    if (d > -c.sud[0] - 10 && d < c.nord[0] + 10 && Math.hypot(x - c.x, z - c.z) < 140) T.h[k] = piatta[k];
  }
}

// acqua sì o no: i lati dei poligoni divisi in fasce, sennò con il mare di Grado ci vogliono minuti
function specchi(city) {
  const acque = city.areas.filter(a => a.kind === 'water').map(a => {
    const fasce = new Map();
    for (const r of a.rings)
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const lato = [r[i], r[i + 1], r[j], r[j + 1]];
        for (let k = Math.floor(Math.min(lato[1], lato[3]) / 10); k <= Math.floor(Math.max(lato[1], lato[3]) / 10); k++) {
          if (!fasce.has(k)) fasce.set(k, []);
          fasce.get(k).push(lato);
        }
      }
    return { box: a.box, fasce };
  });
  return (x, z) => acque.some(({ box, fasce }) => {
    if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) return false;
    let n = false;
    for (const [ax, az, bx, bz] of fasce.get(Math.floor(z / 10)) || [])
      if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) n = !n;
    return n;
  });
}

// una spezzata misurata lungo il percorso
function spezzata(pts) {
  const s = [0];
  for (let i = 2; i < pts.length; i += 2) s.push(s.at(-1) + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
  const L = s.at(-1);
  return {
    L, s,
    punto(d) {
      let i = 1;
      while (i < s.length - 1 && s[i] < d) i++;
      const k = i * 2, l = s[i] - s[i - 1] || 1, f = Math.max(0, Math.min(1, (d - s[i - 1]) / l));
      const ux = (pts[k] - pts[k - 2]) / l, uz = (pts[k + 1] - pts[k - 1]) / l;
      return { x: pts[k - 2] + (pts[k] - pts[k - 2]) * f, z: pts[k - 1] + (pts[k + 1] - pts[k - 1]) * f, ux, uz };
    },
  };
}

// strade che si toccano in testa sopra l'acqua: è lo stesso ponte, vanno unite
function catene(strade, bagnato) {
  const testa = (p, fine) => fine ? [p[p.length - 2], p[p.length - 1]] : [p[0], p[1]];
  const verso = (p, fine) => {          // direzione uscendo da quella testa
    const n = p.length, [ax, az, bx, bz] = fine ? [p[n - 4], p[n - 3], p[n - 2], p[n - 1]] : [p[2], p[3], p[0], p[1]];
    const l = Math.hypot(bx - ax, bz - az) || 1;
    return [(bx - ax) / l, (bz - az) / l];
  };
  const usate = new Set(), out = [];
  for (const r of strade) {
    if (usate.has(r)) continue;
    usate.add(r);
    let pts = [...r.pts], w = r.w, type = r.type;
    const pezzi = [r];
    for (const fine of [true, false]) {
      for (;;) {
        const [x, z] = testa(pts, fine), [ux, uz] = verso(pts, fine);
        if (!bagnato(x, z)) break;
        let meglio = null, punteggio = 0.5;
        for (const o of strade) {
          if (usate.has(o)) continue;
          for (const capo of [false, true]) {
            const [ox, oz] = testa(o.pts, capo);
            if (Math.hypot(ox - x, oz - z) > 0.6) continue;
            const [vx, vz] = verso(o.pts, capo), dritto = -(ux * vx + uz * vz);
            if (dritto > punteggio) { punteggio = dritto; meglio = { o, capo }; }
          }
        }
        if (!meglio) break;
        const { o, capo } = meglio;
        usate.add(o); pezzi.push(o); w = Math.max(w, o.w); type = Math.min(type, o.type);
        let q = [...o.pts];
        if (capo) q = q.reduce((a, _, i) => i % 2 ? a : [q[i], q[i + 1], ...a], []);   // ora parte dalla testa in comune
        if (fine) pts.push(...q.slice(2));
        else pts = [...q.slice(2).reduce((a, _, i, t) => i % 2 ? a : [t[i], t[i + 1], ...a], []), ...pts];
      }
    }
    out.push({ pts, w, type, pezzi });
  }
  return out;
}

export function pontiPrima(city) {
  city.ponti = [];
  if (ESCLUSI.includes(city.luogo)) return;
  const bagnato = city.bagnato = specchi(city), sotto = city.height;
  city.sottoPontili ??= sotto;
  const intere = INTERE[city.luogo] || [];
  // a Grado anche la ciclabile che corre sull'argine, sennò in un tratto resta a pelo d'acqua
  const fianco = r => city.luogo === 'grado' && r.type === 7 && r.bridge && r.box[0] > -850 && r.box[2] < -600 && r.box[1] > -1560 && r.box[3] < -370;
  const intera = r => intere.includes(city.names[r.name]) || fianco(r);
  const campata = CAMPATE[city.luogo];
  // quota minima dell'impalcato: in piano sul ponte, poi giù con le rampe
  const alto = (x, z) => {
    if (!campata) return -Infinity;
    const d = lungoArgine(campata, x, z), [inizio, pendenza] = d < 0 ? campata.sud : campata.nord;
    return campata.piano - Math.max(0, Math.abs(d) - inizio) * pendenza;
  };
  const passa = r => {
    if (r.type === 6 || (r.type >= 5 && !r.bridge)) return false;
    if (intera(r)) return true;
    const l = spezzata(r.pts);
    for (let d = 0.5; d < l.L; d += 2) { const p = l.punto(d); if (bagnato(p.x, p.z)) return true; }
    return false;
  };
  // prima le strade più importanti: chi corre accanto (un marciapiede, una ciclabile) si mette alla loro quota
  const accanto = (x, z, hw) => {
    let meglio = null, d0 = Infinity;
    for (const p of city.ponti)
      for (let i = 0; i + 1 < p.nodi.length; i++) {
        const u = p.nodi[i], v = p.nodi[i + 1], dx = v.x - u.x, dz = v.z - u.z;
        const t = Math.max(0, Math.min(1, ((x - u.x) * dx + (z - u.z) * dz) / (dx * dx + dz * dz || 1)));
        const d = Math.hypot(x - u.x - dx * t, z - u.z - dz * t) - p.hw - hw;
        if (d < 0.5 && d < d0) { d0 = d; meglio = u.y + (v.y - u.y) * t; }
      }
    return meglio;
  };
  for (const c of catene(city.roads.filter(passa), bagnato).sort((a, b) => a.type - b.type || b.w - a.w)) {
    const l = spezzata(c.pts), ponte = c.pezzi.some(r => r.bridge);
    const tratti = [];
    if (c.pezzi.some(intera)) tratti.push({ a: 0, b: l.L, umido: l.L });
    else
      for (let d = 1; d < l.L; d += 2) {
        const p = l.punto(d);
        if (!bagnato(p.x, p.z)) continue;
        const u = tratti.at(-1);
        if (u && d - u.b < 14) { u.umido += 2; u.b = d; } else tratti.push({ a: d, b: d, umido: 2 });
      }
    for (const t of tratti) {
      if (t.umido < (ponte ? 4 : 12)) continue;
      const a = Math.max(0, t.a - 4), b = Math.min(l.L, t.b + 4);
      const q = d => { const p = l.punto(d); return sotto(p.x, p.z); };
      const lungo = b - a, alza = Math.min(c.type >= 5 ? 0.9 : 1.7, lungo * 0.06), rampa = Math.min(45, lungo / 2);
      const bagnate = [];
      for (let d = a; d <= b; d += 3) { const p = l.punto(d); if (bagnato(p.x, p.z)) bagnate.push(sotto(p.x, p.z)); }
      const livello = bagnate.sort((x, y) => x - y)[bagnate.length >> 1] ?? -Infinity;      // il pelo dell'acqua
      const ya = q(a), yb = q(b);
      // parte e arriva a quota delle rive; in mezzo sta comunque sopra il pelo dell'acqua
      const quota = d => Math.max(ya + (yb - ya) * (d - a) / lungo + alza * Math.max(0, Math.min(1, (d - a) / rampa, (b - d) / rampa)),
        Math.min(livello + 0.3, ya + (d - a) * 0.1, yb + (b - d) * 0.1));
      const pts = [];
      const nodi = [a, ...l.s.filter(s => s > a && s < b), b, a + rampa, b - rampa].sort((x, y) => x - y);
      for (let i = 0; i + 1 < nodi.length; i++) {
        const n = Math.max(1, Math.ceil((nodi[i + 1] - nodi[i]) / 4));
        for (let k = 0; k < n; k++) pts.push(nodi[i] + (nodi[i + 1] - nodi[i]) * k / n);
      }
      pts.push(b);
      const hw = Math.max(c.w / 2, 1.4) + 0.5;
      const punti = pts.filter((d, i) => !i || d - pts[i - 1] > 0.05).map(d => {
        const p = l.punto(d);
        // le rampe scendono fino a terra entro le due teste della strada
        const rampe = c.pezzi.some(intera) ? Math.min(alto(p.x, p.z), ya + (d - a) * 0.04, yb + (b - d) * 0.04) : -Infinity;
        return { ...p, y: accanto(p.x, p.z, hw) ?? Math.max(quota(d), rampe) };
      });
      city.ponti.push({ hw, type: c.type, pezzi: c.pezzi, bagnato, nodi: punti, argine: c.pezzi.some(intera) });
    }
  }
  // griglia dei tratti, per sapere in fretta se si è sopra un impalcato
  const celle = new Map(), chiave = (i, j) => i * 100003 + j;
  for (const p of city.ponti)
    for (let i = 0; i + 1 < p.nodi.length; i++) {
      const u = p.nodi[i], v = p.nodi[i + 1], s = [u.x, u.z, v.x, v.z, u.y, v.y, p.hw];
      for (let x = Math.floor((Math.min(u.x, v.x) - p.hw) / 20); x <= Math.floor((Math.max(u.x, v.x) + p.hw) / 20); x++)
        for (let z = Math.floor((Math.min(u.z, v.z) - p.hw) / 20); z <= Math.floor((Math.max(u.z, v.z) + p.hw) / 20); z++) {
          if (!celle.has(chiave(x, z))) celle.set(chiave(x, z), []);
          celle.get(chiave(x, z)).push(s);
        }
    }
  city.height = (x, z) => {
    // dove si affiancano o si incrociano più impalcati le quote si fondono, senza scalini
    let somma = 0, peso = 0;
    for (const [ax, az, bx, bz, ya, yb, hw] of celle.get(chiave(Math.floor(x / 20), Math.floor(z / 20))) || []) {
      const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d >= hw) continue;
      const w = (1 - d / hw) ** 3 + 1e-6;
      somma += (ya + (yb - ya) * t) * w; peso += w;
    }
    return peso ? Math.max(sotto(x, z), somma / peso) : sotto(x, z);
  };
  // mezza larghezza dell'impalcato sotto quel punto (0 se non si è su un ponte): chi cammina
  // di fianco alla strada ci resta dentro, sennò finisce sull'acqua
  city.impalcato = (x, z) => {
    let meglio = 0, d0 = Infinity;
    for (const [ax, az, bx, bz, , , hw] of celle.get(chiave(Math.floor(x / 20), Math.floor(z / 20))) || []) {
      const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < hw && d < d0) { d0 = d; meglio = hw; }
    }
    return meglio;
  };
  if (campata) campataAlta(city, campata, celle, chiave);
}

// Le barche passano sotto l'argine solo dove c'è luce abbastanza; battello e vela, più alti, solo
// dal varco e a ponte aperto
function campataAlta(city, campata, celle, chiave) {
  const sotto = city.sottoPontili;
  const ux = UX, uz = UZ;
  const g = city.girevole = {
    x: campata.x, z: campata.z, ux, uz, aperto: 0, chiesto: -1e9,
    lungo: (x, z) => lungoArgine(campata, x, z),
    dentro: (x, z) => Math.abs(g.lungo(x, z)) < VARCO && Math.hypot(x - campata.x, z - campata.z) < 16,
    // vero = chi sta a terra non deve entrare nel varco
    vietato: () => g.aperto > 0 || performance.now() - g.chiesto < 1500,
    occupato: -1e9,             // l'ultima volta che il traffico aveva qualcuno nel varco
  };
  const argini = new Set();
  for (const p of city.ponti) if (p.argine) for (const u of p.nodi) argini.add(u);
  const strade = city.ponti.filter(p => p.argine);
  const sulPonte = (x, z) => strade.some(p => p.nodi.some((u, i) => {
    const v = p.nodi[i + 1];
    if (!v) return false;
    const dx = v.x - u.x, dz = v.z - u.z, t = Math.max(0, Math.min(1, ((x - u.x) * dx + (z - u.z) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - u.x - dx * t, z - u.z - dz * t) < p.hw;
  }));
  city.sottoPonte = (x, z) => Math.hypot(x - campata.x, z - campata.z) < 115 && sulPonte(x, z);
  // vero = di qui la barca non passa
  city.argine = (x, z, tipo) => {
    if (!sulPonte(x, z)) return false;
    if (tipo === 'battello' || tipo === 'vela') return !(g.dentro(x, z) && g.aperto > 0.97);
    const d = g.lungo(x, z);
    if (d < -campata.sud[0] || d > campata.nord[0]) return true;      // oltre le rampe è terrapieno
    return city.height(x, z) - SPESSORE - sotto(x, z) < 2.2;
  };
}

export function ponti(city, M) {
  if (!city.ponti?.length) return;
  const terra = city.sottoPontili;
  // un punto dentro un'altra strada o un altro impalcato: lì il parapetto si apre
  const impalcato = (x, z) => city.ponti.some(p => p.nodi.some((u, i) => {
    const v = p.nodi[i + 1];
    if (!v) return false;
    const dx = v.x - u.x, dz = v.z - u.z, t = Math.max(0, Math.min(1, ((x - u.x) * dx + (z - u.z) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - u.x - dx * t, z - u.z - dz * t) < p.hw - 0.2;
  }));
  const passaggio = (x, z, mio) => impalcato(x, z) || city.roads.some(r => {
    if (mio.pezzi.includes(r) || r.type === 6 || x < r.box[0] - 8 || x > r.box[2] + 8 || z < r.box[1] - 8 || z > r.box[3] + 8) return false;
    for (let i = 0; i + 3 < r.pts.length; i += 2) {
      const ax = r.pts[i], az = r.pts[i + 1], dx = r.pts[i + 2] - ax, dz = r.pts[i + 3] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < Math.max(r.w / 2, 0.8)) return true;
    }
    return false;
  });
  const g = city.girevole, mobile = new Mesh();
  const perno = g && { x: g.x - g.ux * VARCO, z: g.z - g.uz * VARCO };
  for (const p of city.ponti) {
    const piano = p.type >= 4 ? rgb('#b9b1a0') : rgb('#585a5f'), fianco = rgb('#a9a498'), bianco = rgb('#d9d6cc');
    let percorsi = 9;
    const primo = p.nodi[0], ultimo = p.nodi.at(-1), corto = Math.hypot(ultimo.x - primo.x, ultimo.z - primo.z) < 9;
    for (let i = 0; i + 1 < p.nodi.length; i++) {
      const u = p.nodi[i], v = p.nodi[i + 1], l = Math.hypot(v.x - u.x, v.z - u.z);
      if (l < 0.05) continue;
      const nx = -(v.z - u.z) / l, nz = (v.x - u.x) / l;
      // i tratti della campata vanno nella parte che gira
      const gira = g && g.dentro((u.x + v.x) / 2, (u.z + v.z) / 2), T = gira ? mobile : M.plain;
      const Q = (n, o, y) => [n.x + nx * o, y, n.z + nz * o];
      T.quad(Q(u, -p.hw, u.y + 0.04), Q(v, -p.hw, v.y + 0.04), Q(v, p.hw, v.y + 0.04), Q(u, p.hw, u.y + 0.04), piano);
      if (gira) T.quad(Q(u, -p.hw, u.y - SPESSORE), Q(v, -p.hw, v.y - SPESSORE), Q(v, p.hw, v.y - SPESSORE), Q(u, p.hw, u.y - SPESSORE), rgb('#5b6064'));
      if (p.type <= 2 && i % 2 === 0) T.quad(Q(u, -0.08, u.y + 0.06), Q(v, -0.08, v.y + 0.06), Q(v, 0.08, v.y + 0.06), Q(u, 0.08, u.y + 0.06), bianco);
      const mx = (u.x + v.x) / 2, mz = (u.z + v.z) / 2, acqua = p.bagnato(mx, mz);
      for (const lato of [-1, 1]) {
        const o = lato * p.hw;
        // sull'acqua la soletta, a terra il muro dell'argine fino al suolo
        const spesso = p.argine && g ? SPESSORE : 0.5;
        const giu = n => acqua ? n.y - spesso : Math.min(n.y - 0.1, terra(n.x + nx * o, n.z + nz * o) - 0.3);
        T.quad(Q(u, o, giu(u)), Q(v, o, giu(v)), Q(v, o, v.y + 0.04), Q(u, o, u.y + 0.04), gira ? rgb('#4a5a66') : fianco);
        if (!acqua && (u.y + v.y) / 2 - terra(mx + nx * o, mz + nz * o) < 0.35) continue;
        if ([0, 0.5, 1].some(f => passaggio(u.x + (v.x - u.x) * f + nx * o, u.z + (v.z - u.z) * f + nz * o, p))) continue;
        const e = o - lato * 0.15;
        for (const [h, g] of [[0.95, 0.12], [0.5, 0.07]])
          T.quad(Q(u, e, u.y + h), Q(v, e, v.y + h), Q(v, e, v.y + h + g), Q(u, e, u.y + h + g), bianco);
        box(T, u.x + nx * e, u.y, u.z + nz * e, 0.14, 1.07, 0.14, bianco, Math.atan2(v.z - u.z, v.x - u.x));
        if (corto) continue;                       // sui ponticelli niente muri, chiuderebbero il passo
        wallSeg(city, P(u.x + nx * o, u.z + nz * o), P(v.x + nx * o, v.z + nz * o));
      }
      percorsi += l;
      if (acqua && percorsi > 14 && u.y - terra(u.x, u.z) > 0.55 && !(g && Math.hypot(u.x - g.x, u.z - g.z) < 13)) {
        percorsi = 0;
        const base = terra(u.x, u.z) - 1;
        for (const o of p.hw > 2.5 ? [-p.hw * 0.6, p.hw * 0.6] : [0])
          lathe(M.stone, u.x + nx * o, u.z + nz * o, base, [[0.55, 0], [0.55, u.y - (p.argine && g ? SPESSORE : 0.5) - base]], rgb('#8e897d'), 8);
      }
    }
  }
  if (g && !mobile.empty) girevole(city, M, g, perno, mobile);
}

// la parte che gira: sta su un perno alla testa sud del varco e si mette di lato
function girevole(city, M, g, perno, mobile) {
  const y = city.height(g.x, g.z), base = city.sottoPontili(perno.x, perno.z) - 1;
  lathe(M.stone, perno.x, perno.z, base, [[1.6, 0], [1.4, y - SPESSORE - 0.05 - base]], rgb('#8e897d'), 12);
  const m = mobile.build(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  m.position.set(-perno.x, 0, -perno.z);
  const braccio = new THREE.Group();
  braccio.position.set(perno.x, 0, perno.z);
  braccio.add(m);
  // si muove mentre lo si guarda: aperto finché il battello lo chiede
  let prima = null, attesa = 0;
  m.onBeforeRender = () => {
    const ora = performance.now(), dt = prima === null ? 0 : Math.min(0.1, (ora - prima) / 1000);
    prima = ora;
    // non parte finché qualcuno è ancora sopra
    // (se dopo 12 secondi non si è liberato, si apre lo stesso: traffico.js toglie chi è rimasto)
    const chiesto = ora - g.chiesto < 1500;
    attesa = chiesto && g.aperto === 0 ? attesa + dt : 0;
    const vuole = chiesto && (g.aperto > 0 || ora - g.occupato > 300 || attesa > 12) ? 1 : 0;
    g.aperto = Math.max(0, Math.min(1, g.aperto + Math.sign(vuole - g.aperto) * dt / 4));
    braccio.rotation.y = -g.aperto * Math.PI / 2;
    braccio.updateMatrixWorld(true);
  };
  city.girevoleModello = braccio;
}
