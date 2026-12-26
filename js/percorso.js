// Il calcolo del percorso: un grafo fatto con le strade della carta e, se c'è, con quelle
// della città in memoria (tutte, anche le stradine). Niente servizi esterni e niente dati in più:
// le strade sono quelle che il gioco disegna. Nei dati non ci sono i sensi unici.
// Coordinate: quelle della carta (metri).

// Quanto "pesa" un metro di strada per tipo: più è alto, meno la si sceglie. Carta: autostrade e
// superstrade, principali, secondarie, locali. Città: i tipi di tools/build_udine.py
const PESI = {
  auto: { carta: [0.75, 1, 1.15, 1.3], citta: [0.8, 1, 1.15, 1.8, 8, 25, 60, 20, 25] },
  cross: { carta: [0.9, 1, 1.1, 1.2], citta: [1.2, 1, 1.1, 1.3, 8, 6, 60, 4, 1.1] },
  bici: { carta: [40, 1.25, 1.05, 1], citta: [40, 1.3, 1, 1.15, 1.3, 2, 15, 0.9, 1.5] },
  piedi: { carta: [40, 1.1, 1, 1], citta: [40, 1.15, 1, 1, 0.9, 0.9, 1.2, 1, 1] },
};
export const profilo = mezzo => mezzo === 'bici' || mezzo === 'piedi' ? mezzo : mezzo === 'motocross' ? 'cross' : 'auto';
const MINIMO = 0.75;              // il peso più basso: serve alla stima di A*

// Dove due strade si toccano o si incrociano ci vuole un nodo: nei dati (semplificati) spesso
// il punto in comune non c'è più. linee: {p: [x, z, ...], tipo, nome, piano} - "piano" sono
// ponti e sottopassi, che incrociano senza toccarsi
export function annoda(linee, tolleranza = 1.5, CASELLA = 50) {
  const caselle = new Map(), tagli = new Map();
  const chiave = (i, j) => i * 100000 + j;
  const segmenti = [];
  linee.forEach((l, n) => {
    for (let i = 0; i + 3 < l.p.length; i += 2) {
      const s = [l.p[i], l.p[i + 1], l.p[i + 2], l.p[i + 3], n, i];
      segmenti.push(s);
      for (let a = Math.floor((Math.min(s[0], s[2]) - tolleranza) / CASELLA); a <= Math.floor((Math.max(s[0], s[2]) + tolleranza) / CASELLA); a++)
        for (let b = Math.floor((Math.min(s[1], s[3]) - tolleranza) / CASELLA); b <= Math.floor((Math.max(s[1], s[3]) + tolleranza) / CASELLA); b++) {
          const k = chiave(a, b);
          if (!caselle.has(k)) caselle.set(k, []);
          caselle.get(k).push(s);
        }
    }
  });
  const taglia = (s, t, x, z) => {
    let fatti = tagli.get(s);
    if (!fatti) tagli.set(s, fatti = []);
    fatti.push([t, x, z]);
  };
  // gli estremi e i vertici che cadono su un'altra strada
  linee.forEach((l, n) => {
    for (let i = 0; i < l.p.length; i += 2) {
      const x = l.p[i], z = l.p[i + 1];
      for (const s of caselle.get(chiave(Math.floor(x / CASELLA), Math.floor(z / CASELLA))) || []) {
        if (s[4] === n) continue;
        const dx = s[2] - s[0], dz = s[3] - s[1], L = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / L));
        if (Math.hypot(s[0] + t * dx - x, s[1] + t * dz - z) < tolleranza) taglia(s, t, x, z);
      }
    }
  });
  // gli incroci a X senza nessun vertice
  for (const elenco of caselle.values())
    for (let u = 0; u < elenco.length; u++)
      for (let v = u + 1; v < elenco.length; v++) {
        const a = elenco[u], b = elenco[v];
        if (a[4] === b[4] || linee[a[4]].piano || linee[b[4]].piano) continue;
        const rx = a[2] - a[0], rz = a[3] - a[1], sx = b[2] - b[0], sz = b[3] - b[1], den = rx * sz - rz * sx;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((b[0] - a[0]) * sz - (b[1] - a[1]) * sx) / den, w = ((b[0] - a[0]) * rz - (b[1] - a[1]) * rx) / den;
        if (t <= 0 || t >= 1 || w <= 0 || w >= 1) continue;
        const x = a[0] + t * rx, z = a[1] + t * rz;
        taglia(a, t, x, z);
        taglia(b, w, x, z);
      }
  // i tratti, spezzati nei punti trovati
  const tratti = [];
  for (const s of segmenti) {
    const l = linee[s[4]];
    let x = s[0], z = s[1];
    for (const [, px, pz] of (tagli.get(s) || []).sort((a, b) => a[0] - b[0])) {
      tratti.push([x, z, px, pz, l]);
      x = px; z = pz;
    }
    tratti.push([x, z, s[2], s[3], l]);
  }
  return tratti;
}

