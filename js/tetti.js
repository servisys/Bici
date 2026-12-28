// Tetti veri dal rilievo LiDAR, in prova (?prova=tetti, oppure &tetti=si insieme ad altre prove). I dati li prepara offline
// tools/build_tetti.py: per ogni edificio un albero di tagli sulla pianta (vedi tools/TETTI.md).
// Qui si ritaglia la pianta del gioco con quelle rette: la pianta resta quella, i muri e
// le collisioni non cambiano. Dove non c'è la voce, il tetto è quello di sempre.
// Coordinate di tutte le funzioni: metri dal punto "p" della voce; quote sopra la base
// del muro (hi in js/world.js).

const query = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
export const TETTI = query?.get('prova') === 'tetti' || query?.get('tetti') === 'si';

// ---- forma ----------------------------------------------------------------------

const RAD = Math.PI / 1800;           // gli angoli sono in decimi di grado

export function forma(voce) {
  const x = voce.p[0] / 10, z = voce.p[1] / 10, basso = Math.max(2.6, voce.h[0] / 100), alto = Math.max(basso, voce.h[1] / 100);
  const limita = h => Math.max(basso, Math.min(alto, h));
  const retta = t => [Math.cos(t[0] * RAD), Math.sin(t[0] * RAD), t[1] / 100];
  const quota = (piano, u, v) => limita(piano[0] / 100 + piano[1] / 1000 * u + piano[2] / 1000 * v);
  const piano = (u, v, t = voce.t) => {
    while (t.length === 4) {
      const [a, b, c] = retta(t);
      t = a * u + b * v < c ? t[2] : t[3];
    }
    return t;
  };

  // un poligono convesso diviso da una retta: la parte sotto e la parte sopra
  const dividi = (poly, [a, b, c]) => {
    const sotto = [], sopra = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const dp = a * p[0] + b * p[1] - c, dq = a * q[0] + b * q[1] - c;
      if (dp <= 0) sotto.push(p);
      if (dp >= 0) sopra.push(p);
      if (dp * dq < 0) {
        const s = dp / (dp - dq), m = [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s];
        sotto.push(m); sopra.push(m);
      }
    }
    return [sotto, sopra];
  };

  // i pezzi di falda dentro un triangolo della pianta: [[punti con quota], pendenza]
  const falde = (triangolo, fuori) => {
    const giu = (poly, t) => {
      if (poly.length < 3) return;
      if (t.length === 3)
        return fuori(poly.map(([u, v]) => [u, quota(t, u, v), v]), Math.hypot(t[1], t[2]) / 1000);
      const [sotto, sopra] = dividi(poly, retta(t));
      giu(sotto, t[2]);
      giu(sopra, t[3]);
    };
    giu(triangolo, voce.t);
  };

  // dove il segmento p-q attraversa i tagli (frazioni di p-q, in ordine)
  const incroci = (p, q) => {
    const out = new Set([0, 1]);
    const giu = (t0, t1, t) => {
      if (t.length === 3 || t1 - t0 < 1e-6) return;
      const [a, b, c] = retta(t);
      const d = k => a * (p[0] + (q[0] - p[0]) * k) + b * (p[1] + (q[1] - p[1]) * k) - c;
      const d0 = d(t0), d1 = d(t1);
      if (d0 * d1 < 0) {
        const m = t0 + (t1 - t0) * d0 / (d0 - d1);
        out.add(m);
        giu(t0, m, d0 < 0 ? t[2] : t[3]);
        giu(m, t1, d1 < 0 ? t[2] : t[3]);
      } else giu(t0, t1, d0 + d1 < 0 ? t[2] : t[3]);
    };
    giu(0, 1, voce.t);
    return [...out].sort((a, b) => a - b);
  };

  // Il profilo del tetto sopra il muro p-q; (nu, nv) guarda verso l'interno.
  // Tratti [t0, t1, quota in t0, quota in t1].
  const profilo = (p, q, nu, nv) => {
    const tagli = incroci([p[0] + nu * 0.06, p[1] + nv * 0.06], [q[0] + nu * 0.06, q[1] + nv * 0.06]);
    const punto = k => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    const out = [];
    for (let i = 0; i + 1 < tagli.length; i++) {
      const t0 = tagli[i], t1 = tagli[i + 1];
      if (t1 - t0 < 1e-4) continue;
      const m = punto((t0 + t1) / 2), f = piano(m[0] + nu * 0.06, m[1] + nv * 0.06);
      out.push([t0, t1, quota(f, ...punto(t0)), quota(f, ...punto(t1))]);
    }
    return out;
  };

  // I salti di quota lungo i tagli, dentro la pianta: pareti da chiudere.
  // rings: anelli [[u, v], ...]; ogni parete è [p, q, sotto in p, sotto in q, sopra in p, sopra in q]
  const gradini = rings => {
    const out = [];
    const dentro = (u, v) => {
      let si = false;
      for (const r of rings)
        for (let i = 0, j = r.length - 1; i < r.length; j = i++)
          if ((r[i][1] > v) !== (r[j][1] > v) && u < r[i][0] + (v - r[i][1]) / (r[j][1] - r[i][1]) * (r[j][0] - r[i][0])) si = !si;
      return si;
    };
    const giu = (t, sopra) => {                 // sopra: i tagli già fatti, col lato tenuto
      if (t.length === 3) return;
      const [a, b, c] = retta(t);
      const o = [a * c, b * c], d = [-b, a];
      let lo = -2000, hi = 2000;                // il pezzo di retta che resta in questa regione
      for (const [[A, B, C], segno] of sopra) {
        const den = A * d[0] + B * d[1], resto = C - A * o[0] - B * o[1];
        if (Math.abs(den) < 1e-9) { if (resto * segno < 0) return; continue; }
        const s = resto / den;
        if (den * segno > 0) hi = Math.min(hi, s); else lo = Math.max(lo, s);
      }
      // e che resta dentro la pianta
      const soglie = [lo, hi];
      for (const r of rings)
        for (let i = 0; i < r.length; i++) {
          const p = r[i], q = r[(i + 1) % r.length];
          const dp = a * p[0] + b * p[1] - c, dq = a * q[0] + b * q[1] - c;
          if ((dp < 0) === (dq < 0)) continue;
          const k = dp / (dp - dq), s = (p[0] + (q[0] - p[0]) * k - o[0]) * d[0] + (p[1] + (q[1] - p[1]) * k - o[1]) * d[1];
          if (s > lo && s < hi) soglie.push(s);
        }
      soglie.sort((x, y) => x - y);
      const P = s => [o[0] + d[0] * s, o[1] + d[1] * s];
      for (let i = 0; i + 1 < soglie.length; i++) {
        const s0 = soglie[i], s1 = soglie[i + 1], m = P((s0 + s1) / 2);
        if (s1 - s0 < 0.05 || !dentro(m[0], m[1])) continue;
        // dalle due parti possono esserci altri tagli: si spezza dove arrivano
        const lato = k => incroci([P(s0)[0] + a * k, P(s0)[1] + b * k], [P(s1)[0] + a * k, P(s1)[1] + b * k]);
        const tagli = [...new Set([...lato(-0.03), ...lato(0.03)])].sort((x, y) => x - y);
        for (let j = 0; j + 1 < tagli.length; j++) {
          const u0 = s0 + (s1 - s0) * tagli[j], u1 = s0 + (s1 - s0) * tagli[j + 1];
          if (u1 - u0 < 0.05) continue;
          const c0 = P((u0 + u1) / 2);
          const A = piano(c0[0] - a * 0.03, c0[1] - b * 0.03), B = piano(c0[0] + a * 0.03, c0[1] + b * 0.03);
          const p = P(u0), q = P(u1);
          const ap = quota(A, ...p), aq = quota(A, ...q), bp = quota(B, ...p), bq = quota(B, ...q);
          const dp = ap - bp, dq = aq - bq;
          if (Math.max(Math.abs(dp), Math.abs(dq)) < 0.08) continue;
          if (dp * dq < 0) {                    // le falde si incrociano a metà: due triangoli
            const k = dp / (dp - dq), r = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k], h = ap + (aq - ap) * k;
            out.push([p, r, Math.min(ap, bp), h, Math.max(ap, bp), h], [r, q, h, Math.min(aq, bq), h, Math.max(aq, bq)]);
          } else out.push([p, q, Math.min(ap, bp), Math.min(aq, bq), Math.max(ap, bp), Math.max(aq, bq)]);
        }
      }
      giu(t[2], [...sopra, [[a, b, c], 1]]);       // lato "sotto": a·u + b·v < c
      giu(t[3], [...sopra, [[a, b, c], -1]]);
    };
    giu(voce.t, []);
    return out;
  };

  return { x, z, falde, profilo, gradini, quota: (u, v) => quota(piano(u, v), u, v) };
}

