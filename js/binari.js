// I binari di tutta la regione (data/binari.json, tools/build_binari.py): la rete su cui il
// treno attraversa la carta unica, e i tratti da disegnare. Coordinate della carta.

// differenze in decimetri → metri
function unpack(a) {
  const out = new Array(a.length);
  for (let i = 0, x = 0, z = 0; i < a.length; i += 2) {
    x += a[i];
    z += a[i + 1];
    out[i] = x / 10;
    out[i + 1] = z / 10;
  }
  return out;
}

const GALLERIA = 8;

export async function caricaBinari(suolo) {
  const r = await fetch('data/binari.json');
  if (!r.ok) throw new Error('Binari non disponibili');
  const { rails } = await r.json();
  // i vertici che coincidono sono lo stesso nodo: lì le linee si toccano
  const nodi = [], indice = new Map(), tratti = [];
  const nodo = (x, z) => {
    const k = `${Math.round(x)},${Math.round(z)}`;
    let n = indice.get(k);
    if (n === undefined) { indice.set(k, n = nodi.length); nodi.push({ x, z, vicini: new Set() }); }
    return n;
  };
  const sotto = [], fuori = new Set();            // nodi in galleria e nodi che toccano l'aperto
  for (const [segni, packed] of rails) {
    const p = unpack(packed);
    let prima;
    for (let i = 0; i < p.length; i += 2) {
      const n = nodo(p[i], p[i + 1]);
      if (prima !== undefined && prima !== n) {
        nodi[prima].vicini.add(n);
        nodi[n].vicini.add(prima);
        tratti.push([prima, n, segni & GALLERIA]);
      }
      prima = n;
    }
  }
  for (const [a, b, galleria] of tratti) if (galleria) sotto.push(a, b); else fuori.add(a).add(b);

  // In galleria il treno non sale sulla montagna: la quota va da un imbocco all'altro
  const interni = new Set(sotto.filter(n => !fuori.has(n))), visti = new Set();
  for (const inizio of interni) {
    if (visti.has(inizio)) continue;
    const gruppo = [], imbocchi = new Set(), coda = [inizio];
    visti.add(inizio);
    while (coda.length) {
      const n = coda.pop();
      gruppo.push(n);
      for (const m of nodi[n].vicini) {
        if (!interni.has(m)) imbocchi.add(m);
        else if (!visti.has(m)) { visti.add(m); coda.push(m); }
      }
    }
    // distanze lungo la galleria da ogni imbocco: pesa di più quello vicino
    const pesi = new Map(gruppo.map(n => [n, [0, 0]]));
    for (const i of imbocchi) {
      const d = new Map([[i, 0]]), lista = [i], h = suolo(nodi[i].x, nodi[i].z);
      while (lista.length) {
        const n = lista.pop();
        for (const m of nodi[n].vicini) {
          if (!pesi.has(m)) continue;
          const q = d.get(n) + Math.hypot(nodi[m].x - nodi[n].x, nodi[m].z - nodi[n].z);
          if (!(q >= d.get(m))) { d.set(m, q); lista.push(m); }
        }
      }
      for (const n of gruppo) if (d.has(n)) {
        const w = 1 / Math.max(1, d.get(n)), s = pesi.get(n);
        s[0] += h * w;
        s[1] += w;
      }
    }
    for (const n of gruppo) { const [a, b] = pesi.get(n); if (b) nodi[n].quota = a / b; }
  }
  // da disegnare: solo quello che sta all'aperto
  const segmenti = tratti.filter(t => !t[2]).map(([a, b]) => [nodi[a].x, nodi[a].z, nodi[b].x, nodi[b].z]);
  const gallerie = new Set(tratti.filter(t => t[2]).map(([a, b]) => `${Math.min(a, b)},${Math.max(a, b)}`));
  return { nodi, segmenti, inGalleria: (a, b) => gallerie.has(`${Math.min(a, b)},${Math.max(a, b)}`) };
}
