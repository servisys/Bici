// Il traffico: auto, furgoni, corriere e ciclisti sulle strade vere, pedoni su marciapiedi e
// vie pedonali, e gli urti con il mezzo che si guida. Esiste solo attorno a chi gioca.
// Nei dati non ci sono i sensi unici: le strade sono tutte a doppio senso, si tiene la destra.
import { LEGGERA } from './leggera.js';
import * as THREE from '../vendor/three.module.min.js';
import { segmentDistance } from './data.js';
import { formaAuto, formaFurgone, formaCorriera, formaBici, verniceTraffico } from './traffico-modelli.js';
import { AUTO, forma, avvicina, libera } from './traffico-veri.js';
import { Folla } from './folla.js';
import { scansa, passo, fermata, gesto, parlano, gira, riparo, bloccato, caduta } from './passanti.js';
import { quotaPiedi } from './piedi.js';
import { oggi } from './meteo.js';

const MOBILE = matchMedia('(pointer: coarse)').matches;
const VICINO = 230, LONTANO = 280;        // metri: dove compaiono e oltre quanto spariscono
const QUANTI = MOBILE ? { auto: 10, furgone: 2, corriera: 1, bici: 3, pedoni: 24 }
  : { auto: 20, furgone: 4, corriera: 2, bici: 5, pedoni: 44 };
