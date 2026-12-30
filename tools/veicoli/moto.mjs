// La moto da strada del giocatore: parte da "SPY-HYPERSPORT" di Amvall (CC BY 4.0, vedi
// assets/veicoli/CREDITI.md). La raddrizza (era disegnata sul cavalletto, col manubrio girato),
// separa ruote e sterzo, toglie cavalletto e scritte di marca, la fa rossa e la alleggerisce.
//   npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer sharp
//   node tools/veicoli/moto.mjs spy.glb assets/veicoli/moto.glb
//   node tools/veicoli/moto.mjs spy.glb assets/veicoli/moto-telefono.glb telefono
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune, simplifyPrimitive, textureCompress, quantize, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [da, a, telefono] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(da);
const root = doc.getRoot();

// --- le misure del modello originale
const PIEGA = Math.asin(0.096);                    // quanto pende sul cavalletto
const CANNOTTO = 24 * Math.PI / 180;              // inclinazione dello sterzo
const RUOTE = { dietro: { c: [0.032, 0.336, -0.826], r: 0.349 }, davanti: { c: [0.030, 0.315, 0.827], r: 0.320 } };
const ASSE_DAVANTI = [0.961, -0.190, -0.202];

const ruotaZ = ([x, y, z], t) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t), z];
const attorno = (v, k, t) => {                     // Rodrigues
  const c = Math.cos(t), s = Math.sin(t), kv = k[0] * v[0] + k[1] * v[1] + k[2] * v[2];
  const x = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
  return v.map((n, i) => n * c + x[i] * s + k[i] * kv * (1 - c));
};
const dietro = ruotaZ(RUOTE.dietro.c, PIEGA), davanti = ruotaZ(RUOTE.davanti.c, PIEGA);
const u = [0, Math.cos(CANNOTTO), -Math.sin(CANNOTTO)];
const perno = [davanti[0], davanti[1], davanti[2] - 0.02];
let giro = 0;
{ const v = ruotaZ(ASSE_DAVANTI, PIEGA); let meglio = 1e9;
  for (let t = -0.6; t <= 0.6; t += 0.001) { const w = attorno(v, u, t); if (Math.abs(w[2]) < meglio) { meglio = Math.abs(w[2]); giro = t; } } }
const suolo = dietro[1] - RUOTE.dietro.r;
const sposta = p => [p[0] - dietro[0], p[1] - suolo, p[2] - (dietro[2] + davanti[2]) / 2];
const raddrizza = (p, sterzo) => {
  p = ruotaZ(p, PIEGA);
  if (sterzo) p = attorno(p.map((n, i) => n - perno[i]), u, giro).map((n, i) => n + perno[i]);
  return sposta(p);
};

