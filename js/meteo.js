// Il cielo vero: il sole dove sta a quest'ora e il tempo che fa nel luogo in cui si gioca.
// Meteo di MET Norway (CC BY 4.0), chiesto tramite il nostro Worker (statistiche/worker.js) e, se non
// risponde, direttamente. Con "giorno sereno" tutto torna com'era, senza nessuna richiesta.
// Per le prove: ?cielo=sereno oppure ?ora=22:30 e ?tempo=nuvole|pioggia|neve|nebbia|sole
import { cielo } from './mare.js';
import * as THREE from '../vendor/three.module.min.js';
import { LUOGHI } from './luogo.js';
import { nuvole as nuvole3d } from './nuvole.js';

const TRAMITE = 'https://xplore-stats.layertre.it/xplore/meteo';
const MET = 'https://api.met.no/weatherapi/locationforecast/2.0/complete';      // ha anche le nuvole per altezza
const SERENO_SOLE = new THREE.Vector3(0.45, 0.62, 0.64).normalize();
const LUNA = new THREE.Vector3(-0.35, 0.7, 0.45).normalize();

// Che ora e che tempo fa adesso, per chi disegna (js/grafica.js): 0..1
export const oggi = { notte: 0, bagnato: 0, nebbia: 0, neve: 0, pioggia: 0, lampo: 0, alba: 0, sole: 40, grigio: 0 };

// Per la grafica nuova (js/aria.js): sentirsi chiamare a ogni ricalcolo e fare da sé pioggia e neve
// sempreVero: la prova (js/prova-effetti.js) vuole ora e meteo veri anche se nel gioco si è scelto «sereno»;
// fisso: { ora: Date, tempo } per le sue luci ferme (ora blu, giorno sereno)
export const gancio = { applica: null, rifai: null, precipitazioni: true, sempreVero: false, fisso: null };

// Materiali che di notte si accendono; li iscrive chi li crea (world.js)
export const luci = { finestre: [], lampioni: [], aloni: [] };

// Il vento dove si gioca, per chi disegna acqua, nuvole e simili: lo tiene aggiornato atmosfera().
// ms e raffiche in metri al secondo; da = gradi da cui soffia (0 nord, 90 est); x, z = verso dove
// va, nelle coordinate del gioco (x est, z sud), lungo 1. Senza dati o col giorno sereno: brezza da sud.
// MET Norway in Italia non dà le raffiche: sono stimate dal vento medio. Per le prove: ?vento=12,60 (m/s, gradi)
export const vento = { ms: 3, da: 180, raffiche: 4.5, x: 0, z: -1 };

const query = new URLSearchParams(location.search);

function soffia(w) {
  const [ms, da] = (query.get('vento') || '').split(',').map(Number.parseFloat), prova = Number.isFinite(ms);
  vento.ms = prova ? ms : w ? w.vento : 3;
  vento.da = prova && Number.isFinite(da) ? da : w ? w.da : 180;
  vento.raffiche = !prova && w?.raffiche ? w.raffiche : vento.ms * 1.5;
  vento.x = -Math.sin(vento.da * Math.PI / 180);
  vento.z = Math.cos(vento.da * Math.PI / 180);
}
const clamp = v => Math.max(0, Math.min(1, v));
const sfuma = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Altezza e azimut del sole (da nord verso est), in radianti
export function sole(data, lat, lon) {
  const rad = Math.PI / 180, d = data.getTime() / 86400000 - 10957.5;      // giorni dal 1/1/2000 a mezzogiorno
  const g = (357.529 + 0.98560028 * d) * rad, L = 280.459 + 0.98564736 * d;
  const l = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, e = 23.439 * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l));
  const H = (280.46061837 + 360.98564736629 * d + lon) * rad - ra, f = lat * rad;
  const alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(f) - Math.sin(f) * Math.cos(H));
  return { alt, az };
}

function adesso() {
  const d = new Date(), m = /^(\d{1,2})(?::(\d\d))?$/.exec(query.get('ora') || '');
  if (m) d.setHours(+m[1], +(m[2] || 0), 0, 0);
  return d;
}

