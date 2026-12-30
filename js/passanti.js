// Come si comportano i passanti. Chi gioca arriva a piedi o piano: lo si lascia passare con un
// passo di lato, lo scarto di corsa resta solo davanti a un mezzo veloce che sta per investire.
// Ogni tanto qualcuno si ferma a guardarsi attorno o col telefono, due si mettono a parlare.
const VELOCE = 4.5;                 // m/s: oltre (16 km/h) un mezzo che punta addosso fa paura
const piega = a => Math.atan2(Math.sin(a), Math.cos(a));
const caso = (a, b) => a + Math.random() * (b - a);
export const gira = (o, verso, dt, fretta = 5) => { o.h += piega(verso - o.h) * Math.min(1, dt * fretta); };

const tra = (v, m) => Math.max(-m, Math.min(m, v));

// ---- chi arriva: si decide una volta da che parte passare e ci si va camminando.
// o.dx, o.dz: quanto si è fuori dal percorso; o.mx, o.mz: dove si vuole arrivare; o.vx, o.vz: a che velocità.
// Vero finché c'è una manovra in corso.
// distratti: il mondo vivo, con chi gioca su un mezzo. Chi è preso alle spalle non se ne accorge, e da
// un mezzo veloce ci si sposta tardi: così l'urto può succedere davvero.
export function scansa(o, dt, cerchi, raggio, ride, va, libero, distratti = false) {
  const fx = Math.sin(ride.heading), fz = Math.cos(ride.heading), s = Math.sign(va || 1), v = Math.abs(va);
  const largo = raggio + 0.85;
  let minaccia = null, scatto = false;
  for (const [px, pz] of cerchi) {
    const dx = o.x - px, dz = o.z - pz, d = Math.hypot(dx, dz), davanti = (dx * fx + dz * fz) * s, fianco = dz * fx - dx * fz;
    // il mezzo è dietro le spalle di chi cammina
    if (distratti && v > 0.3 && dx * Math.sin(o.h) + dz * Math.cos(o.h) > 0) continue;
    const corre = v > VELOCE && davanti > 0 && davanti < raggio + 1 + v * (distratti ? 0.25 : 0.9) && Math.abs(fianco) < raggio + 0.7;
    const viene = !(distratti && v > VELOCE) && v > 0.3 && davanti > -0.3 && davanti < raggio + 1.5 + v * 1.8 && Math.abs(fianco) < raggio + 0.5;
    // chi cammina verso qualcuno fermo gli gira attorno
    const contro = !o.att && d < raggio + 1.8 && -(dx * Math.sin(o.h) + dz * Math.cos(o.h)) > d * 0.75;
    if (corre || viene || contro || d < raggio + 0.55) {
      minaccia = { px, pz, fianco: v > 0.3 ? fianco : dz * Math.sin(o.h) - dx * Math.cos(o.h), v: v > 0.3 };
      scatto = corre;
      if (corre) break;
    }
  }
  if (minaccia) {
    // la direzione della corsia da liberare: quella di chi arriva, o la propria se l'altro è fermo
    const ax = minaccia.v ? fx : Math.sin(o.h), az = minaccia.v ? fz : Math.cos(o.h);
    const fuori = (x, z) => (z - minaccia.pz) * ax - (x - minaccia.px) * az;
    const meta = fuori(o.x - o.dx + o.mx, o.z - o.dz + o.mz);          // di quanto si passerebbe alla meta attuale
    if (!(o.tieni > 0) || Math.abs(meta) < largo - 0.45) {
      // dalla parte già scelta, o da quella dove già si è; se c'è un muro, dall'altra
      const prima = o.tieni > 0 && o.parte ? o.parte : Math.sign(minaccia.fianco) || 1;
      o.parte = 0;
      for (const parte of [prima, -prima]) {
        const serve = scatto ? 1.8 : tra(largo - minaccia.fianco * parte, 1.6);
        if (serve <= 0) break;
        const mx = o.dx - az * parte * serve, mz = o.dz + ax * parte * serve;
        if (!libero(mx, mz)) continue;
        o.mx = mx; o.mz = mz; o.parte = parte;
        break;
      }
    }
    o.tieni = 1.4;
    if (scatto && !(o.salto > 0)) { o.salto = 0.9; o.att = null; }
  } else if (o.tieni > 0) o.tieni -= dt;
  else if (!o.att) o.mx = o.mz = 0;                                     // passato il pericolo, si torna sui propri passi

  // lo spostamento: si parte e si arriva piano, mai a scatti
  const scappa = o.salto > 0, massima = scappa ? 3.2 : minaccia || o.tieni > 0 ? 1.1 : 0.7;
  const ex = o.mx - o.dx, ez = o.mz - o.dz, e = Math.hypot(ex, ez);
  const voluta = e > 0.04 ? Math.min(massima, e * 2.5) / e : 0;
  const acc = (scappa ? 14 : 3) * dt;
  o.vx += tra(ex * voluta - o.vx, acc); o.vz += tra(ez * voluta - o.vz, acc);
  const nx = o.dx + o.vx * dt, nz = o.dz + o.vz * dt;
  if (libero(nx, nz) || !libero(o.dx, o.dz)) { o.dx = nx; o.dz = nz; }
  else { o.vx = o.vz = 0; o.mx = o.dx; o.mz = o.dz; }
  // si rallenta mentre si gira attorno a chi sta davanti
  const ostacolo = minaccia && (minaccia.px - o.x) * Math.sin(o.h) + (minaccia.pz - o.z) * Math.cos(o.h) > 0;
  o.rall += tra((ostacolo ? o.parte ? 0.55 : 0 : 1) - o.rall, 2 * dt);
  return !!minaccia || o.tieni > 0;
}

