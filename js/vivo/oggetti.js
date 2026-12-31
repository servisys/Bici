// Gli oggetti fisici a schermo: li crea dai dati, li disegna dove li mette la fisica (fisica.js),
// li fa raccogliere, portare, lasciare, appoggiare, spingere, e apre il cancelletto. Lo stato che
// resta (dove sono, porta aperta o no) va nel salvataggio; le mesh si buttano con la città.
import * as THREE from '../../vendor/three.module.min.js';
import { quotaPiedi } from '../piedi.js';
import { cima } from '../ingombri.js';
import { oggi } from '../meteo.js';
import { Mondo } from './fisica.js';
import { fondoIn, aderenza } from './superfici.js';
import { percorribile } from './mondo.js';
import { OGGETTI, PORTE, TIPI_OGGETTO, PORTABILE } from './oggetti-dati.js';

const LONTANO = 70;                      // oltre, gli oggetti non si simulano

const colore = c => new THREE.MeshLambertMaterial({ color: c });
function pezzo(gruppo, geometria, materiale, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometria, materiale);
  m.position.set(x, y, z);
  m.castShadow = true;
  gruppo.add(m);
  return m;
}

// l'origine di ogni modello è al piede, come il corpo nella fisica
function modello(t) {
  const g = new THREE.Group(), m = colore(t.colore), { r, h } = t;
  const cassa = (w, a, p, x, y, z, mat = m) => pezzo(g, new THREE.BoxGeometry(w, a, p), mat, x, y, z);
  if (t.forma === 'cilindro') {
    const c = pezzo(g, new THREE.CylinderGeometry(r, r, h, 10), m, 0, r, 0);
    c.rotation.z = Math.PI / 2;           // sdraiata, rotola
    g.userData.rotola = c;
  } else if (t.forma === 'panchina') {
    for (const x of [-0.5, 0.5]) cassa(0.08, h - 0.08, 0.4, x, (h - 0.08) / 2, 0, colore('#3a4046'));
    cassa(1.2, 0.08, 0.46, 0, h - 0.04, 0);
    cassa(1.2, 0.34, 0.07, 0, h + 0.24, -0.22);
  } else if (t.forma === 'tavolino') {
    pezzo(g, new THREE.CylinderGeometry(r, r, 0.05, 16), m, 0, h - 0.025, 0);
    pezzo(g, new THREE.CylinderGeometry(0.04, 0.04, h - 0.05, 8), m, 0, (h - 0.05) / 2, 0);
    pezzo(g, new THREE.CylinderGeometry(0.22, 0.24, 0.04, 12), m, 0, 0.02, 0);
  } else {
    const l = r * 1.55;                   // il lato di una scatola sta dentro il suo cerchio
    cassa(l, h, l, 0, h / 2, 0);
    // il pacco della missione è rosso col nastro bianco a croce: non si scambia con le scatole
    if (t.forma === 'pacco') {
      cassa(l + 0.01, h + 0.01, 0.07, 0, h / 2, 0, colore('#f4f1ea'));
      cassa(0.07, h + 0.012, l + 0.012, 0, h / 2, 0, colore('#f4f1ea'));
    }
  }
  return g;
}

function cancello(largo, alto) {
  const g = new THREE.Group(), legno = colore('#6a4a2c'), palo = colore('#3a4046');
  const anta = new THREE.Group();
  g.add(anta);
  for (const y of [0.25, 0.6, 0.95]) pezzo(anta, new THREE.BoxGeometry(0.05, 0.1, largo - 0.1), legno, 0, y, largo / 2);
  for (let z = 0.12; z < largo; z += 0.22) pezzo(anta, new THREE.BoxGeometry(0.04, alto - 0.1, 0.07), legno, 0, alto / 2, z);
  for (const z of [-0.05, largo + 0.08]) pezzo(g, new THREE.BoxGeometry(0.1, alto + 0.15, 0.1), palo, 0, (alto + 0.15) / 2, z);
  g.userData.anta = anta;
  return g;
}

