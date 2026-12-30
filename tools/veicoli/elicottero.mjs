// L'elicottero: parte da "Helicopter" di irs1182 (CC BY 4.0, vedi assets/veicoli/CREDITI.md).
// Lo porta in metri col muso a +z e i pattini a terra, separa rotore e rotore di coda (che girano)
// e fa rossa la vernice verde.
//   npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 sharp
//   node tools/veicoli/elicottero.mjs heli.glb assets/veicoli/elicottero.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, quantize, weld, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { normali } from './normali.mjs';

const [da, a] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(da);
const root = doc.getRoot();

// misure del modello originale (muso a -x)
const S = 0.0072, SUOLO = -92.8, MOZZO = 83.5, CODA = [858, 285, -25];
const metri = ([x, y, z]) => [z * S, (y - SUOLO) * S, -(x - MOZZO) * S - 0.2];

const materiale = root.listMaterials()[0];
const colore = materiale.getBaseColorTexture();
const { data, info } = await sharp(colore.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
for (let i = 0; i < data.length; i += 3) {
  const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
  if (g > r * 1.12 && g > b * 1.02 && g > 16) {
    const l = g / 80;                                    // il verde della vernice sta attorno a 80
    data[i] = Math.min(255, 168 * l); data[i + 1] = Math.min(255, 18 * l); data[i + 2] = Math.min(255, 28 * l);
  }
}
colore.setImage(await sharp(data, { raw: info }).jpeg({ quality: 90 }).toBuffer()).setMimeType('image/jpeg');
materiale.setName('vernice').setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null).setEmissiveFactor([0, 0, 0])
  .setMetallicFactor(0.3).setRoughnessFactor(0.34).setDoubleSided(true);

const V = [], T = [], I = [];
for (const n of root.listNodes()) {
  const mesh = n.getMesh();
  if (!mesh) continue;
  const M = n.getWorldMatrix();
  for (const p of mesh.listPrimitives()) {
    const pos = p.getAttribute('POSITION'), uv = p.getAttribute('TEXCOORD_0'), base = V.length;
    for (let i = 0; i < pos.getCount(); i++) {
      const [x, y, z] = pos.getElement(i, []);
      V.push([M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]);
      T.push(uv.getElement(i, []));
    }
    for (const i of p.getIndices().getArray()) I.push(base + i);
  }
}
// pezzi staccati: vertici uniti per posizione e collegati dai triangoli
const visti = new Map(), uguale = V.map((v, i) => { const k = v.map(n => Math.round(n * 10)).join(); if (!visti.has(k)) visti.set(k, i); return visti.get(k); });
const padre = uguale.slice(), capo = i => padre[i] === i ? i : (padre[i] = capo(padre[i]));
for (let t = 0; t < I.length; t += 3) { const c = capo(I[t]); padre[capo(I[t + 1])] = c; padre[capo(I[t + 2])] = c; }
const casse = new Map();
for (const i of I) {
  const c = capo(i);
  if (!casse.has(c)) casse.set(c, [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]);
  const [lo, hi] = casse.get(c);
  for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], V[i][k]); hi[k] = Math.max(hi[k], V[i][k]); }
}
const dove = ([lo, hi]) => {
  if (lo[1] >= 325 && hi[0] < 500) return 'rotore';
  if (lo[0] > 785 && lo[1] > 165 && lo[2] > -33 && hi[2] < 1 && (hi[2] < -20 || (lo[1] > 255 && hi[1] < 315))) return 'coda';
  return 'corpo';
};
const gruppi = {};
for (let t = 0; t < I.length; t += 3) {
  const nome = dove(casse.get(capo(I[t])));
  const g = gruppi[nome] ||= { p: [], t: [], i: [], nuovo: new Map() };
  for (const i of [I[t], I[t + 1], I[t + 2]]) {
    if (!g.nuovo.has(i)) { g.nuovo.set(i, g.p.length / 3); g.p.push(...metri(V[i])); g.t.push(...T[i]); }
    g.i.push(g.nuovo.get(i));
  }
}
const buffer = root.listBuffers()[0];
for (const n of root.listNodes()) n.dispose();
for (const m of root.listMeshes()) m.dispose();
for (const [nome, v] of Object.entries(gruppi)) {
  const acc = (tipo, arr) => doc.createAccessor().setType(tipo).setArray(arr).setBuffer(buffer);
  const p = doc.createPrimitive().setMaterial(materiale).setAttribute('POSITION', acc('VEC3', new Float32Array(v.p)))
    .setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(v.t))).setIndices(acc('SCALAR', new Uint32Array(v.i)));
  const nodo = doc.createNode(nome).setMesh(doc.createMesh(nome).addPrimitive(p));
  if (nome === 'rotore') nodo.setExtras({ mozzo: metri([MOZZO, 337, 0]) });
  if (nome === 'coda') nodo.setExtras({ mozzo: metri(CODA) });
  root.listScenes()[0].addChild(nodo);
}
normali(doc);
await doc.transform(weld(), prune(), textureCompress({ encoder: sharp, targetFormat: 'jpeg', quality: 90, slots: /baseColor|normal/ }), quantize({ quantizeNormal: 10 }));
root.getAsset().copyright = 'Helicopter (c) irs1182 - CC BY 4.0 - modificato';
await io.write(a, doc);
console.log(Object.entries(gruppi).map(([n, g]) => `${n} ${g.i.length / 3}`).join(', '));