// ---- tasselli ---------------------------------------------------------------------

// Le voci dei tetti di un luogo, caricate a tasselli come il resto del mondo.
export function creaTetti(luogo) {
  if (!TETTI) return null;
  const base = `data/tetti/${luogo}/`;
  const json = f => fetch(base + f).then(r => r.ok ? r.json() : null).catch(() => null);
  const voci = new Map(), stato = new Map();       // edificio -> voce; tassello -> null (in arrivo) o gli edifici suoi
  let indice = null;
  const aggiungi = (nome, dati) => {
    const ids = Object.keys(dati ?? {}).map(Number);
    for (const i of ids) voci.set(i, dati[i]);
    stato.set(nome, ids);
  };
  const pronto = json('indice.json').then(d => { indice = d ?? { tasselli: [] }; indice.nomi = new Set(indice.tasselli); });
  const api = {
    voci,
    stato,
    // gli edifici enormi sono sempre disegnati: il loro file si legge una volta
    grandi: pronto.then(async () => { if (indice.grandi) aggiungi('grandi', await json('grandi.json')); }),
    // vero quando le voci attorno al tassello (i, j) sono arrivate; se no le chiede.
    // Anche i vicini: un muro arretrato dalla via può cambiare tassello
    pronto(i, j) {
      if (!indice) return false;
      let si = true;
      for (let a = i - 1; a <= i + 1; a++)
        for (let b = j - 1; b <= j + 1; b++) {
          const nome = `${a}_${b}`;
          if (!indice.nomi.has(nome)) continue;
          if (!stato.has(nome)) {
            stato.set(nome, null);
            json(nome + '.json').then(d => aggiungi(nome, d));
          }
          si &&= !!stato.get(nome);
        }
      return si;
    },
    libera(i, j, raggio = 5) {
      for (const [nome, ids] of stato) {
        if (!ids || nome === 'grandi') continue;
        const [a, b] = nome.split('_').map(Number);
        if (Math.max(Math.abs(a - i), Math.abs(b - j)) <= raggio) continue;
        for (const k of ids) voci.delete(k);
        stato.delete(nome);
      }
    },
    // la voce dell'edificio b, solo se la pianta è ancora quella del rilievo
    di(b) {
      const v = voci.get(b.i);
      return v && Math.hypot(b.rings[0][0] - v.p[0] / 10, b.rings[0][1] - v.p[1] / 10) < 4 ? v : null;
    },
  };
  return api;
}
