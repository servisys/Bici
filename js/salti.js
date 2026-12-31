// Salti e acrobazie. Si aggiungono ai mezzi senza toccarne la guida: si avvolge update(), e quello
// che gira è solo il modello (model.root), attorno al suo baricentro.
// input.trick è il pulsante ACRO (tasto K); la direzione la danno la levetta o le frecce.
import { tenuta } from './tenuta.js';
import { ostacolo, DURA } from './scavalca.js';
import { quotaPiedi } from './piedi.js';
import { GRADINO } from './ingombri.js';
import * as THREE from '../vendor/three.module.min.js';
import { segmentDistance } from './data.js';
import { quotaRampa } from './moto.js';
import { peso } from './peso.js';
import { urti } from './urti.js';
import { appoggio } from './appoggio.js';
import { G } from './sospensioni.js';          // gravità un po’ da videogioco: c’è il tempo di girarsi

const GIRO = Math.PI * 2;
const TERRA = { bici: 'ruote', babbo: 'ruote', motostrada: 'ruote', motocross: 'ruote', auto: 'auto', corriera: 'bus', piedi: 'piedi' };
const SALTO = { bici: 3.6, babbo: 3.4, motostrada: 4.2, motocross: 5.6, auto: 3.4, piedi: 3.4 };

// asse, ampiezza, durata, punti; «posa» va e torna invece di fare il giro
const FIGURE = {
  indietro: { nome: 'Salto mortale indietro', asse: 'x', giro: -GIRO, dura: 0.85, punti: 500 },
  avanti: { nome: 'Salto mortale in avanti', asse: 'x', giro: GIRO, dura: 0.9, punti: 600 },
  vite: { nome: 'Avvitamento', asse: 'y', giro: GIRO, dura: 0.7, punti: 300 },
  piega: { nome: 'Table top', asse: 'z', giro: 1.35, dura: 0.7, punti: 200, posa: true },
  botte: { nome: 'Giro di botte', asse: 'z', giro: GIRO, dura: 0.85, punti: 700 },
};

const q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Vector3();
// gira il modello attorno al punto (x, y, z) del mezzo
function ruota(root, x, y, z, rx, ry, rz) {
  root.quaternion.copy(q.setFromEuler(e.set(rx, ry, rz, 'YXZ')));
  root.position.set(x, y, z).sub(c.set(x, y, z).applyQuaternion(q));
}
const punti = n => n.toLocaleString('it-IT');

export function acrobazie(ride, id, city) {
  const tipo = TERRA[id];
  peso(ride, id, city);                                // molle e inerzia, per chi sta a terra
  urti(ride, id, city);                                // incidenti, ammaccature, cadute
  if (tipo) aTerra(ride, id, tipo, city);
  if (tipo && tipo !== 'piedi') tenuta(ride, city);      // fondo e pioggia (js/tenuta.js)
  else if (id === 'aereo') aereo(ride);
  else if (id === 'elicottero') aereo(ride, 16, 3.8, 1.7);
  else if (ride.aim) acrobatico(ride);                 // Frecce e caccia
  else if (id === 'paracadute') { paracadute(ride); vela(ride); }
  else if (ride.veleggia) vela(ride);                  // deltaplano e parapendio
  else if (id === 'motoscafo' || id === 'offshore' || id === 'acquascooter') acqua(ride, id);
}

// quanto manca a toccare terra, in secondi: una figura si ripete solo se ci sta
const tempoDiVolo = (vy, h, g) => (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * h))) / g;

