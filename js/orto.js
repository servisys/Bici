// Ortofoto vista dall'alto, stesa su tetti, cortili e prati (mai sui muri).
// Ogni luogo ha il suo elenco di riquadri: si caricano solo quelli vicini al
// giocatore e gli altri si scaricano, per non riempire la memoria dell'iPhone.
// Se un'immagine manca il gioco resta com'era.
import * as THREE from '../vendor/three.module.min.js';

// x, z: angolo di nord-ovest in metri dall'origine; side: lato est-ovest (e nord-sud,
// se "lato" non dice altro).
export const RIQUADRI = {
  udine: [
    { url: 'assets/orto/centro.jpg', x: -384, z: -640, side: 1024 },
    { url: 'assets/orto/bearzi.jpg', x: 853.9, z: -2086, side: 512 },          // via Don Bosco
    { url: 'assets/orto/udine-ospedale.jpg', x: -736.0, z: -1796.0, side: 512 },
    { url: 'assets/orto/udine-stadio.jpg', x: -3217.0, z: -2562.0, side: 1024 },
    { url: 'assets/orto/udine-volontari.jpg', x: -296.0, z: -1466.0, side: 512 },
    { url: 'assets/orto/udine-porta-aquileia.jpg', x: -37.8, z: 173.1, side: 1024 },
    { url: 'assets/orto/udine-tempio-ossario.jpg', x: -1158.5, z: -616.5, side: 1024 },
    { url: 'assets/orto/udine-teatro-nuovo-giovanni-da-udine.jpg', x: 456.2, z: -518.3, side: 512 },
    { url: 'assets/orto/udine-parco-del-cormor.jpg', x: -2376.3, z: -1356.2, side: 512 },
  ],
  palmanova: [{ url: 'assets/orto/palmanova-stella.jpg', x: -1000, z: -1000, side: 2000 }],   // un'immagine sola: meno memoria sul telefono
  aquileia: [{ url: 'assets/orto/aquileia-centro.jpg', x: -512, z: -612, side: 1024 }],
  talmassons: [
    { url: 'assets/orto/talmassons.jpg', x: -535.0, z: -534.5, side: 1023.6, lato: 1024.6 },
    { url: 'assets/orto/ariis.jpg', x: -2911.3, z: 5811.1, side: 1022.0, lato: 1024.6 },
    { url: 'assets/orto/mulino-braida.jpg', x: -3313.9, z: 1344.7, side: 511.0, lato: 511.2 },
    { url: 'assets/orto/talmassons-osservatorio-astronomico.jpg', x: -437.2, z: -997.3, side: 512 },
    { url: 'assets/orto/talmassons-flambro-chiesa.jpg', x: -2174.7, z: -868.3, side: 512 },
    { url: 'assets/orto/talmassons-flumignano-chiesa.jpg', x: 1866.3, z: 540.8, side: 512 },
    { url: 'assets/orto/talmassons-sant-andrat-del-cormor-chiesa.jpg', x: 2848.1, z: 984.2, side: 512 },
  ],
  lauzacco: [
    { url: 'assets/orto/lauzacco-layer-3.jpg', x: -619.1, z: -319.9, side: 1024 },
    { url: 'assets/orto/lauzacco-villa-deciani-selvuzzis.jpg', x: 1466.4, z: -933.5, side: 512 },
  ],
  costiera: [
    { url: 'assets/orto/costiera-sentiero-rilke.jpg', x: -8730.3, z: -8225.7, side: 1024, vuoti: true },
    { url: 'assets/orto/costiera-barcola-i-topolini.jpg', x: 2062.3, z: 1215.4, side: 512 },
    { url: 'assets/orto/costiera-faro-della-vittoria.jpg', x: 3189.6, z: 2810.1, side: 512 },
    { url: 'assets/orto/costiera-castello-di-miramare.jpg', x: -188.4, z: -180.4, side: 512 },
    { url: 'assets/orto/costiera-strada-costiera.jpg', x: -1827.2, z: -2868.7, side: 512 },
    { url: 'assets/orto/costiera-baia-di-sistiana.jpg', x: -6464.6, z: -7698.5, side: 512 },
  ],
  cividale: [
    { url: 'assets/orto/cividale-piazza-del-duomo.jpg', x: -693.0, z: -503.7, side: 1024 },
  ],
  gemona: [
    { url: 'assets/orto/gemona-via-bini-centro.jpg', x: -393.1, z: -428.1, side: 1024 },
    { url: 'assets/orto/gemona-stazione.jpg', x: -1063.9, z: 32.9, side: 512 },
  ],
  grado: [
    { url: 'assets/orto/grado-centro-storico.jpg', x: -1180.5, z: -288.1, side: 1024 },
    { url: 'assets/orto/grado-lungomare.jpg', x: -1579.0, z: -517.2, side: 512 },
    { url: 'assets/orto/grado-viale-del-sole-pineta.jpg', x: 562.2, z: -221.5, side: 512 },
  ],
  trieste: [
    { url: 'assets/orto/trieste-piazza-unita-d-italia.jpg', x: -372.7, z: -369.8, side: 1024 },
    { url: 'assets/orto/trieste-piazza-oberdan.jpg', x: 358.7, z: -682.7, side: 512 },
  ],
  gorizia: [
    { url: 'assets/orto/gorizia-piazza-della-vittoria.jpg', x: -359.1, z: -554.8, side: 1024 },
    { url: 'assets/orto/gorizia-piazza-della-transalpina.jpg', x: 634.2, z: -1504.0, side: 512, vuoti: true },
  ],
  pordenone: [
    { url: 'assets/orto/pordenone-corso-vittorio-emanuele.jpg', x: -589.8, z: -570.9, side: 1024 },
  ],
  tolmezzo: [
    { url: 'assets/orto/tolmezzo-piazza-xx-settembre.jpg', x: -862.8, z: -1156.6, side: 1024 },
  ],
  tarvisio: [
    { url: 'assets/orto/tarvisio-via-roma.jpg', x: -973.3, z: -539.8, side: 1024 },
    { url: 'assets/orto/tarvisio-via-romana.jpg', x: 411.4, z: -413.8, side: 512 },
    { url: 'assets/orto/tarvisio-valico-di-coccau.jpg', x: 4119.0, z: -3508.8, side: 512, vuoti: true },
    { url: 'assets/orto/tarvisio-camporosso.jpg', x: -4025.7, z: -706.1, side: 512 },
    { url: 'assets/orto/tarvisio-fusine-in-valromana.jpg', x: 5302.8, z: 648.6, side: 512 },
    { url: 'assets/orto/tarvisio-laghi-di-fusine.jpg', x: 6207.6, z: 2410.8, side: 1024 },
  ],
  lignano: [
    { url: 'assets/orto/lignano-terrazza-a-mare.jpg', x: 344.3, z: -1575.5, side: 1024 },
    { url: 'assets/orto/lignano-faro-rosso-punta-faro.jpg', x: 541.9, z: -2360.1, side: 1024 },
    { url: 'assets/orto/lignano-municipio.jpg', x: -703.2, z: -1315.1, side: 512 },
    { url: 'assets/orto/lignano-pineta-piazza-marcello-d-olivo.jpg', x: -2236.9, z: 1356.5, side: 512 },
    { url: 'assets/orto/lignano-riviera.jpg', x: -2904.3, z: 2406.7, side: 512 },
  ],
};
const SFUMA = 24;          // metri di passaggio graduale sul bordo di un riquadro
const POSTI = 3;           // quante immagini al massimo stanno in memoria insieme
const CARICA = 700, SCARICA = 1000;      // distanza in metri dal riquadro