export class Oggetti {
  // punti: quelli dell'area, già posati; salvati: missioni.dati.mondo
  constructor(city, radice, punti, salvati) {
    Object.assign(this, { city, radice, salvati, portato: null, sporco: false, tempo: 0, conto: 0 });
    const suolo = (x, z) => quotaPiedi(city, x, z);
    this.fisica = new Mondo({
      suolo,
      // gli stessi muri di chi cammina; quelli dove non si vede niente non fermano (js/ingombri.js)
      muri: (x, z, r) => [...city.walls.near(x, z, r)].filter(w => !w.step && !city.inOpening(w, x, z) && cima(w, x, z) > suolo(x, z) + 0.05),
      aderenza: (x, z) => aderenza(fondoIn(city, x, z), Math.max(oggi.bagnato, oggi.neve)),
    });
    this.mesh = new Map();
    this.porte = new Map();
    const dove = (p, avanti, lato) => percorribile(city, punti[p].x + lato, punti[p].z + avanti, 0.7);
    for (const o of OGGETTI) {
      const t = TIPI_OGGETTO[o.tipo];
      let q = o.sopra ? this.fisica.corpi.get(o.sopra) : dove(o.punto, o.avanti, o.lato);
      if (!q) continue;
      const s = !t.statico && salvati.oggetti?.[o.id];
      this.crea(o.id, o.tipo, s ? { x: s[0], y: s[1], z: s[2], angolo: s[3] } : { x: q.x, z: q.z, y: o.sopra ? q.y + q.h : undefined });
    }
    for (const d of PORTE) {
      const q = dove(d.punto, d.avanti, d.lato);
      if (!q) continue;
      const p = this.fisica.porta({ id: d.id, x: q.x - d.largo / 2, z: q.z, chiusa: Math.PI / 2, largo: d.largo, angolo: salvati.porte?.[d.id] || 0 });
      const g = cancello(d.largo, p.alto);
      g.position.set(p.x, suolo(p.x, p.z), p.z);
      radice.add(g);
      this.porte.set(d.id, g);
    }
  }

  crea(id, tipo, posa) {
    const t = TIPI_OGGETTO[tipo];
    const c = this.fisica.aggiungi({ id, tipo, ...posa, r: t.r, h: t.h, massa: t.massa, materiale: t.materiale, statico: !!t.statico, rotola: !!t.rotola });
    if (!this.mesh.has(id)) {
      const m = modello(t);
      this.radice.add(m);
      this.mesh.set(id, m);
    }
    return c;
  }

  corpo(id) { return this.fisica.corpi.get(id); }
  get inMano() { return this.portato && this.corpo(this.portato); }
  portabile(c) { return !c.statico && c.massa <= PORTABILE; }
  nome(c) { return TIPI_OGGETTO[c.tipo].nome; }

  raccogli(id) {
    const c = this.corpo(id);
    if (!c || this.portato || !this.portabile(c)) return false;
    this.portato = id;
    c.portato = true;
    this.fisica.svegliaTutti();           // quello che ci stava sopra cade
    return true;
  }

  // lasciare: cade da dove sta, con la velocità di chi lo portava
  lascia(vx = 0, vz = 0) {
    const c = this.inMano;
    if (!c) return false;
    c.portato = false;
    this.portato = null;
    c.vx = vx; c.vz = vz; c.vy = 0;
    this.fisica.sveglia(c);
    this.fisica.muriContro(c);
    this.sporco = true;
    return true;
  }

  // il piano (tavolino, panchina, cassa) davanti a chi porta, su cui appoggiare
  piano(chi) {
    const c = this.inMano;
    if (!c) return null;
    const x = chi.x + Math.sin(chi.heading) * 0.7, z = chi.z + Math.cos(chi.heading) * 0.7;
    for (const o of this.fisica.corpi.values())
      if (o !== c && !o.portato && o.r >= c.r && o.h <= 1.1 && Math.hypot(o.x - x, o.z - z) < o.r + 0.45) return o;
    return null;
  }

