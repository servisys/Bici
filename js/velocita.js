// Velocità dei mezzi in m/s, vicine a quelle vere (km/h nei commenti). "piano" è l'andatura
// tranquilla per godersi il paesaggio, che si accende e spegne col pulsante o col tasto P.
const k = v => v / 3.6;

// freno motore: quanto rallentano (m/s², più aria e pendenza) a gas mollato
export const FRENO_MOTORE = { auto: 1.6, moto: 1.6, babbo: 1.3, corriera: 1.1 };

// la manetta del telefono: in basso il minimo, in alto il turbo (in elicottero a un quinto si sta fermi)
export const daManetta = (m, [, , turbo, freno]) => freno + m * (turbo - freno);
export const daCollettivo = (m, [, , turbo, indietro]) => m < 0.2 ? indietro * (1 - m / 0.2) : turbo * (m - 0.2) / 0.8;

export const VELOCITA = {
  // [normale, scatto]
  auto: { vera: [k(54), k(170)], piano: [k(30), k(54)] },                    // città; utilitaria al massimo
  babbo: { vera: [k(50), k(80)], piano: [k(25), k(40)] },                    // Lambretta Li 125: 80 km/h
  motostrada: { vera: [k(100), k(200)], piano: [k(50), k(90)] },
  motocross: { vera: [k(60), k(115)], piano: [k(35), k(60)] },
  corriera: { vera: [k(70), k(100)], piano: [k(30), k(50)] },
  treno: { vera: [k(100), k(160)], piano: [k(40), k(70)] },
  // in acqua (motoscafo e battello hanno la manetta: il secondo valore è il fondo scala)
  motoscafo: { vera: [k(45), k(80)], piano: [k(22), k(40)] },
  acquascooter: { vera: [k(55), k(95)], piano: [k(28), k(45)] },
  offshore: { vera: [k(80), k(150)], piano: [k(35), k(60)] },                // da corsa d'altura
  vela: { vera: [k(14), k(25)], piano: [k(14), k(25)] },                      // circa 13 nodi al massimo
  battello: { vera: [k(20), k(28)], piano: [k(10), k(16)] },                  // motonave di linea
  // [ferma, avanti, turbo, indietro]
  navicella: { vera: [k(250), k(600), k(900), k(150)], piano: [k(90), k(160), k(240), k(60)] },   // di fantasia
  corvo: { vera: [k(250), k(600), k(900), k(150)], piano: [k(90), k(160), k(240), k(60)] },
  elicottero: { vera: [0, k(200), k(240), k(-32)], piano: [0, k(60), k(110), k(-20)] },   // elicottero leggero
  // [crociera, gas, turbo, freno]
  aereo: { vera: [k(220), k(250), k(300), k(130)], piano: [k(120), k(150), k(180), k(90)] },   // aereo da turismo
  frecce: { vera: [k(650), k(780), k(900), k(360)], piano: [k(270), k(340), k(420), k(200)] },  // MB-339
};
