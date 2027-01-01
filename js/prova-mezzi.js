// Gli altri mezzi del gioco sulla base nuova (prova-osm.html): moto, cross, corriera, Lambretta,
// aereo, Frecce, caccia, deltaplano, parapendio e paracadute, con le acrobazie, i salti, gli urti,
// gli abitacoli e i comandi del gioco. I mezzi sono i moduli del gioco: qui ci sono solo gli agganci.
import * as THREE from '../vendor/three.module.min.js';
import { Plane } from './mezzi.js';
import { Moto, disegnaRampe, RAMPE_UDINE } from './moto.js';
import { Babbo } from './lambretta.js';
import { Corriera, Treno } from './grossi.js';
import { Barca, BARCHE } from './barche.js';
import { Frecce } from './frecce.js';
import { Navicella } from './navicella.js';
import { Libero } from './libero.js';
import { APP, NON_IN_APP } from './app.js';
import { acrobazie } from './salti.js';
import { Cockpit } from './cockpit.js';
import { Cabina, letture } from './cabina.js';
import { sguardo } from './sguardo.js';
import { VELOCITA } from './velocita.js';
import { contatto, senzaContatto } from './contatto.js';
import { riflessi, luceRiflessi } from './officina.js';

const $ = id => document.getElementById(id);
const QUOTA_UDINE = 113;                 // metri sul mare del centro, per l'altimetro (il terreno della prova è relativo)
// i mezzi d'acqua: si accendono nelle città di mare, quando ci saranno nella base nuova (?barche=si per
// provarli prima). La barca cerca l'acqua in city.areas e city.waterways, come nel gioco
const MARE = ['grado', 'lignano', 'trieste', 'costiera', 'aquileia'];
const NATANTI = { motoscafo: ['🚤 Motoscafo', 'GAS'], offshore: ['🚤 Offshore', 'GAS'], acquascooter: ['🌊 Moto d’acqua', 'GAS'], vela: ['⛵ Barca a vela', 'GAS'], remi: ['🚣 Barca a remi', 'REMA'], battello: ['⛴️ Battello', 'GAS'] };
const CON_OMBRA = new Set(['bici', 'auto', 'motostrada', 'motocross', 'corriera', 'babbo', 'aereo', 'elicottero', 'frecce', 'navicella', 'corvo']);

