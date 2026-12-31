// Il mare che si muove: onde lunghe spinte dal vento, increspature nella luce, il cielo riflesso,
// schiuma sulle creste e risacca sulla riva. Qui la superficie resta piatta (colore e luce), così
// non copre mai rive, strade, moli e barche. Stesso calcolo in città, da lontano e sulla carta del
// Friuli, in metri del mondo, così passando da una all'altra il disegno continua.
import * as THREE from '../vendor/three.module.min.js';
import { vento, oggi } from './meteo.js';

export const MARE = '#4f93b8';

// l'orologio delle onde, condiviso: la scheda video lo rilegge a ogni fotogramma
export const tempo = { get value() {
  if (performance.now() - ultimo > 500) stato.avanza();
  return performance.now() / 1000 % 3600;
} };

// com'è il mare adesso, secondo il vento del meteo (js/meteo.js): forza 0..1, verso delle onde
// (coseno e seno della rotta, 0 gradi = vanno a nord) e cielo coperto 0..1. Senza meteo, o col
// «giorno sereno», il vento è quello leggero di sempre e il mare è appena mosso
const voluta = () => Math.max(0.2, Math.min(1, 0.2 + vento.ms / 14));
let ultimo = 0;
export const stato = {
  forza: { value: 0.4 }, coperto: { value: 0 }, pioggia: { value: 0 }, rotta: { value: new THREE.Vector2(1, 0) },
  // il mare si alza e si calma poco alla volta (alla partenza è subito com'è)
  avanza() {
    const t = performance.now(), q = ultimo ? Math.min(1, (t - ultimo) / 6000) : 1;
    ultimo = t;
    stato.forza.value += (voluta() - stato.forza.value) * q;
    stato.coperto.value += ((vento.coperto || 0) - stato.coperto.value) * q;
    stato.rotta.value.set(-vento.z, vento.x);
    stato.pioggia.value = Math.min(1, oggi.pioggia || 0);
  },
};
const v = n => n.toFixed(4);
const tinta = new THREE.Color(MARE);       // in lineare, come diffuseColor

// il cielo che l'acqua riflette: lo tiene aggiornato atmosfera() (js/meteo.js)
export const cielo = {
  orizzonte: { value: new THREE.Color('#cfdfea') }, zenit: { value: new THREE.Color().setRGB(0.20, 0.42, 0.74) },
  sole: { value: new THREE.Vector3(0.45, 0.62, 0.64).normalize() }, disco: { value: 1 },
};
// Il mare «ricco» della grafica in prova (li riempie js/grafica.js; a zero l'acqua è quella di sempre):
// la foto del cielo nell'acqua e, su PC, lo specchio vero di case, colline e barche.
// Le immagini sono le stesse della grafica (gHdrA in js/aria.js, gRiflesso in js/grafica.js): lo
// shader del suolo è al limite di 16 immagini di molte schede su Windows, oltre non viene disegnato
const RICCO = new URLSearchParams(globalThis.location?.search ?? '').get('prova') === 'grafica';
export const riflesso = {
  uRicco: { value: 0 }, uPelo: { value: 0 }, uSpecchioM: { value: new THREE.Matrix4() }, uSpecchioSi: { value: 0 },
  gHdrA: { value: null }, gRiflesso: { value: null },
  uFotoGiro: { value: 0 }, uFotoForza: { value: 0 }, uFotoTinta: { value: new THREE.Color(1, 1, 1) },
};
export const uniformiMare = () => {
  stato.avanza();
  return { uOnde: tempo, uForza: stato.forza, uCoperto: stato.coperto, uMarePioggia: stato.pioggia, uRotta: stato.rotta,
    uMareOrizzonte: cielo.orizzonte, uMareZenit: cielo.zenit, uMareSole: cielo.sole, uMareDisco: cielo.disco, ...riflesso };
};

