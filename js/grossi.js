// I due mezzi grandi: la corriera e il treno. La corriera gira dove ci sta (è lunga 11 m);
// il treno segue i binari veri, prende gli scambi con lo sterzo e si ferma dove finiscono.
import { quandoServe } from './quando-serve.js';
import { postoCorriera, postoTreno } from './posto.js';
import * as THREE from '../vendor/three.module.min.js';
import { Ride } from './mezzi.js';
import { segmentDistance } from './data.js';
import { VELOCITA, FRENO_MOTORE } from './velocita.js';
import { modelloCorriera, carrozza } from './grandi.js';

const liscio = (color, shininess = 50) => new THREE.MeshPhongMaterial({ color, shininess, specular: '#555555' });
function scatola(parent, material, x, y, z, w, h, d) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
// un cruscotto semplice, in coordinate dell’occhio
export class Corriera extends Ride {
  constructor(city, scene) {
    super(city, scene);
    Object.assign(this, { eye: 2.5, muso: 4.9, chase: { dist: 19, height: 6 }, drives: true, dietro: true });
    const root = this.model.root;
    const c = modelloCorriera();
    root.add(c.root);
    this.wheels = c.wheels;
    this.scocca = c.scocca;
    this.guida = c.volante;
    const posto = postoCorriera(this);
    this.cabin = posto.root;
    this.volante = posto.wheel;
  }

  place(x, z, heading) {
    Object.assign(this, { x, z, heading, speed: 0, steer: 0 });
    this.sync(0);
  }

  update(dt, input) {
    const passi = Math.min(8, Math.max(1, Math.ceil(Math.abs(this.speed) * dt / 0.6)));
    for (let i = 0; i < passi; i++) this.passo(dt / passi, input);
  }

  passo(dt, input) {
    const city = this.city, v = this.speed, fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const slope = (city.height(this.x + fx * 4, this.z + fz * 4) - city.height(this.x - fx * 4, this.z - fz * 4)) / 8;
    const top = VELOCITA.corriera[input.slow ? 'piano' : 'vera'][input.sprint ? 1 : 0] * (input.sprint ? 1 : input.gas ?? 1);
    let next;
    if (input.pedal) next = v < 0 ? Math.min(0, v + 6 * dt) : v > top ? Math.max(top, v - 3 * dt) : Math.min(top, v + 1.8 * (1 - v / (top * 1.15)) * dt);
    else if (input.brake) next = v > 0.1 ? Math.max(0, v - 6 * dt) : Math.max(-3, v - 1.5 * dt);
    else if (input.aria) next = v;
    else next = Math.abs(v) < 0.3 ? 0 : v - Math.sign(v) * (FRENO_MOTORE.corriera + 0.0006 * v * v) * dt;
    this.speed = next;
    this.steer += (input.steer - this.steer) * Math.min(1, dt * (input.steer ? 3.4 : 5));      // il volante pesa
    const yaw = this.steer * Math.min(0.75, 5.5 / Math.max(Math.abs(next), 0.1)) * Math.min(1, Math.abs(next) / 2.5) * Math.sign(next);
    const prima = this.heading, px = this.x, pz = this.z;
    this.heading -= yaw * dt;
    // si gira attorno alle ruote di dietro: il muso allarga, la coda taglia poco
    this.x += Math.sin(this.heading) * next * dt + (Math.sin(this.heading) - Math.sin(prima)) * 3;
    this.z += Math.cos(this.heading) * next * dt + (Math.cos(this.heading) - Math.cos(prima)) * 3;
    this.collide();
    this.distance += Math.hypot(this.x - px, this.z - pz);
    for (const w of this.wheels) w.rotation.x += next * dt / 0.52;
    this.volante.rotation.z = -this.steer * 2.2;
    this.guida.rotation.z = -this.steer * 2.2;
    for (const w of this.wheels) if (w.position.z > 0) w.rotation.y = -this.steer * 0.5;
    this.sync(slope);
  }

