// Velocità dei mezzi in m/s, vicine a quelle vere (km/h nei commenti). "piano" è l'andatura
// tranquilla per godersi il paesaggio, che si accende e spegne col pulsante o col tasto P.
const k = v => v / 3.6;

export const VELOCITA = {
  // [normale, scatto]
  auto: { vera: [k(54), k(170)], piano: [k(30), k(54)] },                    // città; utilitaria al massimo
  babbo: { vera: [k(50), k(80)], piano: [k(25), k(40)] },                    // Lambretta Li 125: 80 km/h
  motostrada: { vera: [k(100), k(200)], piano: [k(50), k(90)] },
  motocross: { vera: [k(60), k(115)], piano: [k(35), k(60)] },
  // [ferma, avanti, turbo, indietro]
  navicella: { vera: [0, k(360), k(900), k(-60)], piano: [0, k(90), k(180), k(-30)] },   // di fantasia
  elicottero: { vera: [0, k(200), k(240), k(-32)], piano: [0, k(60), k(110), k(-20)] },   // elicottero leggero
  // [crociera, gas, turbo, freno]
  aereo: { vera: [k(220), k(250), k(300), k(130)], piano: [k(120), k(150), k(180), k(90)] },   // aereo da turismo
  frecce: { vera: [k(650), k(780), k(900), k(360)], piano: [k(270), k(340), k(420), k(200)] },  // MB-339
};
