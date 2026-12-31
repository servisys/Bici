// Rifà le normali di un modello alleggerito: lisce sulle curve, a spigolo dove le facce fanno più
// di 40 gradi. Prima di alleggerire la maglia va unita per sole posizioni (senza normali).
export function normali(doc) {
  const root = doc.getRoot(), buffer = root.listBuffers()[0];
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
    const uv = p.getAttribute('TEXCOORD_0'), vp = [], vn = [], vt = [];
    idx.forEach((i, j) => {
      const mia = unita[Math.floor(j / 3)], somma = [0, 0, 0];
      for (const f of attorno.get(i))
        if (mia[0] * unita[f][0] + mia[1] * unita[f][1] + mia[2] * unita[f][2] > VIVO) for (let k = 0; k < 3; k++) somma[k] += facce[f][k];
      const l = Math.hypot(...somma);
      vp.push(...pos.getElement(i, []));
      if (uv) vt.push(...uv.getElement(i, []));
      vn.push(...(l ? somma.map(v => v / l) : mia));
    });
    const acc = (tipo, arr) => doc.createAccessor().setType(tipo).setArray(arr).setBuffer(buffer);
    p.setAttribute('POSITION', acc('VEC3', new Float32Array(vp))).setAttribute('NORMAL', acc('VEC3', new Float32Array(vn)))
      .setIndices(acc('SCALAR', new Uint32Array(vp.length / 3).map((_, i) => i)));
    if (uv) p.setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(vt)));
  }
}