  // cinque cerchi lungo la fiancata: dove non ci stanno, la corriera non passa
  collide() {
    const R = 1.2, city = this.city;
    for (let pass = 0; pass < 2; pass++)
      for (const capo of [4.3, 2.15, 0, -2.15, -4.3]) {
        const cx = this.x + Math.sin(this.heading) * capo, cz = this.z + Math.cos(this.heading) * capo;
        for (const w of city.walls.near(cx, cz, R)) {
          const q = segmentDistance(cx, cz, ...w);
          if (q.d >= R || q.d < 1e-4 || city.inOpening(w, q.x, q.z) || this.scavalca?.(w, q.x, q.z)) continue;
          const k = (R - q.d) / q.d;
          this.x += (cx - q.x) * k;
          this.z += (cz - q.z) * k;
          this.speed *= 0.97;
        }
      }
  }

  sync(slope) {
    this.object.position.set(this.x, this.city.height(this.x, this.z), this.z);
    this.object.rotation.set(-Math.atan(Math.max(-0.2, Math.min(0.2, slope))), this.heading, 0, 'YXZ');
  }
}

// ---- il treno

// I binari diventano una rete di nodi (i vertici delle linee); le punte che toccano
// un’altra linea ci si attaccano.
function rete(rails) {
  let usati = rails.filter(r => !(r.flags & 4));
  if (!usati.length) usati = rails;
  const nodi = [], indice = new Map();
  const nodo = (x, z) => {
    const k = `${Math.round(x)},${Math.round(z)}`;
    let n = indice.get(k);
    if (n === undefined) { indice.set(k, n = nodi.length); nodi.push({ x, z, vicini: new Set() }); }
    return n;
  };
  const unisci = (a, b) => { if (a !== b) { nodi[a].vicini.add(b); nodi[b].vicini.add(a); } };
  const punte = [];
  for (const r of usati) {
    let prima;
    for (let i = 0; i < r.pts.length; i += 2) {
      const n = nodo(r.pts[i], r.pts[i + 1]);
      if (prima !== undefined) unisci(prima, n);
      prima = n;
    }
    punte.push(nodo(r.pts[0], r.pts[1]), prima);
  }
  for (const p of punte) {
    if (nodi[p].vicini.size !== 1) continue;
    const P = nodi[p], da = nodi[[...P.vicini][0]], verso = Math.atan2(P.x - da.x, P.z - da.z);
    // prima il binario su cui questa punta si innesta, anche se lì non ha un vertice
    let tratto, vicino = 2.5;
    nodi.forEach((A, i) => {
      for (const j of A.vicini) {
        if (j < i || i === p || j === p || P.vicini.has(i) || P.vicini.has(j)) continue;
        const q = segmentDistance(P.x, P.z, A.x, A.z, nodi[j].x, nodi[j].z);
        if (q.d >= vicino || Math.hypot(q.x - A.x, q.z - A.z) < 1 || Math.hypot(q.x - nodi[j].x, q.z - nodi[j].z) < 1) continue;
        const h = Math.atan2(nodi[j].x - A.x, nodi[j].z - A.z), angolo = Math.abs(Math.sin(h - verso));
        if (angolo < 0.6) { vicino = q.d; tratto = [i, j]; }          // gli incroci di traverso non contano
      }
    });
    if (tratto) {
      const [i, j] = tratto;
      nodi[i].vicini.delete(j); nodi[j].vicini.delete(i);
      unisci(i, p); unisci(p, j);
      continue;
    }
    const mio = [...nodi[p].vicini][0];
    let meglio, d = 6;
    nodi.forEach((n, i) => {
      if (i === p || i === mio || nodi[p].vicini.has(i)) return;
      const q = Math.hypot(n.x - nodi[p].x, n.z - nodi[p].z);
      let devia = Math.atan2(n.x - P.x, n.z - P.z) - verso;
      devia = Math.abs(Math.atan2(Math.sin(devia), Math.cos(devia)));
      if (q < d && (q < 1.5 || devia < 0.8)) { d = q; meglio = i; }
    });
    if (meglio !== undefined) unisci(p, meglio);
  }
  return nodi;
}

