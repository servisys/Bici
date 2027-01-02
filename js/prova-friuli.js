// La carta del Friuli attorno alla città della base nuova: rilievo, strade regionali, case sparse e
// confini, nelle coordinate della città. Oltre i tasselli si guida e si vola sulla carta.
import * as THREE from '../vendor/three.module.min.js';
import { loadRegione, tileGeometry, groundMaterial, tagli } from './regione.js';
import { segmentDistance } from './data.js';
import { hash, rgb } from './geom.js';

const N = 64;                          // celle per riquadro (12,8 km)
const VISTA = 45000;                   // fin dove si disegna il rilievo
// larghezze, asfalto e cordolo come nelle città (js/prova-osm.js): la strada non cambia uscendo
const LARGHEZZE = [10.5, 9, 7, 5.5], ASFALTO = '#55555b', CORDOLO = '#a89f90';
export const CITTA = ['udine', 'cividale', 'gemona', 'lignano', 'tarvisio', 'pordenone', 'gorizia', 'tolmezzo', 'palmanova', 'aquileia', 'talmassons', 'lauzacco', 'trieste', 'costiera', 'grado'];
const PRATO = [160, 170, 108];
const ALZO = 0.2;                      // la strada sta un filo sopra il prato: niente scalino entrando in città

// La carta un po' più verde, e l'abitato color prato: da vicino il beige sembra un piazzale, e il suolo
// delle città riconosce il prato dal verde. Così carta e città hanno lo stesso colore, senza stacco
function ritinta(mappa) {
  const img = mappa.image, tela = img.getContext ? img : Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
  const g = tela.getContext('2d', { willReadFrequently: true });
  if (tela !== img) g.drawImage(img, 0, 0);
  // a strisce, sennò i punti di tutta la carta stanno in memoria due volte
  for (let y = 0; y < tela.height; y += 256) {
    const dati = g.getImageData(0, y, tela.width, Math.min(256, tela.height - y)), p = dati.data;
    for (let i = 0; i < p.length; i += 4) {
      if (p[i + 2] > p[i] + 30) continue;                                                  // l'acqua resta
      if (Math.abs(p[i] - 198) < 15 && Math.abs(p[i + 1] - 184) < 15 && Math.abs(p[i + 2] - 166) < 15) { p[i] = PRATO[0]; p[i + 1] = PRATO[1]; p[i + 2] = PRATO[2]; }
      p[i] *= 0.86;
      p[i + 2] *= 0.86;
    }
    g.putImageData(dati, 0, y);
  }
  mappa.image = tela;
  mappa.needsUpdate = true;
}

