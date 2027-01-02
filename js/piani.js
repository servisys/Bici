// Strade su due piani: sottopassi scavati e cavalcavia (data/piani.json, da
// tools/build_piani.py). In pianta i due piani si sovrappongono: su quale si sta
// lo dice la quota di chi chiede (city.quota). Si prende il piano più alto che
// non stia sopra di lui; senza quota vale il terreno. È l'unico meccanismo da
// usare anche per le altre città: basta un file con le stesse voci.
import * as THREE from '../vendor/three.module.min.js';
import { Mesh, rgb, box } from './geom.js';

const CELLA = 20;

function svolgi(a) {
  const out = [];
  let x = 0, z = 0;
  for (let i = 0; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; out.push([x / 10, z / 10]); }
  return out;
}

// distanza da un segmento e frazione lungo di esso
function sul(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)) : 0;
  return [Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), t];
}

class Griglia {
  constructor() { this.m = new Map(); }
  metti(a, b, margine, item) {
    for (let i = Math.floor((Math.min(a[0], b[0]) - margine) / CELLA); i <= Math.floor((Math.max(a[0], b[0]) + margine) / CELLA); i++)
      for (let j = Math.floor((Math.min(a[1], b[1]) - margine) / CELLA); j <= Math.floor((Math.max(a[1], b[1]) + margine) / CELLA); j++) {
        const k = `${i},${j}`;
        if (!this.m.has(k)) this.m.set(k, []);
        this.m.get(k).push(item);
      }
  }
  qui(x, z) { return this.m.get(`${Math.floor(x / CELLA)},${Math.floor(z / CELLA)}`); }
}

