import { sceltaMezzo } from './scelta.js';
import { joypad } from './joypad.js';
import { NOME, TITOLO } from './marchio.js';
import { VELOCITA } from './velocita.js';
import { confineCitta, tratteggia } from './confine.js';
import { Cabina, letture } from './cabina.js';
import { sguardo } from './sguardo.js';
// Scena, telecamera, comandi, mappa e giro dei monumenti.
import { segnalino } from './segnalino.js';
import * as THREE from '../vendor/three.module.min.js';
import { loadCity } from './data.js';
import { World } from './world.js';
import { riflessi, luceRiflessi } from './officina.js';
import { Bike } from './bike.js';
import { Walker, Car, Plane, Helicopter } from './mezzi.js';
import { Frecce } from './frecce.js';
import { Babbo } from './lambretta.js';
import { Corriera, Treno } from './grossi.js';
import { Barca, BARCHE } from './barche.js';
import { Libero } from './libero.js';
import { Navicella } from './navicella.js';
import { APP, NON_IN_APP } from './app.js';
import { Moto, disegnaRampe, RAMPE_UDINE } from './moto.js';
import { acrobazie, postiRampe } from './salti.js';
import { Traffico } from './traffico.js';
import { makeTextures } from './textures.js';
import { makeSky, HORIZON } from './sky.js';
import { Cockpit } from './cockpit.js';
import { loadPhotos, showCredits } from './photos.js';
import { loadOrto, RIQUADRI } from './orto.js';
import { LUOGHI, LUOGO, STAZIONI, APPRODI, partenze, alfabetico } from './luogo.js';
import { creaGiro, TAPPE } from './giro.js';
import { orizzonte } from './orizzonte.js';
import { loadRegione } from './regione.js';
import { dintorni } from './dintorni.js';
import { atmosfera } from './meteo.js';
import { condivisione, sigla } from './condividi.js';

import { ARRIVO, DISPONIBILE, profondita, passa, inPartenza, scopri, stato, riprendi, verso, IN_ANTICIPO, attesa, prepara, lascia, respiro, riscalda, controllaTele } from './passaggio.js';

const VERSION = 321;      // mostrata nel menu: fa capire se il telefono ha ancora quella vecchia


const udine = LUOGO === 'udine', luogo = LUOGHI[LUOGO];
const $ = id => document.getElementById(id);

