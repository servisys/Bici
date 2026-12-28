// Le persone del traffico (pedoni e ciclisti): corpi a pezzi con ginocchia e gomiti che si
// piegano. Ogni pezzo è disegnato una volta sola per tutti, con il colore di ciascuno.
import * as THREE from '../vendor/three.module.min.js';
import { formePersona } from './traffico-modelli.js';

const uno = list => list[Math.floor(Math.random() * list.length)];
const GIACCHE = ['#1f2733', '#2c2f33', '#4a4f55', '#6e2f31', '#3c4a37', '#8a7a62', '#b9b2a4', '#23456b', '#111316', '#7b5a41', '#9d2a22', '#d8d5cc', '#35606a', '#54405e'];
const CALZONI = ['#1f2126', '#2b3550', '#3f5273', '#4b4642', '#6f6353', '#17181b', '#55595f'];
const PELLI = ['#e8bd9a', '#dcab85', '#c9966f', '#a9744f', '#7a4e34'];
const CAPELLI = ['#1b1411', '#2e2018', '#4a2f1e', '#7a5530', '#b08d57', '#8f8b86', '#3a2a22'];
const SCARPE = ['#1a1a1c', '#3a2b20', '#d9d9d6', '#4a4d52'];
const BERRETTI = ['#22262c', '#7a2a2a', '#3d4b3a', '#8b8f95', '#26415f', '#c7bfae'];
const CASCHI = ['#eceeef', '#c8261d', '#1c1f24', '#e2b21c'];

// quante copie di ogni pezzo servono a persona
const PEZZI = { busto: 1, cappotto: 1, bacino: 1, testa: 1, corti: 1, lunghi: 1, berretto: 1, coscia: 2, stinco: 2, scarpa: 2, omero: 2, avambraccio: 2, mano: 2, zaino: 1, borsa: 1 };
const OMBRE = ['busto', 'cappotto', 'testa', 'coscia', 'stinco', 'omero'];
const GIU = new THREE.Vector3(0, -1, 0);

export class Persone {
  // n persone; le ultime "ciclisti" hanno il caschetto e niente borse
  constructor(root, n, ciclisti = 0) {
    this.n = n;
    const forme = formePersona(), opaco = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.m = {};
    for (const [nome, k] of Object.entries(PEZZI)) {
      const m = new THREE.InstancedMesh(forme[nome], opaco, n * k);
      m.castShadow = OMBRE.includes(nome);
      m.frustumCulled = false;
      root.add(m);
      this.m[nome] = m;
    }
    this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.tipi = Array.from({ length: n }, (_, i) => this.vesti(i, i >= n - ciclisti));
    for (let i = 0; i < n; i++) this.nascondi(i);
    // lavoro
    this.M = new THREE.Matrix4(); this.base = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler();
    this.p = new THREE.Vector3(); this.s = new THREE.Vector3(1, 1, 1); this.d = new THREE.Vector3();
    this.V = Array.from({ length: 16 }, () => new THREE.Vector3());
  }

  vesti(i, ciclista) {
    const donna = Math.random() < 0.5, c = new THREE.Color();
    const tinta = (nome, colore) => { const k = PEZZI[nome]; c.set(colore); for (let j = 0; j < k; j++) this.m[nome].setColorAt(i * k + j, c); };
    const giacca = uno(GIACCHE), calzoni = uno(CALZONI), pelle = uno(PELLI), capelli = uno(CAPELLI);
    const cappotto = !ciclista && Math.random() < 0.3, gonna = cappotto && donna;
    for (const n of ['busto', 'cappotto', 'omero', 'avambraccio']) tinta(n, giacca);
    for (const n of ['bacino', 'coscia', 'stinco']) tinta(n, calzoni);
    tinta('testa', pelle);
    tinta('mano', Math.random() < 0.25 ? '#232428' : pelle);          // d'inverno qualcuno ha i guanti
    tinta('corti', capelli); tinta('lunghi', capelli);
    tinta('berretto', uno(ciclista ? CASCHI : BERRETTI));
    tinta('scarpa', uno(SCARPE));
    tinta('zaino', uno(GIACCHE)); tinta('borsa', uno(['#2a1d17', '#5a3a26', '#17181b', '#7d2430', '#b9a27f']));
    const zaino = !ciclista && Math.random() < 0.22;
    return {
      cappotto, gonna,
      capelli: donna && Math.random() < 0.75 ? 'lunghi' : 'corti',
      berretto: ciclista || Math.random() < 0.22,
      zaino, borsa: !ciclista && !zaino && Math.random() < (donna ? 0.45 : 0.15),
      largo: donna ? 0.9 + Math.random() * 0.08 : 0.98 + Math.random() * 0.12,
      alto: donna ? 0.91 + Math.random() * 0.09 : 0.98 + Math.random() * 0.09,
    };
  }

