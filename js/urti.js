// Gli incidenti dei mezzi di terra. Un urto si riconosce da quanta velocità sparisce di colpo,
// contro un muro (dentro update) o contro il traffico (tra un fotogramma e l'altro). Da lì: il mezzo
// rimbalza e si gira, la cassa sobbalza, volano schegge, la carrozzeria si ammacca dove ha preso,
// e da moto e bici si cade.
import * as THREE from '../vendor/three.module.min.js';
import { danni } from './danni.js';

// meta: metà lunghezza e metà larghezza; raggio e fondo dell'ammaccatura; cade: m/s oltre i quali si va per terra
const MEZZI = {
  auto: { l: 2.1, w: 0.9, raggio: 1.3, fondo: 0.45 },
  corriera: { l: 5.2, w: 1.25, raggio: 1.8, fondo: 0.5, gira: 0.25, rimbalzo: 0.4 },
  motostrada: { l: 1, w: 0.3, raggio: 0.6, fondo: 0.12, cade: 6 },
  motocross: { l: 1, w: 0.3, raggio: 0.6, fondo: 0.12, cade: 7 },
  babbo: { l: 0.95, w: 0.35, raggio: 0.6, fondo: 0.12, cade: 6 },
  bici: { l: 0.85, w: 0.2, raggio: 0.45, fondo: 0.08, cade: 3.5 },
};
const SOGLIA = 2.5;                 // m/s persi di colpo: sotto è un appoggio, non un urto
const clamp = (v, m) => Math.max(-m, Math.min(m, v));
const caso = (a, b) => a + Math.random() * (b - a);
const dolce = k => k * k * (3 - 2 * k);

// ---- le ammaccature: si spostano i vertici vicini al punto colpito, su una copia della forma
const P = new THREE.Vector3(), O = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Matrix4(), I = new THREE.Matrix4();

// le forme dei modelli sono spesso compresse e in comune tra più mezzi: se ne fa una propria, a numeri pieni
function copia(g) {
  const pieno = a => {
    const out = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) out.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
    return new THREE.BufferAttribute(out, 3);
  };
  const c = new THREE.BufferGeometry();
  for (const [nome, a] of Object.entries(g.attributes)) c.setAttribute(nome, nome === 'position' || nome === 'normal' ? pieno(a) : a);
  c.index = g.index;
  for (const gr of g.groups) c.addGroup(gr.start, gr.count, gr.materialIndex);
  c.setDrawRange(g.drawRange.start, g.drawRange.count);
  return c;
}

function ammacca(root, salta, piegati, lx, lz, forza, P2) {
  root.updateWorldMatrix(true, true);
  const giu = root.matrixWorld.clone().invert();
  const gira = o => {
    if (salta.has(o) || o.userData.guidatore) return;
    for (const f of o.children) gira(f);
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible || !o.geometry.attributes.position) return;
    M.multiplyMatrices(giu, o.matrixWorld);
    I.copy(M).invert();
    let g = o.geometry, pos = g.attributes.position;
    const toccati = [];
    for (let i = 0; i < pos.count; i++) {
      P.fromBufferAttribute(pos, i).applyMatrix4(M);
      if (P.y >= 0.3 && Math.hypot(P.x - lx, P.z - lz) < P2.raggio) toccati.push(i);
    }
    if (!toccati.length) return;
    if (!piegati.has(o)) { piegati.set(o, g); o.geometry = g = copia(g); pos = g.attributes.position; }
    const prima = piegati.get(o).attributes.position;
    for (const i of toccati) {
      P.fromBufferAttribute(pos, i).applyMatrix4(M);
      // pieghe larghe, e la lamiera non va oltre il suo fondo da com'era
      const k = (1 - Math.hypot(P.x - lx, P.z - lz) / P2.raggio) ** 1.3, n = Math.sin(P.x * 7 + P.y * 9) * Math.cos(P.z * 6 - P.y * 5);
      const d = forza * k * (0.55 + 0.45 * n), l = Math.hypot(P.x, P.z) || 1;
      P.set(P.x - P.x / l * d, P.y + (n * 0.25 - (P.y > 0.9 ? 0.2 : 0)) * forza * k, P.z - P.z / l * d).applyMatrix4(I);
      O.fromBufferAttribute(prima, i);
      // il limite è in metri: le forme compresse hanno una loro scala
      const scala = M.getMaxScaleOnAxis() || 1;
      P.sub(O).clampLength(0, P2.fondo / scala).add(O);
      pos.setXYZ(i, P.x, P.y, P.z);
    }
    pos.needsUpdate = true;
    // le normali si rifanno solo dove si è piegato, il resto della carrozzeria resta liscio com'era
    if (g.attributes.normal) {
      const t = new THREE.BufferGeometry();
      t.setAttribute('position', pos);
      t.index = g.index;
      t.computeVertexNormals();
      for (const i of toccati) { N.fromBufferAttribute(t.attributes.normal, i); g.attributes.normal.setXYZ(i, N.x, N.y, N.z); }
      g.attributes.normal.needsUpdate = true;
    }
    g.computeBoundingSphere();
  };
  gira(root);
}

