// La base nuova (prova-osm.html) con la luce e gli effetti del gioco: cielo, sole e meteo veri
// (js/meteo.js), cielo fotografico e aria (js/aria.js), grafica realistica (js/grafica.js), ombre
// del sole (js/ombre.js), riprese da film e suoni (js/film.js, js/suoni.js). Qui ci sono solo gli
// agganci. Le voci di «✨ Effetti» li spengono uno per uno; con ?effetti=no torna la prova di prima.
import * as THREE from '../vendor/three.module.min.js';
import { makeSky } from './sky.js';
import { atmosfera, gancio, oggi, sole as dovelSole, luci } from './meteo.js';
import * as aria from './aria.js';
import * as grafica from './grafica.js';
import { creaOmbre } from './ombre.js';
import { creaFilm } from './film.js';
import { creaSuoni } from './suoni.js';
import { LUOGHI } from './luogo.js';

const $ = id => document.getElementById(id);
const TOCCO = matchMedia('(pointer: coarse)').matches;
const VOCI = [
  ['hdr', 'Cielo fotografico'], ['volume', 'Foschia e aria'], ['precipita', 'Pioggia e neve'], ['lampi', 'Lampi e fulmini'],
  ['raggi', 'Raggi di sole'], ['alone', 'Alone sulle luci'], ['colore', 'Colore da film'], ['grana', 'Grana della pellicola'],
  ['rilievo', 'Rilievo di strade e muri'], ['luci', 'Luce dei lampioni'], ['riflessi', 'Riflessi sul bagnato (PC)'],
];
const MODI = { vero: '🌤️ Cielo vero', blu: '🌆 Ora blu', giorno: '☀️ Giorno sereno' };
const leggi = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const salva = (k, v) => { try { localStorage.setItem(k, v); } catch { /* navigazione privata */ } };

// la prima ora del pomeriggio (o del mattino) in cui il sole arriva a quei gradi, oggi
function oraCol(gradi) {
  const { lat, lon } = LUOGHI.udine, d = new Date();
  for (let m = 12 * 60; m < 24 * 60; m += 4) {
    d.setHours(0, m, 0, 0);
    if (dovelSole(d, lat, lon).alt * 180 / Math.PI <= gradi) break;
  }
  return d;
}
function fissa(modo) {
  const sereno = { nuvole: 0.12, coperto: 0.05, vento: 3, da: 60 };
  if (modo === 'blu') return { ora: oraCol(-3), tempo: sereno };
  if (modo === 'giorno') { const d = new Date(); d.setHours(11, 0, 0, 0); return { ora: d, tempo: sereno }; }
  return null;
}

