// Che fondo c'è sotto, e quanto tiene. Si classifica solo da dati che il gioco ha davvero: il tipo
// di strada, le gradinate e i pavimenti rialzati, la pioggia del meteo. Mai dal colore delle
// immagini. Erba, ghiaia e terra non sono distinguibili nei dati: valgono come pavimentazione.
//
// I coefficienti sono relativi all'asfalto asciutto (1). Valori indicativi da manuale di dinamica
// del veicolo (asfalto asciutto ~0,9 e bagnato ~0,6; lastre e cubetti più lisci), non misurati qui.
export const FONDI = {
  asfalto: { nome: 'Asfalto', asciutto: 1, bagnato: 0.72 },
  pave: { nome: 'Pavimentazione in pietra', asciutto: 0.88, bagnato: 0.6 },
  scale: { nome: 'Scale e gradoni', asciutto: 0.8, bagnato: 0.55 },
};

export function fondoIn(city, x, z) {
  for (const s of city.stairs || []) {
    const dx = x - s.a[0], dz = z - s.a[1], along = dx * s.u[0] + dz * s.u[1], out = dx * s.out[0] + dz * s.out[1];
    if (along >= 0 && along <= s.len && out > 0 && out < s.reach && !s.y) return 'scale';
  }
  const q = city.nearestRoad?.(x, z, 12, r => r.type <= 2);
  if (q && q.d < q.road.w / 2 && city.raised?.(x, z) == null) return 'asfalto';
  return 'pave';
}

// bagnato: 0 (asciutto) .. 1 (piove); la neve vale come bagnato
export function aderenza(fondo, bagnato = 0) {
  const f = FONDI[fondo] || FONDI.pave, k = Math.max(0, Math.min(1, bagnato));
  return f.asciutto + (f.bagnato - f.asciutto) * k;
}
