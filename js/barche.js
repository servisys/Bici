// I mezzi d'acqua: motoscafo, offshore, moto d'acqua, barca a vela, barca a remi e battello. Vanno solo dove c'è
// acqua: in città quella disegnata dai dati (mare, laguna, fiumi larghi), fuori quella
// dipinta sulla carta del Friuli. Contro la riva si fermano.
import * as THREE from '../vendor/three.module.min.js';
import { Ride } from './mezzi.js';
import { guidatore } from './guidatore.js';
import { guscio, tra, curva, cassa, palla, Pezzi, vernice, cromo, plastica, vetro, fanale, metallo } from './officina.js';
import { VELOCITA } from './velocita.js';
import { vento, oggi } from './meteo.js';
import { slide } from './derapata.js';
import { mareAlto } from './onde.js';
import { stato } from './mare.js';
import { usura } from './usura.js';
import { lanterne, fascio } from './segni.js';

export const BARCHE = ['motoscafo', 'offshore', 'acquascooter', 'vela', 'remi', 'battello'];
const A_LEVA = ['motoscafo', 'offshore', 'vela', 'battello'];       // la velocità (o la tela) la decide la leva
const ALBERATE = ['vela', 'battello'];                               // troppo alte per passare sotto il ponte chiuso
// la vela: quanto rende secondo l'angolo (gradi) fra la prua e il vento; contro vento, niente
const POLARE = [[0, 0], [35, 0], [50, 0.62], [70, 0.86], [90, 0.96], [120, 1], [150, 0.86], [181, 0.72]];
const rende = g => { const i = POLARE.findIndex(([a]) => a > g), [a, x] = POLARE[i - 1], [b, y] = POLARE[i]; return x + (y - x) * (g - a) / (b - a); };

// ---- dov'è l'acqua sulla carta: data/acqua.bin (tools/build_acqua.py), preparato dall'immagine
// della carta. Rileggere l'immagine durante il gioco costava troppa memoria al telefono.
export async function cartaBagnata(R) {
  let d;
  try {
    const r = await fetch('data/acqua.bin');
    if (!r.ok) throw new Error(r.status);
    d = new Uint16Array(await r.arrayBuffer());
  } catch (e) {
    console.warn('acqua.bin', e);
    return () => false;
  }
  const [largo, alto] = d, perM = largo / R.tex[0], righe = new Uint32Array(alto);
  for (let v = 0, i = 2; v < alto; v++, i += d[i] + 1) righe[v] = i;
  return (x, z) => {
    const u = Math.floor((x - R.x0) * perM), v = Math.floor((z - R.z0) * perM);
    if (u < 0 || v < 0 || u >= largo || v >= alto) return false;
    // quanti cambi terra/acqua ci sono fino a qui: dispari = acqua
    const da = righe[v] + 1;
    let a = 0, b = d[da - 1];
    while (a < b) { const m = a + b >> 1; if (d[da + m] <= u) a = m + 1; else b = m; }
    return a % 2 === 1;
  };
}

// ---- dov'è l'acqua in una città
const cache = new WeakMap();
export function acquaCitta(city) {
  let f = cache.get(city.areas);
  if (f) return f;
  // i lati dei poligoni a fasce di 10 m, sennò col mare di Grado ogni domanda costa troppo
  const specchi = city.areas.filter(a => a.kind === 'water' && (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]) > 600).map(a => {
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
  // fiumi e canali disegnati come linee: contano solo quelli larghi
  const tratti = new Map();
  for (const w of city.waterways || []) {
    if (w.w < 8) continue;
    const p = w.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const s = [p[i], p[i + 1], p[i + 2], p[i + 3], w.w / 2];
      for (let a = Math.floor((Math.min(s[0], s[2]) - s[4]) / 50); a <= Math.floor((Math.max(s[0], s[2]) + s[4]) / 50); a++)
        for (let b = Math.floor((Math.min(s[1], s[3]) - s[4]) / 50); b <= Math.floor((Math.max(s[1], s[3]) + s[4]) / 50); b++) {
          const k = a * 100000 + b;
          if (!tratti.has(k)) tratti.set(k, []);
          tratti.get(k).push(s);
        }
    }
  }
  f = (x, z) => specchi.some(({ box, fasce }) => {
    if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) return false;
    let n = false;
    for (const [ax, az, bx, bz] of fasce.get(Math.floor(z / 10)) || [])
      if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) n = !n;
    return n;
  }) || (tratti.get(Math.floor(x / 50) * 100000 + Math.floor(z / 50)) || []).some(([ax, az, bx, bz, m]) => {
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < m;
  });
  cache.set(city.areas, f);
  return f;
}

// ---- il peso sull'acqua: lo scafo non sta incollato alle onde, le insegue come su una molla
// smorzata [alzarsi e scendere, beccheggio, rollio (rapidità, 1/s), smorzamento]
const MOLLE = {
  motoscafo: [8, 7, 6.5, 0.55], acquascooter: [9, 8, 7, 0.55], offshore: [7, 5.5, 6, 0.6],
  remi: [5.5, 5, 4.5, 0.6], vela: [4.5, 3.5, 3, 0.6], battello: [2.8, 2.2, 2, 0.8],
};

// ---- come vanno: spinta, resistenza dell'acqua [fissa, col quadrato della velocità] in m/s²,
// motore indietro [spinta in m/s², velocità massima], virata, deriva
const TIPI = {
  motoscafo: { salto: 1.35, sbanda: { boost: 0.9, max: 1.3, grip: 0.7, recover: 0.7, decel: 1.5 }, spruzzi: 1, frena: [0.8, 0.007], retro: [1.6, 4], lungo: 5.6, largo: 2.2, spinta: 0.45, resa: 0.22, giro: 0.75, deriva: 0.22, piega: 0.2, prua: 0.09, eye: 1.55, chase: { dist: 11, height: 3.6 } },
  acquascooter: { salto: 1.5, sbanda: { boost: 1.4, max: 1.5, grip: 0.9, recover: 0.8, decel: 1.8 }, spruzzi: 1.3, frena: [1, 0.006], retro: [2, 3.5], lungo: 3.2, largo: 1.2, spinta: 0.9, resa: 0.5, giro: 1.3, deriva: 0.3, piega: 0.42, prua: 0.08, eye: 1.35, chase: { dist: 7, height: 2.6 } },
  remi: { frena: [0.3, 0.04], retro: [0.8, 1.2], lungo: 4.6, largo: 1.5, spinta: 0.7, resa: 0.35, giro: 0.7, deriva: 0.05, piega: 0.03, prua: 0, eye: 1.25, chase: { dist: 7.5, height: 2.8 }, passo: [2, 3] },
  offshore: { salto: 1.5, sbanda: { boost: 0.6, max: 1, grip: 1, recover: 0.8, decel: 2 }, spruzzi: 1.9, frena: [0.9, 0.0035], retro: [1.6, 4], lungo: 12, largo: 2.8, spinta: 0.33, resa: 0.2, giro: 0.6, deriva: 0.16, piega: 0.16, prua: 0.07, eye: 1.6, chase: { dist: 18, height: 4.6 } },
  vela: { spruzzi: 0.3, frena: [0.12, 0.012], retro: [0.7, 1.8], lungo: 8.8, largo: 2.7, spinta: 0.12, resa: 0.1, giro: 0.6, deriva: 0.05, piega: 0, prua: 0.01, eye: 2.3, chase: { dist: 20, height: 6.5 }, passo: [4, 7] },
  battello: { spruzzi: 0.5, frena: [0.25, 0.004], retro: [0.6, 2], lungo: 19, largo: 5.2, spinta: 0.16, resa: 0.1, giro: 0.28, deriva: 0.1, piega: -0.05, prua: 0.012, eye: 3.75, muso: 3.6, chase: { dist: 30, height: 10 } },
};

export class Barca extends Ride {
  // "fuori(x, z)": c'è acqua lì, sulla carta del Friuli? (coordinate di chi guida)
  constructor(city, scene, tipo, fuori = () => false) {
    super(city, scene);
    const T = TIPI[tipo];
    Object.assign(this, { tipo, T, fuori, barca: true, dietro: true, lontana: true, eye: T.eye, muso: T.muso || 0, chase: T.chase, t: 0, riprova: 0, slip: 0 });
    const parti = MODELLI[tipo](this.model.root);
    this.remi = parti?.remi;
    this.vele = parti?.vele;
    this.sbandamento = 0;
    const posto = POSTI[tipo]();
    this.cabin = posto.root;
    this.wheel = posto.wheel;
    this.scia = scia(scene, T, (x, z) => this.bagnato(x, z));
    this.collare = collare(scene, tipo, T);
    this.mare = mareAlto(scene);
    luciDiBordo(this.model.root, T, tipo);
    Object.assign(this, { skids: !!T.sbanda, drift: 0, loose: 0, scivolata: 0, ruota: null, rate: 0 });
    Object.assign(this, { volo: null, visto: null, salita: 0, picco: 0, becco: 0, rollio: 0, su: 0, vsu: 0, vbecco: 0, vrollio: 0, freno: 0, cresta: 0, corsa: 0, prossimo: 12 });
  }

  // c'è acqua in questo punto?
  bagnato(x, z) {
    const city = this.city;
    if (!city.areas.length) return this.fuori(x, z);
    if (city.molo?.(x, z) || city.duro?.(x, z) || city.argine?.(x, z, this.tipo)) return false;
    if (acquaCitta(city)(x, z)) return true;
    // verso il bordo dei dati i poligoni finiscono prima del disegno: lì vale la carta
    const t = city.terrain, orlo = Math.min(x - t.x0, z - t.z0, t.x0 + (t.nx - 1) * t.cell - x, t.z0 + (t.nz - 1) * t.cell - z);
    return orlo < 80 && this.fuori(x, z);
  }

  quota(x, z) {
    const city = this.city, sotto = city.sottoPontili ?? city.ground ?? city.height;
    return sotto(x, z) + 0.12;
  }

