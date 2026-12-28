// Strade e binari senza gradini: il terreno (maglia di 25 m) viene ritoccato sotto
// le carreggiate finché il loro profilo sale e scende in modo continuo. Serve
// soprattutto a ponti, sottopassi e scarpate, che nel rilievo diventano buche e dossi.
const PASSO = 5;
const TRAVERSO = 1;       // quanto conta stare in piano di traverso

// Il profilo dei binari: il terreno della carta (maglia di 200 m) farebbe le montagne russe. Si
// addolcisce lungo la linea e si limita la pendenza, metà riempiendo e metà scavando.
const PENDENZA = 0.025;      // la massima, come in una ferrovia vera
function profila(nodi, suolo, giri) {
  const n = nodi.length, da = new Int32Array(n + 1);
  nodi.forEach((v, i) => { da[i + 1] = da[i] + v.vicini.size; });
  const a = new Int32Array(da[n]), lungo = new Float32Array(da[n]), terra = new Float32Array(n);
  nodi.forEach((v, i) => {
    let k = da[i];
    for (const j of v.vicini) { a[k] = j; lungo[k++] = Math.hypot(nodi[j].x - v.x, nodi[j].z - v.z); }
    terra[i] = suolo(v.x, v.z);
  });
  let y = Float32Array.from(terra), nuovo = Float32Array.from(terra);
  const liscia = giri => {
    for (let g = 0; g < giri; g++) {
      for (let i = 0; i < n; i++) {
        let s = 0, p = 0;
        for (let k = da[i]; k < da[i + 1]; k++) { const w = 1 / Math.max(5, lungo[k]); s += y[a[k]] * w; p += w; }
        nuovo[i] = p ? (y[i] + s / p) / 2 : y[i];
      }
      [y, nuovo] = [nuovo, y];
    }
  };
  liscia(giri);
  // il più basso profilo sopra e il più alto sotto che rispettano la pendenza
  const inviluppo = verso => {
    const e = Float32Array.from(y), coda = Array.from({ length: n }, (_, i) => i).sort((i, j) => verso * (y[j] - y[i])), inCoda = new Uint8Array(n).fill(1);
    for (let q = 0; q < coda.length; q++) {
      const i = coda[q];
      inCoda[i] = 0;
      for (let k = da[i]; k < da[i + 1]; k++) {
        const j = a[k], v = e[i] - verso * PENDENZA * lungo[k];
        if (verso * (v - e[j]) > 0.01) { e[j] = v; if (!inCoda[j]) { inCoda[j] = 1; coda.push(j); } }
      }
    }
    return e;
  };
  const sopra = inviluppo(1), sotto = inviluppo(-1);
  y = sopra.map((v, i) => (v + sotto[i]) / 2);
  nuovo = Float32Array.from(y);
  liscia(40);                 // raccordi fra una pendenza e l'altra
  nodi.forEach((v, i) => { v.y = y[i]; });
}

// I binari elettrificati (la rete vera, non il tram di Opicina) seguono un profilo da ferrovia:
// pendenze dolci e continue, calcolate su tutta la rete insieme. Ridà la quota in un punto del binario.
function ferrovia(rails, quota) {
  const nodi = [], indice = new Map();
  const nodo = (x, z) => {
    const k = `${Math.round(x)},${Math.round(z)}`;
    let n = indice.get(k);
    if (n === undefined) { indice.set(k, n = nodi.length); nodi.push({ x, z, vicini: new Set() }); }
    return n;
  };
  const punti = rails.map(({ pts: p }) => {
    const s = [nodo(p[0], p[1])];
    for (let i = 0; i + 3 < p.length; i += 2) {
      const pezzi = Math.max(1, Math.ceil(Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) / 20));
      for (let k = 1; k <= pezzi; k++) {
        const n = nodo(p[i] + (p[i + 2] - p[i]) * k / pezzi, p[i + 1] + (p[i + 3] - p[i + 1]) * k / pezzi), a = s[s.length - 1];
        if (n !== a) { nodi[a].vicini.add(n); nodi[n].vicini.add(a); s.push(n); }
      }
    }
    return s;
  });
  profila(nodi, quota, 500);
  return punti.map(s => s.map(n => nodi[n]));
}

