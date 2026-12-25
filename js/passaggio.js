// Il passaggio automatico fra la carta del Friuli e le città: chi si avvicina entra,
// chi esce dai limiti torna sulla carta. Sono due pagine diverse, quindi quello che
// serve per ripartire uguale (posto, direzione, velocità, mezzo) viaggia nella scheda
// del browser, non nell'indirizzo: i link condivisi restano quelli di sempre.
import { AREE } from './aree.js';
import { LUOGHI, LUOGO } from './luogo.js';

const CHIAVE = 'passaggio';
const qui = location.pathname.endsWith('friuli.html') ? 'friuli' : LUOGO;

// la cornice (js/cornice.js), se c'è: prepara la destinazione dietro le quinte
const cornice = (() => {
  try { return window.parent !== window && window.parent.xplore || null; }
  catch { return null; }
})();
// questa pagina si sta preparando mentre si guida ancora nell'altra?
const anticipo = cornice?.nuovo(window) || null;
export const IN_ANTICIPO = !!anticipo;

// lo stato con cui si è arrivati: si legge una volta sola (ricaricando si torna al menu)
export const ARRIVO = (() => {
  if (anticipo) return { ...anticipo.stato };       // provvisorio: quello vero arriva con attesa()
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

// pagina pronta: se è in anticipo aspetta il momento dello scambio, e prende lo stato di allora
export async function attesa() {
  if (anticipo) Object.assign(ARRIVO, await anticipo.aspetta());
}
// ci si sta avvicinando a un confine, o ci si è allontanati di nuovo
export function prepara(a, s) {
  if (cornice) cornice.prepara(window, a, { ...s, a, da: qui, titolo: titolo(a) });
  else if (conNuvole()) scarica(a);
}
// senza cornice (iPhone): si scaricano in anticipo solo i dati, che restano nella memoria del
// browser su disco; la mappa si costruisce dopo, quando questa pagina non c'è più
const scaricati = new Set();
function scarica(a) {
  if (scaricati.has(a)) return;
  scaricati.add(a);
  const file = a === 'friuli' ? ['friuli.json', 'friuli.jpg'] : [`${a}.json`, a === 'udine' ? 'linee.json' : `linee-${a}.json`];
  for (const f of file) fetch(`data/${f}`).then(r => r.blob()).catch(() => scaricati.delete(a));
}
export function lascia() { cornice?.annulla(window); }
const titolo = a => a === 'friuli' ? 'Torni sulla carta del Friuli…' : `Entri a ${LUOGHI[a].nome}…`;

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
// deciso: scelto con un pulsante, si va appena pronto anche se intanto ci si sposta
export function passa(a, stato, deciso = false) {
  if (partito) return true;
  if (cornice) {
    cornice.vai(window, a, { ...stato, a, da: qui, titolo: titolo(a) }, deciso);
    return true;
  }
  if (!DISPONIBILE) return false;
  partito = true;
  // con la prova accesa nel menu: nuvole sopra la scena (js/avvio.js), senza scritte
  const coperta = conNuvole() ? window.avvio?.copri() : null;
  try { sessionStorage.setItem(CHIAVE, JSON.stringify({ ...stato, ...coperta, a, da: qui, t: Date.now(), titolo: titolo(a) })); }
  catch { partito = false; return false; }
  if (!coperta) {
    document.getElementById('velo').textContent = titolo(a);
    document.documentElement.classList.add('parte');
  }
  const q = a === 'friuli' ? `friuli.html?da=${qui}&mezzo=${stato.mezzo}`
    : `index.html?${a === 'udine' ? '' : `luogo=${a}&`}mezzo=${stato.mezzo}`;
  // replace: il tasto "indietro" del browser non deve rimbalzare fra le due pagine
  setTimeout(() => location.replace(q), coperta ? 550 : 350);
  return true;
}
export const inPartenza = () => partito;

// il velo si alza quando la scena nuova è disegnata
export function scopri() {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    document.documentElement.classList.remove('arrivo');
    anticipo?.disegnata();
  }));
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

