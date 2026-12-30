// La corriera del giocatore: parte da "Generic Town Bus" di own.guest (CC BY 4.0, vedi
// assets/veicoli/CREDITI.md). La porta in metri, separa le ruote, la fa blu (la scritta la mette il gioco) e i
// cerchi d'acciaio. È leggera: un file solo per computer e telefono.
//   npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 sharp
//   node tools/veicoli/corriera.mjs bus.glb assets/veicoli/corriera.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune, textureCompress, quantize, weld } from '@gltf-transform/functions';
import sharp from 'sharp';

const [da, a] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(da);
const root = doc.getRoot();

// --- le misure del modello originale (il muso guarda +x)
const S = 0.088, MEZZO = 1.05, SUOLO = -1.4, RAGGIO = 5.7;
const ASSI = { dietro: -24.6, davanti: 36 }, MOZZO = 4.3;
const metri = ([x, y, z]) => [-z * S, (y - SUOLO) * S, (x - MEZZO) * S];

const blu = [0.006, 0.08, 0.27], notte = [0.003, 0.02, 0.07];
const COLORI = { seat: blu, standard111: blu, standard1111: notte, standard21: blu };
for (const m of root.listMaterials()) {
  const nome = m.getName();
  if (COLORI[nome]) m.setBaseColorFactor([...COLORI[nome], 1]).setMetallicFactor(0.2).setRoughnessFactor(0.35);
  if (nome === 'glass') m.setBaseColorFactor([0.03, 0.06, 0.09, 0.32]).setAlphaMode('BLEND').setMetallicFactor(0.4).setRoughnessFactor(0.05);
  m.setDoubleSided(true);
  for (const e of ['KHR_materials_transmission']) m.setExtension(e, null);
}
for (const e of root.listExtensionsUsed()) if (/transmission/.test(e.extensionName)) e.dispose();

// --- l'immagine dei cerchi: da azzurri a grigio acciaio (la scritta del modello si toglie più sotto)
for (const t of root.listTextures()) {
  const { data, info } = await sharp(t.getImage()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 2] > data[i] + 50) { const v = (data[i] + data[i + 1] + data[i + 2]) / 3 * 1.05; data[i] = v; data[i + 1] = v * 1.01; data[i + 2] = v * 1.04; }
  t.setImage(await sharp(data, { raw: info }).png().toBuffer()).setMimeType('image/png');
}

// --- i pezzi: le isole di triangoli attorno a un mozzo sono ruota, il resto è carrozzeria
const gruppi = new Map();
const nomeRuota = (asse, lato) => `${asse}_${lato}`;
for (const n of root.listNodes()) {
  const mesh = n.getMesh();
  if (!mesh) continue;
  const M = n.getWorldMatrix();
  for (const pr of mesh.listPrimitives()) {
    if (pr.getMaterial().getName() === '1616862037160') continue;          // la scritta "TOWN BUS": la scrive il gioco
    const pos = pr.getAttribute('POSITION'), nor = pr.getAttribute('NORMAL'), uv = pr.getAttribute('TEXCOORD_0'), N = pos.getCount();
    const idx = pr.getIndices()?.getArray() ?? [...Array(N).keys()];
    const padre = new Int32Array(N).map((_, i) => i);
    const trova = i => { while (padre[i] !== i) i = padre[i] = padre[padre[i]]; return i; };
    const visti = new Map(), P = [], D = [];
    for (let i = 0; i < N; i++) {
      const [x, y, z] = pos.getElement(i, []), [p, q, r] = nor.getElement(i, []);
      P.push([M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]);
      const d = [M[0] * p + M[4] * q + M[8] * r, M[1] * p + M[5] * q + M[9] * r, M[2] * p + M[6] * q + M[10] * r], l = Math.hypot(...d) || 1;
      D.push([-d[2] / l, d[1] / l, d[0] / l]);
      const k = P[i].map(v => Math.round(v * 500)).join();
      if (visti.has(k)) padre[trova(i)] = trova(visti.get(k)); else visti.set(k, i);
    }
    for (let t = 0; t < idx.length; t += 3) { padre[trova(idx[t])] = trova(idx[t + 1]); padre[trova(idx[t + 1])] = trova(idx[t + 2]); }
    const isole = new Map();
    for (let t = 0; t < idx.length; t += 3) { const k = trova(idx[t]); if (!isole.has(k)) isole.set(k, []); isole.get(k).push(idx[t], idx[t + 1], idx[t + 2]); }
    for (const tri of isole.values()) {
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const i of tri) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i][k]); hi[k] = Math.max(hi[k], P[i][k]); }
      const c = lo.map((v, k) => (v + hi[k]) / 2);
      let dove = 'corpo';
      for (const [asse, x] of Object.entries(ASSI)) {
        const raggio = tri.reduce((r, i) => Math.max(r, Math.hypot(P[i][0] - x, P[i][1] - MOZZO)), 0);
        if (raggio < RAGGIO + 0.3 && Math.abs(c[2]) > 5 && Math.hypot(c[0] - x, c[1] - MOZZO) < 4) dove = nomeRuota(asse, c[2] < 0 ? 'sinistra' : 'destra');
      }
      if (!gruppi.has(dove)) gruppi.set(dove, new Map());
      const g = gruppi.get(dove), m = pr.getMaterial();
      if (!g.has(m)) g.set(m, { p: [], n: [], t: [], i: [] });
      const out = g.get(m), nuovo = new Map();
      for (const i of tri) {
        if (!nuovo.has(i)) { nuovo.set(i, out.p.length / 3); out.p.push(...metri(P[i])); out.n.push(...D[i]); out.t.push(...(uv ? uv.getElement(i, []) : [0, 0])); }
        out.i.push(nuovo.get(i));
      }
    }
  }
}
const buffer = root.listBuffers()[0];
for (const n of root.listNodes()) n.dispose();
for (const m of root.listMeshes()) m.dispose();
const scena = root.listScenes()[0];
for (const [nome, lista] of gruppi) {
  const mesh = doc.createMesh(nome);
  for (const [materiale, v] of lista) {
    const acc = (tipo, arr) => doc.createAccessor().setType(tipo).setArray(arr).setBuffer(buffer);
    mesh.addPrimitive(doc.createPrimitive().setMaterial(materiale).setAttribute('POSITION', acc('VEC3', new Float32Array(v.p)))
      .setAttribute('NORMAL', acc('VEC3', new Float32Array(v.n))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(v.t))).setIndices(acc('SCALAR', new Uint32Array(v.i))));
  }
  const nodo = doc.createNode(nome).setMesh(mesh);
  if (nome !== 'corpo') {
    const [asse, lato] = nome.split('_');
    const x = [...lista.values()].flatMap(v => v.p.filter((_, i) => i % 3 === 0));
    const mezzo = (x.reduce((a, b) => Math.min(a, b)) + x.reduce((a, b) => Math.max(a, b))) / 2;
    nodo.setExtras({ mozzo: [mezzo, (MOZZO - SUOLO) * S, (ASSI[asse] - MEZZO) * S], raggio: RAGGIO * S });
  }
  scena.addChild(nodo);
}
await doc.transform(weld(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 88 }), quantize({ quantizeNormal: 10, quantizeTexcoord: 14 }));
doc.createExtension(EXTTextureWebP).setRequired(true);
root.getAsset().copyright = 'Generic Town Bus (c) own.guest - CC BY 4.0 - modificato';
await io.write(a, doc);
console.log([...gruppi.keys()].join(' '));
