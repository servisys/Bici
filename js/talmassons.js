// Talmassons e le sue frazioni: le quattro chiese coi campanili, l'osservatorio e
// il Mulino Braida. Piante e altezze dei campanili dalle mappe, forme delle facciate
// dalle descrizioni, senza foto: colori e particolari sono da verificare.
// Gli indici degli edifici valgono per data/talmassons.json attuale.
import * as THREE from '../vendor/three.module.min.js';
import { box, lathe, roof, rgb } from './geom.js';
import { sheet, shell, capanna, sides, ringOf, centro, wallSeg } from './monumenti.js';

const P2 = (x, z) => new THREE.Vector2(x, z);
const FACCIATA = [24.75, 41.15], FUORI = [0.516, 0.857];     // San Lorenzo
const PIETRA = '#d9d1bf', TETTO = '#a5533a', SCURO = '#35302c', LEGNO = '#5c4330';

// timpano triangolare con la sua cornice
function timpano(M, f, u0, u1, y, h, muro, off = 0.3) {
  const um = (u0 + u1) / 2;
  f.tri(M.plain, [u0, y], [u1, y], [um, y + h], off, muro);
  for (const [a, b] of [[[u0, y], [um, y + h]], [[um, y + h], [u1, y]]]) {
    f.tri(M.stone, a, b, [b[0], b[1] + 0.45], off + 0.12, PIETRA);
    f.tri(M.stone, a, [b[0], b[1] + 0.45], [a[0], a[1] + 0.45], off + 0.12, PIETRA);
  }
  f.quad(M.stone, u0 - 0.2, u1 + 0.2, y - 0.6, y, off + 0.14, PIETRA);
}
const colonne = (M, f, us, y0, y1, r = 0.42, off = 0.45) => {
  for (const u of us) {
    f.quad(M.stone, u - r, u + r, y0, y1, off, PIETRA);
    f.quad(M.stone, u - r * 1.5, u + r * 1.5, y0, y0 + 0.9, off + 0.1, PIETRA);
    f.quad(M.stone, u - r * 1.4, u + r * 1.4, y1 - 0.45, y1, off + 0.1, PIETRA);
  }
};
const portale = (M, f, u, y, w, h) => {
  f.quad(M.stone, u - w - 0.35, u + w + 0.35, y, y + h + 0.3, 0.12, PIETRA);
  f.quad(M.plain, u - w, u + w, y, y + h, 0.2, LEGNO);
  timpano(M, f, u - w - 0.5, u + w + 0.5, y + h + 0.9, 0.9, PIETRA, 0.2);
};
// nicchia con statua
const nicchia = (M, f, u, y) => {
  f.arch(u, y, 0.75, 1.9, 0.14, '#8d8576');
  f.quad(M.stone, u - 0.25, u + 0.25, y + 0.2, y + 1.6, 0.2, '#efeadd');
  f.disc(u, y + 1.85, 0.22, 0.22, '#efeadd');
};
function statua(mesh, f, u, y) {
  const [x, , z] = f.at(u, 0, 0.1);
  lathe(mesh, x, z, y, [[0.35, 0], [0.22, 0.4], [0.3, 1.2], [0.12, 1.6], [0.2, 1.9], [0.02, 2.15]], rgb('#ded8c9'), 8);
}

