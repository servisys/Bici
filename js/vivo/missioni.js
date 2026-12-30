// Il motore delle missioni: stati, obiettivi, premi e salvataggio. Solo logica (tools/test_vivo.mjs).
// Una missione (missioni-dati.js): { id, titolo, descrizione, richiede: [id], premio: { xp, crediti },
//   tempo (secondi, facoltativo), obiettivi: [{ id, evento, bersaglio, testo, punto }] }
export const STATI = ['LOCKED', 'AVAILABLE', 'ACTIVE', 'COMPLETED', 'FAILED'];
export const VERSIONE = 2;
export const CHIAVE = 'xplore-vivo';

const vuoto = () => ({ v: VERSIONE, missioni: {}, xp: 0, crediti: 0, mondo: {} });

// Un salvataggio di un'altra versione o rovinato non rompe il gioco: si riparte da capo.
// Le versioni future aggiungono qui la conversione dalla precedente.
export function leggiSalvataggio(testo) {
  try {
    const s = JSON.parse(testo);
    // dalla 1: gli obiettivi sono cambiati di ordine, una missione a metà si ricomincia; premi e
    // missioni finite restano
    if (s?.v === 1 && s.missioni) {
      for (const [id, m] of Object.entries(s.missioni)) if (m.stato === 'ACTIVE') delete s.missioni[id];
      s.v = VERSIONE;
      s.mondo = {};
    }
    if (s?.v !== VERSIONE || typeof s.missioni !== 'object' || !s.missioni) return vuoto();
    return { ...vuoto(), ...s, xp: +s.xp || 0, crediti: +s.crediti || 0, mondo: s.mondo || {} };
  } catch { return vuoto(); }
}

export class Missioni {
  constructor(elenco, deposito = null) {
    this.elenco = new Map(elenco.map(m => [m.id, m]));
    this.deposito = deposito;                 // localStorage, o niente
    let testo = null;
    try { testo = deposito?.getItem(CHIAVE); } catch { /* navigazione privata */ }
    this.dati = leggiSalvataggio(testo);
    this.ascolta = () => {};                  // (tipo, missione, obiettivo)
  }

  salva() { try { this.deposito?.setItem(CHIAVE, JSON.stringify(this.dati)); } catch { /* navigazione privata */ } }

  scheda(id) { return this.dati.missioni[id]; }

  stato(id) {
    const m = this.elenco.get(id);
    if (!m) return null;
    const s = this.scheda(id)?.stato;
    if (s && s !== 'AVAILABLE') return s;
    return (m.richiede || []).every(r => this.scheda(r)?.stato === 'COMPLETED') ? 'AVAILABLE' : 'LOCKED';
  }

  get attiva() {
    for (const [id, m] of this.elenco) if (this.scheda(id)?.stato === 'ACTIVE') return m;
    return null;
  }

  obiettivo() {
    const m = this.attiva;
    return m ? m.obiettivi[this.scheda(m.id).passo] : null;
  }

  // una sola missione per volta; quella fallita si può ritentare
  avvia(id) {
    if (this.attiva || !['AVAILABLE', 'FAILED'].includes(this.stato(id))) return false;
    const rifatta = !!this.scheda(id)?.rifatta;
    this.dati.missioni[id] = { stato: 'ACTIVE', passo: 0, secondi: 0, ...(rifatta && { rifatta }) };
    this.salva();
    this.ascolta('avviata', this.elenco.get(id), this.obiettivo());
    return true;
  }

  // una missione finita si può rigiocare; il premio resta quello della prima volta
  rifai(id) {
    if (this.attiva || this.stato(id) !== 'COMPLETED') return false;
    this.scheda(id).rifatta = true;
    this.scheda(id).stato = 'FAILED';
    return this.avvia(id);
  }

  // qualcosa è successo nel mondo: vale solo se è quello che l'obiettivo di adesso aspetta
  evento(evento, bersaglio) {
    const m = this.attiva, o = this.obiettivo();
    if (!o || o.evento !== evento || o.bersaglio !== bersaglio) return false;
    const s = this.scheda(m.id);
    if (++s.passo < m.obiettivi.length) {
      this.salva();
      this.ascolta('obiettivo', m, this.obiettivo());
      return true;
    }
    s.stato = 'COMPLETED';
    if (!s.rifatta) {                              // il premio una volta sola
      this.dati.xp += m.premio?.xp || 0;
      this.dati.crediti += m.premio?.crediti || 0;
    }
    this.salva();
    this.ascolta('completata', m, null);
    return true;
  }

  // indietro a un obiettivo precedente (ripartiti dal parcheggio prima di consegnare)
  torna(idObiettivo) {
    const m = this.attiva;
    const k = m?.obiettivi.findIndex(o => o.id === idObiettivo) ?? -1;
    if (k < 0 || k >= this.scheda(m.id).passo) return false;
    this.scheda(m.id).passo = k;
    this.salva();
    this.ascolta('obiettivo', m, this.obiettivo());
    return true;
  }

  fallisci(motivo = '') {
    const m = this.attiva;
    if (!m) return false;
    this.scheda(m.id).stato = 'FAILED';
    this.salva();
    this.ascolta('fallita', m, motivo);
    return true;
  }

  passa(dt) {
    const m = this.attiva;
    if (!m?.tempo) return;
    if ((this.scheda(m.id).secondi += dt) > m.tempo) this.fallisci('tempo scaduto');
  }

  ricomincia() {
    this.dati = vuoto();
    this.salva();
  }
}
