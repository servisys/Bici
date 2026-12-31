// Solo per chi sviluppa (friuli.html?vivo=debug, in locale): pianta dall'alto, attorno a chi gioca,
// di muri, percorsi pedonali e delle auto, passanti con il loro stato (rossi se incastrati),
// personaggi, punti interattivi e zone delle missioni.
import { statoPassante } from '../passanti.js';

export function creaDebug() {
  const tela = Object.assign(document.createElement('canvas'), { width: 640, height: 640, id: 'vivo-debug' });
  tela.style.cssText = 'position:fixed;right:8px;bottom:8px;width:320px;height:320px;z-index:9;background:#10141ce6;border-radius:8px;pointer-events:none';
  document.body.append(tela);
  const g = tela.getContext('2d');
  let ultimo = 0;
  return {
    disegna({ vivo, citta, ride, traffico, oggetti }) {
      if (performance.now() - ultimo < 200) return;
      ultimo = performance.now();
      const s = 640 / 90, P = (x, z) => [320 + (x - ride.x) * s, 320 + (z - ride.z) * s];
      const linea = (a, colore, largo = 1) => { g.strokeStyle = colore; g.lineWidth = largo; g.beginPath(); g.moveTo(...P(a[0], a[1])); g.lineTo(...P(a[2], a[3])); g.stroke(); };
      const tondo = (x, z, r, colore, pieno = true) => { g.beginPath(); g.arc(...P(x, z), r * s, 0, 7); g[pieno ? 'fillStyle' : 'strokeStyle'] = colore; g[pieno ? 'fill' : 'stroke'](); };
      const scritta = (x, z, t, colore = '#fff') => { g.fillStyle = colore; g.font = '14px system-ui'; const [u, v] = P(x, z); g.fillText(t, u + 6, v - 4); };
      g.clearRect(0, 0, 640, 640);
      for (const w of citta.walls.near(ride.x, ride.z, 50)) linea(w, '#8a94a6');
      for (const [rete, colore] of [[traffico?.marcia, '#3c7a4a'], [traffico?.strade, '#3a62a0']])
        for (const e of rete?.attorno(ride.x, ride.z, 60) ?? []) linea([rete.nodi[e.a].x, rete.nodi[e.a].z, rete.nodi[e.b].x, rete.nodi[e.b].z], colore, 2);
      for (const o of traffico?.pedoni ?? []) {
        if (!o.vivo) continue;
        tondo(o.x, o.z, 0.45, o.inchiodato > 5 ? '#ff4040' : '#7ee0a0');
        if (Math.hypot(o.x - ride.x, o.z - ride.z) < 22) scritta(o.x, o.z, statoPassante(o));
      }
      for (const c of traffico?.mezzi ?? []) if (c.vivo) tondo(c.x, c.z, c.r, '#5ea0ff');
      for (const o of traffico?.fermi ?? []) tondo(o.x, o.z, o.r, '#c9a15a');
      for (const c of vivo.cose.cose.values()) {
        const p = c.dove ? c.dove() : c;
        if (!p || c.id === 'scendi') continue;
        tondo(p.x, p.z, c.raggio, '#ffd34d', false);
        scritta(p.x, p.z, c.id, '#ffd34d');
      }
      const sosta = vivo.punti?.sosta;
      if (sosta) tondo(sosta.x, sosta.z, sosta.raggio, '#ff7ad1', false);
      // corpi fisici: collider, massa, velocità (grigi se dormono) e porte con il loro cardine
      for (const c of oggetti?.fisica.corpi.values() ?? []) {
        tondo(c.x, c.z, c.r, c.statico ? '#8a6d4b' : c.dorme ? '#999' : '#ff9a3c', false);
        const v = Math.hypot(c.vx, c.vy, c.vz);
        scritta(c.x, c.z, `${c.id} ${c.massa} kg${v > 0.01 ? ` ${v.toFixed(1)} m/s` : ''}`, '#ffb070');
      }
      for (const p of oggetti?.fisica.porte.values() ?? []) {
        linea([p.x, p.z, ...oggetti.fisica.punta(p)], '#ff9a3c', 3);
        tondo(p.x, p.z, 0.1, '#ff4040');
      }
      tondo(ride.x, ride.z, 0.6, '#fff');
      g.fillStyle = '#fff'; g.font = '16px system-ui';
      g.fillText(`missione: ${vivo.missioni.stato('giro-udine')} · obiettivo: ${vivo.missioni.obiettivo()?.id ?? '-'}`, 10, 20);
    },
  };
}