// Le onde: poche e lunghe, tutte spinte dal vento, così si vedono arrivare.
// lunghezza (m), ampiezza (m), angolo rispetto al vento (rad)
export const TRENI = [[32, 0.40, 0], [20, 0.13, 0.32], [53, 0.13, -0.26]];
// (col vento forte le onde si alzano più in fretta; la stessa formula è in ALZATA qui sotto)
export const ampiezza = () => 0.2 + stato.forza.value * 1.55 + Math.max(0, stato.forza.value - 0.6) * 0.8;
export const ALZATA = '(0.2 + uForza * 1.55 + max(uForza - 0.6, 0.0) * 0.8)';
const passoOnda = k => Math.sqrt(9.81 * k) * 0.8;      // quanto in fretta corre la fase

// l'altezza in (x, z) al tempo t, per le barche: la stessa formula di treni() qui sotto
export function altezzaOnda(x, z, t) {
  const [c, s] = stato.rotta.value.toArray();
  let h = 0;
  TRENI.forEach(([lunga, a, angolo], i) => {
    const dx0 = Math.sin(angolo), dz0 = -Math.cos(angolo), dx = dx0 * c - dz0 * s, dz = dx0 * s + dz0 * c;
    const k = 6.2832 / lunga, lungo = (x * dx + z * dz) * k, largo = (z * dx - x * dz) * k;
    const f = lungo - t * passoOnda(k) + 0.7 * Math.sin(largo * 0.11 + i * 2.1);
    const onda = Math.sin(f), gruppo = 0.88 + 0.16 * Math.sin(lungo * 0.11 + largo * 0.17 - t * 0.17 + i * 1.7);
    h += a * gruppo * (onda + 0.2 * (onda * onda - 0.5));
  });
  return h;
}

export const ONDE_MARE = `
uniform float uForza, uCoperto, uMareDisco, uMarePioggia;
uniform vec2 uRotta;
uniform vec3 uMareOrizzonte, uMareZenit, uMareSole;
uniform float uRicco;
${RICCO ? `uniform float uPelo, uSpecchioSi, uFotoGiro, uFotoForza;
#ifndef G_HDR_A
#define G_HDR_A
uniform sampler2D gHdrA;
#endif
#ifndef G_RIFLESSO
#define G_RIFLESSO
uniform sampler2D gRiflesso;
#endif
uniform mat4 uSpecchioM;
uniform vec3 uFotoTinta;
// quello che l'acqua specchia nella direzione r: la foto del cielo (come in js/aria.js) e, sopra,
// l'immagine capovolta del posto, mossa dalle increspature
vec3 specchiato(vec2 p, vec3 r, vec2 pend, vec3 base) {
  if (uFotoForza > 0.0) {
    float v = 1.0 - clamp((90.0 - degrees(asin(clamp(r.y, 0.02, 1.0)))) / 95.0, 0.0, 0.999);
    vec3 c = min(texture2D(gHdrA, vec2(fract(atan(r.x, -r.z) / 6.2831853 + 0.5 + uFotoGiro), v)).rgb, vec3(0.97));
    c = c * c / (1.0 - c * c) * uFotoTinta;
    c = mix(c, 0.72 + 0.28 * (1.0 - exp(-(c - 0.72) / 0.28)), step(vec3(0.72), c));
    base = mix(base, c, uFotoForza);
  }
  if (uSpecchioSi > 0.0) {
    vec4 q = uSpecchioM * vec4(p.x, uPelo, p.y, 1.0);
    if (q.w > 0.0) {
      // l'increspatura allunga i riflessi soprattutto in verticale
      vec4 c = texture2D(gRiflesso, q.xy / q.w + clamp(pend, -0.5, 0.5) * vec2(0.025, 0.07));
      // veli e aloni sommati possono dare trasparenze oltre 1 e colori fuori scala: si tengono nei limiti
      float quanto = clamp(c.a, 0.0, 1.0);
      vec3 visto = clamp(c.rgb / max(quanto, 0.001), 0.0, 4.0);
      if (dot(visto, vec3(1.0)) >= 0.0) base = mix(base, visto, quanto * uSpecchioSi);
    }
  }
  return base;
}
` : 'vec3 specchiato(vec2 p, vec3 r, vec2 pend, vec3 base) { return base; }'}
float caosM(vec2 c) { return fract(sin(dot(mod(c, 289.0), vec2(127.1, 311.7))) * 43758.5453); }
float granaM(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(caosM(i), caosM(i + vec2(1, 0)), f.x), mix(caosM(i + vec2(0, 1)), caosM(i + vec2(1, 1)), f.x), f.y); }
// la stessa grana con la sua pendenza (y, z): serve a dare la forma alle increspature
vec3 granaD(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  float a = caosM(i), b = caosM(i + vec2(1, 0)), c = caosM(i + vec2(0, 1)), d = caosM(i + vec2(1, 1));
  return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y,
    du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx));
}
`;

