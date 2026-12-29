// Il sistema delle interazioni: un elenco di cose con cui si può fare qualcosa. Solo logica,
// senza three.js né pagina (tools/test_vivo.mjs).
//
//   aggiungi({ id, tipo, x, z (o dove()), raggio, priorita, disponibile(ctx), etichetta(ctx),
//              azione(ctx), animazione, missione })
//   fornitore(ctx => [..])      cose che cambiano di continuo (i passanti vicini)
//   migliore(ctx)               quella proposta adesso a chi sta in ctx.x, ctx.z
export const TIPI = ['personaggio', 'veicolo', 'oggetto', 'missione', 'porta', 'panchina', 'passante'];

export class Interazioni {
  constructor() {
    this.cose = new Map();
    this.fornitori = [];
  }

  aggiungi(cosa) {
    if (!cosa.id || !TIPI.includes(cosa.tipo) || typeof cosa.azione !== 'function') throw new Error(`interazione non valida: ${cosa.id}`);
    this.cose.set(cosa.id, { raggio: 2.2, priorita: 0, ...cosa });      // lo stesso id si sostituisce: niente doppioni
    return cosa.id;
  }

  togli(id) { this.cose.delete(id); }
  svuota() { this.cose.clear(); this.fornitori.length = 0; }
  fornitore(f) { this.fornitori.push(f); }

  *tutte(ctx) {
    yield* this.cose.values();
    for (const f of this.fornitori) yield* f(ctx);
  }

  migliore(ctx) {
    let scelta = null, voto = Infinity;
    for (const c of this.tutte(ctx)) {
      const p = c.dove ? c.dove() : c;
      if (!p) continue;
      const d = Math.hypot(p.x - ctx.x, p.z - ctx.z);
      const raggio = c.raggio ?? 2.2;
      if (d > raggio || c.disponibile && !c.disponibile(ctx)) continue;
      // prima la priorità (la missione batte il saluto a un passante), poi la distanza
      const v = d / raggio - (c.priorita || 0) * 10;
      if (v < voto) voto = v, scelta = c;
    }
    return scelta;
  }
}
