// Strade e binari senza gradini: il terreno (maglia di 25 m) viene ritoccato sotto
// le carreggiate finché il loro profilo sale e scende in modo continuo. Serve
// soprattutto a ponti, sottopassi e scarpate, che nel rilievo diventano buche e dossi.
const PASSO = 5;

// Il profilo dei binari: il terreno della carta (maglia di 200 m) farebbe le montagne russe. Si
// addolcisce lungo la linea e si limita la pendenza, metà riempiendo e metà scavando.
const PENDENZA = 0.025;      // la massima, come in una ferrovia vera
function profila(nodi, suolo, giri, pendenza = PENDENZA) {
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
        const j = a[k], v = e[i] - verso * pendenza * lungo[k];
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
function rete(rails, passo) {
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
      const pezzi = Math.max(1, Math.ceil(Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) / passo));
      for (let k = 1; k <= pezzi; k++) {
        const n = nodo(p[i] + (p[i + 2] - p[i]) * k / pezzi, p[i + 1] + (p[i + 3] - p[i + 1]) * k / pezzi), a = s[s.length - 1];
        if (n !== a) { nodi[a].vicini.add(n); nodi[n].vicini.add(a); s.push(n); }
      }
    }
    return s;
  });
  return { nodi, linee: punti.map(s => s.map(n => nodi[n])) };
}
function ferrovia(rails, quota) {
  const { nodi, linee } = rete(rails, 20);
  profila(nodi, quota, 500);
  return linee;
}

// Le strade. La griglia del terreno (25 m) non descrive una carreggiata: accanto a una scarpata
// la via saliva e scendeva di metri e pendeva verso monte. Ogni via principale ha quindi un suo
// profilo regolare, calcolato su tutta la rete, e il terreno attorno si porta a quello: piana di
// traverso, col versante che comincia fuori dalla strada.
const SALITA = 0.14;                 // la massima: le strade vere di collina arrivano lì
const PIANA = 28, FINE = 46;         // metri oltre il ciglio: fin qui in piano, di qui il terreno com'era
const TIPO = 2;                      // fino alle vie di quartiere; vialetti e sentieri seguono il terreno

