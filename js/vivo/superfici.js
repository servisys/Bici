// Che fondo c'è sotto, e quanto tiene. Si classifica solo da dati che il gioco ha davvero: il tipo
// di strada, le gradinate e i pavimenti rialzati, le aree della mappa (prati, boschi, campi,
// sabbia), la pioggia del meteo. Mai dal colore delle immagini. La ghiaia nei dati non c'è.
//
// I coefficienti sono relativi all'asfalto asciutto (1). Valori indicativi da manuale di dinamica
// del veicolo (asfalto asciutto ~0,9 e bagnato ~0,6; lastre e cubetti più lisci), non misurati qui.
export const FONDI = {
  asfalto: { nome: 'Asfalto', asciutto: 1, bagnato: 0.72 },
  pave: { nome: 'Pavimentazione in pietra', asciutto: 0.88, bagnato: 0.6 },
  scale: { nome: 'Scale e gradoni', asciutto: 0.8, bagnato: 0.55 },
  erba: { nome: 'Erba', asciutto: 0.6, bagnato: 0.4 },
  terra: { nome: 'Terra', asciutto: 0.65, bagnato: 0.35 },
  sabbia: { nome: 'Sabbia', asciutto: 0.55, bagnato: 0.5 },
};

const AREE = { green: 'erba', wood: 'erba', pitch: 'erba', field: 'terra', sand: 'sabbia' };
const dentro = (r, x, z) => {
  let si = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
    if ((r[i + 1] > z) !== (r[j + 1] > z) && x < r[i] + (z - r[i + 1]) / (r[j + 1] - r[i + 1]) * (r[j] - r[i])) si = !si;
  return si;
};

export function fondoIn(city, x, z) {
  for (const s of city.stairs || []) {
    const dx = x - s.a[0], dz = z - s.a[1], along = dx * s.u[0] + dz * s.u[1], out = dx * s.out[0] + dz * s.out[1];
    if (along >= 0 && along <= s.len && out > 0 && out < s.reach && !s.y) return 'scale';
  }
  const q = city.nearestRoad?.(x, z, 12, r => r.type <= 2);
  if (q && q.d < q.road.w / 2 && city.raised?.(x, z) == null) return 'asfalto';
  for (const a of city.areas || []) {
    const f = AREE[a.kind], b = a.box;
    if (f && x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && dentro(a.rings[0], x, z) && !a.rings.slice(1).some(h => dentro(h, x, z))) return f;
  }
  return 'pave';
}

// bagnato: 0 (asciutto) .. 1 (piove); la neve vale come bagnato
export function aderenza(fondo, bagnato = 0) {
  const f = FONDI[fondo] || FONDI.pave, k = Math.max(0, Math.min(1, bagnato));
  return f.asciutto + (f.bagnato - f.asciutto) * k;
}
