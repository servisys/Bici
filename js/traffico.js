// Il traffico: auto, furgoni, corriere e ciclisti sulle strade vere, pedoni su marciapiedi e
// vie pedonali, e gli urti con il mezzo che si guida. Esiste solo attorno a chi gioca.
// Nei dati non ci sono i sensi unici: le strade sono tutte a doppio senso, si tiene la destra.
import * as THREE from '../vendor/three.module.min.js';
import { segmentDistance } from './data.js';
import { Mesh, rgb, box } from './geom.js';
import { carShape, wheel } from './carshape.js';
import { model as ciclista } from './bike.js';
import { giacomoRise } from './sangiacomo.js';

const MOBILE = matchMedia('(pointer: coarse)').matches;
const VICINO = 230, LONTANO = 280;        // metri: dove compaiono e oltre quanto spariscono
const QUANTI = MOBILE ? { auto: 10, furgone: 2, corriera: 1, bici: 3, pedoni: 24 }
  : { auto: 20, furgone: 4, corriera: 2, bici: 5, pedoni: 44 };
// meta: distanza dal centro dei due cerchi d'ingombro di testa e coda; r: loro raggio
const TIPI = {
  auto: { meta: 1.2, r: 0.95, v: [8, 13] },
  furgone: { meta: 1.6, r: 1.05, v: [8, 11] },
  corriera: { meta: 4.2, r: 1.3, v: [7, 9.5] },
  bici: { meta: 0.5, r: 0.4, v: [3.5, 5.5] },
};
// ingombro del mezzo di chi gioca: centri lungo il mezzo e raggio
const INGOMBRO = {
  bici: [[0], 0.55], piedi: [[0], 0.32], auto: [[1.1, -1.1], 0.95], babbo: [[0.4, -0.4], 0.55],
  motostrada: [[0.5, -0.5], 0.5], motocross: [[0.5, -0.5], 0.5], corriera: [[4.3, 2.15, 0, -2.15, -4.3], 1.2],
};
const COLORI = ['#e8e9ea', '#1d2127', '#9aa0a6', '#b3202c', '#214a78', '#cfd2d6', '#3d4a3c', '#e0a11b', '#2b7a78'];
const MAGLIE = ['#b3202c', '#1f5fae', '#2e7d4f', '#e0a11b', '#6b4c9a', '#e8e9ea', '#22252b', '#d9668a', '#3f8fb5', '#8a5a32'];

const caso = (a, b) => a + Math.random() * (b - a);
const uno = list => list[Math.floor(Math.random() * list.length)];
const piega = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---- la rete delle strade: nodi ai vertici, e anche dove una via finisce contro un'altra
function rete(roads, buone) {
  const nodi = [], indice = new Map();
  const nodo = (x, z) => {
    const k = `${Math.round(x)},${Math.round(z)}`;
    let n = indice.get(k);
    if (n === undefined) { indice.set(k, n = nodi.length); nodi.push({ x, z, archi: [] }); }
    return n;
  };
  const scelte = roads.filter(r => buone.includes(r.type));
  // le punte di tutte le vie: nei dati semplificati l'innesto spesso non ha un vertice
  const punte = new Map(), C = 30;
  for (const r of scelte)
    for (const i of [0, r.pts.length - 2]) {
      const x = r.pts[i], z = r.pts[i + 1], k = `${Math.floor(x / C)},${Math.floor(z / C)}`;
      if (!punte.has(k)) punte.set(k, []);
      punte.get(k).push([x, z]);
    }
  const archi = [];
  const arco = (a, b, road) => {
    if (a === b) return;
    const A = nodi[a], B = nodi[b], l = Math.hypot(B.x - A.x, B.z - A.z);
    const e = { a, b, l, road };
    archi.push(e); A.archi.push(e); B.archi.push(e);
  };
  for (const r of scelte) {
    const p = r.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
      if (!l2) continue;
      const tagli = [];
      for (let u = Math.floor((Math.min(ax, bx) - 1) / C); u <= Math.floor((Math.max(ax, bx) + 1) / C); u++)
        for (let v = Math.floor((Math.min(az, bz) - 1) / C); v <= Math.floor((Math.max(az, bz) + 1) / C); v++)
          for (const [x, z] of punte.get(`${u},${v}`) || []) {
            const t = ((x - ax) * dx + (z - az) * dz) / l2;
            if (t * Math.sqrt(l2) < 1 || (1 - t) * Math.sqrt(l2) < 1) continue;
            if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 1) tagli.push([t, x, z]);
          }
      let prima = nodo(ax, az);
      for (const [, x, z] of tagli.sort((m, n) => m[0] - n[0])) { const n = nodo(x, z); arco(prima, n, r); prima = n; }
      arco(prima, nodo(bx, bz), r);
    }
  }
  // archi a caselle, per scegliere dove far comparire qualcuno
  const caselle = new Map(), K = 100;
  for (const e of archi) {
    const A = nodi[e.a], B = nodi[e.b];
    const k = `${Math.floor((A.x + B.x) / 2 / K)},${Math.floor((A.z + B.z) / 2 / K)}`;
    if (!caselle.has(k)) caselle.set(k, []);
    caselle.get(k).push(e);
  }
  const attorno = (x, z, r) => {
    const out = [];
    for (let u = Math.floor((x - r) / K); u <= Math.floor((x + r) / K); u++)
      for (let v = Math.floor((z - r) / K); v <= Math.floor((z + r) / K); v++) out.push(...caselle.get(`${u},${v}`) || []);
    return out;
  };
  return { nodi, attorno };
}