  // l'acqua più vicina, al largo quanto basta: cerchi sempre più grandi
  vicina(x, z, max) {
    const stretto = this.city.areas.length ? Math.max(4, this.T.largo * 2) : 60;
    // portati lontano si vuole il mare o un lago, non la prima pozza
    const libero = (px, pz) => {
      const largo = Math.hypot(px - x, pz - z) > 1500 ? 300 : stretto;
      return this.bagnato(px, pz) && this.bagnato(px + largo, pz) && this.bagnato(px - largo, pz) && this.bagnato(px, pz + largo) && this.bagnato(px, pz - largo);
    };
    if (libero(x, z)) return { x, z };
    for (let r = 8; r <= max; r += Math.max(8, r * 0.05)) {
      const n = Math.min(360, Math.max(12, Math.ceil(r * Math.PI * 2 / Math.max(10, r * 0.05))));
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
        if (libero(px, pz)) return { x: px, z: pz };
      }
    }
    return null;
  }

  // la prua dalla parte dove c'è più acqua davanti
  rotta(h) {
    let meglio = h, punti = -1;
    for (let k = 0; k < 16; k++) {
      const a = h + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8, passo = this.city.areas.length ? 8 : 40;
      let d = 0;
      while (d < passo * 40 && this.bagnato(this.x + Math.sin(a) * (d + passo), this.z + Math.cos(a) * (d + passo))) d += passo;
      if (d > punti) { punti = d; meglio = a; }
    }
    return meglio;
  }

  // se sotto non c'è acqua ci si sposta sulla più vicina
  // "max": fin dove cercare. Lontano solo alla partenza: rifarlo mentre si naviga fermerebbe il gioco
  assetta(max = 600) {
    if (this.bagnato(this.x, this.z) || this.t < this.riprova) return;
    const q = this.vicina(this.x, this.z, max);
    if (!q) { this.riprova = this.t + 2; return; }
    if (Math.hypot(q.x - this.x, q.z - this.z) > 1500) this.message = 'Qui vicino non c’è acqua navigabile: ti porto alla più vicina';
    this.x = q.x; this.z = q.z;
    this.heading = this.rotta(this.heading);
    this.speed = 0;
  }

  place(x, z, heading) {
    Object.assign(this, { x, z, heading, speed: 0, steer: 0, lean: 0, slip: 0, riprova: 0, drift: 0, loose: 0, scivolata: 0, ruota: null, rate: 0 });
    this.assetta(70000);
    if (!heading) this.heading = this.rotta(0);        // partenza dal menu: la prua al largo
    this.lascia();
    this.sync(0);
  }

  lascia() {
    this.scia?.azzera();
    this.collare?.nascondi();
    this.mare.nascondi();
    this.volo = null;
    this.visto = null;
    this.picco = this.su = this.vsu = this.vbecco = this.vrollio = this.freno = 0;
  }

  // com'è l'acqua qui, per il mare in rilievo
  sonda() {
    const city = this.city, citta = city.areas.length > 0;
    return {
      // il rilievo è solo del mare: fiumi, laghi e canali di paese restano piatti
      acqua: (x, z) => this.bagnato(x, z) && !(citta && city.onRoad?.(x, z)) ,
      quota: (x, z) => this.quota(x, z) - 0.02,
      // la laguna di Barbana è riparata
      riparo: (x, z) => city.scoglio?.(x, z) ? 0 : citta && city.luogo === 'grado' ? 0.08 + 0.92 * Math.max(0, Math.min(1, (z + 1150) / 300)) : 1,
    };
  }

  // a vela: l'andatura che il vento consente con la tela data dalla leva (0..1; negativa = motorino
  // indietro), e le vele e lo sbandamento che ne vengono
  veleggia_(tela, dt) {
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const prua = Math.max(-1, Math.min(1, -(fx * vento.x + fz * vento.z))), gradi = Math.acos(prua) * 180 / Math.PI;
    const lato = vento.x * fz - vento.z * fx >= 0 ? 1 : -1;          // il fianco sottovento
    const forza = Math.max(4, Math.min(12, vento.ms)), quanta = Math.max(0, tela);
    this.vele?.(Math.max(0.09, Math.min(1.35, (gradi - 30) / 110)), lato, quanta);
    const sbanda = -lato * Math.sin(gradi * Math.PI / 180) * Math.min(0.32, forza / 32) * quanta;
    this.sbandamento += (sbanda - this.sbandamento) * Math.min(1, 1.5 * dt);
    if (tela <= 0) return tela * 7;
    const conVento = Math.min(8, 2.4 + 0.55 * forza) * rende(gradi), motore = 1.5;      // un motorino ausiliario: non si resta mai fermi
    if (conVento < motore && this.t - (this.avviso ?? -30) > 25) { this.avviso = this.t; this.message = 'Contro vento le vele non portano: poggia di lato (intanto spinge il motorino)'; }
    return Math.max(conVento, motore) * tela;
  }

  alMare() {
    const city = this.city;
    return city.areas.length ? !!city.mare : city.ground(this.x, this.z) < 2;
  }

  update(dt, input) {
    this.assetta();
    const T = this.T, v = this.speed;
    const andature = VELOCITA[this.tipo]?.[input.slow ? 'piano' : 'vera'];
    const [piena, turbo] = andature ?? T.passo;
    // l'andatura voluta: dalla manetta (negativa = indietro), oppure da tasti e levetta
    const [spinta, maxRetro] = T.retro;
    const manetta = input.manetta !== undefined && A_LEVA.includes(this.tipo) ? input.manetta : undefined;
    let voluta = input.brake ? -maxRetro
      : manetta !== undefined ? manetta * turbo
      : input.pedal ? (input.sprint ? turbo : piena * (input.gas ?? 1)) : 0;
    if (this.tipo === 'vela') voluta = this.veleggia_(manetta ?? (input.brake ? -0.2 : input.pedal ? 1 : 0), dt);
    let next = v;
    if (voluta > v) {
      // motore avanti (o, se si andava indietro, l'acqua e il motore che fermano)
      const su = v < 0 ? spinta : Math.max(0.5, turbo * T.spinta * (1 - v / (turbo * 1.15)));
      next = Math.min(voluta, v + su * dt);
    } else if (v > 0) {
      // non ci sono freni: l'acqua rallenta, di più quando si va forte; col motore indietro prima
      next = Math.max(Math.max(0, voluta), v - (T.frena[0] + T.frena[1] * v * v + (voluta < 0 ? spinta : 0)) * dt);
    } else next = Math.max(voluta, v - spinta * 0.6 * dt);
    this.speed = next;
    if (this.volo) next = v;                  // in aria l'elica non spinge e l'acqua non frena
    this.speed = next;
    this.steer += (input.steer - this.steer) * Math.min(1, 5 * dt);
    // il timone vuole acqua che scorre; un filo di manovra resta anche da fermi
    const presa = Math.min(1, 0.25 + Math.abs(next) / 4) * (next < -0.1 ? -1 : 1);
    const yaw = this.steer * T.giro * presa / (1 + Math.max(0, Math.abs(next) - 14) / 30);
    let rotta = this.heading;
    if (T.sbanda && !this.volo) {
      // derapata (DERAPA o barra spaziatrice): la poppa parte di lato e la barca continua per inerzia
      const da = this.heading;
      rotta = slide(this, dt, input, yaw, T.sbanda);
      // in acqua la rotazione ha inerzia: in derapata (e finché non si è richiusa) parte e si ferma
      // per gradi. La direzione in cui si va resta quella di slide()
      if (dt > 0 && (this.loose || this.ruota !== null)) {
        const voluta = (this.heading - da) / dt;
        this.ruota ??= this.rate;
        this.ruota += (voluta - this.ruota) * Math.min(1, 6 * dt);
        const scarto = da + this.ruota * dt - this.heading;
        this.heading += scarto;
        if (this.loose) this.drift = Math.max(-T.sbanda.max, Math.min(T.sbanda.max, this.drift + scarto));
        else if (Math.abs(voluta - this.ruota) < 0.02) this.ruota = null;
      }
      if (dt > 0) this.rate = (this.heading - da) / dt;
      const prima = this.scivolata;
      this.scivolata = this.loose && Math.abs(this.drift) > 0.25 && this.speed > 3 ? prima + this.speed * dt : 0;
      if (!this.scivolata && prima > 15) this.message = `Derapata di ${Math.round(prima)} metri, ${(Math.round(prima) * 10).toLocaleString('it-IT')} punti`;
    } else if (this.volo && this.ruota !== null) {
      // saltando in derapata lo scafo continua a girare per inerzia, la rotta non cambia
      this.ruota *= Math.exp(-0.7 * dt);
      this.heading += this.ruota * dt;
      this.drift = Math.max(-T.sbanda.max, Math.min(T.sbanda.max, this.drift + this.ruota * dt));
      this.rate = this.ruota;
      rotta = this.heading - this.drift;
    } else {
      this.heading -= yaw * dt * (this.volo ? 0.2 : 1);
      this.rate = -yaw * (this.volo ? 0.2 : 1);
      rotta = this.heading - this.drift;
    }
    // in virata lo scafo scarroda verso l'esterno
    this.slip += (this.steer * T.deriva * Math.min(1, Math.abs(next) / 14) - this.slip) * Math.min(1, 2 * dt);
    this.muovi(dt, rotta);
    this.sync(dt);
  }

  // quanti punti attorno allo scafo (centro, prua e poppa, fianchi) hanno l'acqua sotto
  asciutto(x, z, verso) {
    const T = this.T, fx = Math.sin(this.heading), fz = Math.cos(this.heading), m = T.lungo / 2, l = T.largo / 2 + 0.6;
    let n = 0;
    for (const [a, b] of [[0, 0], [verso * (m + 1), 0], [verso * m, l * 0.7], [verso * m, -l * 0.7], [0, l], [0, -l], [-verso * m * 0.8, 0]])
      if (!this.bagnato(x + fx * a + fz * b, z + fz * a - fx * b)) n++;
    return n;
  }

  muovi(dt, rotta = this.heading) {
    const via = rotta + this.slip, dx = Math.sin(via) * this.speed * dt, dz = Math.cos(via) * this.speed * dt;
    if (!dx && !dz) return;
    const verso = Math.sign(this.speed);
    // si guarda il punto d'arrivo tutto attorno allo scafo; a ogni passo al massimo 2 m. Se si è già
    // troppo vicini a riva (una partenza stretta) ci si può muovere, purché non si vada peggio
    const passi = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 2));
    const gia = this.asciutto(this.x, this.z, verso);
    const libero = (x, z) => this.bagnato(x, z) && this.asciutto(x, z, verso) <= gia;
    for (let i = 0; i < passi; i++) {
      const x = this.x + dx / passi, z = this.z + dz / passi;
      let q = libero(x, z) ? [x, z] : null;
      // di striscio si scivola lungo la riva
      if (!q && libero(x, this.z)) { q = [x, this.z]; this.speed *= 1 - Math.min(0.5, dt); }
      if (!q && libero(this.x, z)) { q = [this.x, z]; this.speed *= 1 - Math.min(0.5, dt); }
      if (!q) {
        // di muso: si rimbalza piano; se si è incastrati lo si fa comunque uscire a marcia indietro
        if (Math.abs(this.speed) > 3) this.message = 'La riva: indietro piano';
        this.speed = -this.speed * 0.15;
        this.loose = this.drift = 0;
        return;
      }
      this.distance += Math.hypot(q[0] - this.x, q[1] - this.z);
      [this.x, this.z] = q;
    }
  }

  // lo scafo insegue l'assetto voluto dall'acqua: ritarda un poco, passa oltre e torna
  molleggia(q, dt) {
    const [alza, beccheggia, rolla, smorza] = MOLLE[this.tipo];
    const passi = Math.ceil(dt * 60), h = dt / passi;
    for (let i = 0; i < passi; i++)
      for (const [k, vk, meta, w] of [['su', 'vsu', q.y, alza], ['becco', 'vbecco', q.becco, beccheggia], ['rollio', 'vrollio', q.rollio, rolla]]) {
        this[vk] += (w * w * (meta - this[k]) - 2 * smorza * w * this[vk]) * h;
        this[k] += this[vk] * h;
      }
    // per quanto molleggi, lo scafo non sparisce sotto l'acqua e non resta per aria
    const su = Math.max(q.y - 0.45, Math.min(q.y + 0.6, this.su));
    if (su !== this.su) { this.su = su; this.vsu *= 0.5; }
  }

  // Il galleggiamento: piano lo scafo segue l'acqua che ha sotto (prua, poppa e fianchi). Uno scafo
  // planante lanciato invece ha peso: sta sulle creste senza scendere in ogni cavo, taglia quelle
  // che gli vengono addosso, si stacca e ricade battendo. Quanto salta dipende da come le prende:
  // di prua e veloce vola alto, di fianco o col mare calmo sono colpi brevi
  galleggia(dt) {
    const T = this.T, mare = this.mare, x = this.x, z = this.z;
    const city = this.city, g = city.girevole;
    // sotto il ponte niente salti e la telecamera si abbassa; il battello lo fa aprire
    const coperto = city.sottoPonte?.(x, z);
    if (coperto) this.volo = null;
    this.chase = coperto && !ALBERATE.includes(this.tipo) ? { dist: 6, height: 1.5 } : T.chase;
    if (g && ALBERATE.includes(this.tipo) && Math.hypot(x - g.x, z - g.z) < 90) {
      g.chiesto = performance.now();
      if (g.aperto < 0.97 && Math.hypot(x - g.x, z - g.z) < 45) this.message = 'Il ponte girevole si sta aprendo';
    }
    if (this.alMare()) mare.segui(x, z, this.sonda());
    else mare.nascondi();
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading), m = T.lungo * 0.36, l = T.largo * 0.45;
    const prua = mare.sopra(x + fx * m, z + fz * m), poppa = mare.sopra(x - fx * m, z - fz * m);
    const destro = mare.sopra(x + fz * l, z - fx * l), sinistro = mare.sopra(x - fz * l, z + fx * l);
    // lo scafo sta appoggiato sulla media di quello che ha sotto: centro, prua, poppa e fianchi
    const onda = (2 * mare.sopra(x, z) + prua + poppa + destro + sinistro) / 6;
    // beccheggio e rollio dell'acqua (x positiva = prua giù)
    const becco = -Math.atan2(prua - poppa, m * 2), rollio = Math.atan2(destro - sinistro, l * 2);
    const v = Math.abs(this.speed);
    let y = onda, ripido = becco, fianco = rollio;
    if (this.volo) {
      const q = this.volo;
      // in cima al salto lo scafo resta appeso un attimo, poi il muso cade
      q.vy -= 9.81 * (Math.abs(q.vy) < 1.8 ? 0.5 : 1) * dt;
      q.y += q.vy * dt;
      // un'onda che sale sotto la carena la porta su: non la si attraversa
      if (q.y < onda - 0.35) q.y = onda - 0.35;
      q.becco += dt * (q.vy < 0 ? 0.24 + Math.min(0.18, -q.vy * 0.05) : 0.12);   // x positiva = prua giù
      q.rollio += q.giro * dt;
      // allo stacco la prua si alza in un attimo, non di scatto
      if (q.vy > 0 && q.prua !== undefined) q.becco += (q.prua - q.becco) * Math.min(1, 7 * dt);
      y = q.y; ripido = q.becco; fianco = q.rollio;
      if (q.vy < 0 && q.y <= onda) {
        // l'acqua non è un muro: il colpo passa alle molle (lo scafo affonda, la prua si immerge,
        // poi la spinta dell'acqua lo rimette su) e la velocità cala un poco alla volta
        const urto = -q.vy, storto = Math.abs(q.rollio - rollio);
        const muso = q.becco - becco > 0.09 && urto > 3.2;          // di muso: la prua entra per prima
        if (urto > 2) {
          const persa = Math.min(muso ? 0.28 : 0.22, (urto - 2) * 0.025 + storto * 0.18 + (muso ? 0.08 : 0));
          this.freno += -Math.log(1 - persa);
        }
        Object.assign(this, { su: q.y, becco: q.becco, rollio: q.rollio, vsu: -urto * (muso ? 0.45 : 0.35), vbecco: urto * (muso ? 0.12 : 0.05), vrollio: q.giro * 0.5 });
        if (urto > 3.5 && !muso) this.message = storto > 0.3 ? 'Ammaraggio storto!' : 'Bel salto!';
        if (urto > 0.9) this.scia.tonfo(x, onda + this.quota(x, z), z, Math.max(2, urto * 1.4));
        if (muso) {
          const px = x + fx * T.lungo * 0.4, pz = z + fz * T.lungo * 0.4;
          this.scia.tonfo(px, mare.sopra(px, pz) + this.quota(px, pz) + 0.3, pz, urto * 1.5);
        }
        this.volo = null;
        this.ammarato = this.t;
        this.picco = this.salita = 0;
        this.visto = this.cresta = onda;
      }
    } else if (dt > 0 && T.salto) {
      // quanto in fretta sale l'acqua sotto lo scafo
      if (this.visto === null) Object.assign(this, { su: onda, cresta: onda, salita: 0, picco: 0 });
      const sale = this.visto === null ? 0 : (onda - this.visto) / dt;
      this.salita += (Math.max(-8, Math.min(8, sale)) - this.salita) * Math.min(1, 14 * dt);
      this.picco = this.salita > 0 ? Math.max(this.picco, this.salita) : 0;
      const lancio = Math.max(0, Math.min(1, (this.speed - 8) / 9));             // 0 piano, 1 in planata
      // il peso: lanciato, lo scafo resta all'altezza delle creste e risponde in ritardo all'acqua
      this.cresta = Math.max(onda, this.cresta - 0.3 * dt);
      y = onda + (this.cresta - onda) * 0.7 * lancio;
      ripido = becco * (1 - 0.4 * lancio);
      fianco = rollio * (1 - 0.35 * lancio);
      // l'onda grande: passata la parte più ripida lo scafo tira dritto e l'acqua gli manca sotto
      const slancio = Math.min(3.6, this.picco * T.salto * 1.1 * lancio);
      const onda_presa = slancio > 0.9 && this.salita < this.picco * 0.7;
      // il mare corto, troppo fitto per essere disegnato: ogni tanti metri un colpo sotto la carena,
      // più forte col vento; non nei fiumi, al riparo o in laguna
      let colpo = 0;
      this.corsa += Math.max(0, this.speed) * dt;
      if (this.corsa > this.prossimo) {
        this.corsa = 0;
        this.prossimo = 11 + Math.random() * 19;
        if (lancio > 0.3 && this.alMare()) colpo = (1.2 + stato.forza.value) * lancio * (0.75 + Math.random() * 0.5) * this.sonda().riparo(x, z);
      }
      // il colpo piccolo scuote lo scafo senza staccarlo: la prua si alza e ricade
      if (colpo > 0 && colpo <= 2) {
        this.vsu += colpo * 0.45;
        this.vbecco -= colpo * 0.08;
        this.vrollio += (Math.random() - 0.5) * colpo * 0.2;
      }
      if ((onda_presa || colpo > 2) && this.t - (this.ammarato ?? 0) > 0.22) {
        const vy = Math.max(onda_presa ? slancio : 0, colpo);
        this.volo = { y: this.su, vy, becco: this.becco, prua: Math.min(-0.03 - vy * 0.035, becco * 1.3), rollio: this.rollio, giro: -rollio * 0.5 + (Math.random() - 0.5) * 0.12 };
        this.picco = 0;
      }
    }
    this.visto = onda;
    if (!this.volo && this.freno > 0) {
      const tolto = this.freno * Math.min(1, 2.2 * dt);
      this.speed *= Math.exp(-tolto);
      this.freno -= tolto;
    }
    return { y, becco: ripido, rollio: fianco, v };
  }

  sync(dt) {
    this.t += dt;
    const T = this.T, t = this.t, grande = this.tipo === 'battello';
    const q = this.galleggia(dt), v = q.v;
    const calma = grande ? 0.01 : 0.02;          // appena un respiro: a muovere la barca è l'onda
    // l'inclinazione pesa meno sulla barca grande
    const pesa = grande ? 0.8 : 1, meta = { y: q.y, becco: q.becco * pesa, rollio: q.rollio * pesa };
    const volo = this.volo;
    if (volo) Object.assign(this, { su: volo.y, becco: volo.becco, rollio: volo.rollio, vsu: 0, vbecco: 0, vrollio: 0 });
    else if (!dt) Object.assign(this, { su: meta.y, becco: meta.becco, rollio: meta.rollio });
    else this.molleggia(meta, dt);
    const y = this.quota(this.x, this.z) + this.su - (grande ? 0.2 : this.tipo === 'motoscafo' ? 0.12 : 0.07) + Math.sin(t * 1.7 + this.x * 0.11) * calma * 0.4;
    this.object.position.set(this.x, y, this.z);
    this.object.rotation.set(0, this.heading, 0);
    const piana = Math.min(1, v / 12);
    this.lean += (this.steer * T.piega * piana - this.lean) * Math.min(1, 3 * dt);
    this.model.root.rotation.set(
      -T.prua * Math.min(1, v / 8) * (1.2 - piana * 0.6) + this.becco + Math.sin(t * 1.3) * calma * 0.1, 0,
      this.lean + this.rollio + this.sbandamento + Math.sin(t * 1.9 + 1) * calma * (grande ? 0.08 : 0.3) * (1 - piana));
    if (this.remi) this.remi(this.distance / 2.6, v > 0.1 ? 1 : 0);
    if (this.wheel) this.wheel.rotation.z = -this.steer * 1.4;
    if (!dt) return;
    const px = this.x - Math.sin(this.heading) * T.lungo * 0.45, pz = this.z - Math.cos(this.heading) * T.lungo * 0.45;
    // in città la superficie dell'acqua sta 10 cm sopra il suolo (js/linee.js): la scia va più su, sennò sparisce sotto
    const city = this.city, piano = (a, b) => city.areas.length ? (city.sottoPontili ?? city.height)(a, b) + 0.18 : this.quota(a, b);
    // in volo non si lascia scia; le gocce già in aria continuano a cadere
    const sopra = (a, b) => this.mare.sopra(a, b);
    // nei saltelli la scia non si interrompe: si stacca solo nei salti veri
    const alta = this.volo && this.volo.y - sopra(this.x, this.z) > 0.45;
    this.scia.segna(dt, px, piano(px, pz), pz, alta ? 0 : v, this.heading, sopra, alta ? 0 : this.drift);
    // un saltello di pochi centimetri non stacca la schiuma
    if (this.volo && this.volo.y - sopra(this.x, this.z) > 0.1) this.collare.nascondi();
    else {
      const base = piano(this.x, this.z) - 0.04;
      this.collare.segna(dt, this.x, this.z, this.heading, v, (a, b) => base + sopra(a, b));
    }
  }
}

