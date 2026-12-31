// Dentro l'app (iPhone e Android, cartella app/) il nome del browser finisce con XploreApp. Lì
// restano fuori alcune cose che il sito invece tiene. Per provarlo dal browser: ?app=si
export const APP = /XploreApp/.test(globalThis.navigator?.userAgent ?? '')
  || new URLSearchParams(globalThis.location?.search ?? '').get('app') === 'si';
// i mezzi che nell'app non ci sono
export const NON_IN_APP = APP ? ['navicella', 'corvo'] : [];
