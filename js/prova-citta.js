// Quale città mostra la prova: prova-osm.html?citta=cividale (senza, Udine). I dati di un'altra
// città si preparano con tools/build_prova_osm.py <città>.
import { LUOGHI } from './luogo.js';

const chiesta = typeof location === 'object' ? new URLSearchParams(location.search).get('citta') : null;
export const CITTA = ['cividale', 'gemona', 'lignano', 'tarvisio', 'pordenone', 'gorizia', 'tolmezzo', 'palmanova', 'aquileia', 'talmassons', 'lauzacco', 'trieste', 'costiera', 'grado'].includes(chiesta) ? chiesta : 'udine';
export const UDINE = CITTA === 'udine';
export const LUOGO = LUOGHI[CITTA];
