// Scavalcare a piedi: davanti a un ostacolo basso (muretto, parapetto, ringhiera) il SALTA diventa
// uno scavalcamento con la mano in appoggio, se di là c'è dove mettere i piedi. Le altezze sono
// quelle di ciò che si vede (js/ingombri.js). Solo conti: tools/test_fisica.mjs.
import { cima, GRADINO } from './ingombri.js';

export const ALTO = 1.15;           // m dai piedi: oltre ci vorrebbe arrampicarsi
export const DURA = 0.75;           // s
const RAGGIO = 0.32;                // lo stesso ingombro di chi cammina (js/mezzi.js)

// dove il passo da p a q attraversa il muro: la frazione del passo, o null
function taglia(px, pz, qx, qz, [ax, az, bx, bz]) {
  const rx = qx - px, rz = qz - pz, sx = bx - ax, sz = bz - az, d = rx * sz - rz * sx;
  if (Math.abs(d) < 1e-9) return null;
  const t = ((ax - px) * sz - (az - pz) * sx) / d, u = ((ax - px) * rz - (az - pz) * rx) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

const vicino = (x, z, [ax, az, bx, bz]) => {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0;
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};

// chi: { x, z, heading }; piedi: la quota dei piedi; suolo(x, z, piedi): dove si poggerebbe.
// Restituisce { mano, arrivo, alto } oppure null.
export function ostacolo(city, chi, piedi, suolo) {
  const ux = Math.sin(chi.heading), uz = Math.cos(chi.heading), PORTATA = 1.2, OLTRE = 2.4;
  const tagli = [];
  for (const w of city.walls.near(chi.x + ux * OLTRE / 2, chi.z + uz * OLTRE / 2, OLTRE / 2 + 0.5)) {
    if (w.step) continue;
    const t = taglia(chi.x, chi.z, chi.x + ux * OLTRE, chi.z + uz * OLTRE, w);
    if (t === null) continue;
    const d = t * OLTRE, x = chi.x + ux * d, z = chi.z + uz * d;
    if (city.inOpening?.(w, x, z)) continue;
    const alto = cima(w, x, z) - piedi;
    if (alto > GRADINO) tagli.push({ d, alto, w, x, z });
  }
  tagli.sort((a, b) => a.d - b.d);
  const primo = tagli[0];
  if (!primo || primo.d > PORTATA || primo.alto > ALTO) return null;
  // le altre facce dello stesso ostacolo (un muretto ne ha due): si atterra oltre l'ultima
  let ultima = primo.d;
  for (const t of tagli) if (t.d - ultima < 0.9) {
    if (t.alto > ALTO) return null;
    ultima = t.d;
  }
  const d = ultima + 0.6, x = chi.x + ux * d, z = chi.z + uz * d;
  if (tagli.some(t => t.d > ultima && t.d < d + RAGGIO)) return null;
  const quota = suolo(x, z, piedi);
  if (Math.abs(quota - piedi) > 0.8) return null;
  for (const w of city.walls.near(x, z, RAGGIO))
    if (!w.step && vicino(x, z, w) < RAGGIO - 0.02 && cima(w, x, z) > quota + GRADINO) return null;
  return { mano: { x: primo.x, y: piedi + primo.alto, z: primo.z }, arrivo: { x, y: quota, z }, alto: primo.alto };
}
