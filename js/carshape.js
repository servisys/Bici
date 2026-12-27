// La forma di un'auto ferma (parcheggi): è una delle carrozzerie del traffico, copiata
// triangolo per triangolo con il colore scelto. "paint" è il colore della carrozzeria.
import { formaAuto } from './traffico-modelli.js';

const forme = {};
export function carShape(mesh, paint, tipo = 'compatta') {
  const g = forme[tipo] ||= formaAuto(tipo);
  const P = g.attributes.position.array, C = g.attributes.color.array, T = g.attributes.tinta.array;
  const punto = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (let i = 0; i < T.length; i += 3)
    mesh.tri(punto(i), punto(i + 1), punto(i + 2), T[i] ? paint : { r: C[i * 3], g: C[i * 3 + 1], b: C[i * 3 + 2] });
}