// le onde lunghe: x = altezza, yz = pendenza. "passo" sono i metri coperti da un pixel (o i
// passi della maglia): un'onda troppo fitta per essere vista si spegne
export const TRENI_GLSL = `
vec3 treni(vec2 p, float passo) {
  vec3 r = vec3(0.0); vec2 d; float k, lungo, largo, f, s, g, peso;
${TRENI.map(([lunga, a, angolo], i) => {
    const k = 6.2832 / lunga, x = Math.sin(angolo), z = -Math.cos(angolo);
    return `  d = vec2(${v(x)} * uRotta.x - ${v(z)} * uRotta.y, ${v(x)} * uRotta.y + ${v(z)} * uRotta.x);
  k = ${k.toFixed(6)}; lungo = dot(p, d) * k; largo = (p.y * d.x - p.x * d.y) * k;
  f = lungo - uOnde * ${passoOnda(k).toFixed(6)} + 0.7 * sin(largo * 0.11 + ${v(i * 2.1)});
  s = sin(f); g = 0.88 + 0.16 * sin(lungo * 0.11 + largo * 0.17 - uOnde * 0.17 + ${v(i * 1.7)});
  peso = ${v(a)} * (1.0 - smoothstep(${v(lunga / 6)}, ${v(lunga / 2.5)}, passo));
  r += peso * g * vec3(s + 0.2 * (s * s - 0.5), d * (k * cos(f) * (1.0 + 0.4 * s)));`;
  }).join('\n')}
  return r;
}
`;