export async function caricaFriuli({ luogo, telefono }) {
  const R = await loadRegione();
  if (telefono && R.map.image.width > 2048) {
    const intera = R.map.image, meta = Object.assign(document.createElement('canvas'), { width: intera.width >> 1, height: intera.height >> 1 });
    meta.getContext('2d').drawImage(intera, 0, 0, meta.width, meta.height);
    R.map.dispose();
    R.map.image = meta;
    R.map.needsUpdate = true;
    if (intera instanceof HTMLCanvasElement) intera.width = intera.height = 0;
  }
  ritinta(R.map);
  const cos = g => Math.cos(g * Math.PI / 180);
  // origine della città in metri della carta, e rapporto fra le due scale est-ovest
  const ox = (luogo.lon - R.origin[0]) * 111320 * cos(R.origin[1]), oz = (R.origin[1] - luogo.lat) * 111132;
  const k = cos(R.origin[1]) / cos(luogo.lat);
  let base = 0;                                          // quota sul mare dello zero della città
  const quota = (x, z) => R.ground(ox + k * x, oz + z) - base;
  const limiti = { x0: (R.x0 - ox) / k, z0: R.z0 - oz, x1: (R.x0 + (R.nx - 1) * R.cell - ox) / k, z1: R.z0 + (R.nz - 1) * R.cell - oz };

  // le strade, in metri della città, divise per riquadro. In forma compatta: un oggetto per ogni
  // pezzo di tutta la regione occupava centinaia di MB, e Safari su iPhone ricaricava la pagina
  const tileM = N * R.cell;
  const strade = new Map();                              // riquadro → { p: [ax, az, bx, bz…], tipo, nome }
  {
    const mucchi = new Map();
    for (const [tipo, nome, a] of R.roads) {
      let x = a[0], z = a[1];
      for (let i = 2; i < a.length; i += 2) {
        const ax = x / 10, az = z / 10;
        x += a[i]; z += a[i + 1];
        const bx = x / 10, bz = z / 10;
        const c = `${Math.floor(((ax + bx) / 2 - R.x0) / tileM)},${Math.floor(((az + bz) / 2 - R.z0) / tileM)}`;
        let m = mucchi.get(c);
        if (!m) mucchi.set(c, m = { p: [], tipo: [], nome: [] });
        m.p.push((ax - ox) / k, az - oz, (bx - ox) / k, bz - oz);
        m.tipo.push(tipo);
        m.nome.push(nome);
      }
    }
    for (const [c, m] of mucchi) strade.set(c, { p: Float32Array.from(m.p), tipo: Uint8Array.from(m.tipo), nome: Int32Array.from(m.nome) });
  }
  const case3 = Int32Array.from(R.houses.flat());
  // il resto della carta qui non serve: via dalla memoria
  R.roads = R.houses = R.rails = R.rivers = R.places = R.linee = null;

  // per guidarci sopra: caselle di 200 m, fatte solo per i riquadri dove si passa
  const PASSO = 200;
  const griglie = new Map(), pezzi = new Map();          // riquadro → caselle; "riquadro:n" → pezzo pronto
  function griglia(c) {
    let g = griglie.get(c);
    if (g) return g;
    const s = strade.get(c);
    g = new Map();
    if (s) for (let n = 0; n < s.tipo.length; n++) {
      const ax = s.p[4 * n], az = s.p[4 * n + 1], bx = s.p[4 * n + 2], bz = s.p[4 * n + 3];
      for (let i = Math.floor((Math.min(ax, bx) - 9) / PASSO); i <= Math.floor((Math.max(ax, bx) + 9) / PASSO); i++)
        for (let j = Math.floor((Math.min(az, bz) - 9) / PASSO); j <= Math.floor((Math.max(az, bz) + 9) / PASSO); j++) {
          const q = i * 100000 + j;
          if (!g.has(q)) g.set(q, []);
          g.get(q).push(n);
        }
    }
    griglie.set(c, g);
    if (griglie.size > 12) {                             // si tengono le ultime
      const vecchio = griglie.keys().next().value;
      griglie.delete(vecchio);
      for (const n of pezzi.keys()) if (n.startsWith(`${vecchio}:`)) pezzi.delete(n);
    }
    return g;
  }
  let fuori = null;

  const maschere = [];
  const pezzo = document.createElement('canvas');
  return {
    quota, limiti,
    sulMare: (x, z) => R.ground(ox + k * x, oz + z) <= 1,
    /** La città sta a `metri` sul mare: le quote della carta si contano da lì. */
    base: metri => { base = metri; },
    /** Le strade fuori città, per guidarci sopra: `dove(x, z)` dice dove non ce ne sono di migliori. */
    guida(dove) { fuori = dove; },
    /** Mette in `out` i tratti di strada entro r metri da (x, z). */
    vicine(x, z, r, out) {
      if (!fuori) return;
      const R2 = r + 10, quali = new Set();
      for (const u of [x - R2, x + R2]) for (const v of [z - R2, z + R2])
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
          const i = Math.floor((ox + k * u - R.x0) / tileM) + di, j = Math.floor((oz + v - R.z0) / tileM) + dj;
          // un pezzo lungo può stare nel riquadro accanto a quello dove si è: si guardano quelli entro 2 km
          const dx = Math.max(R.x0 + i * tileM - (ox + k * u), 0, ox + k * u - R.x0 - (i + 1) * tileM);
          const dz = Math.max(R.z0 + j * tileM - (oz + v), 0, oz + v - R.z0 - (j + 1) * tileM);
          if (Math.hypot(dx, dz) < 2000 && strade.has(`${i},${j}`)) quali.add(`${i},${j}`);
        }
      for (const c of quali) {
        const g = griglia(c), s = strade.get(c);
        for (let i = Math.floor((x - r) / PASSO); i <= Math.floor((x + r) / PASSO); i++)
          for (let j = Math.floor((z - r) / PASSO); j <= Math.floor((z + r) / PASSO); j++)
            for (const n of g.get(i * 100000 + j) ?? []) {
              const nome = `${c}:${n}`;
              let pezzo = pezzi.get(nome);
              if (pezzo === undefined) {
                const a = [s.p[4 * n], s.p[4 * n + 1]], b = [s.p[4 * n + 2], s.p[4 * n + 3]], tipo = s.tipo[n];
                pezzo = fuori((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                  ? { s: { type: tipo < 2 ? 1 : 2, w: LARGHEZZE[tipo], name: s.nome[n] >= 0 ? R.names[s.nome[n]] : '', regione: true }, a, b } : null;
                pezzi.set(nome, pezzo);
              }
              if (pezzo) out.add(pezzo);
            }
      }
    },
    livello: () => base,
    /** I tratti di strada che passano nel riquadro (metri della città): [ax, az, bx, bz, larghezza]. */
    nelRiquadro([x0, z0, x1, z1]) {
      const out = [];
      for (let i = Math.floor((ox + k * x0 - R.x0 - 2000) / tileM); i <= Math.floor((ox + k * x1 - R.x0 + 2000) / tileM); i++)
        for (let j = Math.floor((oz + z0 - R.z0 - 2000) / tileM); j <= Math.floor((oz + z1 - R.z0 + 2000) / tileM); j++) {
          const s = strade.get(`${i},${j}`);
          if (s) for (let n = 0; n < s.tipo.length; n++) {
            const ax = s.p[4 * n], az = s.p[4 * n + 1], bx = s.p[4 * n + 2], bz = s.p[4 * n + 3];
            if (Math.max(ax, bx) >= x0 && Math.min(ax, bx) <= x1 && Math.max(az, bz) >= z0 && Math.min(az, bz) <= z1) out.push([ax, az, bx, bz, LARGHEZZE[s.tipo[n]]]);
          }
        }
      return out;
    },
    /** La campagna sotto i tasselli di città: la stessa carta, disegnata in metri della città nel
        riquadro dato. L'acqua vera la disegna la città: quella della carta, a 60 m per punto, no. */
    campagna(g, x0, z0, largo, lungo) {
      const img = R.map.image, sx = img.width / R.tex[0], sz = img.height / R.tex[1];
      const u0 = Math.floor((ox + k * x0 - R.x0) * sx) - 1, v0 = Math.floor((oz + z0 - R.z0) * sz) - 1;
      const u1 = Math.ceil((ox + k * (x0 + largo) - R.x0) * sx) + 1, v1 = Math.ceil((oz + z0 + lungo - R.z0) * sz) + 1;
      pezzo.width = u1 - u0;
      pezzo.height = v1 - v0;
      const h = pezzo.getContext('2d', { willReadFrequently: true });
      h.drawImage(img, u0, v0, u1 - u0, v1 - v0, 0, 0, u1 - u0, v1 - v0);
      const dati = h.getImageData(0, 0, pezzo.width, pezzo.height), p = dati.data;
      for (let i = 0; i < p.length; i += 4) if (p[i + 2] > p[i] + 30) { p[i] = PRATO[0] * 0.86; p[i + 1] = PRATO[1]; p[i + 2] = PRATO[2] * 0.86; }
      h.putImageData(dati, 0, 0);
      g.drawImage(pezzo, (R.x0 + u0 / sx - ox) / k, R.z0 + v0 / sz - oz, (u1 - u0) / sx / k, (v1 - v0) / sz);
    },
    livello: () => base,
    copri: (box, si) => { for (const m of maschere) m(box, si); },
    monta(opzioni) { return disegno({ R, case3, ox, oz, k, strade, quota, tileM, base: () => base, telefono, maschere, ...opzioni }); },
  };
}

// Campi e vigne generici dove la carta è solo un prato (niente case, strade o alberi inventati): le
// stesse tinte e gli stessi solchi della campagna vera (js/prova-campagna.js), così dove i dati
// finiscono non si vede il bordo. Vale per il terreno della carta e per il suolo delle città raggiunte
export function coltivi(material) {
  const prima = material.onBeforeCompile, chiave = material.customProgramCacheKey.call(material);
  material.onBeforeCompile = (s, r) => {
    prima?.call(material, s, r);
    s.vertexShader = 'varying vec2 vCampo;\n' + s.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vCampo = (modelMatrix * vec4(transformed, 1.0)).xz;`);
    // dopo la grana della carta, dove c'è: sui campi non ci devono stare le sue chiazze
    const grana = s.fragmentShader.includes('diffuseColor.rgb *= 0.78 + 0.45 * g;');
    const dove = grana ? 'diffuseColor.rgb *= 0.78 + 0.45 * g;' : '#include <map_fragment>';
    s.fragmentShader = `varying vec2 vCampo;
      float sorte(vec2 p) { return fract(sin(dot(mod(p, 257.0), vec2(127.1, 311.7))) * 43758.5453); }
      ` + s.fragmentShader.replace(dove, `${dove}
      {
        vec3 c = diffuseColor.rgb${grana ? ' / (0.78 + 0.45 * g)' : ''};
        // il verde chiaro della campagna e il prato dell'abitato; boschi, acqua e case restano
        if (c.g > 0.34 && c.g < 0.6 && c.r > 0.2 && c.r < 0.5 && c.b < 0.19 && c.g > c.r * 0.98) {
          vec2 grande = floor(vCampo / 430.0);
          float a = sorte(grande) * 3.14159;
          vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * vCampo;
          q.x += sorte(grande + 7.0) * 60.0;
          vec2 lotto = floor(q / vec2(75.0, 190.0));
          float k = sorte(lotto + grande * 13.0);
          bool vigna = k > 0.86;
          vec3 tinta = k < 0.17 ? vec3(147.0, 156.0, 88.0) : k < 0.34 ? vec3(166.0, 162.0, 96.0) : k < 0.5 ? vec3(130.0, 146.0, 73.0)
            : k < 0.64 ? vec3(155.0, 142.0, 94.0) : vigna ? vec3(114.0, 134.0, 63.0) : vec3(130.0, 157.0, 82.0);
          vec3 campo = pow(tinta / 255.0, vec3(2.2));
          if (k < 0.64 || vigna) {                            // i solchi, che da lontano sfumano
            float t = q.x / (vigna ? 7.0 : 11.0);
            float riga = step(0.75, fract(t)) * clamp(1.0 - fwidth(t) * 2.5, 0.0, 1.0);
            campo *= 1.0 - riga * (vigna ? 0.35 : 0.16);
          }
          vec2 orlo = min(fract(q / vec2(75.0, 190.0)), 1.0 - fract(q / vec2(75.0, 190.0))) * vec2(75.0, 190.0);
          campo *= 1.0 - 0.18 * (1.0 - smoothstep(0.6, 1.6, min(orlo.x, orlo.y))) * clamp(1.5 - fwidth(q.x), 0.0, 1.0);
          diffuseColor.rgb = campo;
        }
      }`);
  };
  material.customProgramCacheKey = () => `coltivi-${chiave}`;
  return material;
}

// `coperti` è la maschera dei tasselli di città disegnati (64×64): lì la carta si buca
function disegno({ R, case3, ox, oz, k, strade, quota, tileM, base, telefono, maschere, scene, coperti, TASSELLO, mare }) {
  const gruppo = new THREE.Group();
  gruppo.name = 'friuli';
  scene.add(gruppo);
  // le altre città (js/prova-lontane.js) non stanno sulla griglia dei tasselli: la carta si buca nei loro
  // rettangoli, precisi (con una maschera a caselle restavano fessure da cui si vedeva il cielo)
  const QUANTI = 64, rettangoli = Array.from({ length: QUANTI }, () => new THREE.Vector4()), quanti = { value: 0 };
  const box3 = new Set();
  maschere.push((box, si) => {
    if (si) box3.add(box); else box3.delete(box);
    let n = 0;
    for (const [ax, az, bx, bz] of box3) if (n < QUANTI) rettangoli[n++].set(ax, az, bx, bz);
    quanti.value = n;
  });
  // dove c'è la città (tassello disegnato) la carta si buca
  // «solo»: si buca solo sotto la città di partenza
  function buca(material, nome, solo) {
    const prima = material.onBeforeCompile, sotto = material.customProgramCacheKey.call(material);
    material.onBeforeCompile = (s, r) => {
      prima?.call(material, s, r);
      s.uniforms.coperti = { value: coperti };
      s.uniforms.altrove = { value: rettangoli };
      s.uniforms.quanti = solo ? { value: 0 } : quanti;
      s.vertexShader = 'varying vec2 vQui;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 quiP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          quiP = instanceMatrix * quiP;
        #endif
        vQui = (modelMatrix * quiP).xz;`);
      s.fragmentShader = `varying vec2 vQui;\nuniform sampler2D coperti;\nuniform vec4 altrove[${QUANTI}];\nuniform int quanti;\n` + s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        vec2 casella = floor(vQui / ${TASSELLO.toFixed(1)}) + 32.0;
        if (casella.x >= 0.0 && casella.y >= 0.0 && casella.x < 64.0 && casella.y < 64.0 && texture2D(coperti, (casella + 0.5) / 64.0).r > 0.5) discard;
        for (int n = 0; n < ${QUANTI}; n++) {
          if (n >= quanti) break;
          if (vQui.x > altrove[n].x && vQui.y > altrove[n].y && vQui.x < altrove[n].z && vQui.y < altrove[n].w) discard;
        }`);
    };
    material.customProgramCacheKey = () => `friuli-${nome}-${sotto}`;
    return material;
  }
  const terra = buca(coltivi(groundMaterial(R)), 'terra');
  terra.userData.suolo = true;
  const tinta = (c, quanto) => buca(new THREE.MeshLambertMaterial({ color: c, polygonOffset: true, polygonOffsetFactor: -quanto, polygonOffsetUnits: -quanto }), 'strada');
  const asfalto = tinta(ASFALTO, 4), cordolo = tinta(CORDOLO, 2);

  const riquadri = new Map();                            // "i,j" → { passo, maglia }
  function riquadro(i, j, passo) {
    const g = tileGeometry(R, i * N, j * N, N, passo);
    const pos = g.attributes.position;
    // nelle città di mare il fondo della carta sta sotto la loro acqua
    if (mare) for (let v = 0; v < pos.count; v++) if (pos.getY(v) <= 0.5 && pos.getY(v) > -100) pos.setY(v, pos.getY(v) - 4);
    const m = new THREE.Mesh(g, terra);
    m.position.set((R.x0 + i * tileM - ox) / k, -base(), R.z0 + j * tileM - oz);
    m.scale.x = 1 / k;
    return m;
  }

  // ---- strade e case sparse, solo nei riquadri vicini
  const vicini = new Map();
  function striscia(segmenti, larga, alzo = ALZO) {
    const pos = [], idx = [];
    for (const [ax, az, bx, bz] of segmenti) {
      const l = Math.hypot(bx - ax, bz - az);
      if (l < 0.1) continue;
      const nx = -(bz - az) / l * larga / 2, nz = (bx - ax) / l * larga / 2;
      const t = tagli(R, ox + k * ax, oz + az, ox + k * bx, oz + bz);
      const primo = pos.length / 3;
      for (const u of t) {
        const x = ax + (bx - ax) * u, z = az + (bz - az) * u, y = quota(x, z) + alzo;
        pos.push(x + nx, y, z + nz, x - nx, y, z - nz);
      }
      for (let i = 0; i + 1 < t.length; i++) { const a = primo + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const corpo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const punta = new THREE.ConeGeometry(0.75, 0.5, 4).rotateY(Math.PI / 4).translate(0, 1.25, 0);
  const muri = buca(new THREE.MeshLambertMaterial({ emissive: '#2a241c' }), 'casa');
  const tetti = buca(new THREE.MeshLambertMaterial({ flatShading: true }), 'tetto');
  const MURI = ['#f0d3a4', '#eab08a', '#f7e7c4', '#de9274', '#f1e6d8', '#dcbb98', '#fbf1dd'].map(rgb);
  const TETTI = ['#b4603f', '#c2704a', '#a35038', '#99604a'].map(rgb);
  let occupato = null;
  function case_(i, j, segmenti) {
    const celle = new Map();                             // tratti per caselle di 100 m: niente case in strada
    for (const s of segmenti)
      for (let a = Math.floor(Math.min(s[0], s[2]) / 100 - 0.2); a <= Math.floor(Math.max(s[0], s[2]) / 100 + 0.2); a++)
        for (let b = Math.floor(Math.min(s[1], s[3]) / 100 - 0.2); b <= Math.floor(Math.max(s[1], s[3]) / 100 + 0.2); b++) {
          const c = a * 100000 + b;
          if (!celle.has(c)) celle.set(c, []);
          celle.get(c).push(s);
        }
    const libero = (x, z) => !(celle.get(Math.floor(x / 100) * 100000 + Math.floor(z / 100)) || []).some(s => segmentDistance(x, z, ...s).d < 14);
    const posti = [];
    for (let h3 = 0; h3 < case3.length; h3 += 3) {
      const a = case3[h3], b = case3[h3 + 1], n = case3[h3 + 2];
      const cx = a * 180 + 90, cz = b * 180 + 90;
      if (Math.floor((cx - R.x0) / tileM) !== i || Math.floor((cz - R.z0) / tileM) !== j) continue;
      for (let q = 0; q < Math.min(telefono ? 4 : 8, Math.ceil(n / 4)); q++) {
        const h = hash(a * 31 + q * 977, b * 53 + q * 131);
        const x = (a * 180 + 15 + hash(q * 71 + a, b) % 150 - ox) / k, z = b * 180 + 15 + hash(b, q * 113 + a) % 150 - oz;
        if (libero(x, z) && !occupato?.(x, z)) posti.push([x, z, h]);
      }
    }
    if (!posti.length) return [];
    const uno = new THREE.InstancedMesh(corpo, muri, posti.length), due = new THREE.InstancedMesh(punta, tetti, posti.length);
    const o = new THREE.Object3D();
    posti.forEach(([x, z, h], q) => {
      o.position.set(x, quota(x, z) - 0.5, z);
      o.rotation.set(0, (h % 16) / 16 * Math.PI, 0);
      o.scale.set(8 + h % 7, 5.5 + h % 4, 8 + h % 5);
      o.updateMatrix();
      uno.setMatrixAt(q, o.matrix);
      due.setMatrixAt(q, o.matrix);
      uno.setColorAt(q, MURI[h % MURI.length]);
      due.setColorAt(q, TETTI[h % TETTI.length]);
    });
    uno.computeBoundingSphere();
    due.computeBoundingSphere();
    return [uno, due];
  }
  function dettagli(i, j) {
    const m = strade.get(`${i},${j}`);
    const lista = m ? Array.from(m.tipo, (t, n) => [[m.p[4 * n], m.p[4 * n + 1], m.p[4 * n + 2], m.p[4 * n + 3]], t]) : [];
    const g = new THREE.Group();
    for (let tipo = 0; tipo < 4; tipo++) {
      const s = lista.filter(v => v[1] === tipo).map(v => v[0]);
      if (s.length) g.add(new THREE.Mesh(striscia(s, LARGHEZZE[tipo] + 2.4, ALZO - 0.05), cordolo), new THREE.Mesh(striscia(s, LARGHEZZE[tipo]), asfalto));
    }
    const case2 = case_(i, j, lista.map(v => v[0]));
    if (case2.length) g.add(...case2);
    return g;
  }
  const libera = g => g.traverse(o => {
    if (o.isInstancedMesh) o.dispose();
    else if (o.isMesh) o.geometry.dispose();
  });

  let dopo = 0;
  return {
    gruppo,
    buca,
    /** Dove `salta(x, z)` le case a caso non si mettono: c'è la campagna vera (js/prova-campagna.js). */
    senzaCase(salta) { occupato = salta; },
    /** A ogni fotogramma: un riquadro per volta, per non fermare il disegno. */
    aggiorna(x, z, dt) {
      if ((dopo -= dt) > 0) return;
      dopo = 0.15;
      const mx = ox + k * x, mz = oz + z, ci = Math.floor((mx - R.x0) / tileM), cj = Math.floor((mz - R.z0) / tileM);
      const n = Math.ceil(VISTA / tileM);
      let primo = null;
      for (let i = Math.max(0, ci - n); i <= Math.min(Math.ceil((R.nx - 1) / N) - 1, ci + n); i++)
        for (let j = Math.max(0, cj - n); j <= Math.min(Math.ceil((R.nz - 1) / N) - 1, cj + n); j++) {
          const d = Math.hypot(R.x0 + (i + 0.5) * tileM - mx, R.z0 + (j + 0.5) * tileM - mz);
          const passo = d < tileM * 1.2 ? 1 : d < tileM * 2.2 ? 2 : 4, nome = `${i},${j}`, ha = riquadri.get(nome);
          if (d > VISTA) { if (ha) { gruppo.remove(ha.maglia); ha.maglia.geometry.dispose(); riquadri.delete(nome); } continue; }
          if ((!ha || ha.passo !== passo) && (!primo || d < primo.d)) primo = { i, j, passo, nome, d, ha };
        }
      if (primo) {
        if (primo.ha) { gruppo.remove(primo.ha.maglia); primo.ha.maglia.geometry.dispose(); }
        const maglia = riquadro(primo.i, primo.j, primo.passo);
        gruppo.add(maglia);
        riquadri.set(primo.nome, { passo: primo.passo, maglia });
      }
      // strade e case: il riquadro dove si è e quelli che si toccano entro 4 km
      const servono = new Set();
      for (const u of [-4000, 0, 4000]) for (const v of [-4000, 0, 4000]) servono.add(`${Math.floor((mx + u - R.x0) / tileM)},${Math.floor((mz + v - R.z0) / tileM)}`);
      for (const [nome, g] of vicini) if (!servono.has(nome)) { gruppo.remove(g); libera(g); vicini.delete(nome); }
      const manca = [...servono].find(nome => !vicini.has(nome));
      if (manca) {
        const g = dettagli(...manca.split(',').map(Number));
        vicini.set(manca, g);
        gruppo.add(g);
      }
    },
  };
}