// ---- schegge, scintille e fumo: tre piccole serie riusate a giro, create al primo urto
function pezzi() {
  const radice = new THREE.Group(), C = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3();
  const niente = new THREE.Matrix4().makeScale(0, 0, 0);
  const serie = (geo, mat, n, peso, cresce) => {
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, niente);
    radice.add(mesh);
    return { mesh, p: Array.from({ length: n }, () => ({ t: 0 })), i: 0, peso, cresce, vivi: 0 };
  };
  const tutte = {
    schegge: serie(new THREE.BoxGeometry(0.1, 0.02, 0.07), new THREE.MeshLambertMaterial({ color: '#30343a' }), 40, 9.8, 0),
    scintille: serie(new THREE.BoxGeometry(0.025, 0.025, 0.12), new THREE.MeshBasicMaterial({ color: '#ffd27a' }), 30, 9.8, 0),
    vetro: serie(new THREE.TetrahedronGeometry(0.035), new THREE.MeshBasicMaterial({ color: '#cfe6ee' }), 90, 9.8, 0),
    fumo: serie(new THREE.IcosahedronGeometry(0.3, 1), new THREE.MeshLambertMaterial({ color: '#c9cbce', transparent: true, opacity: 0.35, depthWrite: false }), 24, -0.6, 2.2),
  };
  return {
    radice,
    lancia(nome, x, y, z, vx, vy, vz, vita, suolo) {
      const s = tutte[nome];
      Object.assign(s.p[s.i], { x, y, z, vx, vy, vz, t: vita, vita, suolo, giro: caso(0, 6) });
      s.i = (s.i + 1) % s.p.length;
      s.vivi = 1;
    },
    passo(dt) {
      for (const s of Object.values(tutte)) {
        if (!s.vivi) continue;
        s.vivi = 0;
        s.p.forEach((o, i) => {
          if (o.t <= 0) return;
          if ((o.t -= dt) <= 0) return s.mesh.setMatrixAt(i, niente);
          s.vivi++;
          o.vy -= s.peso * dt;
          o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
          if (o.y < o.suolo) { o.y = o.suolo; o.vx *= 0.6; o.vz *= 0.6; o.vy = Math.abs(o.vy) * 0.3; }
          else o.giro += dt * 6;
          const grande = (s.cresce ? 0.4 + s.cresce * (1 - o.t / o.vita) : 1) * Math.min(1, o.t * 3);
          s.mesh.setMatrixAt(i, C.compose(V.set(o.x, o.y, o.z), Q.setFromEuler(E.set(o.giro * 0.7, o.giro, 0)), S.setScalar(grande)));
        });
        s.mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

export function urti(ride, id, city) {
  const T = MEZZI[id];
  if (!T) return;
  const guida = ride.update.bind(ride), mettiGiu = ride.place.bind(ride);
  const piegati = new Map();
  let fx = null, s;
  const rotture = T.cade ? null : danni(ride);                 // vetri e specchietti (js/danni.js)
  const azzera = () => { s = { x: null, z: 0, v: 0, da: 9, giro: 0, stordito: 0, caduta: null, fumo: 0, calma: 0, danno: 0, attesa: null }; ride.scossa = 0; };
  azzera();

  function ripara() {
    for (const [o, g] of piegati) { o.geometry.dispose(); o.geometry = g; }
    piegati.clear();
    s.danno = s.fumo = 0;
    ride.danno = ride.tira = 0;
    rotture?.ripara();
  }
  ride.ripara = ripara;
  // moto e bici: la ruota davanti che parte di lato sul viscido (js/tenuta.js)
  if (T.cade) ride.scivolata = lato => { if (!s.caduta) cadi(T.cade + 1, lato, 1); };
  ride.place = (...a) => { alzati(); ripara(); mettiGiu(...a); azzera(); };

  // ---- la caduta: il mezzo va su un fianco, chi guida vola via e poi si rialza
  function chiGuida() {
    let r = null;
    ride.model.root.traverse(o => { if (!r && o.userData.guidatore) r = o; });
    return r;
  }
  function cadi(c, lato, dietro) {
    const r = chiGuida();
    const k = { t: 0, lato, r, via: Math.min(2.6, 0.8 + c * 0.14), dietro: dietro * Math.min(1.8, c * 0.16) };
    if (r) {
      k.da = { padre: r.parent, pos: r.position.clone(), q: r.quaternion.clone() };
      ride.object.add(r);
      r.position.set(0, 0, 0);
    }
    s.caduta = k;
    ride.caduto = true;
    ride.message = id === 'bici' ? 'Sei caduto dalla bici!' : 'Sei caduto!';
  }
  function alzati() {
    const k = s?.caduta;
    if (!k) return;
    if (k.r) { k.da.padre.add(k.r); k.r.position.copy(k.da.pos); k.r.quaternion.copy(k.da.q); }
    s.caduta = null;
    ride.caduto = false;
  }
  function aTerra(dt) {
    const k = s.caduta;
    k.t += dt;
    if (k.t > 2.8) return alzati();
    const volo = Math.min(1, k.t / 0.75), giu = dolce(Math.min(1, k.t / 0.4));
    if (ride.tilt) {
      ride.tilt.rotation.z = k.lato * 1.35 * giu;
      ride.tilt.position.y = 0.12 * giu;
    }
    if (!k.r) return;
    // vola ruotando attorno ai fianchi e finisce sdraiato a terra
    const a = -dolce(volo) * Math.PI / 2 * (k.dietro < 0 ? 1 : -1), alto = Math.sin(volo * Math.PI) * 0.7;
    k.r.rotation.set(a, 0, 0);
    P.set(0, 0.85, 0);
    O.copy(P).applyEuler(k.r.rotation);
    k.r.position.set(-k.lato * k.via * dolce(volo), alto - 0.68 * dolce(volo), k.dietro * dolce(volo)).add(P).sub(O);
  }

  // c: m/s persi; lato: da che parte si è preso (+1 = fianco x positivo del mezzo); muso: +1 davanti, -1 dietro
  function urto(c, lato, muso) {
    const h = ride.heading, lx = lato * T.w, lz = muso * T.l;
    s.da = 0;
    s.calma = 0;
    s.giro = -lato * muso * Math.min(2.8, c * 0.2) * (T.gira ?? 1) * (T.cade ? 0.5 : 1);
    if (c > 6) s.stordito = 0.45;
    ride.scossa = Math.min(1, c / 12);
    ride.sobbalzo = { becco: muso * Math.min(1, c / 14), rollio: lato * Math.min(1, c / 12), su: Math.min(1, c / 12) };
    navigator.vibrate?.(c > 6 ? [60, 40, 90] : 40);

    // il punto dell'urto, nel mondo
    const wx = ride.x + Math.sin(h) * lz + Math.cos(h) * lx, wz = ride.z + Math.cos(h) * lz - Math.sin(h) * lx;
    const suolo = ride.object.position.y;
    if (!fx) fx = pezzi();
    if (!fx.radice.parent) ride.object.parent?.add(fx.radice);
    const n = Math.min(16, Math.round(c));
    for (let i = 0; i < n; i++) {
      fx.lancia('schegge', wx, suolo + caso(0.4, 0.9), wz, caso(-3, 3), caso(1, 4), caso(-3, 3), caso(1.2, 2.5), suolo + 0.03);
      if (i < n * 0.7) fx.lancia('scintille', wx, suolo + caso(0.3, 0.7), wz, caso(-5, 5), caso(0, 3), caso(-5, 5), caso(0.15, 0.4), suolo + 0.03);
    }

    const forza = Math.min(T.fondo, c * T.fondo / 10);
    if (forza > 0.02) {
      const ruote = new Set((ride.wheels || ride.model.wheels || ride.moto?.wheels || []).map(w => w.isObject3D ? w : w.object || w.root));
      try { ammacca(ride.model.root, ruote, piegati, lx, lz, forza, T); } catch (e) { console.warn('ammaccatura', e); }
      s.danno += forza;
      ride.danno = s.danno;
      if (Math.abs(lx) > 0.2) ride.tira = -Math.sign(lx);
    }
    try { rotture?.botta(c, lx, lz, fx); } catch (e) { console.warn('danni', e); }
    if (!T.cade && muso > 0 && (c > 11 || s.danno > 0.45)) s.fumo = 7;
    if (T.cade && c > T.cade && !s.caduta) cadi(c, lato, -muso);
  }

  ride.update = (dt, input) => {
    if (!(dt > 0)) return guida(dt, input);
    // dal traffico: velocità tolta, o mezzo spostato, tra un fotogramma e l'altro
    let fuori = null;
    if (s.x !== null && !ride.atterrato) {
      const dx = ride.x - s.x, dz = ride.z - s.z, spinto = Math.hypot(dx, dz);
      if (spinto > 8) { s.v = 0; s.x = null; }
      else {
        const perso = Math.abs(s.v - ride.speed), h = ride.heading;
        const laterale = dx * Math.cos(h) - dz * Math.sin(h);
        if (perso > SOGLIA || spinto > 0.25) fuori = { c: Math.max(perso, spinto * 14), lato: laterale > 0 ? -1 : 1, muso: s.v < -0.5 ? -1 : 1 };
      }
    }
    ride.atterrato = false;
    const v0 = ride.speed, x0 = ride.x, z0 = ride.z;
    const ferma = s.caduta || s.stordito > 0;
    s.stordito -= dt;
    guida(dt, ferma ? { steer: s.caduta ? 0 : input.steer * 0.3 } : input);

    // contro un muro: ci si aspettava di avanzare di v0 e invece no. Il primo fotogramma prende il muro
    // solo in parte: quanto era forte la botta si vede al successivo, con la velocità di prima
    let muro = null;
    const dx = ride.x - x0, dz = ride.z - z0, h = ride.heading - (ride.drift || 0);
    const passo = Math.hypot(dx, dz), mosso = passo / dt * ((dx * Math.sin(h) + dz * Math.cos(h)) * v0 >= 0 ? 1 : -1);
    const attesa = s.attesa;
    s.attesa = null;
    if (passo > 8 || ride.air) { /* spostato di netto o in volo: niente */ }
    else if (attesa) {
      const c = attesa.v - Math.max(0, mosso);
      if (c > SOGLIA) muro = { ...attesa, c };
    } else if (Math.abs(v0) > 3 && Math.abs(v0) - mosso > SOGLIA * 0.6) {
      const laterale = dx * Math.cos(ride.heading) - dz * Math.sin(ride.heading);
      s.attesa = { v: Math.abs(v0), lato: Math.abs(laterale) < 0.02 ? (Math.random() < 0.5 ? -1 : 1) : laterale > 0 ? -1 : 1, muso: Math.sign(v0) };
    }

    s.da += dt;
    const botta = muro || fuori;
    if (botta && s.da > 0.6 && !s.caduta) {
      urto(botta.c, botta.lato, botta.muso);
      // contro il muro si rimbalza indietro (la bici piano: è leggera e ci si ferma)
      if (muro && botta.c > 4) ride.speed = -botta.muso * Math.min(T.rimbalzo ? 1.5 : 3.5, botta.c * 0.2 * (T.rimbalzo ?? 1));
    }
    if (Math.abs(s.giro) > 0.02) {
      ride.heading += s.giro * dt;
      s.giro *= Math.exp(-dt * 4.5);
      ride.collide?.();
      ride.object.rotation.y = ride.heading;
    }
    if (s.caduta) {
      ride.speed *= Math.exp(-dt * 3);
      aTerra(dt);
    }

    ride.scossa = ride.scossa > 0.02 ? ride.scossa * Math.exp(-dt * 6) : 0;
    s.calma += dt;
    if ((piegati.size || rotture?.quanti) && s.calma > 60) ripara();                        // dopo un minuto tranquillo torna nuovo
    if (s.fumo > 0) {
      s.fumo -= dt;
      if (Math.random() < dt * 9) {
        const x = ride.x + Math.sin(ride.heading) * T.l * 0.75, z = ride.z + Math.cos(ride.heading) * T.l * 0.75;
        fx.lancia('fumo', x + caso(-0.3, 0.3), ride.object.position.y + 1, z + caso(-0.3, 0.3), caso(-0.3, 0.3), caso(0.7, 1.4), caso(-0.3, 0.3), 2, -1e9);
      }
    }
    fx?.passo(dt);
    rotture?.passo(dt);
    s.v = ride.speed;
    s.x = ride.x;
    s.z = ride.z;
  };
}