export function altriMezzi({ MEZZI, city, terreno, scene, camera, renderer, emi, comandi, tasti, avviso, scegli, ride, mezzo }) {
  // quello che i mezzi del gioco chiedono alla città: il riquadro (chi vola torna indietro al bordo) e l'altimetro
  city.terrain = terreno;
  // le rampe per saltare del gioco, a Udine (in una, nella base nuova, c'è un edificio: si salta)
  if (!new URLSearchParams(location.search).get('citta')) disegnaRampe(city, scene, RAMPE_UDINE.filter(([x]) => x !== -2196));
  city.altitude = (x, z) => QUOTA_UDINE + city.height(x, z);
  riflessi(renderer);

  Object.assign(MEZZI, {
    motostrada: { name: '🏍️ Moto', ride: new Moto(city, scene, 'motostrada'), pad: ['GAS', 'FRENO', 'SPRINT'] },
    motocross: { name: '🏁 Cross', ride: new Moto(city, scene, 'motocross'), pad: ['GAS', 'FRENO', 'SPRINT'] },
    corriera: { name: '🚌 Corriera', ride: new Corriera(city, scene), pad: ['GAS', 'FRENO', 'SPRINT'] },
    babbo: { name: '🎅 Babbo Natale', ride: new Babbo(city, scene), pad: ['GAS', 'FRENO', 'SPRINT'] },
    aereo: { name: '✈️ Aereo', ride: new Plane(city, scene), pad: ['GAS', 'FRENA', 'TURBO'] },
    frecce: { name: APP ? '🛩️ Jet acrobatico' : '🛩️ Frecce Tricolori', ride: new Frecce(city, scene), pad: ['GAS', 'FRENA', 'TURBO'] },
    navicella: { name: '🚀 Caccia Airone', ride: new Navicella(city, scene), pad: ['AVANTI', 'INDIETRO', 'TURBO'] },
    corvo: { name: '🛸 Caccia Corvo', ride: new Navicella(city, scene, 'corvo'), pad: ['AVANTI', 'INDIETRO', 'TURBO'] },
    deltaplano: { name: '🪁 Deltaplano', ride: new Libero(city, scene, 'deltaplano'), pad: ['DECOLLA', '', ''] },
    parapendio: { name: '🪂 Parapendio', ride: new Libero(city, scene, 'parapendio'), pad: ['DECOLLA', '', ''] },
    paracadute: { name: '🤸 Paracadute', ride: new Libero(city, scene, 'paracadute'), pad: ['APRI', '', ''] },
  });
  for (const id of NON_IN_APP) delete MEZZI[id];
  const q = new URLSearchParams(location.search);
  const barche = MARE.includes(q.get('citta')) || q.get('barche') === 'si' ? BARCHE : [];
  if (barche.length) city.areas ||= [];
  for (const id of barche) {
    const [name, va] = NATANTI[id];
    MEZZI[id] = { name, ride: new Barca(city, scene, id), pad: [va, 'INDIETRO', id === 'remi' ? 'FORZA' : 'TURBO'] };
  }
  for (const [id, m] of Object.entries(MEZZI)) if (!m.ride.barca) acrobazie(m.ride, id, city);
  // il treno dove ci sono i binari: si guida sulla ferrovia, la levetta sceglie agli scambi
  if (city.rails?.length) MEZZI.treno = { name: '🚆 Treno', ride: new Treno(city, scene), pad: ['GAS', 'FRENO', 'SPRINT'] };

  // manubrio e cruscotti stanno attaccati alla telecamera
  const cockpit = new Cockpit(), abitacolo = new THREE.Group();
  abitacolo.add(cockpit.root);
  for (const m of Object.values(MEZZI)) if (m.ride.cabin) { m.ride.cabin.visible = false; abitacolo.add(m.ride.cabin); }
  cockpit.root.visible = false;
  camera.add(abitacolo);
  scene.add(camera);
  const occhi = sguardo(camera, abitacolo);

  // la scelta del mezzo: un elenco, sono troppi per passarli uno alla volta
  const pannello = document.createElement('div');
  pannello.id = 'mezzi';
  pannello.className = 'panel';
  pannello.hidden = true;
  for (const [id, m] of Object.entries(MEZZI)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = m.name;
    b.onclick = () => { pannello.hidden = true; if (id !== mezzo()) scegli(id); };
    pannello.append(b);
  }
  document.body.append(pannello);
  $('btn-ride').onclick = () => { pannello.hidden = !pannello.hidden; $('btn-ride').blur(); };

  let piano = false;
  try { piano = localStorage.getItem('piano') === '1'; } catch { /* navigazione privata */ }
  const andatura = () => {
    for (const b of [$('slow'), $('btn-slow')]) b.setAttribute('aria-pressed', piano);
    $('btn-slow').textContent = piano ? '🐢 Piano: sì' : '🐢 Piano: no';
  };
  const rallenta = () => {
    if (!VELOCITA[mezzo()]) return;
    piano = !piano;
    try { localStorage.setItem('piano', piano ? '1' : '0'); } catch { /* navigazione privata */ }
    andatura();
    avviso(piano ? 'Piano: andatura tranquilla' : 'Velocità vere');
  };
  const fumo = () => {
    const r = ride();
    if (r.spara) { r.spara(); return; }
    if (!r.acrobatic) return;
    r.smoke = !r.smoke;
    $('smoke').classList.toggle('active', r.smoke);
  };
  $('slow').addEventListener('pointerdown', e => { e.preventDefault(); rallenta(); });
  $('btn-slow').onclick = () => { rallenta(); $('btn-slow').blur(); };
  $('smoke').addEventListener('pointerdown', e => { e.preventDefault(); fumo(); });
  addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.code === 'KeyF') fumo();
    if (e.code === 'KeyP') rallenta();
  });
  andatura();

  // i pulsanti che servono al mezzo in uso
  function cambia(id) {
    document.body.dataset.mezzo = id;                      // per js/prova-condividi.js
    const r = ride();
    for (const m of Object.values(MEZZI)) { m.ride.lascia?.(); m.ride.slow = piano; if (m.ride !== r) senzaContatto(m.ride); }
    $('up').hidden = $('down').hidden = !r.flies || !!r.yoke;
    $('stick').classList.toggle('yoke', !!r.yoke || !!r.acro);
    $('smoke').hidden = !r.acrobatic && !r.spara;
    $('smoke').textContent = r.spara ? 'RAGGI' : 'FUMO';
    $('sprint').hidden = !!r.veleggia;
    $('jump').hidden = !r.jumps;
    $('acro').hidden = !r.acro;
    $('slow').hidden = $('btn-slow').hidden = !VELOCITA[id];
    $('slow').classList.toggle('yoke', !!r.yoke);
    $('brake').hidden = !!r.yoke;
    camPos = null;
  }

  const giu = (...c) => c.some(k => tasti.has(k) || comandi.touch.has(k));
  const tasto = (...c) => c.some(k => tasti.has(k));
  // base: i comandi della prova (sterzo, pedali); qui si aggiungono cloche, salto, acrobazie e turbo
  function input(base) {
    const r = ride(), stick = comandi.stick;
    r.slow = piano;
    const steer = base.steer;
    if (r.yoke) return comandi.completa({
      steer, slow: piano,
      pitch: Math.max(-1, Math.min(1, (tasto('KeyS', 'ArrowDown') ? 1 : 0) - (tasto('KeyW', 'ArrowUp') ? 1 : 0) + stick.pull)),
      trick: giu('KeyK'),
      pedal: comandi.touch.has('KeyW') || tasto('KeyE', 'Space', 'PageUp') || giu('ShiftLeft', 'ShiftRight'),
      brake: comandi.touch.has('KeyS') || tasto('KeyQ', 'PageDown'),
      sprint: giu('ShiftLeft', 'ShiftRight'),
    }, r);
    return Object.assign(base, {
      slow: piano,
      pedal: base.pedal || (r.flies ? giu('ShiftLeft', 'ShiftRight') && !giu('Space', 'KeyE', 'KeyQ', 'KeyS', 'ArrowDown') : comandi.touch.has('ShiftLeft')),
      jump: giu('KeyJ'), trick: giu('KeyK'), tira: stick.pull, su: tasto('KeyW', 'ArrowUp'), giu: giu('KeyS', 'ArrowDown'),
    });
  }

  let camPos = null, prima = null;
  const mira = new THREE.Vector3(), voluta = new THREE.Vector3();
  // la telecamera di chi vola; a terra resta quella della prova, che sa stare fra i muri
  function inquadra(dt, vista) {
    const r = ride(), id = mezzo();
    r.model.root.visible = vista > 0;
    cockpit.root.visible = vista === 0 && id === 'bici';
    for (const m of Object.values(MEZZI)) if (m.ride.cabin) m.ride.cabin.visible = vista === 0 && m.ride === r;
    // chi vola e il treno (lungo, e sui suoi binari) hanno la loro telecamera
    if (!r.flies && !r.sulBinario) { camPos = prima = null; return false; }
    const y = r.sulBinario ? r.object.position.y : r.y;
    if (camPos && prima) { camPos.x += r.x - prima[0]; camPos.y += y - prima[1]; camPos.z += r.z - prima[2]; }
    prima = [r.x, y, r.z];
    if (r.aim?.(camera, vista, dt)) { camPos = null; return true; }
    const fx = Math.sin(r.heading), fz = Math.cos(r.heading);
    if (vista === 0) {
      camera.position.set(r.x + fx * (r.muso || 0), y + r.eye, r.z + fz * (r.muso || 0));
      const avanti = r.yoke ? y - 1.2 + 12 * r.vy / Math.max(20, r.speed) : y - 1.6;
      camera.lookAt(r.x + fx * (12 + (r.muso || 0)), avanti + 0.7, r.z + fz * (12 + (r.muso || 0)));
      camera.rotateZ(-r.lean * 0.35);
      if (r.yoke) camera.rotateX(-Cabina.chino(innerWidth, innerHeight));
      camPos = null;
      return true;
    }
    const dist = vista === 2 ? 190 : r.chase.dist, alto = vista === 2 ? 230 : r.chase.height;
    const x = r.x - fx * dist, z = r.z - fz * dist;
    voluta.set(x, Math.max(y, city.height(x, z) + 1) + alto, z);
    if (!camPos || camPos.distanceTo(voluta) > 300) camPos = voluta.clone();
    camPos.lerp(voluta, 1 - Math.exp(-dt * 6));
    camera.position.copy(camPos);
    camera.lookAt(mira.set(r.x + fx * (vista === 2 ? 40 : 4), y + 1.2, r.z + fz * (vista === 2 ? 40 : 4)));
    return true;
  }

  // dopo la telecamera: sguardo attorno, strumenti, ombra sotto le ruote, messaggi delle acrobazie
  function dopo(dt, vista) {
    const r = ride();
    if (r.message) { avviso(r.message); r.message = null; }
    if (CON_OMBRA.has(mezzo())) contatto(r, city);
    occhi.applica(dt, r, vista === 0, null, city.height);
    if (r.yoke && r.cabin.visible) {
      const h = r.y - city.height(r.x, r.z);
      r.cabin.aggiorna(dt, camera, innerWidth, innerHeight, letture(r, city.altitude(r.x, r.z) + h, h));
    }
    cockpit.update(r.steer, Math.round(Math.abs(r.speed) * 3.6), Math.sin(r.distance * 2.4) * 0.003, camera.aspect);
    luceRiflessi(emi.intensity / 1.9);
  }

  return { cambia, input, inquadra, dopo };
}
