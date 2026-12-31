// Il pilota di paracadute, parapendio e deltaplano: proporzioni umane (1,75 m), tuta a fasce,
// casco con visiera, guanti, scarponi e zaino con le cinghie. Le pose si cambiano articolazione
// per articolazione, e in caduta la stoffa vibra.
import * as THREE from '../vendor/three.module.min.js';
import { guscio, curva, palla, cassa, vernice, con } from './officina.js';

const liscio = (color, shininess = 12) => new THREE.MeshPhongMaterial({ color, shininess, specular: '#333333' });
const Y = new THREE.Vector3(0, 1, 0), V = p => new THREE.Vector3(...p);
function mesh(parent, geometry, material) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = true;
  parent.add(m);
  return m;
}
// un segmento di arto: affusolato, con le estremità tonde così le giunture non si aprono
function arto(parent, material, r1, r2) {
  const g = new THREE.Group();
  parent.add(g);
  const c = mesh(g, new THREE.CylinderGeometry(r2, r1, 1, 12, 1, true), material);
  const a = mesh(g, new THREE.SphereGeometry(r1, 12, 8), material), b = mesh(g, new THREE.SphereGeometry(r2, 12, 8), material);
  return (da, verso) => {
    const A = V(da), d = V(verso).sub(A), l = d.length();
    c.position.copy(A).addScaledVector(d, 0.5);
    c.scale.y = l;
    c.quaternion.setFromUnitVectors(Y, d.normalize());
    a.position.copy(A);
    b.position.set(...verso);
  };
}