  nascondi(i) {
    for (const [nome, k] of Object.entries(PEZZI)) for (let j = 0; j < k; j++) this.m[nome].setMatrixAt(i * k + j, this.zero);
  }

  finito() { for (const m of Object.values(this.m)) m.instanceMatrix.needsUpdate = true; }

  // un pezzo nel punto "a" (coordinate della persona), girato con "q"
  metti(nome, n, a, q, sx = 1, sy = 1) {
    this.M.compose(a, q, this.s.set(sx, sy, sx));
    this.m[nome].setMatrixAt(n, this.M.premultiply(this.base));
  }

  // un pezzo teso dalla giuntura "a" verso "b"
  teso(nome, n, a, b, sx = 1) {
    this.q.setFromUnitVectors(GIU, this.d.subVectors(b, a).normalize());
    this.metti(nome, n, a, this.q, sx);
  }

  // a camminare: dove stanno ginocchia, caviglie, gomiti e mani alla fase del passo;
  // "quanto" va da 0 (fermo) a 1 (passo pieno), "su" alza le braccia (salto di lato)
  cammina(i, x, y, z, h, fase, quanto, su = false) {
    const t = this.tipi[i], V = this.V, bacino = V[0].set(0, 0.93 + Math.abs(Math.cos(fase)) * 0.028 * quanto - 0.014, 0);
    const gambe = [0, 1].map(k => {
      const f = fase + k * Math.PI, s = k ? 1 : -1;
      const anca = V[1 + k * 3].set(s * 0.082 * t.largo, bacino.y - 0.03, 0);
      const a = 0.42 * Math.sin(f) * quanto, piega = (Math.max(0, Math.cos(f)) * 1.0 + 0.06) * quanto;
      const ginocchio = V[2 + k * 3].set(s * 0.095, anca.y - 0.43 * Math.cos(a), 0.43 * Math.sin(a));
      const caviglia = V[3 + k * 3].set(s * 0.095, ginocchio.y - 0.42 * Math.cos(a - piega), ginocchio.z + 0.42 * Math.sin(a - piega));
      return { anca, ginocchio, caviglia, punta: piega * 0.35 - a * 0.4 };
    });
    const braccia = [0, 1].map(k => {
      const f = fase + k * Math.PI, s = k ? 1 : -1;
      const spalla = V[7 + k * 3].set(s * 0.188 * t.largo, bacino.y + 0.47, 0);
      const a = su ? 2.5 : -0.34 * Math.sin(f) * quanto, gomito = V[8 + k * 3].set(spalla.x + s * (su ? 0.14 : 0.028), spalla.y - 0.3 * Math.cos(a), 0.3 * Math.sin(a));
      const b = a + (su ? 0.5 : 0.22 + Math.max(0, a) * 0.6), mano = V[9 + k * 3].set(gomito.x + s * 0.008, gomito.y - 0.27 * Math.cos(b), gomito.z + 0.27 * Math.sin(b));
      return { spalla, gomito, mano };
    });
    this.componi(i, x, y, z, h, bacino, 0.04 * quanto, gambe, braccia);
  }

