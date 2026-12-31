// I mezzi del traffico e in sosta: dai modelli "Low poly model" di Daniel Zhabotinsky (CC BY 4.0, vedi
// assets/veicoli/CREDITI.md) fa, per ogni tipo, una versione completa da vicino (carrozzeria, vetri,
// ruote staccate, interni, un'immagine sola) e una leggera da lontano (colori sui vertici).
//   npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer sharp
//   node tools/veicoli/traffico.mjs cartella_originali assets/veicoli/traffico
// Nella cartella: lct.glb e le auto ricavate con spezza.mjs dalla raccolta di comrade1280 (CC BY 4.0)
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const [da, a] = process.argv.slice(2);
// lungo: metri; gira: quarti di giro per avere il muso verso +z; bianca: materiali che diventano vernice piena
export const MODELLI = {
  // dalla raccolta "Generic passenger car pack" di comrade1280, un file per auto (tools/veicoli/spezza.mjs)
  sedan: { lungo: 4.6, gira: 0, tingi: /^Body/ },
  hatchback: { lungo: 4.25, gira: 0, tingi: /^Body/ },
  compact: { lungo: 3.6, gira: 0, tingi: /^Body/ },
  wagon: { lungo: 4.7, gira: 0, tingi: /^Body/ },
  suv: { lungo: 4.35, gira: 0 },       // resta nero: la sua vernice nell'immagine non si separa dalle finiture
  minivan: { lungo: 4.5, gira: 0, tingi: /^Body/ },
  coupe: { lungo: 4.4, gira: 0, tingi: /^Body/ },
  lct: { lungo: 5.2, gira: 2, vernice: /^BODY$/ },
  // la corriera e la bici sono quelle di chi gioca (../corriera.glb, ../bici.glb): solo da lontano
  corriera: { lungo: 11.5, gira: 0, file: '../corriera.glb', soloLontano: true, maglia: 5000 },
  bici: { lungo: 1.68, gira: 0, file: '../bici.glb', soloLontano: true, maglia: 2600, bianca: /^rama$/ },
};
const VETRO = /glass(?!.*(light|rim))/i, LUCE = /light|lamp/i, RUOTA = /wheel|^tire|_tire|rimstock/i, VOLANTE = /steer/i, VIA = /^(Engine|Suspension)/i;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
await MeshoptSimplifier.ready;
await mkdir(a, { recursive: true });

const molt = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const dritta = (m, n) => {
  const v = [m[0] * n[0] + m[4] * n[1] + m[8] * n[2], m[1] * n[0] + m[5] * n[1] + m[9] * n[2], m[2] * n[0] + m[6] * n[1] + m[10] * n[2]];
  const l = Math.hypot(...v) || 1;
  return v.map(x => x / l);
};
const lineare = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;     // i colori dei vertici sono lineari

