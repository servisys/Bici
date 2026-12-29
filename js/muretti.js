// Muri di sostegno continui lungo una linea spezzata. Prima erano una fila di blocchi staccati, ognuno
// orizzontale e alla sua quota: in pendenza e nelle curve restavano scalini e fessure. Qui i pezzi
// vicini hanno gli stessi vertici (angoli tagliati a metà) e la cima segue il terreno senza salti.

// spezza la linea in tratti lunghi al massimo "passo" metri
export function infittisci(punti, passo = 1.5) {
  const out = [punti[0]];
  for (let i = 1; i < punti.length; i++) {
    const [ax, az] = punti[i - 1], [bx, bz] = punti[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / passo));
    for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  return out;
}

// divide la linea dove "libero(x, z)" è falso (incroci, scale): restano i tratti con almeno due punti
export function tratti(punti, libero) {
  const out = [];
  let corrente = [];
  for (const p of punti) {
    if (libero(...p)) { corrente.push(p); continue; }
    if (corrente.length > 1) out.push(corrente);
    corrente = [];
  }
  if (corrente.length > 1) out.push(corrente);
  return out;
}

// media con i vicini: toglie i dentini di quota
export const liscia = (v, giri = 4) => {
  for (let g = 0; g < giri; g++) v = v.map((x, i) => (v[Math.max(0, i - 1)] + 2 * x + v[Math.min(v.length - 1, i + 1)]) / 4);
  return v;
};

// i due fili del muro: in ogni punto la sezione sta sulla bisettrice, così negli angoli non resta aperto
export function fili(punti, largo) {
  const dir = i => { const [ax, az] = punti[i], [bx, bz] = punti[i + 1], l = Math.hypot(bx - ax, bz - az) || 1; return [(bx - ax) / l, (bz - az) / l]; };
  return punti.map(([x, z], i) => {
    const a = dir(Math.max(0, i - 1)), b = dir(Math.min(punti.length - 2, i));
    let nx = -(a[1] + b[1]), nz = a[0] + b[0];
    const l = Math.hypot(nx, nz) || 1;
    nx /= l; nz /= l;
    const k = largo / 2 / Math.max(0.5, nx * -a[1] + nz * a[0]);
    return [[x + nx * k, z + nz * k], [x - nx * k, z - nz * k]];
  });
}

// basso[i] e alto[i]: quote del muro nel punto i
export function muroContinuo(mesh, punti, largo, basso, alto, colore) {
  const f = fili(punti, largo), P = (i, lato, y) => [f[i][lato][0], y, f[i][lato][1]];
  let s = 0;
  for (let i = 0; i + 1 < punti.length; i++) {
    const l = Math.hypot(punti[i + 1][0] - punti[i][0], punti[i + 1][1] - punti[i][1]);
    const u0 = s / 3, u1 = (s += l) / 3, v0 = (alto[i] - basso[i]) / 3, v1 = (alto[i + 1] - basso[i + 1]) / 3;
    for (const [da, a, lato] of [[i, i + 1, 0], [i + 1, i, 1]]) {
      const [ua, ub, va, vb] = da === i ? [u0, u1, v0, v1] : [u1, u0, v1, v0];
      mesh.quad(P(da, lato, basso[da]), P(a, lato, basso[a]), P(a, lato, alto[a]), P(da, lato, alto[da]), colore, [ua, 0, ub, 0, ub, vb, ua, va]);
    }
    mesh.quad(P(i, 1, alto[i]), P(i, 0, alto[i]), P(i + 1, 0, alto[i + 1]), P(i + 1, 1, alto[i + 1]), colore, [u0, 0, u0, 0.2, u1, 0.2, u1, 0]);
  }
  const n = punti.length - 1;
  mesh.quad(P(0, 1, basso[0]), P(0, 0, basso[0]), P(0, 0, alto[0]), P(0, 1, alto[0]), colore);
  mesh.quad(P(n, 0, basso[n]), P(n, 1, basso[n]), P(n, 1, alto[n]), P(n, 0, alto[n]), colore);
}
