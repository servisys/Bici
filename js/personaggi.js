// Personaggi nuovi (protagonista di js/eroe.js, passanti con colori e modi propri): di serie per tutti.
// Si torna a quelli di prima dal menu, oppure con ?personaggi=vecchi nel link (?personaggi=nuovi li rimette).
const chiesti = new URLSearchParams(globalThis.location?.search ?? '').get('personaggi');

function scelta() {
  try { return localStorage.getItem('personaggi'); } catch { return null; }   // navigazione privata
}

export const NUOVI = chiesti !== 'vecchi' && (chiesti === 'nuovi' || scelta() !== 'vecchi');

/** dal menu: ricorda la scelta e ricarica, perché le figure si preparano all'avvio */
export function cambiaPersonaggi() {
  try { localStorage.setItem('personaggi', NUOVI ? 'vecchi' : 'nuovi'); } catch { return; }
  const u = new URL(location.href);
  u.searchParams.delete('personaggi');                  // nell'indirizzo vincerebbe sulla scelta
  location.replace(u);
}