// ---- il corpo segue il movimento vero: verso e passo vengono da dove si è andati davvero
export function passo(o, dt) {
  if (dt > 0) {
    const k = Math.min(1, dt * 6);
    o.sx += ((o.x - o.ux) / dt - o.sx) * k;
    o.sz += ((o.z - o.uz) / dt - o.sz) * k;
  }
  o.ux = o.x; o.uz = o.z;
  const v = Math.min(3.5, Math.hypot(o.sx, o.sz));
  if (v > 0.25) o.h += tra(piega(Math.atan2(o.sx, o.sz) - o.h) * Math.min(1, dt * 8), dt * 5);
  o.fase += v * 4.3 * dt;
  return v;
}

// ---- le soste: { tipo, t, dura, con } in o.att
const sosta = (tipo, dura, con = null) => ({ tipo, t: 0, dura, con });

// chi viene salutato si ferma, si volta e risponde
export function saluta(o, chi, dura = 3.5) {
  o.att = sosta('ascolta', dura);
  o.h = Math.atan2(chi.x - o.x, chi.z - o.z);
  o.salto = 0;
}

// Quando piove chi passa vicino a un portico ci si infila: si cerca di fianco al percorso, per una
// strada senza muri di mezzo. Finché piove si aspetta lì, poi si torna sui propri passi.
export function riparo(o, piove, p, coperto, libero) {
  if (o.att?.tipo === 'ripara') {
    if (!piove) o.att = null, o.mx = o.mz = 0;
    return;
  }
  if (!piove || o.att || o.salto > 0) return;
  for (let d = 1.5; d <= 6; d += 0.75)
    for (const lato of [1, -1]) {
      const dx = p.uz * d * lato, dz = -p.ux * d * lato;
      if (!coperto(p.x + dx, p.z + dz)) continue;
      let si = true;
      for (let k = 0.2; si && k <= 1.001; k += 0.2) si = libero(dx * k, dz * k);
      if (!si) continue;
      o.att = sosta('ripara', Infinity);
      o.mx = dx; o.mz = dz;
      return;
    }
}

// Chi dovrebbe camminare e da un pezzo non si muove è incastrato: vero dopo "limite" secondi
export function bloccato(o, dt, dovrebbe, limite = 10) {
  if (!dovrebbe || !o.ancora || Math.hypot(o.x - o.ancora[0], o.z - o.ancora[1]) > 0.6) {
    o.ancora = [o.x, o.z];
    o.inchiodato = 0;
    return false;
  }
  return (o.inchiodato += dt) > limite;
}