function aTerra(ride, id, tipo, city) {
  const guida = ride.update.bind(ride), mettiGiu = ride.place.bind(ride), via = ride.lascia?.bind(ride);
  const root = ride.model.root, centro = tipo === 'auto' ? 0.8 : tipo === 'bus' ? 1.6 : 0.9;
  const base = () => ride.floor ? ride.floor(ride.x, ride.z) : city.height(ride.x, ride.z);
  const ruote = appoggio(ride, id, city), qp = new THREE.Quaternion(), ep = new THREE.Euler();
  let s;
  const azzera = () => {
    ruote?.azzera();
    s = { aria: false, alto: null, vy: 0, figure: [], figura: null, caduta: 0, ruote: 0, muso: 0, prima: 0, q: 0,
      molla: 0, vmolla: 0, tenuto: 9, scia: 0, giri: 0, contati: 0, rotta: null };
    ride.air = ride.esterna = false;
    root.position.set(0, 0, 0);
    root.quaternion.identity();
  };
  azzera();
  // l'auto e la corriera non saltano a comando (volano solo dalle rampe): su due ruote sì, e l'auto
  // in volo può anche girarsi. A piedi si salta e basta: una persona che gira tutta intera a
  // mezz'aria non si può vedere
  const auto = tipo === 'auto', bus = tipo === 'bus', piedi = tipo === 'piedi', pesante = auto || bus;
  ride.jumps = !pesante;
  ride.acro = !piedi;
  ride.place = (...a) => { molla(); mettiGiu(...a); azzera(); };
  ride.lascia = () => { molla(); via?.(); azzera(); };
  // lascia l'appoggio della mano, se si era a metà di uno scavalcamento
  const molla = () => { if (s.scavalco?.presa) ride.figura?.afferra?.('destra', null); };
  // a piedi: urtati forte o caduti dall'alto si va per terra e ci si rialza
  if (piedi) ride.cadi = () => {
    if (s.caduta > 0) return false;
    molla();
    Object.assign(s, { caduta: 1.6, scavalco: null, aria: false, alto: null, vy: 0 });
    ride.air = false;
    ride.speed = 0;
    ride.message = 'A terra!';
    return true;
  };
  // SALTA davanti a un ostacolo basso: lo si scavalca (js/scavalca.js). Con qualcosa in mano no.
  const comincioScavalco = () => {
    if (!piedi || ride.carico || !ride.floor) return false;
    const da = { x: ride.x, y: ride.alto = ride.floor(ride.x, ride.z), z: ride.z };
    const o = ostacolo(city, ride, da.y, (x, z, da) => Math.max(quotaPiedi(city, x, z), city.ingombri?.quota(x, z, da + GRADINO) ?? -Infinity));
    if (!o) return false;
    s.scavalco = { ...o, da, t: 0, presa: false };
    ride.figura?.stato?.('vault');
    return true;
  };
  const scavalca = dt => {
    const v = s.scavalco, k = Math.min(1, (v.t += dt) / DURA), dolce = k * k * (3 - 2 * k);
    ride.x = v.da.x + (v.arrivo.x - v.da.x) * dolce;
    ride.z = v.da.z + (v.arrivo.z - v.da.z) * dolce;
    ride.speed = 0;
    ride.distance += Math.hypot(v.arrivo.x - v.da.x, v.arrivo.z - v.da.z) * dt / DURA;
    const y = v.da.y + (v.arrivo.y - v.da.y) * dolce + Math.sin(Math.PI * k) * (v.alto * 0.8 + 0.1);
    ride.object.position.set(ride.x, y, ride.z);
    // la mano sta sull'ostacolo mentre ci si passa sopra
    const presa = k > 0.2 && k < 0.65;
    if (presa || v.presa) ride.figura?.afferra?.('destra', presa ? v.mano : null);
    v.presa = presa;
    ride.disegna();
    if (k < 1) return;
    s.scavalco = null;
    ride.piedi = v.arrivo.y;
    ride.alto = v.arrivo.y;
    ride.speed = 1.2;
  };

  const stacca = (vy, input) => {
    Object.assign(s, { aria: true, vy, figure: [], figura: null, da: [ride.x, ride.z], marcia: { pedal: input.pedal, sprint: input.sprint },
      su: !input.su, giu: !input.giu, libera: Math.abs(input.tira || 0) < 0.4, tenuto: 9 });        // conta solo un tasto premuto dopo lo stacco
    if (s.alto === null) s.alto = ride.y;
  };

  const comincia = dati => {
    const input = s.libera ? dati : { ...dati, tira: 0 };
    const nome = Math.abs(input.steer) > 0.4 ? 'vite' : auto ? 'botte' : input.tira > 0.4 || input.giu && s.giu ? 'indietro'
      : input.tira < -0.4 || input.su && s.su ? 'avanti' : 'piega';
    s.figura = { ...FIGURE[nome], t: 0, verso: nome === 'vite' && input.steer > 0 ? -1 : 1 };
    ride.esterna = true;
    ride.message = `${s.figura.nome}!`;
  };

  const atterra = () => {
    const f = s.figura, metri = Math.hypot(ride.x - s.da[0], ride.z - s.da[1]);
    // le sospensioni incassano il colpo; se è duro si perde anche velocità
    const urto = Math.max(0, -s.vy);
    if (piedi) s.vmolla = -Math.min(2.4, urto * 0.26);
    else ride.toccata = s.vy;                          // i mezzi: sulle loro sospensioni (js/peso.js)
    ride.atterrato = true;                             // la velocità persa qui non è un incidente
    if (urto > 7) ride.speed *= Math.max(0.7, 1 - (urto - 7) * 0.05);
    const botta = piedi && urto > 8;                   // una caduta da più di tre metri: non si resta in piedi
    s.aria = ride.air = false;
    s.vy = 0;
    // un giro rimasto a metà: si cade
    if (f) {
      const k = f.t / f.dura;
      if (f.posa ? k > 0.15 && k < 0.85 : k < 0.86) {
        s.figura = null;
        s.caduta = 1.6;
        ride.speed = 0;
        ride.message = `Caduto! ${f.nome} non finito`;
        return;
      }
      s.figure.push(f);
      s.figura = null;
    }
    if (s.figure.length) {
      const tot = (Math.round(metri * 10) + s.figure.reduce((n, f) => n + f.punti, 0)) * s.figure.length;
      const record = tot > (ride.record || 0);
      ride.record = Math.max(tot, ride.record || 0);
      ride.message = `${s.figure.map(f => f.nome).join(' + ')}: ${Math.round(metri)} m, ${punti(tot)} punti${record ? ', il tuo migliore!' : ''}`;
    } else if (metri > 7) ride.message = `Salto di ${Math.round(metri)} metri`;
    if (botta) s.caduta = 1.6, ride.speed = 0, ride.message = 'Atterraggio duro: a terra';
  };

  // derapate lunghe, testacoda e ciambelle (GAS + DERAPA + sterzo quasi da fermi)
  const sbandate = (dt, input, segni) => {
    const v = Math.abs(ride.speed), prima = s.rotta ?? ride.heading;
    const ciambella = input.hand && input.pedal && Math.abs(input.steer) > 0.5 && v < 4;
    if (ciambella) {
      const a = ride.heading, b = a - Math.sign(input.steer) * (auto ? 2.8 : 3.4) * dt, dietro = auto ? 1.3 : 0.55;
      ride.x += (Math.sin(b) - Math.sin(a)) * dietro;          // si gira attorno al muso, la coda spazza
      ride.z += (Math.cos(b) - Math.cos(a)) * dietro;
      ride.heading = ride.object.rotation.y = b;
      ride.object.position.x = ride.x; ride.object.position.z = ride.z;
      ride.marks.last = segni;
      ride.marks.draw(ride.x, ride.z, b);
    }
    s.rotta = ride.heading;
    if (ciambella || ride.loose && v > 1.5) {
      s.giri += Math.abs(Math.atan2(Math.sin(ride.heading - prima), Math.cos(ride.heading - prima)));
      if (!ciambella && Math.abs(ride.drift) > 0.2) s.scia += v * dt;
      const n = Math.floor(s.giri / GIRO);
      if (n > s.contati) {
        s.contati = n;
        ride.message = `${ciambella ? 'Ciambella' : 'Testacoda'} 360°${n > 1 ? ` ×${n}` : ''}, ${punti(n * 250)} punti`;
      }
    } else {
      if (s.scia > 12 && !s.contati) ride.message = `Derapata di ${Math.round(s.scia)} metri, ${punti(Math.round(s.scia) * 10)} punti`;
      s.scia = s.giri = s.contati = 0;
    }
  };

  ride.update = (dt, input) => {
    if (ride.caduto) input = { steer: 0 };                  // per terra dopo un incidente (js/urti.js)
    const premuto = !pesante && !!input.jump, trick = !piedi && !!input.trick;
    if (s.scavalco || premuto && !s.premuto && !s.aria && !(s.caduta > 0) && comincioScavalco()) {
      scavalca(dt);
      s.premuto = premuto; s.trick = trick;
      return;
    }
    if (s.caduta > 0) {                                     // a terra, ci si rialza
      s.caduta -= dt;
      guida(dt, { steer: 0 });
      ride.speed = 0;
      const giu = Math.min(1, (1.6 - s.caduta) * 5, Math.max(0, s.caduta) * 2.5);
      ruota(root, 0, 0.25, 0, 0, 0, giu * (auto ? GIRO / 2 : 1.4));
      if (s.caduta <= 0) { ride.esterna = false; root.position.set(0, 0, 0); root.quaternion.identity(); }
      s.premuto = premuto; s.trick = trick;
      return;
    }
    ride.air = s.aria;
    // in aria il mezzo va per inerzia; a piedi si continua a correre
    const segni = ride.marks?.last.slice();
    guida(dt, s.aria ? { steer: 0, slow: input.slow, aria: true, ...tipo === 'piedi' ? s.marcia : {} } : input);
    if (!s.aria && ride.skids) sbandate(dt, input, segni);
    const quota = quotaRampa(city, ride.x, ride.z), g = base() + quota + (s.aria ? ruote?.medio ?? 0 : 0);
    if (!s.aria) {
      const prima = s.alto ?? g, segue = (g - prima) / Math.max(dt, 1e-3), v = Math.abs(ride.speed);
      const rampa = s.q > 0.6 && quota === 0 && v > 3;                 // finita la rampa: si vola
      // dosso preso forte: le sospensioni dicono che le ruote non toccano più (js/sospensioni.js)
      // si vola solo se fra un attimo il suolo sarà davvero più sotto: niente saltelli di un fotogramma
      const T = 0.15, lancio = Math.max(0, ride.stacco ?? 0);
      const dosso = !piedi && v > 8 && ride.stacco != null && ride.stacco > -0.5 &&
        g + lancio * T - G * T * T / 2 > city.height(ride.x + Math.sin(ride.heading) * ride.speed * T, ride.z + Math.cos(ride.heading) * ride.speed * T) + 0.04;
      s.alto = g;
      if (premuto && !s.premuto) { stacca(Math.max(0, s.vy) + SALTO[id], input); s.tenuto = 0; }
      // a piedi, oltre un bordo alto si cade davvero invece di scendere di scatto
      else if (piedi && s.alto !== null && prima - g > 0.9 && prima - g < 30) stacca(0, input), s.alto = prima;
      else if (rampa) stacca(Math.min(bus ? 4.5 : 7.5, v * 0.3 + 2), input), s.alto = prima;
      else if (dosso) stacca(lancio, input), s.alto = g;
      else s.vy = Math.max(-6, Math.min(7, segue));
    }
    s.q = quota;
    let rx = 0, ry = 0, rz = 0, y = centro, x = 0, z = 0;
    if (s.aria) {
      // tenendo premuto SALTA si va più in alto
      const spinta = premuto && s.tenuto < 0.35 && s.vy > 0;
      s.tenuto = premuto ? s.tenuto + dt : 9;
      s.vy -= (spinta ? G * 0.45 : G) * dt;
      s.alto += s.vy * dt;
      if (Math.abs(input.tira || 0) < 0.4) s.libera = true;
      if (!input.su) s.su = true;
      if (!input.giu) s.giu = true;
      if (s.figura) {
        const f = s.figura;
        f.t += dt;
        if (f.t >= f.dura) {
          s.figure.push(f);
          // ACRO ancora premuto e quota abbastanza: se ne fa un'altra di fila
          const ancora = trick && !f.posa && tempoDiVolo(s.vy, s.alto - g, G) > f.dura * 1.05;
          s.figura = ancora ? { ...f, t: 0 } : null;
          if (ancora) ride.message = `${f.nome} ×${s.figure.length + 1}!`;
        }
      } else if (!bus && trick && !s.trick && s.alto - g > 0.15) comincia(input);
      if (s.alto <= g && s.vy < 0) { s.alto = g; atterra(); if (!s.caduta) ride.esterna = false; }
    }
    const f = s.figura;
    if (f) {
      const k = Math.min(1, f.t / f.dura), a = f.posa ? Math.sin(k * Math.PI) * f.giro : f.giro * f.verso * k * k * (3 - 2 * k);
      if (f.asse === 'x') rx = a; else if (f.asse === 'y') ry = a; else rz = a;
    } else if (!s.aria) {
      // a terra ACRO tenuto: impennata; frenando, sulla ruota davanti; auto e corriera su due ruote
      const veloce = Math.abs(ride.speed) > (pesante ? 7 : 2.5), vuole = trick && veloce;
      const davanti = vuole && !pesante && !!input.brake && ride.speed > 0;
      if (vuole && !s.ruote && !s.muso) { s.lato = ride.steer < 0 ? -1 : 1; s.inizio = ride.distance; s.cosa = davanti ? 'Sulla ruota davanti' : auto || bus ? 'Su due ruote' : 'Impennata'; }
      s.ruote += ((vuole && !davanti ? 1 : 0) - s.ruote) * Math.min(1, dt * 5);
      s.muso += ((davanti ? 1 : 0) - s.muso) * Math.min(1, dt * 7);
      if (!vuole && s.inizio !== undefined) {
        const m = Math.round(ride.distance - s.inizio);
        if (m > 5) ride.message = `${s.cosa} per ${m} metri, ${punti(m * 10)} punti`;
        s.inizio = undefined;
      }
      if (s.ruote < 0.01) s.ruote = 0;
      if (s.muso < 0.01) s.muso = 0;
      if (pesante && s.ruote) { rz = s.lato * s.ruote * (bus ? 0.3 : 0.5); x = -s.lato * (bus ? 1.15 : 0.85); y = 0; }
      else if (s.muso > s.ruote) { rx = s.muso * 0.5; y = 0.33; z = 0.65; }
      else if (s.ruote) { rx = -s.ruote * 0.62; y = 0.33; z = -0.65; }
    }
    ruota(root, x, y, z, rx, ry, rz);
    if (s.aria || quota) ride.object.position.y = s.alto;
    // gradini e dislivelli sotto le singole ruote: il mezzo sale e si storce (js/appoggio.js)
    const su = ruote?.passo(dt);
    if (su && !s.aria && !quota) {
      ride.object.position.y += su.y;
      qp.setFromEuler(ep.set(su.rx, 0, su.rz));
      root.quaternion.premultiply(qp);
      root.position.applyQuaternion(qp);
    }
    ride.alto = s.aria || quota ? s.alto : ride.alto;
    // la molla delle sospensioni, smorzata
    if (s.molla || s.vmolla) {
      const h = Math.min(dt, 0.033);
      s.vmolla += (-s.molla * 170 - s.vmolla * 13) * h;
      s.molla += s.vmolla * h;
      if (Math.abs(s.molla) < 0.003 && Math.abs(s.vmolla) < 0.03) s.molla = s.vmolla = 0;
      root.position.y += Math.max(-0.16, Math.min(0.1, s.molla));
    }
    ride.air = s.aria;
    s.premuto = premuto; s.trick = trick;
  };
}

