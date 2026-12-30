// Chi guida è il protagonista: stesso volto, corpo e vestiti di quando è a piedi, su ogni mezzo.
// Si usa come l'omino (js/omino.js): posa() dice dove stanno bacino, mani, gomiti, ginocchia e
// piedi, e le ossa del protagonista ci vanno. Dell'omino restano casco, zaino e imbrago dove servono.
// Con i personaggi "di prima" (js/personaggi.js) torna l'omino com'era.
import * as THREE from '../vendor/three.module.min.js';
import { omino } from './omino.js';
import { NUOVI } from './personaggi.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);      // assi

// gira un osso di "giro" (nel mondo)
function ruota(osso, giro) {
  const mio = osso.getWorldQuaternion(Q()), padre = osso.parent.getWorldQuaternion(Q());
  osso.quaternion.copy(padre.invert().multiply(giro.clone().multiply(mio)));
  osso.updateMatrixWorld(true);
}
// punta l'osso in modo che il figlio stia verso "meta"
function punta(osso, figlio, meta) {
  const da = osso.getWorldPosition(V());
  ruota(osso, Q().setFromUnitVectors(figlio.getWorldPosition(V()).sub(da).normalize(), meta.clone().sub(da).normalize()));
}
// due ossa: la punta va sulla meta e il giunto di mezzo piega verso "verso"
function arto(sopra, sotto, fine, meta, verso) {
  const A = sopra.getWorldPosition(V()), B = sotto.getWorldPosition(V()), C = fine.getWorldPosition(V());
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C), u = meta.clone().sub(A);
  const d = Math.min(Math.max(u.length(), Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-3);
  u.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const polo = verso.clone().sub(A);
  polo.addScaledVector(u, -polo.dot(u)).normalize();
  punta(sopra, sotto, A.clone().addScaledVector(u, a).addScaledVector(polo, h));
  punta(sotto, fine, A.clone().addScaledVector(u, d));
}

export function guidatore(colori = {}, opzioni = {}) {
  if (!NUOVI) return omino(colori, opzioni);
  const { imbrago = true, casco = 'volo' } = opzioni;
  const o = omino(colori, opzioni);
  // il casco in moto e sotto una vela; in bici, in barca e in cabina si va a capo scoperto come a piedi
  const elmo = casco === 'moto' || casco === 'volo' && imbrago;
  const corpo = [];
  o.root.traverse(m => { if (m.isMesh && !(m.userData.acc && (elmo || m.parent !== o.testa))) corpo.push(m); });
  for (const m of corpo) m.visible = false;
  const root = new THREE.Group();
  root.userData.guidatore = true;                        // una copia del mezzo lasciato lo toglie
  root.add(o.root);
  o.root.visible = false;                                // finché il protagonista non è pronto
  let persona = null, ultima = null;

  // le ossa nel verso di chi guarda avanti (+z), come sono a riposo
  function prepara({ scena, ossa }) {
    scena.updateMatrixWorld(true);
    const riposo = new Map([...ossa].map(([n, b]) => [n, { p: b.position.clone(), q: b.quaternion.clone(), mondo: b.getWorldQuaternion(Q()) }]));
    const x = n => ossa.get(n).getWorldPosition(V()).x;
    const lati = x('L_Thigh') > x('R_Thigh') ? ['R', 'L'] : ['L', 'R'];        // nell'omino il primo lato è quello a x negative
    return { scena, ossa, riposo, lati };
  }

  function applica() {
    if (!persona || !ultima) return;
    const [p, trema] = ultima, { ossa, riposo, lati } = persona;
    for (const [n, r] of riposo) { const b = ossa.get(n); if (b !== persona.scena) { b.position.copy(r.p); b.quaternion.copy(r.q); } }
    root.updateWorldMatrix(true, true);
    const base = root.getWorldQuaternion(Q()), mondo = v => root.localToWorld(new THREE.Vector3(...v));
    const busto = base.clone().multiply(Q().setFromEuler(new THREE.Euler(...p.busto)));
    const gira = (n, q) => {                             // l'osso messo nel mondo a "q" partendo da com'è a riposo
      const b = ossa.get(n), padre = b.parent.getWorldQuaternion(Q());
      b.quaternion.copy(padre.invert().multiply(q.clone().multiply(riposo.get(n).mondo)));
      b.updateMatrixWorld(true);
    };
    gira('Pelvis', busto);
    // il bacino dell'omino è fra le due anche
    const anche = ossa.get('L_Thigh').getWorldPosition(V()).add(ossa.get('R_Thigh').getWorldPosition(V())).multiplyScalar(0.5);
    const bacino = ossa.get('Pelvis'), qui = bacino.getWorldPosition(V()).add(mondo(p.bacino)).sub(anche);
    bacino.position.copy(bacino.parent.worldToLocal(qui));
    bacino.updateMatrixWorld(true);
    gira('Neck', busto.clone().multiply(Q().setFromAxisAngle(X, (p.testa || 0) / 2)));
    gira('Head', busto.clone().multiply(Q().setFromAxisAngle(X, p.testa || 0)));
    p.lati.forEach((l, i) => {
      const L = lati[i], s = i ? 1 : -1, osso = n => ossa.get(`${L}_${n}`);
      const t = (v, k) => [v[0] + trema(i * 7 + k) * 0.5, v[1] + trema(i * 7 + k + 3), v[2] + trema(i * 7 + k + 5) * 0.5];
      const gomito = mondo(t(l.gomito, 1)), mano = mondo(t(l.mano, 2));
      // l'osso della mano è il polso: un poco prima del palmo
      const polso = mano.clone().addScaledVector(mano.clone().sub(gomito).normalize(), -0.06);
      arto(osso('UpperArm'), osso('Forearm'), osso('Hand'), polso, gomito);
      const piede = t(l.piede, 4);
      arto(osso('Thigh'), osso('Calf'), osso('Foot'), mondo([piede[0], piede[1] + 0.02, piede[2]]), mondo(t(l.ginocchio, 3)));
      const q = base.clone().multiply(Q().setFromAxisAngle(Y, s * (l.apre || 0))).multiply(Q().setFromAxisAngle(X, l.punta || 0));
      gira(`${L}_Foot`, q);
    });
    // il casco segue la testa vera, inclinata com'è (l'osso sta alla base del cranio)
    const chino = busto.clone().multiply(Q().setFromAxisAngle(X, p.testa || 0));
    const testa = ossa.get('Head').getWorldPosition(V()).add(new THREE.Vector3(0, 0.08, 0.02).applyQuaternion(chino));
    o.testa.parent.updateWorldMatrix(true, false);
    o.testa.position.copy(o.testa.parent.worldToLocal(testa));
    o.testa.scale.setScalar(casco === 'volo' ? 1.14 : 1.08);
  }

  import('./eroe.js').then(async ({ corredo, vesti }) => {
    const nuova = vesti(await corredo(0));
    persona = prepara(nuova);
    for (const m of nuova.maglie) {
      m.material.envMapIntensity = 0.5;
      if (elmo && (m.userData.parte === 'capelli' || m.material.alphaTest)) m.visible = false;      // i capelli stanno dentro il casco
    }
    root.add(nuova.scena);
    o.root.visible = true;
    applica();
  }).catch(e => {                                        // se non si carica, resta l'omino di sempre
    console.warn('protagonista sul mezzo', e);
    for (const m of corpo) m.visible = true;
    o.root.visible = true;
  });

  return {
    root, testa: o.testa,
    posa(p, trema = () => 0) { o.posa(p, trema); ultima = [p, trema]; applica(); },
    paracadute: o.paracadute,
  };
}
