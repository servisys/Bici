// La campagna vera fra una città e l'altra: campi, vigne, boschi, alberi ed edifici di
// OpenStreetMap/Overture, a tasselli di 1 km (tools/campagna.py). Si tiene solo quella attorno; sotto
// i tasselli di città non si vede (ci pensa friuli.buca).
import * as THREE from '../vendor/three.module.min.js';
import { LUOGHI } from './luogo.js';

const LAT0 = 46.0631, LON0 = 13.23545;
// campo (quattro tinte), vigna e frutteto, prato, bosco, piazzale
const CAMPI = ['#939c58', '#a6a260', '#829249', '#9b8c5e'], SUOLI = [null, '#72863f', '#829d52', '#46662f', '#8f8b80'];

export function campagna({ partenza, scene, buca, quota, telefono }) {
  const qui = LUOGHI[partenza], cos = g => Math.cos(g * Math.PI / 180);
  const kx = cos(qui.lat) / cos(LAT0), dx = (LON0 - qui.lon) * 111320 * cos(qui.lat), dz = (qui.lat - LAT0) * 111132;
  const RAGGIO = telefono ? 1300 : 2200, VIA = RAGGIO + 500, LATO_TELA = telefono ? 256 : 512;
  let indice = null;
  fetch('data/campagna/indice.json').then(r => r.ok && r.json()).then(d => {
    if (d) indice = { lato: d.lato, tasselli: new Set(d.tasselli) };
  }).catch(() => {});
  const vivi = new Map();                                  // "i_j" → tassello montato
  let inArrivo = false, dopo = 0, versione = 0;

  const maschera = m => buca(m, 'campagna', true);         // si nasconde solo sotto la città di partenza
  const corpo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const punta = new THREE.ConeGeometry(0.75, 0.4, 4).rotateY(Math.PI / 4).translate(0, 1.2, 0);
  const chioma = new THREE.IcosahedronGeometry(1, 0).scale(1, 1.25, 1).translate(0, 1.1, 0);
  const muri = maschera(new THREE.MeshLambertMaterial({ emissive: '#1d1812' }));
  const tetti = maschera(new THREE.MeshLambertMaterial({ flatShading: true }));
  const foglie = maschera(new THREE.MeshLambertMaterial({ flatShading: true }));
  const MURI = ['#d3bd9f', '#c39c87', '#b3ada2', '#d0a676', '#ddcdae'].map(c => new THREE.Color(c));
  const TETTI = ['#86533f', '#935c45', '#74493c', '#8b5f4c'].map(c => new THREE.Color(c));
  const VERDI = ['#47682f', '#557836', '#3d5c2c', '#62813b'].map(c => new THREE.Color(c));

  // i campi di un tassello su una tela che copre il tassello intero (x, z: dove comincia, in metri di qui)
  function dipingi(g, t) {
    t.suoli.forEach(([tipo, anelli], n) => {
      g.fillStyle = tipo ? SUOLI[tipo] : CAMPI[(n * 7 + t.i * 3 + t.j * 5 + 4000) % CAMPI.length];
      g.beginPath();
      for (const a of anelli) {
        for (let k = 0; k < a.length; k += 2) g[k ? 'lineTo' : 'moveTo'](t.x + a[k] * kx, t.z + a[k + 1]);
        g.closePath();
      }
      g.fill('evenodd');
      if (tipo === 4) {                                      // piazzali: rappezzi di asfalto e ghiaia, non una lastra sola
        g.save(); g.clip('evenodd');
        const lato = indice.lato, larghi = lato * kx;
        for (let q = 0; q < 260; q++) {
          const h = (q * 7919 + n * 104729 + t.i * 31 + t.j * 17 + 1000003) >>> 0;
          g.fillStyle = ['#7c7a75', '#9a948a', '#6f6e6b', '#86896f'][h % 4];
          g.fillRect(t.x + (h * 37 % 1000) / 1000 * larghi, t.z + (h * 91 % 997) / 997 * lato, 14 + h % 60, 10 + h % 37);
        }
        g.restore();
      }
      if (tipo > 1) return;                                  // i solchi di campi e vigne
      g.save(); g.clip('evenodd');
      g.strokeStyle = tipo ? '#4f6a2e99' : '#0000001c';
      g.lineWidth = tipo ? 2 : 3;
      const angolo = (n * 13 % 31) / 31 * Math.PI, ux = Math.cos(angolo), uz = Math.sin(angolo), lato = indice.lato;
      const cx = t.x + lato * kx / 2, cz = t.z + lato / 2;
      g.beginPath();
      for (let s = -lato; s <= lato; s += tipo ? 7 : 11) {
        g.moveTo(cx - uz * s - ux * lato, cz + ux * s - uz * lato);
        g.lineTo(cx - uz * s + ux * lato, cz + ux * s + uz * lato);
      }
      g.stroke();
      g.restore();
    });
  }

  function posa(t) {                                        // alberi e case sul terreno che c'è adesso
    const o = new THREE.Object3D();
    t.versione = versione;
    for (let n = 0; n < t.alberi.count; n++) {
      const x = t.posti[2 * n], z = t.posti[2 * n + 1], s = 2.2 + n * 7 % 10 / 6;
      o.position.set(x, quota(x, z) - 0.4, z);
      o.rotation.set(0, n, 0);
      o.scale.setScalar(s);
      o.updateMatrix();
      t.alberi.setMatrixAt(n, o.matrix);
    }
    for (let n = 0; n < t.case_.count; n++) {
      const [x, z, largo, fondo, giro] = t.edifici[n];
      o.position.set(x, quota(x, z) - 0.6, z);
      o.rotation.set(0, -giro, 0);
      o.scale.set(largo, Math.min(7, 3.2 + Math.min(largo, fondo) / 3), fondo);
      o.updateMatrix();
      t.case_.setMatrixAt(n, o.matrix);
      t.tetti.setMatrixAt(n, o.matrix);
    }
    for (const m of [t.alberi, t.case_, t.tetti]) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
  }

  function monta(i, j, d) {
    const lato = indice.lato, x = i * lato * kx + dx, z = j * lato + dz;
    const t = { i, j, x, z, suoli: d.s, gruppo: new THREE.Group() };
    const tela = document.createElement('canvas');
    tela.width = tela.height = LATO_TELA;
    const g = tela.getContext('2d');
    g.scale(LATO_TELA / (lato * kx), LATO_TELA / lato);
    g.translate(-x, -z);
    dipingi(g, t);
    const mappa = new THREE.CanvasTexture(tela);
    mappa.colorSpace = THREE.SRGBColorSpace;
    mappa.anisotropy = 4;
    const N = 32, pos = [], uv = [], idx = [];
    for (let v = 0; v <= N; v++) for (let u = 0; u <= N; u++) {
      const px = x + u / N * lato * kx, pz = z + v / N * lato;
      pos.push(px, quota(px, pz) + 0.08, pz);
      uv.push(u / N, 1 - v / N);
    }
    for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) { const a = v * (N + 1) + u, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const suolo = new THREE.BufferGeometry();
    suolo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    suolo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    suolo.setIndex(idx);
    suolo.computeVertexNormals();
    // lo tagliano la città di partenza e quelle raggiunte, che il suolo se lo dipingono da sé
    t.materiale = buca(new THREE.MeshLambertMaterial({ map: mappa, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'campi');
    t.materiale.userData.suolo = true;
    t.gruppo.add(new THREE.Mesh(suolo, t.materiale));
    const quanti = Math.min(d.a.length / 2, telefono ? 700 : 1800), salto = d.a.length / 2 / (quanti || 1);
    t.posti = new Float32Array(quanti * 2);
    for (let n = 0; n < quanti; n++) {
      const k = Math.floor(n * salto) * 2;
      t.posti[2 * n] = x + d.a[k] * kx;
      t.posti[2 * n + 1] = z + d.a[k + 1];
    }
    t.edifici = [];
    for (let k = 0; k < d.e.length; k += 5)
      t.edifici.push([x + d.e[k] / 10 * kx, z + d.e[k + 1] / 10, d.e[k + 2] / 10, d.e[k + 3] / 10, d.e[k + 4] * Math.PI / 180]);
    t.alberi = new THREE.InstancedMesh(chioma, foglie, quanti);
    t.case_ = new THREE.InstancedMesh(corpo, muri, t.edifici.length);
    t.tetti = new THREE.InstancedMesh(punta, tetti, t.edifici.length);
    for (let n = 0; n < quanti; n++) t.alberi.setColorAt(n, VERDI[n * 5 % VERDI.length]);
    t.edifici.forEach((_, n) => { t.case_.setColorAt(n, MURI[(n * 7 + i + j + 500) % MURI.length]); t.tetti.setColorAt(n, TETTI[(n * 5 + 500) % TETTI.length]); });
    posa(t);
    t.gruppo.add(t.alberi, t.case_, t.tetti);
    scene.add(t.gruppo);
    return t;
  }

  function butta(nome, t) {
    vivi.delete(nome);
    if (!t.gruppo) return;
    scene.remove(t.gruppo);
    for (const m of [t.alberi, t.case_, t.tetti]) m.dispose();
    t.gruppo.children[0].geometry.dispose();
    const tela = t.materiale.map.image;
    t.materiale.map.dispose();
    tela.width = tela.height = 0;
    t.materiale.dispose();
  }

  return {
    /** Qui la campagna vera c'è: le case messe a caso sulla carta non servono. */
    copre: (x, z) => !!indice?.tasselli.has(`${Math.floor((x - dx) / kx / indice.lato)}_${Math.floor((z - dz) / indice.lato)}`),
    /** I campi già montati sotto il riquadro, per il suolo delle città raggiunte. */
    dipingi(g, [x0, z0, x1, z1]) {
      for (const t of vivi.values()) if (t.gruppo && t.x < x1 && t.x + indice.lato * kx > x0 && t.z < z1 && t.z + indice.lato > z0) dipingi(g, t);
    },
    /** Il terreno attorno è cambiato (tasselli di città): alberi e case si riappoggiano. */
    riposa() { versione++; },
    aggiorna(x, z, dt) {
      if (!indice || (dopo -= dt) > 0) return;
      dopo = 0.15;
      const lontano = t => Math.hypot(Math.max(t.x - x, 0, x - t.x - indice.lato * kx), Math.max(t.z - z, 0, z - t.z - indice.lato));
      for (const [nome, t] of vivi) if (t.gruppo && lontano(t) > VIA) butta(nome, t);
      const vecchio = [...vivi.values()].find(t => t.gruppo && t.versione !== versione);
      if (vecchio) posa(vecchio);
      if (inArrivo) return;
      const lx = (x - dx) / kx, lz = z - dz, lato = indice.lato;
      let primo = null;
      for (let i = Math.floor((lx - RAGGIO) / lato); i <= Math.floor((lx + RAGGIO) / lato); i++)
        for (let j = Math.floor((lz - RAGGIO) / lato); j <= Math.floor((lz + RAGGIO) / lato); j++) {
          const nome = `${i}_${j}`;
          if (!indice.tasselli.has(nome) || vivi.has(nome)) continue;
          const d = lontano({ x: i * lato * kx + dx, z: j * lato + dz });
          if (d <= RAGGIO && (!primo || d < primo.d)) primo = { i, j, nome, d };
        }
      if (!primo) return;
      inArrivo = true;
      fetch(`data/campagna/${primo.nome}.json`).then(r => r.json())
        .then(d => vivi.set(primo.nome, monta(primo.i, primo.j, d)))
        .catch(e => { console.warn(primo.nome, e); vivi.set(primo.nome, {}); })
        .finally(() => { inArrivo = false; });
    },
  };
}
