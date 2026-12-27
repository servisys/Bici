// Salti e acrobazie. Si aggiungono ai mezzi senza toccarne la guida: si avvolge update(), e quello
// che gira è solo il modello (model.root), attorno al suo baricentro.
// input.trick è il pulsante ACRO (tasto K); la direzione la danno la levetta o le frecce.
import * as THREE from '../vendor/three.module.min.js';
import { segmentDistance } from './data.js';
import { quotaRampa } from './moto.js';

const G = 7;                                   // gravità un po’ da videogioco: c’è il tempo di girarsi
const GIRO = Math.PI * 2;
const TERRA = { bici: 'ruote', babbo: 'ruote', motostrada: 'ruote', motocross: 'ruote', auto: 'auto', piedi: 'piedi' };
const SALTO = { bici: 3.6, babbo: 3.4, motostrada: 4.2, motocross: 5.6, auto: 3.4, piedi: 3.4 };

// asse, ampiezza, durata, punti; «posa» va e torna invece di fare il giro
const FIGURE = {
  indietro: { nome: 'Salto mortale indietro', asse: 'x', giro: -GIRO, dura: 0.85, punti: 500 },
  avanti: { nome: 'Salto mortale in avanti', asse: 'x', giro: GIRO, dura: 0.9, punti: 600 },
  vite: { nome: 'Avvitamento', asse: 'y', giro: GIRO, dura: 0.7, punti: 300 },
  piega: { nome: 'Table top', asse: 'z', giro: 1.35, dura: 0.7, punti: 200, posa: true },
  stella: { nome: 'Ruota', asse: 'z', giro: GIRO, dura: 0.75, punti: 400 },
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
  if (tipo) aTerra(ride, id, tipo, city);
  else if (id === 'aereo') aereo(ride);
  else if (ride.aim) acrobatico(ride);                 // Frecce e caccia
  else if (id === 'paracadute') paracadute(ride);
}