// corpo della chiesa: navata a capanna sopra il resto della pianta, più basso.
// m = mezzo della facciata, verso = dove guarda la facciata
function chiesa(city, M, i, m, verso, { lunga, w, gronda, colmo, basso, muro }) {
  const fuori = P2(...verso).normalize(), e = fuori.clone().negate(), y = city.height(...m);
  const { ring } = shell(city, M, M.plain, i, basso, muro, (f, g) => {
    if (f.len < 4) return;
    const n = Math.max(1, Math.floor(f.len / 5));
    for (let j = 0; j < n; j++) f.arch((j + 0.5) * f.len / n, g + 2.6, 0.5, 1.8, 0.06, SCURO);
  });
  roof(M.tiles, M.plain, ring, [], city.height(centro(ring).x, centro(ring).y) + basso, rgb(TETTO), { depth: 3, slope: 0.3, eave: 0.3 });
  const p = P2(...m), V = capanna(M, M.plain, p, e, lunga, w, y, gronda, colmo, muro, TETTO);
  for (const lato of [-w, w]) {
    const g = sheet(M, V(lato < 0 ? lunga : 0, lato), V(lato < 0 ? 0 : lunga, lato));
    for (let u = 4; u < lunga - 3; u += 7) g.arch(u, y + basso + 1.6, 0.7, 1.6, 0.06, SCURO);
  }
  // la facciata, un filo davanti alla navata
  const d = P2(fuori.y, -fuori.x), o = p.clone().addScaledVector(fuori, 0.35);
  const facciata = semi => sheet(M, o.clone().addScaledVector(d, -semi), o.clone().addScaledVector(d, semi));
  for (const s of [-1, 1]) wallSeg(city, o.clone().addScaledVector(d, s * w), p.clone().addScaledVector(d, s * w));
  return { y, facciata };
}

// campanile in pietra: canna, cella con le finestre ad arco, tamburo ottagonale e cuspide
function campanile(city, M, i, alto, { scarpa = false, serliana = false, ora = false } = {}) {
  const ring = ringOf(city, i), c = centro(ring), y = city.height(c.x, c.y);
  const lungo = ring.reduce((best, p, k) => {
    const d = ring[(k + 1) % ring.length].clone().sub(p);
    return d.length() > best.length() ? d : best;
  }, P2(0, 0)).normalize();
  const lato = Math.max(4.4, Math.sqrt(Math.abs(THREE.ShapeUtils.area(ring)))), turn = Math.atan2(lungo.y, lungo.x);
  const s = P2(-lungo.y, lungo.x), canna = alto * 0.6, cella = alto * 0.16;
  box(M.stone, c.x, y - 2, c.y, lato, canna + 2, lato, rgb('#c9c0ad'), turn);
  if (scarpa) box(M.stone, c.x, y - 2, c.y, lato + 0.8, 5, lato + 0.8, rgb('#bdb4a1'), turn);
  box(M.stone, c.x, y + canna * 0.55, c.y, lato + 0.35, 0.3, lato + 0.35, rgb(PIETRA), turn);
  box(M.stone, c.x, y + canna, c.y, lato + 0.7, 0.5, lato + 0.7, rgb(PIETRA), turn);
  box(M.stone, c.x, y + canna + 0.5, c.y, lato - 0.2, cella, lato - 0.2, rgb('#d3cbb8'), turn);
  box(M.stone, c.x, y + canna + 0.5 + cella, c.y, lato + 0.6, 0.5, lato + 0.6, rgb(PIETRA), turn);
  const angoli = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => P2(c.x + (lungo.x * a + s.x * b) * lato / 2, c.y + (lungo.y * a + s.y * b) * lato / 2));
  for (const [a, b] of sides(angoli)) {
    const f = sheet(M, a, b), h = y + canna + 1.2;
    for (const u of [f.len * 0.14, f.len * 0.86]) f.quad(M.stone, u - 0.25, u + 0.25, y + canna + 0.5, y + canna + 0.5 + cella, 0.06, PIETRA);
    f.arch(f.len / 2, h, lato * 0.13, cella * 0.55, 0.06, SCURO);
    if (serliana) for (const u of [0.28, 0.72]) f.quad(M.plain, f.len * u - 0.22, f.len * u + 0.22, h, h + cella * 0.5, 0.06, SCURO);
    if (ora) { const u = f.len / 2, q = y + canna - 2.2; f.disc(u, q, 1.1, 0.08, PIETRA); f.disc(u, q, 0.9, 0.11, '#ece7d8'); f.quad(M.plain, u - 0.07, u + 0.07, q, q + 0.7, 0.14, SCURO); f.quad(M.plain, u, u + 0.5, q - 0.07, q + 0.07, 0.14, SCURO); }
    wallSeg(city, a, b);
  }
  const cima = y + canna + 1 + cella, tamburo = alto * 0.07;
  lathe(M.stone, c.x, c.y, cima, [[lato * 0.42, 0], [lato * 0.42, tamburo], [lato * 0.48, tamburo + 0.3]], rgb('#d3cbb8'), 8, turn);
  const punta = y + alto - cima - tamburo - 1.3;
  lathe(M.plain, c.x, c.y, cima + tamburo + 0.3, [[lato * 0.45, 0], [0.12, punta]], rgb('#8d8f86'), 8, turn);
  box(M.plain, c.x, y + alto - 1, c.y, 0.12, 1, 0.12, rgb(SCURO), turn);
  box(M.plain, c.x, y + alto - 0.45, c.y, 0.55, 0.12, 0.12, rgb(SCURO), turn);
}

