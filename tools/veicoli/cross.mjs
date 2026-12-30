// La moto da cross del giocatore: parte da "2 stroke dirt-bike" di moto man 135 (CC BY 4.0, vedi
// assets/veicoli/CREDITI.md). La porta in metri, separa ruote e sterzo, la fa arancione con
// materiali da moto e la alleggerisce. Nel modello non ci sono immagini né marchi.
//   npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer
//   node tools/veicoli/cross.mjs dirt.glb assets/veicoli/cross.glb
//   node tools/veicoli/cross.mjs dirt.glb assets/veicoli/cross-telefono.glb telefono
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, simplifyPrimitive, quantize, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const [da, a, telefono] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(da);
const root = doc.getRoot();

// --- le misure del modello originale (il muso guarda +x)
const S = 0.0138, RAGGIO = 24.5, SUOLO = -39.4, MEZZO = 44.75;
const ASSI = { dietro: [-54.5, -14.9], davanti: [53.95, -14.25] };
const CANNOTTO = 28 * Math.PI / 180;
const XC = (ASSI.dietro[0] + ASSI.davanti[0]) / 2;
const metri = ([x, y, z]) => [-(z - MEZZO) * S, (y - SUOLO) * S, (x - XC) * S];
const u = [0, Math.cos(CANNOTTO), -Math.sin(CANNOTTO)];

// colore del modello → [colore (lineare), metallo, ruvidità]
const MATERIALI = {
  color_0: [[0.015, 0.015, 0.016], 0.5, 0.42], color_10988977: [[0.5, 0.52, 0.55], 1, 0.38],
  color_12561038: [[0.62, 0.4, 0.14], 1, 0.28], color_14077624: [[0.8, 0.55, 0.06], 0.2, 0.4],
  color_15277357: [[0.03, 0.03, 0.033], 0.6, 0.4], color_16448250: [[0.8, 0.81, 0.82], 0, 0.32],
  color_2828838: [[0.012, 0.012, 0.013], 0, 0.88], color_2829873: [[0.02, 0.021, 0.024], 0, 0.75],
  color_4634441: [[0.78, 0.13, 0.002], 0.15, 0.3], color_6383466: [[0.22, 0.23, 0.25], 1, 0.36],
};
for (const m of root.listMaterials()) {
  const [c, metallo, ruvido] = MATERIALI[m.getName()];
  m.setBaseColorFactor([...c, 1]).setMetallicFactor(metallo).setRoughnessFactor(ruvido).setEmissiveFactor([0, 0, 0]).setDoubleSided(true);
}