export function omino(colori = {}, { corto = false, imbrago = true, casco: tipo = 'volo' } = {}) {
  const C = { tuta: '#1f4e96', fascia: '#ffb12b', casco: '#f2f2ee', zaino: '#2b2f36', cinghia: '#111214', guanto: '#17181b', scarpa: '#4a3524', pelle: '#d9a183', ...colori };
  const M = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, liscio(v, k === 'casco' ? 90 : 12)]));
  const root = new THREE.Group();
  root.userData.persona = true;      // (per chi copia un mezzo senza chi lo guida)
  // ---- il busto, nel suo gruppo: origine al bacino, y verso la testa, z davanti (il petto)
  const busto = new THREE.Group();
  root.add(busto);
  const tronco = mesh(busto, new THREE.LatheGeometry([[0, -0.08], [0.13, -0.05], [0.15, 0.06], [0.132, 0.18], [0.165, 0.34], [0.19, 0.45], [0.16, 0.53], [0.06, 0.57]].map(p => new THREE.Vector2(...p)), 18), M.tuta);
  tronco.scale.z = 0.68;
  const fascia = mesh(busto, new THREE.CylinderGeometry(0.182, 0.166, 0.07, 18, 1, true), M.fascia);
  fascia.position.y = 0.37; fascia.scale.z = 0.69;
  const scatola = (mat, x, y, z, w, h, d, liscia = 0.03) => {
    if (!imbrago && mat === M.cinghia) return { rotation: {} };
    const g = new THREE.BoxGeometry(w, h, d, 4, 4, 4), p = g.attributes.position, meta = new THREE.Vector3(w / 2 - liscia, h / 2 - liscia, d / 2 - liscia), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {                  // spigoli arrotondati
      v.fromBufferAttribute(p, i);
      const dentro = v.clone().clamp(meta.clone().negate(), meta);
      v.sub(dentro).setLength(liscia).add(dentro);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    const m = mesh(busto, g, mat);
    m.position.set(x, y, z);
    m.userData.acc = true;                               // imbrago e zaino: si tengono anche sul protagonista
    return m;
  };
  const zaino = !imbrago ? [] : [scatola(M.zaino, 0, 0.3, -0.19, 0.3, 0.44, 0.15, 0.06), scatola(M.fascia, 0, 0.3, -0.27, 0.1, 0.3, 0.02, 0.008)];
  for (const s of [-1, 1]) {                             // spallacci e cosciali
    scatola(M.cinghia, s * 0.085, 0.33, 0.126, 0.045, 0.4, 0.025, 0.008).rotation.z = s * 0.1;
    scatola(M.cinghia, s * 0.1, 0.53, -0.01, 0.05, 0.03, 0.26, 0.01);
    scatola(M.cinghia, s * 0.09, -0.02, 0.09, 0.05, 0.13, 0.03, 0.01).rotation.z = s * 0.5;
  }
  scatola(M.cinghia, 0, 0.34, 0.135, 0.22, 0.035, 0.02, 0.006);
  if (imbrago) scatola(M.casco, 0, 0.34, 0.15, 0.05, 0.05, 0.015, 0.005);
  scatola(M.cinghia, 0, 0.06, 0, 0.29, 0.05, 0.21, 0.02);
  // ---- la testa col casco e la visiera
  const testa = new THREE.Group();
  testa.position.y = 0.66;
  busto.add(testa);
  mesh(testa, new THREE.SphereGeometry(0.095, 16, 12), M.pelle).position.set(0, -0.015, 0.015);
  if (tipo === 'no') mesh(testa, new THREE.SphereGeometry(0.108, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), liscio('#3a2a1e')).rotation.x = -0.45;      // i capelli
  if (tipo === 'moto') {                                 // integrale: calotta allungata, mentoniera, visiera avvolgente
    // sezioni da dietro in avanti: [z, mezza larghezza, sotto, sopra, squadratura]
    const forma = guscio([[-0.142, 0.03, -0.03, 0.05, 2.2], [-0.118, 0.088, -0.075, 0.108, 2.2], [-0.06, 0.121, -0.098, 0.138, 2.3], [0.02, 0.124, -0.122, 0.142, 2.4],
      [0.085, 0.111, -0.128, 0.122, 2.5], [0.132, 0.084, -0.12, 0.078, 2.6], [0.152, 0.052, -0.105, -0.022, 2.6]], { passi: 7, giro: 36 });
    mesh(testa, forma, vernice(C.casco, { metalness: 0.25, roughness: 0.3 }));
    const visiera = mesh(testa, new THREE.SphereGeometry(1, 36, 10, Math.PI * 0.08, Math.PI * 0.84, Math.PI * 0.35, Math.PI * 0.23),
      con(new THREE.MeshPhysicalMaterial({ color: '#0a121c', metalness: 0.9, roughness: 0.05, clearcoat: 1, side: THREE.DoubleSide }), 1.7));
    visiera.scale.set(0.133, 0.138, 0.172); visiera.position.set(0, 0.008, 0.004);
    mesh(testa, curva([[0, -0.02, -0.146], [0, 0.112, -0.118], [0, 0.146, -0.05], [0, 0.149, 0.03], [0, 0.127, 0.086], [0, 0.098, 0.115]], 0.009, 6, 30), M.fascia);
    for (const lato of [-1, 1]) mesh(testa, palla(lato * 0.124, 0.004, 0.02, 0.005, 0.011, 0.011), M.cinghia);        // perni della visiera
    mesh(testa, cassa(0, -0.072, 0.152, 0.05, 0.014, 0.008), M.cinghia);                                              // presa d’aria
  } else if (tipo === 'bici') {                                // caschetto a coste, occhiali e viso scoperto
    const guscio = mesh(testa, new THREE.SphereGeometry(0.112, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.46), M.casco);
    guscio.scale.set(0.98, 0.95, 1.22); guscio.rotation.x = -0.12; guscio.position.y = 0.012;
    for (const x of [-0.05, 0, 0.05]) {
      const c = mesh(testa, new THREE.TorusGeometry(0.108, 0.008, 6, 20, Math.PI * 0.8), M.fascia);
      c.rotation.set(0, Math.PI / 2, 0.3); c.position.set(x, 0.008, 0); c.scale.x = 1.18;
    }
    mesh(testa, new THREE.BoxGeometry(0.135, 0.028, 0.02), M.cinghia).position.set(0, 0.002, 0.105);
  } else if (tipo !== 'no') {
  const casco = mesh(testa, new THREE.SphereGeometry(0.128, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.6), M.casco);
    casco.scale.set(1, 1.02, 1.08); casco.rotation.x = -0.28;
    mesh(testa, new THREE.SphereGeometry(0.131, 24, 8, Math.PI * 0.12, Math.PI * 0.76, Math.PI * 0.37, Math.PI * 0.22), new THREE.MeshPhongMaterial({ color: '#173042', shininess: 160, specular: '#bfe4ff', transparent: true, opacity: 0.88, side: THREE.DoubleSide }));
    const riga = mesh(testa, new THREE.TorusGeometry(0.129, 0.009, 6, 24, Math.PI), M.fascia);
    riga.rotation.set(0, Math.PI / 2, 0);
  }
  if (tipo !== 'no') testa.children.slice(1).forEach(m => { m.userData.acc = true; });      // il casco
  arto(busto, M.tuta, 0.055, 0.05)([0, 0.52, 0], [0, 0.59, 0.01]);
  // ---- braccia e gambe
  const arti = [-1, 1].map(s => {
    const b = { spalla: [s * 0.19, 0.47, 0], anca: [s * 0.09, 0, 0] };
    b.omero = arto(root, M.tuta, 0.062, 0.046);
    b.avambraccio = arto(root, corto ? M.pelle : M.tuta, corto ? 0.042 : 0.05, corto ? 0.028 : 0.034);
    b.polso = arto(root, corto ? M.pelle : M.fascia, corto ? 0.028 : 0.037, corto ? 0.028 : 0.037);
    b.mano = new THREE.Group();
    root.add(b.mano);
    const palmo = mesh(b.mano, new THREE.SphereGeometry(0.045, 12, 8), M.guanto);
    palmo.scale.set(1, 1.35, 0.6);
    mesh(b.mano, new THREE.SphereGeometry(0.018, 8, 6), M.guanto).position.set(-s * 0.04, -0.01, 0.015);
    b.coscia = arto(root, M.tuta, 0.092, 0.062);
    b.stinco = arto(root, corto ? M.pelle : M.tuta, corto ? 0.056 : 0.064, corto ? 0.036 : 0.044);
    b.banda = arto(root, corto ? M.casco : M.fascia, corto ? 0.04 : 0.048, corto ? 0.038 : 0.048);
    b.piede = new THREE.Group();
    root.add(b.piede);
    const scarpa = mesh(b.piede, new THREE.SphereGeometry(0.062, 14, 10), M.scarpa);
    scarpa.scale.set(0.95, 0.85, 2); scarpa.position.z = 0.06;
    const suola = mesh(b.piede, new THREE.BoxGeometry(0.105, 0.028, 0.23), M.cinghia);
    suola.position.set(0, -0.05, 0.06);
    return b;
  });

  const q = new THREE.Quaternion(), P = new THREE.Vector3();
  // posa: dove sta il bacino e com’è girato il busto; per ogni lato gomito, mano, ginocchio e piede
  function posa(p, trema = () => 0) {
    busto.position.set(...p.bacino);
    busto.rotation.set(...p.busto);
    testa.rotation.x = p.testa || 0;
    q.setFromEuler(busto.rotation);
    const nel = v => P.set(...v).applyQuaternion(q).add(busto.position).toArray();
    arti.forEach((b, i) => {
      const s = i ? 1 : -1, l = p.lati[i], t = (v, k) => [v[0] + trema(i * 7 + k) * 0.5, v[1] + trema(i * 7 + k + 3), v[2] + trema(i * 7 + k + 5) * 0.5];
      const spalla = nel(b.spalla), anca = nel(b.anca), gomito = t(l.gomito, 1), mano = t(l.mano, 2), ginocchio = t(l.ginocchio, 3), piede = t(l.piede, 4);
      b.omero(spalla, gomito);
      b.avambraccio(gomito, mano);
      b.polso(V(gomito).lerp(V(mano), 0.8).toArray(), V(gomito).lerp(V(mano), 0.9).toArray());
      b.mano.position.set(...mano);
      b.mano.quaternion.setFromUnitVectors(Y, V(mano).sub(V(gomito)).normalize());
      b.coscia(anca, ginocchio);
      b.stinco(ginocchio, piede);
      b.banda(V(ginocchio).lerp(V(piede), 0.62).toArray(), V(ginocchio).lerp(V(piede), 0.72).toArray());
      b.piede.position.set(...piede);
      b.piede.rotation.set(l.punta || 0, s * (l.apre || 0), 0);
    });
  }
  const paracadute = on => { for (const m of zaino) m.visible = on; };
  return { root, posa, paracadute, testa };
}

