// La fisica degli oggetti vicini a chi gioca: gravità, urti, attrito, riposo, porte a cerniera.
// Solo conti (tools/test_fisica.mjs). Unità: metri, secondi, chili, assi del gioco (y in alto).
//
// È volutamente piccola: i corpi stanno dritti (si ruotano solo attorno alla verticale) e in pianta
// sono cerchi. I muri sono gli stessi segmenti che fermano chi cammina (city.walls), così non ci
// sono due collisioni che si contraddicono. Niente corpi inclinati né pile alte.
export const G = 9.81;
export const PASSO = 1 / 60;
const MASSIMI = 5;                       // passi per fotogramma: dopo una pausa non si recupera tutto
const RIPOSO = 0.03, ATTESA = 0.5;       // m/s e secondi per addormentarsi

// attrito (statico, dinamico) e rimbalzo di ogni materiale, rispetto a una pavimentazione asciutta
export const MATERIALI = {
  cartone: { statico: 0.55, dinamico: 0.45, rimbalzo: 0.12 },
  legno: { statico: 0.6, dinamico: 0.45, rimbalzo: 0.18 },
  metallo: { statico: 0.4, dinamico: 0.3, rimbalzo: 0.35 },
  pietra: { statico: 0.8, dinamico: 0.7, rimbalzo: 0.05 },
};

export class Mondo {
  // suolo(x, z) → quota; muri(x, z, r) → segmenti [ax, az, bx, bz]; aderenza(x, z) → 1 = asciutto
  constructor({ suolo = () => 0, muri = () => [], aderenza = () => 1 } = {}) {
    Object.assign(this, { suolo, muri, aderenza });
    this.corpi = new Map();
    this.porte = new Map();
    this.resto = 0;
    this.passi = 0;
    this.urti = 0;
  }

  aggiungi({ id, tipo, x, z, y, angolo = 0, r, h, massa, materiale = 'legno', statico = false, rotola = false }) {
    if (!id || !(r > 0) || !(h > 0) || !(massa > 0) || !MATERIALI[materiale]) throw new Error(`corpo non valido: ${id}`);
    const c = { id, tipo, x, z, y: y ?? this.suolo(x, z), angolo, r, h, massa, materiale, statico, rotola,
      vx: 0, vy: 0, vz: 0, giro: 0, quiete: 0, dorme: true, portato: false, rotolato: 0 };
    c.prima = { x: c.x, y: c.y, z: c.z, angolo };
    this.corpi.set(id, c);                  // lo stesso id si sostituisce: niente doppioni
    if (!statico && c.y > this.appoggio(c) + 0.005) c.dorme = false;
    return c;
  }

  porta({ id, x, z, chiusa, largo = 1.2, alto = 1.1, massa = 25, max = 1.9, angolo = 0 }) {
    const p = { id, x, z, chiusa, largo, alto, massa, max, angolo, w: 0, meta: null, prima: angolo };
    this.porte.set(id, p);
    return p;
  }

  sveglia(c) { if (!c.statico) c.dorme = false, c.quiete = 0; }
  svegliaTutti() { for (const c of this.corpi.values()) this.sveglia(c); }

  // il piano su cui si appoggia: il suolo, o la faccia alta del corpo che ha sotto
  appoggio(c) {
    let y = this.suolo(c.x, c.z);
    for (const o of this.corpi.values()) {
      if (o === c || o.portato) continue;
      const cima = o.y + o.h;
      if (cima > y && c.y >= cima - 0.08 && Math.hypot(c.x - o.x, c.z - o.z) < o.r) y = cima;
    }
    return y;
  }

  // ---- un fotogramma: passi fissi, il resto si tiene per il disegno (vedi vista)
  aggiorna(dt) {
    this.resto = Math.min(this.resto + Math.max(0, dt), PASSO * MASSIMI);
    let n = 0;
    for (; this.resto >= PASSO - 1e-9; this.resto -= PASSO, n++) this.passo(PASSO);
    return n;
  }

  // dove disegnare un corpo: fra il passo di prima e l'ultimo
  vista(c) {
    const k = Math.max(0, Math.min(1, this.resto / PASSO)), a = c.prima;
    return { x: a.x + (c.x - a.x) * k, y: a.y + (c.y - a.y) * k, z: a.z + (c.z - a.z) * k, angolo: a.angolo + (c.angolo - a.angolo) * k };
  }

