// Guida dell'auto più vera, per tutti. Con ?guida=no si torna a quella di prima, per confronto.
// - aderenza: le gomme hanno una forza sola per frenare e per curvare, quindi frenando forte
//   in curva si allarga; l'auto non cambia direzione all'istante ma scivola un poco di lato;
// - assetto: la scocca affonda in frenata, si siede in accelerazione e si corica in curva.
// Metodo e valori delle molle ripresi da Slop New York di mrdoob (licenza MIT,
// vendor/slop-newyork.LICENSE), riscritti per Xplore.
import * as THREE from '../vendor/three.module.min.js';

const query = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
export const GUIDA = query?.get('guida') !== 'no';

const ADERENZA = 9.5;      // m/s², quello che le gomme danno in tutto
const MINIMA = 4.5;        // anche frenando a fondo un po' di sterzo resta
const clamp = (v, m) => Math.max(-m, Math.min(m, v));

// quanto tiene il fondo sotto le ruote rispetto all'asfalto asciutto. Vale 1 (nessun effetto)
// finché non lo cambia il mondo vivo (js/vivo/superfici.js), per ora solo in prova
export const fondo = { k: 1 };

// quanto resta per la curva mentre si accelera o si frena con "ax"
export const laterale = ax => Math.max(MINIMA * fondo.k, Math.sqrt(Math.max(0, (ADERENZA * fondo.k) ** 2 - ax ** 2)));

// la rotazione non può chiedere alle gomme più di quello che resta
export const limita = (yaw, v, ax) => clamp(yaw, laterale(ax) / Math.max(2, Math.abs(v)));

// Lo scivolamento: il muso ha già girato, la direzione del moto lo raggiunge con la forza
// che le gomme hanno. Restituisce la direzione del moto, partendo da quella di "slide".
export function scivola(r, dt, yaw, travel, ax) {
  if (r.loose || r.speed < 1.5) r.slip = 0;              // col freno a mano ci pensa la derapata
  else {
    r.slip -= yaw * dt * Math.min(1, r.speed / 12);   // in manovra le gomme tengono
    r.slip -= clamp(r.slip * (1 - Math.exp(-5 * dt)), laterale(ax) * dt / Math.max(3, r.speed));
    r.slip = clamp(r.slip, 0.35);
  }
  return travel - r.slip;
}

// La scocca (tutto il modello meno le ruote) su quattro molle
export class Assetto {
  constructor(root, ruote) {
    this.scocca = new THREE.Group();
    this.scocca.add(...root.children.filter(o => !ruote.includes(o)));
    root.add(this.scocca);
    this.fermo();
  }
  fermo() {
    this.becco = this.rollio = this.vBecco = this.vRollio = 0;
    this.scocca.rotation.set(0, 0, 0);
  }
  // ax: m/s² in avanti; ay: m/s² verso destra. Becco positivo = muso giù
  muovi(dt, ax, ay) {
    this.vBecco += ((-clamp(ax, 10) * 0.0035 - this.becco) * 68 - this.vBecco * 11.2) * dt;
    this.vRollio += ((-clamp(ay, 10) * 0.006 - this.rollio) * 68 - this.vRollio * 11.2) * dt;
    this.becco = clamp(this.becco + this.vBecco * dt, 0.045);
    this.rollio = clamp(this.rollio + this.vRollio * dt, 0.065);
    this.scocca.rotation.set(this.becco, 0, this.rollio);
  }
}
