// Facciate nuove, per ora solo in prova: friuli.html?prova=facciate (oppure &facciate=si insieme
// a un'altra prova). Senza il parametro non cambia nulla. Ogni casa di Udine riceve un tipo
// (js/facciate-tipi.js) e da lì finestre, colori, materiale del muro, balconi, cornicione, gronda
// e pluviali; sempre gli stessi per la stessa casa. Le piante non si toccano, e restano com'erano
// gli edifici con foto vere, i monumenti e le case fatte a mano. Vedi FACCIATE.md.
// &zona=tutta: tutta Udine invece delle sole due zone di prova.
import * as THREE from '../vendor/three.module.min.js';
import { Mesh, rgb } from './geom.js';
import { pila, STRATO, GRANE, METRI } from './facciate-strati.js';
import { classifica, contesto, seme, dado } from './facciate-tipi.js';
import { covered } from './photos.js';
import { porticoCuts, continues, kept, PORTICI, DEPTH } from './portici.js';
import { arcadeRun } from './landmarks.js';
import { contact, sills, weather } from './patina.js';
import { cielo } from './mare.js';

const query = new URLSearchParams(globalThis.location?.search ?? '');
export const FACCIATE = query.get('prova') === 'facciate' || query.get('facciate') === 'si';
const TUTTA = query.get('zona') === 'tutta';
const TELEFONO = globalThis.matchMedia?.('(pointer: coarse)').matches;
// le zone di prova [x0, z0, x1, z1] in metri da Piazza Libertà (x verso est, z verso sud)
export const ZONE = [
  [-520, -120, 130, 480],        // centro, a sud e a ovest del Castello
  [-1500, 300, -1100, 700],      // fuori dal centro, per villette e condomini
];
export const VICINO = 260;       // oltre, balconi, davanzali e pluviali non si disegnano

const CLASSI = !FACCIATE ? null : await fetch('data/classi-udine.json')
  .then(r => r.ok ? r.json() : null).catch(() => null);

// ---- tavolozze (colori d'uso comune in Friuli, scelti a occhio: non è un piano del colore)
const INTONACI = {
  centro: ['#f0d3a4', '#eab08a', '#f7e7c4', '#de9274', '#f6d98f', '#f1e6d8', '#dcbb98', '#e8b9a6', '#c9785c', '#ecd0b4', '#d8c39a', '#b96a52', '#efdcae', '#cfae8a', '#e3c7c0', '#c8b9a0', '#d9a860', '#f4ead0'],
  borgo: ['#e9d3b0', '#d9b596', '#efe0c2', '#c99a7e', '#d8cfbb', '#e6c38d', '#cbd0c0', '#e2b9a8', '#f1ead9', '#b9a58a', '#dfae72', '#c7c3b8'],
  villetta: ['#f4ecd8', '#f7dfae', '#f1c9ae', '#dfe6d4', '#f3f0ea', '#e8d2a6', '#d9e2e6', '#efd3c4', '#f8e6b8', '#e3e0d6', '#e7a979'],
  condominio: ['#e6e1d6', '#d9cfbd', '#cfd3d4', '#e9dcc0', '#d6b9a0', '#c9c2b2', '#efe9df', '#c6cdc2', '#dcc7a8'],
  moderno: ['#eceae6', '#cfd2d4', '#b9bec2', '#e6e2da', '#9fa6ab'],
  capannone: ['#d7d8d6', '#c4c8cb', '#d9d2c2', '#b9c0c4', '#cfc8ba'],
  rurale: ['#d8c6a4', '#cdbb9c', '#e0d2b4', '#bfae92'],
};
const MATTONI = ['#b4674a', '#a35a44', '#c07a56', '#96533f'];
const CLINKER = ['#a9624a', '#8c5a48', '#b88a66', '#8f8a84'];
const SASSI = ['#cabfa8', '#d5cbb6', '#bcb3a2'];
const SCURI = ['#46654a', '#5d7a55', '#6d4a33', '#8a6142', '#4f6b80', '#74808a', '#8b3f36', '#35383c', '#9c8f72', '#e4ddcd', '#5f8a7e'];
const TAPPARELLE = ['#d9d4c6', '#b9b2a2', '#8a7a66', '#6f7b62', '#eceae4', '#9a9ea2', '#7a5a42'];
const TENDE = ['#8e2f2b', '#2f5a48', '#24415f', '#b98b2e', '#e3d9c2', '#4a4a4e', '#a5502f'];
const PIETRE = ['#e6e0d2', '#d8d2c4', '#cfc9bd', '#efe9dc', '#bfb8aa'];   // pietra bianca, piacentina, stucco
const GRONDE = ['#6e4a38', '#8f9598', '#5d4335', '#7f8284'];              // rame brunito, lamiera
const FERRO = ['#3a3d40', '#2c2f2d', '#4a3b32', '#6c7175'];