  passo(dt) {
    this.passi++;
    const svegli = [];
    for (const c of this.corpi.values()) {
      c.prima.x = c.x; c.prima.y = c.y; c.prima.z = c.z; c.prima.angolo = c.angolo;
      if (!c.statico && !c.portato && !c.dorme) svegli.push(c);
    }
    for (const c of svegli) this.muovi(c, dt);
    for (const c of svegli) for (const o of this.corpi.values()) if (o !== c && !o.portato) this.urtoFra(c, o);
    for (const c of svegli) this.riposa(c, dt);
    for (const p of this.porte.values()) this.muoviPorta(p, dt);
  }

  muovi(c, dt) {
    c.vy -= G * dt;
    // chi va svelto fa più passi corti: non salta oltre un muro sottile
    const n = Math.max(1, Math.min(12, Math.ceil(Math.hypot(c.vx, c.vz) * dt / (c.r * 0.5))));
    for (let i = 0; i < n; i++) {
      c.x += c.vx * dt / n;
      c.z += c.vz * dt / n;
      this.muriContro(c);
    }
    c.y += c.vy * dt;
    c.angolo += c.giro * dt;
    const piano = this.appoggio(c);
    if (c.y > piano) return;
    const m = MATERIALI[c.materiale];
    c.y = piano;
    if (c.vy < -1.2) c.vy *= -m.rimbalzo, this.urti++;
    else c.vy = 0;
    // a terra: attrito statico (sotto la soglia si ferma) e dinamico
    const k = this.aderenza(c.x, c.z), v = Math.hypot(c.vx, c.vz);
    const freno = c.rotola ? 0.06 * G : m.dinamico * k * G;
    if (v <= (c.rotola ? 0.05 : m.statico * k * G * dt)) c.vx = c.vz = 0;
    else {
      const resta = Math.max(0, v - freno * dt) / v;
      c.vx *= resta;
      c.vz *= resta;
      if (c.rotola) c.rotolato += v * dt / c.r;
    }
    c.giro *= Math.max(0, 1 - 6 * dt);
  }

  muriContro(c) {
    const e = MATERIALI[c.materiale].rimbalzo;
    for (const [ax, az, bx, bz] of this.muri(c.x, c.z, c.r)) {
      const q = vicino(c.x, c.z, ax, az, bx, bz);
      if (q.d >= c.r || q.d < 1e-6) continue;
      const nx = (c.x - q.x) / q.d, nz = (c.z - q.z) / q.d;
      c.x += nx * (c.r - q.d);
      c.z += nz * (c.r - q.d);
      const vn = c.vx * nx + c.vz * nz;
      if (vn < 0) c.vx -= (1 + e) * vn * nx, c.vz -= (1 + e) * vn * nz, this.urti++;
    }
  }

