// L'indirizzo a cui tornare dopo l'accesso si accetta solo se è interno al sito.
export function ritornoInterno(valore, origine) {
  if (typeof valore !== 'string' || !valore.startsWith('/') || valore.startsWith('//') || /[\\\u0000-\u001f]/.test(valore)) return '/';
  const url = new URL(valore, origine);
  return url.origin === origine ? url.pathname + url.search + url.hash : '/';
}