// aereo da turismo ed elicottero: tonneau e giro della morte guidati, sovrapposti al volo
function aereo(ride, R = 32, giroDura = 4.5, rollioDura = 1.8) {
  const guida = ride.update.bind(ride), mettiGiu = ride.place.bind(ride);
  const off = new THREE.Vector3();
  let f = null, prima = false;
  ride.acro = true;
  const azzera = () => { f = null; off.set(0, 0, 0); ride.esterna = false; };
  ride.place = (...a) => { mettiGiu(...a); azzera(); };
  ride.update = (dt, input) => {
    ride.object.position.sub(off);
    off.set(0, 0, 0);
    guida(dt, input);
    if (input.trick && !prima && !f) {
      const rollio = Math.abs(input.steer) > 0.4;
      if (ride.y - ride.surface(ride.x, ride.z) < 40) ride.message = 'Troppo basso per le acrobazie: sali ancora';
      else {
        f = { t: 0, dura: rollio ? rollioDura : giroDura, rollio, verso: input.steer > 0 ? 1 : -1 };
        ride.message = rollio ? 'Tonneau!' : 'Giro della morte!';
      }
    }
    prima = !!input.trick;
    if (f) {
      f.t += dt;
      const k = Math.min(1, f.t / f.dura), a = GIRO * k * k * (3 - 2 * k), r = ride.model.root.rotation;
      if (f.rollio) r.z += a * f.verso;
      else {
        r.x -= a;
        off.set(Math.sin(ride.heading) * R * Math.sin(a) * 0.7, R * (1 - Math.cos(a)), Math.cos(ride.heading) * R * Math.sin(a) * 0.7);
        ride.object.position.add(off);
      }
      ride.esterna = true;
      if (k >= 1) { ride.message = `${f.rollio ? 'Tonneau' : 'Giro della morte'} riuscito, ${punti(f.rollio ? 300 : 800)} punti`; f = null; ride.esterna = false; }
    }
  };
}

