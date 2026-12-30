// Il treno: parte da "Train - British Rail Class 91 Power Car" e "Train - Mark 4 Carriage" di
// timblewee (CC BY 4.0, vedi assets/veicoli/CREDITI.md). Toglie scritte e loghi, mette i nostri
// colori, gira il muso della locomotiva verso +z, appoggia le ruote a terra e alleggerisce molto.
//   npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer
//   node tools/veicoli/treno.mjs loco.glb carrozza.glb assets/veicoli/treno.glb [telefono]
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, quantize, weld, simplifyPrimitive } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { normali } from './normali.mjs';

const [loco, coach, a, telefono] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = new Document(), buffer = doc.createBuffer(), scena = doc.createScene();

const VIA = /Logo|Sign|Live_Wires/;                            // marchi, targa col nome, fili
const COLORI = { Body: [0.36, 0.008, 0.014], 'Red.001': [0.8, 0.8, 0.82], Cream: [0.62, 0.64, 0.66], Roof_Black: [0.1, 0.11, 0.12], Roof_Grey: [0.2, 0.22, 0.24], Dark_Grey: [0.2, 0.22, 0.25], Dark_Grey_with_moss: [0.2, 0.22, 0.25] };
const materiali = new Map();
const materiale = m => {
  const nome = m.getName();
  if (!materiali.has(nome)) {
    const [r, g, b, alfa] = m.getBaseColorFactor(), c = COLORI[nome] || [r, g, b];
    const vernice = nome === 'Body' || nome in COLORI;
    materiali.set(nome, doc.createMaterial(nome).setBaseColorFactor([...c, alfa])
      .setMetallicFactor(vernice ? 0.3 : Math.min(0.85, m.getMetallicFactor()))
      .setRoughnessFactor(vernice ? 0.32 : Math.max(0.2, m.getRoughnessFactor()))
      .setAlphaMode(m.getAlphaMode()).setDoubleSided(true));
  }
  return materiali.get(nome);
};

for (const [file, nome, verso] of [[loco, 'locomotiva', -1], [coach, 'carrozza', 1]]) {
  const da = await io.read(file);
  const gruppi = new Map();
  for (const n of da.getRoot().listNodes()) {
    const mesh = n.getMesh();
    if (!mesh) continue;
    const M = n.getWorldMatrix();
    for (const pr of mesh.listPrimitives()) {
      if (VIA.test(pr.getMaterial().getName())) continue;
      const m = materiale(pr.getMaterial());
      if (!gruppi.has(m)) gruppi.set(m, { p: [], i: [], visti: new Map() });
      const g = gruppi.get(m), pos = pr.getAttribute('POSITION'), suo = [];
      for (let i = 0; i < pos.getCount(); i++) {
        const [x, y, z] = pos.getElement(i, []);
        const v = [verso * (M[0] * x + M[4] * y + M[8] * z + M[12]), M[1] * x + M[5] * y + M[9] * z + M[13] - 0.207, verso * (M[2] * x + M[6] * y + M[10] * z + M[14])];
        const k = v.map(q => Math.round(q * 1000)).join();           // vertici uniti per sola posizione
        if (!g.visti.has(k)) { g.visti.set(k, g.p.length / 3); g.p.push(...v); }
        suo.push(g.visti.get(k));
      }
      for (const i of pr.getIndices()?.getArray() ?? [...Array(pos.getCount()).keys()]) g.i.push(suo[i]);
    }
  }
  const mesh = doc.createMesh(nome);
  for (const [m, g] of gruppi) {
    const acc = (tipo, arr) => doc.createAccessor().setType(tipo).setArray(arr).setBuffer(buffer);
    mesh.addPrimitive(doc.createPrimitive().setMaterial(m).setAttribute('POSITION', acc('VEC3', new Float32Array(g.p))).setIndices(acc('SCALAR', new Uint32Array(g.i))));
  }
  scena.addChild(doc.createNode(nome).setMesh(mesh));
}

await MeshoptSimplifier.ready;
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives())
  if (p.getIndices().getCount() > 1500)
    simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: telefono ? 0.04 : 0.1, error: telefono ? 0.004 : 0.0015, lockBorder: false });
normali(doc);
await doc.transform(weld(), prune(), quantize({ quantizeNormal: 10 }));
doc.getRoot().getAsset().copyright = 'Class 91 and Mark 4 (c) timblewee - CC BY 4.0 - modificati';
await io.write(a, doc);
console.log(doc.getRoot().listMeshes().map(m => `${m.getName()} ${m.listPrimitives().reduce((t, p) => t + p.getIndices().getCount() / 3, 0)}`).join(', '));
