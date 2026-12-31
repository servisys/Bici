// La macchina a stati del protagonista. Solo logica (niente three.js): dice quali animazioni
// suonare, con che peso e a che punto; js/eroe.js le applica allo scheletro.
//
//   const s = new Stati(durate, metri)        durate: { clip: secondi }, metri: avanzamento per ciclo
//   s.richiedi('jump')                        le azioni singole; false se non si può o manca la ripresa
//   s.aggiorna(dt, { velocita, accovacciato, inAcqua, mira, inAria })
//   s.stato                                   il nome dello stato
//   s.gambe / s.busto                         [{ clip, peso, t }] (t in secondi) per le due metà del corpo

export const STATI = ['idle', 'walk', 'run', 'sprint', 'jump', 'fall', 'land', 'crouch', 'climb', 'vault',
  'swim', 'enterVehicle', 'exitVehicle', 'pickup', 'interact', 'aim', 'hitReaction'];

// le azioni singole: quale ripresa per ogni variante; "busto": si può fare camminando, solo dalla vita in su
const AZIONI = {
  jump: { clip: { '': 'jump' } },
  climb: { clip: { '': 'climb' } },
  // non c'è una ripresa libera dello scavalcamento: lo stacco del salto, con la mano portata sul
  // muro da chi muove il personaggio (js/salti.js)
  vault: { clip: { '': 'jump' }, durata: { jump: 0.75 } },
  enterVehicle: { clip: { '': 'sitDown' } },
  exitVehicle: { clip: { '': 'standUp' } },
  pickup: { clip: { '': 'kneel', tavolo: 'pickup' }, durata: { kneel: 2.2 } },
  interact: { clip: { '': 'interact', porta: 'knock', saluto: 'wave', parla: 'talk', telefono: 'phone' }, busto: true },
  punch: { clip: { '': 'punch' }, stato: 'interact', busto: true },
  hitReaction: { clip: { '': 'hit', testa: 'hitHead', forte: 'knockback' }, sempre: true },
};

const andatura = v => {
  // pesi di fermo, passo, corsa e scatto alla velocità v (m/s)
  const tra = (a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));
  const p = tra(0.05, 0.6), c = tra(1.9, 2.8), s = tra(4.6, 5.6);
  return { idle: 1 - p, walk: p * (1 - c), run: p * c * (1 - s), sprint: p * c * s };
};

export class Stati {
  constructor(durate, metri = {}) {
    this.durate = durate;
    this.metri = { walk: 1.25, run: 2.4, sprint: 3.6, ...metri };
    this.stato = 'idle';
    this.azione = null;          // { nome, clip, t, durata, busto }
    this.seduto = false;
    this.velocita = 0;
    this.giro = 0;               // a che punto del passo (0..1), comune a passo, corsa e scatto
    this.ora = 0;
    this.pesiG = { idle: 1 };
    this.pesiB = { idle: 1 };
    this.tempi = {};
    this.attesa = 'idle';
    this.cambio = 8;
    this.forzata = null;
    this.gambe = [{ clip: 'idle', peso: 1, t: 0 }];
    this.busto = [{ clip: 'idle', peso: 1, t: 0 }];
  }

  ha(clip) { return this.durate[clip] > 0; }

  mancanti() {
    return Object.entries(AZIONI).flatMap(([n, a]) => Object.values(a.clip).filter(c => !this.ha(c)).map(c => `${n}:${c}`));
  }

  richiedi(nome, variante = '') {
    const a = AZIONI[nome];
    if (!a) return false;
    const clip = a.clip[variante] || a.clip[''];
    if (!this.ha(clip)) return false;
    if (!a.sempre) {
      if (this.azione && !this.azione.busto) return false;
      if (this.seduto !== (nome === 'exitVehicle')) return false;
      if (this.stato === 'swim' || this.stato === 'fall') return false;
    } else if (this.seduto || this.stato === 'swim') return false;
    const durata = a.durata?.[clip] ?? this.durate[clip];
    const busto = !!a.busto && this.velocita > 0.3;
    this.azione = { nome, clip, t: 0, durata, busto, stato: a.stato || nome };
    this.tempi[clip] = 0;
    return true;
  }

  // una posa imposta da fuori (i colpi della modalità gioco): ripresa e punto 0..1; null la toglie
  forza(clip, punto = 0, busto = false) {
    this.forzata = clip && this.ha(clip) ? { clip, punto: Math.min(0.999, Math.max(0, punto)), busto } : null;
  }

