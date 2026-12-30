// L'aereo da turismo: parte da "plane_low_poly" di Grapic_artplay (CC BY 4.0, vedi
// assets/veicoli/CREDITI.md). Lo porta in metri, separa l'elica (che gira) e fa rosso l'azzurro.
//   npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 sharp
//   node tools/veicoli/aereo.mjs plane.glb assets/veicoli/aereo.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, quantize, weld, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { normali } from './normali.mjs';

const [da, a] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(da);
const root = doc.getRoot();

// misure del modello originale (muso già a +z)
const S = 3.24, MEZZERIA = -0.605, SUOLO = 0.35, ELICA = [-0.605, 0.78, 0.215];
const metri = ([x, y, z]) => [(x - MEZZERIA) * S, (y - SUOLO) * S, z * S + 2.75];

const materiale = root.listMaterials()[0];
const colore = materiale.getBaseColorTexture();
const { data, info } = await sharp(colore.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
for (let i = 0; i < data.length; i += 3) {
  const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
  if (b > 140 && b > r * 1.6 && g > r * 1.3) { data[i] = Math.round(b * 0.72); data[i + 1] = Math.round(b * 0.06); data[i + 2] = Math.round(b * 0.12); }
}
// il fregio a quadretti sopra l'ala diventa lamiera come il resto
for (let y = 458; y < 506; y++) for (let x = 12; x < 150; x++) {
  const i = (y * info.width + x) * info.channels;
  if (data[i] + data[i + 1] + data[i + 2] > 60) data.copy(data, i, (420 * info.width + x) * info.channels, (420 * info.width + x) * info.channels + 3);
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
    for (const i of p.getIndices()?.getArray() ?? [...Array(pos.getCount()).keys()]) I.push(base + i);
  }
}
// pezzi staccati: vertici uniti per posizione e collegati dai triangoli
const visti = new Map(), uguale = V.map((v, i) => { const k = v.map(n => Math.round(n * 1000)).join(); if (!visti.has(k)) visti.set(k, i); return visti.get(k); });
const padre = uguale.slice(), capo = i => padre[i] === i ? i : (padre[i] = capo(padre[i]));
for (let t = 0; t < I.length; t += 3) { const c = capo(I[t]); padre[capo(I[t + 1])] = c; padre[capo(I[t + 2])] = c; }
const indietro = new Map();                          // il punto più arretrato di ogni pezzo
for (const i of I) { const c = capo(i); indietro.set(c, Math.min(indietro.get(c) ?? 1e9, V[i][2])); }
const gruppi = {};
for (let t = 0; t < I.length; t += 3) {
  const nome = indietro.get(capo(I[t])) >= 0.16 ? 'elica' : 'corpo';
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
  if (nome === 'elica') nodo.setExtras({ mozzo: metri(ELICA) });
  root.listScenes()[0].addChild(nodo);
}
normali(doc);
await doc.transform(weld(), prune(), textureCompress({ encoder: sharp, targetFormat: 'jpeg', quality: 90, slots: /baseColor|normal/ }), quantize({ quantizeNormal: 10 }));
root.getAsset().copyright = 'plane_low_poly (c) Grapic_artplay - CC BY 4.0 - modificato';
await io.write(a, doc);
console.log(Object.entries(gruppi).map(([n, g]) => `${n} ${g.i.length / 3}`).join(', '));