// ---- la scia: schiuma ribollente dietro la poppa, le due onde che si aprono a V e gli spruzzi.
// Tutto disegnato dalla scheda video su un nastro di pochi triangoli, senza immagini da caricare.
const SCIA_VS = `
attribute vec4 dati;          // di traverso (-1..1), metri percorsi, mezza larghezza, intensità
attribute vec2 eta;           // età (0..1), metri dalla testa della scia
varying vec4 vDati;
varying vec2 vEta;
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
void main() {
  vDati = dati; vEta = eta;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  // un filo più avanti (stesso punto sullo schermo), sennò le onde la tagliano a gradini
  float via = length(mvPosition.xyz);
  mvPosition.xyz *= max(via - 0.3, via * 0.9) / max(via, 0.001);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;
// La trama della schiuma: una piccola immagine calcolata una volta sola, che si ripete senza
// giunte. r = merletto di bolle, g = macchie morbide. (Il rumore calcolato a celle nello shader,
// tagliato a soglia, faceva dei quadrati: qui i bordi sono tondi e l'immagine si sfuma da sola.)
let tramaFatta = null;
function trama() {
  if (tramaFatta) return tramaFatta;
  const N = 256, dati = new Uint8Array(N * N * 4);
  let seme = 7;
  const caso = () => (seme = (seme * 16807) % 2147483647) / 2147483647;
  // celle tonde (la distanza dai due punti più vicini), ripetibili
  const celle = n => {
    const p = Array.from({ length: n * n }, () => [caso(), caso()]);
    return (x, y) => {
      const i = Math.floor(x * n), j = Math.floor(y * n);
      let a = 9, b = 9;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const [px, py] = p[((j + dj + n) % n) * n + (i + di + n) % n];
        const d = Math.hypot(x * n - (i + di + px), y * n - (j + dj + py));
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      return [a, b];
    };
  };
  const grosse = celle(9), piccole = celle(23), m1 = celle(5), m2 = celle(11), s1 = celle(7);
  const liscio = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    // si storce un poco, sennò le celle si riconoscono
    const [w] = s1(i / N, j / N), x = (i / N + 0.04 * w + 1) % 1, y = (j / N - 0.04 * w + 1) % 1;
    const [a, b] = grosse(x, y), [c, d] = piccole(x, y);
    const merletto = 0.6 * (1 - liscio(0.0, 0.45, b - a)) + 0.4 * (1 - liscio(0.0, 0.5, d - c));
    const macchie = 1 - Math.min(1, m1(x, y)[0] * 0.65 + m2(y, x)[0] * 0.45);
    dati.set([merletto * 255, liscio(0.1, 0.8, macchie) * 255, 0, 255], (j * N + i) * 4);
  }
  const t = new THREE.DataTexture(dati, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return tramaFatta = t;
}

const SCIA_FS = `
varying vec4 vDati;
varying vec2 vEta;
uniform float uTempo, uAttacco;
uniform sampler2D uTrama;
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  float u = vDati.x, s = vDati.y, w = vDati.z, forza = vDati.w, a = abs(u);
  vec2 m = vec2(u * w, s);                                   // metri: la schiuma resta ferma sull'acqua
  mat2 gira = mat2(0.80, 0.60, -0.60, 0.80);
  float chiazze = texture2D(uTrama, gira * m / 9.0 + vec2(0.0, uTempo * 0.015)).g;
  float bolle = texture2D(uTrama, m / 3.2 + vec2(uTempo * 0.05, -uTempo * 0.11)).r;
  float fini = texture2D(uTrama, gira * m / 1.3 - vec2(uTempo * 0.16, uTempo * 0.09)).r;
  float grana = bolle * 0.6 + fini * 0.4;
  float giovane = clamp(1.0 - vEta.x, 0.0, 1.0);
  // il ribollio delle eliche: pieno e sfumato a poppa, poi un merletto sempre più rado
  float centro = 1.0 - smoothstep(0.05, 0.55 + 0.2 * (chiazze - 0.5), a);
  float rado = smoothstep(0.0, 0.45, vEta.x);
  float schiuma = centro * giovane * mix(0.6 + 0.4 * grana + 0.3 * chiazze, smoothstep(0.15, 0.9, grana) * smoothstep(0.1, 0.75, chiazze) * 1.3, rado);
  // le due onde a V: un filo morbido, mosso
  float storto = (texture2D(uTrama, vec2(s / 17.0, u > 0.0 ? 0.25 : 0.75)).g - 0.5) * 0.12;
  float cresta = exp(-pow((a - 0.82 + storto) / 0.085, 2.0));
  float onda = cresta * (0.3 + 0.7 * grana) * pow(giovane, 0.7);
  float seconda = exp(-pow((a - 0.56 + storto) / 0.07, 2.0)) * grana * giovane * 0.35;
  float bianco = clamp(max(schiuma, max(onda, seconda)) * forza, 0.0, 1.0);
  // l'acqua piena d'aria, più chiara, dove è passato lo scafo
  float aria = (1.0 - smoothstep(0.1, 0.7, a)) * giovane * giovane * forza * 0.4;
  // i bordi del nastro e la coda svaniscono
  float alfa = max(bianco * 0.85, aria) * (1.0 - smoothstep(0.9, 1.0, a));
  // nasce sotto lo scafo e prende corpo poco a poco, con un bordo frastagliato: niente righe dritte
  alfa *= smoothstep(0.0, uAttacco, vEta.y + (chiazze - 0.5) * 2.2 + (grana - 0.5) * 1.2 - a * 0.6);
  if (alfa < 0.01) discard;
  vec3 colore = mix(vec3(0.34, 0.66, 0.68), vec3(0.90, 0.95, 0.96), clamp(bianco / max(alfa, 0.001), 0.0, 1.0));
  gl_FragColor = vec4(colore, alfa);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

