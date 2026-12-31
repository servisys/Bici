// Gli oggetti dell'area pilota. Sono oggetti di scena messi dal gioco (non esistono nei dati
// geografici) accanto a un punto dell'area (config.js): "avanti" e "lato" sono metri da quel
// punto. Il gioco li appoggia al punto percorribile più vicino, mai dentro una casa né in strada.
export const TIPI_OGGETTO = {
  lattina: { nome: 'lattina', forma: 'cilindro', r: 0.05, h: 0.12, massa: 0.02, materiale: 'metallo', rotola: true, colore: '#c8102e' },
  scatola: { nome: 'scatola vuota', forma: 'scatola', r: 0.24, h: 0.34, massa: 6, materiale: 'cartone', colore: '#b98a55' },
  cassa: { nome: 'cassa pesante', forma: 'scatola', r: 0.42, h: 0.6, massa: 35, materiale: 'legno', colore: '#7a5a37' },
  panchina: { nome: 'panchina', forma: 'panchina', r: 0.62, h: 0.46, massa: 60, materiale: 'legno', statico: true, colore: '#5d4633' },
  tavolino: { nome: 'tavolino', forma: 'tavolino', r: 0.38, h: 0.74, massa: 14, materiale: 'metallo', statico: true, colore: '#4a5058' },
  pacco: { nome: 'pacco di Bruno', forma: 'pacco', r: 0.24, h: 0.3, massa: 3, materiale: 'cartone', colore: '#c8102e' },
};
export const PORTABILE = 15;             // kg: oltre si può solo spingere

export const OGGETTI = [
  { id: 'lattina-1', tipo: 'lattina', punto: 'nadia', avanti: 3, lato: 1.5 },
  { id: 'scatola-1', tipo: 'scatola', punto: 'nadia', avanti: 4, lato: -2 },
  { id: 'cassa-1', tipo: 'cassa', punto: 'nadia', avanti: 6, lato: 2 },
  { id: 'panchina-1', tipo: 'panchina', punto: 'nadia', avanti: -4, lato: 3 },
  { id: 'tavolino-1', tipo: 'tavolino', punto: 'nadia', avanti: 7, lato: -3 },
  { id: 'scatola-2', tipo: 'scatola', sopra: 'tavolino-1' },
];
export const PORTE = [{ id: 'cancelletto', punto: 'nadia', avanti: 9, lato: 1, largo: 1.2 }];
