// Che tipo di casa è: classificazione degli edifici per le facciate nuove (js/facciate.js).
// Dati veri: pianta, altezza in gronda (a Udine dal LiDAR), classe 'kind' e, per tre edifici su
// dieci, la destinazione d'uso di Overture (data/classi-udine.json). Tutto il resto è una STIMA
// a probabilità, fissata dal seme dell'edificio: non è un censimento architettonico.
// Nessuna dipendenza, così si può provare anche con node.

// numero pseudocasuale stabile da due coordinate
export function seme(x, z) {
  let h = Math.imul(Math.round(x * 10) | 0, 374761393) ^ Math.imul(Math.round(z * 10) | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
// generatore per edificio: stessa casa, stessa sequenza
export function dado(s) {
  let a = s >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function area(r) {
  let s = 0;
  for (let i = 0; i < r.length; i += 2) {
    const j = (i + 2) % r.length;
    s += r[i] * r[j + 1] - r[j] * r[i + 1];
  }
  return Math.abs(s) / 2;
}

// Quanto è fitto il costruito attorno a ogni casa: vicine entro 40 m, e se ne tocca qualcuna (schiera)
export function contesto(buildings) {
  const celle = new Map(), angoli = new Map();
  const k = (x, z, p) => `${Math.floor(x / p)},${Math.floor(z / p)}`;
  const metti = (m, chiave, v) => { let c = m.get(chiave); if (!c) m.set(chiave, c = []); c.push(v); };
  for (const b of buildings) {
    const r = b.rings[0];
    metti(celle, k(r[0], r[1], 40), b);
    for (let i = 0; i < r.length; i += 2) metti(angoli, k(r[i], r[i + 1], 2), [r[i], r[i + 1], b]);
  }
  return b => {
    const r = b.rings[0], a = Math.floor(r[0] / 40), c = Math.floor(r[1] / 40);
    let vicine = -1;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
      for (const o of celle.get(`${a + i},${c + j}`) || []) if (Math.hypot(o.rings[0][0] - r[0], o.rings[0][1] - r[1]) < 40) vicine++;
    const toccate = new Set();
    for (let n = 0; n < r.length; n += 2) {
      const u = Math.floor(r[n] / 2), v = Math.floor(r[n + 1] / 2);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
        for (const [x, z, o] of angoli.get(`${u + i},${v + j}`) || [])
          if (o !== b && Math.hypot(x - r[n], z - r[n + 1]) < 0.8) toccate.add(o);
    }
    return { vicine, unite: toccate.size };
  };
}

const PUBBLICI = new Set(['school', 'university', 'kindergarten', 'hospital', 'government', 'education', 'library', 'public', 'civic', 'post_office', 'fire_station', 'train_station', 'medical']);
const ANNESSI = new Set(['hut', 'shed', 'garage', 'garages', 'carport', 'roof', 'service', 'greenhouse', 'barn', 'stable', 'cowshed', 'toilets', 'shelter', 'allotment_house', 'cabin']);

/**
 * b: { kind, rings } ; dati: { classe, alta (m in gronda), dist (m dal centro), vicine, unite }
 * -> { tipo, certo } con certo = vero se lo dice un dato e non la stima
 */
export function classifica(b, { classe, alta, dist, vicine = 0, unite = 0 }, rnd) {
  const a = area(b.rings[0]), piani = Math.max(1, Math.round((alta - 3.6) / 3.1) + 1), p = rnd();
  const si = (tipo, certo = false) => ({ tipo, certo });
  if (b.kind === 1) return si('chiesa', true);
  if (classe === 'industrial' || classe === 'warehouse') return si('capannone', true);
  if (ANNESSI.has(classe)) return si(a > 350 && alta > 4 ? 'capannone' : 'annesso', true);
  if (b.kind === 3) return si('annesso', true);
  if (PUBBLICI.has(classe)) return si(dist < 700 && p < 0.6 ? 'palazzo' : 'pubblico', true);
  if (classe === 'office') return si(dist < 500 && p < 0.5 ? 'palazzo' : 'direzionale', true);
  if (b.kind === 2 && dist > 900 && a > 400) return si(alta > 11 ? 'direzionale' : 'capannone', !!classe);
  if (alta < 4.2 && a < 90) return si('annesso');
  const centro = dist < 650, periferia = dist > 1600;
  if (classe === 'detached' || classe === 'house' || classe === 'semidetached_house') return si(centro ? 'borgo' : 'villetta', true);
  if (classe === 'terrace') return si('borgo', true);
  const abitazioni = classe === 'apartments' || classe === 'residential' || classe === 'dormitory';
  if (centro) {
    if (a > 260 && piani >= 4) return si(p < 0.45 ? 'palazzo' : p < 0.92 ? 'storico' : 'condominio', abitazioni);
    if (piani <= 2 || a < 90) return si(p < 0.8 ? 'borgo' : 'storico');
    return si(p < 0.68 ? 'storico' : p < 0.86 ? 'borgo' : p < 0.94 ? 'palazzo' : 'condominio', abitazioni);
  }
  if (abitazioni) return si(piani >= 3 || a > 260 ? 'condominio' : 'villetta', true);
  if (piani >= 4 && a > 180) return si(p < 0.85 ? 'condominio' : 'direzionale');
  if (a > 900 && alta < 10 && periferia) return si('capannone');
  if (!periferia) {
    if (unite >= 2 || (unite === 1 && vicine > 9)) return si(p < 0.7 ? 'borgo' : piani >= 3 ? 'condominio' : 'villetta');
    return si(piani >= 3 && a > 200 ? 'condominio' : p < 0.78 ? 'villetta' : 'borgo');
  }
  if (a > 180 && alta < 8.5 && vicine < 8 && p < 0.3) return si('rurale');
  if (unite >= 2) return si(p < 0.6 ? 'borgo' : 'villetta');
  return si(piani >= 3 && a > 220 ? 'condominio' : p < 0.88 ? 'villetta' : 'borgo');
}
