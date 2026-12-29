// Il mondo vivo è in prova nascosta: si accende solo con ?prova=vivo nel link.
export const PROVA_VIVO = new URLSearchParams(globalThis.location?.search).get('prova') === 'vivo';
