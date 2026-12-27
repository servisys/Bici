// Versione leggera: case lontane semplici e 30 fps fissi con i mezzi a terra. Su iPhone è di base,
// perché a pieno carico iOS dopo una ventina di secondi rallenta la pagina; dal menu si torna al gioco
// intero. &leggera=si la accende ovunque, &leggera=no la spegne.
const chiesta = new URLSearchParams(globalThis.location?.search ?? '').get('leggera');

export const IPHONE = /iPhone/.test(globalThis.navigator?.userAgent ?? '');

function scelta() {
  try { return localStorage.getItem('leggera'); } catch { return null; }      // navigazione privata
}

export const LEGGERA = chiesta === 'si' || chiesta !== 'no' && IPHONE && scelta() !== '0';

/** dal menu: ricorda la scelta e ricarica, perché gli edifici si costruiscono in modo diverso */
export function cambiaLeggera() {
  try { localStorage.setItem('leggera', LEGGERA ? '0' : '1'); } catch { return; }
  const u = new URL(location.href);
  u.searchParams.delete('leggera');                     // nell'indirizzo vincerebbe sulla scelta
  location.replace(u);
}
