// Il giro dei monumenti a tempo (js/giro.js) sulla base nuova (prova-osm.html). Le tappe sono gli
// stessi luoghi del gioco, portati nelle coordinate della prova dalla loro longitudine e latitudine.
import { creaGiro, TAPPE } from './giro.js';
import { LUOGHI } from './luogo.js';

const LON0 = 13.23545, LAT0 = 46.06310;                  // origine della prova: Piazza Libertà
const KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KZ = 111132;
export const luoghiUdine = () => LUOGHI.udine.luoghi.map(([name, lon, lat]) => ({ name, x: (lon - LON0) * KX, z: (LAT0 - lat) * KZ }));

export function giroMonumenti({ scene, city, ride, mezzo, avviso, parti }) {
  const el = (tag, proprieta, ...figli) => {
    const e = Object.assign(document.createElement(tag), proprieta);
    e.append(...figli);
    return e;
  };
  document.body.append(el('div', { id: 'mission', className: 'panel', hidden: true },
    el('span', { id: 'arrow', textContent: '↑' }), el('div', {}, el('b', { id: 'goal' }), el('br', {}), el('small', { id: 'goaldist' }))));
  const tour = creaGiro({ scena: scene, mezzo, avviso, prefisso: 'prova-' });
  const bottone = el('button', { type: 'button', id: 'btn-giro' });
  document.getElementById('tools').append(bottone);

  // una tappa che cade dentro un edificio si prende sulla via più vicina, sennò non si raggiunge
  const tappe = () => {
    const tutti = luoghiUdine();
    return TAPPE.map(i => {
      const t = tutti[i], q = city.nearestRoad(t.x, t.z, 60, s => s.type !== 0);
      return q && q.d > 10 ? { name: t.name, x: q.x, z: q.z } : t;
    });
  };
  let ultimo = null;
  const mostra = () => {
    bottone.textContent = tour.active ? '✕ Lascia il giro' : '🏁 Giro dei monumenti';
    bottone.setAttribute('aria-pressed', tour.active);
    bottone.title = tour.record();
  };
  bottone.onclick = async () => {
    bottone.blur();
    if (tour.active) { tour.stop(); return mostra(); }
    bottone.disabled = true;
    await parti();                                       // si parte da Piazza Libertà
    bottone.disabled = false;
    tour.begin(tappe(), city.height);
    ultimo = null;
    avviso(tour.record() || 'Via! Segui la freccia');
    mostra();
  };
  mostra();

  return {
    get attivo() { return tour.active; },
    bersaglio: () => tour.target(),
    get stato() { return { attivo: tour.active, passo: tour.step, tempo: tour.time, tappa: tour.target() }; },
    aggiorna(dt) {
      if (!tour.active) return;
      const r = ride();
      // chi si fa portare altrove (Vai, mappa, cambio di posto) lascia il giro
      if (ultimo && Math.hypot(r.x - ultimo[0], r.z - ultimo[1]) > 60) { tour.stop(); avviso('Giro annullato: ti sei spostato senza guidare'); return mostra(); }
      ultimo = [r.x, r.z];
      tour.update(dt, r);
      if (!tour.active) mostra();
    },
  };
}
