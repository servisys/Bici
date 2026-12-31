// La mappa unica: la città non è un'altra pagina, si appoggia dentro la carta del Friuli e
// compare avvicinandosi. Niente scambi né schermate. In memoria ce n'è una sola: avvicinandosi
// a un'altra, o andando lontano, quella di prima si butta via.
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
import { disegnaRampe, RAMPE_UDINE } from './moto.js';
import { postiRampe } from './salti.js';
import { confineCitta } from './confine.js';
import { groundMaterial } from './regione.js';
import { profondita, respiro } from './passaggio.js';
import { LUOGHI } from './luogo.js';
import { SUOLI } from './aree.js';
import { luci } from './meteo.js';

// Si può mettere in gioco? Il segno si scrive quando si comincia a costruire la città e si toglie
// se la città regge per un po', o se la pagina se ne va o passa in secondo piano (lì il telefono la
// chiude quando vuole, e non è una caduta). Se al riavvio c'è ancora, lì è caduto. Una volta può
// capitare: si spegne la mappa unica solo alla seconda in dieci minuti
const SEGNO = 'unica-caduta', CADUTE = 'unica-cadute';
export function unicaPermessa() {
  const chiesto = new URLSearchParams(location.search).get('unica');
  if (chiesto === 'no') return false;
  try {
    const recente = t => Date.now() - t < 600000;
    const cadute = JSON.parse(localStorage.getItem(CADUTE) || '[]').filter(recente);
    const t = +localStorage.getItem(SEGNO);
    if (recente(t)) cadute.push(t);
    localStorage.removeItem(SEGNO);
    localStorage.setItem(CADUTE, JSON.stringify(cadute));
    return chiesto !== null || cadute.length < 2;
  } catch { return true; }
}
const segna = su => { try { su ? localStorage.setItem(SEGNO, Date.now()) : localStorage.removeItem(SEGNO); } catch { /* niente */ } };

// Le distanze si misurano dal contorno della città (positive dentro, negative fuori)
const CARICA = 5000;       // metri fuori a cui si comincia a costruirla
const SCARICA = 8000;      // e a cui si butta via
const CAMBIO = 600;        // di quanto si dev'essere più dentro un'altra per passare a quella
const SFUMA = 220;         // metri dal bordo in cui il suolo della città diventa quello della carta

