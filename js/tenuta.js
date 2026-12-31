// La guida "da GTA 6": quello che si è potuto ricavare da quanto Rockstar ha mostrato e da chi lo ha
// provato, rifatto qui con regole nostre. Peso che si sposta, ogni mezzo col suo carattere, fondo e
// pioggia che contano, danni che si sentono nello sterzo. Con ?guida=no si torna alla guida di prima.
import { fondo, GUIDA } from './guida.js';
import { fondoIn, aderenza } from './vivo/superfici.js';
import { oggi } from './meteo.js';

// trazione: che ruote spingono; agile: quanto in fretta il muso segue lo sterzo; spunto e punta:
// accelerazione e velocità massima rispetto all'auto sportiva
const SPORT = { trazione: 'post', agile: 11, spunto: 1, punta: 1 };
const CARATTERI = {
  sedan: { trazione: 'post', agile: 10, spunto: 0.95, punta: 0.95 },
  hatchback: { trazione: 'ant', agile: 9, spunto: 0.8, punta: 0.82 },
  compact: { trazione: 'ant', agile: 12, spunto: 0.65, punta: 0.68 },
  wagon: { trazione: 'ant', agile: 8, spunto: 0.8, punta: 0.85 },
  suv: { trazione: 'int', agile: 6, spunto: 0.75, punta: 0.8 },
  minivan: { trazione: 'ant', agile: 6, spunto: 0.65, punta: 0.72 },
  coupe: { trazione: 'post', agile: 10, spunto: 0.95, punta: 0.95 },
  lct: { trazione: 'post', agile: 4, spunto: 0.5, punta: 0.55 },
};
export const carattere = ride => CARATTERI[ride.vestito?.g.userData.nome] || SPORT;

// Cosa fa il peso: torna la rotazione chiesta alle gomme e, se serve, fa partire la coda
// (ride.loose, la stessa sbandata del freno a mano, ma meno forte)
export function pesoInCurva(ride, C, input, yaw, s, dt) {
  if (!GUIDA) return yaw;
  ride.yawv = (ride.yawv || 0) + (yaw - (ride.yawv || 0)) * (1 - Math.exp(-C.agile * dt));
  yaw = ride.yawv;
  const sterzo = Math.abs(ride.steer), scivoloso = 1 - fondo.k;
  const coda = q => { ride.loose = Math.max(ride.loose || 0, Math.min(0.8, q)); };
  if (!input.aria && !input.hand && s > 0) {
    const spinta = input.pedal && (input.sprint || (input.gas ?? 1) > 0.95);
    if (spinta && sterzo > 0.7 && s > 4 && s < 17) {
      if (C.trazione === 'post' && C.spunto >= 0.9) coda(0.18 + scivoloso);      // dietro spingono troppo
      else if (C.trazione === 'ant') yaw *= 0.75;                                 // davanti allargano
    }
    // frenando in curva il peso va davanti e la coda si alleggerisce
    if (input.brake && sterzo > 0.6 && s > 13) coda(C.trazione === 'ant' ? 0.1 + scivoloso : 0.22 + scivoloso);
    // sul viscido basta sterzare forte
    if (scivoloso > 0.25 && sterzo > 0.7 && s > 10) coda((scivoloso - 0.25) * 1.6);
  }
  // dopo una botta forte lo sterzo tira dalla parte colpita
  if (ride.danno > 0.15) yaw += (ride.tira || 0) * Math.min(ride.danno - 0.15, 0.5) * 0.16 * Math.max(-1, Math.min(1, s / 10));
  return yaw;
}

// il fondo sotto le ruote, con la pioggia: vale per tutti i mezzi a terra
export function tenuta(ride, city) {
  if (!GUIDA) return;
  const guida = ride.update.bind(ride);
  let fra = 0, k = 1, filo = 0;
  ride.update = (dt, input) => {
    if ((fra -= dt) <= 0) {
      fra = 0.2;
      k = aderenza(fondoIn(city, ride.x, ride.z), Math.max(oggi.bagnato, oggi.neve));
    }
    fondo.k = k * (0.35 + 0.65 * (ride.contatto ?? 1));          // leggeri sul dosso, le gomme tengono meno
    guida(dt, input);
    // in piega tutta, veloci, su bagnato, erba o terra: dopo un attimo si va per terra
    if (ride.scivolata && !ride.caduto && k < 0.75 && Math.abs(ride.speed) > 13 && Math.abs(input.steer || 0) > 0.9) {
      if ((filo += dt) > 0.7) { filo = 0; ride.scivolata(Math.sign(input.steer)); }
    } else filo = 0;
    fondo.k = 1;
  };
}
