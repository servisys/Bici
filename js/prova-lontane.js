// Le altre città sulla carta del Friuli: avvicinandosi compaiono le loro case, le vie e il verde, dagli
// stessi tasselli di data/prova-<città>, portati nelle coordinate della città di partenza. In quella
// dove si arriva («ospite», una sola per volta) si aggiungono monumenti, mare e traffico, e lasciandola
// si liberano. Sottopassi e cavalcavia per ora li ha solo la città di partenza.
import * as THREE from '../vendor/three.module.min.js';
import { LUOGHI } from './luogo.js';
import { CITTA as TUTTE, coltivi } from './prova-friuli.js';
import { MARE, ondeggia } from './mare.js';
import { creaPiani } from './piani.js';
import { caricaPiani } from './prova-piani.js';
import { preparaMonumenti } from './prova-monumenti.js';
import { preparaCividale, preparaGemona, preparaGioco } from './prova-cividale.js';
import { preparaGrado } from './prova-grado.js';

const OGNI = 2;                           // un nodo del terreno ogni due dei dati
const coppie = a => { const p = []; for (let i = 0; i < a.length; i += 2) p.push([a[i] / 10, a[i + 1] / 10]); return p; };
const cos = g => Math.cos(g * Math.PI / 180);
const leggi = url => fetch(url).then(r => r.ok ? r.json() : Promise.reject(new Error(`${url}: ${r.status}`)));
const DI_MARE = ['grado', 'lignano', 'trieste', 'costiera', 'aquileia'];
const prepara = id => id === 'udine' ? preparaMonumenti(1300, null) : id === 'cividale' ? preparaCividale()
  : id === 'gemona' ? preparaGemona() : id === 'grado' ? preparaGrado() : preparaGioco(id);