const CARRI = [20.6, 24, 24], STACCO = 0.2, LUNGO = CARRI.reduce((a, b) => a + b + STACCO, 0);

export class Treno extends Ride {
  get sulBinario() { return true; }          // va dove dicono i binari: non si appoggia alle strade
  constructor(city, scene) {
    super(city, scene);
    Object.assign(this, { eye: 3.3, muso: 0.3, chase: { dist: 70, height: 16 }, lontana: true, drives: true, dietro: true, message: null });
    this.carri = CARRI.map((l, i) => carrozza(l, i === 0));
    this.model.root.add(...this.carri);
    // il modello vero (js/treno-vero.js) sostituisce quello disegnato quando arriva; sennò resta questo
    quandoServe(this.carri[0], () => import('./treno-vero.js').then(m => m.monta(this.carri)).catch(e => console.warn('treno', e)));
    this.cabin = postoTreno(this);
  }

  // si mette sul binario più vicino
  place(x, z, heading) {
    this.speed = 0;
    this.steer = 0;
    this.scelta = 0;
    this.appena = false;
    this.lascia();
    // nella carta unica si va sulla rete di tutta la regione, in coordinate della carta
    const M = this.mappa;
    if (M) { this.nodi = M.rete.nodi; [x, z] = M.carta(x, z); }
    this.binari = !!(M || this.city.rails?.length);
    if (!this.binari) {
      Object.assign(this, { x, z, heading, via: null, message: 'Qui non ci sono binari: il treno si guida dove passa la ferrovia' });
      this.object.position.set(x, this.city.height(x, z), z);
      this.object.rotation.set(0, heading, 0);
      this.carri.forEach(c => c.visible = false);
      return;
    }
    this.nodi ||= rete(this.city.rails);
    // i tratti di binario qui vicino, dal più vicino: si prende il primo su cui il treno può muoversi
    const vicini = [];
    this.nodi.forEach((n, i) => {
      for (const j of n.vicini) {
        if (j < i) continue;
        const m = this.nodi[j];
        vicini.push([segmentDistance(x, z, n.x, n.z, m.x, m.z).d, i, j]);
      }
    });
    vicini.sort((p, q) => p[0] - q[0]);
    // quanta strada si può fare, andando da a verso b
    const corsa = (a, b) => {
      this.via = [a, b];
      this.lunghezze();
      while (this.fine < 800 && this.allunga(0)) { /* ancora */ }
      return this.fine;
    };
    let d, a, b;
    for (const [quanto, i, j] of vicini.slice(0, 40)) {
      [d, a, b] = [quanto, i, j];
      if (Math.max(corsa(a, b), corsa(b, a)) > 250) break;
    }
    // quanta se ne può fare davvero davanti al punto di partenza
    const davanti = (a, b) => {
      const p = segmentDistance(x, z, this.nodi[a].x, this.nodi[a].z, this.nodi[b].x, this.nodi[b].z);
      return corsa(a, b) - Math.hypot(p.x - this.nodi[a].x, p.z - this.nodi[a].z);
    };
    const verso = (this.nodi[b].x - this.nodi[a].x) * Math.sin(heading) + (this.nodi[b].z - this.nodi[a].z) * Math.cos(heading);
    if (verso < 0) [a, b] = [b, a];
    // si parte dalla parte dove il binario continua di più
    if (davanti(b, a) > davanti(a, b) + 100) [a, b] = [b, a];
    // prima si stende il convoglio all’indietro, poi si gira la lista: la testa è in fondo
    this.via = [b, a];
    this.lunghezze();
    // il punto del binario più vicino, e quanto manca da lì al nodo b
    const q = segmentDistance(x, z, this.nodi[a].x, this.nodi[a].z, this.nodi[b].x, this.nodi[b].z);
    const resto = Math.hypot(this.nodi[b].x - q.x, this.nodi[b].z - q.z);
    while (this.fine < LUNGO + this.dist(a, b) && this.allunga(0)) { /* ancora */ }
    this.gira();
    // in una stazione di testa la testa avanza fin dove il treno ci sta tutto
    const testa = this.fine - resto;
    while (this.fine < LUNGO && this.allunga(0)) { /* ancora */ }
    this.s = Math.min(this.fine, Math.max(testa, LUNGO));
    this.message = null;
    this.sync();
    if (d > 60) this.message = 'Il treno parte dal binario più vicino';
  }

