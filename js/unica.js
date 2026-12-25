// Prova della mappa unica (friuli.html?unica=grado): la città non è un'altra pagina, si
// appoggia dentro la carta del Friuli e compare avvicinandosi. Niente scambi né schermate.
//
// Le coordinate della città restano le sue. Chi guida, la telecamera e gli effetti stanno in
// un gruppo ("quadro") che, entrando nella città, si sposta sulla sua origine: i mezzi
// passano alle coordinate della città senza muoversi di un centimetro sullo schermo.
import * as THREE from '../vendor/three.module.min.js';
import { loadCity } from './data.js';
import { World } from './world.js';
import { makeTextures } from './textures.js';
import { loadOrto } from './orto.js';
import { loadPhotos, showCredits } from './photos.js';
import { accendiSanGiacomo, spegniSanGiacomo } from './sangiacomo.js';
import { Traffico } from './traffico.js';
import { Mesh, rgb } from './geom.js';
import { dintorni } from './dintorni.js';
import { roofs } from './mezzi.js';
import { respiro } from './passaggio.js';
import { LUOGHI } from './luogo.js';

// Si può mettere in gioco? Il segno si scrive quando si comincia a costruire la città e si
// toglie se la pagina se ne va per bene o se la città regge per un po': se al riavvio c'è
// ancora, lì il telefono è caduto
const SEGNO = 'unica-caduta';
export function unicaPermessa() {
  const chiesto = new URLSearchParams(location.search).get('unica');
  if (chiesto === 'no') return false;
  try {
    const t = +localStorage.getItem(SEGNO);
    return chiesto !== null || !(Date.now() - t < 600000);
  } catch { return true; }
}
const segna = su => { try { su ? localStorage.setItem(SEGNO, Date.now()) : localStorage.removeItem(SEGNO); } catch { /* niente */ } };

const CARICA = 7000;       // metri dal centro a cui la città si comincia a costruire
const SFUMA = 220;         // metri dal bordo in cui il suolo della città diventa quello della carta