const OSPITI = 3;                         // personaggi delle missioni: stesse figure, stesso limite di dettaglio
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
// colori da strada: molti bianchi, grigi e scuri, pochi accesi
const COLORI = ['#e9eaec', '#e9eaec', '#14161a', '#9a9ea4', '#9a9ea4', '#4a4e55', '#1c3357', '#6f1a1d', '#8fa3b5', '#2e3b30', '#b3261e', '#cfc9bb'];
const TINTE = { furgone: ['#e9eaec', '#c9ccd0', '#27406b'], corriera: ['#1c4f8f', '#d9661a'], bici: ['#8e1f1f', '#1f4a6e', '#1d1f23', '#40604a', '#c9ccd0'] };
const caso = (a, b) => a + Math.random() * (b - a);
const uno = list => list[Math.floor(Math.random() * list.length)];
const piega = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---- la rete delle strade: nodi ai vertici, e anche dove una via finisce contro un'altra
export function rete(roads, buone) {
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

const copre = (occhio, x, z, c) => {
  const dx = x - occhio.x, dz = z - occhio.z, l2 = dx * dx + dz * dz;
  if (l2 < 1 || Math.hypot(c.x - x, c.z - z) < c.r + 1) return false;      // addosso: si vede, ci si sta urtando
  return [-c.meta, 0, c.meta].some(k => {
    const px = c.x + Math.sin(c.h) * k, pz = c.z + Math.cos(c.h) * k, t = ((px - occhio.x) * dx + (pz - occhio.z) * dz) / l2;
    return t > -0.15 && t < 0.85 && Math.hypot(occhio.x + dx * t - px, occhio.z + dz * t - pz) < c.r + 0.3 && occhio.y - (c.y ?? 0) < 4;
  });
};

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

    this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
    // un disegno per tipo, ripetuto: le carrozzerie delle auto sono tre, a turno
    const vernice = verniceTraffico(), tinta = new THREE.Color();
    const sagoma = (geometria, n) => {
      const m = new THREE.InstancedMesh(geometria, vernice, n);
      m.castShadow = true;
      m.frustumCulled = false;
      // anche i posti che nessun mezzo userà: un posto non scritto disegna un'auto al centro della città
      for (let i = 0; i < n; i++) m.setMatrixAt(i, this.zero);
      this.root.add(m);
      return m;
    };
    const disegni = {
      // le forme disegnate fanno da segnaposto finché non arrivano i modelli (js/traffico-veri.js)
      auto: AUTO.map((t, i) => sagoma(forma(t, () => formaAuto(['compatta', 'berlina', 'familiare'][i % 3])), Math.ceil(QUANTI.auto / AUTO.length))),
      furgone: [sagoma(forma('lct', formaFurgone), QUANTI.furgone)],
      corriera: [sagoma(forma('corriera', formaCorriera), QUANTI.corriera)],
      bici: [sagoma(forma('bici', formaBici), QUANTI.bici)],
    };
    this.sagome = Object.values(disegni).flat();
    // i ciclisti stanno in fondo all'elenco delle persone, dopo i pedoni
    this.persone = new Folla(this.root, QUANTI.pedoni + QUANTI.bici + OSPITI, QUANTI.bici);
    this.ospiti = [];           // personaggi fermi messi da fuori: { x, y, z, h, figura, parla }
    this.fermi = [];            // mezzi e persone ferme che auto e pedoni evitano: { x, z, r, mezzo }
    this.mezzi = [];
    for (const tipo of Object.keys(TIPI))
      for (let i = 0; i < QUANTI[tipo]; i++) {
        const d = disegni[tipo], mesh = d[i % d.length], n = Math.floor(i / d.length);
        mesh.setColorAt(n, tinta.set(tipo === 'auto' ? uno(COLORI) : uno(TINTE[tipo])));
        mesh.setMatrixAt(n, this.zero);
        const chi = tipo === 'bici' ? QUANTI.pedoni + i : -1;
        const nome = tipo === 'auto' ? AUTO[i % AUTO.length] : tipo === 'furgone' ? 'lct' : tipo, colore = new THREE.Color();
        mesh.getColorAt(n, colore);
        this.mezzi.push({ tipo, nome, colore, obj: new THREE.Object3D(), mesh, n, chi, ...TIPI[tipo], vivo: false });
      }
    this.pedoni = Array.from({ length: QUANTI.pedoni }, () => ({ vivo: false }));
  }

  attiva(si) {
    this.acceso = si;
    if (!si) libera();
    if (!si) { this.root.visible = false; this.centro = null; }
    else for (const m of this.sagome) m.visible = true;
  }

  mettiOspiti() {
    const base = QUANTI.pedoni + QUANTI.bici, t = performance.now() / 6000;
    for (let k = 0; k < OSPITI; k++) {
      const o = this.ospiti[k], i = base + k;
      if (!o) { this.persone.nascondi(i); continue; }
      this.persone.aspetto(i, { figura: o.figura });
      this.persone.metti(i, o.x, o.y, o.z, o.h, 'fermo', t + k * 0.37);
      if (o.parla && this.persone.figure.length && this.persone.di(i).info.clip.parla) this.persone.busto(i, 'parla', t * 2);
    }
  }

  // traffico spento dal menu: i personaggi delle missioni restano
  soloOspiti(camera) {
    libera();
    this.root.visible = this.ospiti.length > 0;
    if (!this.root.visible) return;
    for (const m of this.sagome) m.visible = false;
    for (let i = 0; i < QUANTI.pedoni + QUANTI.bici; i++) this.persone.nascondi(i);
    this.mettiOspiti();
    this.persone.finito(camera);
  }

  suolo(x, z) { return quotaPiedi(this.city, x, z); }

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
      Object.assign(c, { vivo: true, m, x: p.x, z: p.z, h: p.h, vel: 0, crociera: caso(...c.v), lato, scarto: 0, attesa: 0, passa: 0, sx: 0, sz: 0, giro: 0, preso: 0 });
      return;
    }
  }

  // ---- furto (js/furto.js): il mezzo esce dal traffico, ne nascerà un altro lontano
  ruba(c) {
    const via = { x: c.x, z: c.z, h: c.h, r: c.r, m: { e: c.m.e, verso: c.m.verso, s: c.m.s } };
    c.vivo = false;
    c.obj.visible = false;
    c.mesh.setMatrixAt(c.n, this.zero);
    c.mesh.instanceMatrix.needsUpdate = true;
    if (c.chi >= 0) this.persone.nascondi(c.chi);
    return via;
  }

  // chi guidava resta a piedi: esce dalla portiera e va sul marciapiede camminando. Prende il posto
  // del passante più lontano
  scende({ x, z, h, r = 1 }) {
    const lontano = o => o.vivo ? Math.hypot(o.x - x, o.z - z) : Infinity;
    const o = this.pedoni.reduce((a, b) => lontano(b) > lontano(a) ? b : a);
    const sx = x + Math.cos(h) * (r + 0.9), sz = z - Math.sin(h) * (r + 0.9);     // alla portiera di guida
    let e = null, s = 0, vicino = Infinity;
    for (const arco of this.marcia.attorno(x, z, 100)) {
      const A = this.marcia.nodi[arco.a], B = this.marcia.nodi[arco.b], dx = B.x - A.x, dz = B.z - A.z;
      const t = Math.max(0, Math.min(1, ((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - A.x - dx * t, z - A.z - dz * t);
      if (d < vicino) vicino = d, e = arco, s = t * arco.l;
    }
    if (!e) return null;
    const m = { e, verso: true, s }, largo = this.marciapiede(e);
    // il marciapiede dalla sua parte
    const due = [largo, -largo].map(lato => ({ lato, p: this.postoPedone(m, lato) }))
      .sort((a, b) => Math.hypot(a.p.x - sx, a.p.z - sz) - Math.hypot(b.p.x - sx, b.p.z - sz));
    const { lato, p } = due[0];
    Object.assign(o, { vivo: true, m, x: sx, z: sz, h: p.h, lato, meta: lato, passo: caso(1.2, 1.6), fase: 0,
      salto: 0, vx: 0, vz: 0, dx: sx - p.x, dz: sz - p.z, mx: 0, mz: 0, tieni: 0, parte: 0, rall: 1, sx: 0, sz: 0,
      ux: sx, uz: sz, cx: p.x, cz: p.z, att: null, guarda: 0, cade: undefined, coperto: false, aspetta: 0 });
    return o;
  }

  nascePedone(o, x, z, vicino) {
    const archi = this.marcia.attorno(x, z, 150);
    for (let prova = 0; prova < 6 && archi.length; prova++) {
      const e = pesca(archi);
      const m = { e, verso: Math.random() < 0.5, s: Math.random() * e.l };
      const lato = this.marciapiede(e) * (Math.random() < 0.5 ? -1 : 1);
      const p = this.postoPedone(m, lato), d = Math.hypot(p.x - x, p.z - z);
      if (d < vicino || d > 150 || this.dentro(p.x, p.z) || this.varco(p.x, p.z)) continue;
      Object.assign(o, { vivo: true, m, x: p.x, z: p.z, h: p.h, lato, meta: lato, passo: caso(0.9, 1.5), fase: caso(0, 6),
        salto: 0, vx: 0, vz: 0, dx: 0, dz: 0, mx: 0, mz: 0, tieni: 0, parte: 0, rall: 1, sx: 0, sz: 0, ux: p.x, uz: p.z, cx: p.x, cz: p.z, att: null, guarda: 0 });
      return;
    }
  }

  // "b" si mette accanto ad "a", un metro più avanti lungo la via, e parlano
  inCompagnia(a, b) {
    const q = posto(this.marcia, a.m, 0), dx = q.ux * 1.1, dz = q.uz * 1.1;
    if (this.dentro(a.x + dx, a.z + dz) || this.city.impalcato?.(a.x, a.z)) return;
    Object.assign(b, { ...a, m: { ...a.m }, x: a.x + dx, z: a.z + dz, dx, dz, mx: dx, mz: dz, ux: a.x + dx, uz: a.z + dz, h: Math.atan2(-dx, -dz), passo: caso(0.9, 1.5), fase: caso(0, 6), controllo: 0, coperto: false });
    a.h = Math.atan2(dx, dz);
    parlano(a, b, caso(20, 60));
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

  // c'è un mezzo in arrivo vicino a chi vuole attraversare?
  arriva(o, ride, va) {
    const punta = (x, z, h, v) => {
      const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz);
      return d < 6 + v * 3 && v > 1 && dx * Math.sin(h) + dz * Math.cos(h) > 0;
    };
    return !ride.flies && punta(ride.x, ride.z, ride.heading, Math.abs(va)) || this.mezzi.some(c => c.vivo && punta(c.x, c.z, c.h, c.vel));
  }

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
    this.root.visible = !(ride.flies && quota > (LEGGERA ? 40 : 150));      // versione leggera: dall'alto prima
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
    this.occhio = camera?.position;
    const va = ride.speed || 0, avviso = this.muoviMezzi(dt, ride, tipo, cerchi, raggio, va, nuovo);
    this.muoviPedoni(dt, ride, cerchi, raggio, va, nuovo, camera, tipo);
    this.mettiOspiti();
    this.persone.finito(camera);
    avvicina(dt, camera, this.mezzi, this.root);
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
      for (const o of this.fermi) guarda(o.x, o.z, c.r + o.r, o.r, 'fermo');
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
        if (sopra && g.aperto > 0.05) { c.vivo = false; c.obj.visible = false; continue; }
        if (sopra) g.occupato = performance.now();
        else if (g.vietato())
          for (let d = muso; d < 45; d++) {
            if (!g.dentro(c.x + fx * d, c.z + fz * d)) continue;
            if (d - muso - 1 < libero) { libero = d - muso - 1; chi = 'ponte'; }
            break;
          }
      }
      if (c.preso > 0) { c.preso -= dt; libero = 0; c.vel = 0; }      // qualcuno sta aprendo la portiera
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
      if (c.chi >= 0) c.ruota = (c.ruota || 0) - c.vel * dt * 2.6;
    }
    // si scrivono le posizioni nei disegni ripetuti; chi non c'è sparisce
    for (const c of this.mezzi) {
      // un mezzo che sta fra la telecamera e chi gioca non si disegna, finché non si sposta
      if (c.vivo && c.obj.visible && this.occhio && globalThis.XPLORE_BASE && copre(this.occhio, x, z, c)) c.obj.visible = false;
      const si = c.vivo && c.obj.visible;
      if (si) c.obj.updateMatrix();
      c.mesh.setMatrixAt(c.n, si && !c.vicino ? c.obj.matrix : this.zero);      // da vicino c'è il modello completo
      if (c.chi < 0) continue;
      if (si) this.persone.pedala(c.chi, c.obj.position.x, c.obj.position.y, c.obj.position.z, c.obj.rotation.y, c.ruota || 0);
      else this.persone.nascondi(c.chi);
    }
    for (const m of this.sagome) m.instanceMatrix.needsUpdate = true;
    this.city.quota = mia;
    return avviso;
  }

  muoviPedoni(dt, ride, cerchi, raggio, va, nuovo, camera, tipo) {
    const x = ride.x, z = ride.z;
    this.pedoni.forEach((o, i) => {
      if (!o.vivo || Math.hypot(o.x - x, o.z - z) > 175) {
        o.vivo = false;
        this.nascePedone(o, x, z, nuovo ? 6 : 60);
        // qualche volta compaiono già in due, fermi a parlare
        const b = this.pedoni[i + 1];
        if (o.vivo && b && !b.vivo && Math.random() < 0.1) this.inCompagnia(o, b);
      }
      if (!o.vivo) return this.persone.nascondi(i);
      // caduto per un urto (lo decide il mondo vivo): resta dov'è finché non si rialza
      if (o.cade !== undefined) {
        const angolo = caduta(o.cade += dt);
        if (angolo !== null) {
          this.persone.inclina = angolo;
          this.persone.metti(i, o.x, this.suolo(o.x, o.z) + 0.12 * Math.sin(-angolo), o.z, o.h, 'fermo', 0);
          this.persone.inclina = 0;
          return;
        }
        o.cade = undefined; o.att = null; o.guarda = 1.6;
      }
      // sul ponte girevole: chi è sopra si sbriga, chi arriva si ferma prima del varco
      const g = this.city.girevole;
      let andatura = o.passo;
      const alVarco = !!g && Math.hypot(o.x - g.x, o.z - g.z) < 30;
      if (alVarco) {
        if (g.dentro(o.x, o.z)) {
          if (g.aperto > 0.05) { o.vivo = false; return this.persone.nascondi(i); }
          g.occupato = performance.now();
          if (g.vietato()) andatura = 3.5;
        } else if (g.vietato()) {
          const via = posto(this.marcia, o.m, 0);            // dove porta la via, non dove si guarda
          if ([0.5, 1.5, 2.5].some(k => g.dentro(o.x + via.ux * k, o.z + via.uz * k))) andatura = 0;
        }
      }
      // ogni tanto uno attraversa la strada, ma solo se non arrivano mezzi: sennò aspetta
      if (!alVarco && !o.att && o.m.e.road.type <= 2 && o.meta === o.lato && (o.aspetta > 0 || Math.random() < dt / 60)) {
        if (this.arriva(o, ride, va)) o.aspetta = (o.aspetta || 8) - dt;
        else o.meta = -o.lato, o.aspetta = 0;
      }
      if (o.aspetta > 0) andatura = 0; else o.aspetta = 0;
      const attraversa = Math.abs(o.meta - o.lato) > 0.05 && !o.att;
      if (attraversa) o.lato += Math.sign(o.meta - o.lato) * Math.min(Math.abs(o.meta - o.lato), o.passo * o.rall * dt);
      // in fondo a un vicolo cieco si torna indietro, restando dallo stesso lato
      if (!avanza(this.marcia, o.m, attraversa || o.att || o.salto > 0 ? 0 : andatura * o.rall * dt)) { o.meta = -o.meta; o.lato = -o.lato; }
      if (!attraversa) { o.meta = o.lato = Math.sign(o.lato || 1) * this.marciapiede(o.m.e); }
      const p = this.postoPedone(o.m, o.lato);
      // agli incroci il punto sul percorso salta: ci si arriva camminando
      const salto = Math.hypot(p.x - o.cx, p.z - o.cz);
      if (salto > 0.03 + 3.5 * dt && salto < 12) {
        const jx = p.x - o.cx, jz = p.z - o.cz;
        o.dx -= jx; o.dz -= jz; o.mx = o.mz = 0;
      }
      o.cx = p.x; o.cz = p.z;
      const sulPonte = this.city.impalcato?.(p.x, p.z);              // dal ponte non si va giù
      const libero = (dx, dz) => !this.dentro(p.x + dx, p.z + dz) && (!sulPonte || this.city.impalcato(p.x + dx, p.z + dz));
      riparo(o, oggi.pioggia > 0.2, p, (u, v) => !!this.city.inPortico?.(u, v), libero);
      // un mezzo parcheggiato o qualcuno fermo davanti: gli si gira attorno
      const fermoQui = this.fermi.find(q => Math.hypot(q.x - o.x, q.z - o.z) < q.r + 1.8);
      const lontanoDaMe = Math.hypot(x - o.x, z - o.z) > 4;
      const vicino = fermoQui && lontanoDaMe ? (scansa(o, dt, [[fermoQui.x, fermoQui.z]], fermoQui.r, { heading: o.h }, 0, libero), false)
        : scansa(o, dt, cerchi, raggio, ride, va, libero, !!this.urtabili && tipo !== 'piedi');   // lo dice il mondo vivo, dove fa cadere
      const scappa = o.salto > 0;
      if (scappa) { o.salto -= dt; o.guarda = 1.4; }          // due passi di corsa fuori dalla traiettoria
      const fermo = !scappa && fermata(o, dt, this.pedoni, ride, tipo, vicino, !alVarco && !attraversa && !(o.guarda > 0));
      o.x = p.x + o.dx; o.z = p.z + o.dz;
      // dentro una casa (succede agli angoli) si torna verso il centro della via
      if ((o.controllo = (o.controllo || 0) - dt) < 0) {
        o.controllo = 0.5;
        o.coperto = this.dentro(o.x, o.z);
      }
      if (o.coperto) return this.persone.nascondi(i);
      const v = passo(o, dt);
      // chi resta incastrato ricompare altrove (quando non è sotto gli occhi)
      if (bloccato(o, dt, !o.att && !(o.aspetta > 0) && andatura > 0) && Math.hypot(o.x - x, o.z - z) > 25) o.vivo = false;
      // chi è fermo dopo essere scappato si volta a guardare
      if (o.guarda > 0 && !scappa) {
        o.guarda -= dt;
        if (v <= 0.25) gira(o, Math.atan2(x - o.x, z - o.z), dt, 4);
      }
      const lontano = camera && Math.hypot(o.x - camera.position.x, o.z - camera.position.z) > 130;
      if (lontano) return this.persone.nascondi(i);
      const quanto = v < 0.12 ? 0 : Math.min(1.15, Math.max(v / 1.25, v * 1.5 - 0.1));
      this.persone.cammina(i, o.x, this.suolo(o.x, o.z), o.z, o.h, o.fase, quanto);
      const g2 = fermo && gesto(o);
      if (g2 && this.persone.figure.length && this.persone.di(i).info.clip[g2.posa]) this.persone.busto(i, g2.posa, g2.t, g2.peso);
    });
  }
}
