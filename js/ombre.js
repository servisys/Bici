// Ombre del sole nella mappa unica (friuli.html): una shadow map di three.js che segue chi gioca.
// - direzione: quella del sole di js/meteo.js (astronomica; sotto i 10° resta a 10°);
// - si vedono solo dentro una città, col sole sopra l'orizzonte e il cielo non del tutto coperto,
//   e si spengono in dissolvenza (senza ricompilare nulla); quando non si vedono non si calcolano;
// - proiettano solo i tasselli vicini; tre profili più «no», scelti dal menu o con
//   ?ombre=auto|mobile|bilanciato|ultra|no
// Finché PER_TUTTI è false funzionano solo con ?ombre=… (e, su PC, con ?prova=grafica).
import * as THREE from '../vendor/three.module.min.js';
import { oggi } from './meteo.js';

export const PER_TUTTI = false;

// lato: metri attorno al centro del quadro d'ombra (la distanza coperta); mappa: pixel di lato
export const PROFILI = {
  leggero: { mappa: 512, lato: 45 },          // solo come ripiego automatico, se il telefono fatica
  mobile: { mappa: 1024, lato: 55 },
  bilanciato: { mappa: 2048, lato: 100 },
  ultra: { mappa: 4096, lato: 170 },
};
const GRADINI = ['leggero', 'mobile', 'bilanciato', 'ultra'];
const NOMI = { auto: 'automatiche', mobile: 'leggere', bilanciato: 'medie', ultra: 'alte', no: 'no' };
const SCELTE = Object.keys(NOMI);

/** Il profilo di partenza, da quello che il dispositivo sa fare (non dal suo nome). */
export function profiloPer({ tocco, lato, maxTexture, nuclei, memoria }) {
  if (maxTexture < 4096 || memoria <= 2) return 'leggero';
  if (tocco && lato < 900) return 'mobile';                 // telefono
  if (tocco || nuclei <= 4 || memoria <= 4) return 'mobile';  // tavoletta o PC modesto
  return 'bilanciato';                                       // «ultra» solo a richiesta
}

const sfuma = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Quanto si vedono: 0 col sole sotto l'orizzonte o col cielo chiuso. */
export const forzaOmbre = ({ sole, grigio }) => sfuma(0, 7, sole) * (1 - sfuma(0.7, 0.97, grigio));