// Frecce e caccia si pilotano già liberamente: il pulsante tiene la cloche per loro
function acrobatico(ride) {
  const guida = ride.update.bind(ride), mettiGiu = ride.place.bind(ride);
  let f = null, prima = false;
  ride.acro = true;
  ride.place = (...a) => { mettiGiu(...a); f = null; };
  ride.update = (dt, input) => {
    if (input.trick && !prima && !f) {
      const rollio = Math.abs(input.steer) > 0.4;
      f = { rollio, verso: input.steer > 0 ? 1 : -1, fatto: 0 };
      ride.message = rollio ? 'Tonneau!' : 'Giro della morte!';
    }
    prima = !!input.trick;
    if (!f) return guida(dt, input);
    guida(dt, { ...input, giro: true, steer: f.rollio ? f.verso : 0, pitch: f.rollio ? 0 : 1 });
    f.fatto += dt * (f.rollio ? 2.6 * Math.abs(ride.steer) : 1.15);
    // vicino a terra la protezione riprende il comando: se il giro era quasi chiuso, vale
    const basso = ride.warn?.startsWith('Troppo basso');
    if (basso && f.fatto < GIRO * 0.7) { f = null; ride.message = 'Troppo basso per finire: sali e riprova'; }
    else if (basso || f.fatto >= GIRO - 0.12) {
      ride.message = `${f.rollio ? 'Tonneau' : 'Giro della morte'} riuscito, ${punti(f.rollio ? 300 : 800)} punti`;
      f = null;
    }
  };
}