// San Lorenzo Martire, rifatta su una foto: facciata bianca con quattro colonne
// ioniche su plinti, trabeazione dentellata, timpano col rosone, due statue in
// nicchia, la targa e il portale verde; il campanile con gli oculi e la bifora
function talmassons(city, M) {
  const MURO = '#eeebe4', CHIARA = '#ddd8cc', VERDE = '#2f4538', S = 6.3;
  const { y, facciata } = chiesa(city, M, 656, FACCIATA, FUORI, { lunga: 40, w: S, gronda: 15.6, colmo: 16.8, basso: 9, muro: MURO });
  const f = facciata(S), C = S, mesh = M.plain;
  f.quad(mesh, 0, 2 * S, y - 1, y + 17, 0, MURO);
  // cornicione in cima, mensoline scure e la prima fila di coppi; in cima la croce
  f.quad(M.stone, -0.3, 2 * S + 0.3, y + 16.4, y + 17, 0.45, CHIARA);
  for (let u = 0.5; u < 2 * S; u += 1.4) f.quad(mesh, u - 0.09, u + 0.09, y + 16.55, y + 16.85, 0.5, SCURO);
  f.quad(M.tiles, -0.45, 2 * S + 0.45, y + 17, y + 17.35, 0.6, TETTO);
  f.quad(mesh, C - 0.05, C + 0.05, y + 17.3, y + 18.3, 0.3, SCURO);
  f.quad(mesh, C - 0.3, C + 0.3, y + 17.9, y + 18, 0.3, SCURO);
  for (const u of [0.25, 2 * S - 0.25]) f.quad(mesh, u - 0.08, u + 0.08, y, y + 16.4, 0.12, '#4a443e');
  // plinti e colonne tonde col capitello ionico
  for (const du of [-5, -2.5, 2.5, 5]) {
    const u = C + du;
    f.quad(M.stone, u - 0.72, u + 0.72, y, y + 2.6, 0.75, CHIARA);
    f.quad(M.stone, u - 0.8, u + 0.8, y + 2.6, y + 2.9, 0.82, PIETRA);
    f.quad(M.stone, u - 0.48, u + 0.48, y + 0.45, y + 2.1, 0.79, '#e8e4da');
    const [x, , z] = f.at(u, 0, 0.4);
    lathe(mesh, x, z, y + 2.9, [[0.56, 0], [0.45, 0.25], [0.46, 3], [0.38, 7.5], [0.5, 7.65]], rgb('#f3f1eb'), 14);
    f.quad(M.stone, u - 0.62, u + 0.62, y + 10.55, y + 10.95, 0.92, PIETRA);
    for (const q of [-0.5, 0.5]) f.disc(u + q, y + 10.5, 0.22, 0.95, CHIARA);
  }
  // trabeazione con i dentelli, timpano e rosone
  f.quad(M.stone, C - 5.75, C + 5.75, y + 10.95, y + 11.6, 0.75, CHIARA);
  f.quad(mesh, C - 5.75, C + 5.75, y + 11.6, y + 12.2, 0.7, MURO);
  for (let du = -5.6; du < 5.65; du += 0.4) f.quad(M.stone, C + du, C + du + 0.2, y + 12.2, y + 12.45, 0.92, PIETRA);
  f.quad(M.stone, C - 6.1, C + 6.1, y + 12.45, y + 12.85, 1, CHIARA);
  timpano(M, f, C - 5.9, C + 5.9, y + 13.2, 2.7, MURO, 0.55);
  f.disc(C, y + 14.15, 0.55, 0.7, '#b7a88a'); f.disc(C, y + 14.15, 0.22, 0.75, '#8f8166');
  // la targa
  f.quad(M.stone, C - 1.6, C + 1.6, y + 8.6, y + 9.65, 0.1, '#b7ab92');
  f.quad(mesh, C - 1.45, C + 1.45, y + 8.73, y + 9.52, 0.15, '#e6e0d0');
  for (const [q, w] of [[9.35, 0.45], [9.12, 0.75], [8.9, 1.05]]) f.quad(mesh, C - w, C + w, y + q - 0.05, y + q + 0.05, 0.19, '#6f675a');
  // portale: porta verde scuro, stipiti e architrave con la cornice
  f.quad(M.stone, C - 1.4, C + 1.4, y, y + 4.75, 0.12, CHIARA);
  f.quad(mesh, C - 0.95, C + 0.95, y, y + 4.1, 0.18, VERDE);
  f.quad(mesh, C - 0.03, C + 0.03, y, y + 4.1, 0.2, '#1c2a23');
  f.quad(M.stone, C - 1.9, C + 1.9, y + 5.1, y + 5.4, 0.45, PIETRA);
  for (const du of [-3.75, 3.75]) {
    f.arch(C + du, y + 4.3, 0.68, 1.75, 0.09, CHIARA); f.arch(C + du, y + 4.4, 0.54, 1.65, 0.13, '#b9b5ab');
    f.quad(M.stone, C + du - 0.8, C + du + 0.8, y + 4.1, y + 4.35, 0.35, PIETRA);
    statua(M.stone, f, C + du, y + 4.35);
  }
  campanileTalmassons(city, M, 653);
  sagrato(city, M, y);
}