// un arco a caso, con le vie lunghe più probabili
function pesca(archi) {
  let tot = 0;
  for (const e of archi) tot += e.l;
  let k = Math.random() * tot;
  for (const e of archi) if ((k -= e.l) <= 0) return e;
  return archi[archi.length - 1];
}

// dall'arco appena finito al prossimo: di preferenza dritto, indietro solo nei vicoli ciechi
function prosegui(net, m) {
  const n = m.verso ? m.e.b : m.e.a, N = net.nodi[n];
  const h = direzione(net, m.e, m.verso);
  const uscite = N.archi.filter(e => e !== m.e);
  if (!uscite.length) return false;
  const pesi = uscite.map(e => 0.15 + Math.max(0, Math.cos(direzione(net, e, e.a === n) - h)) ** 4 * (e.road.type <= 1 ? 1.6 : 1));
  let k = Math.random() * pesi.reduce((a, b) => a + b, 0), i = 0;
  while (i < uscite.length - 1 && (k -= pesi[i]) > 0) i++;
  m.e = uscite[i];
  m.verso = m.e.a === n;
  return true;
}
function direzione(net, e, verso) {
  const A = net.nodi[verso ? e.a : e.b], B = net.nodi[verso ? e.b : e.a];
  return Math.atan2(B.x - A.x, B.z - A.z);
}

// avanza di "passo" metri; false se arrivato in fondo a un vicolo cieco (e si è girato)
function avanza(net, m, passo) {
  m.s += passo;
  for (let k = 0; k < 6 && m.s > m.e.l; k++) {
    m.s -= m.e.l;
    if (!prosegui(net, m)) { m.verso = !m.verso; m.s = Math.min(m.s, m.e.l); return false; }
  }
  return true;
}

// punto e direzione sull'arco, spostati di "lato" metri a destra di chi va
function posto(net, m, lato) {
  const A = net.nodi[m.verso ? m.e.a : m.e.b], B = net.nodi[m.verso ? m.e.b : m.e.a];
  const ux = (B.x - A.x) / m.e.l, uz = (B.z - A.z) / m.e.l, s = Math.min(m.s, m.e.l);
  return { x: A.x + ux * s - uz * lato, z: A.z + uz * s + ux * lato, h: Math.atan2(ux, uz), ux, uz };
}

