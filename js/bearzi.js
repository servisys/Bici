// L'Istituto Salesiano G. Bearzi di via Don Bosco: campanile, chiesa, edificio
// d'ingresso a U, corpo col portico (ci si passa), cortile e campi.
// Le piante vengono dai dati della mappa; altezze e colori da foto viste solo
// come riferimento.
import * as THREE from '../vendor/three.module.min.js';
import { Mesh, rgb, box, roof, oriented, lathe } from './geom.js';
import { carShape } from './carshape.js';

const W = rgb('#ffffff'), ROOF = rgb('#c4704c'), EAVE = rgb('#efe9da'), WHITEWALL = rgb('#ffffff'), COLUMN = rgb('#ded6c4'), OCHRE = rgb('#e0a850');
const METAL = rgb('#d8dadc'), POST = rgb('#6f757b'), GREEN = rgb('#2f7d4a'), COPPER = rgb('#6fa596'), DARK = rgb('#3a3f47'), LINE = rgb('#f4f4f0');
const ASPHALT = rgb('#a29d94'), GRASS = rgb('#6f9a45'), WOOD = rgb('#7a4a2b'), BLUE = rgb('#24558c'), ORANGE = rgb('#e8701c'), PINK = rgb('#e6c3a8');

const v = (x, z) => new THREE.Vector2(x, z);
const ringOf = pts => oriented(pts.flat(), false);

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
// una campata con la sua finestra: intonaco, persiane, davanzale
const facade = (wall, shutter) => canvasTexture(128, 128, g => {
  g.fillStyle = wall; g.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 500; k++) { g.fillStyle = `rgba(90,70,40,${(k % 7) / 140})`; g.fillRect((k * 37) % 128, (k * 71) % 128, 2, 2); }
  g.fillStyle = '#f3efe4'; g.fillRect(44, 30, 40, 68);
  g.fillStyle = '#44566a'; g.fillRect(49, 35, 30, 58);
  g.fillStyle = '#e9e6dc'; g.fillRect(62, 35, 4, 58); g.fillRect(49, 55, 30, 3);
  g.fillStyle = shutter; g.fillRect(29, 33, 14, 62); g.fillRect(85, 33, 14, 62);
  g.fillStyle = '#cfc8b8'; g.fillRect(40, 98, 48, 6);
});

