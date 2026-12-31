// Rubare i mezzi che si trovano in giro: quelli del traffico (si fa scendere chi guida) e le auto
// in sosta. Il mezzo preso esce dalla strada e chi gioca guida proprio quello che vedeva: stesso
// modello e stesso colore (js/traffico-veri.js). La fisica è quella del suo mezzo (auto, bici,
// corriera).
import { sostaVicina, vesti as metti, svesti, coperto, modello, accuccia } from './traffico-veri.js';

const PRESA = 1.8;                         // m dalla carrozzeria
const FERMO = 3;                           // m/s: più forte non si apre la portiera
const COME = { auto: 'auto', furgone: 'auto', corriera: 'corriera', bici: 'bici' };
export const NOMI = { auto: 'l’auto', furgone: 'il furgone', corriera: 'la corriera', bici: 'la bici', sosta: 'l’auto' };

export const chiave = (x, z) => `${Math.round(x)},${Math.round(z)}`;

// distanza da un mezzo lungo "meta" metri per parte, largo "r", girato di h
const scarto = (x, z, cx, cz, h, meta, r) =>
  Math.min(...[meta, 0, -meta].map(k => Math.hypot(cx + Math.sin(h) * k - x, cz + Math.cos(h) * k - z))) - r;

// il mezzo più vicino a (x, z) che si può prendere, o null: { tipo, x, z, distanza, ... }.
// "mondo" porta dalle coordinate della città a quelle della scena: { x(x), z(z) }
export function daRubare(traffico, mondo, x, z) {
  let meglio = null;
  const prova = (preda, distanza) => { if (distanza < PRESA && !(meglio?.distanza <= distanza)) meglio = { ...preda, distanza }; };
  for (const c of traffico?.acceso ? traffico.mezzi : []) {
    if (!c.vivo || Math.abs(c.vel) > FERMO) continue;
    prova({ tipo: c.tipo, x: c.x, z: c.z, c }, scarto(x, z, c.x, c.z, c.h, c.meta, c.r));
  }
  const wx = mondo.x(x), wz = mondo.z(z);
  const s = sostaVicina(wx, wz, 3.5);
  if (s) {
    const px = x + s.x - wx, pz = z + s.z - wz;
    prova({ tipo: 'sosta', x: px, z: pz, sosta: s }, scarto(x, z, px, pz, s.h, 1.2, 0.95));
  }
  return meglio;
}

// toglie il mezzo dalla strada: { come, x, z, h, vestito, chi } (chi: da dove scende chi guidava)
export function prendi(preda, traffico, citta) {
  if (preda.tipo === 'sosta') {
    const s = preda.sosta;
    s.togli();
    (citta.rubate ||= new Set()).add(chiave(preda.x, preda.z));      // non ricompare se il tassello si rifà
    return { come: 'auto', x: preda.x, z: preda.z, h: s.h, vestito: { nome: s.nome, colore: s.colore, sagoma: sagoma(s.mesh) }, chi: null };
  }
  const c = preda.c;
  if (!c.vivo) return null;
  // corriera e bici non hanno il modello da vicino: restano com'erano in strada
  const intero = preda.tipo === 'auto' || preda.tipo === 'furgone';
  const vestito = { nome: intero ? c.nome : null, colore: c.colore.clone(), sagoma: sagoma(c.mesh) };
  const via = traffico.ruba(c);
  return { come: COME[preda.tipo], x: via.x, z: via.z, h: via.h, vestito, chi: via };
}

const sagoma = mesh => mesh && { geometria: mesh.geometry, materiale: mesh.material };

// il mezzo di chi gioca prende l'aspetto di quello rubato e lo tiene. prova() si richiama a ogni
// fotogramma: mette il modello completo quando arriva, e lo rimette se il modello vero del mezzo di
// chi gioca, caricandosi in ritardo, gli si è messo sopra. togli() lo fa tornare com'era.
export function vesti(ride, vestito) {
  const mettilo = () => metti(ride, vestito.nome, vestito.colore, vestito.sagoma);
  let messo = false;
  return {
    prova: () => {
      const pronto = () => ride.vestito?.provvisorio && modello(vestito.nome, vestito.colore);
      if (messo && coperto(ride)) messo = false;
      const g = messo && pronto();
      if (g) messo = false;
      messo ||= mettilo();
      if (messo) accuccia(ride);
      return messo;
    },
    togli: () => {
      if (!messo) return;
      ride.ripara?.();                     // le ammaccature restano al mezzo lasciato
      svesti(ride);
      messo = false;
    },
  };
}
