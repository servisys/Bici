// L'auto del giocatore: parte dal "Car Concept" di Khronos (CC BY 4.0, vedi assets/veicoli/CREDITI.md),
// toglie loghi, motore e parti che non si vedono, alleggerisce la maglia e le immagini per il telefono.
//   npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer sharp
//   node tools/veicoli/auto.mjs CarConcept.glb assets/veicoli/auto.glb
//   node tools/veicoli/auto.mjs CarConcept.glb assets/veicoli/auto-telefono.glb telefono
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplifyPrimitive, textureCompress, quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [da, a, telefono] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(da);
const root = doc.getRoot();

// coperti dalla carrozzeria, minuscoli, o col marchio
const VIA = /^(Engine|BodyHoodInterior|BodyHoodUnder|InteriorPedal|InteriorSteeringEmblem|InteriorFloormats)/;
for (const n of root.listNodes()) if (VIA.test(n.getName())) n.setMesh(null);

for (const e of root.listExtensionsUsed())
  if (/variants|transmission|iridescence/.test(e.extensionName)) e.dispose();

for (const m of root.listMaterials()) {
  const nome = m.getName();
  if (nome === 'Glass') m.setBaseColorFactor([0.03, 0.05, 0.065, 0.42]).setAlphaMode('BLEND').setMetallicFactor(0.2).setRoughnessFactor(0.04);
  if (nome === 'License') m.setBaseColorTexture(null).setBaseColorFactor([0.85, 0.86, 0.87, 1]);      // la targa la scrive il gioco
  if (nome === 'Tireside') m.setBaseColorTexture(null).setNormalTexture(null).setBaseColorFactor([0.018, 0.018, 0.02, 1]).setRoughnessFactor(0.75);   // c'erano scritte con marchi
  if (m.getEmissiveFactor().every(v => !v) || nome === 'License') m.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]);
  if (nome === 'Mechanical') m.setNormalTexture(null).setMetallicRoughnessTexture(null).setRoughnessFactor(0.6);
}

await MeshoptSimplifier.ready;
await doc.transform(weld());
const fatte = new Set();
for (const n of root.listNodes()) {
  const mesh = n.getMesh();
  if (!mesh) continue;
  // tergicristalli, pinze e cerchi hanno molti più triangoli di quanti se ne vedano
  const [ratio, error] = /Wipers|BrakePad/.test(n.getName()) ? [0.06, 0.02] : /Rim|Seats|InteriorRear|^$/.test(n.getName()) ? [0.3, 0.004]
    : /^(Body|Wheel)/.test(n.getName()) ? telefono ? [0.42, 0.002] : [0.75, 0.0004] : [0.42, 0.002];      // la lamiera quasi intera, sennò si ammacca
  for (const prim of mesh.listPrimitives()) {
    if (fatte.has(prim)) continue;
    fatte.add(prim);
    simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio, error, lockBorder: false });
  }
}
await doc.transform(prune(), dedup(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 86 }),
  quantize({ quantizeNormal: 10, quantizeTexcoord: 14 }));
doc.createExtension(EXTTextureWebP).setRequired(true);
root.getAsset().copyright = 'Car Concept (c) 2024 Darmstadt Graphics Group GmbH, Eric Chadwick - CC BY 4.0 - modificato';

let tri = 0;
for (const n of root.listNodes()) for (const p of n.getMesh()?.listPrimitives() ?? []) tri += p.getIndices().getCount() / 3;
await io.write(a, doc);
console.log('triangoli', tri);