// ---- il tempo che fa: { nuvole, coperto, alte, pioggia, neve, nebbia: 0..1, vento: m/s, da: gradi, gradi }
// coperto = nuvole basse e medie, quelle che tolgono il sole; alte = veli e cirri
const PROVE = {
  sole: { nuvole: 0.12 }, cumuli: { nuvole: 0.45 }, cirri: { nuvole: 0.8, coperto: 0, alte: 0.8 }, nuvole: { nuvole: 0.95 },
  pioggia: { nuvole: 1, pioggia: 0.8 }, temporale: { nuvole: 1, pioggia: 1, temporale: 1 }, neve: { nuvole: 1, neve: 0.8 }, nebbia: { nuvole: 0.6, nebbia: 1 },
};
export function leggi(json, quando = Date.now()) {
  const serie = json?.properties?.timeseries;
  if (!serie?.length) return null;
  const voce = [...serie].reverse().find(v => Date.parse(v.time) <= quando) || serie[0];
  if (quando - Date.parse(voce.time) > 6 * 3600e3) return null;        // previsione scaduta
  const ora = voce.data.instant.details, avanti = voce.data.next_1_hours || voce.data.next_6_hours;
  const s = avanti?.summary?.symbol_code || '';
  const forza = /heavy|thunder/.test(s) ? 1 : /light/.test(s) ? 0.4 : 0.7;
  const nuvole = clamp((ora.cloud_area_fraction ?? 40) / 100);
  // il Worker non ancora aggiornato non manda le altezze: tutte le nuvole contano come basse
  const basse = ora.cloud_area_fraction_low, medie = ora.cloud_area_fraction_medium ?? 0;
  return {
    nuvole,
    coperto: basse === undefined ? nuvole : clamp(Math.max(basse, medie * 0.85) / 100),
    alte: clamp((ora.cloud_area_fraction_high ?? 0) / 100),
    pioggia: /rain/.test(s) ? forza : /sleet/.test(s) ? forza / 2 : 0,
    neve: /snow/.test(s) ? forza : /sleet/.test(s) ? forza / 2 : 0,
    nebbia: /fog/.test(s) ? 1 : 0,
    temporale: /thunder/.test(s) ? 1 : 0,
    vento: ora.wind_speed || 0, da: ora.wind_from_direction || 0, gradi: ora.air_temperature,
    raffiche: ora.wind_speed_of_gust ?? (ora.wind_speed || 0) * (/thunder/.test(s) ? 2.2 : 1.5),
  };
}

async function scarica(id) {
  const chiave = `meteo:${id}`;
  let vecchio = null;
  try { vecchio = JSON.parse(localStorage.getItem(chiave)); } catch {}
  if (vecchio && Date.now() < vecchio.fino) return vecchio.json;
  const { lat, lon } = LUOGHI[id];
  for (const url of [`${TRAMITE}?l=${id}`, `${MET}?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`]) {
    try {
      const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 6000);
      const r = await fetch(url, { signal: stop.signal, cache: 'no-cache' }).finally(() => clearTimeout(timer));
      if (!r.ok) continue;
      const json = await r.json();
      const serie = json.properties.timeseries.slice(0, 12);      // bastano le prossime ore
      const corto = { properties: { timeseries: serie } };
      try { localStorage.setItem(chiave, JSON.stringify({ fino: Date.now() + 30 * 60000, json: corto })); } catch {}
      return corto;
    } catch { /* si prova l'altra strada */ }
  }
  return vecchio?.json || null;
}