export function creaGrafo() {
  const X = [], Z = [], testa = [], dopo = [], verso = [], lungo = [], di = [];   // nodi e archi
  const tratti = [];                     // {a, b, l} - un tratto di strada fra due nodi
  const nodi = new Map();
  let base = null;

  function nodo(x, z, mappa) {
    const k = (Math.round(x) + 500000) * 1e6 + Math.round(z) + 500000;
    let n = mappa.get(k);
    if (n === undefined) { mappa.set(k, n = X.length); X.push(x); Z.push(z); testa.push(-1); }
    return n;
  }
  const arco = (a, b, l, L) => { dopo.push(testa[a]); testa[a] = verso.length; verso.push(b); lungo.push(L); di.push(l); };
  function aggiungi(a, b, l) {
    if (a === b) return;
    const L = Math.hypot(X[a] - X[b], Z[a] - Z[b]);
    arco(a, b, l, L); arco(b, a, l, L);
    tratti.push({ a, b, l });
  }

  return {
    X, Z,
    // le strade della carta: una volta sola
    carta(linee) {
      for (const [ax, az, bx, bz, l] of annoda(linee, 1.5, 200)) aggiungi(nodo(ax, az, nodi), nodo(bx, bz, nodi), l);
      base = { nodi: X.length, archi: verso.length, tratti: tratti.length, testa: testa.slice() };
    },
    // le strade della città in memoria (o nessuna): prima si toglie quella di prima
    citta(linee) {
      for (const a of [X, Z]) a.length = base.nodi;
      for (const a of [dopo, verso, lungo, di]) a.length = base.archi;
      tratti.length = base.tratti;
      testa.length = 0;
      for (const t of base.testa) testa.push(t);
      for (const t of tratti) t.doppio = false;
      if (!linee?.length) return;
      const suoi = new Map();
      for (const [ax, az, bx, bz, l] of annoda(linee)) aggiungi(nodo(ax, az, suoi), nodo(bx, bz, suoi), l);
      // la carta e la città hanno le stesse strade principali, a pochi metri: dove c'è quella
      // della città si usa quella, e i nodi vicini si collegano
      const griglia = new Map(), C = 60;
      for (let n = base.nodi; n < X.length; n++) {
        const k = Math.floor(X[n] / C) * 100000 + Math.floor(Z[n] / C);
        if (!griglia.has(k)) griglia.set(k, []);
        griglia.get(k).push(n);
      }
      const vicino = (x, z, r) => {
        let meglio = -1, d = r;
        for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++)
          for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++)
            for (const n of griglia.get(i * 100000 + j) || []) {
              const q = Math.hypot(X[n] - x, Z[n] - z);
              if (q < d) { d = q; meglio = n; }
            }
        return meglio;
      };
      const collegati = new Set();
      for (let i = 0; i < base.tratti; i++) {
        const t = tratti[i];
        for (const n of [t.a, t.b]) {
          if (collegati.has(n)) continue;
          collegati.add(n);
          const m = vicino(X[n], Z[n], 30);
          if (m >= 0) aggiungi(n, m, { tipo: 1, citta: false, nome: '' });
        }
        t.doppio = vicino((X[t.a] + X[t.b]) / 2, (Z[t.a] + Z[t.b]) / 2, 15) >= 0;
      }
    },
    // il percorso da (x0, z0) a (x1, z1): punti [x, z], con le strade e gli incroci
    cerca(x0, z0, x1, z1, mezzo) {
      const pesi = PESI[profilo(mezzo)];
      const peso = l => (l.citta ? pesi.citta : pesi.carta)[l.tipo] ?? 10;
      const proietta = (t, x, z) => {
        const ax = X[t.a], az = Z[t.a], dx = X[t.b] - ax, dz = Z[t.b] - az, L = dx * dx + dz * dz || 1;
        const q = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
        const px = ax + q * dx, pz = az + q * dz;
        return { t, x: px, z: pz, d: Math.hypot(px - x, pz - z) };
      };
      const vicino = (x, z, va) => {
        let meglio = null;
        for (const t of tratti) {
          if (t.doppio || !va(t)) continue;
          const d0 = meglio ? meglio.d : Infinity;
          if (Math.min(X[t.a], X[t.b]) - x > d0 || x - Math.max(X[t.a], X[t.b]) > d0
            || Math.min(Z[t.a], Z[t.b]) - z > d0 || z - Math.max(Z[t.a], Z[t.b]) > d0) continue;
          const p = proietta(t, x, z);
          if (p.d < d0) meglio = p;
        }
        return meglio;
      };
      // si parte da una strada adatta che porti da qualche parte (non da un tronco staccato)
      const raggiunti = da => {
        const visti = new Uint8Array(X.length), coda = [da];
        visti[da] = 1;
        for (let i = 0; i < coda.length; i++)
          for (let e = testa[coda[i]]; e >= 0; e = dopo[e])
            if (!visti[verso[e]]) { visti[verso[e]] = 1; coda.push(verso[e]); }
        return { visti, quanti: coda.length };
      };
      let partenza, rete;
      const scartati = [];
      for (let giro = 0; giro < 6; giro++) {
        partenza = vicino(x0, z0, t => peso(t.l) < 5 && !scartati.some(v => v[t.a]));
        if (!partenza) return null;
        rete = raggiunti(partenza.t.a);
        if (rete.quanti > 300) break;
        scartati.push(rete.visti);
      }
      // si arriva nel punto più vicino alla meta fra quelli raggiungibili
      const arrivo = vicino(x1, z1, t => rete.visti[t.a] && peso(t.l) < 5) || vicino(x1, z1, t => rete.visti[t.a]);
      if (!arrivo) return null;

      // A*
      const costo = new Float64Array(X.length).fill(Infinity), da = new Int32Array(X.length).fill(-1), arcoDa = new Int32Array(X.length).fill(-1);
      const heap = [];
      const spingi = (f, n, g) => {
        let i = heap.length;
        heap.push(null);
        while (i > 0) {
          const su = (i - 1) >> 1;
          if (heap[su][0] <= f) break;
          heap[i] = heap[su]; i = su;
        }
        heap[i] = [f, n, g];
      };
      const prendi = () => {
        const primo = heap[0], ultimo = heap.pop();
        if (heap.length) {
          let i = 0;
          for (;;) {
            let j = i * 2 + 1;
            if (j >= heap.length) break;
            if (j + 1 < heap.length && heap[j + 1][0] < heap[j][0]) j++;
            if (heap[j][0] >= ultimo[0]) break;
            heap[i] = heap[j]; i = j;
          }
          heap[i] = ultimo;
        }
        return primo;
      };
      const resta = n => Math.hypot(X[n] - arrivo.x, Z[n] - arrivo.z) * MINIMO;
      const metti = (n, g, prima, e) => {
        if (g >= costo[n]) return;
        costo[n] = g; da[n] = prima; arcoDa[n] = e;
        spingi(g + resta(n), n, g);
      };
      for (const n of [partenza.t.a, partenza.t.b]) metti(n, Math.hypot(X[n] - partenza.x, Z[n] - partenza.z) * peso(partenza.t.l), -1, -1);
      const fine = [arrivo.t.a, arrivo.t.b];
      let meglio = Infinity, ultimo = -1;
      // sullo stesso tratto: si va diritti
      if (arrivo.t === partenza.t) meglio = Math.hypot(arrivo.x - partenza.x, arrivo.z - partenza.z) * peso(arrivo.t.l);
      while (heap.length) {
        const [f, n, g] = prendi();
        if (f >= meglio) break;
        if (g > costo[n]) continue;
        if (fine.includes(n)) {
          const tutto = g + Math.hypot(X[n] - arrivo.x, Z[n] - arrivo.z) * peso(arrivo.t.l);
          if (tutto < meglio) { meglio = tutto; ultimo = n; }
        }
        for (let e = testa[n]; e >= 0; e = dopo[e]) metti(verso[e], g + lungo[e] * peso(di[e]), n, e);
      }
      if (meglio === Infinity) return null;

      const punti = [];
      for (let n = ultimo; n >= 0; n = da[n]) {
        let rami = 0;
        for (let e = testa[n]; e >= 0; e = dopo[e]) rami++;
        punti.push({ x: X[n], z: Z[n], rami, l: arcoDa[n] >= 0 ? di[arcoDa[n]] : partenza.t.l });
      }
      punti.reverse();
      punti.unshift({ x: partenza.x, z: partenza.z, rami: 2, l: partenza.t.l });
      punti.push({ x: arrivo.x, z: arrivo.z, rami: 2, l: arrivo.t.l });
      return punti;
    },
  };
}