// lo stato di adesso, con i nomi di sempre (per le prove e per chi sviluppa)
// urtato forte: perde l'equilibrio, cade all'indietro, resta un momento e si rialza.
// Restituisce di quanto è inclinato (0 in piedi, -PI/2 disteso), null quando è di nuovo in piedi
export function caduta(t) {
  const giu = -Math.PI / 2;
  if (t < 0.4) return giu * (t / 0.4) ** 2;
  if (t < 2.2) return giu;
  if (t < 3.2) return giu * (1 - (t - 2.2));
  return null;
}

export const STATI_PASSANTE = ['IDLE', 'WALK', 'WAIT', 'AVOID_OBSTACLE', 'CROSS_STREET', 'TALK', 'REACT_TO_PLAYER', 'REACT_TO_VEHICLE', 'SEEK_SHELTER', 'RESUME_ACTIVITY'];
export function statoPassante(o) {
  if (o.cade !== undefined) return 'REACT_TO_VEHICLE';
  if (o.salto > 0) return 'REACT_TO_VEHICLE';
  const a = o.att?.tipo;
  if (a === 'ripara') return 'SEEK_SHELTER';
  if (a === 'ascolta' || a === 'parla' || a === 'saluta') return 'TALK';
  if (a) return 'IDLE';
  if (o.guarda > 0) return 'REACT_TO_PLAYER';
  if (o.aspetta) return 'WAIT';
  if (o.tieni > 0) return 'AVOID_OBSTACLE';
  if (Math.hypot(o.dx || 0, o.dz || 0) > 0.25) return 'RESUME_ACTIVITY';
  if (o.meta !== o.lato) return 'CROSS_STREET';
  return 'WALK';
}

export function parlano(a, b, dura = caso(9, 22)) {
  a.att = sosta('parla', dura, b);
  b.att = sosta('ascolta', dura, a);
}

// qualcuno che cammina si ferma; ritorna vero finché sta fermo
export function fermata(o, dt, tutti, ride, tipo, vicino, puo) {
  if (o.att) {
    const a = o.att;
    a.t += dt;
    const lui = a.con;
    if (a.tipo === 'ripara') return true;               // ci resta finché piove (vedi riparo)
    if (a.t > a.dura || vicino && a.tipo !== 'saluta' && a.t > 0.8 && !(tipo === 'piedi' && a.tipo === 'ascolta' && !lui) || lui && (!lui.vivo || lui.att?.con !== o)) {
      // finita la chiacchiera ci si saluta
      o.att = lui && a.tipo !== 'saluta' && !vicino ? sosta('saluta', 1.6) : null;
      return !!o.att;
    }
    if (lui) gira(o, Math.atan2(lui.x - o.x, lui.z - o.z), dt, 4);
    else if (tipo === 'piedi' && Math.hypot(ride.x - o.x, ride.z - o.z) < 3.5) gira(o, Math.atan2(ride.x - o.x, ride.z - o.z), dt, 2);
    return true;
  }
  if (!puo || vicino) return false;
  if (Math.random() < dt / 65) o.att = Math.random() < 0.45 ? sosta('telefono', caso(6, 14)) : sosta('guarda', caso(3, 8));
  else if (Math.random() < dt / 8) {                                 // due che si incrociano
    const b = tutti.find(q => q !== o && q.vivo && !q.att && !q.coperto && Math.hypot(q.x - o.x, q.z - o.z) < 1.9 && Math.hypot(q.x - o.x, q.z - o.z) > 0.5);
    if (b) parlano(o, b);
  }
  return !!o.att;
}

// il busto di chi è fermo: cosa fa, a che punto del filmato e quanto conta (entra ed esce piano)
export function gesto(o) {
  const a = o.att;
  if (!a) return null;
  if (a.tipo === 'ripara') return { posa: 'fermo2', t: (a.t + o.fase) / 6, peso: Math.min(1, a.t / 0.6) };
  const peso = Math.max(0, Math.min(1, a.t / 0.6, (a.dura - a.t) / 0.5));
  // parlando ci si dà il turno ogni tre secondi
  const turno = Math.floor(a.t / 3.2) % 2 === 0;
  const posa = a.tipo === 'telefono' ? 'telefono' : a.tipo === 'guarda' ? 'fermo1' : a.tipo === 'saluta' ? 'saluta'
    : (a.tipo === 'parla') === turno ? 'parla' : 'fermo2';
  return { posa, t: a.tipo === 'saluta' ? a.t / 2 : (a.t + o.fase) / 6, peso };
}
