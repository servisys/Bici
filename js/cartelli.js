// I nomi sulla carta del Friuli. Se si mostrano tutti, da terra finiscono in fila
// sull'orizzonte uno sopra l'altro: restano i luoghi vicini e pochi riferimenti
// lontani per orientarsi, mai sovrapposti. Il numero non cresce con i luoghi.
import * as THREE from '../vendor/three.module.min.js';

const TOTALE = 7;                                       // sullo schermo, in tutto
const MASSIMO = { citta: 4, lontana: 3, paese: 3, estero: 1 };
const VICINO = { citta: 20000, paese: 6000, estero: 25000 };   // metri
const RIFERIMENTI = ['Udine', 'Trieste', 'Pordenone', 'Gorizia', 'Tolmezzo', 'Tarvisio'];
const ORDINE = ['citta', 'lontana', 'paese', 'estero'];
const punto = new THREE.Vector3();

// "cartelli": { sprite, nome, tipo: 'citta' | 'paese' | 'estero' }
export function scegliCartelli(camera, larghezza, altezza, x, z, cartelli) {
  camera.updateMatrixWorld();
  const P = camera.projectionMatrix.elements, candidati = [];
  for (const c of cartelli) {
    const s = c.sprite, d = Math.hypot(s.position.x - x, s.position.z - z);
    let gruppo = c.tipo;
    if (d > VICINO[gruppo]) {
      if (gruppo !== 'citta' || !RIFERIMENTI.includes(c.nome)) gruppo = null;
      else gruppo = 'lontana';
    }
    punto.copy(s.position).project(camera);
    const inVista = gruppo && punto.z > -1 && punto.z < 1 && Math.abs(punto.x) < 1 && Math.abs(punto.y) < 1;
    if (!inVista) { s.visible = false; continue; }
    // riquadro sullo schermo, in pixel (i cartelli non rimpiccioliscono con la distanza)
    const w = s.scale.x * P[0] * larghezza / 2, h = s.scale.y * P[5] * altezza / 2;
    const cx = (punto.x + 1) * larghezza / 2, base = (1 - punto.y) * altezza / 2;
    // fra pari vince il più vicino; chi è già scritto resta un po' favorito, per non lampeggiare
    // (i riferimenti lontani vanno nell'ordine dell'elenco: prima i capoluoghi)
    const peso = (gruppo === 'lontana' ? RIFERIMENTI.indexOf(c.nome) * 1e4 + d / 100 : d) * (s.visible ? 0.8 : 1);
    candidati.push({ s, gruppo, peso, sx: cx - w / 2 - 14, dx: cx + w / 2 + 14, su: base - h - 6, giu: base + 6 });
  }
  candidati.sort((a, b) => ORDINE.indexOf(a.gruppo) - ORDINE.indexOf(b.gruppo) || a.peso - b.peso);
  const presi = [], conta = {};
  for (const c of candidati) {
    c.s.visible = presi.length < TOTALE && (conta[c.gruppo] || 0) < MASSIMO[c.gruppo]
      && !presi.some(p => c.sx < p.dx && c.dx > p.sx && c.su < p.giu && c.giu > p.su);
    if (!c.s.visible) continue;
    presi.push(c);
    conta[c.gruppo] = (conta[c.gruppo] || 0) + 1;
  }
}