  // in bicicletta: "giro" è l'angolo delle pedivelle
  pedala(i, x, y, z, h, giro) {
    const t = this.tipi[i], V = this.V, k_ = 1 / t.alto, bacino = V[0].set(0, 0.99 * k_, -0.2 * k_), piega = 0.62;
    const giunto = (out, a, b, l1, l2, fuori) => {
      const d = this.d.subVectors(b, a), l = Math.min(d.length(), l1 + l2 - 1e-3);
      d.normalize();
      const m = (l1 * l1 - l2 * l2 + l * l) / (2 * l), alto = Math.sqrt(Math.max(0, l1 * l1 - m * m));
      out.copy(fuori).addScaledVector(d, -fuori.dot(d)).normalize().multiplyScalar(alto).addScaledVector(d, m).add(a);
      return out;
    };
    const gambe = [0, 1].map(k => {
      const s = k ? 1 : -1, a = giro + k * Math.PI;
      const anca = V[1 + k * 3].set(s * 0.082 * t.largo, bacino.y - 0.02, bacino.z);
      const caviglia = V[3 + k * 3].set(s * 0.12, (0.3 + Math.sin(a) * 0.17 + 0.085) * k_, (-0.08 + Math.cos(a) * 0.17 - 0.04) * k_);
      const ginocchio = giunto(V[2 + k * 3], anca, caviglia, 0.43, 0.42, V[13].set(s * 0.1, 0.3, 1));
      return { anca, ginocchio, caviglia, punta: 0.1 };
    });
    const braccia = [0, 1].map(k => {
      const s = k ? 1 : -1;
      const spalla = V[7 + k * 3].set(s * 0.2 * t.largo, bacino.y + 0.485 * Math.cos(piega), bacino.z + 0.485 * Math.sin(piega));
      const mano = V[9 + k * 3].set(s * 0.23, 1.05 * k_, 0.28 * k_);
      const gomito = giunto(V[8 + k * 3], spalla, mano, 0.3, 0.28, V[14].set(s, -0.6, -0.4));
      return { spalla, gomito, mano };
    });
    this.componi(i, x, y, z, h, bacino, piega, gambe, braccia);
  }

  componi(i, x, y, z, h, bacino, piega, gambe, braccia) {
    const t = this.tipi[i];
    this.base.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(this.inclina || 0, h, 0, 'YXZ')), this.s.setScalar(t.alto));
    const busto = this.q.setFromEuler(this.e.set(piega, 0, 0)).clone();
    const dritto = this.q.identity().clone();
    this.metti('busto', i, bacino, busto, t.largo);
    this.metti('bacino', i, bacino, dritto, t.largo);
    if (t.cappotto) this.metti('cappotto', i, bacino, dritto, t.largo * (t.gonna ? 1.06 : 1), t.gonna ? 1.25 : 1);
    // la testa in cima al collo, quasi dritta anche quando il busto è piegato
    const testa = this.V[15].set(bacino.x, bacino.y + 0.68 * Math.cos(piega), bacino.z + 0.68 * Math.sin(piega) + 0.015);
    const q = this.q.setFromEuler(this.e.set(piega * 0.2, 0, 0)).clone();
    this.metti('testa', i, testa, q);
    this.metti(t.capelli, i, testa, q);
    if (t.berretto) this.metti('berretto', i, testa, q);
    if (t.zaino) this.metti('zaino', i, bacino, busto, t.largo);
    gambe.forEach((g, k) => {
      this.teso('coscia', i * 2 + k, g.anca, g.ginocchio, t.largo);
      this.teso('stinco', i * 2 + k, g.ginocchio, g.caviglia, t.largo);
      this.metti('scarpa', i * 2 + k, g.caviglia, this.q.setFromEuler(this.e.set(g.punta, 0, 0)));
    });
    braccia.forEach((b, k) => {
      this.teso('omero', i * 2 + k, b.spalla, b.gomito, t.largo);
      this.teso('avambraccio', i * 2 + k, b.gomito, b.mano, t.largo);
      this.teso('mano', i * 2 + k, b.mano, this.V[14].copy(b.mano).multiplyScalar(2).sub(b.gomito));
    });
    if (t.borsa) this.metti('borsa', i, this.V[15].copy(braccia[1].mano).add(this.d.set(0.02, -0.02, 0)), dritto);
  }
}