  // due corpi che si compenetrano in pianta e in altezza: si separano in ragione delle masse
  urtoFra(c, o) {
    if (c.y >= o.y + o.h - 0.08 || o.y >= c.y + c.h - 0.08) return;      // uno sopra l'altro
    let dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz);
    const dentro = c.r + o.r - d;
    if (dentro <= 0) return;
    if (d < 1e-6) dx = 1, dz = 0, d = 1;
    const nx = dx / d, nz = dz / d;
    const ic = 1 / c.massa, io = o.statico ? 0 : 1 / o.massa, tot = ic + io;
    c.x += nx * dentro * ic / tot; c.z += nz * dentro * ic / tot;
    if (io) o.x -= nx * dentro * io / tot, o.z -= nz * dentro * io / tot;
    const vn = (c.vx - o.vx) * nx + (c.vz - o.vz) * nz;
    if (vn >= 0) return;
    const j = -(1 + Math.min(MATERIALI[c.materiale].rimbalzo, MATERIALI[o.materiale].rimbalzo)) * vn / tot;
    c.vx += j * ic * nx; c.vz += j * ic * nz;
    if (io) o.vx -= j * io * nx, o.vz -= j * io * nz, this.sveglia(o);
    this.urti++;
  }

  riposa(c, dt) {
    const fermo = Math.hypot(c.vx, c.vz) < RIPOSO && Math.abs(c.vy) < 0.2 && c.y - this.appoggio(c) < 0.005;
    c.quiete = fermo ? c.quiete + dt : 0;
    if (c.quiete > ATTESA) c.dorme = true, c.vx = c.vy = c.vz = c.giro = 0;
  }

  // ---- chi gioca (o il suo mezzo) contro gli oggetti: un cerchio comandato da fuori.
  // Restituisce di quanto va spostato lui: tutto contro un corpo fisso, in parte contro uno mobile
  spingi({ x, y, z, r, massa, vx = 0, vz = 0, alto = 1.7 }) {
    const out = { x: 0, z: 0 };
    for (const c of this.corpi.values()) {
      if (c.portato || y >= c.y + c.h - 0.05 || c.y >= y + alto) continue;
      let dx = c.x - x - out.x, dz = c.z - z - out.z, d = Math.hypot(dx, dz);
      const dentro = r + c.r - d;
      if (dentro <= 0.001) continue;          // appena a contatto non si sveglia
      if (d < 1e-6) dx = 1, dz = 0, d = 1;
      const nx = dx / d, nz = dz / d;
      const quota = c.statico ? 0 : massa / (massa + c.massa);     // quanta parte si sposta il corpo
      out.x -= nx * dentro * (1 - quota);
      out.z -= nz * dentro * (1 - quota);
      if (c.statico) continue;
      this.sveglia(c);
      c.x += nx * dentro * quota; c.z += nz * dentro * quota;
      this.muriContro(c);
      const vn = (vx - c.vx) * nx + (vz - c.vz) * nz;
      if (vn > 0) {
        const j = (1 + MATERIALI[c.materiale].rimbalzo) * vn * quota;
        c.vx += j * nx; c.vz += j * nz;
        if (vn > 3) c.vy = Math.min(3, vn * 0.25), this.urti++;       // colpo forte: salta un poco
        c.giro += (nx * vz - nz * vx) * quota * 0.6;
      }
    }
    for (const p of this.porte.values()) this.spingiPorta(p, { x: x + out.x, z: z + out.z, r, vx, vz, massa }, out);
    return out;
  }

  // un colpo dato con le mani: velocità aggiunta = impulso / massa
  impulso(c, ix, iz) {
    if (c.statico) return false;
    this.sveglia(c);
    c.vx += ix / c.massa;
    c.vz += iz / c.massa;
    return true;
  }

  // ---- porte e cancelli: ruotano attorno alla cerniera, fra -max e max (0 = chiusa)
  punta(p, angolo = p.angolo) {
    const a = p.chiusa + angolo;
    return [p.x + Math.sin(a) * p.largo, p.z + Math.cos(a) * p.largo];
  }

  // si apre dalla parte opposta a chi la apre ("chi": { x, z }), così non gli sbatte addosso
  apri(id, si, chi) {
    const p = this.porte.get(id);
    if (!p) return;
    const [bx, bz] = this.punta(p, 0), a = p.chiusa;
    const davanti = chi ? (chi.x - (p.x + bx) / 2) * Math.cos(a) - (chi.z - (p.z + bz) / 2) * Math.sin(a) : -1;
    p.meta = si ? (davanti > 0 ? -p.max : p.max) : 0;
  }

  muoviPorta(p, dt) {
    p.prima = p.angolo;
    if (p.meta !== null) {
      // chi la apre o chiude: una coppia che la porta a destinazione senza sbattere
      p.w += ((p.meta - p.angolo) * 14 - p.w * 7) * dt;
      if (Math.abs(p.meta - p.angolo) < 0.01 && Math.abs(p.w) < 0.05) p.angolo = p.meta, p.w = 0, p.meta = null;
    } else p.w *= Math.max(0, 1 - 2.2 * dt);        // attrito del cardine
    p.angolo += p.w * dt;
    if (Math.abs(p.angolo) > p.max) p.angolo = Math.sign(p.angolo) * p.max, p.w = 0;
  }

  spingiPorta(p, chi, out) {
    const [bx, bz] = this.punta(p), q = vicino(chi.x, chi.z, p.x, p.z, bx, bz);
    const R = chi.r + 0.05;
    if (q.d >= R || q.d < 1e-6) return;
    const nx = (chi.x - q.x) / q.d, nz = (chi.z - q.z) / q.d, dentro = R - q.d;
    // direzione in cui si muove il punto toccato quando l'angolo cresce
    const a = p.chiusa + p.angolo, tx = Math.cos(a), tz = -Math.sin(a);
    const braccio = Math.max(0.25, q.t * p.largo), verso = -(nx * tx + nz * tz);
    const cede = chi.massa / (chi.massa + p.massa / 3 * (p.largo / braccio) ** 2);
    const prima = p.angolo;
    p.angolo = Math.max(-p.max, Math.min(p.max, p.angolo + verso * dentro * cede / braccio));
    const fatto = Math.abs((p.angolo - prima) * braccio * verso);
    if (p.angolo !== prima) p.meta = null, p.w = (p.angolo - prima) * 8;
    const resta = Math.max(0, dentro - fatto);
    out.x += nx * resta;
    out.z += nz * resta;
  }
}

function vicino(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0;
  const qx = ax + dx * t, qz = az + dz * t;
  return { x: qx, z: qz, d: Math.hypot(x - qx, z - qz), t };
}