export function cittaUnica({ ids, R, xy, scene, quadro, mondo, regione, avviso, urtato }) {
  const lonLat = (x, z) => [R.origin[0] + x / (111320 * Math.cos(R.origin[1] * Math.PI / 180)), R.origin[1] - z / 111132];
  const centri = ids.map(i => [i, ...xy(LUOGHI[i].lon, LUOGHI[i].lat)]);
  // quanto si è dentro la città (negativo: metri che mancano al suo confine)
  const dentroDi = (i, x, z) => profondita(i, ...lonLat(x, z));
  const vicina = (x, z) => centri.filter(([, cx, cz]) => Math.hypot(x - cx, z - cz) < 30000)     // il resto è di sicuro lontano
    .map(([i]) => ({ id: i, d: dentroDi(i, x, z) })).sort((a, b) => b.d - a.d)[0] || { id: null, d: -Infinity };
  // va buttata quella in memoria? perché si è lontani, o perché ora serve un'altra
  const daCambiare = (x, z, v) => {
    const qui = dentroDi(id, x, z);
    // dove due città si toccano (Trieste e la Costiera) si passa all'altra appena questa sta
    // finendo, finché si è ancora su strade disegnate
    const finisce = qui < 400 && v.d > 0 && v.d > qui + 150;
    return v.id !== id && v.d > -CARICA && (v.d > qui + CAMBIO || finisce) || !dentro && qui < -SCARICA;
  };
  let scelta = null, scelteDa = 0;
  let id = null, gruppo = null, luciSue = [], fondo = null;
  const materialeFondo = groundMaterial(R);
  let citta = null, world = null, textures = null, iniziata = false, dentro = false;
  let k = 1, ox = 0, oy = 0, oz = 0, x0 = 0, z0 = 0, x1 = 0, z1 = 0, fotoDa = 0;
  const dati = {}, lontane = new Map(), coda = [], sfumati = new WeakSet();

  // ---- quello che la carta disegna sotto la città non si disegna, punto per punto. (Abbassarne
  // i vertici, come nella prima prova, lasciava al bordo una fessura larga e senza disegno.)
  const rettangolo = { value: new THREE.Vector4(1, 1, -1, -1) };
  // al bordo il suolo della città sfuma nel disegno della carta: stesso colore e stessa grana.
  // Lo stesso fuori dal confine comunale (lì il suolo della città appiattiva il verde della carta
  // in macchie scure) e nella striscia vuota subito dentro, che restava un piazzale grigio.
  const carta = {
    uCarta: { value: R.map }, uOrigine: { value: new THREE.Vector2(R.x0, R.z0) }, uLato: { value: new THREE.Vector2(...R.tex) },
    confini: { value: new THREE.Vector4(1, 1, -1, -1) },
    fuori: { value: null }, quadrato: { value: new THREE.Vector4(0, 0, 1, 1) },
  };
  function sfuma(material) {
    const prima = material.onBeforeCompile, chiave = material.customProgramCacheKey.call(material);
    material.onBeforeCompile = (shader, renderer) => {
      prima.call(material, shader, renderer);
      Object.assign(shader.uniforms, { uCarta: carta.uCarta, uOrigine: carta.uOrigine, uLato: carta.uLato, uConfini: carta.confini, uFuori: carta.fuori, uQuadrato: carta.quadrato });
      shader.vertexShader = 'varying vec2 vCarta;\n' + shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\n vCarta = (modelMatrix * vec4(transformed, 1.0)).xz;');
      // le strade dipinte della città (la maschera le conosce) restano fino in fondo ai suoi dati
      const strade = shader.fragmentShader.includes('float pavimento') ? 'm *= 1.0 - pavimento;' : '';
      shader.fragmentShader = `uniform sampler2D uCarta, uFuori;
        uniform vec2 uOrigine, uLato;
        uniform vec4 uConfini, uQuadrato;
        varying vec2 vCarta;
        float granaC(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          #define HC(o) fract(sin(dot(mod(i + o, 289.0), vec2(127.1, 311.7))) * 43758.5453)
          return mix(mix(HC(vec2(0, 0)), HC(vec2(1, 0)), f.x), mix(HC(vec2(0, 1)), HC(vec2(1, 1)), f.x), f.y); }
      ` + shader.fragmentShader.replace('#include <normal_fragment_begin>', `{
          float orlo = min(min(vCarta.x - uConfini.x, uConfini.z - vCarta.x), min(vCarta.y - uConfini.y, uConfini.w - vCarta.y));
          if (orlo < 0.0) discard;                 // più in là c'è la carta
          vec4 fuori = texture2D(uFuori, (vCarta - uQuadrato.xy) / uQuadrato.zw);
          // il blu (senza rosso) segna spiaggia e acqua di una città di mare: lì non si sfuma nemmeno al bordo dei dati
          float m = max((1.0 - smoothstep(30.0, ${SFUMA.toFixed(1)}, orlo)) * (1.0 - clamp(fuori.b - fuori.r, 0.0, 1.0)),
                        fuori.r);                                                        // oltre il confine comunale
          // l'asfalto (scuro e senza colore) resta: è la strada che continua quella della carta
          vec3 c = diffuseColor.rgb;
          float tinta = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
          if (max(c.r, max(c.g, c.b)) < 0.16) m *= smoothstep(0.015, 0.05, tinta);
          ${strade}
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

  // Ai bordi: le strade della carta dove la città non ha le sue (i suoi dati finiscono un po'
  // prima o un po' dopo il confine), sennò lì la strada si interrompeva
  function raccordo(c, sfumato) {
    const M = new Mesh(), grigio = rgb('#616369');
    const orlo = (x, z) => Math.min(x - dati.x0, dati.x1 - x, z - dati.z0, dati.z1 - z);
    // la città ha già quella strada se ne ha una principale di fianco (la carta le disegna un po'
    // spostate: senza questo comparivano strade doppie, anche in mare). Non vale oltre la sua fine
    const sua = (x, z, dx, dz, lungo) => {
      if (c.nearestRoad(x, z, 12)) return true;
      const q = c.nearestRoad(x, z, 150, r => r.type <= 2);
      return !!q && Math.abs(Math.sin(q.heading) * dx + Math.cos(q.heading) * dz) > 0.8 * lungo
        && Math.abs(Math.sin(q.heading) * (x - q.x) + Math.cos(q.heading) * (z - q.z)) < 8;
    };
    for (const [, , a] of R.roads)
      for (let i = 2, x = a[0], z = a[1]; i < a.length; i += 2) {
        const ax = (x / 10 - ox) / k, az = z / 10 - oz;
        x += a[i]; z += a[i + 1];
        const dx = (x / 10 - ox) / k - ax, dz = z / 10 - oz - az, lungo = Math.hypot(dx, dz);
        if (!lungo || orlo(ax + dx / 2, az + dz / 2) < -lungo / 2 - 20) continue;
        const n = Math.ceil(lungo / 20);
        for (let j = 0; j < n; j++) {
          const px = ax + dx * (j + 0.5) / n, pz = az + dz * (j + 0.5) / n;
          if (orlo(px, pz) < -20 || !sfumato(px, pz) || sua(px, pz, dx, dz, lungo)) continue;
          const sx = -dz / lungo * 3, sz = dx / lungo * 3;
          const P = (x, z) => [x, c.height(x, z) + 0.22, z];
          const da = [ax + dx * j / n, az + dz * j / n], fino = [ax + dx * (j + 1) / n, az + dz * (j + 1) / n];
          M.quad(P(da[0] - sx, da[1] - sz), P(fino[0] - sx, fino[1] - sz), P(fino[0] + sx, fino[1] + sz), P(da[0] + sx, da[1] + sz), grigio);
        }
      }
    if (!M.empty) gruppo.add(M.build(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  }

  let lavoro = null, traffico = null, regge = 0;
  let conTraffico = new URLSearchParams(location.search).get('traffico') !== 'no';
  try { if (localStorage.getItem('traffico') === '0') conTraffico = false; } catch { /* navigazione privata */ }
  addEventListener('pagehide', () => segna(false));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) segna(false);
    else if (iniziata && regge >= 0) { segna(true); regge = 0; }      // si ricomincia a contare
  });

  // bianco dove il suolo è quello della carta; ai mezzi toni la sfumatura
  function fuoriCitta(c, T) {
    const W = (T.nx - 1) * T.cell, D = (T.nz - 1) * T.cell, passo = 25;
    const tela = Object.assign(document.createElement('canvas'), { width: Math.ceil(W / passo), height: Math.ceil(D / passo) });
    const g = tela.getContext('2d');
    g.setTransform(tela.width / W, 0, 0, tela.height / D, -T.x0 * tela.width / W, -T.z0 * tela.height / D);
    const contorno = new Path2D();
    for (const anello of SUOLI[id] || []) {
      for (let i = 0; i < anello.length; i += 2) {
        const [x, z] = c.fromLonLat(anello[i], anello[i + 1]);
        if (i) contorno.lineTo(x, z); else contorno.moveTo(x, z);
      }
      contorno.closePath();
    }
    g.fillStyle = '#000'; g.fillRect(T.x0, T.z0, W, D);
    if (SUOLI[id]) {
      g.fillStyle = '#fff';
      const esterno = new Path2D(contorno);
      esterno.rect(T.x0 - 100, T.z0 - 100, W + 200, D + 200);
      g.fill(esterno, 'evenodd');
      g.save();
      g.clip(contorno, 'evenodd');
      g.lineJoin = 'round';
      for (const [largo, tono] of [[700, '#555'], [550, '#aaa'], [420, '#fff']]) { g.lineWidth = largo; g.strokeStyle = tono; g.stroke(contorno); }
      // dove ci sono case resta la città, anche sul confine
      g.fillStyle = '#000';
      for (const b of c.buildings) {
        const p = b.rings[0];
        g.beginPath(); g.arc(p[0], p[1], 60, 0, 7); g.fill();
      }
      g.restore();
      // sul mare il confine comunale (e a volte il bordo dei dati) corre lungo la riva: spiaggia e
      // acqua della città restano le sue, sennò la sfumatura le copriva col mare sgranato della carta
      if (c.mare) {
        g.fillStyle = g.strokeStyle = '#00f';
        g.lineWidth = 120;
        for (const area of c.areas) {
          if (area.kind !== 'sand' && area.kind !== 'water') continue;
          const riva = new Path2D();
          for (const r of area.rings) {
            for (let i = 0; i < r.length; i += 2) if (i) riva.lineTo(r[i], r[i + 1]); else riva.moveTo(r[i], r[i + 1]);
            riva.closePath();
          }
          g.fill(riva, 'evenodd');
          if (area.kind === 'sand') g.stroke(riva);
        }
      }
    }
    const t = new THREE.CanvasTexture(tela);
    t.flipY = false;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    carta.fuori.value = t;
    carta.quadrato.value.set(ox + k * T.x0, oz + T.z0, k * W, D);
    const punti = g.getImageData(0, 0, tela.width, tela.height).data;
    return (x, z) => {
      const i = Math.floor((x - T.x0) / W * tela.width), j = Math.floor((z - T.z0) / D * tela.height);
      return i >= 0 && i < tela.width && j >= 0 && j < tela.height && punti[4 * (j * tela.width + i)] > 100;
    };
  }

  // Il rilievo della città (LiDAR) e quello della carta (a maglie larghe) non coincidono: al
  // bordo resterebbe un gradino. Lì il terreno della città si porta alla quota della carta.
  const posato = (x, z) => R.ground(ox + k * x, oz + z) - oy;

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
    dallaStrada = strada;
    if (logo) return;                       // la seconda volta ci sono già
    const blocco = Object.assign(document.createElement('div'), { className: 'credits' });
    blocco.append('Foto delle facciate di Udine (ritagliate e raddrizzate; alcune sono di servisys, tutti i diritti riservati):', document.createElement('ul'));
    document.getElementById('p-crediti').append(blocco);
    showCredits(foto, blocco);
    logo = Object.assign(document.createElement('a'), { href: 'https://www.mapillary.com', target: '_blank', rel: 'noopener', hidden: true, innerHTML: 'foto da <img src="assets/mapillary/logo.svg" alt="Mapillary">' });
    logo.style.cssText = 'position:fixed;left:max(10px, env(safe-area-inset-left));top:178px;z-index:2;display:flex;align-items:center;gap:6px;background:#000a;color:#fff;text-decoration:none;font-size:11px;padding:6px 8px;border-radius:8px';
    logo.querySelector('img').style.cssText = 'height:14px;width:61px';
    document.body.append(logo);
  }

  // butta via geometrie, materiali e tele di quello che c'è in "radice"
  const butta = t => {
    if (!t?.isTexture) return;
    t.dispose();
    if (t.image?.getContext) t.image.width = t.image.height = 0;
  };
  function svuota(radice) {
    radice.traverse(o => {
      if (o.isInstancedMesh) o.dispose();
      o.geometry?.dispose();
      for (const m of [].concat(o.material || [])) { Object.entries(m).forEach(([k, t]) => k !== 'envMap' && butta(t)); m.dispose(); }
    });
  }
  function scarica() {
    for (const chunk of world.chunks.values()) world.remove(chunk);
    world.chunks.clear();
    textures.orto?.libera();
    scene.remove(gruppo);
    gruppo.remove(fondo);          // il suo materiale è la carta, che resta
    fondo.geometry.dispose();
    svuota(gruppo);
    for (const m of Object.values(world.mats)) { Object.entries(m).forEach(([k, t]) => k !== 'envMap' && butta(t)); m.dispose(); }
    for (const t of Object.values(textures).flat()) butta(t);
    for (const [elenco, suoi] of luciSue) for (const m of suoi) elenco.splice(elenco.indexOf(m), 1);
    butta(carta.fuori.value);
    carta.fuori.value = null;
    carta.confini.value.set(1, 1, -1, -1);
    rettangolo.value.set(1, 1, -1, -1);
    disco.value.set(0, 0, 0);
    lontane.clear();
    coda.length = 0;
    dallaStrada = [];
    citta = world = textures = traffico = tettiCitta = gruppo = lavoro = null;
    luciSue = [];
    iniziata = false;
    segna(false);
  }
  const avvia = quale => {
    id = quale;
    (lavoro = costruisci()).catch(e => { console.warn(e); segna(false); avviso('La città non si è caricata'); });
    return lavoro;
  };

  async function costruisci() {
    iniziata = true;
    regge = 0;
    segna(true);
    gruppo = new THREE.Group();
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
    const sfumato = fuoriCitta(c, T);
    const prima = Object.values(luci).map(elenco => [elenco, elenco.length]);
    world = new World(c, gruppo, textures, foto);
    luciSue = prima.map(([elenco, n]) => [elenco, elenco.slice(n)]);     // le finestre accese di notte
    if (udine) spegniSanGiacomo();           // fuori città quelle coordinate non vogliono dire niente
    world.circonda(dintorni(R, c, id, '#55585e'));       // fuori dai suoi confini il suolo è quello della carta
    traffico = new Traffico(c, gruppo, world.lines.barriere);
    traffico.attiva(false);
    raccordo(c, sfumato);
    // Dove la carta non si disegna e la città non ha ancora (o non ha) il suo suolo, da certe
    // angolazioni si vedeva il cielo (sulla costa, in volo): sotto si mette un fondo con la carta
    fondo = new THREE.Mesh(new THREE.PlaneGeometry(dati.x1 - dati.x0, dati.z1 - dati.z0).rotateX(-Math.PI / 2)
      .translate((dati.x0 + dati.x1) / 2, c.terrain.h.reduce((a, b) => Math.min(a, b), 0) - 3, (dati.z0 + dati.z1) / 2), materialeFondo);
    const p = fondo.geometry.attributes.position, uv = fondo.geometry.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (ox + k * p.getX(i) - R.x0) / R.tex[0], (oz + p.getZ(i) - R.z0) / R.tex[1]);
    gruppo.add(fondo);
    // le rampe per saltare, come nella pagina della città
    disegnaRampe(c, gruppo, udine ? RAMPE_UDINE : postiRampe(c, LUOGHI[id].luoghi.map(([, lon, lat]) => {
      const [x, z] = c.fromLonLat(lon, lat);
      return { x, z };
    }), (x, z) => world.lines.busy(x, z)));
    if (LUOGHI[id].confine) confineCitta(c, gruppo, LUOGHI[id]).catch(e => console.warn(e));
    // le case lontane di tutta la città: a gruppi di due tasselli per due
    for (const [chiave, cella] of world.index) {
      if (!cella.buildings.length) continue;
      const k = `${cella.i >> 1},${cella.j >> 1}`;
      let L = lontane.get(k);
      if (!L) lontane.set(k, L = { u: ((cella.i >> 1) * 2 + 1) * 250, v: ((cella.j >> 1) * 2 + 1) * 250, celle: [], insieme: null, singole: null });
      L.celle.push([chiave, cella]);
    }
    for (const L of lontane.values()) coda.push(() => {
      L.insieme = world.farCell({ i: L.celle[0][1].i, j: L.celle[0][1].j, buildings: L.celle.flatMap(([, c]) => c.buildings) }, posato);
      L.insieme.visible = false;
      gruppo.add(L.insieme);
      return L.celle.length;
    });
    citta = c;
  }

  // il contenuto di "mondo", che i mezzi tengono in mano, si cambia senza cambiare l'oggetto
  const metti = da => {
    for (const k of Object.keys(mondo)) delete mondo[k];
    Object.assign(mondo, da);
    // quello che i mezzi scrivono (piano, quota, treno per i passaggi a livello) va alla città vera,
    // che è quella letta da mondo, binari e quote
    if (da === citta) for (const k of ['upper', 'quota', 'treno'])
      Object.defineProperty(mondo, k, { configurable: true, enumerable: true, get: () => da[k], set: v => { da[k] = v; } });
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
    abbassa, disco, ovunque,
    get traffico() { return traffico; },
    camera: null,
    get id() { return id; },
    get dentro() { return dentro; },
    get pronta() { return !!citta; },
    get stato() { return { gruppo, world, citta, disco: disco.value, rettangolo: rettangolo.value }; },
    // dal riferimento di chi guida alle coordinate della carta
    x: x => dentro ? x * k + ox : x,
    y: y => dentro ? y + oy : y,
    z: z => dentro ? z + oz : z,
    esci,
    get traffico() { return dentro ? traffico : null; },      // per la modalità gioco
    get conTraffico() { return conTraffico; },
    set conTraffico(su) { conTraffico = su; if (dentro) traffico.attiva(su); },
    // il treno senza rete regionale sta solo sui binari della città: si entra e si posa in un colpo (punto della carta)
    posa(ride, x, z, heading) {
      if (!this.sopra(x, z)) return false;
      if (!dentro) { entra(ride); tettiGiusti(ride); }
      ride.place((x - ox) / k, z - oz, heading ?? ride.heading);
      return true;
    },
    // un luogo della città nelle sue coordinate, appoggiato alla strada come nella sua pagina
    luogo(lon, lat, facing) {
      if (facing !== undefined) { const [x, z] = citta.fromLonLat(lon, lat); return { x, z }; }
      const q = this.partenza(lon, lat);
      return { x: (q.x - ox) / k, z: q.z - oz };
    },
    // il punto (della carta) sta sopra la città già caricata
    sopra: (x, z) => !!citta && (x - ox) / k > x0 + 40 && (x - ox) / k < x1 - 40 && z - oz > z0 + 40 && z - oz < z1 - 40,
    // una strada della città vicina a un punto della carta, in coordinate della carta
    strada(x, z, max) {
      const q = citta.nearestRoad((x - ox) / k, z - oz, max, r => r.type !== 0 && r.type !== 6);
      return q && { ...q, x: q.x * k + ox, z: q.z + oz };
    },
    // una partenza del menu, messa sulla strada e girata come fa la pagina della città
    partenza(lon, lat) {
      const [x, z] = citta.fromLonLat(lon, lat);
      const r = citta.nearestRoad(x, z, 90, r => [1, 2, 4].includes(r.type) && r.name > 0)
        || citta.nearestRoad(x, z, 150, r => r.type !== 0 && r.type !== 6);
      if (!r) return { x: x * k + ox, z: z + oz, heading: 0 };
      const avanti = h => {                 // dalla parte in cui la strada prosegue più a lungo
        let d = 0;
        while (d < 60 && citta.onRoad(r.x + Math.sin(h) * (d + 3), r.z + Math.cos(h) * (d + 3))) d += 3;
        return d;
      };
      const heading = avanti(r.heading) >= avanti(r.heading + Math.PI) ? r.heading : r.heading + Math.PI;
      return { x: r.x * k + ox, z: r.z + oz, heading };
    },
    // chi arriva da vicino aspetta che la città ci sia
    async carica(x, z) {
      const v = vicina(x, z);
      if (!(v.d > -CARICA)) return;
      if (iniziata && id !== v.id) {
        await lavoro?.catch(() => {});      // quella in costruzione va finita prima di buttarla
        if (citta && !dentro && daCambiare(x, z, v)) scarica();
      }
      await (iniziata ? lavoro : avvia(v.id));
    },
    // a ogni fotogramma; se il riferimento è cambiato restituisce come riportarci un punto
    aggiorna(ride, { dt, mezzo, camera }) {
      this.camera = camera;
      const x = this.x(ride.x), z = this.z(ride.z);
      // le distanze dai contorni non servono a ogni fotogramma
      if (!scelta || performance.now() - scelteDa > 500) { scelta = vicina(x, z); scelteDa = performance.now(); }
      let via = null;
      const legato = dentro && ride.sulBinario && !ride.mappa && ride.via;      // quel treno resta nella sua città
      // lontano da quella in memoria (o ormai dentro un'altra): si butta, e si prepara la nuova
      if (citta && !legato && daCambiare(x, z, scelta)) {
        if (dentro) { via = inCarta; esci(ride); }
        scarica();
      }
      if (!iniziata && scelta.d > -CARICA) avvia(scelta.id);
      if (!citta) return via;
      regge ||= performance.now();
      if (regge > 0 && performance.now() - regge > 20000) { segna(false); regge = -1; }
      let spostato = via;
      const lx = (x - ox) / k, lz = z - oz, bordo = dentro ? 0 : 40;
      const sopra = legato || lx > x0 + bordo && lx < x1 - bordo && lz > z0 + bordo && lz < z1 - bordo;
      if (sopra && !dentro) { entra(ride); tettiGiusti(ride); spostato = inCitta; }
      else if (!sopra && dentro) { spostato = inCarta; esci(ride); }
      // case semplici di tutta la città, poche per volta: è quello che si vede da lontano
      for (let n = 0; n < 2 && coda.length;) n += coda.shift()();
      const veloce = ride.flies && ride.speed > 90, avanti = veloce ? ride.speed * 1.5 : 0;
      const ax = lx + Math.sin(ride.heading) * avanti, az = lz + Math.cos(ride.heading) * avanti;
      // il suolo della carta si abbassa solo quando quello della città è tutto costruito
      const intorno = ax > x0 - 700 && ax < x1 + 700 && az > z0 - 700 && az < z1 + 700;
      world.volo = !!ride.flies;
      // con un margine: volando sul confine non si cambia avanti e indietro
      world.alto = !!ride.flies && ride.y - citta.height(ride.x, ride.z) > (world.alto ? 30 : 45);
      const completa = world.update(ax, az, 1, veloce);
      disco.value.set(ox + ax * k, oz + az, !intorno || world.prova?.fermo ? 0 : completa ? 560 : disco.value.z);
      // a quattro tasselli per volta (un quarto dei disegni); dove qualcuno dei quattro è già intero,
      // quel gruppo passa ai tasselli uno per uno
      for (const L of lontane.values()) {
        const vicino = Math.hypot(L.u - ax, L.v - az) < 3500, caricato = L.celle.some(([chiave]) => world.chunks.has(chiave));
        if (caricato && !L.singole) {
          L.singole = new Map();
          for (const [chiave, cella] of L.celle)
            coda.unshift(() => { const g = world.farCell(cella, posato); g.visible = false; L.singole.set(chiave, g); gruppo.add(g); return 1; });
        }
        const pronte = L.singole?.size === L.celle.length;
        if (L.insieme) L.insieme.visible = vicino && !(caricato && pronte);
        if (L.singole) for (const [chiave, g] of L.singole) g.visible = vicino && pronte && caricato && !world.chunks.has(chiave);
      }
      for (const { ground } of world.chunks.values())
        if (!sfumati.has(ground.material)) { sfuma(ground.material); ground.material.needsUpdate = true; sfumati.add(ground.material); }
      if (textures.orto && performance.now() - fotoDa > 500) { fotoDa = performance.now(); textures.orto.update(lx, lz); }
      if (dentro) {
        citta.track(ride);
        if (logo) logo.hidden = !dallaStrada.some(e => Math.hypot((e.p[0] + e.q[0]) / 2 - ride.x, (e.p[1] + e.q[1]) / 2 - ride.z) < 120);
        const urto = dt && traffico.update(dt, ride, mezzo, camera);
        if (urto) { avviso(urto); urtato?.(); }
      }
      return spostato;
    },
  };
}
