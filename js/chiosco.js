// Il chiosco di street food in Piazza I Maggio, tra lo Stellini e le Grazie:
// padiglione ottagonale verde, due gazebo, tavoli sulle botti e il cartello.
// Posizione stimata dalle foto.
import * as THREE from '../vendor/three.module.min.js';
import { Mesh, box, lathe, rgb } from './geom.js';

const VERDE = rgb('#1f3d2c'), ORO = rgb('#c9a24a'), TETTO = rgb('#3a403e'), PANNA = rgb('#e9e1cc');
const NERO = rgb('#1c1c1e'), LEGNO = rgb('#7a4f2e'), GHIAIA = rgb('#b9b0a0');
const CENTRO = [212, -374], ANGOLO = Math.atan2(15, -20);    // fronte verso il prato

export function addChiosco(city, scene) {
  const plain = new Mesh(), teli = new Mesh();
  const c = Math.cos(ANGOLO), s = Math.sin(ANGOLO);
  const xz = (u, v) => [CENTRO[0] + u * c - v * s, CENTRO[1] + u * s + v * c];
  const at = (u, v, h) => { const [x, z] = xz(u, v); return [x, city.height(...CENTRO) + h, z]; };
  const y = city.height(...CENTRO);
  const solid = (u, v, r) => {
    const pts = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([a, b]) => xz(u + a, v + b));
    pts.forEach((p, i) => {
      const seg = [...p, ...pts[(i + 1) % 4]];
      city.walls.add(...seg, seg);
    });
  };
  const picture = (file, corners, uv = [0, 0, 1, 0, 1, 1, 0, 1]) => {
    const m = new Mesh();
    m.quad(...corners, rgb('#ffffff'), uv);
    new THREE.TextureLoader().load(file, map => {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      scene.add(m.build(new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide })));
    });
  };

  // ghiaia sotto tutto
  for (let u = -5; u < 11; u += 2)
    for (let v = -5; v < 6; v += 2) plain.quad(at(u, v, 0.07), at(u + 2, v, 0.07), at(u + 2, v + 2, 0.07), at(u, v + 2, 0.07), GHIAIA);

  // foglie secche sulla ghiaia
  let seed = 5;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 900; k++) {
    const u = -5 + rnd() * 16, v = -5 + rnd() * 12, a = rnd() * 6.3, r = 0.07 + rnd() * 0.07;
    plain.tri(at(u + Math.cos(a) * r, v + Math.sin(a) * r, 0.09), at(u + Math.cos(a + 2.3) * r, v + Math.sin(a + 2.3) * r, 0.09),
      at(u + Math.cos(a + 4) * r, v + Math.sin(a + 4) * r, 0.09), rgb(['#8a5a2b', '#a9763a', '#6e4a2a'][k % 3]));
  }

  // chiosco: pareti verdi, colonnine verdi e oro, mantovana, tetto e lanternino
  const R = 2.7, corner = (k, r, h) => at(Math.cos((k + 0.5) * Math.PI / 4) * r, Math.sin((k + 0.5) * Math.PI / 4) * r, h);
  for (let k = 0; k < 8; k++) {
    plain.quad(corner(k, R - 0.2, 0), corner(k + 1, R - 0.2, 0), corner(k + 1, R - 0.2, 1.1), corner(k, R - 0.2, 1.1), VERDE);
    plain.quad(corner(k, R - 0.6, 1.1), corner(k + 1, R - 0.6, 1.1), corner(k + 1, R - 0.6, 2.7), corner(k, R - 0.6, 2.7), rgb('#14251c'));
    plain.quad(corner(k, R - 0.2, 1.1), corner(k + 1, R - 0.2, 1.1), corner(k + 1, R, 1.18), corner(k, R, 1.18), ORO);
    const [x, , z] = corner(k, R - 0.1, 0);
    lathe(plain, x, z, y, [[0.1, 0], [0.07, 1.2], [0.07, 2.5], [0.01, 2.6]], VERDE, 8);
    lathe(plain, x, z, y + 2.2, [[0.08, 0], [0.13, 0.15], [0.08, 0.3]], ORO, 8);
    picture('assets/chiosco/mantovana.jpg', [corner(k, R + 0.25, 2.3), corner(k + 1, R + 0.25, 2.3), corner(k + 1, R + 0.25, 2.9), corner(k, R + 0.25, 2.9)],
      [0.43, 0, 0.14, 0, 0.14, 1, 0.43, 1]);
    plain.quad(corner(k, R + 0.35, 2.9), corner(k + 1, R + 0.35, 2.9), corner(k + 1, 0.8, 3.9), corner(k, 0.8, 3.9), TETTO);
    plain.quad(corner(k, 0.7, 3.9), corner(k + 1, 0.7, 3.9), corner(k + 1, 0.7, 4.3), corner(k, 0.7, 4.3), VERDE);
    plain.quad(corner(k, 0.95, 4.3), corner(k + 1, 0.95, 4.3), corner(k + 1, 0.05, 4.9), corner(k, 0.05, 4.9), TETTO);
  }
  lathe(plain, ...xz(0, 0), y + 4.85, [[0.04, 0], [0.03, 1], [0.01, 1.05]], NERO, 6);
  box(plain, ...[xz(0, 0)[0], y + 5.5, xz(0, 0)[1]], 0.7, 0.18, 0.03, ORO, ANGOLO);   // banderuola
  solid(0, 0, 2.6);

  // due gazebo panna con i teli trasparenti
  for (const u of [5, 8.4]) {
    const P = [[u - 1.65, -3.8], [u + 1.65, -3.8], [u + 1.65, -0.5], [u - 1.65, -0.5]];
    const tip = at(u, -2.15, 3.5);
    P.forEach((a, i) => {
      const b = P[(i + 1) % 4];
      plain.tri(at(...a, 2.5), at(...b, 2.5), tip, PANNA);
      plain.quad(at(...a, 2.25), at(...b, 2.25), at(...b, 2.5), at(...a, 2.5), PANNA);
      teli.quad(at(...a, 0.05), at(...b, 0.05), at(...b, 2.25), at(...a, 2.25), rgb('#dfe8ec'));
      const [x, z] = xz(...a);
      box(plain, x, y, z, 0.07, 2.5, 0.07, PANNA, ANGOLO);
    });
  }
  solid(5, -2.15, 1.65);
  solid(8.4, -2.15, 1.65);

  // tavoli alti sulle botti, con gli sgabelli neri
  for (const [u, v] of [[0.5, 4.2], [3.4, 3], [6.2, 2.6], [9, 2.8]]) {
    const [x, z] = xz(u, v);
    lathe(plain, x, z, y, [[0.01, 0], [0.3, 0], [0.4, 0.5], [0.3, 1], [0.01, 1]], LEGNO, 12);
    box(plain, x, y + 1, z, 1.2, 0.06, 0.75, LEGNO, ANGOLO);
    for (const [du, dv] of [[-0.45, -0.75], [0.45, -0.75], [-0.45, 0.75], [0.45, 0.75]]) {
      const [sx, sz] = xz(u + du, v + dv);
      for (const [a, b] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) box(plain, sx + a, y, sz + b, 0.035, 0.75, 0.035, NERO, ANGOLO);
      box(plain, sx, y + 0.72, sz, 0.4, 0.07, 0.4, NERO, ANGOLO);
      const [bx, bz] = xz(u + du, v + dv * 1.25);
      box(plain, bx, y + 0.79, bz, 0.36, 0.35, 0.05, NERO, ANGOLO);
    }
    solid(u, v, 0.6);
  }

  // cartello "love FOOD street"
  for (const u of [-0.5, 0.5]) box(plain, ...[xz(2.3 + u, 1.2)[0], y, xz(2.3 + u, 1.2)[1]], 0.05, 1.9, 0.05, NERO, ANGOLO);
  picture('assets/chiosco/insegna-love-food-street.jpg', [at(1.75, 1.24, 0.6), at(2.85, 1.24, 0.6), at(2.85, 1.24, 1.9), at(1.75, 1.24, 1.9)]);

  scene.add(plain.build(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  const veil = teli.build(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.45, depthWrite: false }));
  veil.castShadow = false;
  scene.add(veil);
}
