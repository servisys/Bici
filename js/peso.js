// Il peso dei mezzi di terra, come in barca: quello che sta sopra le ruote non segue il mezzo
// all'istante ma lo insegue su molle smorzate. Muso giù in frenata, si siede in accelerazione, si
// corica in curva, incassa dossi e gradini e vibra col fondo; moto e bici scendono in piega con
// inerzia. Tocca solo il disegno: velocità e traiettoria restano quelle del mezzo.
const clamp = (v, m) => Math.max(-m, Math.min(m, v));

// molle: [rapidità (1/s), smorzamento]; becco e rollio: radianti per m/s², e il massimo
const MEZZI = {
  auto: { su: [9, 0.34], corsa: 0.09 },                       // becco e rollio li fa già js/guida.js
  corriera: { su: [6.5, 0.3], corsa: 0.09, becco: [3.6, 0.4, 0.008, 0.05], rollio: [3.4, 0.32, 0.016, 0.085] },
  motostrada: { su: [11, 0.4], corsa: 0.05, becco: [8, 0.45, 0.006, 0.055], piega: [6.5, 0.62] },
  motocross: { su: [8, 0.3], corsa: 0.1, becco: [6.5, 0.36, 0.009, 0.085], piega: [7, 0.55] },
  babbo: { su: [9, 0.32], corsa: 0.07, becco: [7, 0.4, 0.007, 0.06], piega: [6, 0.6] },
  bici: { su: [12, 0.45], corsa: 0.035, becco: [9, 0.5, 0.008, 0.045], piega: [6.5, 0.65] },
};

// una molla smorzata a passi corti, stabile anche se il fotogramma è lento
function molla(m, meta, [w, z], dt) {
  for (let resta = Math.min(dt, 0.1); resta > 1e-6; resta -= 1 / 90) {
    const h = Math.min(resta, 1 / 90);
    m.vel += (w * w * (meta - m.x) - 2 * z * w * m.vel) * h;
    m.x += m.vel * h;
  }
  return m.x;
}
const nuova = (x = 0) => ({ x, vel: 0 });

export function peso(ride, id, city) {
  if (id === 'treno') return treno(ride);
  const P = MEZZI[id];
  if (!P) return;
  const guida = ride.update.bind(ride), mettiGiu = ride.place.bind(ride);
  let s;
  const azzera = () => { s = { becco: nuova(), rollio: nuova(), piega: nuova(), quota: null, v: ride.speed, rotta: ride.heading, ax: 0, ay: 0, strada: 0 }; };
  azzera();
  if (id === 'corriera') ride.dondola = true;       // dal posto di guida l'orizzonte si muove con la cassa
  ride.place = (...a) => { mettiGiu(...a); azzera(); };
  ride.update = (dt, input) => {
    guida(dt, input);
    if (!(dt > 0)) return;
    const v = ride.speed;
    // accelerazioni, un poco filtrate: gli urti contro i muri non devono far impazzire le molle
    const giro = Math.atan2(Math.sin(ride.heading - s.rotta), Math.cos(ride.heading - s.rotta));
    const k = Math.min(1, dt * 12);
    s.ax += (clamp((v - s.v) / dt, 10) - s.ax) * k;
    s.ay += (clamp(-giro / dt * v, 10) - s.ay) * k;      // positiva verso destra
    s.v = v;
    s.rotta = ride.heading;
    const vola = !!ride.air;

    // un urto (js/urti.js) dà un colpo alle molle
    const botta = ride.sobbalzo;
    if (botta) {
      ride.sobbalzo = null;
      s.becco.vel += botta.becco * 0.8;
      s.rollio.vel += botta.rollio * 0.9;
      s.piega.vel += botta.rollio * 1.2;
      if (s.quota) s.quota.vel += botta.su * 0.9;
      if (ride.assetto) { ride.assetto.vBecco += botta.becco * 0.9; ride.assetto.vRollio += botta.rollio * 1.1; }
    }

    // le sospensioni: la massa insegue la quota del suolo, e in più trema col fondo
    const g = ride.object.position.y;
    if (s.quota === null || Math.abs(g - s.quota.x) > 1.2 || vola) s.quota = nuova(g);
    const dentro = molla(s.quota, g, P.su, dt) - g;
    if (Math.abs(dentro) > P.corsa) { s.quota = { x: g + clamp(dentro, P.corsa), vel: s.quota.vel * 0.5 }; }
    let su = clamp(dentro, P.corsa);
    if (!vola && Math.abs(v) > 1) {
      s.strada -= dt;
      if (s.strada <= 0) { s.strada = 0.3; s.fuori = !city.onRoad(ride.x, ride.z); }
      const d = ride.distance, amp = (s.fuori ? 0.022 : 0.006) * Math.min(1, Math.abs(v) / 9);
      su += (Math.sin(d * 2.3) * 0.6 + Math.sin(d * 5.9) * 0.4) * amp;
    }

    const becco = P.becco ? molla(s.becco, vola ? 0 : clamp(-s.ax * P.becco[2], P.becco[3]), P.becco, dt) : 0;
    const rollio = P.rollio ? molla(s.rollio, vola ? 0 : clamp(-s.ay * P.rollio[2], P.rollio[3]), P.rollio, dt) : 0;

    if (ride.assetto) ride.assetto.scocca.position.y = su;       // l'auto: si muove la scocca, le ruote no
    else if (ride.scocca) {
      ride.scocca.position.y = su;
      ride.scocca.rotation.set(becco, 0, rollio);
      ride.becco = becco;
      ride.rollio = rollio;
    } else if (ride.tilt) {                                       // due ruote: tutto il mezzo col pilota
      const t = ride.tilt;
      t.position.y = su * 0.6;
      t.rotation.x += becco;
      t.rotation.z = molla(s.piega, ride.lean, P.piega, dt);
    }
  };
}

// il treno: le carrozze dondolano un poco, di più in velocità e in curva
function treno(ride) {
  const guida = ride.update.bind(ride);
  const curve = [];
  let t = 0;
  ride.update = (dt, input) => {
    guida(dt, input);
    if (!(dt > 0) || !ride.carri) return;
    t += dt;
    const v = Math.abs(ride.speed), forza = Math.min(1, v / 25);
    ride.carri.forEach((g, i) => {
      const c = curve[i] ||= { rotta: g.rotation.y + ride.heading, rollio: nuova() };
      const rotta = g.rotation.y + ride.heading;
      const giro = Math.atan2(Math.sin(rotta - c.rotta), Math.cos(rotta - c.rotta));
      c.rotta = rotta;
      const inCurva = molla(c.rollio, clamp(giro / dt * v * 0.004, 0.03), [3, 0.35], dt);
      g.rotation.z = inCurva + (Math.sin(t * 5.1 + i * 2.1) * 0.6 + Math.sin(t * 8.7 + i) * 0.4) * 0.006 * forza;
    });
  };
}