const lontani = [];
for (const [nome, M] of Object.entries(MODELLI)) {
  const doc = await io.read(M.file ? `${a}/${M.file}` : `${da}/${nome}.glb`);
  // ---- l'immagine unica: una casella per materiale, la prima è bianca
  const mats = doc.getRoot().listMaterials(), LATO = 768, C = LATO / 4,     // 4 x 4 caselle: le uv qui sotto contano su questo
     caselle = new Map(), pezzi = [];
  const bianco = await sharp({ create: { width: C, height: C, channels: 3, background: '#ffffff' } }).png().toBuffer();
  pezzi.push({ input: bianco, left: 0, top: 0 });
  let n = 1;
  for (const m of mats) {
    const t = m.getBaseColorTexture();
    const f = m.getBaseColorFactor().slice(0, 3);
    let casella = 0, ruote = 0, media = [1, 1, 1];
    if (t && !M.bianca?.test(m.getName()) && n < 16) {
      let img = await sharp(t.getImage()).removeAlpha().resize(C, C, { fit: 'fill' }).png().toBuffer();
      // "stira": la vernice chiara e grigia dell'immagine diventa uniforme, sennò colorata viene a chiazze
      if (M.stira?.test(m.getName())) {
        ruote = n++;                             // i cerchi stanno nella stessa immagine: per loro resta com'era
        pezzi.push({ input: img, left: (ruote % 4) * C, top: Math.floor(ruote / 4) * C });
        const px = await sharp(img).raw().toBuffer();
        for (let i = 0; i < px.length; i += 3) {
          const lo = Math.min(px[i], px[i + 1], px[i + 2]), hi = Math.max(px[i], px[i + 1], px[i + 2]);
          if (lo > 95 && hi - lo < 40) px[i] = px[i + 1] = px[i + 2] = 235;
        }
        img = await sharp(px, { raw: { width: C, height: C, channels: 3 } }).png().toBuffer();
      }
      // "tingi": la vernice colorata dell'immagine diventa chiara (restano le ombre), così prende ogni colore
      if (M.tingi?.test(m.getName())) {
        const px = await sharp(img).raw().toBuffer(), chiari = [];
        const colorato = i => {
          const hi = Math.max(px[i], px[i + 1], px[i + 2]), d = hi - Math.min(px[i], px[i + 1], px[i + 2]);
          return hi > 22 && d > hi * 0.3 ? hi : 0;
        };
        for (let i = 0; i < px.length; i += 3) { const v = colorato(i); if (v) chiari.push(v); }
        const pieno = chiari.sort((x, y) => x - y)[Math.floor(chiari.length * 0.8)] || 255;
        // le ombre dipinte si schiariscono quasi del tutto: la luce la fa già il gioco
        for (let i = 0; i < px.length; i += 3) { const v = colorato(i); if (v) px[i] = px[i + 1] = px[i + 2] = 212 + 30 * Math.min(1, v / pieno); }
        img = await sharp(px, { raw: { width: C, height: C, channels: 3 } }).png().toBuffer();
      }
      const s = await sharp(img).stats();
      media = s.channels.slice(0, 3).map(c => c.mean / 255);
      casella = n++;
      pezzi.push({ input: img, left: (casella % 4) * C, top: Math.floor(casella / 4) * C });
    }
    caselle.set(m, { casella, ruote: ruote || casella, colore: M.bianca?.test(m.getName()) ? [1, 1, 1] : f, media });
  }
  const atlante = await sharp({ create: { width: LATO, height: LATO, channels: 3, background: '#808080' } }).composite(pezzi).webp({ quality: 85 }).toBuffer();
  const pixel = await sharp(atlante).raw().toBuffer();

  // ---- tutti i triangoli, in metri, muso verso +z, ruote a terra
  const tri = [];
  for (const nodo of doc.getRoot().listNodes()) {
    const mesh = nodo.getMesh();
    if (!mesh || VIA.test(nodo.getName())) continue;
    const W = nodo.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), U = prim.getAttribute('TEXCOORD_0'), I = prim.getIndices();
      const m = prim.getMaterial(), c = caselle.get(m), mn = m.getName();
      const quanti = I ? I.getCount() : P.getCount(), v = [0, 0, 0], u = [0, 0];
      // coordinate che escono dall'immagine (ripetute): si usa il colore medio
      let dentro = !!U && c.casella > 0;
      if (dentro) for (let i = 0; i < U.getCount(); i++) { U.getElement(i, u); if (u[0] < -0.02 || u[0] > 1.02 || u[1] < -0.02 || u[1] > 1.02) { dentro = false; break; } }
      const vetro = VETRO.test(mn) && !LUCE.test(mn), ruota = !VOLANTE.test(nodo.getName()) && (RUOTA.test(nodo.getName()) || RUOTA.test(mn));
      const tinta = M.bianca?.test(mn) ? 1 : (M.vernice?.test(mn) || M.tingi?.test(mn)) && !ruota ? 1 : 0;
      for (let t = 0; t < quanti; t += 3) {
        const T = { v: [], vetro, ruota, tinta };
        for (let k = 0; k < 3; k++) {
          const i = I ? I.getScalar(t + k) : t + k;
          const p = molt(W, P.getElement(i, v)), nn = dritta(W, N.getElement(i, v));
          let uv = [0.02, 0.02], col = c.colore;
          if (dentro) {
            U.getElement(i, u);
            const x = Math.min(0.99, Math.max(0.01, u[0])), y = Math.min(0.99, Math.max(0.01, u[1]));
            const q = ruota ? c.ruote : c.casella;
            uv = [((q % 4) + x) / 4, (Math.floor(q / 4) + y) / 4];
          } else if (c.casella > 0) col = c.colore.map((x, j) => x * lineare(c.media[j]));
          T.v.push({ p, n: nn, uv, col });
        }
        tri.push(T);
      }
    }
  }
  const lim = () => {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const t of tri) for (const v of t.v) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v.p[k]); hi[k] = Math.max(hi[k], v.p[k]); }
    return { lo, hi };
  };
  let { lo, hi } = lim();
  const quarti = (M.gira + (hi[0] - lo[0] > hi[2] - lo[2] ? 1 : 0)) % 4;
  const ruotaY = ([x, y, z]) => quarti === 1 ? [-z, y, x] : quarti === 2 ? [-x, y, -z] : quarti === 3 ? [z, y, -x] : [x, y, z];
  for (const t of tri) for (const v of t.v) { v.p = ruotaY(v.p); v.n = ruotaY(v.n); }
  ({ lo, hi } = lim());
  const k = M.lungo / (hi[2] - lo[2]), cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2;
  for (const t of tri) for (const v of t.v) v.p = [(v.p[0] - cx) * k, (v.p[1] - lo[1]) * k, (v.p[2] - cz) * k];
  console.log(nome, 'triangoli', tri.length, 'misure', (hi[0] - lo[0]) * k, (hi[1] - lo[1]) * k, M.lungo, 'girato', quarti);

  if (!M.soloLontano) {
  // ---- da vicino: carrozzeria, vetri, quattro ruote col loro centro
  const out = new Document(), buf = out.createBuffer(), scena = out.createScene();
  out.createExtension(EXTTextureWebP).setRequired(true);
  const tex = out.createTexture('atlante').setImage(atlante).setMimeType('image/webp');
  const vernice = out.createMaterial('vernice').setBaseColorTexture(tex).setRoughnessFactor(0.35).setMetallicFactor(0.2);
  const vetri = out.createMaterial('vetri').setBaseColorFactor([0.02, 0.035, 0.05, 0.45]).setAlphaMode('BLEND').setRoughnessFactor(0.05).setMetallicFactor(0.3);
  const acc = (tipo, arr, norm) => out.createAccessor().setType(tipo).setArray(arr).setBuffer(buf).setNormalized(!!norm);
  const pezzo = (nomeNodo, lista, mat, centro = [0, 0, 0]) => {
    if (!lista.length) return;
    const visti = new Map(), P = [], N = [], U = [], Col = [], Ti = [], I = [];
    for (const t of lista) for (const v of t.v) {
      const chiave = [...v.p, ...v.n, ...v.uv].map(x => Math.round(x * 2000)).join() + t.tinta + v.col.map(x => Math.round(x * 255)).join();
      let i = visti.get(chiave);
      if (i === undefined) {
        visti.set(chiave, i = P.length / 3);
        P.push(v.p[0] - centro[0], v.p[1] - centro[1], v.p[2] - centro[2]);
        N.push(...v.n); U.push(...v.uv); Col.push(...v.col.map(x => Math.round(Math.max(0, Math.min(1, x)) * 255)), 255); Ti.push(t.tinta * 255, 0, 0, 0);
      }
      I.push(i);
    }
    const prim = out.createPrimitive().setMaterial(mat)
      .setIndices(acc('SCALAR', P.length / 3 > 65535 ? new Uint32Array(I) : new Uint16Array(I)))
      .setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N)))
      .setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(U))).setAttribute('COLOR_0', acc('VEC4', new Uint8Array(Col), true))
      .setAttribute('_TINTA', acc('VEC4', new Uint8Array(Ti), true));
    scena.addChild(out.createNode(nomeNodo).setTranslation(centro).setMesh(out.createMesh(nomeNodo).addPrimitive(prim)));
  };
  pezzo('corpo', tri.filter(t => !t.vetro && !t.ruota), vernice);
  pezzo('vetri', tri.filter(t => t.vetro && !t.ruota), vetri);
  const ruote = tri.filter(t => t.ruota);
  for (const [sx, lato] of [[1, 's'], [-1, 'd']]) for (const [sz, asse] of [[1, 'a'], [-1, 'p']]) {
    const l = ruote.filter(t => Math.sign(t.v[0].p[0] + t.v[1].p[0] + t.v[2].p[0]) === sx && Math.sign(t.v[0].p[2] + t.v[1].p[2] + t.v[2].p[2]) === sz);
    if (!l.length) continue;
    const c = [0, 1, 2].map(j => { const v = l.flatMap(t => t.v.map(x => x.p[j])); return (Math.min(...v) + Math.max(...v)) / 2; });
    const alta = Math.max(...l.flatMap(t => t.v.map(x => x.p[1])));
    if (alta > 0.8) throw new Error(`${nome}: nella ruota ${asse}${lato} c'è dell'altro (arriva a ${alta.toFixed(2)} m)`);
    pezzo(`ruota_${asse}${lato}`, l, vernice, c);
  }
  await io.write(`${a}/${nome}.glb`, out);
  }

  // ---- da lontano: niente interni minuti, colori presi dall'immagine, maglia semplificata
  const P = [], Col = [], Ti = [], N = [], I = [], visti = new Map();
  for (const t of tri) for (const v of t.v) {
    let c = v.col;
    const x = Math.min(LATO - 1, Math.floor(v.uv[0] * LATO)), y = Math.min(LATO - 1, Math.floor(v.uv[1] * LATO)), o = (y * LATO + x) * 3;
    c = t.vetro ? [0.012, 0.022, 0.035] : c.map((q, j) => q * lineare(pixel[o + j] / 255));
    const chiave = v.p.map(x => Math.round(x * 100)).join() + c.map(x => Math.round(x * 12)).join() + t.tinta + v.n.map(x => Math.round(x * 2)).join();
    let i = visti.get(chiave);
    if (i === undefined) { visti.set(chiave, i = P.length / 3); P.push(...v.p); N.push(...v.n); Col.push(...c); Ti.push(t.tinta); }
    I.push(i);
  }
  const pos = new Float32Array(P), attr = new Float32Array(P.length / 3 * 7);
  for (let i = 0; i < P.length / 3; i++) attr.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2], Col[i * 3], Col[i * 3 + 1], Col[i * 3 + 2], Ti[i]], i * 7);
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(I), pos, 3, attr, 7, [0.3, 0.3, 0.3, 0.5, 0.5, 0.5, 0.8], null, (M.maglia || 2400) * 3, 0.05, ['Permissive']);
  lontani.push({ nome, P, N, Col, Ti, idx: [...idx] });
  console.log('  lontano', idx.length / 3);
}

