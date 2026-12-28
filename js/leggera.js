// Versione leggera: case lontane semplici e 30 fps fissi con i mezzi a terra. Su iPhone è di base,
// perché a pieno carico iOS dopo una ventina di secondi rallenta la pagina; dal menu si torna al gioco
// intero. &leggera=si la accende ovunque, &leggera=no la spegne.
const chiesta = new URLSearchParams(globalThis.location?.search ?? '').get('leggera');

export const IPHONE = /iPhone/.test(globalThis.navigator?.userAgent ?? '');

function scelta() {
  try { return localStorage.getItem('leggera'); } catch { return null; }      // navigazione privata
}

export const LEGGERA = chiesta === 'si' || chiesta !== 'no' && IPHONE && scelta() !== '0';

// I due profili della versione leggera, scelti da soli in base al mezzo.
// vicini: entro quanti metri il tassello resta intero, più in là case semplici con le finestre.
// suolo: lato dell'immagine del terreno ad alta risoluzione quando si è alti (null = quello solito)
export const PROFILI = {
  terra: { vicini: 200, suolo: null },            // a terra il dettaglio sta tutto vicino
  volo: { vicini: 350, suolo: 512 },              // in volo si vede più in là, il suolo è più leggero
};

/** dal menu: ricorda la scelta e ricarica, perché gli edifici si costruiscono in modo diverso */
export function cambiaLeggera() {
  try { localStorage.setItem('leggera', LEGGERA ? '0' : '1'); } catch { return; }
  const u = new URL(location.href);
  u.searchParams.delete('leggera');                     // nell'indirizzo vincerebbe sulla scelta
  location.replace(u);
}
