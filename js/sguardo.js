// Sguardo libero: tasto destro del mouse (o il pulsante 👁 sul telefono) per guardarsi attorno mentre
// il mezzo va avanti. La guida non cambia; al rilascio la vista torna davanti con dolcezza.
import * as THREE from '../vendor/three.module.min.js';

const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const limita = (v, a, b) => Math.max(a, Math.min(b, v));

// abitacolo: gruppo figlio della telecamera con manubrio e cruscotti, che devono restare fermi nel mezzo
export function sguardo(camera, abitacolo) {
  const vista = document.getElementById('view'), occhio = document.getElementById('look'), menu = document.getElementById('menu');
  let yaw = 0, pitch = 0, dito = null;
  const lascia = e => { if (dito && (!e.pointerId || e.pointerId === dito.id)) { dito = null; occhio.classList.remove('on'); } };
  const prendi = (el, e) => {
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch {}
    dito = { id: e.pointerId, el, x: e.clientX, y: e.clientY, yaw, pitch };
  };
  vista.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 2) prendi(vista, e); });
  occhio.addEventListener('pointerdown', e => { prendi(occhio, e); occhio.classList.add('on'); });
  for (const el of [vista, occhio]) {
    el.addEventListener('pointermove', e => {
      if (!dito || e.pointerId !== dito.id) return;
      // col mouse conta la strada percorsa; col dito bastano pochi centimetri per girarsi indietro
      const mouse = dito.el === vista, kx = mouse ? 0.006 : 0.032, ky = mouse ? 0.004 : 0.012;
      yaw = limita(dito.yaw + (e.clientX - dito.x) * kx, -Math.PI, Math.PI);
      pitch = limita(dito.pitch - (e.clientY - dito.y) * ky, -0.9, 0.7);
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, lascia);
  }
  // con i tasti del mouse premuti insieme il rilascio del destro arriva come movimento
  vista.addEventListener('pointermove', e => { if (dito?.el === vista && e.pointerId === dito.id && !(e.buttons & 2)) lascia(e); });
  addEventListener('blur', () => lascia({}));
  addEventListener('contextmenu', e => { if (menu.hidden) e.preventDefault(); });

  const q = new THREE.Quaternion(), giro = new THREE.Quaternion(), alza = new THREE.Quaternion();
  const perno = new THREE.Vector3(), braccio = new THREE.Vector3(), destra = new THREE.Vector3();
  return {
    // da chiamare dopo aver messo la telecamera al suo posto. dentro: visuale in prima persona;
    // muri e suolo servono solo alle viste da fuori, per non finire dentro un palazzo o sottoterra
    applica(dt, ride, dentro, muri, suolo) {
      if (!dito) {
        const k = Math.exp(-dt * 5);
        yaw *= k; pitch *= k;
        if (Math.abs(yaw) < 0.002 && Math.abs(pitch) < 0.002) yaw = pitch = 0;
      }
      abitacolo.quaternion.identity();
      if (!yaw && !pitch) return;
      giro.setFromAxisAngle(Y, -yaw);
      if (dentro) {
        q.copy(camera.quaternion);
        camera.quaternion.premultiply(giro).multiply(alza.setFromAxisAngle(X, pitch));
        abitacolo.quaternion.copy(camera.quaternion).invert().multiply(q);
        return;
      }
      // da fuori si gira intorno al mezzo
      perno.set(ride.x, ride.y + 1.2, ride.z);
      destra.copy(X).applyQuaternion(camera.quaternion).applyQuaternion(giro);
      alza.setFromAxisAngle(destra, pitch).multiply(giro);
      braccio.copy(camera.position).sub(perno).applyQuaternion(alza);
      let t = 1;
      for (const w of muri ? muri.near(perno.x + braccio.x / 2, perno.z + braccio.z / 2, braccio.length() / 2 + 1) : []) {
        const [ax, az, cx, cz] = w;
        const den = braccio.x * (cz - az) - braccio.z * (cx - ax);
        if (w.step || Math.abs(den) < 1e-6) continue;
        const s = ((ax - perno.x) * (cz - az) - (az - perno.z) * (cx - ax)) / den;
        const u = ((ax - perno.x) * braccio.z - (az - perno.z) * braccio.x) / den;
        if (s > 0 && s < t && u >= 0 && u <= 1) t = Math.max(0.2, s - 0.05);
      }
      camera.position.copy(perno).addScaledVector(braccio, t);
      camera.position.y = Math.max(camera.position.y, suolo(camera.position.x, camera.position.z) + 0.6);
      camera.quaternion.premultiply(alza);
    },
  };
}
