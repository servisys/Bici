// Rubare i mezzi che si trovano in giro: quelli del traffico (si fa scendere chi guida) e le auto
// in sosta. Il mezzo preso esce dalla strada e chi gioca guida proprio quello che vedeva: stessa
// carrozzeria e stesso colore. La fisica è quella del suo mezzo (auto, bici, corriera).
import * as THREE from '../vendor/three.module.min.js';
import { verniceTraffico } from './traffico-modelli.js';

const PRESA = 1.8;                         // m dalla carrozzeria
const FERMO = 3;                           // m/s: più forte non si apre la portiera
const COME = { auto: 'auto', furgone: 'auto', corriera: 'corriera', bici: 'bici' };
export const NOMI = { auto: 'l’auto', furgone: 'il furgone', corriera: 'la corriera', bici: 'la bici', sosta: 'l’auto' };
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler();

export const chiave = (x, z) => `${Math.round(x)},${Math.round(z)}`;

// il mezzo più vicino a (x, z) che si può prendere, o null: { tipo, x, z, distanza, ... }
export function daRubare(traffico, mondo, x, z) {
  let meglio = null;
  const prova = (preda, distanza) => { if (distanza < PRESA && !(meglio?.distanza <= distanza)) meglio = { ...preda, distanza }; };
  for (const c of traffico?.acceso ? traffico.mezzi : []) {
    if (!c.vivo || Math.abs(c.vel) > FERMO) continue;
    const d = Math.min(...[c.meta, 0, -c.meta].map(k => Math.hypot(c.x + Math.sin(c.h) * k - x, c.z + Math.cos(c.h) * k - z))) - c.r;
    prova({ tipo: c.tipo, x: c.x, z: c.z, c }, d);
  }
  const forma = mondo?.props?.car?.[0];
  for (const tassello of forma ? mondo.chunks.values() : [])
    for (const mesh of tassello.arredo) {
      if (mesh.geometry !== forma || !mesh.visible) continue;
      for (let i = 0; i < mesh.count; i++) {
        const a = mesh.instanceMatrix.array, o = i * 16, px = a[o + 12], pz = a[o + 14];
        if (Math.abs(px - x) > 6 || Math.abs(pz - z) > 6 || !a[o + 5]) continue;      // lontana, o già presa
        const fx = a[o + 8], fz = a[o + 10];
        const d = Math.min(...[1.2, 0, -1.2].map(k => Math.hypot(px + fx * k - x, pz + fz * k - z))) - 0.95;
        prova({ tipo: 'sosta', x: px, z: pz, mesh, i }, d);
      }
    }
  return meglio;
}

// toglie il mezzo dalla strada: { come, x, z, h, vestito, chi } (chi: l'arco da cui scende chi guidava)
export function prendi(preda, traffico, citta) {
  const colore = new THREE.Color(1, 1, 1);
  if (preda.tipo === 'sosta') {
    const { mesh, i } = preda;
    mesh.getMatrixAt(i, M);
    M.decompose(P, Q, S);
    if (mesh.instanceColor) mesh.getColorAt(i, colore);
    mesh.setMatrixAt(i, ZERO);
    mesh.instanceMatrix.needsUpdate = true;
    (citta.rubate ||= new Set()).add(chiave(P.x, P.z));      // non ricompare se il tassello si rifà
    const h = E.setFromQuaternion(Q, 'YXZ').y;
    return { come: 'auto', x: P.x, z: P.z, h, vestito: { forma: mesh.geometry, colore }, chi: null };
  }
  const c = preda.c;
  if (!c.vivo) return null;
  if (c.mesh.instanceColor) c.mesh.getColorAt(c.n, colore);
  const via = traffico.ruba(c);
  // le bici restano quella di chi gioca, che pedala davvero
  const vestito = preda.tipo === 'bici' ? null : { forma: c.mesh.geometry, colore };
  return { come: COME[preda.tipo], x: via.x, z: via.z, h: via.h, vestito, chi: via };
}

// la carrozzeria presa, col suo colore già dentro (le parti senza vernice restano com'erano)
function carrozzeria({ forma, colore }) {
  const g = forma.clone(), c = g.attributes.color, tinta = g.attributes.tinta;
  const nuovo = new Float32Array(c.count * 3);
  for (let i = 0; i < c.count; i++) {
    const t = tinta ? tinta.getX(i) : 0;
    nuovo.set([c.getX(i) * (1 + (colore.r - 1) * t), c.getY(i) * (1 + (colore.g - 1) * t), c.getZ(i) * (1 + (colore.b - 1) * t)], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(nuovo, 3));
  const mesh = new THREE.Mesh(g, verniceTraffico());
  mesh.castShadow = true;
  mesh.name = 'rubato';
  return mesh;
}

// il mezzo di chi gioca prende l'aspetto di quello rubato; la funzione restituita glielo toglie
export function vesti(ride, vestito) {
  if (!vestito) return () => {};
  const root = ride.model.root, coperte = root.children.filter(o => o.visible);
  for (const o of coperte) o.visible = false, o.userData.nascosto = true;
  const mesh = carrozzeria(vestito);
  root.add(mesh);
  return () => {
    ride.ripara?.();                       // le ammaccature restano alla carrozzeria lasciata
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.material.dispose();
    for (const o of coperte) o.visible = true, delete o.userData.nascosto;
  };
}
