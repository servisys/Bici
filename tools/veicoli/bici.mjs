// La bici di chi gioca: parte da "Road Bike" di Tanya Andreeva (CC BY 4.0, vedi
// assets/veicoli/CREDITI.md). La porta in metri, separa ruote, guarnitura e pedali (che girano),
// fa rosso il telaio e la alleggerisce. Nel modello non ci sono immagini né marchi.
//   npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer
//   node tools/veicoli/bici.mjs road.glb assets/veicoli/bici.glb
//   node tools/veicoli/bici.mjs road.glb assets/veicoli/bici-telefono.glb telefono
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, simplifyPrimitive, quantize, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { normali } from './normali.mjs';

const [da, a, telefono] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(da);
const root = doc.getRoot();

// --- le misure del modello originale (il muso guarda +x)
const S = 0.431, RUOTA_Y = 0.80, RUOTA_X = { dietro: -1.155, davanti: 1.16 };
const MOVIMENTO = [-0.215, 0.635], PEDALI = { sinistro: [-0.59, 0.49], destro: [0.165, 0.775] };
const metri = ([x, y, z]) => [-z * S, y * S, x * S];
const COLORI = { 'orange.metal': [[0.45, 0.008, 0.014], 0.45, 0.28], 'Blue': [[0.45, 0.008, 0.014], 0.45, 0.28], 'wheel.orange': [[0.3, 0.16, 0.06], 0, 0.8] };
for (const m of root.listMaterials()) {
  const c = COLORI[m.getName()];
  if (c) m.setBaseColorFactor([...c[0], 1]).setMetallicFactor(c[1]).setRoughnessFactor(c[2]);
  m.setDoubleSided(true);
}

const pezzo = (nome, lo, hi) => {
  if (/^Plane\.026/.test(nome)) return 'pedale_sinistro';
  if (/^Plane\.018/.test(nome)) return 'pedale_destro';
  if (/^(Plane\.006|Circle\.0(26|39|40|41|42|43|44))_/.test(nome)) return 'guarnitura';
  if (/^(wheel|protector|spitsi|Circle\.0(02|20|27|19|18|28))/.test(nome)) return (lo[0] + hi[0] < 0 ? 'dietro' : 'davanti');
  return 'telaio';
};
const gruppi = new Map();
for (const n of root.listNodes()) {
  const mesh = n.getMesh();
  if (!mesh) continue;
  const M = n.getWorldMatrix();
  for (const pr of mesh.listPrimitives()) {
    const pos = pr.getAttribute('POSITION'), N = pos.getCount();
    const idx = pr.getIndices()?.getArray() ?? [...Array(N).keys()];
    const P = [], primo = [], visti = new Map(), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < N; i++) {
      const [x, y, z] = pos.getElement(i, []);
      const v = [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]];
      P.push(v);
      const chiave = v.map(n => Math.round(n * 2000)).join();          // le normali si rifanno dopo: qui conta la maglia unita
      if (!visti.has(chiave)) visti.set(chiave, i);
      primo.push(visti.get(chiave));
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); }
    }
    const dove = pezzo(n.getName(), lo, hi);
    if (!gruppi.has(dove)) gruppi.set(dove, new Map());
    const g = gruppi.get(dove), m = pr.getMaterial();
    if (!g.has(m)) g.set(m, { p: [], i: [] });
    const out = g.get(m), base = out.p.length / 3;
    for (let i = 0; i < N; i++) out.p.push(...metri(P[i]));
    for (const i of idx) out.i.push(base + primo[i]);
  }
}
const buffer = root.listBuffers()[0];
for (const n of root.listNodes()) n.dispose();
for (const m of root.listMeshes()) m.dispose();
const scena = root.listScenes()[0];
const centro = ([x, y]) => metri([x, y, 0]);
for (const [nome, lista] of gruppi) {
  const mesh = doc.createMesh(nome);
  for (const [materiale, v] of lista) {
    const acc = (tipo, arr) => doc.createAccessor().setType(tipo).setArray(arr).setBuffer(buffer);
    mesh.addPrimitive(doc.createPrimitive().setMaterial(materiale).setAttribute('POSITION', acc('VEC3', new Float32Array(v.p))).setIndices(acc('SCALAR', new Uint32Array(v.i))));
  }
  const nodo = doc.createNode(nome).setMesh(mesh);
  if (nome === 'dietro' || nome === 'davanti') nodo.setExtras({ mozzo: centro([RUOTA_X[nome], RUOTA_Y]) });
  if (nome === 'guarnitura') nodo.setExtras({ mozzo: centro(MOVIMENTO) });
  if (nome.startsWith('pedale')) nodo.setExtras({ mozzo: centro(PEDALI[nome.slice(7)]) });
  scena.addChild(nodo);
}

await MeshoptSimplifier.ready;
await doc.transform(weld());
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives())
  if (p.getIndices().getCount() > 900)
    simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: telefono ? 0.1 : 0.2, error: telefono ? 0.006 : 0.0025, lockBorder: false });
normali(doc);
await doc.transform(weld(), prune(), quantize({ quantizeNormal: 10 }));
root.getAsset().copyright = 'Road Bike (c) Tanya Andreeva - CC BY 4.0 - modificato';
let tri = 0;
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) tri += p.getIndices().getCount() / 3;
await io.write(a, doc);
console.log('triangoli', tri, [...gruppi.keys()].join(' '));
