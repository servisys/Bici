// Il mondo vivo del gioco (js/vivo: la consegna «Un giro per Udine», salire e scendere dai mezzi,
// prendere quelli del traffico, oggetti da portare) sulla base nuova (prova-osm.html). La prova ha
// una città sola, sempre caricata: qui le si dà la forma che js/vivo si aspetta.
import * as THREE from '../vendor/three.module.min.js';
import { creaVivo } from './vivo/gioco.js';

const LON0 = 13.23545, LAT0 = 46.06310;                  // origine della prova: Piazza Libertà
const KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KZ = 111132;

export function mondoVivo({ city, scene, camera, traffico, mezzo, ride, monta, avviso }) {
  const citta = Object.assign(Object.create(city), { fromLonLat: (lon, lat) => [(lon - LON0) * KX, (LAT0 - lat) * KZ] });
  const gruppo = new THREE.Group();
  scene.add(gruppo);
  const unica = { id: 'udine', dentro: true, pronta: true, stato: { citta, gruppo }, camera, traffico,
    x: v => v, z: v => v };                              // città e scena hanno le stesse coordinate (js/furto.js)
  // il salvataggio è a parte: le posizioni di questa città non sono quelle del gioco di oggi
  const deposito = { getItem: k => localStorage.getItem('prova-' + k), setItem: (k, v) => localStorage.setItem('prova-' + k, v), removeItem: k => localStorage.removeItem('prova-' + k) };
  const vivo = creaVivo({ unica, mezzo, ride, monta, avviso, deposito });

  let acceso = new URLSearchParams(location.search).get('vivo') !== 'no';
  try { if (localStorage.getItem('prova-vivo') === '0') acceso = false; } catch { /* navigazione privata */ }
  const si = Object.assign(document.createElement('button'), { type: 'button', id: 'vivo-btn' });
  const capo = Object.assign(document.createElement('button'), { type: 'button', id: 'vivo-capo', textContent: '↺ Ricomincia le missioni' });
  const scritta = () => {
    si.textContent = acceso ? '🎯 Missioni: sì' : '🎯 Missioni: no';
    si.setAttribute('aria-pressed', acceso);
    capo.hidden = !acceso;
  };
  si.onclick = () => {
    si.blur();
    acceso = !acceso;
    vivo.attiva(acceso);
    try { localStorage.setItem('prova-vivo', acceso ? '1' : '0'); } catch { /* navigazione privata */ }
    scritta();
  };
  capo.onclick = () => { capo.blur(); vivo.ricomincia(); avviso('Missioni azzerate'); };
  vivo.attiva(acceso);
  scritta();
  document.getElementById('tools').append(si, capo);
  return vivo;
}