const lati = f => [-1, 1].map(f);
// caduta libera, ad arco: pancia a terra, braccia a “W”, ginocchia piegate. sx/sz: dove si spinge
export function inCaduta(o, t, avanti, lato, y = 1) {
  const trema = k => Math.sin(t * (31 + k % 5 * 4) + k * 2.1) * 0.006;
  o.posa({
    bacino: [lato * 0.02, y - 0.04, -0.27], busto: [Math.PI / 2 - 0.12, 0, -lato * 0.14, 'ZXY'], testa: -0.95,
    lati: lati(s => {
      const g = lato * s * 0.04;
      return {
        gomito: [s * 0.45, y + 0.11 + g, 0.26 - avanti * 0.05], mano: [s * 0.43, y + 0.17 + g, 0.56 - avanti * 0.22],
        ginocchio: [s * 0.25, y - 0.03 - g, -0.68], piede: [s * 0.3, y + 0.24 - avanti * 0.14, -0.95 - avanti * 0.12], punta: -2.2, apre: 0.25,
      };
    }),
  }, trema);
}
// seduto nell’imbrago, con le mani sui comandi: tiro va da 0 (in alto) a 1 (tutto tirato)
export function appeso(o, t, tiro, sterzo, y = 0.5) {
  const trema = k => Math.sin(t * (7 + k % 3) + k * 1.7) * 0.003;
  o.posa({
    bacino: [sterzo * 0.03, y, -0.06], busto: [-0.18, 0, -sterzo * 0.1], testa: 0.12,
    lati: lati(s => {
      const giu = Math.max(tiro, Math.max(0, sterzo * -s) * 0.8);       // si tira il comando dalla parte della virata
      return {
        gomito: [s * 0.36, y + 0.52 - giu * 0.3, -0.04], mano: [s * 0.3, y + 0.8 - giu * 0.55, 0.06],
        ginocchio: [s * 0.13, y + 0.04, 0.4], piede: [s * 0.13, y - 0.34, 0.6], punta: 0.15, apre: 0.08,
      };
    }),
  }, trema);
}
// sdraiato nell’imbrago del deltaplano, mani sulla barra
export function sdraiato(o, t, tira, sterzo, y = 0.85) {
  const trema = k => Math.sin(t * 9 + k * 1.3) * 0.003;
  const x = sterzo * 0.14, z = -tira * 0.16;                // si pilota spostando il corpo rispetto alla barra
  o.posa({
    bacino: [x, y, -0.32 + z], busto: [Math.PI / 2 - 0.08, 0, 0], testa: -1.25,
    lati: lati(s => ({
      gomito: [x * 0.5 + s * 0.36, y - 0.14, 0.34 + z], mano: [s * 0.32, 0.56, 0.7],
      ginocchio: [x + s * 0.11, y - 0.03, -0.76 + z], piede: [x + s * 0.11, y - 0.01, -1.19 + z], punta: -1.55,
    })),
  }, trema);
}
