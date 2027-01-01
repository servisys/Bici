// Auto, ciclisti e pedoni del gioco (js/traffico.js) sulle strade della base nuova (prova-osm.html).
// Girano attorno a chi gioca; si spengono col pulsante, e la scelta resta salvata.
import { Traffico } from './traffico.js';

export function traffico({ strade, city, scene, avviso }) {
  // il traffico vuole le vie con i punti in fila; il resto della città è quello della prova
  const citta = Object.assign(Object.create(city), {
    roads: strade.map(s => ({ pts: s.p.flat(), type: s.type, w: s.w, name: s.name })),
  });
  // il piano su cui si sta (sottopassi e cavalcavia) è quello della città vera
  Object.defineProperty(citta, 'quota', { get: () => city.quota, set: v => { city.quota = v; } });
  const t = new Traffico(citta, scene);
  let acceso = new URLSearchParams(location.search).get('traffico') !== 'no';
  try { if (localStorage.getItem('prova-osm-traffico') === 'no') acceso = false; } catch { /* navigazione privata */ }

  const bottone = Object.assign(document.createElement('button'), { type: 'button', id: 'btn-traffico' });
  const mostra = () => {
    t.attiva(acceso);
    bottone.textContent = acceso ? '🚗 Traffico e pedoni: sì' : '🚫 Traffico e pedoni: no';
    bottone.setAttribute('aria-pressed', acceso);
  };
  bottone.onclick = () => {
    bottone.blur();
    acceso = !acceso;
    try { localStorage.setItem('prova-osm-traffico', acceso ? 'si' : 'no'); } catch { /* navigazione privata */ }
    mostra();
  };
  document.getElementById('tools').append(bottone);
  mostra();

  return {
    mondo: t,                                  // per js/prova-vivo.js: passanti e mezzi con cui interagire
    get stato() { return { acceso, mezzi: t.mezzi.filter(m => m.vivo).length, pedoni: t.pedoni.filter(p => p.vivo).length }; },
    aggiorna(dt, ride, mezzo, camera) {
      const urto = t.update(dt, ride, mezzo, camera);
      if (urto) avviso(urto);
    },
  };
}