// il suolo dipinto della prova non ha la maschera del gioco: asfalto e lastre si riconoscono dal colore
function suoloPerGrafica(material) {
  const prima = material.onBeforeCompile;
  material.onBeforeCompile = (s, r) => {
    prima.call(material, s, r);
    s.vertexShader = 'varying vec2 vGround;\nvarying float vQuota;\n' + s.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vGround = transformed.xz; vQuota = transformed.y;');
    s.fragmentShader = 'varying vec2 vGround;\nvarying float vQuota;\n' + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec3 t = diffuseColor.rgb;
        float scuro = 1.0 - step(0.16, dot(t, vec3(0.33))), verde = step(t.r * 1.12, t.g);
        float asfalto = scuro * step(t.r * 0.98, t.b) * (1.0 - verde);
        gM = vec3(asfalto, 0.0, (1.0 - asfalto) * (1.0 - verde) * step(t.b, t.r));
      }`);
  };
  material.customProgramCacheKey = () => 'prova-suolo';
}

// l'alone caldo attorno a ogni lampione acceso
function aloni(posti) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), s = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  s.addColorStop(0, '#fff3d4');
  s.addColorStop(0.25, '#ffc46a88');
  s.addColorStop(1, '#ffa03c00');
  g.fillStyle = s;
  g.fillRect(0, 0, 64, 64);
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(posti.flatMap(p => p.slice(0, 3)), 3));
  const o = new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 2.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  o.renderOrder = 1001;                         // dopo il velo della notte: restano accesi
  return o;
}

// La città arriva a pezzi: pezzi() dà quelli montati; nuovo(t) e cambiati() avvisano quando cambiano
export function effetti({ renderer, scene, camera, emi, sole, volta, acceso, intonaco, comuni, vetroLampione, disegnati, city, pezzi }) {
  if (!globalThis.XPLORE_GRAFICA) return null;
  let posti = [], daRifare = true, notte = 0;

  // i materiali, prima del primo disegno
  grafica.prepara(renderer, scene, emi, sole);
  const muri = new Set([intonaco, ...comuni]);
  scene.traverse(o => {
    if (o.isMesh && !o.isInstancedMesh && o.material?.isMeshLambertMaterial && !o.material.userData.suolo && o.matrixWorld.equals(new THREE.Matrix4())) muri.add(o.material);
  });
  for (const m of muri) grafica.muro(m, { rilievo: 0 });

  // il cielo del gioco al posto della volta della prova
  const sky = makeSky();
  scene.add(sky);
  volta.visible = false;
  scene.fog = new THREE.Fog('#cfdfea', 500, 2600);
  aria.prepara(renderer, scene, sky);
  grafica.specchia(sky);

  const alone = aloni([]);
  scene.add(alone);
  function rifaiLuci() {
    daRifare = false;
    posti = pezzi().flatMap(t => t.lampioni ?? []).map(([x, z]) => [x, city.height(x, z) + 4.55, z, 1]);
    alone.geometry.dispose();
    alone.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(posti.flatMap(p => p.slice(0, 3)), 3));
  }
  luci.finestre.push(...(disegnati?.finestre ?? []));
  const spento = new THREE.Color('#d9d6cc'), caldo = new THREE.Color('#ffcb7a');
  const conAria = gancio.applica;
  gancio.applica = d => {
    conAria?.(d);
    // più stacco fra sole e ombra di quello del gioco, sennò le ombre non si vedono
    emi.intensity *= THREE.MathUtils.lerp(0.78, 1, Math.max(d.notte, d.grigio));
    sole.intensity *= THREE.MathUtils.lerp(1.2, 1, Math.max(d.notte, d.grigio));
    const buio = Math.max(d.notte, d.grigio * (d.w.pioggia || 0) * 0.3);
    acceso.value = buio;
    notte = d.notte;
    for (const t of pezzi()) t.terra.emissiveIntensity = notte * 2.4;
    vetroLampione.color.copy(spento).lerp(caldo, buio);
    alone.visible = d.notte > 0.05;
    alone.material.opacity = d.notte;
  };

  let modo = leggi('prova-osm-cielo', 'vero');
  if (!MODI[modo]) modo = 'vero';
  gancio.sempreVero = true;
  gancio.fisso = fissa(modo);
  sole.intensity = 2.1;
  const etichetta = $('etichetta');
  etichetta.insertAdjacentHTML('afterend', '<button type="button" id="sky-chip" class="cielo"></button>');
  const cielo = atmosfera({ scene, sky, hemi: emi, sun: sole, dir: sole.position, luogo: 'udine', chiaroNotte: 1.3 });
  const tasto = $('btn-luce');
  tasto.textContent = MODI[modo];
  tasto.onclick = () => metti(Object.keys(MODI)[(Object.keys(MODI).indexOf(modo) + 1) % 3]);
  function metti(nuovo) {
    modo = nuovo;
    salva('prova-osm-cielo', modo);
    gancio.fisso = fissa(modo);
    tasto.textContent = MODI[modo];
    gancio.rifai?.();
  }

  // il pannello: le voci degli effetti (la pagina si ricarica), più ombre, film e suoni
  const apri = document.createElement('button'), pannello = document.createElement('div');
  apri.type = 'button';
  apri.textContent = '✨ Effetti';
  pannello.id = 'effetti';
  pannello.className = 'panel';
  pannello.hidden = true;
  const spenti = new Set((globalThis.XPLORE_SENZA || '').split(',').filter(Boolean));
  for (const [id, nome] of VOCI) {
    const riga = document.createElement('label'), c = document.createElement('input');
    c.type = 'checkbox';
    c.checked = !spenti.has(id);
    c.onchange = () => {
      if (c.checked) spenti.delete(id); else spenti.add(id);
      salva('prova-osm-senza', [...spenti].join(','));
      location.reload();
    };
    riga.append(c, ` ${nome}`);
    pannello.append(riga);
  }
  document.body.append(pannello);
  apri.onclick = () => { pannello.hidden = !pannello.hidden; };
  // ombre, film e suoni mettono il loro pulsante davanti a #share: per loro sta nel pannello
  const gioco = $('share'), posto = document.createElement('span');
  gioco.id = 'torna';
  gioco.before(apri);
  posto.id = 'share';
  pannello.append(posto);
  const ombre = creaOmbre({ renderer, sun: sole, sempre: true });
  const film = creaFilm(camera), suoni = creaSuoni();

  // chi fa ombra: tutto ciò che è illuminato (il terreno la riceve soltanto)
  let ripassa = 0;
  function segna() {
    scene.traverse(o => {
      if (!o.isMesh || !(o.material?.isMeshLambertMaterial || o.material?.isMeshStandardMaterial || o.material?.isMeshPhongMaterial)) return;
      o.receiveShadow = true;
      // alberi e pali sono copie di tutta la città: nell'ombra entrerebbero tutti quanti, ogni volta
      o.castShadow = !o.material.userData.suolo && !o.isInstancedMesh && o !== chiome;
    });
    chiome.castShadow = true;
  }

  // l'ombra degli alberi la fanno solo quelli vicini: copie che non si vedono ma proiettano
  const chiome = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.1, 1), new THREE.MeshLambertMaterial({ colorWrite: false, depthWrite: false }), 120);
  const posto_ = new THREE.Matrix4(), quiPrima = new THREE.Vector2(1e9, 1e9);
  chiome.frustumCulled = false;
  chiome.count = 0;
  chiome.raycast = () => {};
  scene.add(chiome);
  function alberiVicini(x, z) {
    if (Math.hypot(x - quiPrima.x, z - quiPrima.y) < 12) return;
    quiPrima.set(x, z);
    let n = 0;
    for (const { alberi } of pezzi())
      for (let i = 0; alberi && i < alberi.count && n < 120; i++) {
        alberi.getMatrixAt(i, posto_);
        if (Math.hypot(posto_.elements[12] - x, posto_.elements[14] - z) < 90) chiome.setMatrixAt(n++, posto_);
      }
    chiome.count = n;
    chiome.instanceMatrix.needsUpdate = true;
  }

  // se i fotogrammi calano per qualche secondo si alleggerisce un passo alla volta
  let lento = 0, passo = 0, ultimo = 0;
  function adatta() {
    const ora = performance.now(), d = ora - ultimo;
    ultimo = ora;
    if (!TOCCO || d > 500 || document.hidden) return;
    lento = d > 21 ? lento + d : Math.max(0, lento - d * 2);
    if (lento < 6000 || passo >= 3) return;
    lento = 0;
    if (passo++ > 0) ombre?.scendi();
  }

  function cambiati() {
    daRifare = true;
    ripassa = 0;
    quiPrima.set(1e9, 1e9);
  }
  function nuovo(t) {
    if (!t.terra.userData.grafica) {
      t.terra.userData.grafica = true;
      suoloPerGrafica(t.terra);
      grafica.terreno(t.terra);
    }
    t.terra.emissiveIntensity = notte * 2.4;
    grafica.specchia(t.case_);
    cambiati();
  }
  for (const t of pezzi()) nuovo(t);

  return {
    nuovo, cambiati,
    stato: () => ({ modo, passo, ombre: ombre?.profilo, ...oggi }),
    metti,
    /** Prima di disegnare, con la telecamera al suo posto. */
    prima(dt, { ride, vista }) {
      adatta();
      if (daRifare) rifaiLuci();
      if ((ripassa -= dt) <= 0) { ripassa = 2; segna(); }
      const qui = city.height(ride.x, ride.z);
      film?.muovi(dt, { ride, guida: true, fuori: vista > 0 && !ride.yoke, citta: 'udine', muri: ride.flies ? null : city.walls, suolo: city.height });
      suoni?.muovi(dt, { guida: true, citta: true, velocita: ride.speed, alto: ride.flies ? ride.y - qui : 0 });
      sky.position.copy(camera.position);
      cielo.muovi(dt, ride, camera, qui);
      cielo.foschia(scene.fog, 500, 2600);
      // per la grafica i lampioni sono come quelli di una città del gioco
      const mondo = { chunks: new Map([[0, { group: { userData: { luci: posti } } }]]), city: {} };
      grafica.prima(dt, { camera, world: mondo, gruppo: null, giocatore: ride, suolo: qui });
      alberiVicini(ride.x, ride.z);
      ombre?.prima({ punto: ride, avanti: ride.heading, velocita: ride.speed, world: null, gruppo: null, dentro: true });
    },
    dopo() {
      ombre?.dopo();
      if (passo === 0) grafica.dopo();
    },
  };
}