export function bearzi(city, M, scene) {
  const own = {};
  const mat = (name, map) => { own[name] = [new Mesh(), new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide })]; return own[name][0]; };
  const cream = mat('cream', facade('#ece2c2', '#24503a'));
  const ochre = mat('ochre', facade('#f6b75a', '#c99a68'));
  // arancio chiaro anche quando è controsole
  own.ochre[1].emissiveMap = own.ochre[1].map;
  own.ochre[1].emissive.set('#8a8a8a');
  const pale = mat('pale', facade('#e8c98c', '#2f5c47'));
  const lab = mat('lab', canvasTexture(128, 128, g => {
    g.fillStyle = '#eceae6'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#4d6377'; g.fillRect(0, 44, 128, 46);
    g.fillStyle = '#d5d6d4'; for (let x = 0; x < 128; x += 32) g.fillRect(x, 44, 4, 46);
  }));
  const hexes = mat('hexes', canvasTexture(64, 128, g => {          // fascia di finestre esagonali
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 128);
    g.fillStyle = '#3d4b5c';
    g.beginPath(); for (let k = 0; k < 6; k++) g[k ? 'lineTo' : 'moveTo'](32 + 24 * Math.cos(k * Math.PI / 3), 64 + 46 * Math.sin(k * Math.PI / 3)); g.fill();
  }));

  const floor = (x, z) => city.height(x, z);
  // il bianco del Bearzi resta bianco anche sui lati in ombra
  const whiteMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#5a5852' });
  const white = new Mesh();
  own.white = [white, whiteMat];
  // asfalto grigio a grana, a misura di metro
  const asphalt = new Mesh();
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  own.asphalt = [asphalt, new THREE.MeshLambertMaterial({ vertexColors: true, map: canvasTexture(256, 256, g => {
    g.fillStyle = '#8c8e90'; g.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 9000; k++) {
      const c = 112 + Math.floor(rnd() * 64);
      g.fillStyle = `rgb(${c},${c},${c + 3})`;
      g.fillRect(rnd() * 256, rnd() * 256, 1.5 + rnd() * 1.5, 1.5 + rnd() * 1.5);
    }
  }) })];
  const wallSeg = (p, q) => {
    const seg = [p.x, p.y, q.x, q.y];
    Object.assign(seg, { open: [], solid: true, keep: true });
    city.walls.add(...seg, seg);
  };
  // muro visibile da fuori e da dentro, con una campata ogni "bay" metri
  const skin = (mesh, p, q, y0, y1, storey, bay = 3.2) => {
    const n = Math.max(1, Math.round(p.distanceTo(q) / bay));
    mesh.wall(p, q, y0, y1, W, 0, n, 0, storey ? Math.max(1, Math.round((y1 - y0) / storey)) : 1);
  };
  const plainWall = (p, q, y0, y1, color) => M.plain.wall(p, q, y0, y1, color);
  // corpo di fabbrica: muri, tetto in coppi (o piano) e urti
  const block = (pts, h, mesh, { flat, open = [], depth = 4.5, slope = 0.42, base = 0, noWalls } = {}) => {
    const r = ringOf(pts), y = Math.min(...r.map(p => floor(p.x, p.y))) - 0.3;
    r.forEach((p, i) => {
      const q = r[(i + 1) % r.length];
      if (noWalls?.(p, q)) return;
      skin(mesh, p, q, y + base, y + h, base ? 3.6 : 3.7);
      if (!open.includes(i)) wallSeg(p, q);
      M.plain.wall(p, q, y + h - 0.25, y + h, EAVE);
    });
    if (flat) roof(M.flat, M.plain, r, [], y + h, rgb(flat), { depth: 0, eave: 0 });
    else roof(M.tiles, M.plain, r, [], y + h, ROOF, { depth, slope, eave: 0.6 });
    return y;
  };
  const rect = (mesh, pts, y, color) => mesh.quad(...pts.map(([x, z]) => [x, y ?? floor(x, z) + 0.05, z]), color);
  // striscia piatta a terra da a a b
  const stripe = (a, b, width, color = LINE, lift = 0.1) => {
    const d = b.clone().sub(a), n = v(-d.y, d.x).setLength(width / 2), steps = Math.max(1, Math.ceil(d.length() / 8));
    for (let k = 0; k < steps; k++) {
      const p = a.clone().addScaledVector(d, k / steps), q = a.clone().addScaledVector(d, (k + 1) / steps);
      M.plain.quad(...[p.clone().add(n), q.clone().add(n), q.clone().sub(n), p.clone().sub(n)].map(s => [s.x, floor(s.x, s.y) + lift, s.y]), color);
    }
  };
  const circle = (c, r, from = 0, to = Math.PI * 2, lift = 0.1) => {
    for (let k = 0; k < 24; k++) {
      const a = from + (to - from) * k / 24, b = from + (to - from) * (k + 1) / 24;
      stripe(v(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r), v(c.x + Math.cos(b) * r, c.y + Math.sin(b) * r), 0.09, LINE, lift);
    }
  };
  const post = (p, y, h, color = POST, t = 0.12, solid = true) => {
    box(M.plain, p.x, y, p.y, t, h, t, color);
    if (solid) { wallSeg(v(p.x - 0.15, p.y), v(p.x + 0.15, p.y)); wallSeg(v(p.x, p.y - 0.15), v(p.x, p.y + 0.15)); }
  };
  // barra orizzontale tra due punti
  const bar = (a, b, y, t = 0.12, color = METAL) => {
    const d = b.clone().sub(a);
    box(M.plain, (a.x + b.x) / 2, y, (a.y + b.y) / 2, d.length(), t, t, color, Math.atan2(d.y, d.x));
  };

  // ---- campanile: fusto bianco, fascia scura di esagoni, cella aperta, croce
  {
    const c = v(1118, -1683.3), u = v(30, -20).normalize(), n = v(u.y, -u.x).multiplyScalar(-1);      // n: verso la strada
    const at = (a, d) => v(c.x + u.x * a + n.x * d, c.y + u.y * a + n.y * d), angle = Math.atan2(u.y, u.x), y = floor(c.x, c.y) - 0.3;
    box(white, c.x, y, c.y, 5, 24, 4.4, WHITEWALL, angle);
    const s = at(0, 2.25);
    box(M.plain, s.x, y + 3.5, s.y, 1.7, 20, 0.1, rgb('#b9b6ac'), angle);
    for (let k = 0; k < 11; k++) {
      const h = y + 4.6 + k * 1.75;
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3, b = (i + 1) * Math.PI / 3;
        const P = t => { const p = at(Math.cos(t) * 0.68, 2.33); return [p.x, h + Math.sin(t) * 0.68, p.y]; };
        const o = at(0, 2.33);
        M.plain.tri([o.x, h, o.y], P(a), P(b), DARK); M.plain.tri([o.x, h, o.y], P(b), P(a), DARK);
      }
    }
    box(M.plain, c.x, y + 24, c.y, 5.4, 0.35, 4.8, EAVE, angle);
    for (const a of [-2.2, -0.75, 0.75, 2.2]) for (const d of [-1.9, 1.9]) { const p = at(a, d); box(white, p.x, y + 24.3, p.y, 0.45, 3.6, 0.45, WHITEWALL, angle); }
    lathe(M.plain, c.x, c.y, y + 24.9, [[0.85, 0], [0.75, 0.5], [0.45, 1.3], [0.05, 1.5]], rgb('#6b5a3a'), 12);
    box(M.plain, c.x, y + 27.9, c.y, 5.6, 0.5, 5, EAVE, angle);
    lathe(M.plain, c.x, c.y, y + 28.4, [[3.2, 0], [0.05, 1.1]], rgb('#9a9c98'), 4, Math.PI / 4 - angle);
    box(M.plain, c.x, y + 29.3, c.y, 0.14, 1.9, 0.14, DARK, angle);
    box(M.plain, c.x, y + 30.4, c.y, 1, 0.14, 0.14, DARK, angle);
    for (let i = 0; i < 4; i++) wallSeg(...[[-2.5, -2.2], [2.5, -2.2], [2.5, 2.2], [-2.5, 2.2]].map(p => at(...p)).concat([at(-2.5, -2.2)]).slice(i, i + 2));
  }

  // ---- chiesa: navatella, fascia di finestre esagonali, due falde di coppi, tiburio
  {
    const o = v(1113, -1686), u = v(29, -20).normalize(), n = v(-u.y, u.x);        // lungo la strada; n: verso il cortile (indietro)
    const inward = v(-0.57, -0.82);
    const at = (a, d) => v(o.x + u.x * a + inward.x * d, o.y + u.y * a + inward.y * d), angle = Math.atan2(u.y, u.x);
    const y = Math.min(floor(o.x, o.y), floor(at(35, 0).x, at(35, 0).y)) - 0.3;
    const quad = (a0, a1, d0, d1) => ringOf([[at(a0, d0).x, at(a0, d0).y], [at(a1, d0).x, at(a1, d0).y], [at(a1, d1).x, at(a1, d1).y], [at(a0, d1).x, at(a0, d1).y]]);
    const low = quad(0, 27, 0, 17);
    low.forEach((p, i) => { const q = low[(i + 1) % 4]; white.wall(p, q, y, y + 4.6, WHITEWALL); wallSeg(p, q); });
    for (let a = 1.5; a < 26; a += 2.6) if (Math.abs(a - 17) > 2) { const p = at(a, -0.06); box(M.plain, p.x, y + 0.6, p.y, 0.45, 3.4, 0.06, rgb('#aeb4b8'), angle); }
    // il tetto basso sale fino alla parete alta
    for (const [d0, d1] of [[-0.6, 4], [17.6, 13]]) {
      const P = (a, d, h) => { const p = at(a, d); return [p.x, h, p.y]; };
      const q = [P(0, d0, y + 4.5), P(27, d0, y + 4.5), P(27, d1, y + 6.2), P(0, d1, y + 6.2)];
      M.tiles.quad(...q, ROOF, [0, 0, 11, 0, 11, 2, 0, 2]); M.tiles.quad(...q.slice().reverse(), ROOF, [0, 2, 11, 2, 11, 0, 0, 0]);
    }
    const nave = quad(0, 27, 4, 13);
    nave.forEach((p, i) => {
      const q = nave[(i + 1) % 4], long = p.distanceTo(q) > 15;
      white.wall(p, q, y + 4.6, y + 7, WHITEWALL);
      if (long) skin(hexes, p, q, y + 7, y + 8.6, 0, 1.7); else white.wall(p, q, y + 7, y + 8.6, WHITEWALL);
      white.wall(p, q, y + 8.6, y + 9.4, WHITEWALL);
    });
    roof(M.tiles, M.plain, nave, [], y + 9.4, ROOF, { depth: 4.4, slope: 0.45, eave: 0.7 });
    // portone ad arco
    const door = at(17, -0.1);
    box(M.plain, door.x, y, door.y, 2.4, 3.3, 0.08, WOOD, angle);
    for (let k = 0; k < 8; k++) {
      const P = t => { const p = at(17 + Math.cos(t) * 1.2, -0.15); return [p.x, y + 3.3 + Math.sin(t) * 0.8, p.y]; };
      const c = at(17, -0.15);
      M.plain.tri([c.x, y + 3.3, c.y], P(k * Math.PI / 8), P((k + 1) * Math.PI / 8), WOOD);
      M.plain.tri([c.x, y + 3.3, c.y], P((k + 1) * Math.PI / 8), P(k * Math.PI / 8), WOOD);
    }
    // tiburio con vetrate e tetto verde rame
    const tall = quad(27, 36, 2, 15);
    tall.forEach((p, i) => { const q = tall[(i + 1) % 4]; white.wall(p, q, y, y + 11.5, WHITEWALL); skin(lab, p, q, y + 11.5, y + 13.8, 0, 1.6); wallSeg(p, q); });
    roof(M.plain, M.plain, tall, [], y + 13.8, COPPER, { depth: 4, slope: 0.5, eave: 0.6 });
    const skirt = quad(27, 36.5, 0.5, 2);
    roof(M.tiles, M.plain, skirt, [], y + 7, ROOF, { depth: 0.6, slope: 0.8, eave: 0.4 });
    skirt.forEach((p, i) => white.wall(p, skirt[(i + 1) % 4], y, y + 7, WHITEWALL));
    const top = at(31.5, 8.5);
    box(M.plain, top.x, y + 15.6, top.y, 0.14, 1.8, 0.14, DARK); box(M.plain, top.x, y + 16.6, top.y, 0.9, 0.14, 0.14, DARK, angle);
  }

  // ---- edificio d'ingresso a U, con la terrazza bassa a vetrate tra le ali
  block([[1050, -1665], [1066.88, -1641.16], [1078.88, -1649.16], [1066, -1666.5], [1062, -1662.5]], 10.8, cream);
  block([[1086, -1680], [1095.88, -1665.16], [1104.88, -1671.16], [1090, -1692], [1080, -1690]], 10.8, cream);
  block([[1050, -1665], [1062, -1662.5], [1066, -1666.5], [1086, -1680], [1080, -1690]], 10.8, cream);
  block([[1067, -1666.5], [1078.9, -1649.15], [1095.9, -1665.15], [1085.5, -1679]], 4.6, lab, { flat: '#8f8d88' });     // terrazza a vetrate

  // ---- corpo principale: tre piani ocra, al piano terra il portico ad archi
  {
    const a = v(1059, -1770), b = v(1104, -1707), dir = b.clone().sub(a).normalize(), back = v(dir.y, -dir.x);   // verso l'edificio (nord-est)
    const at = (p, d) => p.clone().addScaledVector(back, d);
    const y = Math.min(floor(a.x, a.y), floor(b.x, b.y)) - 0.05, H = 12.8, P = 5.5, DEEP = 5.5;
    const A = at(a, 13), B = at(b, 13), ai = at(a, DEEP), bi = at(b, DEEP);
    skin(ochre, ai, bi, y + P, y + H, 3.6);
    skin(pale, B, A, y - 0.3, y + H, 3.7);
    skin(ochre, A, a, y - 0.3, y + H, 3.7);
    skin(ochre, b, B, y - 0.3, y + H, 3.7);
    roof(M.tiles, M.plain, ringOf([[ai.x, ai.y], [bi.x, bi.y], [B.x, B.y], [A.x, A.y]]), [], y + H, ROOF, { depth: 4.5, slope: 0.42, eave: 0.7 });
    wallSeg(ai, bi); wallSeg(B, A); wallSeg(A, ai); wallSeg(bi, B);
    // in ombra: tinte piatte e scure, senza luce
    const shade = new Mesh(), SHADE = rgb('#8a6a42'), DOOR = rgb('#2b241d'), GLAZE = rgb('#46525c'), CEIL = rgb('#6e5a3e'), FLOORC = rgb('#6f6a62');
    const quad = (pts, color) => { shade.quad(...pts, color); shade.quad(...pts.slice().reverse(), color); };
    const wallAt = (p, q, y0, y1, color) => quad([[p.x, y0, p.y], [q.x, y0, q.y], [q.x, y1, q.y], [p.x, y1, p.y]], color);
    const n = Math.round(a.distanceTo(b) / 4.6), bay = a.distanceTo(b) / n;
    wallAt(ai, bi, y, y + P - 0.4, SHADE);
    for (let k = 0; k < n; k++) {                        // portoni e vetrate sul fondo
      const p = at(a.clone().addScaledVector(dir, k * bay + bay * 0.28), DEEP - 0.04), q = p.clone().addScaledVector(dir, bay * 0.44);
      wallAt(p, q, y, y + 2.8, k % 3 ? GLAZE : DOOR);
      wallAt(p.clone().lerp(q, 0.48), p.clone().lerp(q, 0.52), y, y + 2.8, DOOR);
    }
    const slab = (lift, color, mesh) => { const q = [a, b, bi, ai].map(p => [p.x, y + lift, p.y]); mesh.quad(...q, color); mesh.quad(...q.slice().reverse(), color); };
    slab(P - 0.4, CEIL, shade); slab(P, rgb('#a59f94'), M.plain); slab(0.09, FLOORC, shade);
    // arcate a tutto sesto, con pilastri
    const R = bay / 2 - 0.32, spring = P - 0.55 - R, STUCCO = rgb('#f3d9a0');
    for (let k = 0; k < n; k++) {
      const s = a.clone().addScaledVector(dir, k * bay), point = d => s.clone().addScaledVector(dir, d);
      const piece = (d0, d1, h0, h1) => {
        const p = point(d0), q = point(d1);
        for (const front of [0, 0.45]) {
          const p2 = at(p, front), q2 = at(q, front);
          quad([[p2.x, y + h0, p2.y], [q2.x, y + h1, q2.y], [q2.x, y + P, q2.y], [p2.x, y + P, p2.y]], STUCCO);
        }
        quad([[p.x, y + h0, p.y], [q.x, y + h1, q.y], [at(q, 0.45).x, y + h1, at(q, 0.45).y], [at(p, 0.45).x, y + h0, at(p, 0.45).y]], SHADE);
      };
      const curve = d => spring + Math.sqrt(Math.max(0, R * R - (d - bay / 2) ** 2));
      piece(0, bay / 2 - R, spring, spring);
      for (let i = 0; i < 20; i++) {
        const d0 = bay / 2 - R * Math.cos(i * Math.PI / 20), d1 = bay / 2 - R * Math.cos((i + 1) * Math.PI / 20);
        piece(d0, d1, curve(d0), curve(d1));
      }
      piece(bay / 2 + R, bay, spring, spring);
    }
    plainWall(a, b, y + P - 0.18, y + P + 0.05, EAVE);
    for (let k = 0; k <= n; k++) {
      const p = a.clone().lerp(b, k / n), mid = at(p, 0.22);
      box(M.plain, mid.x, y, mid.y, 0.64, spring, 0.45, COLUMN, Math.atan2(dir.y, dir.x));
      box(M.plain, mid.x, y + spring - 0.12, mid.y, 0.78, 0.16, 0.6, EAVE, Math.atan2(dir.y, dir.x));
      wallSeg(v(mid.x - 0.3, mid.y), v(mid.x + 0.3, mid.y)); wallSeg(v(mid.x, mid.y - 0.3), v(mid.x, mid.y + 0.3));
      post(p, y + P, 1, DARK, 0.07, false);
      if (k % 2) {                                        // bandierine sulla ringhiera
        post(p, y + P, 2.3, POST, 0.05, false);
        box(M.plain, p.x + dir.x * 0.45, y + P + 1.7, p.y + dir.y * 0.45, 0.85, 0.55, 0.03, rgb(['#2f8f4e', '#c8302a', '#2457a5', '#f0c63a', '#f4f4f0'][(k >> 1) % 5]), Math.atan2(dir.y, dir.x));
      }
    }
    scene.add(shade.build(new THREE.MeshBasicMaterial({ vertexColors: true })));
    bar(a, b, y + P + 1, 0.09, DARK); bar(a, b, y + P + 0.55, 0.05, DARK);
    for (const p of [a, b]) bar(p, at(p, DEEP), y + P + 1, 0.09, DARK);
  }

  // ---- il resto del corpo verso nord, le ali dietro la chiesa e le casette
  block([[1059, -1770], [1069.6, -1777.5], [1031, -1827], [1012, -1808], [1013, -1771], [1044, -1780]], 11, pale);
  block([[1098, -1734], [1121, -1751], [1115, -1760], [1094, -1743]], 9.5, pale);
  block([[1121, -1751], [1114, -1745], [1133, -1721], [1140, -1727]], 7.5, cream);
  // l'edificio a est della strada, con la sua corte
  block([[1254, -1849], [1251, -1861], [1234, -1857], [1239, -1837], [1262, -1844], [1269, -1857], [1272, -1846]], 9.5, cream);
  block([[1239, -1837], [1262, -1844], [1264, -1839], [1227, -1829], [1230, -1818], [1269, -1829], [1274, -1811], [1286, -1815], [1293, -1819], [1287, -1844], [1274, -1841], [1269, -1857], [1272, -1846]], 7, pale, { depth: 3.5 });
  // laboratori bianchi, e la palazzina accanto
  for (const [pts, h] of [[[[1115, -1870], [1082, -1846], [1124, -1789], [1157, -1813]], 7], [[[1118, -1794], [1078, -1765], [1092, -1746], [1121, -1767], [1124, -1762], [1136, -1771]], 8]]) {
    block(pts, h, lab, { flat: '#d9dad7' });
  }
  // palazzetto dello sport: fianchi gialli e tetto curvo con i pannelli
  {
    const c = [v(1103, -1892), v(1081, -1921), v(1043, -1893), v(1065, -1864)];
    const y = Math.min(...c.map(p => floor(p.x, p.y))) - 0.3;
    c.forEach((p, i) => { const q = c[(i + 1) % 4]; plainWall(p, q, y, y + 3.5, rgb('#d9d5cc')); plainWall(p, q, y + 3.5, y + 7, OCHRE); wallSeg(p, q); });
    const N = 10, arc = t => 7 + Math.sin(t * Math.PI) * 3.2;
    for (let k = 0; k < N; k++) {
      const t0 = k / N, t1 = (k + 1) / N, a0 = c[0].clone().lerp(c[1], t0), a1 = c[0].clone().lerp(c[1], t1), b0 = c[3].clone().lerp(c[2], t0), b1 = c[3].clone().lerp(c[2], t1);
      const color = k > 1 && k < 8 ? BLUE : METAL;
      const quad = [[a0.x, y + arc(t0), a0.y], [a1.x, y + arc(t1), a1.y], [b1.x, y + arc(t1), b1.y], [b0.x, y + arc(t0), b0.y]];
      M.plain.quad(...quad, color); M.plain.quad(...quad.slice().reverse(), color);
      for (const [p0, p1] of [[a0, a1], [b1, b0]]) {
        const s = [[p0.x, y + 7, p0.y], [p1.x, y + 7, p1.y], [p1.x, y + arc(p1 === a1 || p1 === b0 ? t1 : t0), p1.y], [p0.x, y + arc(p0 === a0 || p0 === b1 ? t0 : t1), p0.y]];
        M.plain.quad(...s, OCHRE); M.plain.quad(...s.slice().reverse(), OCHRE);
      }
    }
  }

  // ---- palestra in fondo al cortile, con la fascia arancio e la scritta
  {
    const p = v(1029, -1749), q = v(1059, -1770), y = floor(1044, -1759.5) - 0.3;
    const r = [[1029, -1749], [1059, -1770], [1044, -1780], [1020, -1762]];
    ringOf(r).forEach((s, i, all) => { const e = all[(i + 1) % all.length]; plainWall(s, e, y, y + 4.2, rgb('#b9b4aa')); skin(lab, s, e, y + 4.2, y + 5.8, 0, 2); plainWall(s, e, y + 5.8, y + 9, ORANGE); wallSeg(s, e); });
    roof(M.flat, M.plain, ringOf(r), [], y + 9, rgb('#8f8d88'), { depth: 0, eave: 0 });
    const map = canvasTexture(1024, 96, (g, w, h) => {
      g.fillStyle = '#e8701c'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff'; g.font = 'italic 56px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('"…io con voi mi trovo bene…"', w / 2 + 40, h / 2);
      g.beginPath(); g.arc(70, 34, 17, 0, 7); g.fill(); g.fillRect(52, 52, 36, 30);
    });
    const len = p.distanceTo(q), sign = new THREE.Mesh(new THREE.PlaneGeometry(len - 3, 2.9), new THREE.MeshBasicMaterial({ map }));
    const n = v(-(q.y - p.y), q.x - p.x).divideScalar(len);           // verso il cortile
    if (n.y < 0) n.negate();
    sign.position.set((p.x + q.x) / 2 + n.x * 0.12, y + 7.4, (p.y + q.y) / 2 + n.y * 0.12);
    sign.rotation.y = Math.atan2(n.x, n.y);
    scene.add(sign);
  }

  // ---- pensilina a pilastri tra il corpo principale e l'ingresso
  {
    const a = v(1104, -1707), b = v(1081, -1690.5), dir = b.clone().sub(a).normalize(), side = v(-dir.y, dir.x);   // side: verso la chiesa
    if (side.y < 0) side.negate();
    const y = floor(1092, -1699);
    const c = [a, b, b.clone().addScaledVector(side, 3.6), a.clone().addScaledVector(side, 3.6)];
    for (const h of [3.5, 3.85]) { const q = c.map(p => [p.x, y + h, p.y]); M.plain.quad(...q, EAVE); M.plain.quad(...q.slice().reverse(), EAVE); }
    c.forEach((p, i) => plainWall(p, c[(i + 1) % 4], y + 3.5, y + 3.85, EAVE));
    for (let t = 0; t <= 1.001; t += 0.2) for (const d of [0.2, 3.4]) post(a.clone().lerp(b, t).addScaledVector(side, d), y, 3.5, COLUMN, 0.4);
  }

  // ---- cancello tra l'ingresso e il campanile, con l'insegna e le bandiere
  {
    const a = v(1105.5, -1672), b = v(1115, -1680.5), y = floor(a.x, a.y);
    for (const t of [0, 0.3, 0.7, 1]) post(a.clone().lerp(b, t), y, 2.6, COLUMN, 0.4, t === 0 || t === 1);
    for (const [t0, t1] of [[0, 0.3], [0.7, 1]]) {
      const p = a.clone().lerp(b, t0), q = a.clone().lerp(b, t1);
      for (let k = 0; k <= 10; k++) post(p.clone().lerp(q, k / 10), y, 2, DARK, 0.05, false);
      bar(p, q, y + 1.9, 0.08, DARK); wallSeg(p, q);
    }
    for (let k = 0; k < 4; k++) {
      const p = a.clone().lerp(b, 0.1 + k * 0.07).add(v(-2.5, -3));
      post(p, y, 8, METAL, 0.09);
      box(M.plain, p.x + 0.55, y + 6.6, p.y - 0.4, 1.2, 0.75, 0.03, rgb(['#2f8f4e', '#2457a5', '#f4f4f0', '#f0c63a'][k]), Math.atan2(-0.4, 0.55));
    }
    const map = canvasTexture(512, 112, (g, w, h) => {
      g.fillStyle = '#1f7a43'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff'; g.textAlign = 'center';
      g.font = 'bold 30px Arial, sans-serif'; g.fillText('ISTITUTO SALESIANO', w / 2, 42);
      g.font = 'bold 52px Arial, sans-serif'; g.fillText('G. BEARZI', w / 2, 94);
    });
    const n = v(0.66, 0.75), mid = a.clone().lerp(b, 0.5), d = b.clone().sub(a);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.3), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
    sign.position.set(mid.x, y + 3.5, mid.y);
    sign.rotation.y = -Math.atan2(d.y, d.x);
    scene.add(sign);
    for (const t of [0.3, 0.7]) post(a.clone().lerp(b, t), y + 2.6, 1.6, GREEN, 0.18, false);
  }

  // ---- cortile: asfalto, righe, canestri, porte e rete da pallavolo
  {
    const o = v(1062.5, -1688), u = v(-42, -60).normalize(), s = v(-u.y, u.x);     // u: verso la palestra, s: verso il portico
    if (s.x < 0) s.negate();
    const at = (a, b) => v(o.x + u.x * a + s.x * b, o.y + u.y * a + s.y * b);
    for (let a = -3; a < 68; a += 8) for (let b = -12; b < 43; b += 8) {
      const q = [[a, b], [Math.min(a + 8, 68), b], [Math.min(a + 8, 68), Math.min(b + 8, 43)], [a, Math.min(b + 8, 43)]].map(p => at(...p));
      // non entrare nel corpo col portico
      const P = q.map(p => { const over = Math.max(0, (p.x - 1059) * 0.814 - (p.y + 1770) * 0.581); return v(p.x - 0.814 * over, p.y + 0.581 * over); });
      asphalt.quad(...P.slice().reverse().map(p => [p.x, floor(p.x, p.y) + 0.06, p.y]), W, P.slice().reverse().flatMap(p => [p.x / 4, p.y / 4]));
    }
    const box4 = (a0, a1, b0, b1) => [[a0, b0, a1, b0], [a1, b0, a1, b1], [a1, b1, a0, b1], [a0, b1, a0, b0]].forEach(([p, q, r, t]) => stripe(at(p, q), at(r, t), 0.1));
    const goal = (a, b) => {
      const p = at(a, b - 2.5), q = at(a, b + 2.5), y = floor(p.x, p.y);
      post(p, y, 2.3, METAL); post(q, y, 2.3, METAL); bar(p, q, y + 2.3);
    };
    const hoop = (a, b, toward) => {
      const p = at(a, b), y = floor(p.x, p.y), f = at(a + toward * 1.4, b);
      post(p, y, 3, POST, 0.25);
      bar(p, f, y + 3.1, 0.18, POST);
      box(M.plain, f.x, y + 2.9, f.y, 1.8, 1.15, 0.07, LINE, Math.atan2(s.y, s.x));
      const rim = at(a + toward * 1.8, b);
      lathe(M.plain, rim.x, rim.y, y + 3.05, [[0.28, 0], [0.28, 0.06]], ORANGE, 12);
    };
    for (const [a0, b0] of [[4, 6], [36, 6]]) {          // due campi da calcetto e basket
      box4(a0, a0 + 28, b0, b0 + 16);
      stripe(at(a0 + 14, b0), at(a0 + 14, b0 + 16), 0.1);
      const c = at(a0 + 14, b0 + 8);
      circle(c, 1.8);
      for (const [a, dir] of [[a0, 1], [a0 + 28, -1]]) {
        const e = at(a + dir * 1.6, b0 + 8), turn = Math.atan2(u.y * dir, u.x * dir);
        circle(e, 6, turn - Math.PI / 2, turn + Math.PI / 2);
        goal(a, b0 + 8);
        hoop(a - dir * 1.2, b0 + 8, dir);
      }
    }
  }

  // ---- campi da calcio e campetti: righe, porte e torri faro
  for (const [pts, lights] of [[[[1210, -1722], [1303, -1760], [1284, -1807], [1190, -1769]], 1], [[[1090, -1921], [1154, -1832], [1210, -1873], [1146, -1962]], 1], [[[1314, -1762], [1390, -1793], [1375, -1829], [1299, -1799]], 1], [[[1005, -1914], [1043, -1915], [1040, -1982], [1002, -1981]], 0], [[[1076, -1775], [1092, -1786], [1074, -1811], [1058, -1799]], 0], [[[1083, -1827], [1070, -1844], [1040, -1822], [1053, -1805]], 0], [[[1070, -1845], [1057, -1861], [1028, -1839], [1040, -1823]], 0]]) {
    const c = pts.map(p => v(...p)), mid = c.reduce((m, p) => m.add(p), v(0, 0)).multiplyScalar(0.25);
    const inner = c.map(p => p.clone().lerp(mid, 0.05));                   // le righe sono nell'ortofoto
    const long = inner[0].distanceTo(inner[1]) > inner[1].distanceTo(inner[2]) ? 0 : 1;
    const q = k => inner[(long + k) % 4];
    for (const [a, b] of [[q(3), q(0)], [q(1), q(2)]]) {
      const m = a.clone().lerp(b, 0.5), w = b.clone().sub(a).setLength(Math.min(7.3, a.distanceTo(b) * 0.3) / 2);
      const p = m.clone().sub(w), r = m.clone().add(w), y = floor(m.x, m.y);
      post(p, y, 2.4, LINE); post(r, y, 2.4, LINE); bar(p, r, y + 2.4, 0.12, LINE);
    }
    if (lights) c.forEach(p => {
      const s = p.clone().lerp(mid, -0.05), y = floor(s.x, s.y);
      post(s, y, 16, POST, 0.3);
      box(M.plain, s.x, y + 16, s.y, 1.8, 0.8, 0.5, METAL, Math.atan2(mid.y - s.y, mid.x - s.x) + Math.PI / 2);
    });
  }

  // ---- i grandi alberi del giardino e del cortile a nord
  const leaf = ['#4f7a32', '#5e8a3a', '#416b2e'].map(rgb);
  [[1018, -1697], [1024, -1686], [1031, -1678], [1022, -1672], [1036, -1668], [1045, -1662], [1030, -1660], [1040, -1692], [1014, -1680], [1068, -1815], [1073, -1812], [1070, -1808]].forEach(([x, z], i) => {
    const y = floor(x, z), c = leaf[i % 3], h = 7 + (i % 4);
    post(v(x, z), y, h * 0.5, WOOD, 0.45);
    lathe(M.plain, x, z, y + h * 0.35, [[0.3, 0], [h * 0.34, h * 0.18], [h * 0.38, h * 0.4], [h * 0.24, h * 0.62], [0.1, h * 0.75]], c, 9, i);
  });

  // ---- auto nel parcheggio davanti all'ingresso
  const colors = ['#e8e9ea', '#1d2127', '#9aa0a6', '#7b1f24', '#214a78'].map(rgb);
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const cars = colors.map(color => { const mesh = new Mesh(); carShape(mesh, color); return mesh.build(paint).geometry; });
  const spots = [];
  for (const [a, b, n] of [[v(1094, -1644.5), v(1115, -1656), 9], [v(1128.5, -1654), v(1123.5, -1633), 7], [v(1096, -1628.5), v(1112, -1637), 6]]) {
    const d = b.clone().sub(a), angle = Math.atan2(-d.y, d.x);             // muso perpendicolare alla fila
    for (let k = 0; k < n; k++) {
      const p = a.clone().addScaledVector(d, k / (n - 1));
      if (!city.onRoad(p.x, p.y) && (k * 5 + n) % 7) spots.push([p.x, p.y, angle, (k * 3 + n) % 5]);
    }
  }
  for (const [x, z, angle, k] of spots) {
    const mesh = new THREE.Mesh(cars[k], paint);
    mesh.position.set(x, floor(x, z), z);
    mesh.rotation.y = angle;
    mesh.castShadow = true;
    scene.add(mesh);
    wallSeg(v(x - Math.sin(angle) * 1.8, z - Math.cos(angle) * 1.8), v(x + Math.sin(angle) * 1.8, z + Math.cos(angle) * 1.8));
  }

  for (const [mesh, material] of Object.values(own)) if (!mesh.empty) {
    const built = mesh.build(material);
    scene.add(built);
  }
}
