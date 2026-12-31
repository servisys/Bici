// Se la pagina si ricarica mentre si sale in auto, al giro dopo si dice a che punto era arrivata:
// su iPhone non c'è la console, e questo è l'unico modo di saperlo. Resta nel telefono.
const CHIAVE = 'xplore-salita';
let dati = null;
const scrivi = () => { try { dati ? localStorage.setItem(CHIAVE, JSON.stringify(dati)) : localStorage.removeItem(CHIAVE); } catch { /* navigazione privata */ } };
const segna = altro => { if (dati) Object.assign(dati, altro), scrivi(); };

globalThis.addEventListener?.('webglcontextlost', () => segna({ grafica: true }), true);
globalThis.addEventListener?.('error', e => segna({ errore: String(e.message).slice(0, 120) }));

export const salitaInizia = () => { dati = { t: Date.now(), fase: 'andando alla portiera' }; scrivi(); };
export const salitaFase = fase => segna({ fase });
export const salitaRiuscita = () => { dati = null; scrivi(); };

// quello che era rimasto a metà negli ultimi cinque minuti, una volta sola
export function salitaInterrotta() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(CHIAVE)); localStorage.removeItem(CHIAVE); } catch { /* niente */ }
  if (!s || Date.now() - s.t > 300000) return null;
  return `Fase: ${s.fase}. Grafica persa: ${s.grafica ? 'sì' : 'no'}.${s.errore ? ` Errore: ${s.errore}` : ''}`;
}