// in caduta libera: capriole e avvitamenti del paracadutista
function paracadute(ride) {
  const guida = ride.update.bind(ride), mettiGiu = ride.place.bind(ride);
  const root = ride.pilota.root;
  let f = null, prima = false;
  const fine = () => { f = null; root.position.set(0, 0, 0); root.quaternion.identity(); };
  ride.acro = true;
  ride.place = (...a) => { mettiGiu(...a); fine(); };
  ride.update = (dt, input) => {
    guida(dt, input);
    if (ride.fase !== 'caduta') { if (f) fine(); prima = !!input.trick; return; }
    if (input.trick && !prima && !f) {
      const nome = Math.abs(input.steer) > 0.4 ? 'vite' : input.tira > 0.4 || input.giu ? 'indietro' : 'avanti';
      f = { ...FIGURE[nome], t: 0 };
      ride.message = `${f.nome}!`;
    }
    prima = !!input.trick;
    if (!f) return;
    f.t += dt;
    const k = Math.min(1, f.t / (f.dura * 1.3)), a = f.giro * k * k * (3 - 2 * k);
    ruota(root, 0, 1, 0, f.asse === 'x' ? a : 0, f.asse === 'y' ? a : 0, 0);
    if (k >= 1) { ride.message = `${f.nome} riuscito, ${punti(f.punti)} punti`; fine(); }
  };
}