export function creaOmbre({ renderer, sun, prova = false, sempre = false }) {
  const query = new URLSearchParams(location.search);
  const tocco = matchMedia('(pointer: coarse)').matches;
  const senza = /(^|[?&])senza=[^&]*ombre/.test(location.search);
  if (senza || !(PER_TUTTI || sempre || query.has('ombre') || prova && !tocco)) return null;

  const automatico = () => profiloPer({
    tocco, lato: Math.min(screen.width, screen.height), maxTexture: renderer.capabilities.maxTextureSize,
    nuclei: navigator.hardwareConcurrency || 8, memoria: navigator.deviceMemory || 8,
  });
  let scelta = 'auto';
  try { scelta = localStorage.getItem('ombre') || scelta; } catch { /* navigazione privata */ }
  const chiesta = query.get('ombre') === 'si' ? 'auto' : query.get('ombre');
  if (SCELTE.includes(chiesta)) scelta = chiesta;
  if (!SCELTE.includes(scelta)) scelta = 'auto';

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;           // la mappa si ridisegna solo quando serve
  sun.shadow.bias = -0.0004;

  let nome = null, p = null, giro = 0, lento = 0, ultimo = 0, sporca = true;
  const direzione = new THREE.Vector3(), centro = new THREE.Vector3(), destra = new THREE.Vector3(), alto = new THREE.Vector3();
  const prima_ = new THREE.Vector3(), dirPrima = new THREE.Vector3(), SU = new THREE.Vector3(0, 1, 0);

  function butta() {
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    sporca = true;
  }
  function metti(quale) {
    if (quale === nome) return;
    nome = quale;
    p = PROFILI[quale] || null;
    butta();
    sun.castShadow = !!p;                          // con «no» sparisce anche il costo nei materiali
    if (!p) return;
    const mappa = Math.min(p.mappa, renderer.capabilities.maxTextureSize);
    sun.shadow.mapSize.set(mappa, mappa);
    Object.assign(sun.shadow.camera, { left: -p.lato, right: p.lato, top: p.lato, bottom: -p.lato, near: 1, far: 500 + p.lato * 2 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = Math.max(0.35, 2 * p.lato / mappa * 3);
  }
  const applica = () => metti(scelta === 'no' ? null : scelta === 'auto' ? automatico() : scelta);

  // il pulsante nel menu
  const tasto = document.createElement('button');
  tasto.type = 'button';
  const scrivi = () => { tasto.textContent = `🌗 Ombre del sole: ${NOMI[scelta]}`; };
  tasto.onclick = () => {
    scelta = SCELTE[(SCELTE.indexOf(scelta) + 1) % SCELTE.length];
    try { localStorage.setItem('ombre', scelta); } catch { /* navigazione privata */ }
    applica();
    scrivi();
  };
  document.getElementById('share').before(tasto);
  applica();
  scrivi();

  // proiettano solo i tasselli vicini al quadro d'ombra
  function scegliCasters(world, x, z, raggio) {
    for (const chunk of world.chunks.values()) {
      const { i, j } = chunk.data, u = chunk.group.userData;
      const su = Math.hypot(Math.max(i * 250 - x, 0, x - (i + 1) * 250), Math.max(j * 250 - z, 0, z - (j + 1) * 250)) < raggio;
      if (u.proietta === su) continue;
      u.proietta = su;
      sporca = true;
      chunk.group.traverse(o => {
        if (!o.isMesh) return;
        o.userData.proietta ??= o.castShadow;      // chi non proiettava continua a non farlo
        o.castShadow = su && o.userData.proietta;
      });
    }
  }

  // in automatico, se i fotogrammi restano lenti per qualche secondo si scende di un gradino
  function adatta() {
    const ora = performance.now(), passo = ora - ultimo;
    ultimo = ora;
    if (scelta !== 'auto' || passo > 500 || document.hidden) return;
    lento = passo > 40 ? lento + passo : Math.max(0, lento - passo * 2);
    const k = GRADINI.indexOf(nome);
    if (lento > 6000 && k > 0) { lento = 0; metti(GRADINI[k - 1]); }
  }

  return {
    get profilo() { return nome; },
    get scelta() { return scelta; },
    /** Un gradino più leggero (fino a spente), se chi disegna vede i fotogrammi calare. */
    scendi() { if (scelta === 'auto' && nome) { lento = 0; metti(GRADINI[GRADINI.indexOf(nome) - 1] ?? null); } },
    /** Prima di disegnare. punto: chi gioca, in scena; world, gruppo: la città (null sulla carta) */
    prima({ punto, avanti, velocita, world, gruppo, dentro }) {
      direzione.copy(sun.position);                // il meteo ci tiene la direzione del sole
      if (!p) return;
      const forza = dentro ? forzaOmbre(oggi) : 0;
      sun.shadow.intensity = forza;
      if (forza <= 0.01) { lento = 0; ultimo = performance.now(); return; }
      adatta();
      if (!p) return;
      direzione.normalize();
      // il quadro sta un po' avanti; si sposta a passi di un pixel d'ombra, sennò i bordi tremolano
      centro.set(punto.x + Math.sin(avanti) * p.lato * 0.4, punto.y, punto.z + Math.cos(avanti) * p.lato * 0.4);
      destra.crossVectors(SU, direzione).normalize();
      alto.crossVectors(direzione, destra);
      const texel = 2 * p.lato / sun.shadow.mapSize.x;
      for (const asse of [destra, alto]) {
        const q = centro.dot(asse);
        centro.addScaledVector(asse, Math.round(q / texel) * texel - q);
      }
      sun.target.position.copy(centro);
      sun.target.updateMatrixWorld();
      sun.position.copy(centro).addScaledVector(direzione, 250 + p.lato);
      if (world && gruppo) scegliCasters(world, (centro.x - gruppo.position.x) / gruppo.scale.x, centro.z - gruppo.position.z, p.lato + 40);
      // fermi e senza novità bastano pochi aggiornamenti al secondo (passanti e traffico)
      const mosso = velocita > 0.3 || centro.distanceTo(prima_) > texel * 2 || direzione.distanceTo(dirPrima) > 0.002;
      giro = (giro + 1) % (tocco ? 4 : 2);
      if (sporca || mosso || giro === 0) {
        renderer.shadowMap.needsUpdate = true;
        prima_.copy(centro);
        dirPrima.copy(direzione);
        sporca = false;
      }
    },
    /** Dopo aver disegnato: il sole torna a essere solo una direzione. */
    dopo() {
      if (p && sun.shadow.intensity > 0.01) sun.position.copy(direzione);
    },
  };
}