function campanileTalmassons(city, M, i) {
  const c = centro(ringOf(city, i)), y = city.height(c.x, c.y), L = 5;
  const e = P2(FUORI[0], FUORI[1]).normalize(), s = P2(-e.y, e.x), turn = Math.atan2(e.y, e.x);
  const FUSTO = '#bdb7a6', SPIGOLO = '#a7a398', OCRA = '#cdb684';
  const blocco = (mesh, q, h, lato, colore) => box(mesh, c.x, y + q, c.y, lato, h, lato, rgb(colore), turn);
  const facce = lato => sides([[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => P2(c.x + (e.x * a + s.x * b) * lato / 2, c.y + (e.y * a + s.y * b) * lato / 2)))
    .map(([a, b]) => ({ f: sheet(M, a, b), a, b }));
  blocco(M.plain, -2, 27.8, L, FUSTO);
  for (const { f, a, b } of facce(L)) {
    const m = L / 2;
    for (const u of [0.25, L - 0.25]) f.quad(M.stone, u - 0.25, u + 0.25, y, y + 25.76, 0.05, SPIGOLO);
    for (const q of [6.2, 9.7, 13.3, 16.7, 20.2]) { f.disc(m, y + q, 0.46, 0.08, PIETRA); f.disc(m, y + q, 0.27, 0.11, SCURO); }
    // orologio coi numeri
    f.disc(m, y + 23.3, 1.25, 0.08, '#b5a684'); f.disc(m, y + 23.3, 1.05, 0.11, '#efeadb');
    for (let k = 0; k < 12; k++) { const t = k / 12 * Math.PI * 2; f.disc(m + Math.cos(t) * 0.85, y + 23.3 + Math.sin(t) * 0.85, 0.07, 0.14, SCURO); }
    f.quad(M.plain, m - 0.05, m + 0.05, y + 23.3, y + 24.14, 0.15, SCURO);
    f.quad(M.plain, m, m + 0.55, y + 23.24, y + 23.35, 0.15, SCURO);
    wallSeg(city, a, b);
  }
  blocco(M.stone, 25.76, 0.62, L + 0.6, PIETRA);
  blocco(M.plain, 26.38, 4.98, L - 0.15, OCRA);
  for (const { f } of facce(L - 0.15)) {
    const m = (L - 0.15) / 2;
    for (const u of [0.28, L - 0.43]) f.quad(M.stone, u - 0.28, u + 0.28, y + 26.38, y + 31.36, 0.07, SPIGOLO);
    for (const du of [-0.78, 0.78]) f.arch(m + du, y + 27.44, 0.6, 1.8, 0.07, SCURO);
    f.quad(M.stone, m - 0.13, m + 0.13, y + 27.22, y + 29.57, 0.14, PIETRA);
    f.quad(M.stone, m - 1.5, m + 1.5, y + 27.22, y + 27.44, 0.16, PIETRA);
    for (let du = -1.35; du <= 1.4; du += 0.3) f.quad(M.stone, m + du - 0.06, m + du + 0.06, y + 26.54, y + 27.22, 0.14, PIETRA);
  }
  blocco(M.stone, 31.36, 0.56, L + 0.8, PIETRA);
  for (const { f } of facce(L + 0.5)) {
    for (let u = 0.15; u < L + 0.4; u += 0.42) f.quad(M.stone, u - 0.08, u + 0.08, y + 31.92, y + 32.59, 0, PIETRA);
    f.quad(M.stone, 0, L + 0.5, y + 32.59, y + 32.82, 0.02, PIETRA);
  }
  blocco(M.plain, 31.92, 2.8, 3.4, '#cbc4b0');
  for (const { f } of facce(3.4)) { f.disc(1.7, y + 33.49, 0.36, 0.06, PIETRA); f.disc(1.7, y + 33.49, 0.2, 0.09, SCURO); }
  blocco(M.stone, 34.72, 0.45, 3.8, PIETRA);
  lathe(M.stone, c.x, c.y, y + 35.17, [[1.95, 0], [0.16, 5.8]], rgb('#b4b0a2'), 4, turn + Math.PI / 4);
  lathe(M.plain, c.x, c.y, y + 40.88, [[0.1, 0], [0.28, 0.25], [0.04, 0.5]], rgb('#8d8a7c'), 8);
  box(M.plain, c.x, y + 41.33, c.y, 0.1, 1.3, 0.1, rgb(SCURO), turn);
  box(M.plain, c.x, y + 42.22, c.y, 0.1, 0.1, 0.8, rgb(SCURO), turn);
  // il portoncino ad arco, verso la piazza
  const m = c.clone().addScaledVector(e, L / 2 + 0.02), d = P2(e.y, -e.x);
  const f = sheet(M, m.clone().addScaledVector(d, -1.2), m.clone().addScaledVector(d, 1.2));
  f.arch(1.2, y, 0.75, 2.2, 0.08, PIETRA); f.arch(1.2, y, 0.58, 2.1, 0.11, '#7d8178');
}

// davanti alla chiesa: l'aiuola con la ringhiera lungo la curva della strada
function sagrato(city, M, y) {
  const e = P2(...FUORI).normalize(), d = P2(e.y, -e.x), m = P2(...FACCIATA);
  const turn = Math.atan2(e.y, e.x);
  for (let q = 1.5; q <= 9; q += 1.5) {
    const p = m.clone().addScaledVector(d, -7.6).addScaledVector(e, q), g = city.height(p.x, p.y);
    box(M.stone, p.x, g, p.y, 1.5, 0.3, 1.1, rgb(PIETRA), turn);
    box(M.plain, p.x, g + 0.3, p.y, 1.5, 0.25, 0.8, rgb(q % 3 ? '#5f7d3c' : '#6f8a45'), turn);
    for (const k of [-0.4, 0.3]) box(M.plain, p.x + e.x * k, g + 0.55, p.y + e.y * k, 0.14, 0.14, 0.14, rgb(k < 0 ? '#e8b54a' : '#d9667a'), turn);
    const r = p.clone().addScaledVector(d, 0.75);
    box(M.plain, r.x, g, r.y, 0.08, 1.1, 0.08, rgb('#8d9096'), turn);
    box(M.plain, r.x, g + 1.05, r.y, 1.5, 0.08, 0.08, rgb('#8d9096'), turn);
  }
}

// Santa Maria Annunziata a Flambro: facciata a salienti, semicolonne e statue sul timpano
function flambro(city, M) {
  const MURO = '#e7ddc6';
  const { y, facciata } = chiesa(city, M, 1359, [-1948, -604], [0.91, -0.41], { lunga: 34, w: 6, gronda: 12, colmo: 15, basso: 7.5, muro: MURO });
  const f = facciata(10.5);
  f.quad(M.plain, 0, 4.5, y - 1, y + 7.5, 0, MURO); f.quad(M.plain, 16.5, 21, y - 1, y + 7.5, 0, MURO);
  f.quad(M.plain, 4.5, 16.5, y - 1, y + 12, 0.05, MURO);
  f.tri(M.plain, [0, y + 7.5], [4.5, y + 7.5], [4.5, y + 10], 0, MURO);
  f.tri(M.plain, [16.5, y + 7.5], [21, y + 7.5], [16.5, y + 10], 0, MURO);
  for (const [a, b] of [[[0, y + 7.5], [4.5, y + 10]], [[16.5, y + 10], [21, y + 7.5]]]) {
    f.tri(M.stone, a, b, [b[0], b[1] + 0.4], 0.15, PIETRA);
    f.tri(M.stone, a, [b[0], b[1] + 0.4], [a[0], a[1] + 0.4], 0.15, PIETRA);
  }
  colonne(M, f, [5.1, 7.6, 13.4, 15.9], y, y + 11, 0.4, 0.4);
  f.quad(M.stone, 4.5, 16.5, y + 11, y + 12, 0.5, PIETRA);
  timpano(M, f, 4.5, 16.5, y + 12.6, 3, MURO, 0.4);
  for (const [u, q] of [[5, 13], [10.5, 16], [16, 13]]) statua(M.stone, f, u, y + q);
  portale(M, f, 10.5, y, 1.2, 4);
  nicchia(M, f, 10.5, y + 7);
  for (const u of [2.2, 18.8]) portale(M, f, u, y, 0.8, 2.6);
  campanile(city, M, 1313, 29, { scarpa: true, serliana: true });
}

// Santi Pietro e Paolo a Flumignano: due coppie di lesene dipinte e timpano
function flumignano(city, M) {
  const MURO = '#e6c9a0';
  const { y, facciata } = chiesa(city, M, 2592, [2119, 773.5], [0.21, 0.977], { lunga: 27, w: 5.6, gronda: 10.5, colmo: 14, basso: 6, muro: MURO });
  const f = facciata(6);
  f.quad(M.plain, 0, 12, y - 1, y + 10.5, 0, MURO);
  for (const u of [0.7, 2.1, 9.9, 11.3]) colonne(M, f, [u], y, y + 9.4, 0.36, 0.12);
  f.quad(M.stone, 0, 12, y + 9.4, y + 10.5, 0.3, PIETRA);
  timpano(M, f, 0.1, 11.9, y + 11.1, 2.8, MURO, 0.2);
  portale(M, f, 6, y, 1.15, 3.8);
  f.disc(6, y + 7.3, 1.05, 0.12, PIETRA); f.disc(6, y + 7.3, 0.8, 0.16, SCURO);
  campanile(city, M, 2594, 29);
}

// Sant'Andrat del Cormor: forma semplice, da rifare su una foto
function andrat(city, M) {
  const MURO = '#e9e0cc';
  const { y, facciata } = chiesa(city, M, 2891, [3083.8, 1235.5], [0.99, -0.12], { lunga: 27, w: 6.2, gronda: 9, colmo: 12.5, basso: 5.5, muro: MURO });
  const f = facciata(6.6);
  f.quad(M.plain, 0, 13.2, y - 1, y + 9, 0, MURO);
  colonne(M, f, [0.7, 12.5], y, y + 8.2, 0.36, 0.12);
  timpano(M, f, 0.1, 13.1, y + 9.4, 3.1, MURO, 0.15);
  portale(M, f, 6.6, y, 1.1, 3.6);
  f.disc(6.6, y + 6.8, 0.9, 0.12, PIETRA); f.disc(6.6, y + 6.8, 0.65, 0.16, SCURO);
  campanile(city, M, 2745, 24);
}

// l'osservatorio del circolo astrofili: casetta con la cupola
function osservatorio(city, M) {
  const { ring, y } = shell(city, M, M.plain, 1099, 3.2, '#e8e4da', (f, g) => {
    if (f.len > 3) f.quad(M.plain, f.len / 2 - 0.55, f.len / 2 + 0.55, g, g + 2.1, 0.05, LEGNO);
  });
  roof(M.plain, M.plain, ring, [], y + 3.2, rgb('#b9b4a8'), { depth: 0.9, slope: 0.1, eave: 0.2 });
  const c = centro(ring), r = 3;
  lathe(M.plain, c.x, c.y, y + 3.2, [[r + 1, 0], [r + 1, 0.25], [r, 0.25], [r, 1.1], [r * 0.92, 2.3], [r * 0.7, 3.3], [r * 0.38, 3.9], [0.02, 4.1]], rgb('#eef0f2'), 20);
  box(M.plain, c.x, y + 4.3, c.y + r * 0.55, 0.7, 2.6, 1.8, rgb('#40464f'));
}

// Mulino Braida: il mulino ad acqua sulle risorgive, con la ruota verso la roggia
function mulino(city, M) {
  const MURO = '#d8c4a0';
  const { ring, y } = shell(city, M, M.plain, 2926, 6.4, MURO, (f, g) => {
    if (f.len < 4) return;
    const n = Math.max(1, Math.floor(f.len / 4));
    for (let j = 0; j < n; j++) for (const q of [1.2, 4]) {
      const u = (j + 0.5) * f.len / n;
      f.quad(M.stone, u - 0.65, u + 0.65, g + q - 0.15, g + q + 1.35, 0.04, PIETRA);
      f.quad(M.plain, u - 0.5, u + 0.5, g + q, g + q + 1.2, 0.08, SCURO);
    }
  });
  roof(M.tiles, M.plain, ring, [], y + 6.4, rgb(TETTO), { depth: 4, slope: 0.4, eave: 0.45 });
  // il lato più lungo rivolto a ovest, dove passa l'acqua
  const [a, b] = sides(ring).filter(([a, b]) => b.y - a.y > 0 && Math.abs(b.y - a.y) > Math.abs(b.x - a.x))
    .sort((p, q) => q[0].distanceTo(q[1]) - p[0].distanceTo(p[1]))[0] || sides(ring)[0];
  const f = sheet(M, a, b), u = f.len / 2, q = city.height(...f.at(u, 0, 1).filter((_, k) => k !== 1)) + 1.6, R = 2.2;
  for (const off of [0.35, 1.25]) for (let i = 0; i < 16; i++) {
    const t = i / 16 * Math.PI * 2, t1 = (i + 1) / 16 * Math.PI * 2;
    const P = (t, r) => [u + Math.cos(t) * r, q + Math.sin(t) * r];
    f.tri(M.plain, P(t, R), P(t1, R), P(t1, R - 0.3), off, LEGNO);
    f.tri(M.plain, P(t, R), P(t1, R - 0.3), P(t, R - 0.3), off, LEGNO);
    if (i % 2 === 0) f.tri(M.plain, P(t - 0.05, R - 0.2), P(t + 0.05, R - 0.2), [u, q], off, LEGNO);
    if (off < 1) M.plain.quad(f.at(...P(t, R), 0.35), f.at(...P(t, R), 1.25), f.at(...P(t, R - 0.5), 1.25), f.at(...P(t, R - 0.5), 0.35), rgb('#6d5138'));
  }
  f.disc(u, q, 0.35, 1.3, '#3c2c1f');
}

export function talmassonsComune(city, M) {
  talmassons(city, M); flambro(city, M); flumignano(city, M); andrat(city, M);
  osservatorio(city, M); mulino(city, M);
}