const G = STRATO;
// vari = quante versioni ha il disegno (aperto, accostato, chiuso), cieche = decimi di campate senza finestra
const F = (strato, vari = 1, davanzale = false) => ({ strato, vari, davanzale });
const STORICO = F(G.storico0, 3, true), BORGO = F(G.borgo0, 3), TAPP = F(G.tapp0, 3), LARGA = F(G.larga0, 3);

const esa = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

// La "ricetta" di una casa: tutte le scelte, dal suo seme
export function ricetta(tipo, rnd, { alta, centro }) {
  const uno = lista => lista[rnd() * lista.length | 0];
  const r = {
    tipo, campata: 3.2, grana: GRANE.intonaco, muro: uno(INTONACI.centro), scuri: uno(SCURI), pietra: uno(PIETRE),
    piani: STORICO, nobile: null, ultimo: null, terra: [F(G.inferriata)], porta: G.portone, negozi: [F(G.vetrina), F(G.tenda), F(G.bottega)],
    cieche: 0, balconi: null, ferro: uno(FERRO), gronda: uno(GRONDE), cornicione: 2, marcapiano: true, pluviali: true,
    eta: rnd() ** 1.6, portafinestra: G.portafinestra, scuroDi: null,
  };
  switch (tipo) {
    case 'palazzo':
      r.campata = 3 + rnd() * 0.7;
      r.pietra = uno(PIETRE);
      r.piani = rnd() < 0.5 ? STORICO : F(G.signorile, 1, true);
      r.nobile = uno([F(G.nobile0, 1, true), F(G.nobile1, 1, true), F(G.arco)]);
      r.ultimo = rnd() < 0.45 ? F(G.solaio0) : null;
      r.terra = [F(rnd() < 0.6 ? G.bugnato : G.inferriata)];
      r.balconi = rnd() < 0.6 ? 'centrale' : null;
      break;
    case 'storico':
      r.campata = 2.7 + rnd() * 1;
      r.piani = rnd() < 0.86 ? STORICO : F(G.arco);
      r.nobile = rnd() < 0.3 ? uno([F(G.nobile0, 1, true), F(G.arco)]) : null;
      r.ultimo = rnd() < 0.3 ? F(rnd() < 0.5 ? G.solaio0 : G.solaio1) : null;
      r.terra = [F(G.inferriata), F(G.porta)];
      r.porta = rnd() < 0.65 ? G.portone : G.porta;
      r.balconi = rnd() < 0.2 ? 'centrale' : null;
      r.cornicione = rnd() < 0.7 ? 2 : 1;
      r.marcapiano = rnd() < 0.6;
      break;
    case 'borgo':
      r.campata = 2.8 + rnd() * 1.1;
      r.muro = uno(INTONACI.borgo);
      r.piani = rnd() < 0.82 ? BORGO : F(G.semplice);
      r.ultimo = rnd() < 0.3 ? F(G.solaio1) : null;
      r.terra = [F(G.inferriata), F(G.porta), F(G.borgo2)];
      r.porta = G.porta;
      r.cieche = 1;
      r.balconi = rnd() < 0.08 ? 'centrale' : null;
      r.cornicione = 1;
      r.marcapiano = rnd() < 0.2;
      if (rnd() < 0.07) { r.grana = GRANE.mattoni; r.muro = uno(MATTONI); }
      r.eta = 0.25 + 0.75 * rnd();
      break;
    case 'villetta':
      r.campata = 3.4 + rnd() * 1.2;
      r.muro = uno(INTONACI.villetta);
      r.scuri = uno(rnd() < 0.5 ? SCURI : TAPPARELLE);
      r.piani = rnd() < 0.55 ? F(G.villa0, 2) : TAPP;
      r.terra = [r.piani, F(G.garage)];
      r.porta = G.porta;
      r.negozi = null;
      r.cieche = 2;
      r.balconi = rnd() < 0.5 ? 'uno' : null;
      r.cornicione = 0; r.marcapiano = false;
      r.eta *= 0.6;
      break;
    case 'condominio':
      r.campata = 3.1 + rnd() * 0.9;
      r.muro = uno(INTONACI.condominio);
      r.scuri = uno(TAPPARELLE);
      r.piani = rnd() < 0.6 ? TAPP : LARGA;
      r.terra = [r.piani, F(G.garage)];
      r.porta = G.ingresso;
      r.cieche = 1;
      r.balconi = uno(['continui', 'alterni', 'alterni', 'continui', null]);
      r.cornicione = rnd() < 0.3 ? 1 : 0; r.marcapiano = rnd() < 0.45;
      r.pietra = uno(['#d8d5ce', '#bdbab2', '#e8e5de']);
      if (rnd() < 0.2) { r.grana = GRANE.clinker; r.muro = uno(CLINKER); }
      break;
    case 'direzionale':
      r.campata = 3.4;
      r.muro = uno(INTONACI.moderno);
      r.piani = rnd() < 0.6 ? F(G.nastro) : F(G.vetrata);
      r.terra = [F(G.vetrina), F(G.ingresso)];
      r.porta = G.ingresso;
      r.cornicione = 0; r.marcapiano = false; r.pluviali = false;
      r.pietra = '#b9bcbf'; r.scuri = '#44525e';
      r.eta *= 0.4;
      break;
    case 'pubblico':
      r.campata = 3.8 + rnd() * 0.6;
      r.muro = uno(['#e9d8b4', '#d9a98c', '#efe7d3', '#d6d0c0', '#e0c391']);
      r.piani = F(G.pubblico);
      r.terra = [F(G.pubblico)];
      r.porta = G.ingresso;
      r.negozi = null;
      r.cornicione = 1;
      break;
    case 'capannone':
      r.campata = 5.5 + rnd() * 1.5;
      r.muro = uno(INTONACI.capannone);
      r.scuri = uno(['#5f6b73', '#3f5f7a', '#8a8f93', '#8d4038']);
      r.piani = F(G.pannelli);
      r.ultimo = F(G.lucernari);
      r.terra = [F(G.pannelli), F(G.pannelli), F(G.carraio)];
      r.porta = G.carraio;
      r.negozi = null;
      r.cornicione = 0; r.marcapiano = false;
      r.pietra = '#aeb3b6';
      break;
    case 'annesso':
      r.campata = 3.4;
      r.muro = uno(INTONACI.borgo);
      r.piani = F(G.cieca);
      r.terra = [F(G.cieca), F(G.cieca), F(G.semplice)];
      r.porta = rnd() < 0.5 ? G.garage : G.porta;
      r.negozi = null;
      r.cornicione = 0; r.marcapiano = false; r.pluviali = false;
      r.eta = 0.3 + 0.7 * rnd();
      break;
    case 'rurale':
      r.campata = 3.6 + rnd();
      r.grana = rnd() < 0.55 ? GRANE.pietra : rnd() < 0.5 ? GRANE.mattoni : GRANE.intonaco;
      r.muro = r.grana === GRANE.mattoni ? uno(MATTONI) : r.grana === GRANE.pietra ? uno(SASSI) : uno(INTONACI.rurale);
      r.piani = F(G.rurale);
      r.ultimo = rnd() < 0.7 ? F(G.fienile) : null;
      r.terra = [F(G.rurale), F(G.porta)];
      r.porta = G.portone;
      r.negozi = null;
      r.cieche = 3;
      r.cornicione = 1; r.marcapiano = false;
      r.pietra = '#c9bfa9';
      r.eta = 0.45 + 0.55 * rnd();
      break;
  }
  if (!centro) r.negozi = null;
  if (alta < 5.2) r.balconi = null;
  return r;
}