async function start() {
  document.title = udine ? TITOLO : `${NOME} – ${luogo.titolo}`;
  // città in ordine alfabetico; la carta di tutto il Friuli, che non è una città, resta in fondo
  $('where-to').append(...[...$('where-to').options].sort((a, b) => (a.value === 'friuli') - (b.value === 'friuli') || alfabetico(a.text, b.text)));
  $('where-to').value = LUOGO;
  $('where-to').onchange = e => {
    const v = e.target.value;
    location.href = v === 'friuli' ? `friuli.html?da=${LUOGO}` : `index.html?luogo=${v}&mezzo=${$('vehicle').value || 'bici'}`;
  };
  $('btn-friuli').onclick = () => { location.href = `friuli.html?da=${LUOGO}&mezzo=${mezzo}`; };
  if (!udine) {
    $('intro').textContent = luogo.testo;
    $('tour').hidden = true;
    for (const p of document.querySelectorAll('.solo-udine')) p.hidden = true;
    for (const p of document.querySelectorAll('.solo-orto')) p.hidden = !RIQUADRI[LUOGO];
  }
  const [city, local, street] = await Promise.all([loadCity(`data/${LUOGO}.json`, LUOGO),
    udine ? loadPhotos('data/facciate.json') : [], udine ? loadPhotos('data/mapillary.json') : []]);
  // quelle del Bearzi sono scure e storte: lì disegna tutto js/bearzi.js
  const photos = [...local, ...street].filter(e => !/bearzi-/.test(e.file));
  showCredits(photos, $('photo-credits'));

  const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, stencil: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  riflessi(renderer);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(HORIZON, 330, 690);
  // oltre la foschia non si disegna niente: lì sotto il terreno non c'è più e
  // le case lontane resterebbero sospese contro il cielo
  THREE.ShaderChunk.fog_fragment = `
#if defined( USE_FOG ) && !defined( FOG_EXP2 )
  if ( vFogDepth > fogFar ) discard;
#endif
` + THREE.ShaderChunk.fog_fragment;
  const sky = makeSky();
  scene.add(sky);
  const hemi = new THREE.HemisphereLight('#d6e6ff', '#a8957a', 1.9);
  scene.add(hemi);
  // il sole segue il giocatore: le ombre sono calcolate solo nei suoi dintorni
  const sun = new THREE.DirectionalLight('#ffdfae', 3.4);
  const SUN = new THREE.Vector3(0.45, 0.62, 0.64).normalize();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 500 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);
  const camera = new THREE.PerspectiveCamera(68, 1, 0.08, 2600);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 84 : 68;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  await window.avvio?.passo('Carico i materiali…', 58);
  const textures = await makeTextures();
  textures.orto = loadOrto(LUOGO);
  $('version').textContent = `Versione ${VERSION} · foto dei materiali caricate: ${textures.loaded} su ${textures.total} · foto di facciate: ${photos.length}`;
  await window.avvio?.passo('Costruisco strade ed edifici…', 66);
  const world = new World(city, scene, textures, photos);
  await window.avvio?.passo('Preparo i mezzi…', 84);
  const bike = new Bike(city, scene);
  // auto, ciclisti e pedoni; si possono spegnere dal menu (o con ?traffico=no nel link)
  const traffico = new Traffico(city, scene, world.lines.barriere);
  const bottoneTraffico = $('traffic-btn');
  let conTraffico = new URLSearchParams(location.search).get('traffico') !== 'no';
  try { if (localStorage.getItem('traffico') === '0') conTraffico = false; } catch { /* navigazione privata */ }
  const mostraTraffico = () => {
    traffico.attiva(conTraffico);
    bottoneTraffico.textContent = conTraffico ? '🚗 Traffico e pedoni: sì' : '🚫 Traffico e pedoni: no';
    bottoneTraffico.setAttribute('aria-pressed', conTraffico);
  };
  bottoneTraffico.onclick = () => {
    conTraffico = !conTraffico;
    try { localStorage.setItem('traffico', conTraffico ? '1' : '0'); } catch { /* navigazione privata */ }
    mostraTraffico();
  };
  mostraTraffico();
  const cockpit = new Cockpit();

  // ---- i mezzi: nome, pulsanti del joypad [avanti, indietro, scatto]
  const MEZZI = {
    bici: { name: '🚲 Bici', ride: bike, pad: ['PEDALA', 'FRENO', 'SCATTO'] },
    piedi: { name: '🚶 A piedi', ride: new Walker(city, scene), pad: ['AVANTI', 'INDIETRO', 'CORRI'] },
    auto: { name: '🚗 Auto', ride: new Car(city, scene), pad: ['GAS', 'FRENO', 'SPRINT'] },
    aereo: { name: '✈️ Aereo', ride: new Plane(city, scene), pad: ['GAS', 'FRENA', 'TURBO'] },     // la leva è una cloche, i pulsanti la manetta
    elicottero: { name: '🚁 Elicottero', ride: new Helicopter(city, scene), pad: ['AVANTI', 'INDIETRO', 'TURBO'] },
    frecce: { name: APP ? '🛩️ Jet acrobatico' : '🛩️ Frecce Tricolori', ride: new Frecce(city, scene), pad: ['GAS', 'FRENA', 'TURBO'] },
    babbo: { name: '🎅 Babbo Natale', ride: new Babbo(city, scene), pad: ['GAS', 'FRENO', 'SPRINT'] },     // in Lambretta
    motostrada: { name: '🏍️ Moto', ride: new Moto(city, scene, 'motostrada'), pad: ['GAS', 'FRENO', 'SPRINT'] },
    motocross: { name: '🏁 Cross', ride: new Moto(city, scene, 'motocross'), pad: ['GAS', 'FRENO', 'SPRINT'] },
    navicella: { name: '🚀 Caccia Airone', ride: new Navicella(city, scene), pad: ['AVANTI', 'INDIETRO', 'TURBO'] },
    corvo: { name: '🛸 Caccia Corvo', ride: new Navicella(city, scene, 'corvo'), pad: ['AVANTI', 'INDIETRO', 'TURBO'] },
    deltaplano: { name: '🪁 Deltaplano', ride: new Libero(city, scene, 'deltaplano'), pad: ['DECOLLA', '', ''] },
    parapendio: { name: '🪂 Parapendio', ride: new Libero(city, scene, 'parapendio'), pad: ['DECOLLA', '', ''] },
    paracadute: { name: '🤸 Paracadute', ride: new Libero(city, scene, 'paracadute'), pad: ['APRI', '', ''] },
    corriera: { name: '🚌 Corriera', ride: new Corriera(city, scene), pad: ['GAS', 'FRENO', 'SPRINT'] },
    treno: { name: '🚆 Treno', ride: new Treno(city, scene), pad: ['GAS', 'FRENO', 'SPRINT'] },
  };
  if (!city.rails.length) delete MEZZI.treno;          // senza binari il treno non si propone
  // le barche solo dove c'è uno specchio d'acqua vero (vedi APPRODI)
  const barche = APPRODI[LUOGO] ? BARCHE : [];
  for (const [id, name, go] of [['motoscafo', '🚤 Motoscafo', 'GAS'], ['offshore', '🚤 Offshore', 'GAS'], ['vela', '⛵ Barca a vela', 'GAS'], ['acquascooter', '🌊 Moto d’acqua', 'GAS'], ['remi', '🚣 Barca a remi', 'REMA'], ['battello', '⛴️ Battello', 'GAS']])
    if (barche.length) MEZZI[id] = { name, ride: new Barca(city, scene, id), pad: [go, 'INDIETRO', id === 'remi' ? 'FORZA' : 'TURBO'] };
  for (const [id, m] of Object.entries(MEZZI)) if (!NON_IN_APP.includes(id)) $('vehicle').add(new Option(m.name, id));
  let mezzo = 'bici', ride = bike;
  // manubrio e cruscotti stanno in un gruppo a parte: guardandosi attorno restano fermi nel mezzo
  const abitacolo = new THREE.Group();
  abitacolo.add(MEZZI.auto.ride.cabin, MEZZI.aereo.ride.cabin, MEZZI.frecce.ride.cabin, MEZZI.babbo.ride.cabin, MEZZI.motostrada.ride.cabin, MEZZI.motocross.ride.cabin, MEZZI.navicella.ride.cabin, MEZZI.corvo.ride.cabin, MEZZI.corriera.ride.cabin, ...MEZZI.treno ? [MEZZI.treno.ride.cabin] : []);
  for (const id of ['deltaplano', 'parapendio', 'paracadute', ...barche]) abitacolo.add(MEZZI[id].ride.cabin);
  for (const [id, m] of Object.entries(MEZZI)) acrobazie(m.ride, id, city);
  camera.add(abitacolo);
  const occhi = sguardo(camera, abitacolo);
  scene.add(camera);
  const pin = segnalino(scene);
  abitacolo.add(cockpit.root);

  await window.avvio?.passo('Scelgo il punto di partenza…', 91);

  // ---- luoghi di partenza, appoggiati alla strada più vicina
  const places = luogo.luoghi.map(([name, lon, lat, facing]) => {
    const [x, z] = city.fromLonLat(lon, lat);
    if (facing !== undefined) return { name, x, z, heading: facing };
    // prima le strade vere, altrimenti vicoli e vialetti
    const r = city.nearestRoad(x, z, 90, r => [1, 2, 4].includes(r.type) && r.name > 0)
      || city.nearestRoad(x, z, 150, r => r.type !== 0 && r.type !== 6);
    if (!r) return { name, x, z, heading: 0 };
    // ci si gira dalla parte in cui la strada prosegue più a lungo
    const ahead = h => {
      let d = 0;
      while (d < 60 && city.onRoad(r.x + Math.sin(h) * (d + 3), r.z + Math.cos(h) * (d + 3))) d += 3;
      return d;
    };
    const heading = ahead(r.heading) >= ahead(r.heading + Math.PI) ? r.heading : r.heading + Math.PI;
    return { name, x: r.x, z: r.z, heading };
  });
  disegnaRampe(city, scene, udine ? RAMPE_UDINE : postiRampe(city, places, (x, z) => world.lines.busy(x, z)));
  // le stazioni stanno in fondo all'elenco dei luoghi: le propone solo il treno
  const stazioni = (STAZIONI[LUOGO] || []).map(([name, lon, lat]) => {
    const [x, z] = city.fromLonLat(lon, lat);
    return { name, x, z, heading: 0 };
  });
  const primaStazione = places.length;
  places.push(...stazioni);
  const approdi = (APPRODI[LUOGO] || []).map(([name, lon, lat]) => {
    const [x, z] = city.fromLonLat(lon, lat);
    return { name, x, z, heading: 0 };
  });
  const primoApprodo = places.length;
  places.push(...approdi);
  let elenco = null;
  function riempiPartenze() {
    const scelto = $('vehicle').value;
    const tipo = scelto === 'treno' && stazioni.length ? 'treno' : BARCHE.includes(scelto) && approdi.length ? 'barca' : '';
    if (tipo === elenco) return;
    elenco = tipo;
    const lista = tipo === 'treno' ? stazioni.map((p, i) => ({ nome: p.name, i: primaStazione + i }))
      : tipo === 'barca' ? approdi.map((p, i) => ({ nome: p.name, i: primoApprodo + i })) : partenze(LUOGO);
    $('place').replaceChildren(...[...lista].sort((a, b) => alfabetico(a.nome, b.nome)).map(p => new Option(p.nome, p.i)));
    $('place').value = lista[0].i;              // all'apertura resta scelta la solita
  }
  riempiPartenze();
  $('vehicle').addEventListener('change', riempiPartenze);

  const teleport = (x, z, heading) => {
    city.upper = false;
    ride.place(x, z, heading);
    camPos = null;
    world.update(x, z, 6);
  };

  // ---- comandi
  const comandi = joypad(() => ride), { touch, stick } = comandi;
  const keys = new Set();
  const down = (...codes) => codes.some(c => keys.has(c) || touch.has(c));
  addEventListener('keydown', e => {
    if (e.code.startsWith('Arrow') || e.code.startsWith('Page') || e.code === 'Space') e.preventDefault();
    keys.add(e.code);            // anche ripetuto: un tasto tenuto durante il passaggio vale ancora
    if (e.repeat) return;        // tenere premuto non ripete mappa, visuale o ritorno
    if (e.code === 'KeyM') toggleMap();
    if (e.code === 'KeyC') $('btn-cam').click();
    if (e.code === 'KeyR') respawn();
    if (e.code === 'KeyV') successivo();
    if (e.code === 'Escape') { $('bigmap').hidden = true; }
  });
  addEventListener('keyup', e => keys.delete(e.code));
  // i comandi tenuti premuti passano di là insieme a noi
  let tasti = [];
  window.consegne = {
    prendi: () => { const s = comandi.premuto(); return { ...s, keys: [...keys], attivo: s.attivo || keys.size > 0 }; },
    dai: s => {
      for (const k of tasti) if (!s.keys.includes(k)) keys.delete(k);
      for (const k of s.keys) keys.add(k);
      tasti = s.keys;
      comandi.eredita(s);
    },
  };
  addEventListener('blur', () => keys.clear());
  let viewMode = 0;
  const respawn = () => {
    if (ride.barca) return ride.place(ride.x, ride.z, ride.rotta(ride.heading));
    const r = city.nearestRoad(ride.x, ride.z, 600, r => r.type !== 0 && r.type !== 6);
    if (r) teleport(r.x, r.z, r.heading);
  };
  $('btn-cam').onclick = () => { viewMode = (viewMode + 1) % 3; camPos = null; };
  $('btn-road').onclick = respawn;
  // il fumo tricolore: pulsante a schermo o tasto F
  const smoke = () => {
    if (ride.spara) { ride.spara(); return; }
    if (!ride.acrobatic) return;
    ride.smoke = !ride.smoke;
    $('smoke').classList.toggle('active', ride.smoke);
  };
  $('smoke').addEventListener('pointerdown', e => { e.preventDefault(); smoke(); });
  addEventListener('keydown', e => { if (e.code === 'KeyF' && !e.repeat) smoke(); });

  // "Piano": andatura tranquilla per i mezzi veloci; resta com'è finché non la si tocca di nuovo
  const andatura = () => {
    for (const b of [$('slow'), $('btn-slow')]) b.setAttribute('aria-pressed', piano);
    $('btn-slow').textContent = piano ? '🐢 Piano: sì' : '🐢 Piano: no';
  };
  let piano = localStorage.getItem('piano') === '1';
  const rallenta = () => {
    if (!VELOCITA[mezzo]) return;
    piano = !piano;
    localStorage.setItem('piano', piano ? '1' : '0');
    andatura();
    toast(piano ? 'Piano: andatura tranquilla' : 'Velocità vere');
  };
  $('slow').addEventListener('pointerdown', e => { e.preventDefault(); rallenta(); });
  $('btn-slow').onclick = () => { rallenta(); $('btn-slow').blur(); };
  addEventListener('keydown', e => { if (e.code === 'KeyP' && !e.repeat && $('menu').hidden) rallenta(); });
  andatura();
  // cambiando mezzo si resta dove si è; chi torna a terra va sulla strada più vicina
  function choose(id, move = true) {
    const from = ride;
    mezzo = id;
    ride = MEZZI[id].ride;
    for (const m of Object.values(MEZZI)) m.ride.object.visible = m.ride === ride;
    const [go, back, fast] = MEZZI[id].pad;
    $('pedal').textContent = go; $('brake').textContent = back; $('sprint').textContent = fast;
    $('up').hidden = $('down').hidden = !ride.flies || !!ride.yoke;
    $('stick').classList.toggle('yoke', !!ride.yoke || !!ride.acro);
    for (const m of Object.values(MEZZI)) m.ride.lascia?.();
    $('smoke').hidden = !ride.acrobatic && !ride.spara;
    $('smoke').textContent = ride.spara ? 'RAGGI' : 'FUMO';
    $('hand').hidden = !ride.skids;
    $('sprint').hidden = !!ride.veleggia;
    $('jump').hidden = !ride.jumps;
    $('acro').hidden = !ride.acro;
    $('slow').hidden = $('btn-slow').hidden = !VELOCITA[id];
    // in volo a cloche l'interruttore prende il posto del vecchio PIANO da tenere premuto
    $('slow').classList.toggle('yoke', !!ride.yoke);
    $('brake').hidden = !!ride.yoke;
    for (const m of Object.values(MEZZI)) m.ride.slow = piano;
    comandi.mezzo(id, ride);
    $('btn-ride').textContent = MEZZI[id].name;
    $('vehicle').value = id;
    riempiPartenze();
    viewMode = ride.flies || ride.dietro ? 1 : 0;     // elicottero e Babbo Natale: visti da dietro
    camPos = null;
    if (!move || from === ride) return;
    const r = city.nearestRoad(from.x, from.z, from.barca ? 5000 : 600, r => r.type !== 0 && r.type !== 6);
    const near = !ride.flies && !ride.barca && r && (from.flies || from.barca || (from.walks || ride.drives) && !city.onRoad(from.x, from.z));
    if (near) teleport(r.x, r.z, r.heading); else teleport(from.x, from.z, from.heading);
    ride.distance = from.distance;
  }
  // il pulsante apre l'elenco; il tasto V passa al mezzo dopo
  const successivo = () => { const ids = Object.keys(MEZZI); cambia(ids[(ids.indexOf(mezzo) + 1) % ids.length]); };
  $('btn-ride').onclick = () => sceltaMezzo(MEZZI, mezzo, cambia);
  function cambia(id) {
    choose(id);
    if (matchMedia('(pointer: coarse)').matches) {               // sul telefono: niente tasti da nominare
      const nuovi = document.body.classList.contains('nuovi'), nome = MEZZI[mezzo].name;
      toast(ride.veleggia ? `${nome}: su si scende, giù si sale. Senza motore` : ride.yoke ? `${nome}: la levetta è una cloche, su si scende e giù si sale. La velocità si regola ${nuovi ? 'con la manetta a destra' : 'con E (più) e Q (meno)'}`
        : ride.flies ? `${nome}: ${nuovi ? 'levetta avanti sali, indietro scendi; la velocità con la manetta a destra' : 'SU e GIÙ per salire e scendere'}` : nome, 4000);
    } else toast(ride.veleggia ? `${MEZZI[mezzo].name}: su si scende, giù si sale. Senza motore` : ride.spara ? `${MEZZI[mezzo].name}: la leva è una cloche, su si scende e giù si sale. RAGGI (tasto F) spara` : ride.acrobatic ? 'Frecce: cloche di lato per il rollio, giù per salire e fare il giro della morte. FUMO (tasto F) accende il tricolore' : ride.yoke ? 'Aereo: la leva è una cloche, su si scende e giù si sale. E accelera e Q rallenta, il tasto P dà l’andatura tranquilla' : ride.flies ? `${MEZZI[mezzo].name}: SU e GIÙ (tasti Spazio/E e Q) per salire e scendere` : MEZZI[mezzo].name, 4000);
  }
  $('btn-menu').onclick = () => { $('menu').hidden = false; playing = false; };

  // ---- mappe 2D: l'immagine di tutta la città è disegnata una volta sola
  const T = city.terrain;
  const MW = (T.nx - 1) * T.cell, MH = (T.nz - 1) * T.cell, SCALE = Math.min(0.35, (matchMedia('(pointer: coarse)').matches ? 2400 : 3600) / Math.max(MW, MH));   // iPhone non regge immagini enormi
  const base = document.createElement('canvas');
  base.width = MW * SCALE; base.height = MH * SCALE;
  {
    const g = base.getContext('2d');
    g.fillStyle = '#e9e6dc'; g.fillRect(0, 0, base.width, base.height);
    g.setTransform(SCALE, 0, 0, SCALE, -T.x0 * SCALE, -T.z0 * SCALE);
    const trace = (p, close) => {
      g.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
      if (close) g.closePath();
    };
    const fill = (rings, color) => { g.fillStyle = color; g.beginPath(); for (const r of rings) trace(r, true); g.fill('evenodd'); };
    for (const a of city.areas) if (a.kind !== 'field' && a.kind !== 'paved') fill(a.rings, a.kind === 'water' ? '#8fbcd8' : a.kind === 'sand' ? '#efe2bd' : '#bfd8a8');
    for (const b of city.buildings) if (!b.skip) fill([b.rings[0]], '#c9bba9');
    g.lineCap = g.lineJoin = 'round';
    const line = (p, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); trace(p); g.stroke(); };
    for (const w of city.waterways) line(w.pts, w.w, '#8fbcd8');
    for (const r of city.roads) if (r.type < 5) line(r.pts, r.type < 2 ? 14 : 7, r.type < 2 ? '#e0a44c' : '#ffffff');
    for (const r of city.rails) line(r.pts, 4, '#777');
    for (const r of city.boundary) { g.setLineDash([40, 25]); line(r, 12, '#b0407a'); g.setLineDash([]); }
  }
  controllaTele(base);
  // fuori dalla città anche la mappa mostra la carta del Friuli, appena è arrivata
  function mappaFuori(d) {
    const g = base.getContext('2d');
    g.setTransform(SCALE, 0, 0, SCALE, -T.x0 * SCALE, -T.z0 * SCALE);
    d.disegna(g, 12);
    g.setTransform(1, 0, 0, 1, 0, 0);
    drawMini();
  }
  // città di confine: linea, cartelli e avviso al passaggio
  let confine = null, inItalia = null;
  if (luogo.confine) confineCitta(city, scene, luogo).then(c => {
    if (!(confine = c)) return;
    const g = base.getContext('2d');
    g.setTransform(SCALE, 0, 0, SCALE, -T.x0 * SCALE, -T.z0 * SCALE);
    tratteggia(g, c.linea, 16);
    g.setTransform(1, 0, 0, 1, 0, 0);
  });
  const toMap = (x, z) => [(x - T.x0) * SCALE, (z - T.z0) * SCALE];

  function marker(g, x, y, angle, size) {
    g.save(); g.translate(x, y); g.rotate(angle);
    g.fillStyle = '#c8102e'; g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -size); g.lineTo(size * 0.7, size * 0.8); g.lineTo(0, size * 0.4); g.lineTo(-size * 0.7, size * 0.8); g.closePath();
    g.stroke(); g.fill(); g.restore();
  }

  const mini = $('minimap').getContext('2d');
  function drawMini() {
    const size = mini.canvas.width, zoom = (ride.flies ? 1.4 : 2.1) * 0.35 / SCALE;      // nord in alto
    const [px, py] = toMap(ride.x, ride.z);
    mini.fillStyle = '#e9e6dc'; mini.fillRect(0, 0, size, size);
    mini.save();
    mini.translate(size / 2, size / 2); mini.scale(zoom, zoom); mini.translate(-px, -py);
    mini.drawImage(base, 0, 0);
    mini.restore();
    const target = tour.target();
    if (target) {
      let [tx, ty] = toMap(target.x, target.z);
      tx = (tx - px) * zoom; ty = (ty - py) * zoom;
      const k = Math.min(1, (size / 2 - 10) / (Math.hypot(tx, ty) || 1));
      mini.fillStyle = '#ff8a00';
      mini.beginPath(); mini.arc(size / 2 + tx * k, size / 2 + ty * k, 8, 0, 7); mini.fill();
    }
    marker(mini, size / 2, size / 2, Math.PI - ride.heading, 10);
  }

  const big = $('bigcanvas');
  function toggleMap() {
    $('bigmap').hidden = !$('bigmap').hidden;
    if ($('bigmap').hidden) return;
    big.width = base.width; big.height = base.height;
    const g = big.getContext('2d');
    g.drawImage(base, 0, 0);
    g.font = 'bold 22px system-ui'; g.lineWidth = 5; g.strokeStyle = '#fff'; g.fillStyle = '#222';
    for (const p of places) {
      if (!['Piazza Libertà', 'Stazione ferroviaria', 'Parco del Cormor', 'Porta Villalta'].includes(p.name)) continue;
      const [x, y] = toMap(p.x, p.z);
      g.strokeText(p.name, x + 8, y); g.fillText(p.name, x + 8, y);
    }
    marker(g, ...toMap(ride.x, ride.z), Math.PI - ride.heading, 22);
    const [cx, cy] = toMap(ride.x, ride.z), box = $('bigscroll');
    box.scrollLeft = cx - box.clientWidth / 2;
    box.scrollTop = cy - box.clientHeight / 2;
  }
  $('minimap').onclick = toggleMap;
  $('closemap').onclick = toggleMap;
  big.onclick = e => {
    if (tour.active) return;      // durante il giro a tempo non ci si teletrasporta
    const r = big.getBoundingClientRect();
    const x = (e.clientX - r.left) * big.width / r.width / SCALE + T.x0;
    const z = (e.clientY - r.top) * big.height / r.height / SCALE + T.z0;
    const q = ride.barca ? { x, z, heading: ride.heading } : city.nearestRoad(x, z, 250, r => r.type !== 0);
    if (!q) return;
    teleport(q.x, q.z, q.heading);
    toggleMap();
  };

  // ---- giro dei monumenti a tempo
  const tour = creaGiro({ scena: scene, mezzo: () => mezzo, avviso: (testo, ms) => toast(testo, ms) });

  let toastTimer;
  function toast(text, ms = 2500) {
    $('toast').textContent = text;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, ms);
  }

  // cielo vero: ora e meteo del posto
  const cielo = atmosfera({ scene, sky, hemi, sun, dir: SUN, luogo: LUOGO, faro: true, avviso: text => toast(text) });

  // fuori Udine, oltre le case si vedono le montagne e il mare veri
  let monti = null;
  // (sui monti lontani il confine si vede di scorcio: sottile e leggero)
  const sfondo = loadRegione({ tratto: 0.3, alfa: 0.5 }).then(R => {
    const d = dintorni(R, city);
    world.circonda(d);
    const paesi = d.case();
    if (paesi) scene.add(paesi);
    mappaFuori(d);
    // la carta intera qui non serve più (dintorni ne ha copiato il suo pezzo): per i monti
    // lontani ne basta metà, a Udine niente. Sono 65 MB di tele in meno
    const intera = R.map.image;
    if (!udine && intera.width > 2048) {
      const meta = Object.assign(document.createElement('canvas'), { width: intera.width >> 1, height: intera.height >> 1 });
      meta.getContext('2d').drawImage(intera, 0, 0, meta.width, meta.height);
      R.map.dispose();
      R.map.image = meta;
      R.map.needsUpdate = true;
    }
    if (intera instanceof HTMLCanvasElement) intera.width = intera.height = 0;
    if (udine) return;
    monti = orizzonte(R, city, sky);
    cielo.aggiungi(monti.scene, monti.hemi, monti.sun);
  }).catch(e => console.warn(e));

  // ---- ciclo di gioco
  let playing = false, camPos = null, last = performance.now(), hudTime = 0;
  const camTarget = new THREE.Vector3();

  let prima = null;
  // durante un’acrobazia, chi guarda dal posto di guida passa dietro per vederla
  function placeCamera(dt) {
    const vista = viewMode;
    if (vista === 0 && ride.esterna) viewMode = 1;
    inquadra(dt);
    viewMode = vista;
  }

  function inquadra(dt) {
    // in volo la telecamera si sposta insieme al mezzo, sennò a velocità vera resterebbe indietro
    if (camPos && prima && ride.flies) { camPos.x += ride.x - prima[0]; camPos.y += ride.y - prima[1]; camPos.z += ride.z - prima[2]; }
    prima = [ride.x, ride.y, ride.z];
    const y = ride.y;
    const facing = ride.heading - (viewMode ? (ride.drift || 0) * 0.6 : 0);
    const fx = Math.sin(facing), fz = Math.cos(facing);
    ride.model.root.visible = viewMode > 0;
    pin(viewMode === 2, ride.x, y, ride.z);      // dall'alto il mezzo resta in scala vera: lo indica il segnalino
    cockpit.root.visible = viewMode === 0 && ride === bike;
    MEZZI.auto.ride.cabin.visible = viewMode === 0 && ride === MEZZI.auto.ride;
    MEZZI.aereo.ride.cabin.visible = viewMode === 0 && ride === MEZZI.aereo.ride;
    MEZZI.frecce.ride.cabin.visible = viewMode === 0 && ride === MEZZI.frecce.ride;
    MEZZI.babbo.ride.cabin.visible = viewMode === 0 && ride === MEZZI.babbo.ride;
    for (const id of ['motostrada', 'motocross', 'navicella', 'corvo', 'deltaplano', 'parapendio', 'paracadute', 'corriera', 'treno', ...barche]) if (MEZZI[id]) MEZZI[id].ride.cabin.visible = viewMode === 0 && ride === MEZZI[id].ride;
    if (ride.aim?.(camera, viewMode, dt)) { camPos = null; return; }
    if (viewMode === 2) {
      // dall'alto, per vedere tetti, strade e cortili
      // a terra più da vicino e più a picco, così i palazzi coprono meno la strada
      const back = ride.flies ? 85 : 38, up = ride.flies ? 105 : 68;
      const want = new THREE.Vector3(ride.x - fx * back, y + up, ride.z - fz * back);
      if (!camPos) camPos = want.clone();
      camPos.lerp(want, 1 - Math.exp(-dt * 3));
      camera.position.copy(camPos);
      camera.lookAt(ride.x + fx * (ride.flies ? 15 : 8), y, ride.z + fz * (ride.flies ? 15 : 8));
      return;
    }
    if (viewMode === 0) {
      camera.position.set(ride.x + fx * (ride.muso || 0), y + ride.eye, ride.z + fz * (ride.muso || 0));
      // in volo si guarda un po' in basso, a terra segue la pendenza
      const ahead = ride.yoke ? y - 1.2 + 12 * ride.vy / Math.max(20, ride.speed) : ride.flies ? y - 1.6 : y + Math.max(-2, Math.min(2, city.height(ride.x + fx * 12, ride.z + fz * 12) - city.height(ride.x, ride.z)));
      camera.lookAt(ride.x + fx * (12 + (ride.muso || 0)), ahead + 0.45 + (camera.aspect < 1 ? 0 : 0.25), ride.z + fz * (12 + (ride.muso || 0)));
      // in barca (e in auto con l'assetto) l'orizzonte sale, scende e rolla
      if (ride.barca || ride.assetto || ride.dondola) camera.rotateX(-ride.becco * 0.5), camera.rotateZ(-ride.rollio * 0.5);
      camera.rotateZ(-ride.lean * 0.35);
      camPos = null;
      return;
    }
    // se un muro si mette in mezzo, la telecamera si avvicina
    const full = ride.chase.dist;
    let dist = full;
    const bx = -fx * full, bz = -fz * full;
    for (const w of ride.flies || ride.lontana ? [] : city.walls.near(ride.x + bx / 2, ride.z + bz / 2, full / 2 + 1)) {
      const [ax, az, cx, cz] = w;
      const den = bx * (cz - az) - bz * (cx - ax);
      if (w.step || Math.abs(den) < 1e-6) continue;
      const t = ((ax - ride.x) * (cz - az) - (az - ride.z) * (cx - ax)) / den;
      const u = ((ax - ride.x) * bz - (az - ride.z) * bx) / den;
      // a piedi la telecamera resta sempre di qua dal muro, anche vicinissima: sennò si vede solo pietra
      if (t > 0 && t < 1 && u >= 0 && u <= 1) dist = Math.min(dist, Math.max(ride.walks ? 0.35 : 1.6, t * full - (ride.walks ? 0.25 : 0.4)));
    }
    const x = ride.x - fx * dist, z = ride.z - fz * dist;
    const floor = ride.flies ? ride.surface(x, z) - ride.chase.height + 1 : (ride.barca ? city.sottoPontili ?? city.height : city.height)(x, z);
    const want = new THREE.Vector3(x, Math.max(y, floor) + ride.chase.height + (full - dist) * (ride.walks ? 0.05 : 0.35), z);
    if (!camPos) camPos = want.clone();
    camPos.lerp(want, 1 - Math.exp(-dt * 6));
    // l'inseguimento morbido non deve lasciarla indietro, oltre il muro
    const lontana = Math.hypot(camPos.x - ride.x, camPos.z - ride.z);
    if (ride.walks && dist < full && lontana > dist) {
      camPos.x = ride.x + (camPos.x - ride.x) * dist / lontana;
      camPos.z = ride.z + (camPos.z - ride.z) * dist / lontana;
    }
    camera.position.copy(camPos);
    // da molto vicino si guarda la persona, non quattro metri più avanti
    const avanti = ride.walks ? 1.2 + 2.8 * Math.min(1, Math.max(0, dist - 0.6) / 2) : 4;
    camTarget.set(ride.x + fx * avanti, y + 1.2, ride.z + fz * avanti);
    camera.lookAt(camTarget);
  }

  // ---- usciti dai limiti della città si torna sulla carta, nello stesso punto
  const lonLat = (x, z) => [city.origin[0] + x / (111320 * Math.cos(city.origin[1] * Math.PI / 180)), city.origin[1] - z / 111132];
  let fondo = null, controllo = 0;
  function uscita(dt) {
    if (!city.aperta || (controllo += dt) < 0.2) return;
    controllo = 0;
    const [lon, lat] = lonLat(ride.x, ride.z), d = profondita(LUOGO, lon, lat), prima = fondo;
    fondo = d;
    if (prima === null) return;
    // di norma si esce andando verso fuori; ben oltre il bordo si esce comunque
    const bordo = Math.min(ride.x - T.x0, T.x0 + MW - ride.x, ride.z - T.z0, T.z0 + MH - ride.z);
    const fuori = d < -80 || d < prima && (ride.flies ? d < -20 || bordo < 100 : d < 60 || d < 150 && !city.onRoad(ride.x, ride.z));
    const qui = () => ({ ...stato(ride, mezzo, lon, lat, ride.y - city.height(ride.x, ride.z)), vista: viewMode, turbo: ARRIVO?.turbo });
    if (fuori) return void passa('friuli', qui());
    // verso il bordo la carta si prepara per tempo; tornando dentro si lascia perdere
    const margine = 600 + Math.abs(ride.speed) * 20;
    if (d < margine && d < prima - 0.3) prepara('friuli', qui());
    else if (d > margine + 200 || d > 100 && d > prima + 0.3) lascia();
  }

  let fotoDa = -1e9;                            // ogni mezzo secondo: quali ortofoto servono
  function frame(now) {
    if (textures.orto && now - fotoDa > 500) { fotoDa = now; textures.orto.update(ride.x, ride.z); }
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));      // il primo fotogramma può avere un orario precedente
    last = now;
    city.aperta = DISPONIBILE && !tour.active;
    if (playing && $('bigmap').hidden && !inPartenza()) {
      const steer = Math.max(-1, Math.min(1, (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0) + stick.steer));
      // in aereo W/S e frecce muovono la cloche; la manetta è sui pulsanti, o E e Q
      const key = (...codes) => codes.some(c => keys.has(c));
      ride.slow = piano;
      ride.update(dt, comandi.completa(ride.yoke ? {
        steer, slow: piano,
        pitch: Math.max(-1, Math.min(1, (key('KeyS', 'ArrowDown') ? 1 : 0) - (key('KeyW', 'ArrowUp') ? 1 : 0) + stick.pull)),
        trick: down('KeyK'),
        pedal: touch.has('KeyW') || key('KeyE', 'Space', 'PageUp') || down('ShiftLeft', 'ShiftRight'),      // TURBO basta da solo
        brake: touch.has('KeyS') || key('KeyQ', 'PageDown'),
        sprint: down('ShiftLeft', 'ShiftRight'),
      } : {
        steer, slow: piano,
        // TURBO da solo porta avanti; in elicottero non mentre si sale, si scende o si va indietro
        pedal: down('KeyW', 'ArrowUp') || (ride.flies
          ? down('ShiftLeft', 'ShiftRight') && !down('Space', 'KeyE', 'PageUp', 'KeyQ', 'PageDown', 'KeyS', 'ArrowDown')
          : touch.has('ShiftLeft')),
        brake: down('KeyS', 'ArrowDown') || !ride.flies && !ride.skids && down('Space'),
        hand: !!ride.skids && down('Space'),
        jump: down('KeyJ'),
        trick: down('KeyK'), tira: stick.pull, su: key('KeyW', 'ArrowUp'), giu: down('KeyS', 'ArrowDown'),
        up: down('Space', 'KeyE', 'PageUp'),
        down: down('KeyQ', 'PageDown'),
        sprint: down('ShiftLeft', 'ShiftRight'),
      }, ride));
      const urto = traffico.update(dt, ride, mezzo, camera);
      if (urto) toast(urto, 1500);
      tour.update(dt, ride);
      if (ride.message) { toast(ride.message, 2500); ride.message = null; }
      uscita(dt);
    }
    city.track(ride);
    const veloce = ride.flies && ride.speed > 90, avanti = veloce ? ride.speed * 1.5 : 0;
    world.update(ride.x + Math.sin(ride.heading) * avanti, ride.z + Math.cos(ride.heading) * avanti, 1, veloce);
    // dal colle o dalla visuale alta si guarda lontano: meno foschia e città semplificata all'orizzonte
    const lift = ride.flies ? (ride.y - city.height(ride.x, ride.z) - 4) / 25 : 0;
    const high = viewMode === 2 ? 1 : Math.max(0, Math.min(1, Math.max(lift, (city.height(ride.x, ride.z) - 10) / 12)));
    cielo.foschia(scene.fog, (udine ? 330 : 420) + 350 * high, (udine ? 690 : 900) + 1310 * high);
    world.far(ride.x, ride.z, high > 0);
    placeCamera(dt);
    if (viewMode === 0 && ride.yoke) camera.rotateX(-Cabina.chino(innerWidth, innerHeight));
    occhi.applica(dt, ride, viewMode === 0 && !ride.esterna, ride.flies ? null : city.walls, (x, z) => city.height(x, z));
    if (ride.yoke && ride.cabin.visible) {
      const suolo = ride.y - city.height(ride.x, ride.z);
      ride.cabin.aggiorna(dt, camera, innerWidth, innerHeight, letture(ride, city.altitude(ride.x, ride.z) + suolo, suolo));
    }
    cockpit.update(ride.steer, Math.round(Math.abs(ride.speed) * 3.6), Math.sin(ride.distance * 2.4) * 0.003, camera.aspect);
    cielo.muovi(dt, ride, camera, city.height(ride.x, ride.z));
    luceRiflessi(hemi.intensity / 1.9);
    sky.position.copy(camera.position);
    monti?.sun.position.copy(SUN);
    const foot = ride.flies ? city.height(ride.x, ride.z) : ride.y;
    sun.position.set(ride.x, foot, ride.z).addScaledVector(SUN, 250);
    sun.target.position.set(ride.x, foot, ride.z);
    if (ride.scossa) camera.rotateZ((Math.random() - 0.5) * 0.06 * ride.scossa), camera.rotateX((Math.random() - 0.5) * 0.05 * ride.scossa);   // lo scossone di un urto
    if (!monti?.render(renderer, camera)) renderer.render(scene, camera);
    if ((hudTime += dt) > 0.1) {
      hudTime = 0;
      // vicino a una foto di Mapillary si vedono il logo e il link all'originale
      const shot = street.find(e => Math.hypot((e.p[0] + e.q[0]) / 2 - ride.x, (e.p[1] + e.q[1]) / 2 - ride.z) < (viewMode === 2 ? 300 : 120));
      $('mapillary').hidden = !shot;
      if (shot && $('mapillary').href !== shot.fonte) $('mapillary').href = shot.fonte;
      $('speed').textContent = Math.round(Math.abs(ride.speed) * 3.6);
      $('km').textContent = (ride.distance / 1000).toFixed(2);
      $('alt').textContent = Math.round(city.altitude(ride.x, ride.z) + (ride.flies ? ride.y - city.height(ride.x, ride.z) : 0));
      if (ride.blocked) toast('Edificio davanti: sali per superarlo', 1500);
      else if (ride.warn) toast(ride.warn, 1500);
      const r = city.nearestRoad(ride.x, ride.z, 15, r => r.name > 0);
      $('street').textContent = r ? city.names[r.road.name] : '';
      const cross = r && city.nearestRoad(ride.x, ride.z, 120, o => o.name > 0 && o.name !== r.road.name && o.type <= 4);
      $('cross').textContent = cross ? `vicino a ${city.names[cross.road.name]}` : '';
      drawMini();
      if (confine) {
        const qui = confine.inItalia(ride.x, ride.z);
        if (inItalia !== null && qui !== inItalia && confine.vicino(ride.x, ride.z, 60))
          toast(qui ? 'Sei in Italia' : confine.avviso, 3000);
        inItalia = qui;
      }
    }
    requestAnimationFrame(frame);
  }

  const go = withTour => {
    const p = places[withTour ? 0 : +$('place').value];
    tour.stop();
    choose($('vehicle').value, false);
    teleport(p.x, p.z, p.heading);
    if (withTour) tour.begin(TAPPE.map(i => places[i]), (x, z) => city.height(x, z));
    $('menu').hidden = true;
    playing = true;
    document.activeElement?.blur();
  };
  $('free').onclick = () => go(false);
  $('tour').onclick = () => go(true);

  // chi apre un link condiviso trova già scelti mezzo e partenza, e li vede dietro il menu;
  // chi arriva dalla carta del Friuli (vai=1) parte subito, con lo stesso mezzo
  const query = new URLSearchParams(location.search);
  if (Object.hasOwn(MEZZI, query.get('mezzo'))) $('vehicle').value = query.get('mezzo');
  riempiPartenze();
  const da = places.findIndex(p => sigla(p.name) === query.get('da'));
  if (da >= 0 && [...$('place').options].some(o => +o.value === da)) $('place').value = da;
  choose($('vehicle').value, false);
  const start0 = places[+$('place').value];
  teleport(start0.x, start0.z, start0.heading);
  condivisione($('share'), [$('vehicle'), $('place')], () => {
    const p = places[+$('place').value];
    return { params: { luogo: LUOGO, mezzo: $('vehicle').value, da: sigla(p.name) }, mezzo: $('vehicle').value, dove: `${p.name}, ${luogo.nome}` };
  });
  $('loading').hidden = true;
  $('start').hidden = false;
  if (udine) $('record').textContent = tour.record();
  if (query.has('vai')) go(false);
  if (IN_ANTICIPO) {
    // si costruisce e si disegna già una volta il posto d'arrivo, poi si aspetta lo scambio
    const [x, z] = city.fromLonLat(ARRIVO.lon, ARRIVO.lat), h = ARRIVO.heading;
    choose(ARRIVO.mezzo, false);
    teleport(x, z, h);
    await sfondo;
    textures.orto?.update(x, z);
    for (let i = 0; i < 20; i++) { world.update(x, z, 2); await respiro(); }
    camera.position.set(x - Math.sin(h) * 12, city.height(x, z) + 6 + (ARRIVO.agl || 0), z - Math.cos(h) * 12);
    camera.lookAt(x, city.height(x, z) + (ARRIVO.agl || 0), z);
    await riscalda(renderer, scene, camera);
    await attesa();
  }
  // arrivando dalla carta si riparte dallo stesso punto, a terra sulla strada più vicina
  if (ARRIVO) {
    let [x, z] = city.fromLonLat(ARRIVO.lon, ARRIVO.lat), heading = ARRIVO.heading;
    choose(ARRIVO.mezzo, false);
    if (!ride.flies) {
      const r = city.nearestRoad(x, z, 150, r => r.type !== 0 && r.type !== 6);
      if (r) { x = r.x; z = r.z; heading = verso(r.heading, heading); }
    }
    // scelto un punto di partenza dalla carta: si va lì, da fermi
    const scelto = places.find(p => sigla(p.name) === ARRIVO.punto);
    if (scelto) {
      teleport(scelto.x, scelto.z, scelto.heading);
      ride.distance = ARRIVO.distance;
    } else {
      teleport(x, z, heading);
      riprendi(ride, ARRIVO, city.height(x, z));
      viewMode = ARRIVO.vista ?? viewMode;
    }
    $('menu').hidden = true;
    playing = true;
    toast(`Sei entrato a ${luogo.nome}`);
    scopri();
  }
  requestAnimationFrame(frame);
  window.avvio?.fine();
  window.gioco = { traffico, city, bike, choose, get ride() { return ride; }, world, teleport, places, renderer, scene, camera, view: v => { viewMode = typeof v === 'number' ? v : v ? 0 : 1; camPos = null; } };   // utile per le prove
}

start().catch(e => {
  console.error(e);
  document.documentElement.classList.remove('arrivo');
  $('loading').textContent = `Errore: ${e.message}`;
  window.avvio?.errore(e.message);
});
