// La quota dei piedi di chi va a piedi, uguale per chi gioca e per i passanti: terreno, gradinate,
// pavimenti rialzati dove si cammina (city.stairs), ripiano di San Giacomo.
import { giacomoRise } from './sangiacomo.js';

export function quotaPiedi(city, x, z) {
  for (const s of city.stairs || []) {
    const dx = x - s.a[0], dz = z - s.a[1], along = dx * s.u[0] + dz * s.u[1], out = dx * s.out[0] + dz * s.out[1];
    if (along < 0 || along > s.len || out < -(s.deep || 0) || out >= s.reach) continue;
    // s.y: il piano sale lungo il tratto (portico in salita) invece che di traverso come una gradinata
    return s.y ? Math.max(s.y(along), city.height(x, z)) : s.top + (s.low - s.top) * Math.max(0, out) / s.reach;
  }
  return city.raised?.(x, z) ?? city.height(x, z) + giacomoRise(x, z);
}
