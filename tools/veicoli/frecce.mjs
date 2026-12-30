// L'MB-339 delle acrobazie: parte da "Aermacchi MB 339" di helijah (CC BY 4.0, vedi
// assets/veicoli/CREDITI.md). Gli gira il muso verso +z, toglie il carrello (vola sempre)
// e la strumentazione del cruscotto, che da fuori non si vede.
//   npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 sharp
//   node tools/veicoli/frecce.mjs mb339.glb assets/veicoli/frecce.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, quantize, weld, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { normali } from './normali.mjs';

const [da, a] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(da);
const root = doc.getRoot();
const ALTO = 2.15;                                   // l'ugello finisce a 1,68 come quello di prima, dove nascono le scie
const metri = ([x, y, z]) => [z, y + ALTO, -x];

// nome del materiale -> colore, metallo, ruvidità, opacità; quelli non elencati (e senza livrea) si scartano
const TINTE = {
  '_seat.png': [[0.02, 0.022, 0.02], 0, 0.8], '_interior.png': [[0.025, 0.028, 0.03], 0, 0.85],
  '_panel.png.002': [[0.012, 0.012, 0.014], 0, 0.6], '_yoke.png': [[0.008, 0.008, 0.008], 0.3, 0.5],
  'transparentExt': [[0.18, 0.3, 0.42], 0.4, 0.04, 0.34], 'transparentRed': [[0.6, 0.01, 0.01], 0, 0.3, 0.8],
};
const livrea = root.listTextures()[0];
const buoni = new Set();
for (const m of root.listMaterials()) {
  const nome = m.getName().replace('DefaultWhite', '');
  if (m.getBaseColorTexture() === livrea) { m.setName('livrea').setMetallicFactor(0.25).setRoughnessFactor(0.34); buoni.add(m); }
  else if (TINTE[nome]) {
    const [c, metallo, ruvido, alfa = 1] = TINTE[nome];
    m.setBaseColorTexture(null).setBaseColorFactor([...c, alfa]).setMetallicFactor(metallo).setRoughnessFactor(ruvido)
      .setAlphaMode(alfa < 1 ? 'BLEND' : 'OPAQUE').setName(nome.startsWith('transparent') ? nome : 'abitacolo' + nome);
    buoni.add(m);
  }
  m.setDoubleSided(true).setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]);
}

// ruote, gambe e portelli del carrello, riconosciuti da dove stanno (coordinate del modello, muso a -x)
const carrello = (lo, hi) =>
  (lo[0] > -4.62 && hi[0] < -3.65 && Math.max(-lo[2], hi[2]) < 0.16 && lo[1] < -0.95) ||
  (lo[0] > -0.4 && hi[0] < 0.5 && Math.min(Math.abs(lo[2]), Math.abs(hi[2])) > 0.95 && Math.max(Math.abs(lo[2]), Math.abs(hi[2])) < 2.2 && lo[1] < -0.9 && lo[2] * hi[2] > 0);

const gruppi = new Map();
let tolti = 0;
for (const n of root.listNodes()) {
  const mesh = n.getMesh();
  if (!mesh) continue;
  const M = n.getWorldMatrix();
  for (const pr of mesh.listPrimitives()) {
    const m = pr.getMaterial();
    if (!buoni.has(m)) continue;
    const pos = pr.getAttribute('POSITION'), uv = pr.getAttribute('TEXCOORD_0'), N = pos.getCount();
    const idx = pr.getIndices()?.getArray() ?? [...Array(N).keys()];
    const P = [], visti = new Map(), uguale = [];
    for (let i = 0; i < N; i++) {
      const [x, y, z] = pos.getElement(i, []);
      const v = [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]];
      P.push(v);
      const k = v.map(n => Math.round(n * 1000)).join();
      if (!visti.has(k)) visti.set(k, i);
      uguale.push(visti.get(k));
    }
    // pezzi staccati l'uno dall'altro: unione dei vertici collegati dai triangoli
    const padre = uguale.slice(), capo = i => padre[i] === i ? i : (padre[i] = capo(padre[i]));
    for (let t = 0; t < idx.length; t += 3) { const c = capo(idx[t]); padre[capo(idx[t + 1])] = c; padre[capo(idx[t + 2])] = c; }
    const casse = new Map();
    for (const i of idx) {
      const c = capo(i);
      if (!casse.has(c)) casse.set(c, [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]);
      const [lo, hi] = casse.get(c);
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i][k]); hi[k] = Math.max(hi[k], P[i][k]); }
    }
    if (!gruppi.has(m)) gruppi.set(m, { p: [], t: [], i: [] });
    const out = gruppi.get(m), nuovo = new Map();
    for (let t = 0; t < idx.length; t += 3) {
      if (carrello(...casse.get(capo(idx[t])))) { tolti++; continue; }
      for (const i of [idx[t], idx[t + 1], idx[t + 2]]) {
        if (!nuovo.has(i)) {
          nuovo.set(i, out.p.length / 3);
          out.p.push(...metri(P[i]));
          if (uv) out.t.push(...uv.getElement(i, []));
        }
        out.i.push(nuovo.get(i));
      }
    }
  }
}
const buffer = root.listBuffers()[0];
for (const n of root.listNodes()) n.dispose();
for (const m of root.listMeshes()) m.dispose();
const mesh = doc.createMesh('frecce');
for (const [materiale, v] of gruppi) {
  const acc = (tipo, arr) => doc.createAccessor().setType(tipo).setArray(arr).setBuffer(buffer);
  const p = doc.createPrimitive().setMaterial(materiale).setAttribute('POSITION', acc('VEC3', new Float32Array(v.p))).setIndices(acc('SCALAR', new Uint32Array(v.i)));
  if (materiale.getBaseColorTexture()) p.setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(v.t)));
  mesh.addPrimitive(p);
}
root.listScenes()[0].addChild(doc.createNode('frecce').setMesh(mesh));
normali(doc);
await doc.transform(weld(), prune(), textureCompress({ encoder: sharp, targetFormat: 'jpeg', quality: 90 }), quantize({ quantizeNormal: 10 }));
root.getAsset().copyright = 'Aermacchi MB 339 (c) helijah - CC BY 4.0 - modificato';
let tri = 0;
for (const p of mesh.listPrimitives()) tri += p.getIndices().getCount() / 3;
await io.write(a, doc);
console.log('triangoli', tri, 'tolti', tolti);