// profili: le quote misurate di una via ([x, z, y] in decimetri, dal LiDAR): dove ci sono, valgono quelle
function stendi(T, h, roads, binario, partenza, profili = []) {
  // dove c'è il rilievo entrano nel conto anche le vie di servizio, ma comandano meno delle strade
  const vie = roads.filter(r => r.type <= (profili.length ? 3 : TIPO) && !r.bridge && r.pts.length > 3);
  const { nodi, linee } = rete(vie, 10);
  const quota = (x, z) => {
    const gx = Math.max(0, Math.min(T.nx - 1.001, (x - T.x0) / T.cell)), gz = Math.max(0, Math.min(T.nz - 1.001, (z - T.z0) / T.cell));
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * T.nx + i;
    return (fx + fz <= 1 ? h[k] + (h[k + 1] - h[k]) * fx + (h[k + T.nx] - h[k]) * fz
      : h[k + T.nx + 1] + (h[k + T.nx] - h[k + T.nx + 1]) * (1 - fx) + (h[k + 1] - h[k + T.nx + 1]) * (1 - fz)) / 10;
  };
  const indice = new Map(nodi.map((v, i) => [v, i]));
  // le arterie (statali, provinciali) comandano: le traverse in salita si adattano a loro
  const grande = new Set();
  linee.forEach((l, via) => { if (vie[via].type < 2) for (const v of l) grande.add(indice.get(v)); });
  // prima la mediana dei dintorni (60 m per parte, di più sulle arterie): una scarpata presa di striscio non fa testo
  const grezza = nodi.map(v => quota(v.x, v.z));
  const tipica = nodi.map((v, i) => {
    let giro = [i];
    const visti = new Set(giro), q = [grezza[i]];
    for (let salto = 0; salto < (grande.has(i) ? 14 : 6); salto++) {
      const poi = [];
      for (const a of giro) for (const b of nodi[a].vicini) if (!visti.has(b)) { visti.add(b); poi.push(b); q.push(grezza[b]); }
      giro = poi;
    }
    q.sort((a, b) => a - b);
    return (q[(q.length - 1) >> 1] + q[q.length >> 1]) / 2;
  });
  nodi.forEach((v, i) => { v.q = tipica[i]; });
  let n = 0;
  profila(nodi, () => tipica[n++], 60, SALITA);
  const misure = new Map();
  for (const [x, z, y] of profili) {
    const k = `${Math.floor(x / 100)},${Math.floor(z / 100)}`;
    if (!misure.has(k)) misure.set(k, []);
    misure.get(k).push([x / 10, z / 10, y / 10]);
  }
  if (profili.length)
    for (const v of nodi) {
      let vicino = 12;                       // metri: l'altra carreggiata dello stesso viale
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++)
          for (const [x, z, y] of misure.get(`${Math.floor(v.x / 10) + a},${Math.floor(v.z / 10) + b}`) ?? []) {
            const d = Math.hypot(x - v.x, z - v.z);
            if (d < vicino) { vicino = d; v.y = y; v.misurata = true; }
          }
    }
  // il terreno: ogni nodo della griglia vicino a una via prende la quota della via lì accanto
  const somma = new Float64Array(h.length), peso = new Float64Array(h.length), dist = new Float32Array(h.length).fill(1e9);
  const arteria = new Float64Array(h.length), pesoArteria = new Float64Array(h.length);      // le sole arterie
  const misura = new Float64Array(h.length), pesoMisura = new Float64Array(h.length), daMisura = new Float32Array(h.length).fill(1e9);      // le sole vie misurate
  const ponti = new Set();
  linee.forEach((l, via) => {
    const mezza = (vie[via].w || 7) / 2, R = mezza + FINE;
    for (let s = 0; s + 1 < l.length; s++) {
      const A = l[s], B = l[s + 1], dx = B.x - A.x, dz = B.z - A.z, d2 = dx * dx + dz * dz || 1;
      const i0 = Math.max(0, Math.ceil((Math.min(A.x, B.x) - R - T.x0) / T.cell)), i1 = Math.min(T.nx - 1, Math.floor((Math.max(A.x, B.x) + R - T.x0) / T.cell));
      const j0 = Math.max(0, Math.ceil((Math.min(A.z, B.z) - R - T.z0) / T.cell)), j1 = Math.min(T.nz - 1, Math.floor((Math.max(A.z, B.z) + R - T.z0) / T.cell));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const x = T.x0 + i * T.cell - A.x, z = T.z0 + j * T.cell - A.z;
          const t = Math.max(0, Math.min(1, (x * dx + z * dz) / d2)), d = Math.hypot(x - dx * t, z - dz * t);
          if (d >= R) continue;
          const k = j * T.nx + i, w = (A.misurata && B.misurata ? (vie[via].type > TIPO ? 60 : 600) : vie[via].type < 2 ? 60 : 1) / (d + 3) ** 4;
          somma[k] += w * (A.y + (B.y - A.y) * t) * 10;
          peso[k] += w;
          if (vie[via].type < 2) { arteria[k] += w * (A.y + (B.y - A.y) * t) * 10; pesoArteria[k] += w; }
          if (A.misurata && B.misurata && vie[via].type <= TIPO) { misura[k] += w * (A.y + (B.y - A.y) * t) * 10; pesoMisura[k] += w; daMisura[k] = Math.min(daMisura[k], d - mezza); }
          dist[k] = Math.min(dist[k], d - mezza);
        }
    }
  });
  // sotto i ponti il terreno resta com'è (fiumi, fossi), e accanto alla ferrovia comanda lei
  for (const r of roads)
    if (r.bridge && r.type <= 3) {      // non le passerelle: sotto passa la via
      const p = r.pts;
      for (let s = 0; s + 3 < p.length; s += 2) {
        const d = Math.hypot(p[s + 2] - p[s], p[s + 3] - p[s + 1]);
        for (let t = 8; t < d - 8; t += 8) {
          const i = Math.round((p[s] + (p[s + 2] - p[s]) * t / d - T.x0) / T.cell), j = Math.round((p[s + 1] + (p[s + 3] - p[s + 1]) * t / d - T.z0) / T.cell);
          if (i >= 0 && j >= 0 && i < T.nx && j < T.nz) ponti.add(j * T.nx + i);
        }
      }
    }
  // i nodi dei triangoli che stanno sotto la carreggiata di un'arteria vanno alla sua quota senza
  // eccezioni: ne basta uno rimasto su un terrapieno o una scarpata per inclinare mezza strada
  const sottoStrada = new Set();
  for (const r of vie) {
    if (r.type > 1) continue;
    const p = r.pts, mezza = (r.w || 7) / 2 + 4;       // le larghezze vere (dopo) sono maggiori
    for (let s = 0; s + 3 < p.length; s += 2) {
      const dx = p[s + 2] - p[s], dz = p[s + 3] - p[s + 1], d = Math.hypot(dx, dz) || 1;
      for (let t = 0; t <= d; t += 4)
        for (const lato of [-mezza, -mezza / 2, 0, mezza / 2, mezza]) {
          const gx = (p[s] + (dx * t - dz * lato) / d - T.x0) / T.cell, gz = (p[s + 1] + (dz * t + dx * lato) / d - T.z0) / T.cell;
          const i = Math.floor(gx), j = Math.floor(gz);
          if (i < 0 || j < 0 || i + 1 >= T.nx || j + 1 >= T.nz) continue;
          const k = j * T.nx + i;
          for (const n of gx - i + (gz - j) <= 1 ? [k, k + 1, k + T.nx] : [k + T.nx + 1, k + T.nx, k + 1]) sottoStrada.add(n);
        }
    }
  }
  for (let k = 0; k < h.length; k++) {
    const carreggiata = sottoStrada.has(k);
    if (!peso[k] || (ponti.has(k) && !carreggiata && dist[k] > 6)) continue;
    const p = carreggiata ? 1 : Math.max(0, Math.min(1, (FINE - dist[k]) / (FINE - PIANA)));
    if (binario[k] && !carreggiata && dist[k] > PIANA) continue;
    // sotto un'arteria comanda lei, anche se lì sopra passa una via più alta
    const meta = carreggiata && daMisura[k] < PIANA ? misura[k] / pesoMisura[k] : carreggiata && pesoArteria[k] ? arteria[k] / pesoArteria[k] : somma[k] / peso[k];
    h[k] += (meta - h[k]) * p;
    h[k] = Math.max(partenza[k] - 250, Math.min(partenza[k] + 250, h[k]));    // mai più di 25 m dal rilievo
  }
}

export function livella(T, roads, rails, nota = () => undefined, profili) {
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
    for (let k = 0; k < h.length; k++)
      if (peso[k]) h[k] = Math.max(partenza[k] - margine[k], Math.min(partenza[k] + margine[k], h[k] + somma[k] / Math.max(peso[k], 0.5)));
  }
  stendi(T, h, roads, margine.map(m => m > 80), partenza, profili);
  return h;
}