const telefono = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

// Sui telefoni le immagini grandi si dimezzano; nelle zone senza foto (nere oltre
// confine, bianche in mare) diventa trasparente e resta il suolo del gioco.
function ritocca(t, vuoti) {
  const lato = telefono ? Math.min(2048, t.image.width) : t.image.width;
  const c = document.createElement('canvas');
  c.width = c.height = lato;
  const g = c.getContext('2d', { willReadFrequently: !!vuoti });
  g.drawImage(t.image, 0, 0, lato, lato);
  if (vuoti) {
    const d = g.getImageData(0, 0, lato, lato), a = d.data, via = new Uint8Array(lato * lato);
    for (let i = 0; i < via.length; i++) {
      const r = a[4 * i], v = a[4 * i + 1], b = a[4 * i + 2];
      via[i] = Math.max(r, v, b) < 10 || Math.min(r, v, b) > 247;
    }
    // due pixel di margine, per l'alone che la compressione lascia sul bordo
    for (let i = 0; i < via.length; i++) if (via[i] === 1) for (const k of [i - 2, i + 2, i - 2 * lato, i + 2 * lato]) if (via[k] === 0) via[k] = 2;
    for (let i = 0; i < via.length; i++) if (via[i]) a[4 * i + 3] = 0;
    g.putImageData(d, 0, 0);
  }
  t.dispose();
  return new THREE.CanvasTexture(c);
}

const distanza = (r, x, z) => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.side), Math.max(r.z - z, 0, z - r.z - (r.lato ?? r.side)));