// Il colore dell'acqua: il suo (cupo al largo, verde dove è bassa), il cielo che riflette di
// più quanto più la si guarda di taglio, il luccichio del sole e la schiuma sulle creste.
// p = metri sull'acqua, pendio = pendenza delle onde lunghe, cresta = quanto si è in cima (-1..1),
// occhio = verso chi guarda, fondo = 0 riva bassa .. 1 largo
export const ACQUA_GLSL = `
// I frangenti: la cresta dell'onda lunga si rompe a tratti, il bianco parte dal filo della cresta e
// resta indietro in un merletto che si dirada. Viaggia con l'onda (stessa formula di treni()), così
// si vede arrivare. "quanto" 0..1; restituisce la schiuma in quel punto
float frangente(vec2 p, vec2 q, float quanto) {
  vec2 d = vec2(uRotta.y, -uRotta.x);      // il verso in cui vanno le onde: treno 0, angolo 0
  float k = ${(6.2832 / TRENI[0][0]).toFixed(6)}, lungo = dot(p, d) * k, largo = (p.y * d.x - p.x * d.y) * k;
  float f = lungo - uOnde * ${passoOnda(6.2832 / TRENI[0][0]).toFixed(6)} + 0.7 * sin(largo * 0.11);
  float fase = (1.5708 - f) / 6.28318 + 0.04 + (granaM(q * 0.23) - 0.5) * 0.07;
  float eta = fract(fase), quale = floor(fase);
  // quali tratti di quale onda si stanno rompendo
  float tratto = granaM(vec2(largo / k * 0.075 + quale * 17.3, quale * 7.1 + uOnde * 0.05));
  float rompe = smoothstep(0.92 - 0.34 * quanto, 1.04 - 0.32 * quanto, tratto);
  if (rompe <= 0.0) return 0.0;
  // schiuma a bolle: tre grane una sull'altra, che invecchiando si bucano e spariscono
  float bolle = granaM(q * vec2(1.3, 0.9) + vec2(uOnde * 0.35, 0.0)) * 0.45 + granaM(q * 3.7 - uOnde * 0.6) * 0.33 + granaM(q * 9.0 + uOnde * 0.9) * 0.22;
  float labbro = (1.0 - smoothstep(0.01, 0.035, eta)) * smoothstep(0.34, 0.62, bolle * 0.5 + granaM(q * vec2(0.45, 0.8) + uOnde * 0.2) * 0.5);
  float scia = (1.0 - smoothstep(0.03, 0.26, eta)) * smoothstep(0.48 + eta * 1.1, 0.62 + eta * 1.1, bolle);
  return rompe * max(labbro, scia * 0.8);
}
// la pioggia sull'acqua: cerchi che si aprono e si spengono
float cerchi(vec2 p) {
  float r = 0.0;
  for (int k = 0; k < 2; k++) {
    vec2 c = p * 1.6 + float(k) * 0.53, i = floor(c), f = fract(c) - 0.5;
    float caso = caosM(i + float(k) * 31.0), t = fract(uOnde * 1.4 + caso);
    vec2 fuori = f - (vec2(caosM(i + 3.1), caosM(i + 7.7)) - 0.5) * 0.5;
    float raggio = t * 0.3;
    r += (1.0 - smoothstep(0.0, 0.05, abs(length(fuori) - raggio))) * (1.0 - t) * step(1.0 - uMarePioggia, caosM(i + 11.0));
  }
  return r;
}
// da vicino le onde come sono, in fila nel vento; da lontano (e dall'alto) la stessa fila
// sembrerebbe rigata col righello: le creste si piegano, si spezzano e vanno a chiazze
// ("da" è il vettore dall'acqua all'occhio: conta la distanza, e ancora di più l'altezza)
vec3 onde(vec2 p, float passo, vec3 da) {
  float lontano = max(smoothstep(35.0, 130.0, length(da)), smoothstep(8.0, 45.0, da.y));
  vec3 vicine = treni(p, passo);
  if (lontano <= 0.0) return vicine;
  vec3 a = granaD(p / 63.0), b = granaD(p.yx / 41.0 + 19.0);
  vec2 storto = vec2(a.x - 0.5, b.x - 0.5) * 13.0 + (vec2(granaM(p / 17.0), granaM(p / 17.0 + 7.0)) - 0.5) * 7.0;
  float chiazza = smoothstep(0.2, 0.85, granaM(p / 71.0 + vec2(uOnde * 0.02, -uOnde * 0.03)));
  vec3 rotte = treni(p + storto, passo) * (0.12 + 0.5 * chiazza);
  // visto dall'alto il mare è soprattutto maretta minuta, nel verso del vento ma spezzata
  vec2 q = vec2(dot(p, uRotta), dot(p, vec2(-uRotta.y, uRotta.x))), g = vec2(0.0);
  g += granaD(q * vec2(0.07, 0.13) + vec2(0.0, uOnde * 0.33)).yz * vec2(0.07, 0.13) * 0.75 * (1.0 - smoothstep(3.0, 7.0, passo));
  g += granaD(mat2(0.87, 0.5, -0.5, 0.87) * q * 0.23 + uOnde * 0.5).yz * mat2(0.87, 0.5, -0.5, 0.87) * 0.23 * 0.34 * (1.0 - smoothstep(1.2, 3.0, passo));
  rotte.yz += (uRotta * g.x + vec2(-uRotta.y, uRotta.x) * g.y) * (0.35 + 0.9 * chiazza);
  return mix(vicine, rotte, lontano);
}
vec3 acqua(vec2 p, vec2 pendio, float cresta, vec3 occhio, float passo, float fondo, float aperto) {
  // le increspature seguono il vento: piccole, irregolari, solo nella luce
  vec2 q = vec2(dot(p, uRotta), dot(p, vec2(-uRotta.y, uRotta.x))), g = vec2(0.0);
  float mosso = 0.45 + 0.75 * uForza;
  g += granaD(q * vec2(0.17, 0.21) + vec2(0.0, uOnde * 0.55)).yz * vec2(0.17, 0.21) * 0.36 * (1.0 - smoothstep(1.5, 4.0, passo));
  g += granaD(mat2(0.87, 0.5, -0.5, 0.87) * q * 0.56 + vec2(7.3, uOnde * 1.2)).yz * mat2(0.87, 0.5, -0.5, 0.87) * 0.56 * 0.17 * (1.0 - smoothstep(0.5, 1.4, passo));
  g += granaD(mat2(0.82, -0.57, 0.57, 0.82) * q * 1.45 + vec2(uOnde * 1.9, 3.1)).yz * mat2(0.82, -0.57, 0.57, 0.82) * 1.45 * 0.075 * (1.0 - smoothstep(0.17, 0.5, passo));
  g += granaD(q * 3.4 + vec2(uOnde * 0.9, uOnde * 3.2)).yz * 0.035 * (1.0 - smoothstep(0.07, 0.2, passo));
  g *= mosso;
  vec2 pend = pendio + uRotta * g.x + vec2(-uRotta.y, uRotta.x) * g.y;
  vec3 n = normalize(vec3(-pend.x, 1.0, -pend.y));
  float diretto = max(dot(n, occhio), 0.0);
  float specchio = 0.02 + 0.98 * pow(1.0 - diretto, 5.0);
  vec3 r = reflect(-occhio, n);
  r.y = abs(r.y);
  vec3 riflesso = mix(uMareOrizzonte, uMareZenit, pow(r.y, 0.45));
  if (uRicco > 0.0) {
    riflesso = specchiato(p, r, pend, riflesso);
    specchio = clamp(specchio * 1.5 + 0.07, 0.0, 1.0);
    riflesso *= vec3(0.74, 0.9, 1.06);
  }
  float luce = clamp(dot(uMareOrizzonte, vec3(0.3, 0.55, 0.15)) * 1.45, 0.06, 1.0);
  // il corpo dell'acqua, con la luce che passa attraverso le creste
  vec3 corpo = mix(vec3(0.045, 0.165, 0.150), vec3(0.006, 0.066, 0.115), fondo);
  float sole = max(dot(n, uMareSole), 0.0);
  corpo *= (0.75 + 0.4 * sole) * (1.0 + 0.45 * clamp(cresta, -1.0, 1.0));     // cupo nel cavo, chiaro in cresta
  corpo += vec3(0.010, 0.110, 0.100) * max(cresta, 0.0) * (1.0 - diretto * 0.5);
  corpo = mix(corpo, vec3(dot(corpo, vec3(0.3, 0.5, 0.2))) * vec3(0.8, 1.0, 1.1), uCoperto * 0.6) * luce;
  vec3 col = mix(corpo, riflesso, clamp(specchio, 0.0, 0.92));
  // il sole che brilla
  float verso = max(dot(r, uMareSole), 0.0);
  // (a scintille, non a macchie: brilla solo qualche faccetta alla volta)
  float scintille = mix(2.2 * smoothstep(0.3, 0.6, granaM(mat2(0.8, 0.6, -0.6, 0.8) * q * 7.0 + vec2(uOnde * 2.3, uOnde * 3.7)) * granaM(q * 11.0 - uOnde * 3.1)), 0.4, smoothstep(0.04, 0.25, passo));
  col += vec3(1.0, 0.9, 0.72) * (pow(verso, 500.0) * 0.75 * scintille + pow(verso, 120.0) * 0.06) * uMareDisco * (1.0 - uCoperto);
  // col sole basso, la strada d'oro sull'acqua
  col += vec3(1.0, 0.62, 0.25) * pow(verso, 60.0) * 0.28 * uRicco * uMareDisco * (1.0 - uCoperto) * (1.0 - smoothstep(0.08, 0.45, uMareSole.y));
  // col vento le creste si rompono in schiuma
  float forte = smoothstep(0.55, 0.95, uForza);
  if (forte > 0.0) {
    float bianco = smoothstep(0.55, 0.95, cresta) * forte
      * smoothstep(0.45, 0.75, granaM(q * vec2(0.35, 0.8) - vec2(0.0, uOnde * 0.4)) * 0.6 + granaM(q * 2.3 + uOnde * 0.5) * 0.4)
      * (1.0 - smoothstep(1.0, 4.0, passo));
    col = mix(col, vec3(0.80, 0.85, 0.87) * luce, bianco * 0.85);
  }
  // le creste si rompono già col vento moderato, a tratti; in burrasca quasi tutte
  float rompe = smoothstep(0.34, 0.95, uForza) * aperto;
  if (rompe > 0.0 && passo < 6.0)
    col = mix(col, vec3(0.86, 0.90, 0.91) * luce, clamp(frangente(p, q, rompe), 0.0, 1.0) * 0.85 * (1.0 - smoothstep(2.0, 6.0, passo)));
  if (uMarePioggia > 0.01 && passo < 0.12)
    col += vec3(0.35, 0.42, 0.46) * cerchi(p) * luce * (1.0 - smoothstep(0.05, 0.12, passo));
  return col;
}
`;