  // un punto del binario nel riferimento di chi disegna (in città, nella carta unica, è un altro)
  locale(s) {
    const [x, z] = this.punto(s);
    return this.mappa ? this.mappa.locale(x, z) : [x, z];
  }

  get inGalleria() {
    if (!this.mappa || !this.via) return false;
    const i = this.tratto(this.s);
    return this.mappa.rete.inGalleria(this.via[i], this.via[i + 1]);
  }

  tratto(s) {
    let i = this.lun.length - 2;
    while (i > 0 && this.lun[i] > s) i--;
    return i;
  }

  lunghezze() {
    this.lun = [0];
    for (let i = 1; i < this.via.length; i++) this.lun.push(this.lun[i - 1] + this.dist(this.via[i - 1], this.via[i]));
    this.fine = this.lun[this.lun.length - 1];
  }
  dist(a, b) { return Math.hypot(this.nodi[b].x - this.nodi[a].x, this.nodi[b].z - this.nodi[a].z); }

  // dove si può andare arrivando in b da a, dalla più a destra alla più a sinistra
  uscite(a, b) {
    const A = this.nodi[a], B = this.nodi[b];
    const h = Math.atan2(B.x - A.x, B.z - A.z);
    let scelte = [...B.vicini].filter(c => c !== a).map(c => {
      const C = this.nodi[c], d = Math.atan2(C.x - B.x, C.z - B.z) - h;
      return { c, d: Math.atan2(Math.sin(d), Math.cos(d)) };
    }).filter(o => Math.abs(o.d) < 1.2);
    return scelte.sort((p, q) => p.d - q.d);          // angolo che cala = a destra
  }

  // fra le uscite: quella dalla parte scelta, sennò la più dritta
  preferita(scelte, lato) {
    if (lato > 0) return scelte[0];
    if (lato < 0) return scelte[scelte.length - 1];
    return scelte.reduce((m, o) => Math.abs(o.d) < Math.abs(m.d) ? o : m);
  }

  // aggiunge il tratto di binario che continua
  allunga(lato) {
    const n = this.via.length, a = this.via[n - 2], b = this.via[n - 1];
    const scelte = this.uscite(a, b);
    if (!scelte.length) return false;
    const c = this.preferita(scelte, lato).c;
    this.via.push(c);
    this.lun.push(this.fine += this.dist(b, c));
    return true;
  }

  // il primo scambio davanti: a che distanza e da che parte si andrà
  scambio() {
    let a = this.via[this.via.length - 2], b = this.via[this.via.length - 1], d = this.fine - this.s;
    while (d < 350) {
      const scelte = this.uscite(a, b);
      if (!scelte.length) return { d, fine: true };
      if (scelte.length > 1) {
        const dritta = this.preferita(scelte, 0), presa = this.preferita(scelte, this.scelta);
        const lato = o => o === dritta ? 0 : o.d < dritta.d ? 1 : -1;
        return { d, lati: [...new Set(scelte.map(lato))].sort(), preso: lato(presa) };
      }
      d += this.dist(b, scelte[0].c);
      a = b; b = scelte[0].c;
    }
    return null;
  }