// tutte le versioni da lontano in un file solo, piccolo
const out = new Document(), buf = out.createBuffer(), scena = out.createScene(), mat = out.createMaterial('lontano');
for (const L of lontani) {
  const nuovo = new Map(), P = [], N = [], C = [], T = [], I = [];
  for (const i of L.idx) {
    let j = nuovo.get(i);
    if (j === undefined) {
      nuovo.set(i, j = P.length / 3);
      P.push(L.P[i * 3], L.P[i * 3 + 1], L.P[i * 3 + 2]); N.push(L.N[i * 3], L.N[i * 3 + 1], L.N[i * 3 + 2]);
      C.push(...[0, 1, 2].map(k => Math.round(Math.max(0, Math.min(1, L.Col[i * 3 + k])) * 255)), 255); T.push(L.Ti[i] * 255, 0, 0, 0);
    }
    I.push(j);
  }
  const acc = (tipo, arr, norm) => out.createAccessor().setType(tipo).setArray(arr).setBuffer(buf).setNormalized(!!norm);
  const prim = out.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', new Uint16Array(I)))
    .setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N)))
    .setAttribute('COLOR_0', acc('VEC4', new Uint8Array(C), true)).setAttribute('_TINTA', acc('VEC4', new Uint8Array(T), true));
  scena.addChild(out.createNode(L.nome).setMesh(out.createMesh(L.nome).addPrimitive(prim)));
}
await io.write(`${a}/lontano.glb`, out);