// Le svolte di un percorso: {s (metri dall'inizio), freccia, testo, via}
export function svolte(punti, strada) {
  // il punto del percorso a "metri" di distanza
  const a = s => {
    let i = 1;
    while (i < strada.length - 1 && strada[i] < s) i++;
    const L = strada[i] - strada[i - 1] || 1, t = Math.max(0, Math.min(1, (s - strada[i - 1]) / L));
    return [punti[i - 1].x + (punti[i].x - punti[i - 1].x) * t, punti[i - 1].z + (punti[i].z - punti[i - 1].z) * t];
  };
  const elenco = [];
  for (let i = 1; i < punti.length - 1; i++) {
    if (punti[i].rami < 3) continue;
    const s = strada[i], prima = a(s - 18), dopo = a(s + 18), qui = [punti[i].x, punti[i].z];
    const ax = qui[0] - prima[0], az = qui[1] - prima[1], bx = dopo[0] - qui[0], bz = dopo[1] - qui[1];
    const g = Math.atan2(ax * bz - az * bx, ax * bx + az * bz) * 180 / Math.PI;       // positivo: a destra
    const via = punti[i + 1].l.nome || '';
    if (Math.abs(g) < 35) continue;
    const lato = g > 0 ? 'destra' : 'sinistra';
    const t = Math.abs(g) > 150 ? ['↩', 'torna indietro']
      : Math.abs(g) < 60 ? [g > 0 ? '↗' : '↖', `tieni la ${lato}`]
      : [g > 0 ? '➡' : '⬅', `gira a ${lato}`];
    const u = elenco[elenco.length - 1];
    if (u && s - u.s < 25) continue;             // lo stesso incrocio spezzato in due
    elenco.push({ s, freccia: t[0], testo: t[1], via });
  }
  return elenco;
}
