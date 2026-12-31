// Dove poggiano le ruote dei mezzi di terra. Il terreno è quello di sempre; in più ogni ruota legge
// l'altezza vera di quello che ha sotto (gradinate, piazze rialzate, gradini di una fontana) e il
// mezzo sale e si inclina di conseguenza. Sul terreno normale la differenza è zero e non cambia niente.
import { quotaPiedi } from './piedi.js';
import { cima } from './ingombri.js';

export const SCALINO = 0.32;          // fin qui una ruota sale; più alto è un muro
const MASSIMO = 1.8;

// passo: metà distanza fra le ruote davanti e dietro; largo: metà carreggiata (0 per le due ruote)
const MEZZI = {
  auto: { passo: 1.35, largo: 0.85 }, corriera: { passo: 3, largo: 1.1 },
  motostrada: { passo: 0.72, largo: 0 }, motocross: { passo: 0.72, largo: 0 },
  babbo: { passo: 0.65, largo: 0 }, bici: { passo: 0.52, largo: 0 },
};

export function appoggio(ride, id, city) {
  const P = MEZZI[id];
  if (!P) return null;
  const punti = P.largo ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : [[1, 0], [-1, 0]];     // [avanti, di lato (+x)]
  const alte = punti.map(() => null), m = { y: [0, 0], rx: [0, 0], rz: [0, 0] };
  let medio = 0, ultimo = null;

  // di quanto si è sopra il terreno in (x, z), arrivando da "da" metri sopra
  function sopra(x, z, da) {
    const g = city.height(x, z), fino = g + da;
    let h = g;
    const p = quotaPiedi(city, x, z);
    if (p > h && p <= fino) h = p;
    const q = city.ingombri?.quota(x, z, fino);
    if (q > h) h = q;
    return Math.min(MASSIMO, h - g);
  }

  // i muri bassi quanto un gradino non fermano le ruote
  ride.scavalca = (w, x, z) => w.salta || w.gradino || cima(w, x, z) <= city.height(x, z) + medio + SCALINO;

  const molla = (s, meta, dt) => {
    for (let resta = Math.min(dt, 0.1); resta > 1e-6; resta -= 1 / 90) {
      const h = Math.min(resta, 1 / 90);
      s[1] += ((meta - s[0]) * 260 - s[1] * 19) * h;
      s[0] += s[1] * h;
    }
    return s[0];
  };

  return {
    get medio() { return medio; },
    azzera() { alte.fill(null); medio = 0; ultimo = null; for (const s of Object.values(m)) s.fill(0); },
    passo(dt) {
      if (ultimo && Math.hypot(ride.x - ultimo[0], ride.z - ultimo[1]) > 6) this.azzera();
      ultimo = [ride.x, ride.z];
      const fx = Math.sin(ride.heading), fz = Math.cos(ride.heading);
      let salito = 0;
      punti.forEach(([a, l], i) => {
        const x = ride.x + fx * a * P.passo + fz * l * P.largo, z = ride.z + fz * a * P.passo - fx * l * P.largo;
        const h = sopra(x, z, (alte[i] ?? 0.5) + SCALINO);
        if (alte[i] !== null) salito = Math.max(salito, Math.abs(h - alte[i]));
        alte[i] = h;
      });
      const media = f => { const v = alte.filter((_, i) => f(punti[i])); return v.reduce((s, x) => s + x, 0) / v.length; };
      medio = media(() => true);
      const davanti = media(p => p[0] > 0), dietro = media(p => p[0] < 0);
      const rx = -Math.atan((davanti - dietro) / (2 * P.passo));
      const rz = P.largo ? Math.atan((media(p => p[1] > 0) - media(p => p[1] < 0)) / (2 * P.largo)) : 0;
      // ogni gradino dà un colpo alle sospensioni (js/peso.js)
      if (salito > 0.07 && Math.abs(ride.speed) > 1) ride.sobbalzo ||= { becco: 0, rollio: 0, su: Math.min(0.5, salito * 2) };
      return { y: molla(m.y, medio, dt), rx: molla(m.rx, rx, dt), rz: molla(m.rz, rz, dt) };
    },
  };
}
