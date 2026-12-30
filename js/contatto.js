// L'ombra di contatto: la macchia scura sotto il mezzo (più densa dove la carrozzeria è vicina a
// terra) che lo fa stare appoggiato invece che galleggiare. L'immagine si ricava dalla forma vera
// del mezzo vista dall'alto, una volta, e non costa nulla mentre si gioca.
import * as THREE from '../vendor/three.module.min.js';

const LATO = 96, fatte = new WeakMap();
const V = new THREE.Vector3(), M = new THREE.Matrix4();

function disegna(ride) {
  const o = ride.object;
  o.updateWorldMatrix(true, true);
  const inverso = o.matrixWorld.clone().invert(), tri = [], box = new THREE.Box2();
  o.traverseVisible(m => {
    // il guidatore (maglie con lo scheletro), pale, dischi trasparenti e abitacoli non fanno ombra di contatto
    if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || m === ride.ombraContatto || [].concat(m.material).every(x => x.transparent)) return;
    M.multiplyMatrices(inverso, m.matrixWorld);
    const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count;
    for (let i = 0; i + 2 < n; i += 3) {
      const t = [];
      let basso = Infinity;
      for (let k = 0; k < 3; k++) {
        V.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(M);
        t.push(V.x, V.z);
        basso = Math.min(basso, V.y);
      }
      if (basso > 2.4) continue;
      for (let k = 0; k < 6; k += 2) box.expandByPoint({ x: t[k], y: t[k + 1] });
      tri.push({ t, basso });
    }
  });
  if (!tri.length) return null;
  box.expandByScalar(0.35);
  const w = box.max.x - box.min.x, h = box.max.y - box.min.y;
  const tela = (l, a) => Object.assign(document.createElement('canvas'), { width: l, height: a });
  const cw = w > h ? LATO : Math.max(24, Math.round(LATO * w / h)), ch = w > h ? Math.max(24, Math.round(LATO * h / w)) : LATO;
  // tre fasce d'altezza: più è vicino a terra, più è scuro
  const fine = tela(cw, ch), g = fine.getContext('2d');
  for (const [fino, forza] of [[2.4, 0.22], [0.75, 0.34], [0.22, 0.75]]) {
    const piano = tela(cw, ch), q = piano.getContext('2d');
    q.beginPath();
    for (const { t, basso } of tri) {
      if (basso > fino) continue;
      // tutti i triangoli nello stesso verso, sennò dove si sovrappongono si bucano
      const gira = (t[2] - t[0]) * (t[5] - t[1]) - (t[3] - t[1]) * (t[4] - t[0]) < 0;
      for (const [n, k] of (gira ? [0, 2, 1] : [0, 1, 2]).entries())
        q[n ? 'lineTo' : 'moveTo']((t[k * 2] - box.min.x) / w * cw, (t[k * 2 + 1] - box.min.y) / h * ch);
      q.closePath();
    }
    q.fill();
    g.globalAlpha = forza;
    g.drawImage(piano, 0, 0);
  }
  // sfumatura: ridotta e ringrandita (il filtro "blur" su iPhone non c'è dappertutto)
  const piccola = tela(Math.ceil(cw / 5), Math.ceil(ch / 5));
  piccola.getContext('2d').drawImage(fine, 0, 0, piccola.width, piccola.height);
  const tutta = tela(cw, ch), u = tutta.getContext('2d');
  u.imageSmoothingQuality = 'high';
  u.globalAlpha = 0.75; u.drawImage(piccola, 0, 0, cw, ch);
  u.globalAlpha = 0.45; u.drawImage(fine, 0, 0);
  return { tela: tutta, w, h, x: (box.min.x + box.max.x) / 2, z: (box.min.y + box.max.y) / 2 };
}

function crea(ride) {
  const d = disegna(ride);
  if (!d) return null;
  const tex = new THREE.CanvasTexture(d.tela);
  tex.flipY = false;
  const geo = new THREE.PlaneGeometry(d.w, d.h);
  // il piano steso a terra, con l'immagine nello stesso verso in cui è stata disegnata (x, z)
  geo.rotateX(Math.PI / 2).translate(d.x, 0, d.z);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: '#000000', transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  m.renderOrder = 1;
  return m;
}

/** a ogni fotogramma, per il mezzo in uso; si rifà due volte mentre arrivano i modelli */
export function contatto(ride, city) {
  const o = ride.object;
  let s = fatte.get(ride);
  if (!s) fatte.set(ride, s = { quando: [2, 90, 400], n: 0 });
  if (++s.n >= s.quando[0]) {
    s.quando.shift();
    s.quando.length ||= s.quando.push(Infinity);
    const nuova = crea(ride);
    if (nuova) {
      if (s.m) { s.m.removeFromParent(); s.m.geometry.dispose(); s.m.material.map.dispose(); s.m.material.dispose(); }
      s.m = ride.ombraContatto = nuova;
    }
  }
  const m = s.m;
  if (!m) return;
  if (m.parent !== o.parent) o.parent.add(m);
  const suolo = city.height(ride.x, ride.z), alto = o.position.y - suolo;
  // appoggiato (anche su piazze rialzate): segue il mezzo, pendenza compresa; in aria resta a terra e sfuma
  const posato = alto < 0.5 && !ride.air;
  m.position.set(o.position.x, (posato ? o.position.y : suolo) + 0.03, o.position.z);
  if (posato) m.quaternion.copy(o.quaternion); else m.rotation.set(0, ride.heading, 0);
  m.material.opacity = 0.85 * Math.max(0, 1 - Math.max(0, alto) / 7);
  m.visible = o.visible && m.material.opacity > 0.02;
}

/** il mezzo non è più in uso: via la sua ombra */
export function senzaContatto(ride) {
  fatte.get(ride)?.m?.removeFromParent();
}
