// Il mondo vivo è acceso per tutti (?vivo=no lo spegne). Il link con ?prova=vivo, quello usato per
// le prove, in più mostra l'avviso di js/vivo/scatola-nera.js.
export const PROVA_VIVO = new URLSearchParams(globalThis.location?.search).get('prova') === 'vivo';
