// La maglia del suolo dei tasselli: quanto è fitta, e come si cuciono i bordi fra tasselli di passo
// diverso. Senza cuciture il lato fitto segue il terreno e quello rado tira dritto, e fra i due si
// apre una fessura (fino a 74 cm a Udine). Si prova con tools/test_mondo.mjs.
import { DIVISE } from './maglia.js';
export const CHUNK = 250, CELLE = 10;

const tocca = (city, i, j, b) => (i + 1) * CHUNK > b.x0 && i * CHUNK < b.x1 && (j + 1) * CHUNK > b.z0 && j * CHUNK < b.z1;

export const scavato = (city, i, j) => !!city.piani?.nel(i * CHUNK, j * CHUNK, (i + 1) * CHUNK, (j + 1) * CHUNK).some(o => o.sotto);

// Quante celle per lato ha il tassello (10 = celle di 25 m, quelle del terreno)
export function passo(city, i, j) {
  // attorno a Piazza Libertà la maglia è fitta, per il piano strada ai piedi del terrapieno
  const fitte = city.gorge?.box ? [city.gorge.box] : city.fitte ?? (city.fine ? [city.fine] : []);
  const deep = fitte.some(b => tocca(city, i, j, b));
  const udine = city.luogo === 'udine';
  // allo stadio il terreno scende verso il campo: maglia fitta anche lì
  const stadio = udine && i >= -12 && i <= -11 && j >= -9 && j <= -8;
  // sulla salita al Castello, maglia ancora più fitta
  const n = stadio ? 100 : udine && (i === 0 || i === -1) && j === -1 ? 200 : deep ? (city.gorge ? 125 : 50) : udine && i >= -1 && i <= 0 && j >= -1 && j <= 0 ? 100 : CELLE;
  return scavato(city, i, j) ? Math.max(n, 125) : n;       // lo scavo dei sottopassi vuole la maglia fitta
}

// Dove stanno i vertici del tassello (i, j) lungo un suo lato: metri da 0 a 250.
// lato: 'o' ovest, 'e' est, 'n' nord, 's' sud
export function nodiLato(city, i, j, lato) {
  const n = passo(city, i, j), out = [0];
  if (n === CELLE && city.divise) {
    const i0 = i * CELLE, j0 = j * CELLE;
    for (let k = 0; k < CELLE; k++) {
      const a = lato === 'o' ? i0 : lato === 'e' ? i0 + CELLE - 1 : i0 + k;
      const b = lato === 'n' ? j0 : lato === 's' ? j0 + CELLE - 1 : j0 + k;
      const m = city.divise.has(a * 100000 + b) ? DIVISE : 1;
      for (let s = 1; s <= m; s++) out.push((k + s / m) * CHUNK / CELLE);
    }
  } else for (let k = 1; k <= n; k++) out.push(k * CHUNK / n);
  return out;
}

export const DIRIMPETTO = { o: [-1, 0, 'e'], e: [1, 0, 'o'], n: [0, -1, 's'], s: [0, 1, 'n'] };

// Cuce i bordi del tassello: aggiunge i vertici che ha solo il vicino e mette tutti quelli di bordo
// alla stessa quota dai due lati. pos, uv, idx sono array normali e vengono modificati; torna idx.
export function cuci(city, i, j, pos, uv, idx) {
  const x0 = i * CHUNK, z0 = j * CHUNK, mio = scavato(city, i, j);
  const extra = {}, quota = {};
  for (const [lato, [di, dj, suo]] of Object.entries(DIRIMPETTO)) {
    const ci = mio || scavato(city, i + di, j + dj);
    quota[lato] = (x, z) => city.ground(x, z) - (ci ? city.piani.scavo(x, z) : 0);
    const miei = nodiLato(city, i, j, lato);
    extra[lato] = nodiLato(city, i + di, j + dj, suo).filter(s => miei.every(m => Math.abs(m - s) > 0.01));
  }
  // su che lato sta un vertice, e a che metro
  const su = v => {
    const x = pos[3 * v] - x0, z = pos[3 * v + 2] - z0, out = [];
    if (Math.abs(x) < 0.01) out.push(['o', z]);
    if (Math.abs(x - CHUNK) < 0.01) out.push(['e', z]);
    if (Math.abs(z) < 0.01) out.push(['n', x]);
    if (Math.abs(z - CHUNK) < 0.01) out.push(['s', x]);
    return out;
  };
  for (let v = 0; v < pos.length / 3; v++)
    for (const [lato] of su(v)) pos[3 * v + 1] = quota[lato](pos[3 * v], pos[3 * v + 2]);
  if (Object.values(extra).every(l => !l.length)) return idx;

  const nodi = new Map();
  const aggiungi = (x, z, y) => {
    const k = `${x.toFixed(2)},${z.toFixed(2)}`;
    let v = nodi.get(k);
    if (v === undefined) { nodi.set(k, v = pos.length / 3); pos.push(x, y, z); uv.push((x - x0) / CHUNK, (z - z0) / CHUNK); }
    return v;
  };
  // i vertici da mettere fra a e b, nell'ordine da a verso b
  const fra = (a, b) => {
    for (const [lato, sa] of su(a)) {
      const altro = su(b).find(([l]) => l === lato);
      if (!altro) continue;
      const sb = altro[1];
      return extra[lato].filter(s => s > Math.min(sa, sb) + 0.01 && s < Math.max(sa, sb) - 0.01)
        .sort((p, q) => sa < sb ? p - q : q - p)
        .map(s => {
          const x = lato === 'o' ? x0 : lato === 'e' ? x0 + CHUNK : x0 + s, z = lato === 'n' ? z0 : lato === 's' ? z0 + CHUNK : z0 + s;
          return aggiungi(x, z, quota[lato](x, z));
        });
    }
    return [];
  };
  const out = [];
  for (let t = 0; t < idx.length; t += 3) {
    const tri = [idx[t], idx[t + 1], idx[t + 2]];
    const lati = [0, 1, 2].map(k => fra(tri[k], tri[(k + 1) % 3]));
    if (lati.every(l => !l.length)) { out.push(...tri); continue; }
    const giro = tri.flatMap((v, k) => [v, ...lati[k]]);
    const spezzati = [0, 1, 2].filter(k => lati[k].length);
    let centro, salta;
    if (spezzati.length === 1) { centro = tri[(spezzati[0] + 2) % 3]; }        // ventaglio dal vertice opposto
    else {
      // due lati di bordo (angolo del tassello): ventaglio dal mezzo del terzo lato
      const k = [0, 1, 2].find(k => !lati[k].length) ?? 0, a = tri[k], b = tri[(k + 1) % 3];
      const x = (pos[3 * a] + pos[3 * b]) / 2, z = (pos[3 * a + 2] + pos[3 * b + 2]) / 2;
      centro = aggiungi(x, z, (pos[3 * a + 1] + pos[3 * b + 1]) / 2);
      giro.splice(giro.indexOf(a) + 1, 0, centro);
    }
    for (let k = 0; k < giro.length; k++) {
      const a = giro[k], b = giro[(k + 1) % giro.length];
      salta = a === centro || b === centro;
      if (!salta) out.push(centro, a, b);
    }
  }
  return out;
}