// --- i pezzi: isole di triangoli, smistate tra ruote, sterzo e telaio
await doc.transform(weld());
const gruppi = { telaio: [], sterzo: [], dietro: [], davanti: [] };
const buffer = root.listBuffers()[0];
const inPiano = (p, c) => Math.hypot(p[1] - c[1], p[2] - c[2]);
for (const n of root.listNodes()) {
  const mesh = n.getMesh();
  if (!mesh) continue;
  const M = n.getWorldMatrix();
  for (const pr of mesh.listPrimitives()) {
    const pos = pr.getAttribute('POSITION'), nor = pr.getAttribute('NORMAL'), uv = pr.getAttribute('TEXCOORD_0'), idx = pr.getIndices().getArray();
    const N = pos.getCount(), padre = new Int32Array(N).map((_, i) => i);
    const trova = i => { while (padre[i] !== i) i = padre[i] = padre[padre[i]]; return i; };
    const visti = new Map(), P = [], D = [];
    for (let i = 0; i < N; i++) {
      const [x, y, z] = pos.getElement(i, []), [p, q, r] = nor.getElement(i, []);
      P.push([M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]);
      const d = [M[0] * p + M[4] * q + M[8] * r, M[1] * p + M[5] * q + M[9] * r, M[2] * p + M[6] * q + M[10] * r], l = Math.hypot(...d) || 1;
      D.push(d.map(v => v / l));
      const k = P[i].map(v => Math.round(v * 5000)).join();
      if (visti.has(k)) padre[trova(i)] = trova(visti.get(k)); else visti.set(k, i);
    }
    for (let t = 0; t < idx.length; t += 3) { padre[trova(idx[t])] = trova(idx[t + 1]); padre[trova(idx[t + 1])] = trova(idx[t + 2]); }
    const isole = new Map();
    for (let t = 0; t < idx.length; t += 3) { const k = trova(idx[t]); if (!isole.has(k)) isole.set(k, []); isole.get(k).push(idx[t], idx[t + 1], idx[t + 2]); }
    const scelti = { telaio: [], sterzo: [], dietro: [], davanti: [] };
    for (const tri of isole.values()) {
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const i of tri) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i][k]); hi[k] = Math.max(hi[k], P[i][k]); }
      const c = lo.map((v, k) => (v + hi[k]) / 2);
      // il cavalletto: la stampella che scende a terra a metà moto
      if (lo[0] > 0.11 && hi[1] < 0.3 && lo[2] > -0.1 && hi[2] < 0.1) continue;
      let dove = 'telaio';
      for (const [nome, w] of Object.entries(RUOTE)) {
        const raggio = Math.max(...tri.map(i => inPiano(P[i], w.c))), largo = hi[0] - lo[0];
        const tondo = inPiano(c, w.c) < 0.03 && raggio < w.r + 0.012;
        const bullone = raggio < 0.17 && largo < 0.035 && Math.max(hi[1] - lo[1], hi[2] - lo[2]) < 0.035 && Math.abs(c[0] - w.c[0]) < 0.11;
        if (tondo || bullone) dove = nome;
      }
      if (dove === 'telaio') {
        const forca = c[2] > 0.5 && inPiano(c, RUOTE.davanti.c) < 0.4;                    // steli, pinze, parafango
        const alto = c[2] > 0.35 && c[2] < 0.72 && c[1] > 0.83 && (hi[0] < 0.0 || lo[0] > 0.2 || (hi[2] - lo[2] < 0.2 && c[1] > 0.95));     // semimanubri
        const lungo = c[2] > 0.45 && c[2] < 0.75 && lo[1] > 0.35 && hi[1] < 1.0 && hi[0] - lo[0] < 0.1 && hi[1] - lo[1] > 0.3;     // canne alte
        if (forca || alto || lungo) dove = 'sterzo';
      }
      scelti[dove].push(...tri);
    }
    for (const [nome, tri] of Object.entries(scelti)) {
      if (!tri.length) continue;
      const nuovo = new Map(), ix = [], vp = [], vn = [], vt = [];
      const gira = nome === 'sterzo' || nome === 'davanti';
      for (const i of tri) {
        if (!nuovo.has(i)) {
          nuovo.set(i, nuovo.size);
          vp.push(...raddrizza(P[i], gira));
          let d = ruotaZ(D[i], PIEGA);
          if (gira) d = attorno(d, u, giro);
          vn.push(...d);
          vt.push(...uv.getElement(i, []));
        }
        ix.push(nuovo.get(i));
      }
      const acc = (tipo, arr) => doc.createAccessor().setType(tipo).setArray(arr).setBuffer(buffer);
      gruppi[nome].push(doc.createPrimitive().setMaterial(pr.getMaterial())
        .setAttribute('POSITION', acc('VEC3', new Float32Array(vp))).setAttribute('NORMAL', acc('VEC3', new Float32Array(vn)))
        .setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(vt))).setIndices(acc('SCALAR', new Uint32Array(ix))));
    }
  }
}
for (const n of root.listNodes()) n.dispose();
const scena = root.listScenes()[0];
for (const [nome, lista] of Object.entries(gruppi)) {
  const mesh = doc.createMesh(nome);
  for (const p of lista) mesh.addPrimitive(p);
  const nodo = doc.createNode(nome).setMesh(mesh);
  if (nome === 'sterzo') nodo.setExtras({ perno: sposta(perno), asse: u });
  if (nome === 'dietro' || nome === 'davanti') nodo.setExtras({ mozzo: sposta(nome === 'dietro' ? dietro : davanti), raggio: RUOTE[nome].r });
  scena.addChild(nodo);
}