export function cittaUnica({ id, R, xy, scene, quadro, mondo, regione, avviso }) {
  const [cx, cz] = xy(LUOGHI[id].lon, LUOGHI[id].lat);
  const gruppo = new THREE.Group();
  let citta = null, world = null, textures = null, iniziata = false, dentro = false;
  let k = 1, ox = 0, oy = 0, oz = 0, x0 = 0, z0 = 0, x1 = 0, z1 = 0, fotoDa = 0;
  const dati = {}, lontane = new Map(), coda = [], sfumati = new WeakSet();

  // ---- quello che la carta disegna sotto la città non si disegna, punto per punto. (Abbassarne
  // i vertici, come nella prima prova, lasciava al bordo una fessura larga e senza disegno.)
  const rettangolo = { value: new THREE.Vector4(1, 1, -1, -1) };
  // al bordo il suolo della città sfuma nel disegno della carta: stesso colore e stessa grana
  const carta = {
    uCarta: { value: R.map }, uOrigine: { value: new THREE.Vector2(R.x0, R.z0) }, uLato: { value: new THREE.Vector2(...R.tex) },
    confini: { value: new THREE.Vector4(1, 1, -1, -1) },
  };
  function sfuma(material) {
    const prima = material.onBeforeCompile, chiave = material.customProgramCacheKey.call(material);
    material.onBeforeCompile = (shader, renderer) => {
      prima.call(material, shader, renderer);
      Object.assign(shader.uniforms, { uCarta: carta.uCarta, uOrigine: carta.uOrigine, uLato: carta.uLato, uConfini: carta.confini });
      shader.vertexShader = 'varying vec2 vCarta;\n' + shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\n vCarta = (modelMatrix * vec4(transformed, 1.0)).xz;');
      shader.fragmentShader = `uniform sampler2D uCarta;
        uniform vec2 uOrigine, uLato;
        uniform vec4 uConfini;
        varying vec2 vCarta;
        float granaC(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          #define HC(o) fract(sin(dot(mod(i + o, 289.0), vec2(127.1, 311.7))) * 43758.5453)
          return mix(mix(HC(vec2(0, 0)), HC(vec2(1, 0)), f.x), mix(HC(vec2(0, 1)), HC(vec2(1, 1)), f.x), f.y); }
      ` + shader.fragmentShader.replace('#include <normal_fragment_begin>', `{
          float orlo = min(min(vCarta.x - uConfini.x, uConfini.z - vCarta.x), min(vCarta.y - uConfini.y, uConfini.w - vCarta.y));
          if (orlo < 0.0) discard;                 // più in là c'è la carta
          float m = 1.0 - smoothstep(30.0, ${SFUMA.toFixed(1)}, orlo);
          // l'asfalto (scuro e senza colore) resta: è la strada che continua quella della carta
          vec3 c = diffuseColor.rgb;
          float tinta = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
          if (max(c.r, max(c.g, c.b)) < 0.16) m *= smoothstep(0.015, 0.05, tinta);
          if (m > 0.0) {
            vec2 q = vCarta - uOrigine;
            float g = granaC(q / 37.0) * 0.5 + granaC(q / 9.0) * 0.3 + granaC(q / 2.3) * 0.2;
            diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uCarta, q / uLato).rgb * (0.78 + 0.45 * g), m);
          }
        }
        #include <normal_fragment_begin>`);
    };
    material.customProgramCacheKey = () => `sfuma-${chiave}`;
  }
  const disco = { value: new THREE.Vector3(0, 0, 0) };        // dove il suolo della città c'è già
  const ovunque = { value: new THREE.Vector3(0, 0, 1e9) };    // case e alberi: in tutto il rettangolo
  function abbassa(material, solo) {
    const prima = material.onBeforeCompile, chiave = material.customProgramCacheKey.call(material);
    material.onBeforeCompile = (shader, renderer) => {
      prima.call(material, shader, renderer);
      shader.uniforms.uBuco = rettangolo;
      shader.uniforms.uDisco = solo;
      shader.vertexShader = 'varying vec2 vMondo;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 mondoP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mondoP = instanceMatrix * mondoP;
        #endif
        vMondo = (modelMatrix * mondoP).xz;`);
      shader.fragmentShader = 'uniform vec4 uBuco;\nuniform vec3 uDisco;\nvarying vec2 vMondo;\n' + shader.fragmentShader.replace('void main() {', `void main() {
        if (vMondo.x > uBuco.x && vMondo.y > uBuco.y && vMondo.x < uBuco.z && vMondo.y < uBuco.w
          && distance(vMondo, uDisco.xy) < uDisco.z) discard;`);
    };
    material.customProgramCacheKey = () => `unica-${chiave}`;
  }

  // Le strade della città, nel tratto in cui il suolo sfuma, disegnate come quelle della carta:
  // sennò fra la fine di queste e l'asfalto della città restava un buco
  function raccordo(c) {
    const M = new Mesh(), grigio = rgb('#616369'), bianco = rgb('#f2f2f2');
    const orlo = (x, z) => Math.min(x - dati.x0, dati.x1 - x, z - dati.z0, dati.z1 - z);
    for (const strada of c.roads) {
      if (strada.type > 4) continue;               // non le scale né i vialetti
      const p = strada.pts, largo = strada.type < 2 ? 9 : 6;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, lungo = Math.hypot(dx, dz);
        const n = Math.ceil(lungo / 20);
        for (let j = 0; j < n; j++) {
          const x = ax + dx * j / n, z = az + dz * j / n, X = ax + dx * (j + 1) / n, Z = az + dz * (j + 1) / n;
          const dentroDi = orlo((x + X) / 2, (z + Z) / 2);
          if (dentroDi < -20 || dentroDi > SFUMA) continue;
          const striscia = (w, su, colore) => {
            const sx = -dz / lungo * w / 2, sz = dx / lungo * w / 2;
            const P = (x, z) => [x, c.height(x, z) + su, z];
            M.quad(P(x - sx, z - sz), P(X - sx, Z - sz), P(X + sx, Z + sz), P(x + sx, z + sz), colore);
          };
          striscia(largo, 0.25, grigio);
          if (strada.type < 2) striscia(0.3, 0.33, bianco);
        }
      }
    }
    if (!M.empty) gruppo.add(M.build(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  }

  let lavoro = null, traffico = null, regge = 0;
  let conTraffico = new URLSearchParams(location.search).get('traffico') !== 'no';
  try { if (localStorage.getItem('traffico') === '0') conTraffico = false; } catch { /* navigazione privata */ }
  addEventListener('pagehide', () => segna(false));

  // Il rilievo della città (LiDAR) e quello della carta (a maglie larghe) non coincidono: al
  // bordo resterebbe un gradino. Lì il terreno della città si porta alla quota della carta.
  function raccordaRilievo(c) {
    const T = c.terrain;
    for (let j = 0; j < T.nz; j++)
      for (let i = 0; i < T.nx; i++) {
        const x = T.x0 + i * T.cell, z = T.z0 + j * T.cell;
        const orlo = Math.min(x - dati.x0, dati.x1 - x, z - dati.z0, dati.z1 - z);
        if (orlo >= SFUMA) continue;
        const t = Math.max(0, orlo / SFUMA), m = 1 - t * t * (3 - 2 * t);
        const carta = (R.ground(ox + k * x, oz + z) - oy) * 10;
        T.h[j * T.nx + i] += (carta - T.h[j * T.nx + i]) * m;
      }
  }

  // le foto delle facciate vanno citate anche qui
  let logo = null, dallaStrada = [];
  function crediti(foto, strada) {
    const blocco = Object.assign(document.createElement('div'), { className: 'credits' });
    blocco.append('Foto delle facciate di Udine (ritagliate e raddrizzate; alcune sono di servisys, tutti i diritti riservati):', document.createElement('ul'));
    const regione = Object.assign(document.createElement('p'), { className: 'credits' });
    regione.innerHTML = 'Foto aeree di Udine (True ortofoto FVG 2017-2020), altezze degli edifici e terreno (rilievo LiDAR, elaborato): <a href="https://www.regione.fvg.it" target="_blank" rel="noopener">Regione Autonoma Friuli Venezia Giulia</a>, licenza <a href="https://www.dati.gov.it/content/italian-open-data-license-v20" target="_blank" rel="noopener">IODL 2.0</a>. Il gioco non è ufficiale né approvato dalla Regione.';
    document.getElementById('p-crediti').append(regione, blocco);
    showCredits(foto, blocco);
    dallaStrada = strada;
    logo = Object.assign(document.createElement('a'), { href: 'https://www.mapillary.com', target: '_blank', rel: 'noopener', hidden: true, innerHTML: 'foto da <img src="assets/mapillary/logo.svg" alt="Mapillary">' });
    logo.style.cssText = 'position:fixed;left:max(10px, env(safe-area-inset-left));top:178px;z-index:2;display:flex;align-items:center;gap:6px;background:#000a;color:#fff;text-decoration:none;font-size:11px;padding:6px 8px;border-radius:8px';
    logo.querySelector('img').style.cssText = 'height:14px;width:61px';
    document.body.append(logo);
  }

  async function costruisci() {
    iniziata = true;
    segna(true);
    const udine = id === 'udine';
    if (udine) accendiSanGiacomo();         // serve già leggendo i dati
    const [c, locali, strada] = await Promise.all([loadCity(`data/${id}.json`, id),
      udine ? loadPhotos('data/facciate.json') : [], udine ? loadPhotos('data/mapillary.json') : []]);
    // come nella pagina della città: quelle del Bearzi sono scure e storte, lì disegna tutto js/bearzi.js
    const foto = [...locali, ...strada].filter(e => !/bearzi-/.test(e.file));
    if (udine) { spegniSanGiacomo(); crediti(foto, strada); }
    await respiro();
    textures = await makeTextures();
    textures.orto = loadOrto(id);
    await respiro();
    [ox, oz] = xy(...c.origin);
    oy = c.terrain.base;
    k = Math.cos(R.origin[1] * Math.PI / 180) / Math.cos(c.origin[1] * Math.PI / 180);
    gruppo.scale.x = k;
    gruppo.position.set(ox, oy, oz);
    scene.add(gruppo);
    c.aperta = true;                  // oltre il bordo si continua: niente virata di ritorno degli aerei
    const T = c.terrain;
    x0 = T.x0; z0 = T.z0; x1 = T.x0 + (T.nx - 1) * T.cell; z1 = T.z0 + (T.nz - 1) * T.cell;
    // il disegno della città finisce dove finiscono i suoi dati, un po' dentro il rilievo
    const b = c.roads.reduce((b, { box }) => [Math.min(b[0], box[0]), Math.min(b[1], box[1]), Math.max(b[2], box[2]), Math.max(b[3], box[3])], [x1, z1, x0, z0]);
    [dati.x0, dati.z0, dati.x1, dati.z1] = [Math.max(x0, b[0]), Math.max(z0, b[1]), Math.min(x1, b[2]), Math.min(z1, b[3])];
    rettangolo.value.set(ox + k * dati.x0 + 2, oz + dati.z0 + 2, ox + k * dati.x1 - 2, oz + dati.z1 - 2);
    carta.confini.value.set(ox + k * dati.x0, oz + dati.z0, ox + k * dati.x1, oz + dati.z1);
    raccordaRilievo(c);
    world = new World(c, gruppo, textures, foto);
    if (udine) spegniSanGiacomo();           // fuori città quelle coordinate non vogliono dire niente
    world.circonda(dintorni(R, c, id));       // fuori dai suoi confini il suolo è quello della carta
    traffico = new Traffico(c, gruppo, world.lines.barriere);
    traffico.attiva(false);
    raccordo(c);
    coda.push(...[...world.index].filter(([, cella]) => cella.buildings.length));
    citta = c;
  }

  // il contenuto di "mondo", che i mezzi tengono in mano, si cambia senza cambiare l'oggetto
  const metti = da => {
    for (const k of Object.keys(mondo)) delete mondo[k];
    Object.assign(mondo, da);
  };
  const tetti = new Map();          // per mezzo: la sua funzione "tetti" di fuori
  let tettiCitta = null;
  // fra coordinate della carta e della città (mezzo, telecamera)
  const inCitta = v => v.set((v.x - ox) / k, v.y - oy, v.z - oz);
  const inCarta = v => v.set(v.x * k + ox, v.y + oy, v.z + oz);
  function sposta(ride, cambia) {
    const p = cambia(new THREE.Vector3(ride.x, 0, ride.z)), sy = p.y;
    ride.x = p.x;
    ride.z = p.z;
    ride.object.position.x = p.x;
    ride.object.position.y += sy;
    ride.object.position.z = p.z;
    if (typeof ride.ground === 'number') ride.ground += sy;
  }
  function entra(ride) {
    dentro = true;
    if (id === 'udine') accendiSanGiacomo();
    metti(citta);
    traffico.attiva(conTraffico);
    quadro.position.set(ox, oy, oz);
    quadro.scale.x = k;
    sposta(ride, inCitta);
  }
  function tettiGiusti(ride) {
    if (!ride.surface) return;
    if (!tetti.has(ride)) tetti.set(ride, ride.surface);
    ride.surface = dentro ? tettiCitta ||= roofs(mondo) : tetti.get(ride);
  }
  function esci(ride) {
    if (!dentro) return false;
    dentro = false;
    spegniSanGiacomo();
    if (logo) logo.hidden = true;
    traffico.attiva(false);
    metti(regione);
    quadro.position.set(0, 0, 0);
    quadro.scale.x = 1;
    sposta(ride, inCarta);
    tettiGiusti(ride);
    return true;
  }

  return {
    id, abbassa, disco, ovunque,
    get dentro() { return dentro; },
    get pronta() { return !!citta; },
    get stato() { return { gruppo, world, citta, disco: disco.value, rettangolo: rettangolo.value }; },
    // dal riferimento di chi guida alle coordinate della carta
    x: x => dentro ? x * k + ox : x,
    y: y => dentro ? y + oy : y,
    z: z => dentro ? z + oz : z,
    esci,
    // il punto (della carta) sta sopra la città già caricata
    sopra: (x, z) => !!citta && (x - ox) / k > x0 + 40 && (x - ox) / k < x1 - 40 && z - oz > z0 + 40 && z - oz < z1 - 40,
    // una strada della città vicina a un punto della carta, in coordinate della carta
    strada(x, z, max) {
      const q = citta.nearestRoad((x - ox) / k, z - oz, max, r => r.type !== 0 && r.type !== 6);
      return q && { ...q, x: q.x * k + ox, z: q.z + oz };
    },
    // chi arriva da vicino aspetta che la città ci sia
    async carica(x, z) {
      if (Math.hypot(x - cx, z - cz) < CARICA) await (lavoro ||= costruisci());
    },
    // a ogni fotogramma; se il riferimento è cambiato restituisce come riportarci un punto
    aggiorna(ride, { dt, mezzo, camera }) {
      const x = this.x(ride.x), z = this.z(ride.z);
      if (!iniziata && Math.hypot(x - cx, z - cz) < CARICA)
        (lavoro = costruisci()).catch(e => { console.warn(e); segna(false); avviso('La città non si è caricata'); });
      if (!citta) return null;
      regge ||= performance.now();
      if (regge > 0 && performance.now() - regge > 20000) { segna(false); regge = -1; }
      let spostato = null;
      const lx = (x - ox) / k, lz = z - oz, bordo = dentro ? 0 : 40;
      const sopra = lx > x0 + bordo && lx < x1 - bordo && lz > z0 + bordo && lz < z1 - bordo;
      if (sopra && !dentro) { entra(ride); tettiGiusti(ride); spostato = inCitta; }
      else if (!sopra && dentro) { spostato = inCarta; esci(ride); }
      // case semplici di tutta la città, poche per volta: è quello che si vede da lontano
      for (let n = 0; n < 2 && coda.length; n++) {
        const [chiave, cella] = coda.shift(), g = world.farCell(cella);
        lontane.set(chiave, g);
        gruppo.add(g);
      }
      const veloce = ride.flies && ride.speed > 90, avanti = veloce ? ride.speed * 1.5 : 0;
      const ax = lx + Math.sin(ride.heading) * avanti, az = lz + Math.cos(ride.heading) * avanti;
      // il suolo della carta si abbassa solo quando quello della città è tutto costruito
      const intorno = ax > x0 - 700 && ax < x1 + 700 && az > z0 - 700 && az < z1 + 700;
      const completa = world.update(ax, az, 1, veloce);
      disco.value.set(ox + ax * k, oz + az, !intorno ? 0 : completa ? 560 : disco.value.z);
      for (const [chiave, g] of lontane) {
        const [i, j] = chiave.split(',').map(Number);
        g.visible = !world.chunks.has(chiave) && Math.hypot((i + 0.5) * 250 - ax, (j + 0.5) * 250 - az) < 3500;
      }
      for (const { ground } of world.chunks.values())
        if (!sfumati.has(ground.material)) { sfuma(ground.material); ground.material.needsUpdate = true; sfumati.add(ground.material); }
      if (textures.orto && performance.now() - fotoDa > 500) { fotoDa = performance.now(); textures.orto.update(lx, lz); }
      if (dentro) {
        citta.track(ride);
        if (logo) logo.hidden = !dallaStrada.some(e => Math.hypot((e.p[0] + e.q[0]) / 2 - ride.x, (e.p[1] + e.q[1]) / 2 - ride.z) < 120);
        const urto = dt && traffico.update(dt, ride, mezzo, camera);
        if (urto) avviso(urto);
      }
      return spostato;
    },
  };
}