// deltaplano, parapendio e paracadute aperto: di lato la spirale stretta (si perde quota in
// fretta), dritto il looping, che vuole velocità e quota
function vela(ride) {
  const guida = ride.update.bind(ride), mettiGiu = ride.place.bind(ride);
  const off = new THREE.Vector3(), R = 9;
  let f = null, prima = false;
  ride.acro = true;
  ride.place = (...a) => { mettiGiu(...a); f = null; off.set(0, 0, 0); };
  ride.update = (dt, input) => {
    const P = ride.object.position;
    P.sub(off);
    off.set(0, 0, 0);
    guida(dt, f && !f.lato ? { ...input, steer: 0 } : input);
    const inVolo = ride.fase === 'volo';
    if (!inVolo) f = null;
    if (inVolo && input.trick && !prima && !f) {
      const lato = Math.abs(input.steer) > 0.4 ? Math.sign(input.steer) : 0;
      if (ride.y - ride.surface(ride.x, ride.z) < 60) ride.message = 'Troppo basso per le acrobazie: sali ancora';
      else if (!lato && (ride.tipo === 'paracadute' || ride.speed < 8)) ride.message = ride.tipo === 'paracadute'
        ? 'Col paracadute: inclina di lato e ACRO per la spirale' : 'Troppo lento per il looping: spingi la leva e riprova';
      else {
        f = { t: 0, dura: lato ? 3.2 : 3.6, lato };
        ride.message = lato ? 'Spirale!' : 'Looping!';
      }
    }
    prima = !!input.trick;
    if (!f) return;
    f.t += dt;
    const k = Math.min(1, f.t / f.dura), morbido = k * k * (3 - 2 * k), a = GIRO * morbido, r = ride.model.root.rotation;
    if (f.lato) {
      const forza = Math.sin(Math.PI * k);
      ride.heading -= f.lato * dt * 2 * GIRO / f.dura;          // due giri stretti
      ride.object.rotation.y = ride.heading;
      r.z += f.lato * forza * 0.6;
      P.y = Math.max(ride.surface(ride.x, ride.z) + 3, P.y - dt * 14 * forza);
    } else {
      r.x -= a;
      off.set(Math.sin(ride.heading) * R * Math.sin(a) * 0.7, R * (1 - Math.cos(a)), Math.cos(ride.heading) * R * Math.sin(a) * 0.7);
      P.add(off);
    }
    if (k >= 1) { ride.message = `${f.lato ? 'Spirale riuscita' : 'Looping riuscito'}, ${punti(f.lato ? 400 : 900)} punti`; f = null; }
  };
}

