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
import { dintorni } from './dintorni.js';
import { roofs } from './mezzi.js';
import { respiro } from './passaggio.js';
import { LUOGHI } from './luogo.js';

const CARICA = 7000;       // metri dal centro a cui la città si comincia a costruire

export function cittaUnica({ id, R, xy, scene, quadro, mondo, regione, avviso }) {
  const [cx, cz] = xy(LUOGHI[id].lon, LUOGHI[id].lat);
  const gruppo = new THREE.Group();
  let citta = null, world = null, textures = null, iniziata = false, dentro = false;
  let ox = 0, oy = 0, oz = 0, x0 = 0, z0 = 0, x1 = 0, z1 = 0, fotoDa = 0;
  const lontane = new Map(), coda = [];

  // ---- quello che la carta disegna sotto la città non si disegna, punto per punto. (Abbassarne
  // i vertici, come nella prima prova, lasciava al bordo una fessura larga e senza disegno.)
  const rettangolo = { value: new THREE.Vector4(1, 1, -1, -1) };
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

  async function costruisci() {
    iniziata = true;
    const c = await loadCity(`data/${id}.json`, id);
    await respiro();
    textures = await makeTextures();
    textures.orto = loadOrto(id);
    await respiro();
    [ox, oz] = xy(...c.origin);
    oy = c.terrain.base;
    gruppo.position.set(ox, oy, oz);
    scene.add(gruppo);
    c.aperta = true;                  // oltre il bordo si continua: niente virata di ritorno degli aerei
    world = new World(c, gruppo, textures);
    world.circonda(dintorni(R, c, id));       // fuori dai suoi confini il suolo è quello della carta
    const T = c.terrain;
    x0 = T.x0; z0 = T.z0; x1 = T.x0 + (T.nx - 1) * T.cell; z1 = T.z0 + (T.nz - 1) * T.cell;
    rettangolo.value.set(ox + x0 + 30, oz + z0 + 30, ox + x1 - 30, oz + z1 - 30);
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
  function sposta(ride, sx, sy, sz) {
    ride.x += sx;
    ride.z += sz;
    ride.object.position.x += sx;
    ride.object.position.y += sy;
    ride.object.position.z += sz;
    if (typeof ride.ground === 'number') ride.ground += sy;
  }
  function entra(ride) {
    dentro = true;
    metti(citta);
    quadro.position.set(ox, oy, oz);
    sposta(ride, -ox, -oy, -oz);
  }
  function tettiGiusti(ride) {
    if (!ride.surface) return;
    if (!tetti.has(ride)) tetti.set(ride, ride.surface);
    ride.surface = dentro ? tettiCitta ||= roofs(mondo) : tetti.get(ride);
  }
  function esci(ride) {
    if (!dentro) return false;
    dentro = false;
    metti(regione);
    quadro.position.set(0, 0, 0);
    sposta(ride, ox, oy, oz);
    tettiGiusti(ride);
    return true;
  }

  return {
    id, abbassa, disco, ovunque,
    get dentro() { return dentro; },
    get pronta() { return !!citta; },
    get stato() { return { gruppo, world, citta, disco: disco.value, rettangolo: rettangolo.value }; },
    get dx() { return dentro ? ox : 0; },
    get dy() { return dentro ? oy : 0; },
    get dz() { return dentro ? oz : 0; },
    esci,
    // il punto (della carta) sta sopra la città già caricata
    sopra: (x, z) => !!citta && x - ox > x0 + 40 && x - ox < x1 - 40 && z - oz > z0 + 40 && z - oz < z1 - 40,
    // una strada della città vicina a un punto della carta, in coordinate della carta
    strada(x, z, max) {
      const q = citta.nearestRoad(x - ox, z - oz, max, r => r.type !== 0 && r.type !== 6);
      return q && { ...q, x: q.x + ox, z: q.z + oz };
    },
    // a ogni fotogramma; restituisce di quanto si è spostato il riferimento, se è cambiato
    aggiorna(ride, budget = 1) {
      const x = ride.x + this.dx, z = ride.z + this.dz;
      if (!iniziata && Math.hypot(x - cx, z - cz) < CARICA)
        costruisci().catch(e => { console.warn(e); avviso('La città non si è caricata'); });
      if (!citta) return null;
      let spostato = null;
      const lx = x - ox, lz = z - oz, bordo = dentro ? 0 : 40;
      const sopra = lx > x0 + bordo && lx < x1 - bordo && lz > z0 + bordo && lz < z1 - bordo;
      if (sopra && !dentro) { entra(ride); tettiGiusti(ride); spostato = [-ox, -oy, -oz]; }
      else if (!sopra && dentro) { spostato = [ox, oy, oz]; esci(ride); }
      // case semplici di tutta la città, poche per volta: è quello che si vede da lontano
      for (let n = 0; n < 2 && coda.length; n++) {
        const [k, cella] = coda.shift(), g = world.farCell(cella);
        lontane.set(k, g);
        gruppo.add(g);
      }
      const veloce = ride.flies && ride.speed > 90, avanti = veloce ? ride.speed * 1.5 : 0;
      const ax = lx + Math.sin(ride.heading) * avanti, az = lz + Math.cos(ride.heading) * avanti;
      // il suolo della carta si abbassa solo quando quello della città è tutto costruito
      const intorno = ax > x0 - 700 && ax < x1 + 700 && az > z0 - 700 && az < z1 + 700;
      const completa = world.update(ax, az, budget, veloce);
      disco.value.set(ox + ax, oz + az, !intorno ? 0 : completa ? 560 : disco.value.z);
      for (const [k, g] of lontane) g.visible = !world.chunks.has(k);
      if (textures.orto && performance.now() - fotoDa > 500) { fotoDa = performance.now(); textures.orto.update(lx, lz); }
      if (dentro) citta.track(ride);
      return spostato;
    },
  };
}