  // l'avviso a schermo
  avviso() {
    if (!this.cartello) {
      this.cartello = document.createElement('div');
      this.cartello.style.cssText = 'position:fixed;left:50%;top:31%;transform:translateX(-50%);z-index:4;background:#111c;color:#fff;border-radius:14px;padding:8px 14px;font:600 14px system-ui,sans-serif;text-align:center;pointer-events:none;white-space:nowrap';
      document.body.append(this.cartello);
    }
    const s = this.scambio();
    this.cartello.hidden = !s;
    if (!s) return;
    const testo = s.fine ? `Fine del binario tra ${Math.round(s.d / 10) * 10} m`
      : `Scambio tra ${Math.round(s.d / 10) * 10} m<br><span style="font-size:26px;letter-spacing:6px">${s.lati.map(l => `<b style="color:${l === s.preso ? '#ffd34d' : '#777'}">${l < 0 ? '↖' : l > 0 ? '↗' : '↑'}</b>`).join('')}</span>`;
    if (testo !== this.scritto) this.cartello.innerHTML = this.scritto = testo;
  }

  // cambiando mezzo l'avviso sparisce
  lascia() { if (this.cartello) this.cartello.hidden = true; this.city.treno = null; }

  // i punti di binario occupati, dalla coda fin dove il treno arriva fra pochi secondi:
  // lì i passaggi a livello sono chiusi
  occupato() {
    const avanti = this.s + Math.max(90, this.speed * 9), punti = [];
    for (let s = Math.max(0, this.s - LUNGO - 3); s < Math.min(avanti, this.fine); s += 4) punti.push(this.locale(s));
    punti.push(this.locale(Math.min(avanti, this.fine)));
    let a = this.via[this.via.length - 2], b = this.via[this.via.length - 1];
    for (let d = this.fine; d < avanti;) {                    // oltre il tratto già steso, seguendo lo scambio scelto
      const scelte = this.uscite(a, b);
      if (!scelte.length) break;
      const c = this.preferita(scelte, this.scelta).c, l = this.dist(b, c), B = this.nodi[b], C = this.nodi[c];
      for (let q = 0; q < l && d + q < avanti; q += 4) {
        const p = [B.x + (C.x - B.x) * q / l, B.z + (C.z - B.z) * q / l];
        punti.push(this.mappa ? this.mappa.locale(...p) : p);
      }
      d += l; a = b; b = c;
    }
    return punti;
  }

  // la coda diventa la testa
  gira() {
    this.via.reverse();
    this.lunghezze();
  }

  punto(s) {
    const L = this.lun;
    let i = L.length - 2;
    while (i > 0 && L[i] > s) i--;
    const A = this.nodi[this.via[i]], B = this.nodi[this.via[i + 1]], t = (s - L[i]) / (L[i + 1] - L[i] || 1);
    return [A.x + (B.x - A.x) * t, A.z + (B.z - A.z) * t];
  }

