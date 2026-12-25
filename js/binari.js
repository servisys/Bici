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

const PONTE = 1, GALLERIA = 8;

// Le quote sul mare lungo i binari le calcola tools/build_binari.py, con pendenze da ferrovia vera
export async function caricaBinari() {
  const r = await fetch('data/binari.json');
  if (!r.ok) throw new Error('Binari non disponibili');
  const { rails } = await r.json();
  // i vertici che coincidono sono lo stesso nodo: lì le linee si toccano
  const nodi = [], indice = new Map(), tratti = [];
  const nodo = (x, z, y) => {
    const k = `${Math.round(x)},${Math.round(z)}`;
    let n = indice.get(k);
    if (n === undefined) { indice.set(k, n = nodi.length); nodi.push({ x, z, y, vicini: new Set() }); }
    return n;
  };
  const fuori = new Set();                       // nodi che toccano l'aperto
  for (const [segni, packed, quote] of rails) {
    const p = unpack(packed);
    let prima, y = 0;
    for (let i = 0; i < p.length; i += 2) {
      const n = nodo(p[i], p[i + 1], (y += quote[i / 2]) / 10);
      if (prima !== undefined && prima !== n) {
        nodi[prima].vicini.add(n);
        nodi[n].vicini.add(prima);
        tratti.push([prima, n, segni & GALLERIA, segni & PONTE]);
        if (!(segni & GALLERIA)) fuori.add(prima).add(n);
      }
      prima = n;
    }
  }

  // da disegnare: solo quello che sta all'aperto, con le quote ai due capi
  const segmenti = tratti.filter(t => !t[2]).map(([a, b, , ponte]) => [nodi[a].x, nodi[a].z, nodi[b].x, nodi[b].z, nodi[a].y, nodi[b].y, ponte]);
  const gallerie = new Set(tratti.filter(t => t[2]).map(([a, b]) => `${Math.min(a, b)},${Math.max(a, b)}`));
  // i punti all'aperto, dove il terreno va scavato se sta sopra il binario
  const aperti = nodi.filter((_, i) => fuori.has(i));
  return { nodi, segmenti, aperti, inGalleria: (a, b) => gallerie.has(`${Math.min(a, b)},${Math.max(a, b)}`) };
}