// ---- velo: scurisce o tinge tutto ciò che è disegnato, cielo escluso (lì la profondità è rimasta 1)
function velo(colore) {
  const m = new THREE.ShaderMaterial({
    uniforms: { tinta: { value: colore } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: 'uniform vec3 tinta; void main() { gl_FragColor = vec4(tinta, 1.0); }',
    transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth,
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
  });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
  q.frustumCulled = false;
  q.renderOrder = 1000;
  q.raycast = () => {};              // sta solo sullo schermo: i raggi di prova non devono colpirlo
  return q;
}

// ---- pioggia e neve: gocce in una scatola attorno alla telecamera, mosse dalla scheda grafica
function precipita(neve) {
  const n = neve ? 2200 : 1400, per = neve ? 1 : 2, pos = new Float32Array(n * per * 3), capo = new Float32Array(n * per);
  for (let i = 0; i < n; i++) {
    const p = [Math.random(), Math.random(), Math.random()];
    for (let k = 0; k < per; k++) { pos.set(p, (i * per + k) * 3); capo[i * per + k] = k; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('capo', new THREE.BufferAttribute(capo, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, vel: { value: new THREE.Vector3() }, chiaro: { value: 1 } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float t; uniform vec3 vel; attribute float capo;
      void main() {
        vec3 box = vec3(36.0, 22.0, 36.0);
        vec3 p = position * box + vel * t;
        ${neve ? 'p.xz += vec2(sin(t * 1.3 + position.y * 40.0), cos(t * 1.1 + position.x * 40.0)) * 0.5;' : ''}
        p = mod(p - cameraPosition, box) - box * 0.5 + cameraPosition;
        ${neve ? '' : 'p -= vel * capo * 0.045;'}
        vec4 mv = viewMatrix * vec4(p, 1.0);
        ${neve ? 'gl_PointSize = clamp(90.0 / -mv.z, 1.5, 9.0);' : ''}
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
      uniform float chiaro;
      void main() {
        #include <logdepthbuf_fragment>
        ${neve ? 'if (length(gl_PointCoord - 0.5) > 0.5) discard;' : ''}
        gl_FragColor = vec4(vec3(${neve ? '0.97, 0.98, 1.0' : '0.74, 0.8, 0.9'}) * chiaro, ${neve ? '0.9' : '0.45'});
      }`,
    transparent: true, depthWrite: false,
  });
  const o = neve ? new THREE.Points(g, m) : new THREE.LineSegments(g, m);
  o.frustumCulled = false;
  o.renderOrder = 1002;
  o.visible = false;
  return o;
}

const C = hex => new THREE.Color(hex);
const L = (r, g, b) => new THREE.Color().setRGB(r, g, b);     // valori lineari, come nello shader del cielo
const GIORNO = { orizzonte: C('#cfdfea'), zenit: L(0.20, 0.42, 0.74), nube: L(0.97, 0.97, 0.96), monti: L(0.38, 0.49, 0.62) };
const ALBA = { orizzonte: C('#f0ac7a'), zenit: L(0.11, 0.18, 0.40), nube: L(0.90, 0.48, 0.36), monti: L(0.20, 0.17, 0.30) };
const NOTTE = { orizzonte: C('#222c48'), zenit: L(0.003, 0.006, 0.022), nube: L(0.022, 0.028, 0.050), monti: L(0.008, 0.012, 0.026) };
const GRIGIO = { orizzonte: C('#b7bec5'), zenit: L(0.30, 0.34, 0.40), nube: L(0.60, 0.62, 0.65), monti: L(0.28, 0.34, 0.42) };

// sky: il cielo di sky.js; hemi e sun: le luci della scena; dir: direzione del sole, aggiornata sul posto
export function atmosfera({ scene, sky, hemi, sun, dir, luogo, faro = false, chiaroNotte = 0.85, avviso = () => {} }) {
  const U = sky.material.uniforms;
  const tinta = new THREE.Color(1, 1, 1), nebbiaColore = C('#cfdfea');
  const scene_ = [];
  const aggiungi = (s, h, d) => {
    const q = velo(tinta);
    s.add(q);
    scene_.push({ scene: s, hemi: h, sun: d, forza: d.intensity, velo: q });
    applica();
  };
  const pioggia = precipita(false), neve = precipita(true);
  scene.add(pioggia, neve);
  const lampada = faro ? new THREE.PointLight('#ffe9c4', 0, 34, 1.4) : null;
  if (lampada) scene.add(lampada);

  let vero = true;
  try { vero = localStorage.getItem('cielo') !== 'sereno'; } catch {}
  // un indirizzo di prova vale più della scelta salvata, sennò chi ha premuto «sereno» non vede niente
  if (query.has('ora') || query.has('tempo')) vero = true;
  if (query.has('cielo')) vero = query.get('cielo') !== 'sereno';
  if (gancio.sempreVero) vero = true;
  const cumuli = /(^|[?&])nuvole=no/.test(location.search) ? null : nuvole3d(scene);
  let sopra = 0;                // quanto si è saliti sopra le nuvole: lassù c'è il sole
  let qui = luogo, tempo = null, stato = { notte: 0, k: 1, vicino: 1 }, orologio = 0, meteoTra = 0;

  const misto = (chiave, alba, notte, grigio) => GIORNO[chiave].clone().lerp(ALBA[chiave], alba)
    .lerp(GRIGIO[chiave], grigio).lerp(NOTTE[chiave], notte);

  function applica() {
    const { lat, lon } = LUOGHI[qui] || LUOGHI.udine;
    const fisso = gancio.fisso, t = fisso?.tempo || tempo;
    const s = sole(fisso?.ora || adesso(), lat, lon), gradi = s.alt * 180 / Math.PI;
    const notte = vero ? 1 - sfuma(-7, 3, gradi) : 0;
    const alba = vero ? sfuma(-8, 0, gradi) * (1 - sfuma(2, 14, gradi)) : 0;
    const w = vero && t || {};
    const sotto = 1 - sopra, nebbia = (w.nebbia || 0) * sotto, pioggiaW = (w.pioggia || 0) * sotto, neveW = (w.neve || 0) * sotto;
    const nuvole = w.nuvole || 0, coperto = w.coperto ?? nuvole, bagnato = w.pioggia > 0 || w.neve > 0;
    // fino a metà cielo coperto la giornata resta di sole
    const grigio = vero ? Math.max(sfuma(0.45, 0.95, coperto), bagnato || w.nebbia ? 1 : 0) * sotto : 0;
    vento.coperto = grigio;          // per il colore del mare
    Object.assign(oggi, { notte, bagnato: w.pioggia > 0 ? sotto : 0, nebbia, neve: neveW, pioggia: pioggiaW, alba: alba * (1 - grigio), sole: vero ? gradi : 40, grigio });

    const orizzonte = misto('orizzonte', alba, notte, grigio * (1 - alba * 0.4));
    U.horizon.value.copy(orizzonte);
    U.zenith.value.copy(misto('zenit', alba, notte, grigio)).lerp(orizzonte, nebbia);
    U.cloudColor.value.copy(misto('nube', alba, notte, grigio)).lerp(orizzonte, nebbia);
    U.ridgeColor.value.copy(misto('monti', alba, notte, grigio)).lerp(orizzonte, Math.max(nebbia, (pioggiaW + neveW) * 0.6));
    // con le nuvole vere davanti, quelle dipinte sul fondo fanno solo da lontananza
    U.cover.value = vero && t ? (cumuli ? THREE.MathUtils.lerp(coperto * 0.6, coperto, grigio) : nuvole) * sotto : 0.4 * sotto;
    U.cirri.value = vero && t ? (w.alte || 0) * (1 - grigio) : 0;
    U.night.value = notte * (1 - Math.max(grigio, coperto * 0.8 * sotto));
    U.disc.value = (1 - Math.max(grigio, coperto * 0.6 * sotto));

    // di giorno il sole vero (mai raso terra, sennò le ombre coprono tutto), di notte la luna
    if (!vero) dir.copy(SERENO_SOLE);
    else if (gradi < -3) dir.copy(LUNA);
    else {
      const alt = Math.max(0.17, s.alt);
      dir.set(Math.sin(s.az) * Math.cos(alt), Math.sin(alt), -Math.cos(s.az) * Math.cos(alt));
    }
    U.sun.value.copy(vero && gradi < -3 ? LUNA : dir);
    // lo stesso cielo lo riflette l'acqua
    cielo.orizzonte.value.copy(U.horizon.value);
    cielo.zenit.value.copy(U.zenith.value);
    cielo.sole.value.copy(U.sun.value);
    cielo.disco.value = U.disc.value * (notte > 0.5 ? 0.35 : 1);

    // il velo agisce sui colori finali: poco di giorno, di più di notte
    tinta.setRGB(1, 1, 1);
    tinta.lerp(tmp.setRGB(1, 0.90, 0.82), alba);
    tinta.lerp(tmp.setRGB(0.90, 0.92, 0.95), grigio);
    tinta.lerp(tmp.setRGB(0.56, 0.62, 0.82), notte);

    // la foschia si vede attraverso il velo: va schiarita di altrettanto per combaciare col cielo
    nebbiaColore.copy(orizzonte).convertLinearToSRGB();
    nebbiaColore.setRGB(nebbiaColore.r / tinta.r, nebbiaColore.g / tinta.g, nebbiaColore.b / tinta.b).convertSRGBToLinear();

    for (const t of scene_) {
      t.velo.visible = tinta.r + tinta.g + tinta.b < 2.999;
      t.scene.fog.color.copy(nebbiaColore);
      t.hemi.intensity = THREE.MathUtils.lerp(1.9 + 0.5 * grigio, chiaroNotte, notte);
      t.hemi.color.set('#d6e6ff').lerp(tmp.set('#8ea6dd'), notte);
      t.sun.color.set('#ffdfae').lerp(tmp.set('#ff9a55'), alba).lerp(tmp.set('#e4e8f0'), grigio).lerp(tmp.set('#9fb4ff'), notte);
      t.sun.intensity = t.forza * THREE.MathUtils.lerp((1 - 0.72 * grigio) * (1 - 0.2 * alba), 0.16 * (1 - 0.6 * grigio), notte);
    }

    for (const m of luci.finestre) m.emissive.set('#ffc877').multiplyScalar(Math.max(notte, grigio * pioggiaW * 0.3) * 0.95);
    for (const m of luci.lampioni) m.emissive.set('#4a3d18').lerp(tmp.set('#fff0c0'), notte);
    for (const m of luci.aloni) { m.visible = notte > 0.02; m.opacity = notte * (0.55 + 0.25 * nebbia); }
    if (lampada) { lampada.visible = notte > 0.05; lampada.intensity = notte * 14; }

    soffia(vero && t || null);
    const soffio = (w.vento || 0), verso = ((w.da || 0) + 180) * Math.PI / 180;
    for (const [o, quanto, caduta] of [[pioggia, pioggiaW, 14], [neve, neveW, 1.6]]) {
      o.visible = quanto > 0 && gancio.precipitazioni;
      o.geometry.setDrawRange(0, Math.round(o.geometry.attributes.position.count * quanto / 2) * 2);
      o.material.uniforms.vel.value.set(Math.sin(verso) * soffio * 0.5, -caduta, -Math.cos(verso) * soffio * 0.5);
      o.material.uniforms.chiaro.value = 1 - notte * 0.55;
    }
    if (cumuli) {
      // strato quando è quasi tutto coperto o piove; sennò cumuli sparsi
      const strato = bagnato ? 1 : sfuma(0.7, 0.92, coperto);
      const quante = !vero || !t || w.nebbia || (coperto < 0.08 && !bagnato) ? 0 : bagnato ? 1 : Math.min(1, THREE.MathUtils.lerp(coperto * 0.75, coperto + 0.08, strato));
      // viste da sopra sono bianche di sole; da sotto, se piove o è coperto, grigie
      const chiaro = misto('nube', alba, notte, grigio * 0.6);
      const ombra = chiaro.clone().multiply(tmp.setRGB(0.55, 0.6, 0.72)).lerp(misto('nube', alba, notte, 1).multiplyScalar(0.55), grigio);
      // in quota il vento è più forte che al suolo
      const ms = Math.max(2, (w.vento || 0) * 1.8);
      cumuli.tempo({ quante, strato, x: vento.x * ms, z: vento.z * ms, chiaro, ombra, foschia: orizzonte });
    }
    U.drift.value.set(Math.sin(verso), -Math.cos(verso)).multiplyScalar(0.002 + soffio * 0.0012);

    stato = {
      notte,
      k: nebbia ? 0.24 : neveW ? 0.55 : pioggiaW ? 0.75 : 1,      // quanto lontano si vede
      vicino: nebbia ? 0.04 : neveW || pioggiaW ? 0.4 : 1,
    };
    gancio.rifai = applica;
    gancio.applica?.({ vero, w, notte, alba, grigio, gradi, sopra, dir, orizzonte, tinta, nebbiaColore, scene: scene_ });
    scrivi(w, notte, alba, grigio);
  }
  const tmp = new THREE.Color();

  // ---- l'etichetta con il tempo, che è anche l'interruttore
  const tasti = [...document.querySelectorAll('.cielo')];
  function scrivi(w, notte) {
    let testo = '☀️ Giorno sereno';
    if (vero) {
      const [icona, parole] = !(gancio.fisso?.tempo || tempo) ? [notte > 0.5 ? '🌙' : '🌤️', notte > 0.5 ? 'notte' : 'ora vera']
        : w.neve ? ['🌨️', 'neve'] : w.temporale ? ['⛈️', 'temporale'] : w.pioggia ? ['🌧️', 'pioggia'] : w.nebbia ? ['🌫️', 'nebbia']
          : w.coperto > 0.8 ? ['☁️', 'coperto'] : w.coperto > 0.4 ? [notte > 0.5 ? '☁️' : '⛅', 'nuvoloso']
            : w.alte > 0.4 ? [notte > 0.5 ? '🌙' : '🌤️', 'velato'] : [notte > 0.5 ? '🌙' : '☀️', 'sereno'];
      testo = `${icona} ${w.gradi === undefined ? '' : `${Math.round(w.gradi)}° `}${parole}`;
    }
    for (const b of tasti) {
      const t = b.dataset.lungo ? (vero ? `Cielo: come fuori adesso · ${testo}` : 'Cielo: sempre giorno sereno') : testo;
      if (b.textContent !== t) b.textContent = t;
      b.setAttribute('aria-pressed', !vero);
    }
  }

  let richiesta = 0;
  async function aggiorna() {
    meteoTra = 600;
    if (query.has('tempo')) { tempo = { vento: 3, da: 60, gradi: undefined, ...PROVE[query.get('tempo')] };
      tempo.coperto ??= tempo.nuvole; return applica(); }
    if (!vero || !LUOGHI[qui]) return;
    const mia = ++richiesta, json = await scarica(qui);
    if (mia !== richiesta) return;
    tempo = json && leggi(json);
    applica();
  }

  function cambia() {
    if (gancio.sempreVero) return;
    vero = !vero;
    try { localStorage.setItem('cielo', vero ? 'vero' : 'sereno'); } catch {}
    applica();
    if (vero) aggiorna();
    avviso(vero ? 'Cielo vero: ora e meteo di adesso' : 'Giorno sereno');
  }
  for (const b of tasti) b.addEventListener('click', () => { cambia(); b.blur(); });
  addEventListener('keydown', e => { if (e.code === 'KeyT' && !e.repeat && !e.ctrlKey && !e.metaKey) cambia(); });
  // tornando sulla pagina dopo un po' si rimette in pari
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { applica(); aggiorna(); } });

  aggiungi(scene, hemi, sun);
  aggiorna();

  return {
    aggiungi,
    // nella carta del Friuli il tempo è quello della città più vicina
    luogo(id) { if (id !== qui) { qui = id; aggiorna(); } },      // fino al dato nuovo resta il tempo di prima
    // da chiamare a ogni fotogramma; p: posizione e direzione del giocatore, suolo: quota del terreno sotto
    muovi(dt, p, camera, suolo) {
      const su = cumuli && camera ? cumuli.muovi(dt, camera, suolo) : 0;
      if (Math.abs(su - sopra) > 0.04 || (su !== sopra && (su === 0 || su === 1))) { sopra = su; applica(); }
      if ((orologio += dt) > 20) { meteoTra -= orologio; orologio = 0; applica(); if (meteoTra <= 0) aggiorna(); }
      U.time.value = (U.time.value + dt) % 1000;
      for (const o of [pioggia, neve]) if (o.visible) o.material.uniforms.t.value = (o.material.uniforms.t.value + dt) % 600;
      if (lampada?.visible && p) lampada.position.set(p.x + Math.sin(p.heading) * 3.5, p.y + 2.2, p.z + Math.cos(p.heading) * 3.5);
    },
    // quanto accorciare la foschia con nebbia, neve o pioggia
    foschia(fog, vicino, lontano) { fog.near = vicino * stato.vicino; fog.far = lontano * stato.k; },
  };
}