// I "posti" sono le texture dello shader, condivise fra tutti i materiali:
// cambiando il loro contenuto il suolo e i tetti si aggiornano da soli.
// scelta: un elenco di riquadri diverso, quante immagini tenere e da che distanza caricarle
export function loadOrto(luogo, { elenco = RIQUADRI[luogo], quante = POSTI, vicino = CARICA } = {}) {
  // &orto=no: senza foto aeree, per misurare sul telefono quanto pesano
  if (!elenco || new URLSearchParams(globalThis.location?.search ?? '').get('orto') === 'no') return null;
  const vuota = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  vuota.needsUpdate = true;
  const NESSUNO = () => new THREE.Vector4(-1e7, -1e7, 1, 1);
  const posti = Array.from({ length: Math.min(quante, elenco.length) }, () => ({ r: null, t: { value: vuota }, q: { value: NESSUNO() } }));
  const rotti = new Set(), loader = new THREE.TextureLoader();
  const libera = p => {
    if (p.t.value !== vuota) p.t.value.dispose();
    p.r = null; p.t.value = vuota; p.q.value.copy(NESSUNO());
  };
  return {
    posti,
    libera() { posti.forEach(libera); },
    key: `orto${posti.length}`,
    uniforms: Object.fromEntries(posti.flatMap((p, i) => [[`tOrto${i}`, p.t], [`qOrto${i}`, p.q]])),
    update(x, z) {
      for (const p of posti) if (p.r && distanza(p.r, x, z) > SCARICA) libera(p);
      const vicini = elenco.filter(r => !rotti.has(r) && distanza(r, x, z) < vicino)
        .sort((a, b) => distanza(a, x, z) - distanza(b, x, z) || a.side - b.side).slice(0, posti.length);
      for (const r of vicini) {
        if (posti.some(p => p.r === r)) continue;
        // un posto vuoto, oppure quello con la foto che ora serve di meno
        const p = posti.find(p => !p.r) || posti.find(p => !vicini.includes(p.r));
        if (!p) break;
        libera(p);
        p.r = r;
        loader.load(r.url, t => {
          if (p.r !== r) { t.dispose(); return; }        // nel frattempo ci si è allontanati
          if (r.vuoti || telefono && t.image.width > 2048) t = ritocca(t, r.vuoti);
          t.colorSpace = THREE.SRGBColorSpace;
          t.flipY = false;
          t.anisotropy = 8;
          p.t.value = t;
          p.q.value.set(r.x, r.z, r.side, r.lato ?? r.side);
        }, undefined, () => { rotti.add(r); if (p.r === r) p.r = null; });
      }
    },
  };
}

// GLSL: ortoSample(p) dà il colore del punto p (x,z) e in "a" quanto è coperto.
// Dove due riquadri si sovrappongono vince il più piccolo, cioè il più nitido.
export function ortoGLSL(orto) {
  return orto.posti.map((_, i) => `uniform sampler2D tOrto${i};\nuniform vec4 qOrto${i};\n`).join('') + `
  vec4 ortoUno(sampler2D t, vec2 p, vec4 q) {
    vec2 u = (p - q.xy) / q.zw, b = min(u, 1.0 - u) * q.zw;
    vec4 c = texture2D(t, u);
    return vec4(c.rgb, c.a * clamp(min(b.x, b.y) / ${SFUMA.toFixed(1)}, 0.0, 1.0));
  }
  void ortoSopra(inout vec4 o, inout float nitido, vec4 a, float lato) {
    if (a.a <= 0.0) return;
    bool sopra = lato <= nitido;
    float su = sopra ? a.a : a.a * (1.0 - o.a), tot = a.a + o.a * (1.0 - a.a);
    o = vec4(mix(o.rgb, a.rgb, su / tot), tot);
    nitido = min(nitido, lato);
  }
  vec4 ortoSample(vec2 p) {
    vec4 o = vec4(0.0);
    float nitido = 1e9;
    ${orto.posti.map((_, i) => `ortoSopra(o, nitido, ortoUno(tOrto${i}, p, qOrto${i}), qOrto${i}.z);`).join('\n    ')}
    return o;
  }
`;
}

export const ortoUniforms = orto => orto.uniforms;
export const ortoKey = orto => orto.key;

// Per i tetti: dentro i riquadri il colore viene dalla foto, fuori resta quello di prima
export function ortoRoof(material, orto) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, ortoUniforms(orto));
    shader.vertexShader = 'varying vec2 vOrto;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vOrto = position.xz;');
    shader.fragmentShader = 'varying vec2 vOrto;\n' + ortoGLSL(orto) + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec4 o = ortoSample(vOrto);
        diffuseColor.rgb = mix(diffuseColor.rgb, o.rgb, o.a);
      }`);
  };
  material.customProgramCacheKey = () => ortoKey(orto) + key;
  return material;
}
