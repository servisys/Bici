// I modelli veri dei mezzi pesano (decine di MB fra immagini e forme): invece di scaricarli tutti
// all'apertura, ognuno si carica la prima volta che il suo mezzo viene disegnato. Finché non arriva
// si vede quello disegnato dal codice, come quando la rete è lenta.
import * as THREE from '../vendor/three.module.min.js';

export function quandoServe(nodo, carica) {
  // una spia senza colore né profondità: three la disegna solo se il mezzo è in scena e visibile
  const spia = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  spia.frustumCulled = false;
  let chiesto = false;
  spia.onBeforeRender = () => {
    if (chiesto) return;
    chiesto = true;
    queueMicrotask(() => {                      // non si tocca la scena mentre la si disegna
      spia.removeFromParent();
      spia.geometry.dispose(); spia.material.dispose();
      carica();
    });
  };
  nodo.add(spia);
}