function aTerra(ride, id, tipo, city) {
  const guida = ride.update.bind(ride), mettiGiu = ride.place.bind(ride), via = ride.lascia?.bind(ride);
  const root = ride.model.root, centro = tipo === 'auto' ? 0.8 : 0.9;
  const base = () => ride.floor ? ride.floor(ride.x, ride.z) : city.height(ride.x, ride.z);
  let s;
  const azzera = () => {
    s = { aria: false, alto: null, vy: 0, figure: [], figura: null, caduta: 0, ruote: 0, prima: 0, q: 0 };
    ride.air = ride.esterna = false;
    root.position.set(0, 0, 0);
    root.quaternion.identity();
  };
  azzera();
  // l'auto non salta a comando e non fa figure: le resta la derapata (e il volo dalle rampe)
  const auto = tipo === 'auto';
  ride.acro = ride.jumps = !auto;
  ride.place = (...a) => { mettiGiu(...a); azzera(); };
  ride.lascia = () => { via?.(); azzera(); };

  const stacca = (vy, input) => {
    Object.assign(s, { aria: true, vy, figure: [], figura: null, da: [ride.x, ride.z], marcia: { pedal: input.pedal, sprint: input.sprint },
      su: !input.su, giu: !input.giu, libera: Math.abs(input.tira || 0) < 0.4 });                    // conta solo un tasto premuto dopo lo stacco
    if (s.alto === null) s.alto = ride.y;
  };

  const comincia = dati => {
    const input = s.libera ? dati : { ...dati, tira: 0 };
    const nome = Math.abs(input.steer) > 0.4 ? 'vite' : input.tira > 0.4 || input.giu && s.giu ? 'indietro'
      : input.tira < -0.4 || input.su && s.su ? 'avanti' : tipo === 'piedi' ? 'stella' : 'piega';
    s.figura = { ...FIGURE[nome], t: 0, verso: nome === 'vite' && input.steer > 0 ? -1 : 1 };
    ride.esterna = true;
    ride.message = `${s.figura.nome}!`;
  };

  const atterra = () => {
    const f = s.figura, metri = Math.hypot(ride.x - s.da[0], ride.z - s.da[1]);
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
  };

  ride.update = (dt, input) => {
    const premuto = !auto && !!input.jump, trick = !auto && !!input.trick;
    if (s.caduta > 0) {                                     // a terra, ci si rialza
      s.caduta -= dt;
      guida(dt, { steer: 0 });
      ride.speed = 0;
      const giu = Math.min(1, (1.6 - s.caduta) * 5, Math.max(0, s.caduta) * 2.5);
      ruota(root, 0, 0.25, 0, tipo === 'piedi' ? giu * 1.45 : 0, 0, tipo === 'piedi' ? 0 : giu * (tipo === 'auto' ? GIRO / 2 : 1.4));
      if (s.caduta <= 0) { ride.esterna = false; root.position.set(0, 0, 0); root.quaternion.identity(); }
      s.premuto = premuto; s.trick = trick;
      return;
    }
    ride.air = s.aria;
    // in aria il mezzo va per inerzia; a piedi si continua a correre
    guida(dt, s.aria ? { steer: 0, slow: input.slow, aria: true, ...tipo === 'piedi' ? s.marcia : {} } : input);
    const quota = quotaRampa(city, ride.x, ride.z), g = base() + quota;
    if (!s.aria) {
      const prima = s.alto ?? g, segue = (g - prima) / Math.max(dt, 1e-3), v = Math.abs(ride.speed);
      const rampa = s.q > 0.6 && quota === 0 && v > 3;                 // finita la rampa: si vola
      const dosso = !auto && v > 9 && s.vy - segue > 3 && prima + s.vy * dt - G * dt * dt > g && !city.onRoad(ride.x, ride.z);
      s.alto = g;
      if (premuto && !s.premuto) stacca(Math.max(0, s.vy) + SALTO[id], input);
      else if (rampa) stacca(Math.min(7.5, v * 0.3 + 2), input), s.alto = prima;
      else if (dosso) stacca(s.vy, input), s.alto = prima;
      else if (tipo === 'piedi' && trick && !s.trick) {                // da fermi: salto e figura insieme
        stacca(4.6, input);
        comincia(input.steer || input.tira || input.giu ? input : { ...input, tira: -1 });
      } else s.vy = Math.max(-6, Math.min(7, segue));
    }
    s.q = quota;
    let rx = 0, ry = 0, rz = 0, y = centro, x = 0, z = 0;
    if (s.aria) {
      s.vy -= G * dt;
      s.alto += s.vy * dt;
      if (Math.abs(input.tira || 0) < 0.4) s.libera = true;
      if (!input.su) s.su = true;
      if (!input.giu) s.giu = true;
      if (s.figura) {
        const f = s.figura;
        f.t += dt;
        if (f.t >= f.dura) { s.figure.push(f); s.figura = null; }
      } else if (trick && !s.trick && s.alto - g > 0.15) comincia(input);
      if (s.alto <= g && s.vy < 0) { s.alto = g; atterra(); if (!s.caduta) ride.esterna = false; }
    }
    const f = s.figura;
    if (f) {
      const k = Math.min(1, f.t / f.dura), a = f.posa ? Math.sin(k * Math.PI) * f.giro : f.giro * f.verso * k * k * (3 - 2 * k);
      if (f.asse === 'x') rx = a; else if (f.asse === 'y') ry = a; else rz = a;
    } else if (!s.aria) {
      // a terra ACRO tenuto: impennata (due e tre ruote), in auto su due ruote
      const vuole = trick && tipo !== 'piedi' && Math.abs(ride.speed) > (tipo === 'auto' ? 7 : 2.5);
      if (vuole && !s.ruote) { s.lato = ride.steer < 0 ? -1 : 1; s.inizio = ride.distance; }
      s.ruote += ((vuole ? 1 : 0) - s.ruote) * Math.min(1, dt * 5);
      if (!vuole && s.inizio !== undefined) {
        const m = Math.round(ride.distance - s.inizio);
        if (m > 5) ride.message = `${tipo === 'auto' ? 'Su due ruote' : 'Impennata'} per ${m} metri, ${punti(m * 10)} punti`;
        s.inizio = undefined;
      }
      if (s.ruote < 0.01) s.ruote = 0;
      else if (tipo === 'auto') { rz = s.lato * s.ruote * 0.5; x = -s.lato * 0.85; y = 0; }
      else { rx = -s.ruote * 0.62; y = 0.33; z = -0.65; }
    }
    ruota(root, x, y, z, rx, ry, rz);
    if (s.aria || quota) ride.object.position.y = s.alto;
    ride.alto = s.aria || quota ? s.alto : ride.alto;
    ride.air = s.aria;
    s.premuto = premuto; s.trick = trick;
  };
}

// l’aereo da turismo: tonneau e giro della morte guidati, sovrapposti al volo
function aereo(ride) {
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
        f = { t: 0, dura: rollio ? 1.8 : 4.5, rollio, verso: input.steer > 0 ? 1 : -1 };
        ride.message = rollio ? 'Tonneau!' : 'Giro della morte!';
      }
    }
    prima = !!input.trick;
    if (f) {
      f.t += dt;
      const k = Math.min(1, f.t / f.dura), a = GIRO * k * k * (3 - 2 * k), r = ride.model.root.rotation;
      if (f.rollio) r.z += a * f.verso;
      else {
        const R = 32;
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
    if (posti.length >= 5 || posti.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 250)) continue;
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