export function creaPiani(city, dati) {
  const terreno = city.height;
  const tratti = new Griglia(), sopra = new Griglia();
  const opere = dati.opere.map(o => {
    const pts = svolgi(o.p), lungo = [0];
    for (let i = 1; i < pts.length; i++) lungo.push(lungo[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const op = { sotto: o.t === 'sotto', binario: !!o.b, ponte: !!o.ponte, w: o.w / 10, h: o.h / 10, s0: o.s0 / 10, s1: o.s1 / 10, L0: o.L0 / 10, L1: o.L1 / 10, pts, lungo,
      quote: o.q?.map(([s, y]) => [s / 10, y / 10]), g: o.g / 1000,
      x: o.x.map(([binario, w, p]) => ({ binario, w: w / 10, pts: svolgi(p) })) };
    for (let i = 0; i + 1 < pts.length; i++) tratti.metti(pts[i], pts[i + 1], op.w / 2 + 4, { op, i });
    for (const x of op.x)
      for (let i = 0; i + 1 < x.pts.length; i++) sopra.metti(x.pts[i], x.pts[i + 1], x.w / 2 + 2, { op, x, a: x.pts[i], b: x.pts[i + 1] });
    return op;
  });

  // binari rialzati: quota assoluta lungo la linea, che oltre gli estremi scende a pendenza da ferrovia
  const quotaBinari = (op, s) => {
    const q = op.quote;
    if (s <= q[0][0]) return q[0][1] - op.g * (q[0][0] - s);
    for (let i = 1; i < q.length; i++)
      if (s <= q[i][0]) return q[i - 1][1] + (q[i][1] - q[i - 1][1]) * (s - q[i - 1][0]) / (q[i][0] - q[i - 1][0]);
    return q.at(-1)[1] - op.g * (s - q.at(-1)[0]);
  };
  // quanto la strada si discosta dal terreno a distanza s dall'inizio
  const dislivello = (op, s) => {
    if (op.quote) { const c = punto(op, s); return Math.max(0, quotaBinari(op, s) - terreno(c.x, c.z)); }
    const u = 1 - (s < op.s0 ? (op.s0 - s) / op.L0 : s > op.s1 ? (s - op.s1) / op.L1 : 0);
    return u <= 0 ? 0 : op.h * (u + u * u * (3 - 2 * u)) / 2;
  };
  // le opere sotto il punto (x, z), ognuna col suo dislivello
  const trova = (x, z, margine = 0.6) => {
    const l = tratti.qui(x, z);
    if (!l) return null;
    let out = null;
    for (const { op, i } of l) {
      const [d, t] = sul(x, z, op.pts[i], op.pts[i + 1]);
      if (d > op.w / 2 + margine) continue;
      const s = op.lungo[i] + t * (op.lungo[i + 1] - op.lungo[i]), v = { op, s, d, dy: dislivello(op, s) };
      out ||= [];
      const k = out.findIndex(e => e.op === op);
      if (k < 0) out.push(v);
      else if (d < out[k].d) out[k] = v;
    }
    // dove due opere dello stesso genere si sovrappongono (raccordi, doppie carreggiate) il
    // dislivello sfuma dall'una all'altra, senza scalini
    if (out && out.length > 1) {
      const media = new Map();
      for (const v of out) {
        const k = v.op.sotto, m = media.get(k) ?? [0, 0], p = v.op.w / 2 + margine - v.d + 0.01;
        media.set(k, [m[0] + v.dy * p, m[1] + p]);
      }
      for (const v of out) { const m = media.get(v.op.sotto); v.dy = m[0] / m[1]; }
    }
    return out;
  };
  // sopra quel punto di un sottopasso passa un binario o una strada?
  const coperto = (op, x, z) => (sopra.qui(x, z) || []).some(e => e.op === op && sul(x, z, e.a, e.b)[0] < e.x.w / 2 + 0.8);

  city.height = (x, z) => {
    const y = terreno(x, z), hit = trova(x, z);
    if (!hit) return y;
    let suolo = true;                       // c'è ancora il piano di campagna?
    let fondo = false;                      // una ferrovia in trincea: senza quota, i binari stanno giù
    let alto = false;                       // una ferrovia rialzata: senza quota, i binari stanno su
    const altri = [];
    for (const { op, s, d, dy } of hit) {
      if (dy < 0.05 && !op.quote) continue;      // i binari: di traverso il terreno può stare più in basso dell’asse
      if (op.sotto) {
        altri.push(y - dy);
        fondo ||= op.binario;
        if (!hit.some(h => h.op.sotto && coperto(h.op, x, z))) suolo = false;
      } else if (op.quote) {                // per terra si passa sempre (strade sotto il rilevato)
        if (op.binario && city.suVia?.(x, z)) continue;
        const su = Math.max(y, quotaBinari(op, s));      // da terra non si salta sul rilevato
        if (city.quota == null || su <= city.quota + 0.5) altri.push(su);
        alto = true;
      } else {
        // la rampa che nei dati si allarga sopra la carreggiata accanto non la solleva: chi è a terra lì resta a terra
        if ((s < op.s0 || s > op.s1) && (city.quota == null || city.quota < y + 1) && city.altraVia?.(x, z, d)) continue;
        altri.push(y + dy);
        if (s < op.s0 || s > op.s1) suolo = false;      // rampa piena: sotto non si passa
      }
    }
    if (!altri.length) return y;
    if (suolo) altri.push(y);
    const q = city.quota;
    if (q == null) return alto ? Math.max(...altri) : suolo && !fondo ? y : altri[0];
    let best = -Infinity;
    for (const h of altri) if (h <= q + 1.3 && h > best) best = h;
    return best > -Infinity ? best : Math.min(...altri);
  };

  // il terreno disegnato si abbassa dove c'è lo scavo
  const scavo = (x, z, margine = 3) => {       // oltre la maglia del terreno, così non spunta dalle sponde
    let giu = 0;
    for (const h of trova(x, z, margine) || []) if (h.op.sotto) giu = Math.max(giu, h.dy);
    return giu;
  };
  const punto = (op, s) => {                  // punto e direzione a distanza s
    let i = 0;
    while (i + 2 < op.pts.length && op.lungo[i + 1] < s) i++;
    const a = op.pts[i], b = op.pts[i + 1], len = (op.lungo[i + 1] - op.lungo[i]) || 1, t = (s - op.lungo[i]) / len;
    const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, nx: -uz, nz: ux, ux, uz };
  };
  const campioni = (op, passo) => {
    const tot = op.lungo[op.lungo.length - 1], n = Math.max(2, Math.ceil(tot / passo));
    return Array.from({ length: n + 1 }, (_, i) => tot * i / n);
  };
  // binari rialzati: qui sotto si passa?
  const suStrada = (op, x, z) => op.x.some(r => r.pts.some((p, i) => i && sul(x, z, r.pts[i - 1], p)[0] < r.w / 2 + 2));
  const aperto = (op, s) => {
    const dy = dislivello(op, s), c = punto(op, s), k = op.w / 2;
    return dy > (op.ponte ? 1.2 : 8) || dy > 2.5 && [-k, 0, k].some(o => suStrada(op, c.x + c.nx * o, c.z + c.nz * o));
  };
  // dentro la carreggiata di un'altra opera dello stesso genere: lì niente sponda
  const unita = (op, x, z) => (trova(x, z, 0) || []).some(h => h.op !== op && h.op.sotto === op.sotto && h.dy > 0.5);

  // sponde e testate: muri che valgono solo a certe quote
  // "quali" sceglie le opere: la base nuova le monta quando il loro terreno è caricato
  const muri = (walls, strade, quali = () => true) => {
    let chi;
    const muro = (ax, az, bx, bz, da, a) => {
      const s = [ax, az, bx, bz];
      s.quota = [da, a];
      s.opera = chi;
      s.solid = true; s.open = [];
      s.pigro = true;
      walls.add(...s, s);
    };
    // una strada che arriva di traverso (un incrocio sulla rampa) resta aperta
    const incrocio = (p, q) => [...strade.near((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 3)].some(s => {
      const [cx, cz, dx, dz] = s.a, wx = q[0] - p[0], wz = q[1] - p[1], rx = dx - cx, rz = dz - cz, den = wx * rz - wz * rx;
      if (s.road.type > 4 || Math.abs(den) < 0.6 * Math.hypot(wx, wz) * Math.hypot(rx, rz)) return false;
      const t = ((cx - p[0]) * rz - (cz - p[1]) * rx) / den, u = ((cx - p[0]) * wz - (cz - p[1]) * wx) / den;
      return t >= 0 && t <= 1 && u >= 0 && u <= 1;
    });
    for (const op of opere) {
      if (!quali(op)) continue;
      chi = opere.indexOf(op);
      const S = campioni(op, 3);
      for (const lato of [-1, 1])
        for (let i = 0; i + 1 < S.length; i++) {
          const m = (S[i] + S[i + 1]) / 2, dy = dislivello(op, m);
          if (dy < 0.7) continue;
          const [p, q] = [S[i], S[i + 1]].map(s => { const c = punto(op, s); return [c.x + c.nx * lato * (op.w / 2 + 0.5), c.z + c.nz * lato * (op.w / 2 + 0.5)]; });
          const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
          // né dentro una curva secca della stessa strada, né in mezzo a un'altra carreggiata
          if (op.quote && !aperto(op, m) && suStrada(op, mx, mz)) continue;     // la strada passa: niente fianco
          if (unita(op, mx, mz) || incrocio(p, q) || op.pts.some((c, k) => k && sul(mx, mz, op.pts[k - 1], c)[0] < op.w / 2 + 0.2)
            || [...strade.near(mx, mz, 3)].some(st => st.road.type <= 3 && sul(mx, mz, [st.a[0], st.a[1]], [st.a[2], st.a[3]])[0] < st.road.w / 2 - 0.3)) continue;
          const y = terreno(mx, mz);
          if (op.sotto) muro(...p, ...q, y - dy - 1, coperto(op, mx, mz) ? y - 1.2 : y + 1.5);
          else muro(...p, ...q, (op.quote ? aperto(op, m) : m >= op.s0 && m <= op.s1) ? y + dy - 1 : y - 1, y + dy + 1.5);
        }
      if (!op.sotto && !op.quote)
        for (const s of [op.s0, op.s1]) {           // la faccia della rampa, sotto l'impalcato
          const c = punto(op, s), k = op.w / 2 + 0.5, y = terreno(c.x, c.z);
          // a pezzi di un metro: dove copre un'altra carreggiata la faccia non si mette
          const n = Math.ceil(2 * k), P = t => [c.x + c.nx * t, c.z + c.nz * t];
          for (let i = 0; i < n; i++) {
            const t0 = -k + 2 * k * i / n, t1 = -k + 2 * k * (i + 1) / n;
            if (!city.altraVia?.(...P((t0 + t1) / 2), Math.abs(t0 + t1) / 2)) muro(...P(t0), ...P(t1), y - 1, y + op.h - 2);
          }
        }
    }
  };

  const disegna = (scene, quali = () => true) => {
    const CEMENTO = rgb('#a9a49a'), CORDOLO = rgb('#bdb8ae'), ASFALTO = rgb('#4f5052'), GHIAIA = rgb('#857d71'),
      ACCIAIO = rgb('#8c9296'), RIGA = rgb('#e6e3da'), OMBRA = rgb('#77736b');
    const v = (x, y, z) => [x, y, z];
    const materiale = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    for (const op of opere) {
      if (!quali(op)) continue;
      const M = new Mesh();
      const piano = (a, b, c, d, color) => { M.top(a, b, c, color); M.top(a, c, d, color); };
      const parete = (p, q, y0p, y0q, y1p, y1q, color) => { M.quad(v(p[0], y0p, p[1]), v(q[0], y0q, q[1]), v(q[0], y1q, q[1]), v(p[0], y1p, p[1]), color); };
      const S = campioni(op, 3);
      const lato = (s, k) => { const c = punto(op, s); return [c.x + c.nx * k, c.z + c.nz * k]; };
      for (let i = 0; i + 1 < S.length; i++) {
        const sa = S[i], sb = S[i + 1], m = (sa + sb) / 2, da = dislivello(op, sa), db = dislivello(op, sb), dm = dislivello(op, m);
        const c = punto(op, m), mezza = op.w / 2 + 0.5;
        const ya = terreno(...lato(sa, 0)), yb = terreno(...lato(sb, 0));
        // alle spalle di un ponte vero il terreno è già in quota: lì l'impalcato è solo l'asfalto,
        // sennò fra la via e il ponte restava un pezzo senza strada
        if (op.ponte && dm < 0.7) {
          const [a, b, d, e] = [lato(sa, -mezza), lato(sb, -mezza), lato(sb, mezza), lato(sa, mezza)];
          // sopra il punto più alto della sezione, sennò il ciglio del terreno bucava l'asfalto
          const hi = (s, y) => Math.max(y, terreno(...lato(s, -mezza)), terreno(...lato(s, mezza))) + 0.1;
          const p = hi(sa, ya + da), q = hi(sb, yb + db);
          piano(v(a[0], p, a[1]), v(b[0], q, b[1]), v(d[0], q, d[1]), v(e[0], p, e[1]), ASFALTO);
          continue;
        }
        if (dm < 0.05) continue;
        if (op.sotto) {
          for (const k of [-1, 1]) {
            const [p, q] = [lato(sa, k * mezza), lato(sb, k * mezza)], [P, Q] = [lato(sa, k * (op.w / 2 + 5.6)), lato(sb, k * (op.w / 2 + 5.6))];
            if (unita(op, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) continue;
            const ga = terreno(...p), gb = terreno(...q), sotto = coperto(op, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
            parete(p, q, ga - da - 0.3, gb - db - 0.3, sotto ? ga - 0.5 : ga + 0.12, sotto ? gb - 0.5 : gb + 0.12, sotto ? OMBRA : CEMENTO);
            if (!sotto) piano(v(p[0], ga + 0.12, p[1]), v(q[0], gb + 0.12, q[1]), v(Q[0], terreno(...Q) + 0.05, Q[1]), v(P[0], terreno(...P) + 0.05, P[1]), CORDOLO);
            if (!sotto && dm > 1.5) {               // ringhiera sul ciglio
              parete(p, q, ga + 1.05, gb + 1.05, ga + 1.15, gb + 1.15, ACCIAIO);
              box(M, p[0], ga, p[1], 0.08, 1.1, 0.08, ACCIAIO, Math.atan2(c.uz, c.ux));
            }
          }
        } else {
          const vuoto = op.quote ? aperto(op, m) : m >= op.s0 && m <= op.s1;
          const [a, b, d, e] = [lato(sa, -mezza), lato(sb, -mezza), lato(sb, mezza), lato(sa, mezza)];
          piano(v(a[0], ya + da + 0.03, a[1]), v(b[0], yb + db + 0.03, b[1]), v(d[0], yb + db + 0.03, d[1]), v(e[0], ya + da + 0.03, e[1]), op.binario ? GHIAIA : ASFALTO);
          for (const [p, q] of [[a, b], [e, d]]) {
            if (unita(op, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) continue;
            const giu = y => y - (vuoto ? 1.1 : 0);
            parete(p, q, vuoto ? giu(ya + da) : terreno(...p) - 0.3, vuoto ? giu(yb + db) : terreno(...q) - 0.3, ya + da + 0.04, yb + db + 0.04, CEMENTO);
            if (!op.binario) parete(p, q, ya + da + 0.04, yb + db + 0.04, ya + da + 1, yb + db + 1, CORDOLO);       // parapetto
          }
          if (vuoto) parete(a, b, ya + da - 1.1, yb + db - 1.1, ya + da - 1.1, yb + db - 1.1, OMBRA),
            M.quad(v(a[0], ya + da - 1.1, a[1]), v(b[0], yb + db - 1.1, b[1]), v(d[0], yb + db - 1.1, d[1]), v(e[0], ya + da - 1.1, e[1]), OMBRA);
          if (!op.binario && op.w >= 6 && i % 3 === 0) {           // mezzeria
            const [r0, r1, r2, r3] = [lato(sa, -0.08), lato(m, -0.08), lato(m, 0.08), lato(sa, 0.08)], ym = ya + dislivello(op, m) - da;
            piano(v(r0[0], ya + da + 0.05, r0[1]), v(r1[0], ym + da + 0.05, r1[1]), v(r2[0], ym + da + 0.05, r2[1]), v(r3[0], ya + da + 0.05, r3[1]), RIGA);
          }
        }
      }
      if (op.quote) {                               // piloni del viadotto, fuori dalle strade
        for (let s = 8; s < op.lungo.at(-1); s += 16) {
          const dy = dislivello(op, s), c = punto(op, s);
          if (dy < (op.ponte ? 3 : 8) || op.x.some(x => x.pts.some((p, i) => i && sul(c.x, c.z, x.pts[i - 1], p)[0] < x.w / 2 + 1.8))) continue;
          box(M, c.x, terreno(c.x, c.z) - 0.3, c.z, 1.6, dy - 0.8, op.w - 2, CEMENTO, Math.atan2(c.uz, c.ux));
        }
      } else if (!op.sotto) {
        for (const s of [op.s0, op.s1]) {           // spalle
          const p = lato(s, -(op.w / 2 + 0.5)), q = lato(s, op.w / 2 + 0.5), y = terreno(...lato(s, 0));
          parete(p, q, y - 0.3, y - 0.3, y + op.h - 1.1, y + op.h - 1.1, CEMENTO);
        }
        for (let s = op.s0 + 16; s < op.s1 - 8; s += 16) {          // piloni, lontani da binari e strade
          const c = punto(op, s);
          if ([...op.x].some(x => x.pts.some((p, i) => i && sul(c.x, c.z, x.pts[i - 1], p)[0] < x.w / 2 + 1.8))) continue;
          const y = terreno(c.x, c.z);
          box(M, c.x, y - 0.3, c.z, 1.2, op.h - 0.8, op.w - 0.6, CEMENTO, Math.atan2(c.uz, c.ux));
        }
      } else {
        // impalcato su cui passano i binari o la strada di sopra
        for (const x of op.x)
          for (let i = 0; i + 1 < x.pts.length; i++) {
            const [ax, az] = x.pts[i], [bx, bz] = x.pts[i + 1], len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 1.5);
            const nx = -(bz - az) / (len || 1) * (x.w / 2 + 0.4), nz = (bx - ax) / (len || 1) * (x.w / 2 + 0.4);
            for (let j = 0; j < n; j++) {
              const p = [ax + (bx - ax) * j / n, az + (bz - az) * j / n], q = [ax + (bx - ax) * (j + 1) / n, az + (bz - az) * (j + 1) / n];
              const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
              if (!(trova(...m, 3.4) || []).some(h => h.op === op && h.dy > 0.6)) continue;
              const yp = terreno(...p), yq = terreno(...q);
              const a = [p[0] - nx, p[1] - nz], b = [q[0] - nx, q[1] - nz], d = [q[0] + nx, q[1] + nz], e = [p[0] + nx, p[1] + nz];
              piano(v(a[0], yp + 0.02, a[1]), v(b[0], yq + 0.02, b[1]), v(d[0], yq + 0.02, d[1]), v(e[0], yp + 0.02, e[1]), x.binario ? GHIAIA : ASFALTO);
              M.quad(v(a[0], yp - 0.6, a[1]), v(b[0], yq - 0.6, b[1]), v(d[0], yq - 0.6, d[1]), v(e[0], yp - 0.6, e[1]), OMBRA);
              parete(a, b, yp - 0.6, yq - 0.6, yp + 0.02, yq + 0.02, CEMENTO);
              parete(e, d, yp - 0.6, yq - 0.6, yp + 0.02, yq + 0.02, CEMENTO);
            }
          }
      }
      if (!M.empty) scene.add(M.build(materiale));
    }
  };

  // le opere che toccano un riquadro (per infittire il terreno e ridipingere)
  for (const op of opere) {
    const xs = op.pts.map(p => p[0]), zs = op.pts.map(p => p[1]);
    op.box = [Math.min(...xs) - 6, Math.min(...zs) - 6, Math.max(...xs) + 6, Math.max(...zs) + 6];
    op.scavata = campioni(op, 4).filter(s => dislivello(op, s) > 0.4).flatMap(s => { const p = punto(op, s); return [p.x, p.z]; });
  }
  const nel = (x0, z0, x1, z1) => opere.filter(o => o.box[2] > x0 && o.box[0] < x1 && o.box[3] > z0 && o.box[1] < z1);

  return {
    opere, trova, muri, disegna, scavo, nel,
    vicino: (x, z, margine) => (trova(x, z, margine) || []).some(h => h.dy > 0.3),
  };
}
