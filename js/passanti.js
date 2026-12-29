// Come si comportano i passanti. Chi gioca arriva a piedi o piano: lo si lascia passare con un
// passo di lato, lo scarto di corsa resta solo davanti a un mezzo veloce che sta per investire.
// Ogni tanto qualcuno si ferma a guardarsi attorno o col telefono, due si mettono a parlare.
const VELOCE = 4.5;                 // m/s: oltre (16 km/h) un mezzo che punta addosso fa paura
const piega = a => Math.atan2(Math.sin(a), Math.cos(a));
const caso = (a, b) => a + Math.random() * (b - a);
export const gira = (o, verso, dt, fretta = 5) => { o.h += piega(verso - o.h) * Math.min(1, dt * fretta); };

// ---- chi arriva: aggiorna lo spostamento dal percorso (o.dx, o.dz); vero se c'è qualcuno addosso
export function scansa(o, dt, cerchi, raggio, ride, va, libero) {
  const fx = Math.sin(ride.heading), fz = Math.cos(ride.heading), s = Math.sign(va || 1), v = Math.abs(va);
  let vicino = false;
  const sposta = (x, z) => { if (libero(o.dx + x, o.dz + z)) { o.dx += x; o.dz += z; return true; } return false; };
  for (const [px, pz] of cerchi) {
    const dx = o.x - px, dz = o.z - pz, d = Math.hypot(dx, dz), davanti = (dx * fx + dz * fz) * s, fianco = dz * fx - dx * fz;
    const lato = Math.sign(fianco) || 1, ex = -fz * lato, ez = fx * lato;            // dalla parte dove già si è
    if (v > VELOCE && davanti > 0 && davanti < raggio + 1 + v * 0.9 && Math.abs(fianco) < raggio + 0.7) {
      if (!(o.salto > 0)) Object.assign(o, { vx: ex * 3.2, vz: ez * 3.2, salto: 0.7, att: null });
      return true;
    }
    if (v > 0.3 && davanti > -0.3 && davanti < raggio + 1 + v * 1.8 && Math.abs(fianco) < raggio + 0.55) {
      const passo = Math.min(1.5, 0.7 + v * 0.2) * dt;
      if (!sposta(ex * passo, ez * passo)) sposta(-ex * passo, -ez * passo);
      vicino = true;
    } else if (d < raggio + 0.8) vicino = true;
    // mai uno dentro l'altro
    if (d < raggio + 0.35 && d > 0.01) sposta(dx / d * 0.9 * dt, dz / d * 0.9 * dt);
    // chi va contro qualcuno fermo gli gira attorno
    else if (v <= 0.3 && d < raggio + 1.1 && !o.att && (px - o.x) * Math.sin(o.h) + (pz - o.z) * Math.cos(o.h) > 0) {
      const lx = Math.cos(o.h), lz = -Math.sin(o.h), k = (dx * lx + dz * lz >= 0 ? 1 : -1) * 0.9 * dt;
      sposta(lx * k, lz * k);
    }
  }
  return vicino;
}

// ---- le soste: { tipo, t, dura, con } in o.att
const sosta = (tipo, dura, con = null) => ({ tipo, t: 0, dura, con });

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
    if (a.t > a.dura || vicino && a.tipo !== 'saluta' && a.t > 0.8 || lui && (!lui.vivo || lui.att?.con !== o)) {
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
  const peso = Math.max(0, Math.min(1, a.t / 0.6, (a.dura - a.t) / 0.5));
  // parlando ci si dà il turno ogni tre secondi
  const turno = Math.floor(a.t / 3.2) % 2 === 0;
  const posa = a.tipo === 'telefono' ? 'telefono' : a.tipo === 'guarda' ? 'fermo1' : a.tipo === 'saluta' ? 'saluta'
    : (a.tipo === 'parla') === turno ? 'parla' : 'fermo2';
  return { posa, t: a.tipo === 'saluta' ? a.t / 2 : (a.t + o.fase) / 6, peso };
}