// ---- modelli
function furgone(colore) {
  const M = new Mesh(), vetro = rgb('#43596c'), scuro = rgb('#2a2d32');
  box(M, 0, 0.45, -0.55, 1.95, 1.75, 3.5, colore);
  box(M, 0, 0.45, 1.75, 1.9, 0.75, 1.1, colore);
  box(M, 0, 1.2, 1.6, 1.82, 0.7, 0.8, vetro);
  box(M, 0, 1.9, 1.55, 1.86, 0.1, 0.9, colore);
  box(M, 0, 0.4, 2.32, 1.95, 0.3, 0.08, scuro);
  for (const x of [-0.6, 0.6]) box(M, x, 0.8, 2.32, 0.35, 0.16, 0.05, rgb('#fff1c4'));
  for (const x of [-0.9, 0.9]) for (const z of [-1.55, 1.55]) wheel(M, x, 0.36, z);
  return M;
}
function corriera(colore) {
  const M = new Mesh(), vetro = rgb('#20354a'), bianco = rgb('#eef0f2');
  box(M, 0, 0.55, 0, 2.5, 1.2, 11, colore);
  box(M, 0, 1.75, 0, 2.46, 1.1, 10.95, vetro);
  box(M, 0, 2.85, 0, 2.52, 0.36, 10.9, bianco);
  for (let z = -5.45; z <= 5.5; z += 1.82) for (const x of [-1.24, 1.24]) box(M, x, 1.75, z, 0.06, 1.1, 0.14, bianco);
  for (const x of [-0.85, 0.85]) {
    box(M, x, 0.75, 5.52, 0.4, 0.22, 0.04, rgb('#fff1c4'));
    box(M, x, 0.75, -5.52, 0.3, 0.3, 0.04, rgb('#c4201a'));
  }
  for (const x of [-1.1, 1.1]) for (const z of [-3.1, 3.7]) wheel(M, x, 0.4, z);
  return M;
}

export class Traffico {
  constructor(city, scene, barriere = []) {
    this.city = city;
    this.barriere = barriere;
    this.strade = rete(city.roads, [1, 2]);
    this.marcia = rete(city.roads, [1, 2, 4, 5]);
    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);
    this.acceso = true;
    this.centro = null;
    this.tempo = 0;

    const vernice = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const forma = M => M.build(vernice).geometry;
    const geometrie = {
      auto: COLORI.map(c => { const M = new Mesh(); carShape(M, rgb(c)); return forma(M); }),
      furgone: ['#e8e9ea', '#cfd2d6', '#214a78'].map(c => forma(furgone(rgb(c)))),
      corriera: ['#1456a0', '#c85a17'].map(c => forma(corriera(rgb(c)))),
    };
    this.mezzi = [];
    for (const tipo of Object.keys(TIPI))
      for (let i = 0; i < QUANTI[tipo]; i++) {
        let obj, gambe;
        if (tipo === 'bici') {
          const b = ciclista();
          obj = b.root; gambe = b.pedal;
        } else {
          obj = new THREE.Mesh(geometrie[tipo][i % geometrie[tipo].length], vernice);
          obj.castShadow = true;
        }
        obj.visible = false;
        this.root.add(obj);
        this.mezzi.push({ tipo, obj, gambe, ...TIPI[tipo], vivo: false });
      }

