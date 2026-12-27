// «Come in un film», per ora solo in prova (friuli.html?prova=grafica): la telecamera ha un po' di
// peso (campo che si apre con la velocità, lieve scarto in curva, un respiro da fermi), una breve
// inquadratura d'apertura quando si parte in una città e il nome del luogo all'arrivo. Niente di
// tutto questo cambia la guida; si spegne dal menu, ed è spento di base se il telefono chiede di
// ridurre il movimento. I suoni d'ambiente sono in js/suoni.js.
import * as THREE from '../vendor/three.module.min.js';
import { GRAFICA } from './grafica.js';
import { LUOGHI } from './luogo.js';

const APERTURA = 4.5;            // secondi
const Y = new THREE.Vector3(0, 1, 0);

// un interruttore nel menu, ricordato dal telefono
export function interruttore(chiave, scritta, diBase, cambiato) {
  let su = diBase;
  try { const s = localStorage.getItem(chiave); if (s) su = s === '1'; } catch { /* navigazione privata */ }
  const b = document.createElement('button');
  b.type = 'button';
  const mostra = () => { b.textContent = `${scritta}: ${su ? 'sì' : 'no'}`; b.setAttribute('aria-pressed', su); };
  b.onclick = () => {
    su = !su;
    try { localStorage.setItem(chiave, su ? '1' : '0'); } catch { /* navigazione privata */ }
    mostra();
    cambiato?.(su);
  };
  mostra();
  document.getElementById('share').before(b);
  return { get su() { return su; } };
}

function cartello() {
  const stile = document.createElement('style');
  stile.textContent = `
    #film { position: fixed; inset: 0; pointer-events: none; }
    #film i { position: absolute; left: 0; right: 0; height: 7vh; background: #000; transition: transform .8s ease; }
    #film i:first-child { top: 0; transform: translateY(-101%); }
    #film i:last-of-type { bottom: 0; transform: translateY(101%); }
    #film.fasce i { transform: none; }
    #film div { position: absolute; left: 0; right: 0; bottom: 30%; text-align: center; color: #fff; opacity: 0; transition: opacity .9s ease;
      font: 300 clamp(28px, 7vw, 64px) Georgia, 'Times New Roman', serif; letter-spacing: .28em; text-transform: uppercase; text-shadow: 0 2px 18px #000c; }
    #film.nome div { opacity: 1; }`;
  const el = document.createElement('div');
  el.id = 'film';
  el.innerHTML = '<i></i><i></i><div></div>';
  document.head.append(stile);
  document.getElementById('view').after(el);      // sotto tachimetro, comandi e menu
  return el;
}

export function creaFilm(camera) {
  if (!GRAFICA || /(^|[?&])senza=[^&]*film/.test(location.search)) return null;
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const film = interruttore('film', '🎬 Riprese da film', !calmo, su => { if (!su) chiudi(); });
  const el = cartello(), scritta = el.querySelector('div');
  let citta = '', t = 0, resta = 0, tempoNome = 0, extra = 0, curva = 0, orologio = 0;
  const perno = new THREE.Vector3(), braccio = new THREE.Vector3(), mira = new THREE.Vector3();

  function chiudi() {
    resta = tempoNome = 0;
    el.className = '';
  }
  // al primo comando l'inquadratura d'apertura si toglie di mezzo
  let fretta = false;
  for (const ev of ['keydown', 'pointerdown']) addEventListener(ev, () => { if (resta > 0) fretta = true; });

  // da chiamare dopo che la telecamera è al suo posto. citta: id di quella in cui si è (o '');
  // fuori: visuale da fuori; muri: per non finire dentro un palazzo
  function muovi(dt, { ride, guida, fuori, citta: qui, muri, suolo }) {
    orologio = (orologio + dt) % 600;
    const base = camera.aspect < 1 ? 84 : 68;
    if (film.su && guida && qui && qui !== citta) {
      // fermi: si è appena partiti, con l'inquadratura d'apertura; in corsa solo il nome
      const fermo = Math.abs(ride.speed) < 1 && !ride.flies;
      scritta.textContent = LUOGHI[qui]?.nome || '';
      tempoNome = fermo ? APERTURA : 3;
      if (fermo && fuori) { resta = APERTURA; fretta = false; }
      el.className = fermo ? 'fasce nome' : 'nome';
    }
    if (guida && qui) citta = qui;
    if (!guida) citta = '';                    // dal menu si riparte: di nuovo l'apertura
    if (tempoNome > 0 && (tempoNome -= dt) <= 0) el.className = '';
    if (Math.abs(ride.speed) > 1 && resta > 0) fretta = true;

    const veloce = Math.min(1, Math.max(0, (Math.abs(ride.speed) - 3) / (ride.flies ? 90 : 30)));
    const k = 1 - Math.exp(-dt * 2.5);
    extra += ((film.su && fuori ? 11 * veloce : 0) - extra) * k;
    curva += ((film.su && fuori && !ride.flies ? (ride.steer || 0) * veloce : 0) - curva) * k;
    if (Math.abs(camera.fov - base - extra) > 0.05) {
      camera.fov = base + extra;
      camera.updateProjectionMatrix();
    }
    if (!film.su || !fuori) return;

    // un respiro da fermi e un lieve scarto in curva: pochi centimetri
    const piano = 1 - veloce;
    camera.translateX(Math.sin(orologio * 0.7) * 0.025 * piano - curva * 0.3);
    camera.translateY(Math.sin(orologio * 1.25) * 0.018 * piano);
    camera.rotateZ(curva * 0.018);

    if (resta <= 0) return;
    resta = Math.max(0, resta - dt * (fretta ? 8 : 1));
    if (resta === 0) return;
    t = resta / APERTURA;
    const e = t * t * (3 - 2 * t);            // parte di lato e dall'alto, plana dietro il mezzo
    perno.set(ride.x, ride.y + 1.2, ride.z);
    braccio.copy(camera.position).sub(perno).applyAxisAngle(Y, 1.9 * e).multiplyScalar(1 + 0.9 * e);
    braccio.y += 7 * e;
    let fin = 1;
    for (const w of muri ? muri.near(perno.x + braccio.x / 2, perno.z + braccio.z / 2, braccio.length() / 2 + 1) : []) {
      const [ax, az, cx, cz] = w;
      const den = braccio.x * (cz - az) - braccio.z * (cx - ax);
      if (w.step || Math.abs(den) < 1e-6) continue;
      const s = ((ax - perno.x) * (cz - az) - (az - perno.z) * (cx - ax)) / den;
      const u = ((ax - perno.x) * braccio.z - (az - perno.z) * braccio.x) / den;
      if (s > 0 && s < fin && u >= 0 && u <= 1) fin = Math.max(0.2, s - 0.05);
    }
    camera.position.copy(perno).addScaledVector(braccio, fin);
    camera.position.y = Math.max(camera.position.y + (1 - fin) * 4 * e, suolo(camera.position.x, camera.position.z) + 0.8);
    mira.set(ride.x + Math.sin(ride.heading) * 4 * (1 - e), ride.y + 1.2, ride.z + Math.cos(ride.heading) * 4 * (1 - e));
    camera.lookAt(mira.x, mira.y, mira.z);
  }

  return { muovi };
}