// motoscafo, offshore e moto d'acqua: SALTA quando si corre; in aria (anche sulle onde) ACRO
function acqua(ride, id) {
  const guida = ride.update.bind(ride), mettiGiu = ride.place.bind(ride);
  const moto = id === 'acquascooter', stacco = moto ? 6 : 5.6;
  let figure = [], f = null, premutoPrima = false, trickPrima = false;
  const azzera = () => { figure = []; f = null; ride.esterna = false; };
  ride.jumps = ride.acro = true;
  ride.place = (...a) => { mettiGiu(...a); azzera(); };
  ride.update = (dt, input) => {
    const volava = !!ride.volo;
    guida(dt, input);
    if (input.jump && !premutoPrima && !ride.volo) {
      if (ride.speed < 7) ride.message = 'Per saltare prima prendi velocità';
      else ride.volo = { y: ride.visto ?? 0, vy: stacco, becco: -0.12, rollio: 0, giro: 0 };
    }
    premutoPrima = !!input.jump;
    if (ride.volo && input.trick && !trickPrima && !f && dt > 0) {
      const nome = Math.abs(input.steer) > 0.4 ? 'vite' : moto ? 'indietro' : 'botte';
      const dura = 0.75, resta = tempoDiVolo(ride.volo.vy, ride.volo.y - (ride.visto ?? 0), 9.81);
      if (resta < dura * 0.9) ride.message = 'Troppo tardi: ACRO appena stacchi';
      else {
        f = { ...FIGURE[nome], dura, t: 0, verso: nome === 'vite' && input.steer > 0 ? -1 : 1 };
        ride.esterna = true;
        ride.message = `${f.nome}!`;
      }
    }
    trickPrima = !!input.trick;
    if (f) {
      f.t += dt;
      const k = Math.min(1, f.t / f.dura), a = f.giro * f.verso * k * k * (3 - 2 * k);
      ride.model.root.rotation[f.asse] += a;
      if (k >= 1) { figure.push(f); f = null; }
    }
    if (ride.volo || !(volava || figure.length || f)) return;
    if (f && f.t / f.dura < 0.86) {                             // giro a metà: tuffo
      ride.speed *= 0.2;
      ride.message = `Tuffo! ${f.nome} non finito`;
    } else {
      if (f) figure.push(f);
      if (figure.length) ride.message = `${figure.map(g => g.nome).join(' + ')}: ${punti(figure.reduce((n, g) => n + g.punti, 0) * figure.length)} punti`;
    }
    azzera();
  };
}