// ---- forme con le informazioni in più che servono al materiale
class Forme extends Mesh {
  constructor() { super(); this.info = []; this.sc = []; this.pt = []; this.stato = [G.pieno, 0, 0, 1]; this.scuri = [128, 128, 128, 0]; this.pietra = [220, 215, 205]; }
  casa(r, s) {
    this.scuri = [...esa(r.scuri), Math.round(r.eta * 255)];
    this.pietra = esa(r.pietra);
    this.n = (s % 997) / 997;
    this.grana = r.grana;
  }
  // il disegno per i prossimi triangoli
  usa(faccia, cieche = 0, grana = this.grana) {
    const f = typeof faccia === 'number' ? { strato: faccia, vari: 1 } : faccia;
    this.stato = [f.strato, grana, this.n, f.vari + 10 * cieche];
    return this;
  }
  tri(a, b, c, color, uv, colors) {
    super.tri(a, b, c, color, uv, colors);
    for (let i = 0; i < 3; i++) { this.info.push(...this.stato); this.sc.push(...this.scuri); this.pt.push(...this.pietra); }
  }
  build(material) {
    const m = super.build(material), g = m.geometry;
    const libera = function () { this.array = null; };
    for (const [nome, a] of [['aInfo', new THREE.Float32BufferAttribute(this.info, 4)], ['aScuri', new THREE.Uint8BufferAttribute(this.sc, 4, true)], ['aPietra', new THREE.Uint8BufferAttribute(this.pt, 3, true)]]) {
      a.onUpload(libera);
      g.setAttribute(nome, a);
    }
    return m;
  }
}