function scia(scene, T, bagnato) {
  const N = 60, C = 13, VITA = 6, largo = T.largo, tempo = { value: 0 };
  const pos = new Float32Array(N * C * 3), dati = new Float32Array(N * C * 4), eta = new Float32Array(N * C * 2), idx = [];
  for (let i = 0; i + 1 < N; i++)
    for (let k = 0, a = i * C; k + 1 < C; k++, a++) idx.push(a, a + 1, a + C + 1, a, a + C + 1, a + C);
  const g = new THREE.BufferGeometry();
  const attributo = (nome, a, n) => g.setAttribute(nome, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
  attributo('position', pos, 3); attributo('dati', dati, 4); attributo('eta', eta, 2);
  g.setIndex(idx);
  g.setDrawRange(0, 0);
  const materiale = new THREE.ShaderMaterial({ vertexShader: SCIA_VS, fragmentShader: SCIA_FS, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTempo: tempo, uTrama: { value: trama() }, uAttacco: { value: T.lungo * 0.6 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const mesh = new THREE.Mesh(g, materiale);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  scene.add(mesh);
  const spruzzi = T.spruzzi ? gocce(scene, T) : null;
  let punti = [], metri = 0;
  return {
    azzera() { punti = []; g.setDrawRange(0, 0); spruzzi?.azzera(); },
    tonfo(x, y, z, urto) { spruzzi?.tonfo(x, y, z, urto); },
    segna(dt, poppaX, y, poppaZ, v, rotta, onda, sbanda) {
      tempo.value = (tempo.value + dt) % 600;
      // la scia nasce sotto lo scafo, un po' avanti rispetto alla poppa
      const x = poppaX + Math.sin(rotta) * T.lungo * 0.25, z = poppaZ + Math.cos(rotta) * T.lungo * 0.25;
      for (const p of punti) p.eta += dt;
      // un salto (si entra o si esce da una città, cambiano le coordinate): si ricomincia
      if (punti[0] && Math.hypot(x - punti[0].x, z - punti[0].z) > 60) this.azzera();
      if (punti[0]) metri = (metri + Math.hypot(x - punti[0].x, z - punti[0].z)) % 2000;
      const forza = Math.min(1, Math.max(0, v - 0.4) / 7);
      // il primo punto segue la poppa, gli altri restano dove sono
      // (la testa ha sempre età zero: se invecchiava da fermi, alla partenza il nastro era largo decine di metri)
      if (!punti[0] || (punti[1] ? Math.hypot(x - punti[1].x, z - punti[1].z) > Math.max(1.2, v * 0.12) : v > 0.5)) {
        // fin dove c'è acqua ai due lati: lì il nastro si stringe, non sale sulla riva
        const lato = verso => {
          let fin = 0;
          for (const d of [1.5, 3, 5, 8, 12]) {
            if (!bagnato(x + Math.cos(rotta) * d * verso, z - Math.sin(rotta) * d * verso)) return fin;
            fin = d;
          }
          return Infinity;
        };
        punti.unshift({ x, y, z, eta: 0, forza, s: metri, dx: lato(1), sx: lato(-1) });
      } else Object.assign(punti[0], { x, y, z, eta: 0, forza, s: metri });
      while (punti.length > N || punti.length && punti.at(-1).eta > VITA) punti.pop();
      let dietro = 0;
      for (let i = 0; i < punti.length; i++) {
        if (i) dietro += Math.hypot(punti[i].x - punti[i - 1].x, punti[i].z - punti[i - 1].z);
        const p = punti[i], a = punti[Math.max(0, i - 1)], b = punti[Math.min(punti.length - 1, i + 1)];
        const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, sx = -(b.z - a.z) / l, sz = (b.x - a.x) / l;
        const w = largo * 0.55 + p.eta * (0.9 + largo * 0.45), vecchio = i === punti.length - 1 ? 1 : p.eta / VITA;
        for (let k = 0; k < C; k++) {
          const u = k / (C - 1) * 2 - 1, fuori = u < 0 ? -Math.min(-w * u, p.sx) : Math.min(w * u, p.dx), px = p.x + sx * fuori, pz = p.z + sz * fuori, n = i * C + k, su = onda(px, pz);
          pos.set([px, p.y + (su ? su + 0.04 : 0), pz], n * 3);
          dati.set([u, p.s, w, p.forza], n * 4);
          eta[n * 2] = vecchio;
          eta[n * 2 + 1] = dietro;
        }
      }
      for (const a of Object.values(g.attributes)) a.needsUpdate = true;
      g.setDrawRange(0, Math.max(0, punti.length - 1) * 6 * (C - 1));
      spruzzi?.segna(dt, poppaX, y, poppaZ, v, rotta, onda, sbanda);
    },
  };
}

// La schiuma e l'ombra dove lo scafo entra in acqua: senza, la barca sembrava appoggiata su un
// vetro, tagliata da una riga dritta. Da ferma è un filo appena mosso; in corsa si allarga, di più
// ai baffi di prua e a poppa. SAGOME: [z, mezza larghezza] dello scafo al pelo dell'acqua.
const SAGOME = {
  motoscafo: [[-2.65, 0.96], [-1.6, 1.08], [0, 1.1], [1.3, 0.9], [2.3, 0.46], [2.85, 0.02]],
  acquascooter: [[-1.52, 0.5], [-0.6, 0.6], [0.4, 0.57], [1.2, 0.35], [1.65, 0.02]],
  offshore: [[-5.62, 1.3], [-3.5, 1.38], [-0.5, 1.34], [2.2, 1.02], [4.6, 0.5], [6.35, 0.02]],
  vela: [[-4.2, 0.98], [-2.6, 1.24], [-0.2, 1.3], [2, 0.98], [3.5, 0.48], [4.3, 0.02]],
  remi: [[-2.22, 0.47], [-1.3, 0.67], [0, 0.74], [1.2, 0.57], [2.15, 0.02]],
  battello: [[-9.25, 2.25], [-6, 2.55], [0, 2.6], [5, 2.25], [8, 1.25], [9.6, 0.05]],
};
const COLLARE_VS = `
attribute vec4 dati;          // metri fuori dallo scafo, di lato, lungo, posizione da poppa (0) a prua (1)
varying vec4 vDati;
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
void main() {
  vDati = dati;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float via = length(mvPosition.xyz);
  mvPosition.xyz *= max(via - 0.22, via * 0.9) / max(via, 0.001);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;
const COLLARE_FS = `
varying vec4 vDati;
uniform float uTempo, uScorre, uPiana, uBordo;
uniform sampler2D uTrama;
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  float d = vDati.x, zeta = vDati.w;
  if (d < -0.12) discard;                        // dentro lo scafo
  vec2 m = vec2(vDati.y, vDati.z + uScorre);
  float bolle = texture2D(uTrama, m / 2.6 + vec2(uTempo * 0.05, 0.0)).r;
  float macchie = texture2D(uTrama, m / 6.0 - vec2(0.0, uTempo * 0.04)).g;
  float grana = bolle * 0.55 + macchie * 0.45;
  float fuori = max(d, 0.0);
  float prua = smoothstep(0.55, 0.95, zeta), poppa = 1.0 - smoothstep(-0.1, 0.3, zeta);
  float largo = (0.16 + uPiana * (0.22 + 0.45 * prua + 0.8 * poppa)) * uBordo;
  float schiuma = (1.0 - smoothstep(0.0, largo * (0.35 + 1.3 * grana), fuori)) * smoothstep(0.05, 0.6, grana + 0.25 * uPiana) * mix(0.8, 1.0, uPiana);
  float ombra = (1.0 - smoothstep(0.0, 0.75 * uBordo, fuori + (macchie - 0.5) * 0.3)) * 0.5;
  float alfa = schiuma * 0.92 + ombra * (1.0 - schiuma);
  if (alfa < 0.01) discard;
  gl_FragColor = vec4(mix(vec3(0.015, 0.09, 0.12), vec3(0.88, 0.94, 0.95), schiuma * 0.92 / alfa), alfa);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

function collare(scene, tipo, T) {
  const sagoma = SAGOME[tipo], coda = sagoma[0][0], punta = sagoma.at(-1)[0];
  const giro = [...sagoma.map(([z, w]) => [w, z]), ...sagoma.map(([z, w]) => [-w, z]).reverse()];
  // metri dal bordo dello scafo (negativi: dentro)
  const distanza = (x, z) => {
    let d = 1e9, dentro = false;
    for (let i = 0, j = giro.length - 1; i < giro.length; j = i++) {
      const [ax, az] = giro[i], [bx, bz] = giro[j], dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t));
      if (az > z !== bz > z && x < dx * (z - az) / dz + ax) dentro = !dentro;
    }
    return dentro ? -d : d;
  };
  const C = 17, R = 27, largo = Math.max(...sagoma.map(p => p[1])) + 0.5 + T.largo * 0.45;
  const da = coda - 0.6 - T.lungo * 0.25, a = punta + 0.4 + T.lungo * 0.08;
  const pos = new Float32Array(C * R * 3), dati = new Float32Array(C * R * 4), piano = [], idx = [];
  for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
    const x = (i / (C - 1) * 2 - 1) * largo, z = da + (a - da) * j / (R - 1);
    piano.push([x, z]);
    dati.set([distanza(x, z), x, z, (z - coda) / (punta - coda)], (j * C + i) * 4);
    if (i + 1 < C && j + 1 < R) { const n = j * C + i; idx.push(n, n + C, n + 1, n + 1, n + C, n + C + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('dati', new THREE.BufferAttribute(dati, 4));
  g.setIndex(idx);
  const U = { uTempo: { value: 0 }, uScorre: { value: 0 }, uPiana: { value: 0 }, uBordo: { value: tipo === 'battello' ? 1.8 : tipo === 'remi' ? 0.8 : 1 }, uTrama: { value: trama() } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: COLLARE_VS, fragmentShader: COLLARE_FS, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...U }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 1.5;
  mesh.visible = false;
  scene.add(mesh);
  return {
    nascondi() { mesh.visible = false; },
    segna(dt, x, z, rotta, v, quota) {
      U.uTempo.value = (U.uTempo.value + dt) % 600;
      U.uScorre.value = (U.uScorre.value + v * dt) % 312;          // multiplo delle misure della trama
      U.uPiana.value = Math.min(1, v / (T.lungo * 1.6 + 1));
      const fx = Math.sin(rotta), fz = Math.cos(rotta);
      // prua a +z, x a destra di chi guarda da prua: come i modelli
      for (let n = 0; n < piano.length; n++) {
        const [lato, avanti] = piano[n], px = x + fz * lato + fx * avanti, pz = z - fx * lato + fz * avanti;
        pos[n * 3] = px; pos[n * 3 + 1] = quota(px, pz); pos[n * 3 + 2] = pz;
      }
      g.attributes.position.needsUpdate = true;
      mesh.visible = true;
    },
  };
}

// gli spruzzi alzati a poppa quando si va forte: poche gocce che ricadono
// Gli spruzzi: gocce piccole che volano e ricadono, e sbuffi di acqua nebulizzata, sfumati e
// sfrangiati. Partono da dove lo scafo taglia l'acqua: ai fianchi della prua e a poppa.
function gocce(scene, T) {
  const N = 420, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), vita = new Float32Array(N).fill(1),
    misura = new Float32Array(N), tipo = new Float32Array(N), dura = new Float32Array(N).fill(1), seme = new Float32Array(N).map(() => Math.random());
  const g = new THREE.BufferGeometry();
  const attributo = (nome, a, n) => g.setAttribute(nome, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
  const pelo = new Float32Array(N);       // a che quota sta l'acqua sotto ogni goccia
  attributo('position', pos, 3); attributo('vita', vita, 1); attributo('misura', misura, 1); attributo('tipo', tipo, 1); attributo('seme', seme, 1); attributo('pelo', pelo, 1);
  const alto = { value: 800 };          // pixel in altezza dello schermo
  const materiale = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uAlto: alto },
    vertexShader: `attribute float vita, misura, tipo, seme, pelo;
      varying float vPelo;
      uniform float uAlto;
      varying float vVita, vTipo, vSeme, vSfuma;
      #include <common>
      #include <fog_pars_vertex>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vVita = vita; vTipo = tipo; vSeme = seme;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        // gli sbuffi si allargano invecchiando
        float largo = misura * (tipo > 0.5 ? 0.5 + 1.5 * vita : 1.0);
        // dove lo sbuffo tocca l'acqua sfuma; e lo si porta un filo avanti (stesso punto sullo
        // schermo), sennò il mare lo taglia di netto e sembra un cubetto
        vPelo = (position.y - pelo) / max(largo * 0.5, 0.01);
        float via = length(mvPosition.xyz);
        mvPosition.xyz *= max(via - largo * 0.8, via * 0.5) / max(via, 0.001);
        gl_Position = projectionMatrix * mvPosition;
        float punti = largo * projectionMatrix[1][1] * uAlto * 0.5 / max(-(modelViewMatrix * vec4(position, 1.0)).z, 0.5);
        // sotto i due pixel un punto è un quadratino: si tiene a due e si fa più tenue
        vSfuma = clamp(punti / 2.5, 0.2, 1.0) * smoothstep(0.6, 2.5, -mvPosition.z);
        gl_PointSize = vita < 1.0 ? clamp(punti, 2.5, 220.0) : 0.0;
        #include <logdepthbuf_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader: `varying float vVita, vTipo, vSeme, vSfuma, vPelo;
      #include <common>
      #include <fog_pars_fragment>
      #include <logdepthbuf_pars_fragment>
      float caso(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float grana(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(caso(i), caso(i + vec2(1, 0)), f.x), mix(caso(i + vec2(0, 1)), caso(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        #include <logdepthbuf_fragment>
        vec2 c = (gl_PointCoord - 0.5) * 2.0;
        float d = dot(c, c);
        if (d >= 1.0) discard;
        float a;
        if (vTipo > 0.5) {
          // nebbiolina: tonda ma sfrangiata, fitta al centro
          float g = grana(c * 2.2 + vSeme * 57.0) * 0.65 + grana(c * 5.5 - vSeme * 31.0) * 0.35;
          a = exp(-d * 1.8) * (1.0 - d) * smoothstep(0.15, 0.8, g) * (1.0 - vVita) * smoothstep(0.0, 0.12, vVita);
        } else a = (1.0 - smoothstep(0.15, 1.0, d)) * 0.85 * (1.0 - vVita * vVita);
        a *= vSfuma * smoothstep(0.0, 0.8, vPelo + 0.5 - c.y);
        if (a < 0.015) discard;
        gl_FragColor = vec4(mix(vec3(0.72, 0.82, 0.86), vec3(0.98), 1.0 - d), a);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }` });
  const nuvola = new THREE.Points(g, materiale);
  nuvola.frustumCulled = false;
  nuvola.renderOrder = 3;
  nuvola.onBeforeRender = renderer => { alto.value = renderer.domElement.height; };
  scene.add(nuvola);
  let prossima = 0, restoGocce = 0, restoNebbia = 0, restoDeriva = 0;
  const butta = (x, y, z, vx, vy, vz, grande, nebbia, secondi) => {
    const i = prossima = (prossima + 1) % N;
    pelo[i] = y - 0.18;
    pos.set([x, y, z], i * 3);
    vel.set([vx, vy, vz], i * 3);
    vita[i] = 0; misura[i] = grande; tipo[i] = nebbia; dura[i] = secondi;
  };
  const caso = (a, b) => a + Math.random() * (b - a);
  return {
    azzera() { vita.fill(1); g.attributes.vita.needsUpdate = true; },
    // lo spruzzo della ricaduta: un ventaglio tutt'attorno allo scafo
    tonfo(x, y, z, urto) {
      for (let n = Math.min(200, urto * 40); n > 0; n--) {
        const a = Math.random() * Math.PI * 2, f = caso(1, 1 + urto), nebbia = n % 4 === 0 ? 1 : 0;
        butta(x + Math.cos(a) * T.largo * 0.55, y + 0.1, z + Math.sin(a) * T.largo * 0.55, Math.cos(a) * f, caso(0.8, 1.2 + urto * 0.7) * (nebbia ? 0.5 : 1), Math.sin(a) * f,
          nebbia ? caso(0.8, 1.6) : caso(0.05, 0.13), nebbia, nebbia ? caso(0.8, 1.4) : caso(0.5, 1.1));
      }
    },
    segna(dt, x, y, z, v, rotta, onda, sbanda = 0) {
      const fx = Math.sin(rotta), fz = Math.cos(rotta), forza = Math.max(0, Math.min(1, (v - 4) / 15)) * T.spruzzi;
      for (let i = 0; i < N; i++) {
        if (vita[i] >= 1) continue;
        vita[i] = Math.min(1, vita[i] + dt / dura[i]);
        // la nebbiolina è frenata dall'aria e scende piano
        const freno = tipo[i] ? Math.exp(-dt * 2.5) : Math.exp(-dt * 0.3);
        vel[i * 3] *= freno; vel[i * 3 + 2] *= freno;
        vel[i * 3 + 1] = vel[i * 3 + 1] * (tipo[i] ? freno : 1) - (tipo[i] ? 2.5 : 9.81) * dt;
        for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt;
        if (pos[i * 3 + 1] < pelo[i] - 0.1) vita[i] = 1;          // ricaduta in acqua
      }
      // x, z sono la poppa: il punto in cui lo scafo taglia l'acqua è più avanti di metà barca
      const taglio = (avanti, lato) => {
        const px = x + fx * avanti + fz * lato, pz = z + fz * avanti - fx * lato;
        return [px, y + onda(px, pz) + 0.15, pz];
      };
      for (restoGocce += forza * 170 * dt; restoGocce >= 1; restoGocce--) {
        const lato = Math.random() < 0.5 ? 1 : -1, poppa = Math.random() < 0.35;
        const p = poppa ? taglio(caso(-0.5, 0), caso(-0.25, 0.25) * T.largo) : taglio(T.lungo * caso(0.35, 0.65), lato * T.largo * 0.45);
        const fuori = poppa ? caso(-0.6, 0.6) : lato * caso(1, 3.2), su = poppa ? caso(1.5, 4) : caso(0.8, 2.8);
        const via = v * (poppa ? caso(0.35, 0.65) : caso(0.6, 0.85));
        butta(...p, fx * via + fz * fuori, su * Math.min(1.2, T.spruzzi), fz * via - fx * fuori, caso(0.03, 0.09), 0, caso(0.35, 0.8));
      }
      for (restoNebbia += forza * 60 * dt; restoNebbia >= 1; restoNebbia--) {
        const lato = Math.random() < 0.5 ? 1 : -1, poppa = Math.random() < 0.55;
        const p = poppa ? taglio(caso(-1, 0), caso(-0.3, 0.3) * T.largo) : taglio(T.lungo * caso(0.25, 0.55), lato * T.largo * 0.55);
        const fuori = poppa ? caso(-0.5, 0.5) : lato * caso(0.8, 2);
        const via = v * caso(0.3, 0.55);
        butta(...p, fx * via + fz * fuori, caso(0.6, 2), fz * via - fx * fuori, caso(0.7, 1.5), 1, caso(0.6, 1.2));
      }
      // in derapata il fianco dello scafo solleva un muro d'acqua dalla parte verso cui si scivola
      if (Math.abs(sbanda) > 0.2 && v > 5) {
        const lato = sbanda > 0 ? 1 : -1;
        for (restoDeriva += Math.min(1.4, Math.abs(sbanda)) * v * 9 * dt; restoDeriva >= 1; restoDeriva--) {
          const nebbia = Math.random() < 0.25 ? 1 : 0, p = taglio(T.lungo * caso(0, 0.7), lato * T.largo * 0.5), fuori = lato * caso(2, 6), via = v * caso(0.4, 0.7);
          butta(...p, fx * via + fz * fuori, caso(1.2, 4) * (nebbia ? 0.5 : 1), fz * via - fx * fuori, nebbia ? caso(0.8, 1.6) : caso(0.05, 0.11), nebbia, caso(0.5, 1));
        }
      }
      for (const a of Object.values(g.attributes)) a.needsUpdate = true;
    },
  };
}

// di notte: rosso a sinistra, verde a dritta, bianco a poppa, e sui mezzi a motore il proiettore
function luciDiBordo(root, T, tipo) {
  const su = tipo === 'battello' ? 3.2 : tipo === 'vela' ? 1.5 : 0.95, l = T.largo * 0.46;
  // prua a +z: la sinistra di chi guida è a +x
  const lista = [{ x: l, y: su, z: T.lungo * 0.12, colore: '#ff2a1a', grande: 0.6 }, { x: -l, y: su, z: T.lungo * 0.12, colore: '#20ff70', grande: 0.6 },
    { x: 0, y: su + 0.2, z: -T.lungo * 0.46, colore: '#fff4d8', grande: 0.6 }];
  if (tipo === 'vela') lista.push({ x: 0, y: 11.6, z: T.lungo * 0.08, colore: '#fff4d8', grande: 0.7 });
  root.add(lanterne(tipo === 'remi' ? lista.slice(2) : lista));
  if (tipo === 'remi' || tipo === 'vela') return;
  const faro = fascio(T.lungo * 4 + 14, T.lungo * 0.5 + 2.5, '#e8f0ff', 0.2);
  faro.position.set(0, su, T.lungo * 0.4);
  faro.rotation.x = 0.045;
  root.add(faro);
}

// ---- i modelli: prua verso +z, y = 0 è il pelo dell'acqua
const BIANCO = () => vernice('#eef0f1', { metalness: 0.1 });
const LEGNO = c => usura(new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 }), 'legno');

// uno scafo a punta: sezioni [z, mezza larghezza, y chiglia, y coperta]
const scafo = sezioni => guscio(sezioni.map(([z, w, y0, y1, n]) => [z, w, y0, y1, n ?? 3.4]), { giro: 36 });
// il bordo dello scafo, da poppa a prua, sui due lati
const bordo = (sezioni, r, su = 0) => [-1, 1].map(s => curva(sezioni.map(([z, w, , y1]) => [s * w * 0.96, y1 - 0.06 + su, z]), r, 8, 40));

function pilota(colori, tipo = 'no') {
  const o = guidatore(colori, { imbrago: false, casco: tipo });
  o.paracadute(false);
  return o;
}
const due = f => [-1, 1].map(f);

function motoscafo(root) {
  const p = new Pezzi(), bianco = BIANCO(), blu = vernice('#12335c'), teck = LEGNO('#9a6a3c'), nero = plastica('#14161a'), pelle = plastica('#c9b48c'), acciaio = cromo();
  const S = [[-2.6, 0.98, -0.2, 0.62], [-1.6, 1.08, -0.28, 0.62], [0, 1.1, -0.3, 0.66], [1.3, 0.92, -0.28, 0.72], [2.3, 0.5, -0.18, 0.78], [3, 0.04, 0.2, 0.82]];
  p.add(blu, scafo(S.map(([z, w, y0, y1]) => [z, w, y0, y1 - 0.3])));
  p.add(bianco, scafo(S.map(([z, w, , y1]) => [z, w * 1.02, y1 - 0.42, y1 - 0.04, 5])));
  p.add(teck, cassa(0, 0.585, -1.1, 1.7, 0.03, 2.5), cassa(0, 0.46, -2.72, 1.5, 0.06, 0.45));
  p.add(acciaio, ...bordo(S, 0.022), tra([-0.55, 0.72, 2], [0, 1.0, 2.75], 0.018), tra([0.55, 0.72, 2], [0, 1.0, 2.75], 0.018));
  // parabrezza, plancia e sedili
  p.add(vetro(), cassa(0, 0.95, 0.55, 1.5, 0.42, 0.03, -0.45), cassa(-0.82, 0.86, 0.35, 0.03, 0.28, 0.5, 0, -0.22), cassa(0.82, 0.86, 0.35, 0.03, 0.28, 0.5, 0, 0.22));
  p.add(acciaio, tra([-0.78, 1.14, 0.45], [0.78, 1.14, 0.45], 0.022));
  p.add(bianco, cassa(0, 0.72, 0.42, 1.6, 0.28, 0.3));
  for (const [x, z] of [[-0.42, -0.45], [0.42, -0.45]]) p.add(pelle, cassa(x, 0.72, z, 0.55, 0.14, 0.55), cassa(x, 0.99, z - 0.3, 0.55, 0.5, 0.12, -0.12));
  p.add(pelle, cassa(0, 0.72, -1.75, 1.55, 0.16, 0.5), cassa(0, 0.95, -2.05, 1.55, 0.4, 0.12, -0.15));
  // fuoribordo
  p.add(nero, palla(0, 0.82, -2.98, 0.26, 0.3, 0.34), cassa(0, 0.25, -2.95, 0.16, 0.95, 0.24), cassa(0, -0.25, -3, 0.05, 0.3, 0.45));
  p.add(acciaio, cassa(0, 0.72, -2.98, 0.54, 0.03, 0.68));
  p.add(fanale('#d8262c'), palla(-0.14, 0.84, 2.6, 0.03));
  p.add(fanale('#1fae4e'), palla(0.14, 0.84, 2.6, 0.03));
  p.in(root);
  const o = pilota({ tuta: '#27394d', fascia: '#27394d', scarpa: '#e8e4d8' });
  o.posa({ bacino: [0, 0, 0], busto: [-0.08, 0, 0], lati: due(s => ({ gomito: [s * 0.27, 0.22, 0.2], mano: [s * 0.14, 0.34, 0.46], ginocchio: [s * 0.13, 0.08, 0.4], piede: [s * 0.14, -0.32, 0.55] })) });
  o.root.position.set(-0.42, 0.84, -0.48);
  root.add(o.root);
}

function acquascooter(root) {
  const p = new Pezzi(), scuro = vernice('#1d222b'), rosso = vernice('#b7182a'), chiaro = vernice('#d9dde1'), nero = plastica('#111215');
  p.add(scuro, scafo([[-1.5, 0.52, -0.1, 0.3], [-0.6, 0.6, -0.18, 0.34], [0.4, 0.58, -0.18, 0.38], [1.2, 0.36, -0.08, 0.38], [1.7, 0.03, 0.12, 0.34]]));
  p.add(rosso, guscio([[-0.2, 0.3, 0.2, 0.6, 3], [0.35, 0.36, 0.22, 0.78, 2.6], [0.9, 0.26, 0.24, 0.62, 2.6], [1.45, 0.04, 0.26, 0.38, 2.6]], { giro: 28 }));
  p.add(chiaro, ...[-1, 1].map(s => curva([[s * 0.55, 0.22, -1.4], [s * 0.62, 0.26, -0.2], [s * 0.52, 0.3, 0.8], [s * 0.08, 0.36, 1.6]], 0.028)));
  p.add(nero, guscio([[-1.25, 0.16, 0.25, 0.54, 3], [-0.6, 0.19, 0.28, 0.66, 3], [0, 0.17, 0.3, 0.62, 3], [0.25, 0.1, 0.3, 0.7, 3]], { giro: 24 }));      // sella
  p.add(nero, tra([0, 0.7, 0.42], [0, 0.92, 0.3], 0.05), tra([-0.34, 0.92, 0.28], [0.34, 0.92, 0.28], 0.022), tra([-0.36, 0.92, 0.28], [-0.24, 0.92, 0.28], 0.032), tra([0.24, 0.92, 0.28], [0.36, 0.92, 0.28], 0.032));
  p.add(vetro('#20303c', 0.6), cassa(0, 0.86, 0.6, 0.34, 0.14, 0.02, -0.7));
  p.in(root);
  const o = pilota({ tuta: '#17222e', fascia: '#e0631f', casco: '#1d222b' });
  o.posa({ bacino: [0, 0, 0], busto: [0.38, 0, 0], testa: -0.3, lati: due(s => ({ gomito: [s * 0.32, 0.24, 0.33], mano: [s * 0.29, 0.21, 0.66], ginocchio: [s * 0.27, -0.04, 0.38], piede: [s * 0.33, -0.4, 0.3], punta: 0.1 })) });
  o.root.position.set(0, 0.72, -0.38);
  root.add(o.root);
}

function remi(root) {
  const p = new Pezzi(), fuori = LEGNO('#6e3f22'), dentro = LEGNO('#b4875a'), chiaro = LEGNO('#d2ad7c'), ferro = metallo('#4a4d52');
  const S = [[-2.2, 0.48, -0.08, 0.46], [-1.3, 0.68, -0.16, 0.42], [0, 0.75, -0.18, 0.4], [1.2, 0.6, -0.14, 0.44], [2.3, 0.03, 0.1, 0.55]];
  p.add(fuori, scafo(S.map(([z, w, y0, y1]) => [z, w, y0, y1 - 0.18])));
  // fasciame e interno a vista
  for (const s of [-1, 1]) {
    for (const [h, m] of [[-0.14, fuori], [-0.04, dentro]]) p.add(m, curva(S.map(([z, w, , y1]) => [s * w * 0.97, y1 + h, z]), 0.055, 8, 40));
  }
  p.add(chiaro, ...bordo(S, 0.035, 0.1));
  p.add(dentro, cassa(0, 0.19, -0.1, 1.25, 0.04, 3.2), cassa(0, 0.3, -2.14, 0.9, 0.34, 0.06));
  for (const [z, w] of [[-1.5, 1.2], [-0.15, 1.42], [1.15, 1.05]]) p.add(chiaro, cassa(0, 0.36, z, w, 0.05, 0.26));
  for (const s of [-1, 1]) p.add(ferro, tra([s * 0.73, 0.4, 0.2], [s * 0.78, 0.58, 0.2], 0.022));
  p.in(root);
  // chi rema guarda verso poppa
  const o = pilota({ tuta: '#8c3b2e', fascia: '#f0e6d2', scarpa: '#4a3524' });
  o.root.position.set(0, 0.45, -0.15);
  o.root.rotation.y = Math.PI;
  root.add(o.root);
  const assi = [-1, 1].map(s => {
    const g = new THREE.Group(), q = new Pezzi();
    g.position.set(s * 0.78, 0.56, 0.2);
    q.add(chiaro, tra([-s * 0.62, 0, 0], [s * 1.5, 0, 0], 0.025, 0.022), cassa(s * 1.72, 0, 0, 0.5, 0.025, 0.15));
    q.in(g);
    root.add(g);
    return g;
  });
  let ultimo = -1;
  const rema = (giro, va) => {
    const a = va ? giro * Math.PI * 2 : 0.6, k = Math.round(a * 20);
    if (k === ultimo) return;
    ultimo = k;
    const avanti = Math.sin(a) * 0.55, giu = Math.cos(a) > 0 ? -0.3 : -0.08;
    assi.forEach((g, i) => { const s = i ? 1 : -1; g.rotation.set(0, -s * avanti, s * giu); });
    const tira = Math.sin(a);                 // busto e braccia seguono i remi
    o.posa({ bacino: [0, 0, 0], busto: [0.12 + tira * 0.32, 0, 0], lati: due(s => ({
      gomito: [s * 0.34, 0.22, 0.18 + tira * 0.14], mano: [s * 0.18, 0.17, 0.4 + tira * 0.22], ginocchio: [s * 0.14, 0.14, 0.36], piede: [s * 0.14, -0.2, 0.72] })) });
  };
  rema(0, 0);
  return { remi: rema };
}

function battello(root) {
  const p = new Pezzi(), bianco = BIANCO(), blu = vernice('#173e6b'), rosso = vernice('#8d1f22'), ponte = LEGNO('#a9815a'), vetri = vetro('#41627c', 0.7), ferro = cromo('#cfd5da'), nero = plastica('#16181c'), salva = vernice('#d8601c');
  const S = [[-9.2, 2.3, -0.5, 1.5], [-6, 2.6, -0.7, 1.4], [0, 2.65, -0.7, 1.4], [5, 2.3, -0.65, 1.6], [8, 1.3, -0.4, 1.85], [10, 0.08, 0.6, 2.1]];
  p.add(rosso, scafo(S.map(([z, w, y0]) => [z, w * 0.96, y0, 0.25, 4])));
  p.add(blu, scafo(S.map(([z, w, , y1]) => [z, w, 0.1, y1 * 0.62, 5])));
  p.add(bianco, scafo(S.map(([z, w, , y1]) => [z, w * 1.01, y1 * 0.55, y1, 6])));
  p.add(ponte, cassa(0, 1.42, -1.5, 4.7, 0.06, 14));
  // il salone con le finestre, e sopra il ponte scoperto
  p.add(bianco, cassa(0, 2.5, -1.8, 4.2, 2.1, 9.6), cassa(0, 3.62, -2.4, 4.7, 0.14, 12.2));
  for (const s of [-1, 1]) for (let z = -5.9; z < 2.6; z += 1.2) p.add(vetri, cassa(s * 2.11, 2.7, z, 0.03, 0.9, 0.95));
  p.add(vetri, cassa(0, 2.7, 3.02, 3.4, 0.9, 0.03));
  p.add(nero, cassa(0, 2.35, -6.62, 1, 1.8, 0.03));
  // timoneria a prua del ponte alto
  p.add(bianco, cassa(0, 4.12, 2.3, 2.5, 0.85, 2.2), cassa(0, 5.6, 2.25, 2.8, 0.14, 2.6));
  p.add(vetri, cassa(0, 5.05, 3.42, 2.3, 0.9, 0.03, 0.08), cassa(-1.25, 5.05, 2.3, 0.03, 0.9, 1.9), cassa(1.25, 5.05, 2.3, 0.03, 0.9, 1.9));
  for (const [x, z] of [[-1.22, 3.38], [1.22, 3.38], [-1.22, 1.22], [1.22, 1.22], [0, 3.42]]) p.add(bianco, cassa(x, 5.05, z, 0.1, 1, 0.1));
  p.add(ferro, tra([0, 5.65, 1.6], [0, 7.6, 1.3], 0.05), tra([-0.6, 6.9, 1.4], [0.6, 6.9, 1.4], 0.025));
  p.add(fanale('#f4f1e4', 0.8), palla(0, 7.65, 1.3, 0.09));
  p.add(fanale('#d8262c'), cassa(-1.42, 5.7, 3.2, 0.12, 0.14, 0.22));
  p.add(fanale('#1fae4e'), cassa(1.42, 5.7, 3.2, 0.12, 0.14, 0.22));
  p.add(nero, cassa(0, 4.45, -3.4, 0.9, 1.5, 1.3), cassa(0, 5.28, -3.4, 1, 0.18, 1.4));          // fumaiolo
  p.add(blu, cassa(0, 4.75, -3.4, 0.93, 0.35, 1.33));
  // panche e ringhiere
  for (let z = -7.6; z < -4.4; z += 1.05) for (const x of [-1.2, 1.2]) p.add(ponte, cassa(x, 4.05, z, 1.6, 0.09, 0.45), cassa(x, 4.38, z - 0.24, 1.6, 0.5, 0.07));
  const ringhiera = (punti, y) => {
    for (let i = 0; i + 1 < punti.length; i++) {
      const [ax, az] = punti[i], [bx, bz] = punti[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 1.4));
      p.add(ferro, tra([ax, y + 1, az], [bx, y + 1, bz], 0.035), tra([ax, y + 0.55, az], [bx, y + 0.55, bz], 0.018));
      for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; p.add(ferro, tra([x, y, z], [x, y + 1, z], 0.025)); }
    }
  };
  ringhiera([[-2.3, 3.4], [-2.3, -8.45], [2.3, -8.45], [2.3, 3.4]], 3.69);
  ringhiera([[-2.45, -8.9], [-2.55, -2], [-2.55, 3], [-2.2, 5.6], [-1.25, 8], [-0.05, 9.8], [1.25, 8], [2.2, 5.6], [2.55, 3], [2.55, -2], [2.45, -8.9], [-2.45, -8.9]], 1.45);
  for (const s of [-1, 1]) for (const z of [-7.5, -1.8, 3.8]) p.add(salva, new THREE.TorusGeometry(0.34, 0.085, 8, 20).rotateY(Math.PI / 2).translate(s * 2.6, 2.0, z));
  for (const s of [-1, 1]) for (const z of [-6, -2, 2]) p.add(nero, palla(s * 2.72, 0.65, z, 0.16, 0.34, 0.16));          // parabordi
  p.in(root);
  const o = pilota({ tuta: '#202c44', fascia: '#e8e8e8', scarpa: '#111214' });
  o.posa({ bacino: [0, 0, 0], busto: [0, 0, 0], lati: due(s => ({ gomito: [s * 0.3, 0.2, 0.16], mano: [s * 0.17, 0.24, 0.42], ginocchio: [s * 0.11, -0.44, 0.02], piede: [s * 0.12, -0.9, 0] })) });
  o.root.position.set(0, 4.62, 2.2);
  root.add(o.root);
}
// una vela: griglia dall'albero (bordo d'attacco) alla balumina, gonfia da un lato
function tela(piede, punta, scotta, pancia) {
  const R = 14, C = 8, pos = [], idx = [];
  for (let j = 0; j <= R; j++) for (let i = 0; i <= C; i++) {
    const u = j / R, v = i / C;
    const a = piede.map((p, k) => p + (punta[k] - p) * u), b = scotta.map((p, k) => p + (punta[k] - p) * u);
    const q = a.map((p, k) => p + (b[k] - p) * v);
    q[0] += Math.sin(Math.PI * v) * pancia * (1 - u * 0.7);
    pos.push(...q);
    if (i < C && j < R) { const n = j * (C + 1) + i; idx.push(n, n + 1, n + C + 1, n + 1, n + C + 2, n + C + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function vela(root) {
  const p = new Pezzi(), bianco = BIANCO(), blu = vernice('#173e6b'), rosso = vernice('#7d2024'), teck = LEGNO('#a9815a'), acciaio = cromo('#cfd5da'), vetri = vetro('#2c4a63', 0.8), nero = plastica('#16181c');
  const S = [[-4.2, 1.02, -0.12, 0.72], [-2.6, 1.3, -0.35, 0.7], [-0.2, 1.38, -0.45, 0.72], [2, 1.05, -0.36, 0.82], [3.5, 0.55, -0.2, 0.9], [4.5, 0.04, 0.25, 0.96]];
  p.add(rosso, scafo(S.map(([z, w, y0]) => [z, w * 0.93, y0, 0.14, 3])));
  p.add(bianco, scafo(S.map(([z, w, , y1]) => [z, w, 0.04, y1, 5])));
  p.add(blu, ...[-1, 1].map(s => curva(S.map(([z, w, , y1]) => [s * w * 0.99, y1 - 0.2, z]), 0.035, 6, 40)));
  p.add(teck, ...bordo(S, 0.035, 0.06), cassa(0, 0.705, -2.9, 1.9, 0.05, 2.4), cassa(0, 0.73, 2.6, 0.9, 0.03, 2));
  // tuga con gli oblò, e la chiglia e il timone sotto
  p.add(bianco, guscio([[-1.5, 0.82, 0.68, 1.2, 5], [0.6, 0.78, 0.68, 1.22, 5], [2, 0.5, 0.72, 1.08, 4], [2.5, 0.2, 0.74, 0.92, 3]], { giro: 30 }));
  p.add(vetri, ...[-1, 1].flatMap(s => [-0.9, 0, 0.9].map(z => cassa(s * 0.775, 1.04, z, 0.04, 0.13, 0.5))));
  p.add(rosso, cassa(0, -0.95, 0.1, 0.09, 1.1, 1.1), palla(0, -1.5, 0.1, 0.16, 0.14, 0.75), cassa(0, -0.55, -3.7, 0.06, 0.9, 0.45));
  // albero, crocette, sartie e stralli; pulpito di prua
  const cima = [0, 11.2, 0.6];
  p.add(acciaio, tra([0, 1.1, 0.6], cima, 0.07, 0.045), tra([-0.75, 6.4, 0.55], [0.75, 6.4, 0.55], 0.025));
  p.add(acciaio, tra([0, 0.95, 4.42], cima, 0.012), tra([0, 0.75, -4.15], cima, 0.012));
  for (const s of [-1, 1]) p.add(acciaio, tra([s * 1.3, 0.74, 0.4], [s * 0.75, 6.4, 0.55], 0.012), tra([s * 0.75, 6.4, 0.55], cima, 0.012),
    tra([s * 0.5, 0.9, 3.55], [s * 0.45, 1.45, 3.6], 0.022), tra([s * 0.45, 1.45, 3.6], [0, 1.55, 4.4], 0.022), tra([s * 1.22, 0.74, -2.4], [s * 1.2, 1.3, -2.4], 0.02), tra([s * 1.2, 1.3, -2.4], [s * 1, 1.3, -4.1], 0.02), tra([s * 1, 0.74, -4.1], [s * 1, 1.3, -4.1], 0.02));
  p.add(fanale('#f4f1e4', 0.8), palla(0, 11.28, 0.6, 0.07));
  p.add(fanale('#d8262c'), palla(-0.16, 1.02, 4.25, 0.04));
  p.add(fanale('#1fae4e'), palla(0.16, 1.02, 4.25, 0.04));
  // la ruota del timone
  p.add(nero, new THREE.TorusGeometry(0.46, 0.028, 8, 28).translate(0, 1.32, -2.85), tra([0, 0.72, -2.8], [0, 1.32, -2.85], 0.06), tra([-0.46, 1.32, -2.85], [0.46, 1.32, -2.85], 0.015), tra([0, 0.86, -2.85], [0, 1.78, -2.85], 0.015));
  p.in(root);
  const o = pilota({ tuta: '#1d3557', fascia: '#e8e8e8', scarpa: '#e8e4d8' });
  o.posa({ bacino: [0, 0, 0], busto: [0.04, 0, 0], lati: due(s => ({ gomito: [s * 0.3, 0.2, 0.18], mano: [s * 0.24, 0.26, 0.42], ginocchio: [s * 0.11, -0.44, 0.02], piede: [s * 0.13, -0.9, 0] })) });
  o.root.position.set(0, 1.62, -3.35);
  root.add(o.root);
  // le vele: la stoffa prende luce dai due lati
  const stoffa = new THREE.MeshStandardMaterial({ color: '#f4f1e8', roughness: 0.85, side: THREE.DoubleSide, emissive: '#3a3934' });
  const randa = new THREE.Group(), fiocco = new THREE.Group();
  randa.position.set(0, 0, 0.6);
  fiocco.position.set(0, 0, 4.4);
  root.add(randa, fiocco);
  const boma = new Pezzi();
  boma.add(acciaio, tra([0, 1.85, 0], [0, 1.85, -3.5], 0.055));
  boma.add(blu, tra([0, 1.96, -0.1], [0, 1.96, -3.4], 0.1));          // la copertina con la vela raccolta
  boma.in(randa);
  const telaRanda = new THREE.Mesh(tela([0, 1.92, -0.05], [0, 10.9, -0.04], [0, 1.92, -3.4], 0.42), stoffa);
  const telaFiocco = new THREE.Mesh(tela([0, 1.15, -0.1], [0, 10.2, -3.55], [0, 1.45, -4.3], 0.45), stoffa);
  randa.add(telaRanda);
  fiocco.add(telaFiocco);
  let ora = '';
  // angolo del boma, lato sottovento (±1), quanta tela (0..1)
  return { vele(angolo, lato, quanta) {
    const chiave = `${angolo.toFixed(2)} ${lato} ${quanta.toFixed(2)}`;
    if (chiave === ora) return;
    ora = chiave;
    randa.rotation.y = -lato * angolo;
    fiocco.rotation.y = -lato * angolo * 0.55;
    telaRanda.visible = telaFiocco.visible = quanta > 0.03;
    telaRanda.scale.set(lato, 0.3 + 0.7 * quanta, 1);
    telaRanda.position.y = 1.92 * (1 - telaRanda.scale.y);
    telaFiocco.scale.set(lato, 1, 1);
    telaFiocco.visible = quanta > 0.3;
  } };
}

function offshore(root) {
  const p = new Pezzi(), bianco = BIANCO(), rosso = vernice('#b7141f'), nero = vernice('#111418'), carbonio = plastica('#1b1d22'), acciaio = cromo();
  const S = [[-5.6, 1.32, -0.2, 0.66], [-3.5, 1.4, -0.34, 0.68], [-0.5, 1.36, -0.38, 0.7], [2.2, 1.05, -0.32, 0.7], [4.6, 0.55, -0.16, 0.68], [6.6, 0.03, 0.24, 0.66]];
  p.add(nero, scafo(S.map(([z, w, y0, y1]) => [z, w * 0.97, y0, y1 - 0.34, 3])));
  p.add(bianco, scafo(S.map(([z, w, , y1]) => [z, w, y1 - 0.45, y1, 6])));
  p.add(rosso, ...[-1, 1].map(s => curva(S.map(([z, w, , y1]) => [s * w * 1.0, y1 - 0.2, z]), 0.075, 8, 40)));
  // la livrea sul ponte lungo di prua, i cofani dei motori e l'alettone
  p.add(rosso, guscio([[0.9, 0.5, 0.66, 0.74, 5], [3.2, 0.34, 0.66, 0.73, 5], [6.2, 0.04, 0.64, 0.68, 4]], { giro: 24 }));
  p.add(nero, ...[-1, 1].map(s => guscio([[-4.9, 0.3, 0.66, 0.92, 4], [-3.4, 0.36, 0.66, 1.06, 3], [-2.2, 0.16, 0.66, 0.84, 3]], { giro: 24 }).translate(s * 0.55, 0, 0)));
  p.add(carbonio, cassa(0, 1.28, -5.2, 2.5, 0.07, 0.6, -0.1), cassa(-1.15, 0.98, -5.2, 0.08, 0.6, 0.5), cassa(1.15, 0.98, -5.2, 0.08, 0.6, 0.5));
  // pozzetto basso con il frangivento avvolgente e il roll-bar
  p.add(carbonio, cassa(0, 0.73, -0.9, 1.9, 0.08, 2.2), cassa(-0.96, 0.82, -0.9, 0.12, 0.24, 2.2), cassa(0.96, 0.82, -0.9, 0.12, 0.24, 2.2));
  p.add(vetro('#20303c', 0.65), cassa(0, 1.02, 0.35, 1.7, 0.36, 0.035, -0.75), cassa(-0.93, 0.98, 0, 0.035, 0.26, 0.7, 0, -0.2), cassa(0.93, 0.98, 0, 0.035, 0.26, 0.7, 0, 0.2));
  p.add(acciaio, curva([[-1, 0.8, -1.9], [-0.9, 1.45, -1.95], [0, 1.6, -2], [0.9, 1.45, -1.95], [1, 0.8, -1.9]], 0.045), ...bordo(S, 0.015));
  for (const x of [-0.45, 0.45]) p.add(carbonio, cassa(x, 0.85, -1.5, 0.55, 0.16, 0.5), cassa(x, 1.12, -1.8, 0.55, 0.6, 0.14, -0.1));
  // i due fuoribordo
  for (const x of [-0.5, 0.5]) {
    p.add(nero, palla(x, 0.88, -5.98, 0.28, 0.34, 0.42), cassa(x, 0.2, -5.95, 0.16, 1, 0.26), cassa(x, -0.3, -6, 0.05, 0.3, 0.45));
    p.add(rosso, cassa(x, 0.9, -5.98, 0.58, 0.05, 0.7));
  }
  p.add(fanale('#d8262c'), palla(-0.14, 0.7, 6.15, 0.03));
  p.add(fanale('#1fae4e'), palla(0.14, 0.7, 6.15, 0.03));
  p.in(root);
  const o = pilota({ tuta: '#8d1118', fascia: '#f2f2f2', casco: '#e8e8ea' });
  o.posa({ bacino: [0, 0, 0], busto: [-0.02, 0, 0], lati: due(s => ({ gomito: [s * 0.27, 0.22, 0.2], mano: [s * 0.14, 0.32, 0.46], ginocchio: [s * 0.13, 0.08, 0.4], piede: [s * 0.14, -0.28, 0.6] })) });
  o.root.position.set(-0.45, 0.95, -1.5);
  root.add(o.root);
}
const MODELLI = { motoscafo, offshore, acquascooter, vela, remi, battello };

// ---- dal posto di guida (coordinate dell'occhio: x a destra, y in alto, z negativo in avanti)
function posto(disegna, volante) {
  const root = new THREE.Group(), p = new Pezzi();
  disegna(p);
  p.in(root);
  let wheel = null;
  if (volante) {
    wheel = new THREE.Group();
    wheel.position.set(...volante.dove);
    const q = new Pezzi(), r = volante.r, nero = plastica('#17191d');
    q.add(nero, new THREE.TorusGeometry(r, r * 0.11, 8, 32));
    for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 - Math.PI / 2; q.add(cromo(), tra([0, 0, 0], [Math.cos(a) * r, Math.sin(a) * r, 0], r * 0.06)); }
    q.in(wheel);
    root.add(wheel);
  }
  root.visible = false;
  return { root, wheel };
}
const POSTI = {
  motoscafo: () => posto(p => {
    const bianco = BIANCO(), acciaio = cromo(), nero = plastica('#17191d');
    p.add(bianco, guscio([[-4.6, 0.03, -0.82, -0.72, 3], [-3.6, 0.5, -0.95, -0.76, 4], [-2.4, 0.92, -1.05, -0.8, 5], [-1.5, 1.02, -1.05, -0.82, 5]], { giro: 36 }));
    p.add(acciaio, ...[-1, 1].map(s => curva([[s * 1.0, -0.8, -1.5], [s * 0.9, -0.78, -2.5], [s * 0.5, -0.73, -3.6], [0, -0.68, -4.55]], 0.016)));
    p.add(nero, cassa(0, -0.82, -1.25, 2.1, 0.22, 0.35));
    p.add(acciaio, tra([-1.0, -0.2, -1.35], [1.0, -0.2, -1.35], 0.018), tra([-1.0, -0.2, -1.35], [-1.12, -0.78, -1.45], 0.018), tra([1.0, -0.2, -1.35], [1.12, -0.78, -1.45], 0.018));
    p.add(vetro('#a9c6da', 0.1), cassa(0, -0.45, -1.4, 2.0, 0.48, 0.008, -0.2));
    p.add(fanale('#2b6f9e', 0.9), cassa(0.05, -0.7, -1.075, 0.2, 0.07, 0.006));
  }, { dove: [-0.3, -0.66, -0.9], r: 0.17 }),
  offshore: () => posto(p => {
    const bianco = BIANCO(), rosso = vernice('#b7141f'), nero = plastica('#14161a'), acciaio = cromo();
    p.add(bianco, guscio([[-7.6, 0.03, -0.92, -0.86, 3], [-5.6, 0.55, -1.08, -0.9, 4], [-3.4, 1.02, -1.15, -0.92, 5], [-1.6, 1.18, -1.15, -0.92, 5]], { giro: 36 }));
    p.add(rosso, guscio([[-7.3, 0.03, -0.9, -0.85, 4], [-4.4, 0.24, -0.94, -0.875, 5], [-1.9, 0.36, -0.95, -0.89, 5]], { giro: 20 }));
    p.add(nero, cassa(0, -0.86, -1.3, 2.3, 0.2, 0.4));
    p.add(vetro('#27404f', 0.22), cassa(0, -0.55, -1.45, 1.9, 0.34, 0.01, -0.7));
    p.add(acciaio, tra([-0.95, -0.4, -1.55], [0.95, -0.4, -1.55], 0.016));
    p.add(fanale('#2b6f9e', 0.9), cassa(0.1, -0.74, -1.09, 0.34, 0.1, 0.006));
  }, { dove: [-0.3, -0.68, -0.9], r: 0.16 }),
  vela: () => posto(p => {
    const bianco = BIANCO(), teck = LEGNO('#a9815a'), acciaio = cromo('#cfd5da'), rosso = vernice('#7d2024');
    p.add(bianco, guscio([[-6.9, 0.04, -1.5, -1.4, 3], [-5.6, 0.55, -1.7, -1.46, 4], [-3.6, 1.1, -1.8, -1.52, 5], [-1.2, 1.35, -1.85, -1.58, 5]], { giro: 36 }));
    p.add(bianco, guscio([[-4.8, 0.2, -1.5, -1.3, 3], [-3.6, 0.62, -1.55, -1.12, 4], [-1.6, 0.8, -1.6, -1.08, 5]], { giro: 30 }));
    p.add(teck, cassa(0, -1.62, -0.6, 2.2, 0.05, 1.4));
    p.add(acciaio, tra([0, -1.1, -2.95], [0, 6, -2.9], 0.07, 0.05), tra([0, -1.35, -6.75], [0, 6, -2.9], 0.012));
    for (const s of [-1, 1]) p.add(acciaio, tra([s * 1.28, -1.6, -2.8], [s * 0.6, 3.6, -2.9], 0.012));
    p.add(rosso, tra([0, -0.35, -2.85], [0.05, -0.4, -0.2], 0.09));         // il boma, con la vela raccolta
  }, { dove: [0, -0.8, -0.85], r: 0.34 }),
  acquascooter: () => posto(p => {
    const rosso = vernice('#b7182a'), nero = plastica('#111215');
    p.add(rosso, guscio([[-2.1, 0.03, -1.1, -1.02, 3], [-1.6, 0.2, -1.2, -0.92, 3], [-1.1, 0.23, -1.2, -0.86, 3], [-0.85, 0.13, -1.2, -0.9, 3]], { giro: 28 }));
    p.add(nero, tra([0, -0.95, -0.85], [0, -0.68, -0.7], 0.05));
    p.add(nero, tra([0, -0.68, -0.7], [0, -0.55, -0.6], 0.045), tra([-0.34, -0.54, -0.58], [0.34, -0.54, -0.58], 0.02), tra([-0.38, -0.54, -0.58], [-0.24, -0.54, -0.58], 0.033), tra([0.24, -0.54, -0.58], [0.38, -0.54, -0.58], 0.033));
    p.add(plastica('#2a2d33'), cassa(0, -0.56, -0.62, 0.14, 0.05, 0.08, 0.5));
    for (const s of [-1, 1]) p.add(plastica('#c99371'), palla(s * 0.31, -0.53, -0.57, 0.045, 0.04, 0.05)), p.add(plastica('#17222e'), tra([s * 0.31, -0.55, -0.55], [s * 0.42, -0.85, -0.1], 0.038, 0.055));
  }),
  remi: () => posto(p => {
    const legno = LEGNO('#d2ad7c'), fuori = LEGNO('#8a5530');
    for (const s of [-1, 1]) p.add(legno, curva([[s * 0.75, -0.78, -0.2], [s * 0.66, -0.76, -1.4], [s * 0.4, -0.7, -2.3], [0, -0.64, -2.9]], 0.04)),
      p.add(fuori, curva([[s * 0.72, -0.9, -0.2], [s * 0.62, -0.88, -1.4], [s * 0.36, -0.82, -2.3], [0, -0.76, -2.85]], 0.07));
    p.add(legno, cassa(0, -0.86, -1.5, 1.15, 0.05, 0.24));
    p.add(fuori, cassa(0, -1.1, -1.2, 1.1, 0.04, 2.4));
  }),
  battello: () => posto(p => {
    const banco = LEGNO('#6d4a2e'), telaio = plastica('#dfe3e6'), nero = plastica('#14161a'), ottone = cromo('#c9a45a', 0.3);
    p.add(banco, cassa(0, -0.72, -1.05, 2.4, 0.3, 0.42));
    p.add(nero, cassa(-0.55, -0.55, -1.0, 0.3, 0.05, 0.2, 0.5), cassa(0.55, -0.55, -1.0, 0.22, 0.04, 0.16, 0.5));
    p.add(fanale('#2b6f9e', 0.9), cassa(-0.55, -0.52, -0.98, 0.24, 0.012, 0.15, 0.5));
    p.add(ottone, tra([0.55, -0.55, -0.98], [0.58, -0.36, -0.9], 0.016), palla(0.58, -0.35, -0.89, 0.035));
    for (const x of [-1.25, 0, 1.25]) p.add(telaio, tra([x, -0.62, -1.3], [x * 0.96, 0.66, -1.22], x ? 0.05 : 0.025));
    p.add(telaio, tra([-1.3, 0.66, -1.22], [1.3, 0.66, -1.22], 0.07), tra([-1.3, -0.6, -1.3], [1.3, -0.6, -1.3], 0.045));
  }, { dove: [0, -0.56, -0.82], r: 0.24 }),
};
