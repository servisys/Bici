// Risoluzione che si adatta, sul telefono e solo con la grafica nuova in prova (ombre, facciate,
// tetti): se i fotogrammi restano lenti si disegnano meno pixel, quando tornano veloci si risale.
// Conta il tempo vero fra un fotogramma e l'altro, non il modello del dispositivo.
// &fluido=no la spegne, per confrontare.

export const GRADINI = [1.75, 1.5, 1.3, 1.15];
const LENTO = 22, VELOCE = 18;       // millisecondi a fotogramma (mediana)

export function creaFluido(renderer, { attivo }) {
  if (!attivo) return null;
  const tetto = Math.min(devicePixelRatio, GRADINI[0]);
  const gradini = GRADINI.filter(g => g <= tetto);
  if (gradini.length < 2) return null;
  let k = 0, fisso = null, campioni = [], tempo = 0, veloci = 0, attesa = 4000, prova = null;
  const metti = n => { k = n; renderer.setPixelRatio(gradini[k]); };

  return {
    get rapporto() { return renderer.getPixelRatio(); },
    get gradino() { return fisso === null ? 'auto' : String(fisso); },
    /** Per il misuratore: auto -> alta -> media -> bassa -> auto */
    scegli() {
      fisso = fisso === null ? 0 : fisso + 1 < gradini.length ? fisso + 1 : null;
      campioni = []; tempo = veloci = 0; prova = null;
      metti(fisso ?? 0);
    },
    /** ms: tempo dall'ultimo fotogramma */
    fotogramma(ms) {
      if (fisso !== null || document.hidden || ms > 500) return;
      if (attesa > 0) { attesa -= ms; return; }           // all'avvio si sta ancora costruendo
      campioni.push(ms);
      if ((tempo += ms) < 1500) return;
      const mediana = campioni.sort((a, b) => a - b)[campioni.length >> 1];
      campioni = []; tempo = 0;
      if (prova !== null) {
        // scendere non è servito (risparmio energetico a 30 fps, o il limite non sono i pixel):
        // si torna su e per un po' non si riprova
        if (mediana > prova * 0.92) { metti(k - 1); attesa = 30000; }
        prova = null;
        return;
      }
      if (mediana > LENTO && k < gradini.length - 1) { prova = mediana; veloci = 0; metti(k + 1); }
      else if (mediana < VELOCE && k > 0) { if (++veloci >= 6) { veloci = 0; metti(k - 1); } }
      else veloci = 0;
    },
  };
}
