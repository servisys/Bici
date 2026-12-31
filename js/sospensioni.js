// Le sospensioni vere dei mezzi di terra: la massa sta su due assi (davanti e dietro), ognuno una
// molla smorzata che può solo spingere. Il suolo che sale la comprime (cunetta), il suolo che scende
// sotto più in fretta di quanto la gravità tira giù la massa la scarica: il mezzo si alleggerisce e,
// se le ruote non arrivano più a terra, vola. Tutto dipende da velocità e molle, non da soglie a occhio.
export const G = 7;                 // la stessa gravità dei salti (js/salti.js)
const STACCO = 0.03;                // oltre la molla tutta distesa: ruote staccate

// wn: rapidità delle molle (1/s), z: smorzamento, corsa: quanto si possono comprimere (m)
export function sospensioni({ wn, z, corsa }) {
  const distesa = G / (wn * wn);    // di quanto la molla ferma è compressa dal peso
  const assi = [{ y: null, w: 0, g: 0 }, { y: null, w: 0, g: 0 }];
  const out = { su: 0, becco: 0, contatto: 1, stacco: null, fondo: 0 };

  return {
    azzera() { for (const a of assi) a.y = null; Object.assign(out, { su: 0, becco: 0, contatto: 1, stacco: null, fondo: 0 }); },
    // si ricade: le ruote toccano e la massa arriva ancora con la velocità di caduta
    atterra(vy) { for (const a of assi) if (a.y !== null) { a.y = a.g; a.w = vy * 0.7; } },
    colpo(v) { for (const a of assi) a.w += v; },
    // davanti, dietro: quota del suolo sotto i due assi; passo: distanza fra gli assi
    passo(dt, davanti, dietro, passo) {
      const suolo = [davanti, dietro], n = Math.max(1, Math.ceil(Math.min(dt, 0.1) * 120)), h = Math.min(dt, 0.1) / n;
      let spinta = 0, botta = 0;
      assi.forEach((a, i) => {
        const g = suolo[i];
        if (a.y === null || Math.abs(g - a.g) > 1.5) { a.y = a.g = g; a.w = 0; }        // spostato di netto
        const sale = (g - a.g) / dt;
        for (let k = 1; k <= n; k++) {
          const qui = a.g + (g - a.g) * k / n;
          const forza = Math.max(0, G + wn * wn * (qui - a.y) + 2 * z * wn * (sale - a.w));
          spinta += forza;
          a.w += (forza - G) * h;
          a.y += a.w * h;
          if (qui - a.y > corsa) {                  // a fine corsa: il colpo arriva al telaio
            botta = Math.max(botta, sale - a.w);
            a.y = qui - corsa;
            a.w = Math.max(a.w, sale);
          }
        }
        a.g = g;
      });
      const d = assi.map(a => a.y - a.g);
      out.contatto = Math.min(1, spinta / (2 * n * G));
      out.stacco = Math.min(...d) > distesa + STACCO ? (assi[0].w + assi[1].w) / 2 : null;
      const lim = v => Math.max(-corsa, Math.min(distesa + 0.1, v));
      out.su = lim((d[0] + d[1]) / 2);
      out.becco = -(lim(d[0]) - lim(d[1])) / passo;            // positivo = muso giù
      out.fondo = botta;
      return out;
    },
  };
}