  update(dt, input) {
    if (!this.via) return;
    const [avanti, sprint] = VELOCITA.treno[input.slow ? 'piano' : 'vera'];
    let v = this.speed;                                          // sempre positiva: per tornare si cambia testa
    if (input.pedal) { const top = input.sprint ? sprint : avanti * (input.gas ?? 1); v = v > top ? Math.max(top, v - 2 * dt) : Math.min(top, v + (input.sprint ? 2.6 : 1.8) * dt); }
    else if (input.brake) v = Math.max(0, v - 4 * dt);
    else if (input.manetta !== undefined) {                      // la manetta tiene la velocità
      const top = input.manetta * sprint;
      v = v > top ? Math.max(top, v - 2.5 * dt) : Math.min(top, v + 1.8 * dt);
    } else v = Math.max(0, v - (0.15 + v * 0.004) * dt);
    // da fermi, un altro colpo di freno gira il treno
    if (v === 0 && input.brake && !this.premuto && this.fermo) this.inverti();
    this.premuto = !!input.brake;
    if (!input.brake) this.fermo = v === 0;
    // basta un tocco di lato: la scelta resta fino allo scambio
    if (Math.abs(input.steer) > 0.4) this.scelta = Math.sign(input.steer);
    let s = this.s + v * dt;
    while (s > this.fine) if (this.scambiato(), !this.allunga(this.scelta)) { s = this.fine; if (v > 1) this.message = document.body.classList.contains('nuovi') ? 'Fine del binario: molla e tira indietro la levetta per tornare' : 'Fine del binario: premi FRENO per tornare indietro'; v = 0; break; }
    this.distance += s - this.s;
    this.s = s;
    this.speed = v;
    // via i tratti ormai lontani dietro la coda
    while (this.via.length > 3 && this.lun[1] < this.s - LUNGO - 30) {
      this.via.shift();
      const via = this.lun[1];
      this.lun.shift();
      this.lun = this.lun.map(l => l - via);
      this.s -= via;
      this.fine -= via;
    }
    this.sync();
    this.avviso();
  }

  // passato lo scambio, la scelta si azzera
  scambiato() {
    const n = this.via.length;
    if (this.appena) this.scelta = 0;
    this.appena = this.uscite(this.via[n - 2], this.via[n - 1]).length > 1;
  }

  inverti() {
    const coda = Math.max(0, this.s - LUNGO);
    const prima = this.fine;
    this.gira();
    this.s = prima - coda;
    // se il treno non ci sta tutto sul binario che conosciamo, la testa va avanti finché può
    while (this.s > this.fine && this.allunga(0)) { /* ancora */ }
    this.s = Math.min(this.s, this.fine);
    this.fermo = false;
    this.message = 'Treno invertito';
  }

  sync() {
    // sui binari vale la quota della linea, anche dove è su due piani (rilevati, trincee)
    const q = s => {
      const [x, z] = this.locale(s);
      const mia = this.city.quota;
      this.city.quota = null;
      let y = this.city.height(x, z) + 0.05;
      this.city.quota = mia;
      if (this.mappa) {       // in galleria e sulla carta la quota la sa la rete regionale
        const i = this.tratto(s), L = this.lun, A = this.nodi[this.via[i]], B = this.nodi[this.via[i + 1]];
        y = this.mappa.quota(x, z, A, B, (s - L[i]) / (L[i + 1] - L[i] || 1));
      }
      return y;
    };
    // la media di tre punti: le piccole gobbe che restano non si sentono
    const piano = s => (q(Math.max(0, s - 20)) + 2 * q(s) + q(Math.min(this.fine, s + 20))) / 4;
    const [x, z] = this.locale(this.s), [dx, dz] = this.locale(this.s - 6);
    Object.assign(this, { x, z, heading: Math.atan2(x - dx, z - dz) });
    const y = piano(this.s);
    this.city.treno = this.occupato();
    this.object.position.set(x, y, z);
    this.object.rotation.set(0, this.heading, 0);
    const c = Math.cos(this.heading), sn = Math.sin(this.heading);
    let da = 0;
    this.carri.forEach((g, i) => {
      // ogni carrozza poggia su due punti del binario
      const sa = this.s - da - 2.5, sb = this.s - da - CARRI[i] + 2.5, [ax, az] = this.locale(sa), [bx, bz] = this.locale(sb);
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, ya = piano(sa), yb = piano(sb);
      g.position.set((mx - x) * c - (mz - z) * sn, (ya + yb) / 2 - y, (mx - x) * sn + (mz - z) * c);
      g.rotation.set(-Math.atan2(ya - yb, CARRI[i] - 5), Math.atan2(ax - bx, az - bz) - this.heading, 0, 'YXZ');
      g.visible = true;
      da += CARRI[i] + STACCO;
    });
  }
}