// aggiunge le onde a un materiale: "tutto" se è tutto mare, altrimenti solo dove il colore
// è quello del mare (il suolo dipinto, la carta). La superficie resta piatta: le onde sono
// nella luce, e quella in rilievo attorno alle barche (js/onde.js) è la stessa
// "laguna": a nord di questa z (coordinate della città) l'acqua è riparata e le onde si spengono
// "riva": è il suolo di una città. Nella grafica in prova, dove il colore del mare sale sopra il
// livello del mare (il terreno che risale verso la costa) si disegnano scogli e non acqua, con un
// filo di schiuma sulla battigia: mare e terraferma si devono distinguere
export function ondeggia(material, tutto = false, laguna = null, riva = false) {
  const prima = material.onBeforeCompile, chiave = material.customProgramCacheKey.call(material);
  material.onBeforeCompile = (shader, renderer) => {
    prima.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniformiMare());
    shader.vertexShader = (laguna === null ? '' : 'varying float vZ;\n') + 'varying vec3 vOnda;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vOnda = (modelMatrix * vec4(transformed, 1.0)).xyz;' + (laguna === null ? '' : ' vZ = transformed.z;'));
    // il passo si misura fuori dal se: dentro un ramo le derivate non sono affidabili
    const quanto = tutto ? '1.0' : `1.0 - smoothstep(0.06, 0.13, distance(diffuseColor.rg / max(diffuseColor.b, 0.001), vec2(${v(tinta.r / tinta.b)}, ${v(tinta.g / tinta.b)})))`;
    shader.fragmentShader = (laguna === null ? '' : 'varying float vZ;\n') + 'varying vec3 vOnda;\nuniform float uOnde;\n' + ONDE_MARE + TRENI_GLSL + ACQUA_GLSL
      + shader.fragmentShader.replace('#include <opaque_fragment>', `
      {
        float passo = max(length(dFdx(vOnda.xz)), length(dFdy(vOnda.xz)));
        float mare = ${tutto ? '1.0' : `diffuseColor.b > 0.2 ? ${quanto} : 0.0`};
        if (mare > 0.0) {
          float calma = ${laguna === null ? '1.0' : `0.08 + 0.92 * smoothstep(${v(laguna - 250)}, ${v(laguna)}, vZ)`};
          float amp = ${ALZATA} * calma;
          vec3 o = onde(vOnda.xz, passo, cameraPosition - vOnda) * amp;
          vec3 col = acqua(vOnda.xz, o.yz, o.x / (0.55 * max(amp, 0.3)), normalize(cameraPosition - vOnda), passo, 0.75, calma);
          // molto da lontano torna il colore della carta
          col = mix(col, vec3(${v(tinta.r)}, ${v(tinta.g)}, ${v(tinta.b)}) * (0.9 + 0.2 * granaM(vOnda.xz / 190.0)) * clamp(dot(uMareOrizzonte, vec3(0.3, 0.55, 0.15)) * 1.45, 0.06, 1.0), smoothstep(6.0, 45.0, passo));
          outgoingLight = mix(outgoingLight, col, mare);
          ${riva && RICCO ? `if (uRicco > 0.0) {
            float alto = vOnda.y - uPelo, asciutto = smoothstep(0.12, 0.45, alto);
            float chiaro = clamp(dot(uMareOrizzonte, vec3(0.3, 0.55, 0.15)) * 1.45, 0.06, 1.0);
            // da lontano la grana si spegne, sennò sfarfalla
            float g = mix(0.5, granaM(vOnda.xz * 0.9) * 0.6 + granaM(vOnda.xz * 3.7) * 0.4, 1.0 - smoothstep(0.3, 2.0, passo));
            vec3 scoglio = mix(vec3(0.055, 0.047, 0.037), vec3(0.21, 0.175, 0.13), g) * chiaro;
            outgoingLight = mix(outgoingLight, scoglio, asciutto * mare);
            float filo = smoothstep(0.03, 0.07, alto) * (1.0 - smoothstep(0.09, 0.17, alto));
            filo *= 0.3 + 0.45 * granaM(vOnda.xz * 1.3 + vec2(uOnde * 0.6, uOnde * 0.4));
            outgoingLight = mix(outgoingLight, vec3(0.82, 0.86, 0.86) * chiaro, filo * mare);
          }` : ''}
        }
      }
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `onde${tutto ? 1 : 0}-${laguna}-${riva ? 1 : 0}-${chiave}`;
  return material;
}

// La risacca: una striscia sull'acqua lungo la riva. uv.x sono i metri lungo la riva,
// uv.y va da 0 (riva) a 1 (al largo).
export function materialeRisacca() {
  const material = new THREE.MeshLambertMaterial({ color: '#f2f7f6', transparent: true, depthWrite: false,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  material.defines = { USE_UV: '' };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniformiMare());
    shader.fragmentShader = 'uniform float uOnde;\n' + ONDE_MARE + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        float s = vUv.x, d = vUv.y;
        float g = granaM(vec2(s / 3.1, d * 3.0 - uOnde * 0.5)), h = granaM(vec2(s * 1.7, d * 7.0 + uOnde * 0.7));
        // le lingue di schiuma che arrivano una dopo l'altra, e il filo bianco sulla battigia
        float onda = fract(d * 1.3 + uOnde * 0.23 + granaM(vec2(s / 13.0, 0.5)) * 0.9);
        float lingua = smoothstep(0.62, 0.86, onda) * (1.0 - smoothstep(0.9, 1.0, onda)) * (1.0 - d);
        float filo = (1.0 - smoothstep(0.05, 0.2 + 0.1 * sin(uOnde * 1.4 + s * 0.21), d));
        diffuseColor.a = clamp(max(lingua, filo * 0.9) * (0.35 + 0.9 * g) * (0.6 + 0.6 * h), 0.0, 0.95);
      }`);
  };
  material.customProgramCacheKey = () => 'risacca';
  return material;
}