export function livella(T, roads, rails, nota = () => undefined) {
  const h = Float64Array.from(T.h), partenza = Float64Array.from(T.h);
  // il triangolo di terreno sotto un punto: tre nodi coi loro pesi (come city.ground)
  const sotto = (x, z) => {
    const gx = Math.max(0, Math.min(T.nx - 1.001, (x - T.x0) / T.cell));
    const gz = Math.max(0, Math.min(T.nz - 1.001, (z - T.z0) / T.cell));
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * T.nx + i;
    return fx + fz <= 1 ? [k, 1 - fx - fz, k + 1, fx, k + T.nx, fz]
                        : [k + T.nx + 1, fx + fz - 1, k + T.nx, 1 - fx, k + 1, 1 - fz];
  };
  const linee = [];
  const aggiungi = (p, mezza, ponte, profilo) => {
    const s = [];
    for (let i = 0; i + 3 < p.length; i += 2) {
      const d = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
      for (let t = 0; t < d; t += PASSO) s.push(sotto(p[i] + (p[i + 2] - p[i]) * t / d, p[i + 1] + (p[i + 3] - p[i + 1]) * t / d));
    }
    s.push(sotto(p[p.length - 2], p[p.length - 1]));
    if (s.length > 2) linee.push({ s, mezza, ponte, profilo });
  };
  for (const r of roads) if (r.type <= 3) aggiungi(r.pts, 8, r.bridge);
  // di traverso le vie stanno in piano: i due cigli si portano alla quota della mezzeria
  const cigli = [];
  for (const r of roads) {
    if (r.type > 2 || r.bridge) continue;
    const p = r.pts, mezza = (r.w || 7) / 2 + 1;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], d = Math.hypot(dx, dz);
      if (!d) continue;
      const sx = -dz / d * mezza, sz = dx / d * mezza;
      for (let t = 0; t < d; t += PASSO) {
        const x = p[i] + dx * t / d, z = p[i + 1] + dz * t / d;
        const c = [sotto(x, z), sotto(x + sx, z + sz), sotto(x - sx, z - sz)];
        // solo dove il terreno è di traverso (più di 20 cm): in pianura non c'è niente da fare
        const [m, a, b] = c.map(([a, u, b, v, k, w]) => h[a] * u + h[b] * v + h[k] * w);
        if (Math.abs(a - m) > 2 || Math.abs(b - m) > 2) cigli.push(c);
      }
    }
  }
  const elettrici = rails.filter(r => r.flags & 2 && r.pts.length > 3);
  for (const r of rails) if (!elettrici.includes(r)) aggiungi(r.pts, 16, false);
  // per i binari col profilo: un campione ogni 5 m con la quota voluta (in decimetri, come il terreno)
  const suolo = (x, z) => { const [a, u, b, v, c, w] = sotto(x, z); return (partenza[a] * u + partenza[b] * v + partenza[c] * w) / 10; };
  for (const s of ferrovia(elettrici, (x, z) => nota(x, z) ?? suolo(x, z))) {
    const campioni = [], quote = [];
    for (let i = 0; i + 1 < s.length; i++) {
      const A = s[i], B = s[i + 1], d = Math.hypot(B.x - A.x, B.z - A.z);
      for (let t = 0; t < d; t += PASSO) {
        campioni.push(sotto(A.x + (B.x - A.x) * t / d, A.z + (B.z - A.z) * t / d));
        quote.push((A.y + (B.y - A.y) * t / d) * 10);
      }
    }
    if (campioni.length > 2) linee.push({ s: campioni, mezza: 16, profilo: quote });
  }

  const somma = new Float64Array(h.length), peso = new Float64Array(h.length);
  // sotto la ferrovia col profilo si può scavare e riempire di più (fino a 20 m invece di 8)
  const margine = new Float64Array(h.length).fill(80);
  for (const l of linee) if (l.profilo) for (const t of l.s) margine[t[0]] = margine[t[2]] = margine[t[4]] = 200;
  for (let giro = 0; giro < 24; giro++) {
    somma.fill(0); peso.fill(0);
    for (const { s, mezza, ponte, profilo } of linee) {
      const q = s.map(([a, u, b, v, c, w]) => h[a] * u + h[b] * v + h[c] * w), n = q.length;
      const fin = [0];
      for (const y of q) fin.push(fin[fin.length - 1] + y);
      for (let i = 0; i < n; i++) {
        const r = Math.min(mezza, i, n - 1 - i);
        // un ponte va dritto da una sponda all’altra; il resto è la media di quello che c’è attorno
        const meta = profilo ? profilo[i] : ponte ? q[0] + (q[n - 1] - q[0]) * i / (n - 1) : (fin[i + r + 1] - fin[i - r]) / (2 * r + 1);
        const d = meta - q[i], t = s[i];
        const w = profilo ? 6 : 1;
        for (let k = 0; k < 6; k += 2) { somma[t[k]] += w * t[k + 1] * d; peso[t[k]] += w * t[k + 1]; }
      }
    }
    const alto = ([a, u, b, v, c, w]) => h[a] * u + h[b] * v + h[c] * w;
    for (const [mezzo, ...lati] of cigli) {
      const y = alto(mezzo);
      for (const t of lati) {
        const d = y - alto(t);
        for (let k = 0; k < 6; k += 2) { somma[t[k]] += TRAVERSO * t[k + 1] * d; peso[t[k]] += TRAVERSO * t[k + 1]; }
      }
    }
    for (let k = 0; k < h.length; k++)
      if (peso[k]) h[k] = Math.max(partenza[k] - margine[k], Math.min(partenza[k] + margine[k], h[k] + somma[k] / Math.max(peso[k], 0.5)));
  }
  return h;
}
