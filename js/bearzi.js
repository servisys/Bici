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
const facade = (wall, shutter, blind) => canvasTexture(128, 128, g => {
  g.fillStyle = wall; g.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 500; k++) { g.fillStyle = `rgba(90,70,40,${(k % 7) / 160})`; g.fillRect((k * 37) % 128, (k * 71) % 128, 2, 2); }
  g.fillStyle = blind ? '#b9b8b2' : '#f3efe4'; g.fillRect(44, 30, 40, 68);
  g.fillStyle = '#4a5866'; g.fillRect(49, 35, 30, 58);
  g.fillStyle = '#ddd9cc'; g.fillRect(62, 35, 4, 58);
  if (blind) {                                   // tapparella mezza giù
    g.fillStyle = blind; g.fillRect(49, 35, 30, 27);
    g.fillStyle = 'rgba(0,0,0,0.14)'; for (let y = 39; y < 62; y += 5) g.fillRect(49, y, 30, 1);
  } else g.fillRect(49, 55, 30, 3);
  if (shutter) { g.fillStyle = shutter; g.fillRect(29, 33, 14, 62); g.fillRect(85, 33, 14, 62); }
  g.fillStyle = '#c3bfb4'; g.fillRect(40, 98, 48, 6);
});

export function bearzi(city, M, scene) {
  const own = {};
  const mat = (name, map) => { own[name] = [new Mesh(), new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide })]; return own[name][0]; };
  const cream = mat('cream', facade('#eee0b2', '#2b302b'));
  const peach = mat('peach', facade('#efd4a6', null, '#e6e2d6'));
  const pale = mat('pale', facade('#e9d6a6', '#343a33'));
  // l'intonaco chiaro resta chiaro anche controsole
  for (const k of ['cream', 'peach']) { own[k][1].emissiveMap = own[k][1].map; own[k][1].emissive.set(k === 'peach' ? '#706a5c' : '#3c3a34'); }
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
  own.asphalt = [asphalt, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#26262a', map: canvasTexture(256, 256, g => {
    g.fillStyle = '#bcbcba'; g.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 9000; k++) {
      const c = 160 + Math.floor(rnd() * 56);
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
  const stripe = (a, b, width = 0.1, color = LINE, lift = 0.1) => {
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
        M.plain.tri([o.x, h, o.y], P(a), P(b), DARK);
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
  block([[1050, -1665], [1066.88, -1641.16], [1078.88, -1649.16], [1066, -1666.5], [1062, -1662.5]], 11.4, cream);
  block([[1086, -1680], [1095.88, -1665.16], [1104.88, -1671.16], [1090, -1692], [1080, -1690]], 11.4, cream);
  block([[1050, -1665], [1062, -1662.5], [1066, -1666.5], [1086, -1680], [1080, -1690]], 11.4, cream);
  // verso il cortile: zoccolo grigio, porte marroni e il finestrone delle scale
  {
    const a = v(1050, -1665), b = v(1080, -1690), d = b.clone().sub(a).normalize(), out = v(d.y, -d.x);
    if (out.y > 0) out.negate();
    const y = floor(1065, -1678), angle = Math.atan2(d.y, d.x), len = a.distanceTo(b);
    const at = (t, o = 0.07) => a.clone().addScaledVector(d, t).addScaledVector(out, o);
    const panel = (t, y0, w, h, color, o) => { const p = at(t, o); box(M.plain, p.x, y + y0, p.y, w, h, 0.07, color, angle); };
    panel(len / 2, -0.3, len, 1.15, rgb('#a7a6a0'), 0.04);
    for (const t of [7, 17, 27]) { panel(t, 0, 1.4, 2.6, rgb('#d9d4c4')); panel(t, 0, 1.1, 2.4, WOOD, 0.11); }
    panel(len - 3.5, 6.2, 2.6, 4, rgb('#d9d4c4')); panel(len - 3.5, 6.35, 2.3, 3.7, rgb('#566470'), 0.11);
    for (const t of [-0.75, 0, 0.75]) panel(len - 3.5 + t, 6.35, 0.08, 3.7, rgb('#d9d4c4'), 0.16);
  }
  block([[1067, -1666.5], [1078.9, -1649.15], [1095.9, -1665.15], [1085.5, -1679]], 4.6, lab, { flat: '#8f8d88' });     // terrazza a vetrate

  // ---- corpo principale: intonaco crema-pesca, al piano terra il portico ad archi
  {
    const a = v(1059, -1770), b = v(1104, -1707), dir = b.clone().sub(a).normalize(), back = v(dir.y, -dir.x);   // verso l'edificio (nord-est)
    const at = (p, d) => p.clone().addScaledVector(back, d);
    const y = Math.min(floor(a.x, a.y), floor(b.x, b.y)) - 0.05, H = 12.8, P = 5.5, DEEP = 5.5;
    const A = at(a, 13), B = at(b, 13), ai = at(a, DEEP), bi = at(b, DEEP);
    skin(peach, ai, bi, y + P, y + H, 3.65);
    skin(pale, B, A, y - 0.3, y + H, 3.7);
    skin(peach, A, a, y - 0.3, y + H, 3.7);
    skin(peach, b, B, y - 0.3, y + H, 3.7);
    roof(M.tiles, M.plain, ringOf([[ai.x, ai.y], [bi.x, bi.y], [B.x, B.y], [A.x, A.y]]), [], y + H, ROOF, { depth: 4.5, slope: 0.42, eave: 0.7 });
    wallSeg(ai, bi); wallSeg(B, A); wallSeg(A, ai); wallSeg(bi, B);
    // sotto il portico si è in ombra: tinte piatte, senza luce
    const shade = new Mesh(), WALL = rgb('#cfb487'), DADO = rgb('#8f8d88'), BRICK = rgb('#8d4a35'), PAPER = rgb('#d9d6cc'), DOOR = rgb('#2b241d');
    const GLAZE = rgb('#4a565f'), FRAME = rgb('#a9a69c'), CEIL = rgb('#c2a87c'), COTTO = rgb('#a9714f'), STUCCO = rgb('#efe0ba'), REVEAL = rgb('#c9b58e');
    const quad = (pts, color) => { shade.quad(...pts, color); shade.quad(...pts.slice().reverse(), color); };
    const wallAt = (p, q, y0, y1, color) => quad([[p.x, y0, p.y], [q.x, y0, q.y], [q.x, y1, q.y], [p.x, y1, p.y]], color);
    const len = a.distanceTo(b), n = Math.round(len / 4.6), bay = len / n, angle = Math.atan2(dir.y, dir.x);
    wallAt(ai, bi, y, y + 1.3, DADO);
    wallAt(ai, bi, y + 1.3, y + P - 0.4, WALL);
    const fondo = (d, w, y0, h, color, lift) => {
      const p = at(a.clone().addScaledVector(dir, d - w / 2), DEEP - lift), q = p.clone().addScaledVector(dir, w);
      wallAt(p, q, y + y0, y + y0 + h, color);
    };
    for (let k = 0; k < n; k++) {                        // fascia mattone con le bacheche, porte e finestre
      const s = k * bay;
      fondo(s + bay * 0.5, bay, 1.3, 1.1, BRICK, 0.03);
      if (k % 3 === 1) {
        fondo(s + bay * 0.5, 1.7, 0, 3.2, FRAME, 0.05); fondo(s + bay * 0.5, 1.4, 0, 3.05, DOOR, 0.07);
        for (const t of [-0.35, 0.35]) fondo(s + bay * 0.5 + t, 0.5, 0.9, 1.9, GLAZE, 0.09);
      } else {
        fondo(s + bay * 0.34, 1.25, 1.2, 1.9, FRAME, 0.05); fondo(s + bay * 0.34, 1.05, 1.3, 1.7, GLAZE, 0.07);
        fondo(s + bay * 0.34, 0.06, 1.3, 1.7, FRAME, 0.09);
        for (const t of [0.66, 0.78]) fondo(s + bay * t, 0.42, 1.45, 0.75 + (k % 2) * 0.1, PAPER, 0.07);
      }
    }
    const slab = (lift, color, mesh) => { const q = [a, b, bi, ai].map(p => [p.x, y + lift, p.y]); mesh.quad(...q, color); };
    slab(P - 0.4, CEIL, shade); slab(P, rgb('#b6b2a8'), M.plain); slab(0.09, COTTO, shade);
    // arcate a tutto sesto su pilastri quadrati di pietra grigia
    const R = bay / 2 - 0.36, spring = P - 0.55 - R;
    for (let k = 0; k < n; k++) {
      const s = a.clone().addScaledVector(dir, k * bay), point = d => s.clone().addScaledVector(dir, d);
      const piece = (d0, d1, h0, h1) => {
        const p = point(d0), q = point(d1);
        for (const front of [0, 0.5]) {
          const p2 = at(p, front), q2 = at(q, front);
          quad([[p2.x, y + h0, p2.y], [q2.x, y + h1, q2.y], [q2.x, y + P, q2.y], [p2.x, y + P, p2.y]], STUCCO);
        }
        quad([[p.x, y + h0, p.y], [q.x, y + h1, q.y], [at(q, 0.5).x, y + h1, at(q, 0.5).y], [at(p, 0.5).x, y + h0, at(p, 0.5).y]], REVEAL);
      };
      const curve = d => spring + Math.sqrt(Math.max(0, R * R - (d - bay / 2) ** 2));
      piece(0, bay / 2 - R, spring, spring);
      for (let i = 0; i < 20; i++) {
        const d0 = bay / 2 - R * Math.cos(i * Math.PI / 20), d1 = bay / 2 - R * Math.cos((i + 1) * Math.PI / 20);
        piece(d0, d1, curve(d0), curve(d1));
      }
      piece(bay / 2 + R, bay, spring, spring);
    }
    plainWall(a, b, y + P - 0.18, y + P + 0.05, rgb('#d8d4c6'));
    for (let k = 0; k <= n; k++) {
      const p = a.clone().lerp(b, k / n), mid = at(p, 0.25);
      box(M.plain, mid.x, y, mid.y, 0.72, spring, 0.52, rgb('#b1b0ac'), angle);
      box(M.plain, mid.x, y + spring - 0.1, mid.y, 0.8, 0.12, 0.6, rgb('#c6c5c0'), angle);
      wallSeg(v(mid.x - 0.3, mid.y), v(mid.x + 0.3, mid.y)); wallSeg(v(mid.x, mid.y - 0.3), v(mid.x, mid.y + 0.3));
    }
    scene.add(shade.build(new THREE.MeshBasicMaterial({ vertexColors: true })));
    // gronda scura in legno e pluviali
    bar(at(a, DEEP - 0.35), at(b, DEEP - 0.35), y + H - 0.22, 0.24, rgb('#5a3d28'));
    for (let k = 1; k < n; k += 3) {
      const low = at(a.clone().lerp(b, k / n), -0.08), up = at(a.clone().lerp(b, k / n), DEEP - 0.1);
      box(M.plain, low.x, y, low.y, 0.13, P - 0.2, 0.13, DARK, angle);
      box(M.plain, up.x, y + P, up.y, 0.13, H - P - 0.2, 0.13, DARK, angle);
    }
    // ringhiera grigia leggera della terrazza, vasi e bandiere
    const rail = rgb('#b9bdc0');
    for (const h of [1.05, 0.2]) bar(a, b, y + P + h, 0.06, rail);
    for (let d = 0; d <= len; d += 0.32) { const p = a.clone().addScaledVector(dir, d); box(M.plain, p.x, y + P, p.y, 0.035, 1.05, 0.035, rail, angle); }
    for (const p of [a, b]) bar(p, at(p, DEEP), y + P + 1.05, 0.06, rail);
    for (let d = 9; d < len; d += 6.3) {
      const p = at(a.clone().addScaledVector(dir, d), 0.45);
      box(M.plain, p.x, y + P, p.y, 0.55, 0.45, 0.45, rgb('#cfc9b8'), angle);
      lathe(M.plain, p.x, p.y, y + P + 0.45, [[0.12, 0], [0.45, 0.35], [0.38, 0.8], [0.05, 1.15]], rgb('#5d7d3c'), 7, d);
    }
    const flag = (d, colors, upright) => {
      const p = a.clone().addScaledVector(dir, d), q = at(p, -0.55);
      post(p, y + P + 0.6, 2, POST, 0.05, false);
      colors.forEach((c, i) => {
        const o = upright ? q.clone().addScaledVector(dir, i * 0.33) : q;
        box(M.plain, o.x, y + P + 1.55 + (upright ? 0 : i * 0.25), o.y, upright ? 0.33 : 1, upright ? 0.8 : 0.8 / colors.length, 0.03, rgb(c), angle);
      });
    };
    const IT = ['#2f8f4e', '#f4f4f0', '#c8302a'];
    flag(len * 0.06, IT, true); flag(len * 0.24, ['#57a83f', '#57a83f'], false); flag(len * 0.6, ['#57a83f', '#57a83f'], false);
    flag(len * 0.74, ['#1f3f9a', '#1f3f9a'], false); flag(len * 0.78, IT, true); flag(len * 0.84, ['#2c7fc4', '#f0c63a'], false);
  }

  // ---- il resto del corpo verso nord, le ali dietro la chiesa e le casette
  block([[1059, -1770], [1069.6, -1777.5], [1031, -1827], [1020.3, -1819.4]], 11, pale);
  block([[1015, -1789], [1030.5, -1800], [1036, -1790], [1021, -1780.5]], 4.5, pale, { depth: 3, slope: 0.35 });
  block([[1013, -1771.5], [1039.7, -1790], [1044, -1780.5], [1017.5, -1763.5]], 4.5, pale, { depth: 3, slope: 0.35 });
  // il raccordo tra laboratori e palazzetto, e il passaggio basso dietro il portico
  const flatRoof = (pts, h, wall, top) => {
    const r = ringOf(pts), y = Math.min(...r.map(p => floor(p.x, p.y))) - 0.3;
    r.forEach((p, i) => { const q = r[(i + 1) % r.length]; plainWall(p, q, y, y + h, rgb(wall)); wallSeg(p, q); });
    roof(white, white, r, [], y + h, rgb(top), { depth: 0, eave: 0 });
  };
  flatRoof([[1065, -1858], [1080.5, -1868], [1090.5, -1856], [1074, -1844]], 5, '#d6d6d0', '#e4e4e0');
  flatRoof([[1110, -1714], [1121, -1723], [1126, -1718], [1114, -1709]], 4.2, '#d9d3bd', '#b8b8b4');
  block([[1098, -1734], [1121, -1751], [1115, -1760], [1094, -1743]], 9.5, pale);
  block([[1121, -1751], [1114, -1745], [1133, -1721], [1140, -1727]], 7.5, cream);
  // l'edificio a est della strada, con la sua corte
  block([[1254, -1849], [1251, -1861], [1234, -1857], [1239, -1837], [1262, -1844], [1269, -1857], [1272, -1846]], 9.5, cream);
  block([[1239, -1837], [1262, -1844], [1264, -1839], [1227, -1829], [1230, -1818], [1269, -1829], [1274, -1811], [1286, -1815], [1293, -1819], [1287, -1844], [1274, -1841], [1269, -1857], [1272, -1846]], 7, pale, { depth: 3.5 });
  // laboratori dal tetto bianco; accanto, il corpo in coppi con la sua coda bianca
  {
    const lab4 = [[1115, -1870], [1082, -1846], [1124, -1789], [1157, -1813]];
    const y = block(lab4, 7, lab, { flat: '#d9dad7' });
    roof(white, white, ringOf(lab4), [], y + 7.06, rgb('#e9eae6'), { depth: 0, eave: 0 });
    block([[1078, -1765], [1108.5, -1786.5], [1122, -1768], [1092, -1746]], 8.5, pale, { depth: 5 });
    flatRoof([[1106.5, -1790], [1118, -1794], [1136, -1771], [1124, -1762]], 8, '#e6e4dc', '#e9eae6');
  }
  // palazzetto dello sport: fianchi gialli e tetto curvo con i pannelli
  {
    const c = [v(1103, -1892), v(1081, -1921), v(1043, -1893), v(1065, -1864)];
    const y = Math.min(...c.map(p => floor(p.x, p.y))) - 0.3;
    c.forEach((p, i) => { const q = c[(i + 1) % 4]; plainWall(p, q, y, y + 3.5, rgb('#d9d5cc')); plainWall(p, q, y + 3.5, y + 7, OCHRE); wallSeg(p, q); });
    const N = 10, arc = t => 7 + Math.sin(t * Math.PI) * 3.2;
    for (let k = 0; k < N; k++) {
      const t0 = k / N, t1 = (k + 1) / N, a0 = c[0].clone().lerp(c[1], t0), a1 = c[0].clone().lerp(c[1], t1), b0 = c[3].clone().lerp(c[2], t0), b1 = c[3].clone().lerp(c[2], t1);
      const color = k % 2 ? rgb('#b4d2b8') : rgb('#bcd8bf');
      const quad = [[a0.x, y + arc(t0), a0.y], [a1.x, y + arc(t1), a1.y], [b1.x, y + arc(t1), b1.y], [b0.x, y + arc(t0), b0.y]];
      M.plain.quad(...quad, color);
      if (k >= 1 && k < 5) {                        // i pannelli solari
        const P = (e, f, t) => [e.x + (f.x - e.x) * t, y + arc(e === a0 ? t0 : t1) + 0.12, e.y + (f.y - e.y) * t];
        for (let j = 0; j < 8; j++) M.plain.quad(P(a0, b0, 0.08 + j * 0.09), P(a1, b1, 0.08 + j * 0.09), P(a1, b1, 0.16 + j * 0.09), P(a0, b0, 0.16 + j * 0.09), rgb('#5d6f86'));
      }
      for (const [p0, p1] of [[a0, a1], [b1, b0]]) {
        const s = [[p0.x, y + 7, p0.y], [p1.x, y + 7, p1.y], [p1.x, y + arc(p1 === a1 || p1 === b0 ? t1 : t0), p1.y], [p0.x, y + arc(p0 === a0 || p0 === b1 ? t0 : t1), p0.y]];
        M.plain.quad(...s, OCHRE);
      }
    }
  }

  // ---- palestra in fondo al cortile: cemento, nastro di finestre e la fascia sfumata
  {
    const p = v(1029, -1749), q = v(1059, -1770), y = floor(1044, -1759.5) - 0.3;
    const r = [[1029, -1749], [1059, -1770], [1044, -1780], [1020, -1762]];
    const panes = mat('panes', canvasTexture(128, 128, g => {
      g.fillStyle = '#c9c8c2'; g.fillRect(0, 0, 128, 128);
      for (let x = 6; x < 128; x += 40) { g.fillStyle = '#56626c'; g.fillRect(x, 12, 36, 104); g.fillStyle = '#aab0b4'; for (let k = 8; k < 36; k += 9) g.fillRect(x + k, 12, 2, 104); }
    }));
    ringOf(r).forEach((s, i, all) => {
      const e = all[(i + 1) % all.length];
      plainWall(s, e, y, y + 4.6, rgb('#b7b6b0')); skin(panes, s, e, y + 4.6, y + 6.3, 0, 2.6); plainWall(s, e, y + 6.3, y + 9.6, rgb('#e89a4a')); wallSeg(s, e);
    });
    roof(white, white, ringOf(r), [], y + 9.6, rgb('#e4e4e0'), { depth: 0, eave: 0 });
    const map = canvasTexture(2048, 232, (g, w, h) => {
      const fade = g.createLinearGradient(0, 0, w, 0);
      [[0, '#d9540f'], [0.3, '#f07c1c'], [0.62, '#f5ae3e'], [1, '#f9efb8']].forEach(s => fade.addColorStop(...s));
      g.fillStyle = fade; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0,0,0,0.08)'; for (let x = 0; x < w; x += 128) g.fillRect(x, 0, 2, h);
      // un volto stilizzato
      g.fillStyle = '#5d6c78';
      g.beginPath(); g.ellipse(150, 92, 56, 62, 0, 0, 7); g.fill();
      g.fillStyle = '#e2661a'; g.beginPath(); g.ellipse(152, 104, 30, 38, 0, 0, 7); g.fill();
      g.fillStyle = '#5d6c78'; g.fillRect(132, 92, 14, 7); g.fillRect(160, 92, 14, 7); g.fillRect(140, 122, 26, 6);
      g.beginPath(); g.moveTo(92, 214); g.lineTo(120, 156); g.lineTo(188, 156); g.lineTo(216, 214); g.fill();
      g.textBaseline = 'middle'; g.textAlign = 'center';
      g.font = 'italic bold 112px "Brush Script MT", "Segoe Script", cursive';
      g.fillText('"io con voi mi trovo bene..."', w / 2 + 20, h * 0.46, w - 620);
      g.save(); g.translate(w - 90, h / 2); g.rotate(-Math.PI / 2);
      g.font = 'bold 50px Arial, sans-serif'; g.fillText('PALESTRA', 0, -28); g.fillText('CAVAZZINI', 0, 30);
      g.restore();
    });
    const len = p.distanceTo(q), sign = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.3, 3.3), new THREE.MeshLambertMaterial({ map, emissive: '#555555', emissiveMap: map }));
    const n = v(-(q.y - p.y), q.x - p.x).divideScalar(len);           // verso il cortile
    if (n.y < 0) n.negate();
    sign.position.set((p.x + q.x) / 2 + n.x * 0.12, y + 7.95, (p.y + q.y) / 2 + n.y * 0.12);
    sign.rotation.y = Math.atan2(n.x, n.y);
    scene.add(sign);
  }

  // ---- pensilina a pilastri tra il corpo principale e l'ingresso
  {
    const a = v(1104, -1707), b = v(1081, -1690.5), dir = b.clone().sub(a).normalize(), side = v(-dir.y, dir.x);   // side: verso la chiesa
    if (side.y < 0) side.negate();
    const y = floor(1092, -1699);
    const P = (t, d, h) => { const p = a.clone().lerp(b, t).addScaledVector(side, d); return [p.x, y + h, p.y]; };
    const L = a.distanceTo(b) / 1.4;
    for (const [d0, d1, h0, h1] of [[-0.4, 1.8, 3.75, 4.4], [4, 1.8, 3.75, 4.4]]) {
      const q = [P(0, d0, h0), P(1, d0, h0), P(1, d1, h1), P(0, d1, h1)];
      M.tiles.quad(...q, ROOF, [0, 0, L, 0, L, 1.6, 0, 1.6]); M.tiles.quad(...q.slice().reverse(), ROOF, [0, 1.6, L, 1.6, L, 0, 0, 0]);
    }
    for (const d of [0.2, 3.4]) {
      plainWall(a.clone().addScaledVector(side, d), b.clone().addScaledVector(side, d), y + 3.4, y + 3.8, EAVE);
      for (let t = 0; t <= 1.001; t += 0.2) post(a.clone().lerp(b, t).addScaledVector(side, d), y, 3.4, rgb('#bab7ae'), 0.45);
    }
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
    // il lato del giardino finisce alla rete
    for (const [a0, a1, b0] of [[-3, 3, -12], [3, 68, 8.2]]) for (let a = a0; a < a1; a += 8) for (let b = b0; b < 45; b += 8) {
      const q = [[a, b], [Math.min(a + 8, a1), b], [Math.min(a + 8, a1), Math.min(b + 8, 45)], [a, Math.min(b + 8, 45)]].map(p => at(...p));
      // non entrare nel corpo col portico
      const P = q.map(p => { const over = Math.max(0, (p.x - 1059) * 0.814 - (p.y + 1770) * 0.581); return v(p.x - 0.814 * over, p.y + 0.581 * over); });
      asphalt.quad(...P.slice().reverse().map(p => [p.x, floor(p.x, p.y) + 0.06, p.y]), W, P.slice().reverse().flatMap(p => [p.x / 4, p.y / 4]));
    }
    const box4 = (a0, a1, b0, b1) => [[a0, b0, a1, b0], [a1, b0, a1, b1], [a1, b1, a0, b1], [a0, b1, a0, b0]].forEach(([p, q, r, t]) => stripe(at(p, q), at(r, t), 0.1));
    const goal = (a, b, w) => {                      // porte con il palo rivolto al campo
      const p = at(a, b - w / 2), q = at(a, b + w / 2), y = floor(p.x, p.y);
      post(p, y, 2.3, LINE); post(q, y, 2.3, LINE); bar(p, q, y + 2.3, 0.1, LINE);
    };
    // tre porte davanti alla palestra e tre davanti alla pensilina
    for (const a of [6, 65]) { goal(a, 17, 3.6); goal(a, 27, 6.5); goal(a, 37, 3.6); box4(a < 30 ? a : a - 9, a < 30 ? a + 9 : a, 20, 34); }
    for (const b of [12, 42]) stripe(at(4, b), at(67, b), 0.12);
    stripe(at(35, 10), at(35, 44), 0.1);
    stripe(at(4, 27), at(67, 27), 0.1, rgb('#d9b53c'), 0.105);
    circle(at(35, 27), 4.5);
    // il canestro sul lato del giardino
    {
      const p = at(12, 10), y = floor(p.x, p.y), f = at(12, 11.6);
      post(p, y, 3, POST, 0.25); bar(p, f, y + 3.1, 0.18, POST);
      box(M.plain, f.x, y + 2.9, f.y, 1.8, 1.15, 0.07, LINE, Math.atan2(u.y, u.x));
      const rim = at(12, 12);
      lathe(M.plain, rim.x, rim.y, y + 3.05, [[0.28, 0], [0.28, 0.06]], ORANGE, 12);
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

  // ---- cortile a nord: asfalto chiaro e campetti
  {
    const ring = [[1014, -1857], [1044, -1884], [1080, -1834], [1096, -1810], [1107, -1784], [1077, -1767], [1059, -1776], [1032, -1826]].map(p => v(...p));
    const lay = (a, b, c, depth) => {
      if (depth < 3) {
        const ab = a.clone().lerp(b, 0.5), bc = b.clone().lerp(c, 0.5), ca = c.clone().lerp(a, 0.5);
        for (const t of [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]) lay(...t, depth + 1);
        return;
      }
      const P = p => [p.x, floor(p.x, p.y) + 0.06, p.y], uv = p => [p.x / 4, p.y / 4];
      const up = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0;
      const [e, f] = up ? [b, c] : [c, b];
      asphalt.tri(P(a), P(e), P(f), W, [...uv(a), ...uv(e), ...uv(f)]);
    };
    for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) lay(...t.map(i => ring[i]), 0);
    const u = v(0.6, 0.8), s = v(-u.y, u.x), o = v(1040, -1858);      // u: lungo il cortile
    const at = (a, b) => v(o.x + u.x * a + s.x * b, o.y + u.y * a + s.y * b);
    for (const [a0, b0] of [[0, -12], [36, -14]]) {
      [[a0, b0, a0 + 30, b0], [a0 + 30, b0, a0 + 30, b0 + 18], [a0 + 30, b0 + 18, a0, b0 + 18], [a0, b0 + 18, a0, b0], [a0 + 15, b0, a0 + 15, b0 + 18]]
        .forEach(([p, q, r, t]) => stripe(at(p, q), at(r, t)));
      circle(at(a0 + 15, b0 + 9), 1.8);
    }
  }

  // ---- alberi: conifere, cedri, pini a ombrello e latifoglie, con le fronde vere e non a birillo
  const foliage = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.4, emissive: '#26301a', map: canvasTexture(128, 128, g => {
    g.clearRect(0, 0, 128, 128);
    for (let k = 0; k < 700; k++) {
      const a = rnd() * 7, r = Math.sqrt(rnd()) * 54, c = 150 + Math.floor(rnd() * 105);
      g.fillStyle = `rgb(${c},${c},${c})`;
      g.beginPath(); g.ellipse(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 7, 2.6, rnd() * 3.2, 0, 7); g.fill();
    }
  }) });
  const leaves = new Mesh();
  own.leaves = [leaves, foliage];
  const card = (x, y, z, w, turn, tilt, color) => {
    const c = Math.cos(turn) * w / 2, sn = Math.sin(turn) * w / 2, ct = Math.cos(tilt), st = Math.sin(tilt);
    const ex = -Math.sin(turn) * w / 2 * ct, ez = Math.cos(turn) * w / 2 * ct, ey = w / 2 * st;
    leaves.quad([x - c - ex, y - ey, z - sn - ez], [x + c - ex, y - ey, z + sn - ez], [x + c + ex, y + ey, z + sn + ez], [x - c + ex, y + ey, z - sn + ez], color, [0, 0, 1, 0, 1, 1, 0, 1]);
  };
  const crown = (x, y, z, rx, ry, count, size, color, flat) => {
    for (let k = 0; k < count; k++) {
      const a = rnd() * 7, r = Math.sqrt(rnd()) * rx, h = (rnd() - 0.5) * 2 * ry * Math.sqrt(1 - (r / rx) ** 2 * 0.8);
      card(x + Math.cos(a) * r, y + h, z + Math.sin(a) * r, size * (0.8 + rnd() * 0.5), rnd() * 7, flat ? (rnd() - 0.5) * 1.5 : rnd() * 3.1, color);
    }
  };
  const tree = (x, z, kind, h) => {
    const y = floor(x, z), shade = 0.85 + rnd() * 0.3, tint = hex => rgb(hex).clone().multiplyScalar(shade);
    if (kind === 'fir') {
      post(v(x, z), y, h * 0.9, WOOD, 0.34);
      for (let t = 0.16; t < 1; t += 0.075) crown(x, y + h * t, z, h * 0.2 * (1.08 - t), 0.45, Math.round(46 * (1.1 - t)) + 6, 1.9 * (1.2 - t * 0.6), tint('#5c8048'), true);
    } else if (kind === 'cedar') {
      post(v(x, z), y, h * 0.85, WOOD, 0.5);
      for (let t = 0.25; t < 1; t += 0.14) crown(x + (rnd() - 0.5), y + h * t, z + (rnd() - 0.5), h * 0.34 * (1.15 - t), 0.35, Math.round(100 * (1.2 - t)), 2.1, tint('#7a9883'), true);
    } else if (kind === 'pine') {
      post(v(x, z), y, h * 0.72, rgb('#6e4f39'), 0.45);
      crown(x, y + h * 0.82, z, h * 0.34, h * 0.1, 150, 1.9, tint('#557a40'), true);
      crown(x + h * 0.18, y + h * 0.68, z - h * 0.1, h * 0.17, h * 0.05, 50, 1.6, tint('#4d703a'), true);
    } else {
      post(v(x, z), y, h * 0.5, WOOD, 0.45);
      crown(x, y + h * 0.66, z, h * 0.3, h * 0.3, 150, 1.8, tint(kind === 'gold' ? '#d8ae38' : '#739c48'));
    }
  };
  // il giardino oltre la rete, lato ferrovia
  {
    const a = v(1029.5, -1749), b = v(1067.5, -1695), d = b.clone().sub(a), len = d.length(), out = v(-d.y, d.x).divideScalar(len);
    d.divideScalar(len);
    const at = (t, o) => a.clone().addScaledVector(d, t).addScaledVector(out, o);
    for (let t = 0; t < len; t += 6) for (let o = 0; o < 24; o += 6) {
      const q = [at(t, o), at(t, o + 6), at(Math.min(len, t + 6), o + 6), at(Math.min(len, t + 6), o)];
      const P = q.map(p => [p.x, floor(p.x, p.y) + 0.05, p.y]);
      M.plain.quad(...(out.x < 0 ? P : P.reverse()), GRASS);
    }
    for (let t = 0; t <= len; t += len / 20) post(at(t, 0), floor(at(t, 0).x, at(t, 0).y), 5, METAL, 0.09, false);
    for (const h of [0.5, 2.7, 5]) bar(a, b, floor(a.x, a.y) + h, 0.045, METAL);
    const net = canvasTexture(64, 64, g => { g.clearRect(0, 0, 64, 64); g.strokeStyle = 'rgba(70,80,75,0.9)'; g.lineWidth = 1.5; for (let k = -64; k < 128; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 64, 64); g.moveTo(k + 64, 0); g.lineTo(k, 64); g.stroke(); } });
    const mesh = new Mesh(), P = (p, h) => [p.x, floor(p.x, p.y) + h, p.y];
    mesh.quad(P(a, 0.1), P(b, 0.1), P(b, 5), P(a, 5), W, [0, 0, len, 0, len, 5, 0, 5]);
    scene.add(mesh.build(new THREE.MeshBasicMaterial({ map: net, transparent: true, depthWrite: false, side: THREE.DoubleSide })));
    wallSeg(a, b);
    const kinds = [['cedar', 15], ['gold', 11], ['fir', 17], ['fir', 15], ['fir', 13], ['leaf', 13], ['cedar', 17], ['leaf', 10]];
    kinds.forEach(([k, h], i) => { const p = at(3 + i * 7.6, 7 + (i * 5) % 9); tree(p.x, p.y, k, h); });
    for (const [t, o, k, h] of [[2, 3, 'pine', 12], [26, 18, 'leaf', 9], [44, 19, 'gold', 8], [55, 4, 'pine', 10], [62, 9, 'cedar', 16], [14, 19, 'fir', 12]]) { const p = at(t, o); tree(p.x, p.y, k, h); }
    // torri faro con due proiettori
    for (const t of [6, len - 9]) {
      const p = at(t, 0.6), y = floor(p.x, p.y);
      post(p, y, 11, rgb('#a9adab'), 0.22);
      for (const o of [-0.5, 0.5]) { const q = at(t + o, -0.2); box(M.plain, q.x, y + 11, q.y, 0.7, 0.35, 0.45, DARK, Math.atan2(d.y, d.x)); }
    }
  }
  [[1068, -1815], [1073, -1812], [1070, -1808]].forEach(([x, z]) => tree(x, z, 'leaf', 10));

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
