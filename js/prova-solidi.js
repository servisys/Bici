// Nella prova è solido quello che si vede. I muri del gioco sono righe messe a mano accanto ai
// modelli: dove mancavano si passava attraverso la pietra. Qui gli ostacoli si leggono anche dalle
// facce verticali disegnate: ferma chi passa quella che in quel momento sta all'altezza del suo corpo;
// archi, volte e cornicioni sopra la testa no, e nemmeno le alzate dei gradini.
export function misuraSolidi(gruppi, aggiungi) {
  const facce = new Map();
  for (const g of gruppi) {
    g.updateMatrixWorld(true);
    g.traverseVisible(o => {
      const a = o.isMesh && !o.isInstancedMesh && o.geometry.attributes.position;
      if (!a?.array) return;
      const idx = o.geometry.index?.array, n = idx ? idx.length : a.count, e = o.matrixWorld.elements, v = new Float64Array(9);
      for (let t = 0; t + 2 < n; t += 3) {
        for (let k = 0; k < 3; k++) {
          const i = idx ? idx[t + k] : t + k, x = a.getX(i), y = a.getY(i), z = a.getZ(i);
          v[k * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
          v[k * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
          v[k * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        }
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = v;
        const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az),
          nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (ny * ny > 0.25 * (nx * nx + ny * ny + nz * nz)) continue;      // piani e pendii: ci si sta sopra
        // in pianta la faccia è un segmento: i due vertici più lontani
        const P = [[ax, az], [bx, bz], [cx, cz]];
        let p = P[0], q = P[1], l = 0;
        for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) {
          const d = Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]);
          if (d > l) { l = d; p = P[i]; q = P[j]; }
        }
        if (l < 0.03) continue;
        if (p[0] > q[0] || p[0] === q[0] && p[1] > q[1]) [p, q] = [q, p];
        const chiave = [p[0], p[1], q[0], q[1]].map(c => Math.round(c * 20)).join();
        const y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy), f = facce.get(chiave);
        if (f && y0 <= f[5] + 0.05 && y1 >= f[4] - 0.05) { f[4] = Math.min(f[4], y0); f[5] = Math.max(f[5], y1); }
        else facce.set(f ? `${chiave},${y0.toFixed(1)}` : chiave, [p[0], p[1], q[0], q[1], y0, y1]);
      }
    });
  }
  let quanti = 0;
  for (const [ax, az, bx, bz, y0, y1] of facce.values()) {
    if (y1 - y0 < 0.1) continue;
    const w = [ax, az, bx, bz];
    Object.assign(w, { y0, y1 });
    w.cime = [y1, y1];           // fin dove arriva (js/ingombri.js, cima)
    w.keep = w.solid = w.disegno = true;
    aggiungi(w);
    quanti++;
  }
  return quanti;
}

// passa chi ha i piedi a quella quota? si scavalca un passo, e si va sotto quello che sta sopra la testa
export const sopraSotto = (w, piedi, passo = 0.5) => w.y1 <= piedi + passo || w.y0 >= piedi + 1.6;