function materiale(textures) {
  const tela = pila(textures);
  // PBR (ruvidezza per materiale) sul computer; sul telefono il materiale leggero del resto della città
  const m = TELEFONO ? new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.95, metalness: 0 });
  const uniformi = {
    tFac: { value: tela }, fMetri: { value: METRI }, fCielo: cielo.orizzonte, fZenit: cielo.zenit,
  };
  m.userData.tela = tela;
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniformi);
    shader.vertexShader = `attribute vec3 color, aPietra;
      attribute vec4 aInfo, aScuri;
      varying vec2 fUv, fMet;
      varying vec3 fMuro, fScuri, fPietra;
      varying vec4 fInfo;
      varying float fEta;
      ` + shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      fUv = uv; fInfo = aInfo; fEta = aScuri.a;
      fMuro = color; fScuri = pow(aScuri.rgb, vec3(2.2)); fPietra = pow(aPietra, vec3(2.2));
      float piano = length(normal.xz);
      fMet = piano < 0.05 ? position.xz : vec2(dot(position.xz, vec2(normal.z, -normal.x)) / piano, position.y);`);
    shader.fragmentShader = `uniform highp sampler2DArray tFac;
      uniform float fMetri[4];
      uniform vec3 fCielo, fZenit;
      varying vec2 fUv, fMet;
      varying vec3 fMuro, fScuri, fPietra;
      varying vec4 fInfo;
      varying float fEta;
      float fCaso(vec2 p) { p = fract(p * vec2(0.3183, 0.3678)) + dot(p, p.yx * 0.0012); return fract(sin(dot(p, vec2(12.99, 78.23))) * 437.58); }
      float fVetro = 0.0, fAlto = 0.0;
      ` + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec2 casella = floor(fUv + 1e-4) + floor(fInfo.z * 997.0 + 0.5) * vec2(0.37, 0.71);
        float cieche = floor(fInfo.w / 10.0 + 0.01), varianti = fInfo.w - 10.0 * cieche;
        float strato = floor(fInfo.x + 0.5), h = fCaso(casella);
        // scuri aperti, accostati o chiusi: finestra per finestra
        if (varianti > 1.5) strato += h < 0.7 ? 0.0 : h < 0.87 || varianti < 2.5 ? 1.0 : 2.0;
        if (cieche > 0.5 && fCaso(casella + 41.0) < cieche * 0.1) strato = ${G.cieca}.0;
        vec4 t = texture(tFac, vec3(fUv, strato));
        ${/* le derivate restano quelle di fUv: nessuna riga sui cambi di disegno */ ''}
        if (strato == ${G.ringhiera}.0 && t.r < 0.3) discard;
        int g = int(fInfo.y + 0.5);
        float grana = texture(tFac, vec3(fMet / fMetri[g], float(${tela.userData.primaGrana} + g))).r;
        float pietra = max(0.0, 1.0 - t.g - t.b - t.a);
        float luce = pow(t.r * ${(255 / 212).toFixed(4)}, 2.2);
        float muro = pow(grana * ${(255 / 212).toFixed(4)}, 2.2);
        vec3 cielo = vec3(0.035, 0.05, 0.072) * (0.6 + 0.9 * fCaso(casella + 7.0));
        diffuseColor.rgb = luce * (t.g * fMuro * muro + t.b * fScuri + t.a * cielo + pietra * fPietra * mix(1.0, muro, 0.35));
        // invecchiamento: tinta che sbiadisce e si sporca, di più sulle case vecchie
        float chiazza = fCaso(floor(fMet * 0.7) + 3.0);
        float sporco = fEta * (t.g + pietra * 0.6);
        float grigio = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grigio) * vec3(0.95, 0.93, 0.88), 0.28 * sporco);
        diffuseColor.rgb *= 1.0 - 0.05 * sporco * chiazza;
        fVetro = t.a;
        // quanto sporge: serve al rilievo
        fAlto = (t.g + pietra * 1.6 + t.b * 1.3) * 0.022 + (t.g * grana) * 0.012 + t.r * 0.012;
      }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(0.95, 0.25, fVetro);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        float vicino = 1.0 - smoothstep(20.0, 70.0, length(vViewPosition));
        if (vicino > 0.0) {
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 gr = sign(det) * (dFdx(fAlto) * r1 + dFdy(fAlto) * r2) * vicino;
          normal = normalize(abs(det) * normal - gr);
        }
      }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        // di notte si accende una finestra su quattro (le vetrine quasi tutte), ognuna col suo colore
        vec2 casella = floor(fUv + 1e-4) + floor(fInfo.z * 997.0 + 0.5) * vec2(0.37, 0.71);
        float vetrina = step(${G.vetrina}.0 - 0.5, fInfo.x) * step(fInfo.x, ${G.bottega}.0 + 0.5);
        float acceso = step(fCaso(casella + 19.0), mix(0.27, 0.75, vetrina));
        vec3 tinta = mix(vec3(1.0, 0.82, 0.6), vec3(0.8, 0.9, 1.1), step(0.85, fCaso(casella + 5.0)));
        totalEmissiveRadiance *= fVetro * acceso * tinta * (0.6 + 0.7 * fCaso(casella + 2.0));
      }`)
      .replace('#include <opaque_fragment>', `
      if (fVetro > 0.01) {
        vec3 v = normalize(vViewPosition);
        vec3 r = inverseTransformDirection(reflect(-v, normal), viewMatrix);
        float fresnel = 0.07 + 0.6 * pow(1.0 - clamp(abs(dot(normal, v)), 0.0, 1.0), 3.0);
        outgoingLight = mix(outgoingLight, mix(fCielo * 0.55, fZenit, smoothstep(0.0, 0.6, r.y)), fVetro * fresnel);
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `facciate-${TELEFONO ? 't' : 'c'}`;
  return weather(m);
}

export class Facciate {
  constructor(city, textures, photos) {
    this.city = city;
    this.materiale = materiale(textures);
    this.foto = photos;
    this.documentati = new Set(photos.map(e => e.edificio));
    this.indice = new Map(city.buildings.map((b, i) => [b, i]));
    this.vicini = contesto(city.buildings);
    this.fatte = new WeakMap();
  }

  nuove() { return new Forme(); }

  // le finestre di questa casa, per le pareti che le disegna js/world.js (tetti veri)
  finestre(M, r) {
    M.facciata.casa(r, r.seme);
    return M.facciata.usa(r.piani, r.cieche);
  }

  // La ricetta della casa, o null se deve restare com'è
  di(b) {
    let r = this.fatte.get(b);
    if (r !== undefined) return r;
    r = this.calcola(b);
    this.fatte.set(b, r);
    return r;
  }

  calcola(b) {
    const i = this.indice.get(b), ring = b.rings[0], x = ring[0], z = ring[1];
    // monumenti, case fatte a mano e documentate: non si toccano
    if (i === undefined || b.landmark || b.own || b.skip || b.style || b.tinta || b.kind === 1 || this.city.redHouse === b || this.documentati.has(i)) return null;
    if (!TUTTA && !ZONE.some(([a, c, d, e]) => x >= a && x < d && z >= c && z < e)) return null;
    if (this.fotografata(b)) return null;
    const s = seme(x, z), rnd = dado(s), dist = Math.hypot(x, z), alta = b.h <= 22 ? b.h - 1.6 : b.h;
    const classe = CLASSI?.nomi[CLASSI.edifici[i]];
    const { tipo, certo } = classifica(b, { classe, alta, dist, ...this.vicini(b) }, rnd);
    if (tipo === 'chiesa') return null;
    const r = ricetta(tipo, rnd, { alta, centro: dist < 650 });
    if (b.colore) r.muro = b.colore;                 // il colore ricavato dalle foto vince sulla tavolozza
    return { ...r, vero: b.misurato && b.colore, seme: s, certo, indice: i, alta, centro: dist < 650 };
  }

  // Nei dati un isolato intero è spesso un edificio solo, mentre davvero sono più case affiancate:
  // un fronte lungo di case del centro o di borgo si divide in tratti, ognuno con la sua facciata
  case_(r, i, len) {
    if (!['storico', 'borgo', 'palazzo'].includes(r.tipo) || len < (r.tipo === 'palazzo' ? 34 : 20)) return null;
    const rnd = dado(r.seme ^ Math.imul(i + 1, 2654435761)), passo = r.tipo === 'borgo' ? 9 : r.tipo === 'storico' ? 13 : 22;
    const pesi = Array.from({ length: Math.max(2, Math.round(len / passo)) }, () => 0.65 + 0.7 * rnd());
    const somma = pesi.reduce((a, b) => a + b);
    let fin = 0;
    return pesi.map((peso, n) => {
      const da = fin;
      fin += peso / somma;
      const s = (rnd() * 4294967296) >>> 0, d = dado(s), p = d();
      const tipo = r.tipo === 'borgo' ? (p < 0.75 ? 'borgo' : 'storico') : r.tipo === 'storico' ? (p < 0.65 ? 'storico' : p < 0.85 ? 'borgo' : 'palazzo') : (p < 0.55 ? 'palazzo' : 'storico');
      return { da, a: n === pesi.length - 1 ? 1 : fin, r: { ...ricetta(tipo, d, r), ...(r.vero && { muro: r.vero }), seme: s, intero: true } };
    });
  }

  fotografata(b) {
    return b.rings.some(r => {
      for (let i = 0; i < r.length; i += 2) {
        const j = (i + 2) % r.length;
        const p = { x: r[i], y: r[i + 1] }, q = { x: r[j], y: r[j + 1] };
        if (covered(this.foto, p, q) || covered(this.foto, q, p)) return true;
      }
      return false;
    });
  }

  /**
   * Un lato di muro, da p a q (THREE.Vector2). Il tetto e tutto ciò che sta sopra "top" li fa world.js.
   * foro: il muro con i varchi delle strade, di world.js
   */
  lato(M, b, r, { k, i, p, q, ground, top, floors, hi, foro, floorAt, dist, portico, falda, tratto }) {
    const city = this.city, muri = M.facciata, D = M.dettaglio;
    const len = p.distanceTo(q);
    if (len < 0.05) return;
    const parti = !r.intero && !portico && k === 0 && this.case_(r, i, len);
    if (parti) {
      for (const { da, a, r: casa } of parti)
        this.lato(M, b, casa, { k, i, p: da ? p.clone().lerp(q, da) : p, q: a < 1 ? p.clone().lerp(q, a) : q, ground, top, floors, hi, foro, floorAt, dist, falda, tratto: [da, a] });
      return;
    }
    const muro = rgb(r.muro), basso = muro.clone().multiplyScalar(0.78 - 0.14 * r.eta);
    const casa = ground > hi + 0.5;                     // ha un piano terra distinto
    muri.casa(r, r.seme); D.casa(r, r.seme);
    const campate = len < 2.2 ? 0 : Math.max(1, Math.round(len / r.campata));

    const d = q.clone().sub(p).divideScalar(len), fuori = new THREE.Vector2(-d.y, d.x);
    const mx = (p.x + q.x) / 2, mz = (p.y + q.y) / 2;
    const via = k === 0 && len > 3.2 && city.nearestRoad(mx, mz, 15, s => s.type <= 4);
    const inStrada = !!via && (via.x - mx) * fuori.x + (via.z - mz) * fuori.y > 0;
    const punto = (t, sporgi = 0) => new THREE.Vector2(p.x + d.x * t + fuori.x * sporgi, p.y + d.y * t + fuori.y * sporgi);
    const cieche = inStrada ? 0 : Math.max(r.cieche, 1);

    // ---- piano terra
    const negozio = inStrada && r.negozi && via.road.name > 0 && (r.seme >>> 3) % 10 < 7;
    const conPortico = inStrada && dist < 650 && PORTICI.test(city.names[via.road.name] ?? '');
    const pianoTerra = c => {
      if (!campate) return G.basso;
      const porta = inStrada && c === (r.seme >>> 7) % campate;
      if (porta && !(negozio && (r.seme >>> 5) % 3)) return r.porta;
      if (negozio || conPortico) return r.negozi?.[(r.seme >>> 9) % 3 === 0 ? (c + r.seme) % 3 : (r.seme >>> 11) % 3] ?? r.terra[0];
      return r.terra[(r.seme + i * 7 + c * 3) % r.terra.length];
    };
    if (portico) {
      // portico vero: come in world.js, con le vetrine arretrate di questa casa
      const dentro = new THREE.Vector2(q.y - p.y, p.x - q.x).divideScalar(len).multiplyScalar(DEPTH);
      const pi = p.clone().add(dentro), qi = q.clone().add(dentro);
      const base = Math.min(floorAt(p), floorAt(q)) + 0.3, n = Math.max(1, campate);
      for (const [t0, t1] of kept(city, portico, pi.x, pi.y, qi.x, qi.y))
        for (let c = Math.floor(t0 * n + 1e-6); c < n && c / n < t1; c++) {
          const a = Math.max(t0, c / n), z = Math.min(t1, (c + 1) / n);
          muri.usa(r.negozi?.[(r.seme + c) % 3] ?? r.terra[0]);
          muri.wall(pi.clone().lerp(qi, a), pi.clone().lerp(qi, z), base - 0.6, ground, muro, a * n, z * n, 0, 1, basso);
        }
      for (const [fine, a, b2] of [[false, p, pi], [true, qi, q]])
        if (!continues(city, portico, fine))
          for (const [t0, t1] of kept(city, portico, a.x, a.y, b2.x, b2.y)) M.plain.wall(a.clone().lerp(b2, t0), a.clone().lerp(b2, t1), base - 0.6, ground, muro);
      M.plain.quad([p.x, ground, p.y], [q.x, ground, q.y], [qi.x, ground, qi.y], [pi.x, ground, pi.y], rgb('#6e6255'));
      arcadeRun(M.plain, M.stone, p, q, base, ground - base, 3.4, rgb('#e3dccd'), muro, false);
    } else if (casa) {
      const n = Math.max(1, campate);
      for (let c = 0; c < n; c++) {
        const a = c ? punto(len * c / n) : p, z = c === n - 1 ? q : punto(len * (c + 1) / n);
        muri.usa(pianoTerra(c));
        foro(muri, a, z, floorAt(a), floorAt(z), ground, muro, basso, 0 + c, 1 + c, 1);
      }
    } else {
      // capanni e capannoni: un solo ordine di disegni fino a terra
      const piani = Math.max(1, Math.round((top - hi) / 4)), n = Math.max(1, campate);
      for (let c = 0; c < n; c++) {
        const a = c ? punto(len * c / n) : p, z = c === n - 1 ? q : punto(len * (c + 1) / n);
        const porta = campate && inStrada && c === (r.seme >>> 7) % n;
        muri.usa(!campate ? G.cieca : porta ? r.porta : r.terra[(r.seme + i * 7 + c * 3) % r.terra.length]);
        const primo = hi + (top - hi) / piani;
        foro(muri, a, z, floorAt(a), floorAt(z), primo, muro, basso, c, c + 1, 1);
      }
      if (piani > 1) {
        muri.usa(campate ? r.ultimo ?? r.piani : G.cieca);
        muri.wall(p, q, hi + (top - hi) / piani, top, muro, 0, n, 1, piani);
      }
    }

    // ---- piani alti: piano nobile, piani di mezzo, ultimo
    const alto = casa || portico ? top - ground : 0;
    if (alto > 0.2) {
      const h = alto / floors, scuro = muro.clone().multiplyScalar(0.6);
      const bande = [];
      for (let j = 0; j < floors; j++) {
        const faccia = !campate ? F(G.cieca) : j === floors - 1 && floors >= 2 && r.ultimo ? r.ultimo : j === 0 && r.nobile ? r.nobile : r.piani;
        const ultima = bande[bande.length - 1];
        if (ultima?.faccia === faccia) ultima.a = j + 1; else bande.push({ faccia, da: j, a: j + 1 });
      }
      const u1 = campate || len / r.campata;
      for (const { faccia, da, a } of bande) {
        muri.usa(faccia, cieche);
        const y0 = ground + da * h, y1 = ground + a * h;
        if (a < floors) muri.wall(p, q, y0, y1, muro, 0, u1, da, a);
        else {                                           // sotto la gronda il muro è in ombra
          const sotto = Math.min(0.7, h / 4);
          muri.wall(p, q, y0, y1 - sotto, muro, 0, u1, da, a - sotto / h);
          muri.wall(p, q, y1 - sotto, y1, scuro, 0, u1, a - sotto / h, a, muro);
        }
      }
    }

    // ---- il muro sopra la gronda, fino alle falde del tetto vero (timpani e salti)
    let timpano = false;
    if (falda) {
      const [da, a] = tratto, base = hi + falda.top;
      const alt = casa || portico ? (top - ground) / floors : 3.1, piede = casa || portico ? ground : hi;
      const bay = len / Math.max(1, campate), v = y => (y - piede) / alt;
      muri.usa(campate ? r.piani : G.cieca, cieche);
      for (const [t0, t1, h0, h1] of falda.tratti) {
        const s0 = Math.max(t0, da), s1 = Math.min(t1, a);
        if (s1 - s0 < 1e-4) continue;
        const quota = t => hi + h0 + (h1 - h0) * (t - t0) / (t1 - t0 || 1);
        const y0 = quota(s0), y1 = quota(s1);
        if (Math.max(y0, y1) - base < 0.03) continue;
        if (Math.max(y0, y1) - base > 0.5) timpano = true;
        const x0 = (s0 - da) / (a - da), x1 = (s1 - da) / (a - da);
        const A = p.clone().lerp(q, x0), B = p.clone().lerp(q, x1);
        const u0 = x0 * len / bay, u1 = x1 * len / bay;
        muri.tri([A.x, base, A.y], [B.x, base, B.y], [B.x, y1, B.y], muro, [u0, v(base), u1, v(base), u1, v(y1)]);
        muri.tri([A.x, base, A.y], [B.x, y1, B.y], [A.x, y0, A.y], muro, [u0, v(base), u1, v(y1), u0, v(y0)]);
      }
      muri.usa(G.pieno, 0, GRANE.intonaco);
    }

    if (dist > 1600) return;
    const fascia = (mesh, y0, y1, sporge, colore, sotto = true) => {
      const a = punto(0, sporge), c = punto(len, sporge), ombra = colore.clone().multiplyScalar(0.55);
      mesh.wall(a, c, y0, y1, colore);
      mesh.quad([p.x, y1, p.y], [a.x, y1, a.y], [c.x, y1, c.y], [q.x, y1, q.y], colore);
      if (sotto) mesh.quad([p.x, y0, p.y], [q.x, y0, q.y], [c.x, y0, c.y], [a.x, y0, a.y], ombra);
    };
    const pietra = rgb(r.pietra);
    muri.usa(G.pieno, 0, GRANE.intonaco);
    D.usa(G.pieno, 0, GRANE.intonaco);
    if (len > 2) {
      if (casa && r.marcapiano) fascia(muri, ground - 0.1, ground + 0.12, 0.09, pietra);
      // sotto un timpano non ci sono né cornicione né grondaia
      if (timpano) { /* niente */ }
      else if (r.cornicione === 2) { fascia(muri, top - 0.42, top - 0.22, 0.09, pietra); fascia(muri, top - 0.22, top, 0.2, pietra); }
      else if (r.cornicione === 1) fascia(muri, top - 0.24, top, 0.11, pietra);
      // la grondaia: sul filo dello sporto del tetto
      if (r.pluviali && k === 0 && !timpano) fascia(muri, top - 0.07, top + 0.04, 0.3, rgb(r.gronda));
    }
    if (k !== 0 || !campate) return;
    if (dist < 450) contact(M.shade, city, p, q, rgb('#ffffff'));
    if (!inStrada) return;

    // ---- particolari sul lato della via (si vedono solo da vicino)
    if (r.pluviali && len > 4) {
      const t = (r.seme >>> 13) % 2 ? 0.18 : len - 0.18, col = rgb(r.gronda);
      const piede = Math.max(floorAt(p), floorAt(q)) + 0.25;
      const s = 0.055, davanti = 0.14;
      const a = punto(t - s, davanti), c = punto(t + s, davanti);
      D.wall(a, c, portico ? ground : piede, top - 0.05, col);
      D.wall(punto(t - s), a, portico ? ground : piede, top - 0.05, col);
      D.wall(c, punto(t + s), portico ? ground : piede, top - 0.05, col);
    }
    if (alto <= 0.2) return;
    const h = alto / floors, bay = len / campate;
    if (r.piani.davanzale)
      for (let j = 0; j < floors; j++) {
        const faccia = j === floors - 1 && floors >= 2 && r.ultimo ? null : j === 0 && r.nobile ? r.nobile : r.piani;
        if (faccia?.davanzale) sills(D, p, q, ground + j * h, ground + (j + 1) * h, campate, 1, pietra);
      }

    if (!r.balconi) return;
    const balcone = (t0, t1, y, profondo) => {
      const P = (t, off, up) => { const v = punto(t, off); return [v.x, y + up, v.y]; };
      D.usa(G.pieno, 0, GRANE.intonaco);
      D.quad(P(t0, profondo, -0.14), P(t1, profondo, -0.14), P(t1, profondo, 0.02), P(t0, profondo, 0.02), pietra);
      D.quad(P(t0, 0, 0.02), P(t0, profondo, 0.02), P(t1, profondo, 0.02), P(t1, 0, 0.02), pietra);
      D.quad(P(t0, 0, -0.14), P(t1, 0, -0.14), P(t1, profondo, -0.14), P(t0, profondo, -0.14), pietra.clone().multiplyScalar(0.5));
      // ringhiera
      D.usa(G.ringhiera);
      const salvata = D.pietra;
      D.pietra = esa(r.ferro);
      const lati = [[t0, profondo, t1, profondo, t1 - t0], [t0, 0, t0, profondo, profondo], [t1, profondo, t1, 0, profondo]];
      for (const [a, oa, z, oz, lungo] of lati)
        D.quad(P(a, oa, 0.02), P(z, oz, 0.02), P(z, oz, 1.02), P(a, oa, 1.02), pietra, [0, 0, lungo, 0, lungo, 1, 0, 1]);
      D.pietra = salvata;
    };
    const portafinestra = (c, j) => {
      D.usa(r.portafinestra, 0, r.grana);
      D.wall(punto(c * bay, 0.02), punto((c + 1) * bay, 0.02), ground + j * h, ground + (j + 1) * h, muro, c, c + 1, j, j + 1);
    };
    const piani = r.ultimo ? floors - 1 : floors;
    if (r.balconi === 'centrale' || r.balconi === 'uno') {
      if (piani < 1 || (r.balconi === 'centrale' && len < 6)) return;
      const c = r.balconi === 'centrale' ? Math.floor((campate - 1) / 2) : (r.seme >>> 15) % campate;
      portafinestra(c, 0);
      balcone(c * bay + bay * 0.1, (c + 1) * bay - bay * 0.1, ground, 0.75);
    } else if (len > 5) {
      for (let j = 0; j < piani; j++) {
        if (r.balconi === 'continui') {
          const da = campate > 3 ? 1 : 0, a = campate > 3 ? campate - 1 : campate;
          for (let c = da; c < a; c += 2) portafinestra(c, j);
          balcone(da * bay + 0.15, a * bay - 0.15, ground + j * h, 1);
        } else
          for (let c = (r.seme >>> 17) % 2; c < campate; c += 2) {
            portafinestra(c, j);
            balcone(c * bay + bay * 0.08, (c + 1) * bay - bay * 0.08, ground + j * h, 0.85);
          }
      }
    }
  }
}