export function cittaLontane({ partenza, base, scene, friuli, tratti, esiste, telefono, cambiate, intonaco, suStrada, traffico, quota, campi }) {
  const qui = LUOGHI[partenza];
  const CARICA = telefono ? 900 : 1800, VIA = CARICA + 500, ACCENDI = telefono ? 4500 : 7000;
  const citta = TUTTE.filter(c => c !== partenza).map(id => {
    const l = LUOGHI[id];
    return { id, dx: (l.lon - qui.lon) * 111320 * cos(qui.lat), dz: (qui.lat - l.lat) * 111132, kx: cos(qui.lat) / cos(l.lat) };
  });
  const vive = new Map();                  // "città:tassello" → tassello disegnato
  const muri = new Map();                  // lati delle case a caselle di 20 m
  const casella = (x, z) => Math.floor(x / 20) * 100000 + Math.floor(z / 20);
  const vie = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const tinte = Object.fromEntries(Object.entries({ asfalto: '#55555b', cordolo: '#a89f90', pietra: '#958a7a', viottolo: '#8c8478', ciclabile: '#8d5a4c' })
    .map(([k, c]) => [k, new THREE.Color(c)]));
  const scarpata = new THREE.MeshLambertMaterial({ color: '#6f7355', side: THREE.DoubleSide });
  const MURI = ['#d3bd9f', '#c39c87', '#b3ada2', '#d0a676', '#bd8577', '#ddcdae', '#a9a6a1', '#cdb392'].map(c => new THREE.Color(c));
  const TETTI = ['#86533f', '#935c45', '#74493c', '#8b5f4c', '#6f4f47'].map(c => new THREE.Color(c));

  // ---- la città ospite: monumenti del gioco al loro posto, con i loro muri
  let ospite = null;                       // { c, m (null finché non sono pronti), gruppo }
  const copie = new WeakMap(), originali = new WeakMap();      // muri dei monumenti portati qui
  const mare = ondeggia(new THREE.MeshLambertMaterial({ color: MARE, side: THREE.DoubleSide }), true);
  const locale = (c, x, z) => [(x - c.dx) / c.kx, z - c.dz];
  const togli = c => { for (const [chiave, t] of vive) if (t.c === c) butta(chiave, t); };
  const daRifare = c => { for (const t of vive.values()) if (t.c === c) t.vecchio = true; };
  function accogli(c) {
    const o = ospite = { c, m: null, gruppo: null, piani: null };
    traffico(c.strade);
    const monumentiPronti = prepara(c.id).then(async m => {
      if (!m || ospite !== o) return;
      const gruppo = new THREE.Group();
      gruppo.position.set(c.dx, c.base - base(), c.dz);
      gruppo.scale.x = c.kx;
      m.muri.strade((x, z) => suStrada(x * c.kx + c.dx, z + c.dz));
      await m.costruisci(gruppo, []);
      if (ospite !== o) return libera(gruppo);
      o.m = m;
      o.gruppo = gruppo;
      scene.add(gruppo);
      daRifare(c);                         // i tasselli si rifanno col terreno dei monumenti e senza le case che coprono
      cambiate();
    }).catch(e => {
      console.warn('monumenti', c.id, e);
      // un file non arrivato: si riprova (due volte), sennò restano le case qualunque al posto dei modelli
      if ((c.falliti = (c.falliti ?? 0) + 1) <= 2) setTimeout(() => { if (ospite === o) congeda(); }, 4000);
    });
    // dopo i monumenti, che cambiano il terreno su cui si misurano le opere
    monumentiPronti.then(() => ospite === o && apriPiani(o)).catch(e => console.warn('piani', c.id, e));
  }

  // ---- sottopassi e cavalcavia della città ospite: lo stesso meccanismo della città di partenza
  // (js/piani.js), nelle coordinate della città, con sotto il terreno dei suoi tasselli
  async function apriPiani(o) {
    const P = await caricaPiani(o.c.id);
    if (!P || ospite !== o) return;
    const c = o.c, su = c.base - base();
    const suolo = { quota: null, height: (x, z) => {
      const t = vive.get(`${c.id}:${Math.floor(x / c.lato)}_${Math.floor(z / c.lato)}`);
      return (t?.gruppo ? terraDi(t, x, z) : friuli.quota(x * c.kx + c.dx, z + c.dz)) - su;
    } };
    const piani = creaPiani(suolo, P.dati);
    for (const s of P.strade) {                          // i tratti in galleria
      const p = s.p.map(([x, z]) => [x * c.kx + c.dx, z + c.dz]), via = { ...s, p };
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], m = Math.max(6, s.w / 2 + 2);
        tratti.add(Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m, { s: via, a, b });
      }
    }
    o.piani = { piani, suolo, attesa: [...piani.opere], muri: new Map(), gruppo: new THREE.Group() };
    o.piani.gruppo.position.set(c.dx, su, c.dz);
    o.piani.gruppo.scale.x = c.kx;
    scene.add(o.piani.gruppo);
    daRifare(c);                                          // i tasselli si rifanno con gli scavi
    cambiate();
  }
  // muri e disegno di ogni opera quando tutto il suo terreno è montato
  function montaOpere() {
    const o = ospite, q = o?.piani;
    if (!q?.attesa.length) return;
    const c = o.c, su = c.base - base();
    const pronte = new Set(q.attesa.filter(op => op.pts.every(([x, z]) => {
      const t = vive.get(`${c.id}:${Math.floor(x / c.lato)}_${Math.floor(z / c.lato)}`);
      return t?.gruppo && !t.vecchio;
    })));
    if (!pronte.size) return;
    q.attesa = q.attesa.filter(op => !pronte.has(op));
    const raccolta = { add(x0, z0, x1, z1, w) {
      const copia = Object.assign([w[0] * c.kx + c.dx, w[1] + c.dz, w[2] * c.kx + c.dx, w[3] + c.dz],
        { quota: [w.quota[0] + su, w.quota[1] + su], opera: w.opera, solid: true, open: [], pigro: true });
      for (let u = Math.floor(Math.min(copia[0], copia[2]) / 20); u <= Math.floor(Math.max(copia[0], copia[2]) / 20); u++)
        for (let v = Math.floor(Math.min(copia[1], copia[3]) / 20); v <= Math.floor(Math.max(copia[1], copia[3]) / 20); v++) {
          const k = u * 100000 + v;
          if (!q.muri.has(k)) q.muri.set(k, []);
          q.muri.get(k).push(copia);
        }
    } };
    const strade = { near: (x, z, r) => [...tratti.near(x * c.kx + c.dx, z + c.dz, r)].map(t => ({ a: [...locale(c, ...t.a), ...locale(c, ...t.b)], road: t.s })) };
    q.suolo.quota = null;
    q.piani.muri(raccolta, strade, op => pronte.has(op));
    q.piani.disegna(q.gruppo, op => pronte.has(op));
  }
  function libera(gruppo) {
    scene.remove(gruppo);
    gruppo.traverse(o => {
      if (o.isInstancedMesh) o.dispose();
      if (!o.isMesh) return;
      o.geometry.dispose();
      for (const m of [o.material].flat()) { m.map?.dispose(); m.dispose(); }
    });
  }
  function congeda() {
    if (!ospite) return;
    if (ospite.gruppo) libera(ospite.gruppo);
    if (ospite.piani) libera(ospite.piani.gruppo);
    togli(ospite.c);
    ospite = null;
    traffico(null);
    cambiate();
  }

  // ---- l'indice della città: le vie si aggiungono una volta, per guidarci sopra
  function indice(c) {
    return c.indice ||= leggi(`data/prova-${c.id}/indice.json`).then(async d => {
      c.base = await leggi(`data/${c.id}.json`).then(g => g.terrain.base || 0);
      c.passo = d.passo; c.celle = d.celle; c.lato = d.passo * d.celle;
      c.tasselli = new Set(d.tasselli);
      c.strade = d.roads.map(([type, w, name, p]) => ({ type, w: w / 10, name, p: coppie(p).map(([x, z]) => [x * c.kx + c.dx, z + c.dz]) }));
      for (const s of c.strade)
        for (let i = 1; i < s.p.length; i++) {
          const a = s.p[i - 1], b = s.p[i], m = Math.max(6, s.w / 2 + 2);
          if (esiste((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;       // lì ci sono già quelle della città di partenza
          tratti.add(Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m, { s, a, b });
        }
      c.pronta = true;
    }).catch(e => { console.warn(c.id, e); setTimeout(() => { c.indice = null; }, 5000); });       // si riprova
  }

  const quotaDi = (t, x, z) => {
    const [lx, lz] = locale(t.c, x, z), su = t.c.base - base();
    const ponte = t.m?.piano?.(lx, lz);                      // un impalcato sopra il vuoto
    if (ponte !== undefined) return ponte + su;
    const q = ospite?.c === t.c ? ospite.piani : null;
    if (!q) return terraDi(t, lx, lz);
    const a = quota();                                       // su quale piano sta chi chiede
    q.suolo.quota = a == null ? null : a - su;
    const y = q.suolo.height(lx, lz) + su;
    q.suolo.quota = null;
    return y;
  };
  // il terreno di un tassello in un punto (nelle coordinate della città)
  const terraDi = (t, lx, lz) => {
    // gli stessi triangoli che si disegnano (maglia da 13 m), sennò le ruote finiscono sotto il suolo
    const c = t.c, n = c.celle + 1, OGNI = t.ogni, lati = c.celle / OGNI, p = c.passo * OGNI;
    const gx = Math.max(0, Math.min(lati - 0.001, (lx - t.i * c.lato) / p));
    const gz = Math.max(0, Math.min(lati - 0.001, (lz - t.j * c.lato) / p));
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, q = t.q;
    const a = q[j * OGNI * n + i * OGNI], b = q[j * OGNI * n + (i + 1) * OGNI], d = q[(j + 1) * OGNI * n + i * OGNI], e = q[(j + 1) * OGNI * n + (i + 1) * OGNI];
    return fx + fz <= 1 ? a + (b - a) * fx + (d - a) * fz : e + (d - e) * (1 - fx) + (b - e) * (1 - fz);
  };

  function disegna(c, nome, d) {
    const [i, j] = nome.split('_').map(Number);
    const su = c.base - base();
    const m = ospite?.c === c ? ospite.m : null, x0 = i * c.lato, z0 = j * c.lato;
    // il mare della città (non i laghetti in quota): sotto, il suolo scende
    const acque = !DI_MARE.includes(c.id) ? [] : d.areas.water.filter(anelli => {
      const r = anelli[0], quote = [];
      for (let k = 0; k < r.length; k += 2) {
        const u = Math.max(0, Math.min(c.celle, Math.round((r[k] / 10 - x0) / c.passo))), v = Math.max(0, Math.min(c.celle, Math.round((r[k + 1] / 10 - z0) / c.passo)));
        quote.push(d.quote[v * (c.celle + 1) + u] / 10 + c.base);
      }
      quote.sort((a, b) => a - b);
      // sotto una scogliera i punti di riva leggono il terreno alto: basta che il mare tocchi quota zero
      return quote[quote.length >> 2] <= 2 || quote[0] <= 0.2 && quote[quote.length >> 2] <= 8;
    });
    const bagnato = (x, z) => acque.some(anelli => anelli.reduce((si, r) => {
      for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2)
        if (r[a + 1] / 10 > z !== r[b + 1] / 10 > z && x < (r[b] - r[a]) / 10 * (z - r[a + 1] / 10) / ((r[b + 1] - r[a + 1]) / 10) + r[a] / 10) si = !si;
      return si;
    }, false));
    const q = Float32Array.from(d.quote, (v, k) => {
      const lx = x0 + k % (c.celle + 1) * c.passo, lz = z0 + Math.floor(k / (c.celle + 1)) * c.passo;
      let y = v / 10;
      if (acque.length && bagnato(lx, lz)) return -c.base - 1.5 + su;
      if (m) y = m.terreno(lx, lz, y) + (m.alza?.(lx, lz) ?? 0);
      return y + su;
    });
    const t = { c, i, j, q, m, ogni: m ? 1 : OGNI, case: [], caselle: [] };
    t.box = [x0 * c.kx + c.dx, z0 + c.dz, (x0 + c.lato) * c.kx + c.dx, z0 + c.lato + c.dz];
    const gruppo = t.gruppo = new THREE.Group();

    // il suolo: maglia da 13 m (6,5 nella città ospite) con le vie e il verde dipinti
    const ogni = t.ogni, n = c.celle / ogni, pos = [], uv = [], idx = [];
    const scavo = ospite?.c === c ? ospite.piani?.piani.scavo : null;
    for (let v = 0; v <= n; v++) for (let u = 0; u <= n; u++) {
      const x = (x0 + u * ogni * c.passo) * c.kx + c.dx, z = z0 + v * ogni * c.passo + c.dz;
      pos.push(x, t.q[v * ogni * (c.celle + 1) + u * ogni], z);
      uv.push(u / n, 1 - v / n);
    }
    // sotto un sottopasso il suolo si abbassa: le celle toccate dallo scavo si dividono in quattro per lato
    const FITTO = 4, fitte = [];
    for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) {
      const a = v * (n + 1) + u, b = a + n + 1;
      const dove = (fu, fv) => [x0 + (u + fu) * ogni * c.passo, z0 + (v + fv) * ogni * c.passo];
      if (scavo && [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]].some(([fu, fv]) => scavo(...dove(fu, fv)) > 0.02)) fitte.push({ a, b, dove });
      else idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    for (const { a, b, dove } of fitte) {
      const primo = pos.length / 3, y = k => pos[k * 3 + 1];
      const y00 = y(a), y10 = y(a + 1), y01 = y(b), y11 = y(b + 1);
      for (let j = 0; j <= FITTO; j++) for (let i = 0; i <= FITTO; i++) {
        const fu = i / FITTO, fv = j / FITTO, [lx, lz] = dove(fu, fv);
        const h = fu + fv <= 1 ? y00 + (y10 - y00) * fu + (y01 - y00) * fv : y11 + (y01 - y11) * (1 - fu) + (y10 - y11) * (1 - fv);
        pos.push(lx * c.kx + c.dx, h - scavo(lx, lz), lz + c.dz);
        uv.push((lx - x0) / c.lato, 1 - (lz - z0) / c.lato);
      }
      for (let j = 0; j < FITTO; j++) for (let i = 0; i < FITTO; i++) { const p = primo + j * (FITTO + 1) + i, s = p + FITTO + 1; idx.push(p, s, p + 1, p + 1, s, s + 1); }
    }
    const terra = new THREE.BufferGeometry();
    terra.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    terra.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    terra.setIndex(idx);
    terra.computeVertexNormals();
    const tela = document.createElement('canvas');
    tela.width = tela.height = telefono ? 256 : 512;
    const g = tela.getContext('2d');
    const porta = a => coppie(a).map(([x, z]) => [x * c.kx + c.dx, z + c.dz]);
    g.scale(tela.width / (c.lato * c.kx), tela.height / c.lato);
    g.translate(-t.box[0], -t.box[1]);
    g.fillStyle = '#77716a';
    g.fillRect(t.box[0], t.box[1], c.lato * c.kx, c.lato);
    // la campagna della carta, senza stacco; il selciato solo attorno alle case
    friuli.campagna(g, t.box[0], t.box[1], c.lato * c.kx, c.lato);
    campi?.()?.dipingi(g, t.box);
    if (!['lauzacco', 'talmassons', 'aquileia'].includes(c.id)) {
      g.strokeStyle = g.fillStyle = '#77716a';
      g.lineWidth = 60;
      g.lineJoin = 'round';
      for (const e of d.buildings) {
        g.beginPath();
        porta(e.r[0]).forEach(([x, z], k) => k ? g.lineTo(x, z) : g.moveTo(x, z));
        g.closePath();
        g.stroke();
        g.fill();
      }
    }
    for (const [chiave, colore] of [['sand', '#c9b48a'], ['field', '#87925a'], ['green', '#527040'], ['paved', '#8f867a'], ['pitch', '#8a5c48'], ['water', '#25486a']])
      for (const anelli of d.areas[chiave] ?? []) {
        g.fillStyle = colore;
        g.beginPath();
        for (const a of anelli) porta(a).forEach(([x, z], k) => k ? g.lineTo(x, z) : g.moveTo(x, z));
        g.fill('evenodd');
      }
    const quadro = new THREE.CanvasTexture(tela);
    quadro.colorSpace = THREE.SRGBColorSpace;
    const materiale = coltivi(new THREE.MeshLambertMaterial({ map: quadro }));
    materiale.userData.suolo = true;
    gruppo.add(new THREE.Mesh(terra, materiale));
    t.materiale = materiale;
    for (const anelli of acque) {
      const punti = anelli.map(a => porta(a).map(([x, z]) => new THREE.Vector2(x, z)));
      const tutti = punti.flat(), facce = THREE.ShapeUtils.triangulateShape(punti[0], punti.slice(1));
      const forma = new THREE.BufferGeometry();
      forma.setAttribute('position', new THREE.Float32BufferAttribute(tutti.flatMap(v => [v.x, -base(), v.y]), 3));
      forma.setIndex(facce.flatMap(([a, b, e]) => [a, e, b]));
      forma.computeVertexNormals();
      gruppo.add(new THREE.Mesh(forma, mare));
    }

    // attorno, una scarpata in giù: dove la carta sta un po' più bassa non si vede il vuoto
    const orlo = [], facce = [];
    for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const primo = orlo.length / 3;
      for (let a = 0; a <= n; a++) {
        const u = di ? (di < 0 ? 0 : n) : a, v = dj ? (dj < 0 ? 0 : n) : a, k = (v * (n + 1) + u) * 3;
        const x = pos[k], y = pos[k + 1], z = pos[k + 2];
        orlo.push(x, y, z, x, Math.min(y - 3, friuli.quota(x, z) - 1), z);
        if (a) { const b = primo + (a - 1) * 2; facce.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
      }
    }
    const scarpa = new THREE.BufferGeometry();
    scarpa.setAttribute('position', new THREE.Float32BufferAttribute(orlo, 3));
    scarpa.setIndex(facce);
    scarpa.computeVertexNormals();
    gruppo.add(new THREE.Mesh(scarpa, scarpata));
    // le vie: strisce vere e non dipinte, così i bordi restano netti anche da vicino
    const strisce = stradeDi(c, t);
    if (strisce) gruppo.add(new THREE.Mesh(strisce, vie));
    // le case: pareti e tetti, tutte in una forma sola
    // le finestre le disegna lo stesso materiale delle case della città di partenza: «muro» gli dice
    // dove sta il punto sulla parete (campate, piani)
    const p = [], col = [], nor = [], mur = [];
    const vertice = (x, y, z, nx, ny, nz, k, u = 0, v = -1) => { p.push(x, y, z); nor.push(nx, ny, nz); col.push(k.r, k.g, k.b); mur.push(u, v, i * 31 + j * 7 + 500); };
    d.buildings.forEach((e, numero) => {
      if (m?.coperto(coppie(e.r[0]))) return;                  // lì c'è il monumento
      const anelli = e.r.map(a => porta(a));
      const punti = anelli[0], xs = punti.map(q => q[0]), zs = punti.map(q => q[1]);
      if (esiste((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2)) return;
      const bordo = punti.map(q => quotaDi(t, ...q)).sort((a, b) => a - b);
      const h = e.h / 10, suolo = bordo[bordo.length >> 1], sotto = bordo[0] - 0.6;
      const cima = suolo + Math.max(2.6, h - e.s / 10 * 0.6);
      const muro = MURI[(numero * 7 + i * 3 + j + 800) % MURI.length], tetto = TETTI[(numero * 5 + 800) % TETTI.length];
      t.case.push({ anelli, rings: anelli.map(a => a.flat()), box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], sotto, suolo, h, e });
      anelli.forEach((a, buco) => {
        let area = 0;
        for (let k = 0; k < a.length; k++) { const q = a[k], r = a[(k + 1) % a.length]; area += q[0] * r[1] - r[0] * q[1]; }
        const verso = (area > 0) === !buco ? 1 : -1;
        for (let k = 0; k < a.length; k++) {
          let q = a[k], r = a[(k + 1) % a.length];
          const w = [q[0], q[1], r[0], r[1]];
          w.solid = true;
          for (let u = Math.floor(Math.min(q[0], r[0]) / 20); u <= Math.floor(Math.max(q[0], r[0]) / 20); u++)
            for (let v = Math.floor(Math.min(q[1], r[1]) / 20); v <= Math.floor(Math.max(q[1], r[1]) / 20); v++) {
              const n2 = u * 100000 + v;
              if (!muri.has(n2)) muri.set(n2, new Set());
              muri.get(n2).add(w);
              t.caselle.push([n2, w]);
            }
          if (verso < 0) [q, r] = [r, q];
          const dx = r[0] - q[0], dz = r[1] - q[1], l = Math.hypot(dx, dz);
          if (l < 0.05) continue;
          const nx = dz / l, nz = -dx / l;
          const campate = l < 2.2 ? 0 : Math.max(1, Math.round(l / 2.5)), piani = campate ? Math.max(1, Math.round((cima - suolo) / 3.1)) : -1;
          const giu = campate ? (sotto - suolo) / (cima - suolo) * piani : -1;
          for (const [pt, y, u, v] of [[q, sotto, 0, giu], [q, cima, 0, piani], [r, sotto, campate, giu], [r, sotto, campate, giu], [q, cima, 0, piani], [r, cima, campate, piani]])
            vertice(pt[0], y, pt[1], nx, 0, nz, muro, u, v);
        }
      });
      const f = e.t;
      for (let k = 0; k < f.length; k += 9) {
        let v = [0, 3, 6].map(o => [f[k + o] / 10 * c.kx + c.dx, cima + f[k + o + 1] / 10, f[k + o + 2] / 10 + c.dz]);
        const [A, B, C] = v;
        const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = C[0] - A[0], wy = C[1] - A[1], wz = C[2] - A[2];
        let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        const l = Math.hypot(nx, ny, nz);
        if (!l) continue;
        nx /= l; ny /= l; nz /= l;
        if (ny < 0) { v = [A, C, B]; nx = -nx; ny = -ny; nz = -nz; }
        for (const [x, y, z] of v) vertice(x, y, z, nx, ny, nz, tetto);
      }
    });
    if (p.length) {
      const forme = new THREE.BufferGeometry();
      forme.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      forme.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      forme.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      forme.setAttribute('muro', new THREE.Float32BufferAttribute(mur, 3));
      gruppo.add(new THREE.Mesh(forme, intonaco()));
    }
    // per la minimappa (js/prova-mappa.js): case e aree già nelle coordinate di qui
    t.carta = { case_: t.case.map(e => ({ p: e.anelli[0], box: e.box })),
      aree: ['green', 'paved', 'pitch', 'water'].flatMap(k => (d.areas[k] ?? []).map(anelli => [k, anelli.map(porta)])) };
    scene.add(gruppo);
    friuli.copri(t.box, true);
    return t;
  }

  // le vie del tassello, adagiate sul suo suolo: quelle della città e, dove i suoi dati non arrivano
  // (fra una città e l'altra), quelle della carta del Friuli, con la stessa larghezza e colore
  function stradeDi(c, t) {
    const [x0, z0, x1, z1] = t.box, pos = [], col = [], nor = [];
    const taglia = (ax, az, bx, bz) => {                 // il pezzo di tratto dentro il tassello
      let da = 0, a = 1;
      for (const [p, q] of [[ax - bx, ax - x0], [bx - ax, x1 - ax], [az - bz, az - z0], [bz - az, z1 - az]]) {
        if (!p) { if (q < 0) return null; continue; }
        if (p < 0) da = Math.max(da, q / p); else a = Math.min(a, q / p);
      }
      return da < a ? [ax + (bx - ax) * da, az + (bz - az) * da, ax + (bx - ax) * a, az + (bz - az) * a] : null;
    };
    const scavo = ospite?.c === c ? ospite.piani?.piani.scavo : null;
    const alto = (x, z) => { const [lx, lz] = locale(c, x, z); return terraDi(t, lx, lz) - (scavo?.(lx, lz) ?? 0); };
    const striscia = (ax, az, bx, bz, w, tinta, alzo) => {
      const l = Math.hypot(bx - ax, bz - az);
      if (l < 0.1) return;
      const ux = (bx - ax) / l, uz = (bz - az) / l, n = Math.ceil(l / 6), nx = -uz * w / 2, nz = ux * w / 2;
      let prima = null;
      for (let i = 0; i <= n; i++) {                     // un po' oltre i capi, sennò alle curve resta uno spicchio
        const s = i === 0 ? -w * 0.2 : i === n ? l + w * 0.2 : l * i / n, x = ax + ux * s, z = az + uz * s;
        const ora = [[x + nx, alto(x + nx, z + nz) + alzo, z + nz], [x - nx, alto(x - nx, z - nz) + alzo, z - nz]];
        if (prima) for (const v of [prima[0], ora[0], prima[1], prima[1], ora[0], ora[1]]) {
          pos.push(...v);
          col.push(tinta.r, tinta.g, tinta.b);
          nor.push(0, 1, 0);
        }
        prima = ora;
      }
    };
    const disegnata = (tratto, type, w) => {
      if (type <= 3) {
        striscia(...tratto, w + 2.6, tinte.cordolo, 0.1);
        striscia(...tratto, w, tinte.asfalto, 0.18);
      } else striscia(...tratto, w, type === 4 ? tinte.pietra : type === 7 ? tinte.ciclabile : tinte.viottolo, 0.14);
    };
    const citta = [];
    for (const s of c.strade)
      for (let i = 1; i < s.p.length; i++) {
        const tratto = taglia(...s.p[i - 1], ...s.p[i]);
        if (!tratto) continue;
        citta.push(tratto);
        disegnata(tratto, s.type, s.w);
      }
    const coperta = (x, z) => citta.some(([ax, az, bx, bz]) => {
      const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(x - ax - dx * u, z - az - dz * u) < 11;
    });
    for (const [ax, az, bx, bz, w] of friuli.nelRiquadro(t.box)) {
      const tratto = taglia(ax, az, bx, bz);
      if (!tratto) continue;
      const [px, pz, qx, qz] = tratto, n = Math.max(1, Math.ceil(Math.hypot(qx - px, qz - pz) / 12));
      let da = null;                                     // si tengono i pezzi dove la città non ha la via
      for (let i = 0; i <= n; i++) {
        const u = (i + 0.5) / n, manca = i < n && !coperta(px + (qx - px) * u, pz + (qz - pz) * u);
        if (manca) da ??= i / n;
        else if (da !== null) {
          const a = i / n;
          disegnata([px + (qx - px) * da, pz + (qz - pz) * da, px + (qx - px) * a, pz + (qz - pz) * a], 2, w);
          da = null;
        }
      }
    }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  }

  function butta(chiave, t) {
    vive.delete(chiave);
    if (!t.gruppo) return;
    scene.remove(t.gruppo);
    t.gruppo.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
    t.materiale.map.dispose();
    t.materiale.map.image.width = t.materiale.map.image.height = 0;
    t.materiale.dispose();
    for (const [n, w] of t.caselle) muri.get(n)?.delete(w);
    friuli.copri(t.box, false);
  }

  const distanza = (box, x, z) => Math.hypot(Math.max(box[0] - x, 0, x - box[2]), Math.max(box[1] - z, 0, z - box[3]));
  let inArrivo = false, dopo = 0;
  return {
    /** La quota del tassello che sta in (x, z), se c'è. */
    quota(x, z) {
      for (const t of vive.values()) if (t.gruppo && x >= t.box[0] && x < t.box[2] && z >= t.box[1] && z < t.box[3]) return quotaDi(t, x, z);
    },
    muri(x, z, r, out) {
      for (let u = Math.floor((x - r) / 20); u <= Math.floor((x + r) / 20); u++)
        for (let v = Math.floor((z - r) / 20); v <= Math.floor((z + r) / 20); v++)
          for (const w of muri.get(u * 100000 + v) ?? []) out.add(w);
      const { c, m, piani } = ospite ?? {}, q = quota();
      if (piani && q != null)                                // le sponde valgono solo alla quota di chi passa
        for (let u = Math.floor((x - r) / 20); u <= Math.floor((x + r) / 20); u++)
          for (let v = Math.floor((z - r) / 20); v <= Math.floor((z + r) / 20); v++)
            for (const w of piani.muri.get(u * 100000 + v) ?? []) if (q >= w.quota[0] && q <= w.quota[1]) out.add(w);
      if (m) for (const w of m.muri.near(...locale(c, x, z), r)) {
        let copia = copie.get(w);
        if (!copia) {
          copia = Object.assign([w[0] * c.kx + c.dx, w[1] + c.dz, w[2] * c.kx + c.dx, w[3] + c.dz], { solid: w.solid, step: w.step, disegno: w.disegno, casa: w.casa });
          copie.set(w, copia);
          originali.set(copia, w);
        }
        out.add(copia);
      }
    },
    /** Per i muri dei monumenti della città ospite: si passa? null se il muro non è loro. */
    passa(w, x, z) {
      if (w.opera !== undefined) return false;               // una sponda non diventa un passaggio
      const suo = originali.get(w);
      return suo && ospite?.m ? ospite.m.muri.passa(suo, ...locale(ospite.c, x, z)) ?? false : null;
    },
    get ospite() { return ospite && { id: ospite.c.id, pronta: !!ospite.m }; },
    case: () => [...vive.values()].flatMap(t => t.case ?? []),
    /** Per la minimappa: i tasselli montati e le vie delle città di cui fanno parte. */
    carta() {
      const montati = [...vive.values()].filter(t => t.gruppo);
      return { pezzi: montati.map(t => t.carta), strade: [...new Set(montati.map(t => t.c.strade))] };
    },
    /** Nome della città di cui si vedono i tasselli attorno a (x, z). */
    dove(x, z) {
      for (const t of vive.values()) if (t.gruppo && distanza(t.box, x, z) === 0) return LUOGHI[t.c.id].titolo;
      return '';
    },
    aggiorna(x, z, dt) {
      if ((dopo -= dt) > 0 || inArrivo) return;
      dopo = 0.12;
      // la città ospite: quella nei cui tasselli si sta arrivando; si lascia quando è lontana
      const vicinanza = c => {
        const [lx, lz] = locale(c, x, z);
        let d = Infinity;
        for (const nome of c.tasselli) {
          const [i, j] = nome.split('_').map(Number);
          d = Math.min(d, distanza([i * c.lato, j * c.lato, (i + 1) * c.lato, (j + 1) * c.lato], lx, lz));
        }
        return d;
      };
      if (ospite && vicinanza(ospite.c) > 2500) congeda();
      if (!ospite && !esiste(x, z)) {
        const c = citta.find(c => c.pronta && Math.hypot(x - c.dx, z - c.dz) < ACCENDI && vicinanza(c) < 400);
        if (c) accogli(c);
      }
      for (const [chiave, t] of vive) if (distanza(t.box, x, z) > VIA) { butta(chiave, t); cambiate(); }
      let primo = null;
      for (const c of citta) {
        if (Math.hypot(x - c.dx, z - c.dz) > ACCENDI) continue;
        if (!c.pronta) { indice(c); continue; }
        const lx = (x - c.dx) / c.kx, lz = z - c.dz;
        for (let i = Math.floor((lx - CARICA) / c.lato); i <= Math.floor((lx + CARICA) / c.lato); i++)
          for (let j = Math.floor((lz - CARICA) / c.lato); j <= Math.floor((lz + CARICA) / c.lato); j++) {
            const nome = `${i}_${j}`, chiave = `${c.id}:${nome}`;
            if (!c.tasselli.has(nome) || vive.has(chiave) && !vive.get(chiave).vecchio) continue;
            const box = [i * c.lato * c.kx + c.dx, j * c.lato + c.dz, (i + 1) * c.lato * c.kx + c.dx, (j + 1) * c.lato + c.dz];
            const d = distanza(box, x, z);
            // dove la città di partenza ha il suo tassello non se ne mette un altro sopra
            if (d <= CARICA && !esiste((box[0] + box[2]) / 2, (box[1] + box[3]) / 2) && (!primo || d < primo.d)) primo = { c, nome, chiave, d };
          }
      }
      if (!primo) return;
      inArrivo = true;
      leggi(`data/prova-${primo.c.id}/${primo.nome}.json`).then(d => {
        const prima = vive.get(primo.chiave), nuovo = disegna(primo.c, primo.nome, d);
        if (prima) butta(primo.chiave, prima);           // il vecchio si toglie quando c'è il nuovo: niente buchi
        vive.set(primo.chiave, nuovo);
        montaOpere();
        cambiate();
      })
        .catch(e => { console.warn(primo.chiave, e); vive.set(primo.chiave, { c: primo.c, box: [0, 0, 0, 0] }); })
        .finally(() => { inArrivo = false; });
    },
  };
}