  appoggia(su) {
    const c = this.inMano;
    if (!c) return false;
    c.x = su.x; c.z = su.z; c.y = su.y + su.h + 0.02;
    return this.lascia();
  }

  spingi(id, chi) {
    const c = this.corpo(id);
    if (!c) return false;
    const forza = c.massa < 1 ? c.massa * 6 : Math.min(70, c.massa * 3);      // N·s: un calcio, o una spallata
    return this.fisica.impulso(c, Math.sin(chi.heading) * forza, Math.cos(chi.heading) * forza);
  }

  // chi: { x, y, z, heading, speed, object, figura }; agenti: i cerchi di chi urta
  aggiorna(dt, chi, agenti) {
    const F = this.fisica, c = this.inMano;
    for (const o of F.corpi.values()) if (!o.dorme && Math.hypot(o.x - chi.x, o.z - chi.z) > LONTANO) o.dorme = true;
    const spinta = { x: 0, z: 0 };
    for (const a of agenti) {
      const s = F.spingi(a);
      spinta.x += s.x; spinta.z += s.z;
    }
    // in auto quello che si ha in mano viaggia con chi guida: non si vede e le mani sono sul volante
    const inAuto = !!chi.inAuto;
    if (c) {
      c.x = chi.x + Math.sin(chi.heading) * 0.4;
      c.z = chi.z + Math.cos(chi.heading) * 0.4;
      c.y = chi.y + 0.98 - c.h / 2;
      c.angolo = chi.heading;
      Object.assign(c.prima, { x: c.x, y: c.y, z: c.z, angolo: c.angolo });
    }
    F.aggiorna(dt);
    for (const [id, m] of this.mesh) {
      const o = this.corpo(id), v = o.portato ? o : F.vista(o);
      m.visible = !(o.portato && inAuto);
      m.position.set(v.x, v.y, v.z);
      m.rotation.y = v.angolo;
      if (m.userData.rotola) {
        // l'asse sta di traverso alla direzione in cui va
        if (Math.hypot(o.vx, o.vz) > 0.05) m.rotation.y = Math.atan2(o.vx, o.vz);
        m.userData.rotola.rotation.set(o.rotolato, 0, Math.PI / 2);
      }
    }
    for (const [id, g] of this.porte) {
      const p = F.porte.get(id);
      g.userData.anta.rotation.y = p.angolo;
      g.rotation.y = p.chiusa;
    }
    // le mani vanno sui fianchi di quello che si porta
    // (quando non si porta niente le mani non si toccano: può averle chi scavalca)
    const f = inAuto ? null : chi.figura;
    if (f?.afferra && (c || this.presa)) {
      this.presa = !!c;
      const l = c ? c.r * 0.8 : 0;
      for (const [lato, s] of [['sinistra', 1], ['destra', -1]])
        f.afferra(lato, c ? chi.object.localToWorld(new THREE.Vector3(s * l, 0.95, 0.36)) : null);
    }
    this.tempo += dt;
    if ((this.conto += dt) > 1) this.conto = 0, this.salva();
    return spinta;
  }

  // il salvataggio dice dove sono rimaste le cose; lo scrive chi ci chiama
  salva() {
    const oggetti = {}, porte = {};
    for (const c of this.fisica.corpi.values()) if (!c.statico && c.tipo !== 'pacco') oggetti[c.id] = [c.x, c.portato ? this.fisica.suolo(c.x, c.z) : c.y, c.z, c.angolo].map(v => Math.round(v * 100) / 100);
    for (const p of this.fisica.porte.values()) porte[p.id] = Math.round(p.angolo * 100) / 100;
    const nuovo = JSON.stringify([oggetti, porte]);
    if (nuovo === this.ultimo) return false;
    this.sporco = this.ultimo !== undefined;
    this.ultimo = nuovo;
    Object.assign(this.salvati, { oggetti, porte });
    return true;
  }

  togli(id) {
    if (this.portato === id) this.portato = null;
    this.fisica.corpi.delete(id);
    const m = this.mesh.get(id);
    m?.removeFromParent();
    m?.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    this.mesh.delete(id);
  }
}