// --- i pezzi: isole di triangoli, smistate tra ruote, sterzo e telaio
const gruppi = { telaio: new Map(), sterzo: new Map(), dietro: new Map(), davanti: new Map() };
for (const n of root.listNodes()) {
  const mesh = n.getMesh();
  if (!mesh) continue;
  const M = n.getWorldMatrix();
  for (const pr of mesh.listPrimitives()) {
    const pos = pr.getAttribute('POSITION'), N = pos.getCount();
    const idx = pr.getIndices()?.getArray() ?? [...Array(N).keys()];
    const padre = new Int32Array(N).map((_, i) => i);
    const trova = i => { while (padre[i] !== i) i = padre[i] = padre[padre[i]]; return i; };
    const visti = new Map(), P = [], primo = new Int32Array(N);
    for (let i = 0; i < N; i++) {
      const [x, y, z] = pos.getElement(i, []);
      P.push([M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]);
      const k = P[i].map(v => Math.round(v * 200)).join();
      if (visti.has(k)) { primo[i] = visti.get(k); padre[trova(i)] = trova(primo[i]); } else { visti.set(k, i); primo[i] = i; }
    }
    for (let t = 0; t < idx.length; t += 3) { padre[trova(idx[t])] = trova(idx[t + 1]); padre[trova(idx[t + 1])] = trova(idx[t + 2]); }
    const isole = new Map();
    for (let t = 0; t < idx.length; t += 3) { const k = trova(idx[t]); if (!isole.has(k)) isole.set(k, []); isole.get(k).push(idx[t], idx[t + 1], idx[t + 2]); }
    for (const tri of isole.values()) {
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const i of tri) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i][k]); hi[k] = Math.max(hi[k], P[i][k]); }
      const c = lo.map((v, k) => (v + hi[k]) / 2);
      let dove = 'telaio';
      for (const [nome, [x, y]] of Object.entries(ASSI)) {
        const raggio = tri.reduce((r, i) => Math.max(r, Math.hypot(P[i][0] - x, P[i][1] - y)), 0), dist = Math.hypot(c[0] - x, c[1] - y);
        const piccolo = Math.max(hi[0] - lo[0], hi[1] - lo[1]) < 5;
        if (raggio < RAGGIO + 0.6 && (dist < 2 || piccolo && raggio < RAGGIO && hi[2] - lo[2] < 4.5)) dove = nome;
      }
      if (dove === 'telaio') {
        // distanza dall'asse della forcella, vista di fianco
        const [x, y] = ASSI.davanti, lungo = (c[1] - y) * Math.cos(CANNOTTO) - (c[0] - x) * Math.sin(CANNOTTO);
        const fuori = (c[0] - x) * Math.cos(CANNOTTO) + (c[1] - y) * Math.sin(CANNOTTO);
        if (Math.abs(fuori) < 8 && lungo > -8 && lungo < 72 || c[0] > 24 && c[1] > 14) dove = 'sterzo';
      }
      const g = gruppi[dove], m = pr.getMaterial();
      if (!g.has(m)) g.set(m, { p: [], i: [] });
      const out = g.get(m), nuovo = new Map();
      for (const j of tri) {                  // le normali del modello si rifanno dopo: qui conta la maglia unita
        const i = primo[j];
        if (!nuovo.has(i)) { nuovo.set(i, out.p.length / 3); out.p.push(...metri(P[i])); }
        out.i.push(nuovo.get(i));
      }
    }
  }
}
const buffer = root.listBuffers()[0];
for (const n of root.listNodes()) n.dispose();
for (const m of root.listMeshes()) m.dispose();
const scena = root.listScenes()[0];
const perno = metri([...ASSI.davanti, MEZZO]);
for (const [nome, lista] of Object.entries(gruppi)) {
  const mesh = doc.createMesh(nome);
  for (const [materiale, v] of lista) {
    const acc = (tipo, arr) => doc.createAccessor().setType(tipo).setArray(arr).setBuffer(buffer);
    mesh.addPrimitive(doc.createPrimitive().setMaterial(materiale).setAttribute('POSITION', acc('VEC3', new Float32Array(v.p))).setIndices(acc('SCALAR', new Uint32Array(v.i))));
  }
  const nodo = doc.createNode(nome).setMesh(mesh);
  if (nome === 'sterzo') nodo.setExtras({ perno, asse: u });
  if (nome === 'dietro' || nome === 'davanti') nodo.setExtras({ mozzo: metri([...ASSI[nome], MEZZO]), raggio: RAGGIO * S });
  scena.addChild(nodo);
}

await MeshoptSimplifier.ready;
await doc.transform(weld());
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives())
  simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: telefono ? 0.1 : 0.22, error: telefono ? 0.006 : 0.0022, lockBorder: false });
// normali nuove: lisce sulle curve, a spigolo dove le facce fanno più di 40 gradi
const VIVO = Math.cos(40 * Math.PI / 180);
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
  const pos = p.getAttribute('POSITION'), idx = p.getIndices().getArray();
  const facce = [], attorno = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(j => pos.getElement(idx[t + j], []));
    const e = b.map((v, k) => v - a[k]), f = c.map((v, k) => v - a[k]);
    facce.push([e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]);
    for (let j = 0; j < 3; j++) { const i = idx[t + j]; if (!attorno.has(i)) attorno.set(i, []); attorno.get(i).push(t / 3); }
  }
  const unita = facce.map(n => { const l = Math.hypot(...n) || 1; return n.map(v => v / l); });
  const vp = [], vn = [];
  idx.forEach((i, j) => {
    const mia = unita[Math.floor(j / 3)], somma = [0, 0, 0];
    for (const f of attorno.get(i))
      if (mia[0] * unita[f][0] + mia[1] * unita[f][1] + mia[2] * unita[f][2] > VIVO) for (let k = 0; k < 3; k++) somma[k] += facce[f][k];
    const l = Math.hypot(...somma);
    vp.push(...pos.getElement(i, []));
    vn.push(...(l ? somma.map(v => v / l) : mia));
  });
  const acc = (tipo, arr) => doc.createAccessor().setType(tipo).setArray(arr).setBuffer(buffer);
  p.setAttribute('POSITION', acc('VEC3', new Float32Array(vp))).setAttribute('NORMAL', acc('VEC3', new Float32Array(vn)))
    .setIndices(acc('SCALAR', new Uint32Array(vp.length / 3).map((_, i) => i)));
}
await doc.transform(weld(), prune(), quantize({ quantizeNormal: 10 }));
root.getAsset().copyright = '2 stroke dirt-bike (c) moto man 135 - CC BY 4.0 - modificato';
let tri = 0;
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) tri += p.getIndices().getCount() / 3;
await io.write(a, doc);
console.log('triangoli', tri);