    // i pedoni: pochi disegni per tutti (busto, testa, gambe, braccia ripetuti)
    const N = QUANTI.pedoni;
    const parte = (geometria, quante, colore) => {
      const m = new THREE.InstancedMesh(geometria, new THREE.MeshLambertMaterial(), quante);
      m.castShadow = true;
      m.frustumCulled = false;
      for (let i = 0; i < quante; i++) m.setColorAt(i, new THREE.Color(colore(i)));
      this.root.add(m);
      return m;
    };
    const maglia = Array.from({ length: N }, () => uno(MAGLIE));
    const calzoni = Array.from({ length: N }, () => uno(['#2b2f38', '#3d4a66', '#6b5d4a', '#1d1f24']));
    const pelle = Array.from({ length: N }, () => uno(['#d9a47f', '#c68a63', '#e8bd98', '#8d5a3b']));
    this.busti = parte(new THREE.CapsuleGeometry(0.19, 0.42, 3, 8), N, i => maglia[i]);
    this.teste = parte(new THREE.SphereGeometry(0.13, 10, 8), N, i => pelle[i]);
    this.gambe = parte(new THREE.CapsuleGeometry(0.075, 0.76, 2, 6).translate(0, -0.45, 0), N * 2, i => calzoni[i >> 1]);
    this.braccia = parte(new THREE.CapsuleGeometry(0.05, 0.52, 2, 6).translate(0, -0.3, 0), N * 2, i => maglia[i >> 1]);
    this.pedoni = Array.from({ length: N }, () => ({ vivo: false }));
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
    this.v = new THREE.Vector3();
    this.uni = new THREE.Vector3(1, 1, 1);
    this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
  }

  attiva(si) {
    this.acceso = si;
    if (!si) { this.root.visible = false; this.centro = null; }
  }

  suolo(x, z) { return this.city.raised?.(x, z) ?? this.city.height(x, z) + giacomoRise(x, z); }

  // ---- far comparire: lontano dagli occhi (all'inizio anche più vicino)
  nasceMezzo(c, x, z, vicino) {
    const archi = this.strade.attorno(x, z, VICINO);
    for (let prova = 0; prova < 6 && archi.length; prova++) {
      const e = pesca(archi);
      if (c.tipo === 'corriera' && e.road.w < 6) continue;
      const m = { e, verso: Math.random() < 0.5, s: Math.random() * e.l };
      const lato = c.tipo === 'bici' ? e.road.w / 2 - 0.7 : Math.min(2.2, e.road.w / 4);
      const p = posto(this.strade, m, lato), d = Math.hypot(p.x - x, p.z - z);
      if (d < vicino || d > VICINO || this.varco(p.x, p.z, 8) || this.mezzi.some(o => o.vivo && Math.hypot(o.x - p.x, o.z - p.z) < 14)) continue;
      Object.assign(c, { vivo: true, m, x: p.x, z: p.z, h: p.h, vel: 0, crociera: caso(...c.v), lato, scarto: 0, attesa: 0, passa: 0, sx: 0, sz: 0, giro: 0 });
      return;
    }
  }

  nascePedone(o, x, z, vicino) {
    const archi = this.marcia.attorno(x, z, 150);
    for (let prova = 0; prova < 6 && archi.length; prova++) {
      const e = pesca(archi);
      const m = { e, verso: Math.random() < 0.5, s: Math.random() * e.l };
      const lato = this.marciapiede(e) * (Math.random() < 0.5 ? -1 : 1);
      const p = this.postoPedone(m, lato), d = Math.hypot(p.x - x, p.z - z);
      if (d < vicino || d > 150 || this.dentro(p.x, p.z) || this.varco(p.x, p.z)) continue;
      Object.assign(o, { vivo: true, m, x: p.x, z: p.z, h: p.h, lato, meta: lato, passo: caso(0.9, 1.5), fase: caso(0, 6), alto: caso(0.9, 1.08),
        salto: 0, spinta: 0, vx: 0, vz: 0, dx: 0, dz: 0 });
      return;
    }
  }

  // dove cammina un pedone: a lato della strada, ma sui ponti dentro l'impalcato
  postoPedone(m, lato) {
    const c = posto(this.marcia, m, 0), hw = this.city.impalcato?.(c.x, c.z);
    if (hw) return posto(this.marcia, m, Math.sign(lato) * Math.min(Math.abs(lato), hw - 0.45));
    const p = posto(this.marcia, m, lato);
    return this.city.bagnato?.(p.x, p.z) ? posto(this.marcia, m, 0) : p;          // vie a filo d'acqua
  }

  // ponte girevole aperto (o che si sta per aprire): nessuno deve entrare nel varco
  varco(x, z, margine = 0) {
    const g = this.city.girevole;
    return !!g && g.vietato() && [-margine, 0, margine].some(k => g.dentro(x + g.ux * k, z + g.uz * k));
  }

  marciapiede(e) { return e.road.type <= 2 ? e.road.w / 2 + 0.9 : Math.min(1.2, e.road.w / 3); }

  dentro(x, z) {
    for (const w of this.city.walls.near(x, z, 0.4))
      if (!w.step && segmentDistance(x, z, ...w).d < 0.35) return true;
    return false;
  }

  // ---- un fotogramma. "ride" è il mezzo di chi gioca, "tipo" il suo nome.
  // Restituisce un avviso da mostrare quando c'è un urto.
  update(dt, ride, tipo, camera) {
    if (!this.acceso) return null;
    const city = this.city, x = ride.x, z = ride.z;
    const quota = ride.y - city.height(x, z);
    this.root.visible = !(ride.flies && quota > 150);
    if (!this.root.visible) { this.centro = null; return null; }
    const nuovo = !this.centro || Math.hypot(x - this.centro[0], z - this.centro[1]) > 90;
    if (nuovo) for (const o of [...this.mezzi, ...this.pedoni]) o.vivo = false;
    this.centro = [x, z];
    dt = Math.min(dt, 0.05);
    this.tempo += dt;
    // chi gioca urta solo se sta a terra, e non col treno
    const [capi, raggio] = INGOMBRO[tipo] || [null, 0];
    const aTerra = !!capi && !ride.flies && quota < 2.5;
    const cerchi = aTerra ? capi.map(k => [x + Math.sin(ride.heading) * k, z + Math.cos(ride.heading) * k]) : [];
    const va = ride.speed || 0, avviso = this.muoviMezzi(dt, ride, tipo, cerchi, raggio, va, nuovo);
    this.muoviPedoni(dt, ride, cerchi, raggio, va, nuovo, camera);
    return avviso;
  }

  muoviMezzi(dt, ride, tipo, cerchi, raggio, va, nuovo) {
    const x = ride.x, z = ride.z, mia = this.city.quota;
    let avviso = null, urtato = false;
    for (const c of this.mezzi) {
      if (!c.vivo || Math.hypot(c.x - x, c.z - z) > LONTANO) {
        c.vivo = false; c.obj.visible = false; c.y = null;
        this.nasceMezzo(c, x, z, nuovo ? 18 : 90);
        if (!c.vivo) continue;
      }
      const fx = Math.sin(c.h), fz = Math.cos(c.h), muso = c.meta + c.r;
      // quanto spazio c'è davanti
      let libero = 60, chi = null;
      const guarda = (px, pz, largo, ingombro, cosa) => {
        const dx = px - c.x, dz = pz - c.z, avanti = dx * fx + dz * fz;
        if (avanti <= 0 || avanti > 40 || Math.abs(dz * fx - dx * fz) > largo) return;
        const d = avanti - muso - ingombro;
        if (d < libero) { libero = d; chi = cosa; }
      };
      for (const [px, pz] of cerchi) guarda(px, pz, c.r + raggio + 0.2, raggio, 'gioco');
      for (const o of this.pedoni) if (o.vivo) guarda(o.x, o.z, c.r + 0.5, 0.4, 'pedone');
      for (const o of this.mezzi) {
        if (o === c || !o.vivo) continue;
        const stesso = Math.cos(o.h - c.h);
        if (stesso < -0.5) continue;                     // chi viene incontro sta nella sua corsia
        guarda(o.x, o.z, c.r + o.r * 0.8, o.meta + o.r, 'mezzo');
      }
      // passaggio a livello chiuso: ci si ferma prima dei binari
      const punti = this.city.treno;
      if (punti) for (const g of this.barriere)
        for (const [hx, hz] of g.hits) {
          const dx = hx - c.x, dz = hz - c.z, avanti = dx * fx + dz * fz;
          if (avanti < muso + 3 || avanti > 45 || Math.abs(dz * fx - dx * fz) > g.w / 2 + 1) continue;
          if (!punti.some(([px, pz]) => Math.abs(px - hx) < 5 && Math.abs(pz - hz) < 5)) continue;
          if (avanti - muso - 4 < libero) { libero = avanti - muso - 4; chi = 'treno'; }
        }
      if (c.passa > 0) { c.passa -= dt; if (chi === 'gioco' || chi === 'mezzo') libero = 60; }
      // ponte girevole: chi è già sopra lo lascia, gli altri aspettano prima del varco
      const g = this.city.girevole;
      if (g && Math.hypot(c.x - g.x, c.z - g.z) < 60) {
        const sopra = [-muso, 0, muso].some(k => g.dentro(c.x + fx * k, c.z + fz * k));
        if (sopra) g.occupato = performance.now();
        else if (g.vietato())
          for (let d = muso; d < 45; d++) {
            if (!g.dentro(c.x + fx * d, c.z + fz * d)) continue;
            if (d - muso - 1 < libero) { libero = d - muso - 1; chi = 'ponte'; }
            break;
          }
      }
      const voluta = Math.max(0, Math.min(c.crociera, (libero - 1.5) * 0.9));
      const prima = c.vel;
      c.vel += Math.max(-9 * dt, Math.min(2.5 * dt, voluta - c.vel));
      if (libero < 0.3) c.vel = 0;
      // fermi da un pezzo dietro qualcuno: si scarta a sinistra e si passa
      c.attesa = c.vel < 0.5 && prima < 0.5 && chi !== 'treno' && chi !== 'pedone' && chi !== 'ponte' && !this.city.girevole?.vietato() ? c.attesa + dt : 0;
      if (c.attesa > (chi === 'gioco' ? 2.5 : 4)) { c.passa = 4; c.attesa = 0; c.scarto = -2.4; }
      if (c.passa <= 0) c.scarto = 0;
      if (!avanza(this.strade, c.m, c.vel * dt) && Math.hypot(c.x - x, c.z - z) > 60) { c.vivo = false; c.obj.visible = false; continue; }
      const lato = c.tipo === 'bici' ? c.m.e.road.w / 2 - 0.7 : Math.min(2.2, c.m.e.road.w / 4);
      c.lato += Math.max(-dt * 1.6, Math.min(dt * 1.6, lato + c.scarto - c.lato));
      const p = posto(this.strade, c.m, c.lato);
      const k = Math.min(1, dt * 8);
      c.x += (p.x + c.sx - c.x) * k;
      c.z += (p.z + c.sz - c.z) * k;
      c.h += piega(p.h - c.h) * Math.min(1, dt * 5);
      c.sx *= Math.exp(-dt * 0.8); c.sz *= Math.exp(-dt * 0.8); c.giro *= Math.exp(-dt * 2);

      // ---- urto con chi gioca
      const dove = [c.meta, -c.meta].map(k2 => [c.x + Math.sin(c.h) * k2, c.z + Math.cos(c.h) * k2]);
      let peggio = null;
      for (const [px, pz] of cerchi) for (const [qx, qz] of dove) {
        const d = Math.hypot(px - qx, pz - qz), dentro = raggio + c.r - d;
        if (dentro > 0 && d > 1e-3 && (!peggio || dentro > peggio.dentro)) peggio = { dentro, nx: (px - qx) / d, nz: (pz - qz) / d };
      }
      if (peggio && !urtato && Math.abs((c.y ?? ride.y) - ride.y) < 2.5) {      // non tra un piano e l'altro
        urtato = true;
        const { dentro, nx, nz } = peggio;
        // l'auto cede un po' (molto davanti a una corriera), il resto lo fa chi gioca
        const cede = c.tipo === 'bici' ? 0.85 : c.tipo === 'corriera' ? 0.15 : raggio > 1 ? 0.7 : 0.45;
        ride.x += nx * dentro * (1 - cede);
        ride.z += nz * dentro * (1 - cede);
        c.sx -= nx * dentro * cede; c.sz -= nz * dentro * cede;
        c.x -= nx * dentro * cede; c.z -= nz * dentro * cede;
        const fronte = -(Math.sin(ride.heading) * nx + Math.cos(ride.heading) * nz) * Math.sign(va || 1);
        const botta = Math.abs(va) * Math.max(0, fronte) + c.vel * 0.3;
        if (fronte > 0.2) {
          ride.speed *= 1 - 0.7 * Math.min(1, fronte);
          if (botta > 6 && tipo !== 'bici' && tipo !== 'piedi') ride.speed = -Math.sign(va) * Math.min(2, botta * 0.15);        // rimbalzo
        }
        if (botta > 3) {
          c.vel = 0; c.passa = 0; c.attesa = 0; c.giro = caso(-0.25, 0.25);
          if (this.tempo - (this.ultimo || -9) > 2) {
            this.ultimo = this.tempo;
            avviso = uno(['Ahi! Attento al traffico', 'Che botta!', 'Occhio alla strada!', 'Ehi, guarda dove vai!']);
            navigator.vibrate?.(80);
          }
        }
        if (tipo === 'bici' && va > 0) ride.speed = Math.max(ride.speed, Math.min(va, 1.5));      // la bici non si ferma mai
        ride.collide?.();                                                 // mai spinti dentro i muri
        ride.object.position.x = ride.x;
        ride.object.position.z = ride.z;
      }
      this.city.quota = c.y;                       // ognuno resta sul suo piano
      const y = c.y = this.city.height(c.x, c.z);
      const s = (this.city.height(c.x + fx * 2, c.z + fz * 2) - this.city.height(c.x - fx * 2, c.z - fz * 2)) / 4;
      c.obj.position.set(c.x, y, c.z);
      c.obj.rotation.set(-Math.atan(Math.max(-0.2, Math.min(0.2, s))), c.h + c.giro, 0, 'YXZ');
      c.obj.visible = true;
      if (c.gambe) c.gambe(c.ruota = (c.ruota || 0) - c.vel * dt * 1.6);
    }
    this.city.quota = mia;
    return avviso;
  }

  muoviPedoni(dt, ride, cerchi, raggio, va, nuovo, camera) {
    const x = ride.x, z = ride.z, fx = Math.sin(ride.heading), fz = Math.cos(ride.heading), s = Math.sign(va || 1);
    this.pedoni.forEach((o, i) => {
      if (!o.vivo || Math.hypot(o.x - x, o.z - z) > 175) {
        o.vivo = false;
        this.nascePedone(o, x, z, nuovo ? 6 : 60);
      }
      if (!o.vivo) return this.nascondi(i);
      // sul ponte girevole: chi è sopra si sbriga, chi arriva si ferma prima del varco
      const g = this.city.girevole;
      let andatura = o.passo;
      const alVarco = !!g && Math.hypot(o.x - g.x, o.z - g.z) < 30;
      if (alVarco) {
        if (g.dentro(o.x, o.z)) {
          g.occupato = performance.now();
          if (g.vietato()) andatura = 3.5;
        } else if (g.vietato()) {
          const via = posto(this.marcia, o.m, 0);            // dove porta la via, non dove si guarda
          if ([0.5, 1.5, 2.5].some(k => g.dentro(o.x + via.ux * k, o.z + via.uz * k))) andatura = 0;
        }
      }
      // ogni tanto uno attraversa la strada
      if (!alVarco && o.m.e.road.type <= 2 && o.meta === o.lato && Math.random() < dt / 60) o.meta = -o.lato;
      const attraversa = Math.abs(o.meta - o.lato) > 0.05;
      if (attraversa) o.lato += Math.sign(o.meta - o.lato) * Math.min(Math.abs(o.meta - o.lato), o.passo * dt);
      // in fondo a un vicolo cieco si torna indietro, restando dallo stesso lato
      if (!avanza(this.marcia, o.m, attraversa || o.salto > 0 ? 0 : andatura * dt)) { o.meta = -o.meta; o.lato = -o.lato; }
      if (!attraversa) { o.meta = o.lato = Math.sign(o.lato || 1) * this.marciapiede(o.m.e); }
      const p = this.postoPedone(o.m, o.lato);
      // arriva qualcuno: si salta di lato
      const vicino = cerchi.find(([px, pz]) => {
        const dx = o.x - px, dz = o.z - pz, d = Math.hypot(dx, dz);
        const davanti = (dx * fx + dz * fz) * s;
        return d < raggio + 0.45 || Math.abs(va) > 1.8 && davanti > 0 && davanti < raggio + 1 + Math.abs(va) * 0.55 && Math.abs(dz * fx - dx * fz) < raggio + 0.8;
      });
      if (vicino && o.salto <= 0) {
        const lato = Math.sign((o.z - vicino[1]) * fx - (o.x - vicino[0]) * fz) || 1;
        const forza = Math.min(7, 2 + Math.abs(va) * 0.35);
        o.vx = -fz * lato * forza; o.vz = fx * lato * forza;
        o.salto = 0.6; o.spinta = Math.min(1.2, 0.25 + Math.abs(va) * 0.05);
      }
      let y = 0;
      if (o.salto > 0) {
        o.salto -= dt;
        y = Math.sin(Math.PI * Math.max(0, o.salto) / 0.6) * o.spinta;
        const nx = o.dx + o.vx * dt, nz = o.dz + o.vz * dt;
        const sulPonte = this.city.impalcato?.(p.x, p.z);            // dal ponte non si salta giù
        if (!this.dentro(p.x + nx, p.z + nz) && (!sulPonte || this.city.impalcato(p.x + nx, p.z + nz))) { o.dx = nx; o.dz = nz; }
      } else {                                             // poi torna sui suoi passi
        const l = Math.hypot(o.dx, o.dz);
        if (l > 0.01 && !vicino) { const k = Math.max(0, l - 0.8 * dt) / l; o.dx *= k; o.dz *= k; }
      }
      o.x = p.x + o.dx; o.z = p.z + o.dz;
      // dentro una casa (succede agli angoli) si torna verso il centro della via
      if ((o.controllo = (o.controllo || 0) - dt) < 0) {
        o.controllo = 0.5;
        o.coperto = this.dentro(o.x, o.z);
      }
      if (o.coperto) return this.nascondi(i);
      const sg = Math.sign(o.meta - o.lato);                 // chi attraversa guarda di là
      o.h += piega((attraversa ? Math.atan2(-p.uz * sg, p.ux * sg) : p.h) - o.h) * Math.min(1, dt * 6);
      const lontano = camera && Math.hypot(o.x - camera.position.x, o.z - camera.position.z) > 130;
      if (lontano) return this.nascondi(i);
      o.fase += andatura * dt * (o.salto > 0 ? 9 : 4.4);
      this.disegna(i, o, this.suolo(o.x, o.z) + y);
    });
    for (const m of [this.busti, this.teste, this.gambe, this.braccia]) m.instanceMatrix.needsUpdate = true;
  }

  nascondi(i) {
    this.busti.setMatrixAt(i, this.zero);
    this.teste.setMatrixAt(i, this.zero);
    for (const k of [0, 1]) { this.gambe.setMatrixAt(i * 2 + k, this.zero); this.braccia.setMatrixAt(i * 2 + k, this.zero); }
  }

  disegna(i, o, y) {
    const cos = Math.cos(o.h), sin = Math.sin(o.h), h = o.alto;
    const metti = (mesh, n, lx, ly, rx) => {
      this.v.set(o.x + cos * lx * h, y + ly * h, o.z - sin * lx * h);
      this.q.setFromEuler(this.e.set(rx, o.h, 0, 'YXZ'));
      mesh.setMatrixAt(n, this.m.compose(this.v, this.q, this.uni.setScalar(h)));
    };
    const passo = Math.sin(o.fase) * 0.45, su = o.salto > 0;
    metti(this.busti, i, 0, 1.22, 0);
    metti(this.teste, i, 0, 1.68, 0);
    metti(this.gambe, i * 2, -0.1, 0.9, passo);
    metti(this.gambe, i * 2 + 1, 0.1, 0.9, -passo);
    metti(this.braccia, i * 2, -0.27, 1.45, su ? -2.6 : -passo * 0.8);
    metti(this.braccia, i * 2 + 1, 0.27, 1.45, su ? -2.6 : passo * 0.8);
  }
}
