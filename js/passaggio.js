// Il passaggio automatico fra la carta del Friuli e le città: chi si avvicina entra,
// chi esce dai limiti torna sulla carta. Sono due pagine diverse, quindi quello che
// serve per ripartire uguale (posto, direzione, velocità, mezzo) viaggia nella scheda
// del browser, non nell'indirizzo: i link condivisi restano quelli di sempre.
import { AREE } from './aree.js';
import { LUOGHI, LUOGO } from './luogo.js';

const CHIAVE = 'passaggio';
const qui = location.pathname.endsWith('friuli.html') ? 'friuli' : LUOGO;

// lo stato con cui si è arrivati: si legge una volta sola (ricaricando si torna al menu)
export const ARRIVO = (() => {
  try {
    const s = JSON.parse(sessionStorage.getItem(CHIAVE));
    sessionStorage.removeItem(CHIAVE);
    if (s && s.a === qui && Date.now() - s.t < 60000) return s;
  } catch { /* niente memoria della scheda: non si passa da soli */ }
  document.documentElement.classList.remove('arrivo');
  return null;
})();

// senza la memoria della scheda non si saprebbe da dove ripartire
export const DISPONIBILE = (() => {
  try { sessionStorage.setItem('prova', '1'); sessionStorage.removeItem('prova'); return true; }
  catch { return false; }
})();

// quanto si è dentro una città, in metri; negativo se si è fuori
export function profondita(id, lon, lat) {
  const kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 111132;
  let dentro = false, vicino = Infinity;
  for (const a of AREE[id] || [])
    for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
      const ax = (a[j] - lon) * kx, ay = (a[j + 1] - lat) * ky;
      const dx = (a[i] - lon) * kx - ax, dy = (a[i + 1] - lat) * ky - ay;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      vicino = Math.min(vicino, Math.hypot(ax + dx * t, ay + dy * t));
      if ((ay > 0) !== (ay + dy > 0) && ax - ay * dx / dy > 0) dentro = !dentro;
    }
  return dentro ? vicino : -vicino;
}

let partito = false;
export function passa(a, stato) {
  if (partito) return;
  try { sessionStorage.setItem(CHIAVE, JSON.stringify({ ...stato, a, da: qui, t: Date.now(), titolo: a === 'friuli' ? 'Torni sulla carta del Friuli…' : `Entri a ${LUOGHI[a].nome}…` })); }
  catch { return; }
  partito = true;
  const velo = document.getElementById('velo');
  velo.textContent = a === 'friuli' ? 'Torni sulla carta del Friuli…' : `Entri a ${LUOGHI[a].nome}…`;
  document.documentElement.classList.add('parte');
  const q = a === 'friuli' ? `friuli.html?da=${qui}&mezzo=${stato.mezzo}`
    : `index.html?${a === 'udine' ? '' : `luogo=${a}&`}mezzo=${stato.mezzo}`;
  // replace: il tasto "indietro" del browser non deve rimbalzare fra le due pagine
  setTimeout(() => location.replace(q), 350);
}
export const inPartenza = () => partito;

// il velo si alza quando la scena nuova è disegnata
export function scopri() {
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('arrivo')));
}

// lo stato del mezzo da portare di là
export function stato(ride, mezzo, lon, lat, agl) {
  return { mezzo, lon, lat, agl, heading: ride.heading, speed: ride.speed, distance: ride.distance, smoke: !!ride.smoke };
}

// rimette il mezzo com'era, dopo che è stato posato a terra o in volo
export function riprendi(ride, s, suolo) {
  ride.speed = s.speed;
  ride.distance = s.distance;
  if (s.smoke && ride.acrobatic) ride.smoke = true;
  if (!ride.flies) return;
  const sotto = ride.surface ? ride.surface(ride.x, ride.z) : suolo;
  ride.object.position.y = Math.max(sotto + (ride.yoke ? 14 : 2), suolo + s.agl);
  if (ride.ground !== undefined) ride.ground = sotto;
}

// sulla strada vicina, nel verso più simile a quello con cui si arriva
export function verso(strada, arrivo) {
  return Math.cos(strada - arrivo) >= 0 ? strada : strada + Math.PI;
}