// rampe nei luoghi che non ne hanno di disegnate a mano: in uno spiazzo libero vicino a una partenza,
// fuori strada, in piano, con lo spazio per la rincorsa e per ricadere
const dentro = (x, z, r) => {
  let odd = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
    if ((r[i + 1] > z) !== (r[j + 1] > z) && x < r[i] + (z - r[i + 1]) / (r[j + 1] - r[i + 1]) * (r[j] - r[i])) odd = !odd;
  return odd;
};
export function postiRampe(city, partenze, binari) {
  const posti = [];
  const libero = (x, z) => !city.onRoad(x, z) && !binari?.(x, z)
    && ![...city.walls.near(x, z, 4)].some(w => segmentDistance(x, z, ...w).d < 3.5)
    && !city.areas.some(a => a.kind === 'water' && x >= a.box[0] && x <= a.box[2] && z >= a.box[1] && z <= a.box[3]
      && a.rings.filter(r => dentro(x, z, r)).length % 2);
  for (const p of partenze) {
    if (posti.length >= 8 || posti.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 250)) continue;
    cerca: for (let r = 20; r <= 260; r += 12)
      for (let k = 0; k < 16; k++) {
        const x = p.x + Math.sin(k * GIRO / 16) * r, z = p.z + Math.cos(k * GIRO / 16) * r;
        for (let j = 0; j < 4; j++) {
          const h = j * GIRO / 8, sn = Math.sin(h), cs = Math.cos(h), y = city.height(x, z);
          let ok = true;
          for (let a = -18; a <= 30 && ok; a += 3)
            for (const l of [-3, 0, 3]) if (!libero(x + sn * a + cs * l, z + cs * a - sn * l)) { ok = false; break; }
          if (ok && [-18, 10, 30].every(a => Math.abs(city.height(x + sn * a, z + cs * a) - y) < 1.5)) { posti.push([x, z, h]); break cerca; }
        }
      }
  }
  return posti;
}