// --- le immagini: via le scritte di marca, il giallo diventa rosso
for (const m of root.listMaterials()) {
  const tex = m.getBaseColorTexture(), nome = m.getName();
  if (/(linn9|inn10)SG/.test(nome)) {             // le gomme: avevano il nome del costruttore
    m.setBaseColorTexture(null).setNormalTexture(null).setMetallicRoughnessTexture(null).setBaseColorFactor([0.018, 0.018, 0.02, 1]).setMetallicFactor(0).setRoughnessFactor(0.78);
    continue;
  }
  if (!tex || !/linn[67]SG/.test(nome)) continue;
  const { data, info } = await sharp(tex.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, k = W / 1024;
  if (/linn6SG/.test(nome))                       // la targhetta sulla carena
    for (let y = Math.round(505 * k); y < 580 * k; y++) for (let x = Math.round(280 * k); x < 360 * k; x++)
      for (let c = 0; c < 3; c++) data[(y * W + x) * 3 + c] = data[(y * W + x - Math.round(90 * k)) * 3 + c];
  for (let i = 0; i < data.length; i += 3) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (/linn6SG/.test(nome) && g > 200 && b > 190 && r < g - 30) { data[i] = 22; data[i + 1] = 30; data[i + 2] = 40; continue; }   // il plexiglas, fumé
    if (r > 110 && g > r * 0.45 && b < g * 0.7) { data[i] = r * 0.66; data[i + 1] = g * 0.06; data[i + 2] = b * 0.45; }
  }
  if (/linn6SG/.test(nome)) m.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]);       // il plexiglas non fa luce
  tex.setImage(await sharp(data, { raw: info }).png().toBuffer()).setMimeType('image/png');
}

// il tondo sul serbatoio aveva un segno che pare uno stemma: resta un tappo liscio
const cromatico = root.listMaterials().find(m => /linn7SG/.test(m.getName()));
for (const [tex, raggio, colore] of [[cromatico.getBaseColorTexture(), 34, [58, 60, 64]], [cromatico.getNormalTexture(), 27, [128, 128, 255]], [cromatico.getMetallicRoughnessTexture(), 34, null]]) {
  const { data, info } = await sharp(tex.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, k = W / 1024, cx = 593 * k, cy = 570 * k, r = raggio * k;
  const base = colore ?? [...data.subarray((Math.round(cy) * W + Math.round(cx)) * 3, (Math.round(cy) * W + Math.round(cx)) * 3 + 3)];
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++)
    if (Math.hypot(x - cx, y - cy) <= r) data.set(base, (y * W + x) * 3);
  tex.setImage(await sharp(data, { raw: info }).png().toBuffer()).setMimeType('image/png');
}

await MeshoptSimplifier.ready;
await doc.transform(weld());
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives())
  simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: telefono ? 0.3 : 0.55, error: telefono ? 0.0025 : 0.0008, lockBorder: false });
const lato = telefono ? 512 : 1024;
await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [lato, lato], quality: 86 }),
  quantize({ quantizeNormal: 10, quantizeTexcoord: 14 }));
doc.createExtension(EXTTextureWebP).setRequired(true);
root.getAsset().copyright = 'SPY-HYPERSPORT (c) Amvall - CC BY 4.0 - modificato';
let tri = 0;
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) tri += p.getIndices().getCount() / 3;
await io.write(a, doc);
console.log('triangoli', tri, 'giro', giro.toFixed(3));