  aggiorna(dt, { velocita = 0, accovacciato = false, inAcqua = false, mira = false, inAria = false, andaturaGiro = null } = {}) {
    this.ora += dt;
    this.velocita = velocita;
    const v = Math.abs(velocita);
    let a = this.azione;
    if (a) {
      a.t += dt;
      if (a.t >= a.durata) {
        if (a.nome === 'enterVehicle') this.seduto = true;
        if (a.nome === 'exitVehicle') this.seduto = false;
        this.finita = this.azione.nome;
        // chi si è arrampicato riparte subito da in cima (lo sposta chi muove il personaggio)
        if (this.finita === 'climb') this.pesiG = { ...this.pesiG, climb: 0, idle: 1 }, this.pesiB = { ...this.pesiB, climb: 0, idle: 1 };
        this.azione = a = null;
        if (this.stato === 'jump') this.stato = 'fall';
        else if (this.stato !== 'fall') this.stato = 'idle';
      }
    }
    // in aria e a terra: chi muove il personaggio dice "inAria"; senza, il salto dura da solo
    if (inAria) this.volato = true;
    if (inAria && !a && this.stato !== 'jump') this.stato = 'fall';
    // si atterra nell'istante in cui si tocca, anche se la ripresa del salto non è finita
    const tocca = !inAria && this.volato && (a?.nome === 'jump' || this.stato === 'fall' && !a);
    if (this.stato === 'fall' && !a) this.volo = (this.volo || 0) + dt;
    if (tocca || !inAria && !a && this.stato === 'fall' && this.volo > 0.25) {
      this.volo = 0;
      this.volato = false;
      this.azione = a = null;
      // in corsa si riparte subito col passo: la posa piegata, andando avanti, scivolerebbe
      if (v > 0.5) this.stato = 'idle';
      else {
        this.azione = a = { nome: 'land', clip: 'land', t: 0, durata: Math.min(0.5, this.durate.land || 0.4), stato: 'land' };
        this.tempi.land = 0;
        this.pesiG = { land: 0.6, idle: 0.4 };           // le gambe si piegano subito, non dopo
      }
    }
    if (a?.nome === 'land' && v > 0.5) { this.azione = a = null; this.stato = 'idle'; }
    if (a) this.stato = a.stato;
    else if (this.stato !== 'fall') {
      const p = andatura(v);
      this.stato = this.seduto ? 'enterVehicle' : inAcqua ? 'swim' : accovacciato ? 'crouch' : mira && v < 0.3 ? 'aim'
        : p.idle > 0.5 ? 'idle' : p.walk >= p.run && p.walk >= p.sprint ? 'walk' : p.run >= p.sprint ? 'run' : 'sprint';
    }

    // quale ripresa per le gambe e quale per il busto
    let g;
    if (this.forzata && !this.forzata.busto) g = { [this.forzata.clip]: 1 };
    else if (a?.nome === 'land') g = { land: 0.65, idle: 0.35 };     // un piegamento, non fino a terra
    else if (a && !a.busto) g = { [a.clip]: 1 };
    else if (this.stato === 'fall') g = { fall: 1 };
    else if (this.seduto) g = { seated: 1 };
    else if (inAcqua) g = v > 0.25 ? { swim: 1 } : { swimIdle: 1 };
    else if (accovacciato) g = v > 0.15 ? { crouchWalk: 1 } : { crouch: 1 };
    else {
      g = andatura(v);
      // da fermi ogni tanto si cambia posa
      this.cambio -= dt;
      if (this.cambio <= 0 && v < 0.05) {
        const altre = ['idle', 'idle2', 'idle3'].filter(c => c !== this.attesa && this.ha(c));
        this.attesa = altre[Math.floor(Math.random() * altre.length)] || 'idle';
        this.cambio = 7 + Math.random() * 7;
      }
      if (this.attesa !== 'idle') { g[this.attesa] = g.idle; g.idle = 0; }
    }
    let b = g;
    if (this.forzata?.busto) b = { [this.forzata.clip]: 1 };
    else if (a?.busto) b = { [a.clip]: 1 };
    else if (mira && !a && !this.forzata && !inAcqua && !this.seduto && this.ha('aim')) b = { aim: 1 };

    // il passo: avanza con la strada fatta, uguale per le tre andature così i piedi non scivolano
    const su = (g.walk || 0) + (g.run || 0) + (g.sprint || 0);
    if (su > 0.001) {
      const metri = ((g.walk || 0) * this.metri.walk + (g.run || 0) * this.metri.run + (g.sprint || 0) * this.metri.sprint) / su;
      this.giro = (this.giro + (velocita < 0 ? -1 : 1) * v * dt / metri) % 1;
      if (this.giro < 0) this.giro += 1;
    }
    this.gambe = this.sfuma(this.pesiG, g, dt, a);
    this.busto = this.sfuma(this.pesiB, b, dt, a);
  }

  // ogni ripresa entra ed esce piano (un quinto di secondo; i colpi subiti quasi subito)
  sfuma(pesi, mete, dt, a) {
    const passo = dt / (a?.nome === 'hitReaction' ? 0.08 : 0.2);
    for (const c of Object.keys(mete)) if (!(c in pesi)) {
      pesi[c] = 0;
      this.tempi[c] ??= 0;
    }
    let tot = 0;
    for (const c of Object.keys(pesi)) {
      const m = mete[c] || 0;
      pesi[c] += Math.max(-passo, Math.min(passo, m - pesi[c]));
      if (pesi[c] <= 0.001 && !m) delete pesi[c]; else tot += pesi[c];
    }
    return Object.entries(pesi).map(([clip, peso]) => ({ clip, peso: peso / (tot || 1), t: this.tempo(clip) }));
  }

  tempo(clip) {
    const d = this.durate[clip] || 1;
    if (this.forzata?.clip === clip) return this.forzata.punto * d;
    if (clip === 'walk' || clip === 'run' || clip === 'sprint') return this.giro * d;
    const a = this.azione;
    // un'azione singola parte dall'inizio; quelle accorciate corrono più svelte
    if (a?.clip === clip) return Math.min(0.999, a.t / a.durata) * d;
    if (['jump', 'land', 'climb', 'sitDown', 'standUp', 'kneel', 'pickup', 'interact', 'punch', 'hit', 'hitHead', 'knockback'].includes(clip)) return d * 0.999;
    return this.ora % d;
  }
}