// Prepara la scheda grafica senza fermare la pagina che si sta guidando (i due riquadri si
// dividono lo stesso processore): gli shader si compilano in disparte, le immagini si
// caricano una per volta, e solo alla fine si disegna la prima immagine.
export const respiro = () => new Promise(f => { requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 100); });
export async function riscalda(renderer, scene, camera) {
  renderer.debug.checkShaderErrors = false;       // il controllo aspetta lo shader a pagina ferma
  await renderer.compileAsync(scene, camera).catch(() => {});
  const immagini = new Set();
  scene.traverseVisible(o => {
    for (const m of [o.material || []].flat())
      for (const t of [m.map, m.normalMap, m.roughnessMap, m.emissiveMap, m.alphaMap]) if (t?.image) immagini.add(t);
  });
  let inizio = performance.now();
  for (const t of immagini) {
    renderer.initTexture(t);
    if (performance.now() - inizio > 12) { await respiro(); inizio = performance.now(); }
  }
  renderer.render(scene, camera);
}

// Se la memoria delle tele è finita, l'immagine della mappa esce vuota e il terreno nero:
// meglio accorgersene e tornare al modo di prima (una pagina sola, con la schermata).
export function controllaTele(tela) {
  try {
    const g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    g.drawImage(tela, tela.width >> 1, tela.height >> 1, 1, 1, 0, 0, 1, 1);
    const [r, v, b, a] = g.getImageData(0, 0, 1, 1).data;
    if (a && r + v + b > 12) return;
  } catch { /* nemmeno una tela da un punto: è proprio finita */ }
  console.warn('memoria delle tele esaurita');
  if (anticipo) { anticipo.fallita(); throw new Error('memoria esaurita'); }
  try {
    if (cornice && !sessionStorage.getItem('senza-anticipo')) {
      sessionStorage.setItem('senza-anticipo', '1');
      return void window.parent.location.reload();
    }
  } catch { /* niente */ }
  // già nel modo semplice e ancora vuota: la memoria la libera solo chiudere la scheda
  const avviso = Object.assign(document.createElement('div'), { textContent: 'Memoria del telefono piena: chiudi questa scheda e riapri il gioco.' });
  avviso.style.cssText = 'position:fixed;left:12px;right:12px;top:40%;z-index:30;padding:14px;border-radius:12px;background:#c8102e;color:#fff;font:700 16px system-ui;text-align:center';
  avviso.onclick = () => avviso.remove();
  document.body.append(avviso);
}

// Le nuvole al posto della schermata sono accese di base; dal menu si possono spegnere.
// Il pulsante c'è solo dove non si prepara dietro le quinte (iPhone e iPad).
function conNuvole() {
  try { return localStorage.getItem('nuvole') !== '0'; } catch { return true; }
}
const prima = document.getElementById('share');
// iPhone e iPad: la città preparata in anticipo si accende da qui; si ricarica per cambiare modo
if (window.ios && prima) {
  const acceso = () => { try { return localStorage.getItem('precarico') === '1'; } catch { return false; } };
  const b = Object.assign(document.createElement('button'), { type: 'button', style: 'background:#eef0f3;font-size:14px',
    textContent: `⚡ Città caricata in anticipo (prova): ${acceso() ? 'sì' : 'no'}` });
  b.onclick = () => {
    try {
      localStorage.setItem('precarico', acceso() ? '0' : '1');
      sessionStorage.removeItem('senza-anticipo');
    } catch { return; }
    (cornice ? window.parent : window).location.reload();
  };
  prima.before(b);
}
if (!cornice && prima) {
  const b = Object.assign(document.createElement('button'), { type: 'button', style: 'background:#eef0f3;font-size:14px' });
  const scritta = () => { b.textContent = `☁️ Nuvole tra le mappe: ${conNuvole() ? 'sì' : 'no'}`; };
  b.onclick = () => { try { localStorage.setItem('nuvole', conNuvole() ? '0' : '1'); } catch { /* navigazione privata */ } scritta(); };
  scritta();
  prima.before(b);
}
