// Abitacolo di aereo ed MB-339 visti dal posto del pilota: cruscotto con strumenti vivi (altimetro in
// evidenza), palpebra, arco del tettuccio con un filo di vetro, muso e cloche.
// Le misure sono pensate in punti dello schermo e poi portate davanti alla telecamera: così il
// cruscotto resta leggibile e sopra i comandi anche sul telefono in verticale.
import * as THREE from '../vendor/three.module.min.js';

const LAR = 1200, ALT = 440, STRETTO = 450;                       // disegno del cruscotto
const lambert = (color, extra) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.25, side: THREE.DoubleSide, ...extra });
const piatto = extra => new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, ...extra });
const tocco = () => matchMedia('(pointer: coarse)').matches;

// ---------- strumenti
function quadrante(g, x, y, r, titolo) {
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#5b626c'; g.fill();
  g.beginPath(); g.arc(x, y, r - 7, 0, 7); g.fillStyle = '#0b0d10'; g.fill();
  if (titolo) { g.fillStyle = '#9fb0c2'; g.font = `700 ${Math.max(17, r * 0.15)}px system-ui`; g.textAlign = 'center'; g.fillText(titolo, x, y - r * 0.27); }
}
function scala(g, x, y, r, n, ogni, da, giro, testo) {
  g.strokeStyle = g.fillStyle = '#eef3f8';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i <= n; i++) {
    const a = da + giro * i / n, c = Math.sin(a), s = -Math.cos(a), lunga = i % ogni === 0;
    g.lineWidth = lunga ? 4 : 2;
    g.beginPath(); g.moveTo(x + c * (r - 10), y + s * (r - 10)); g.lineTo(x + c * (r - (lunga ? 25 : 17)), y + s * (r - (lunga ? 25 : 17))); g.stroke();
    const t = lunga && testo(i / ogni);
    if (t !== false && t !== undefined) { g.font = `700 ${r * 0.17}px system-ui`; g.fillText(t, x + c * (r - 43), y + s * (r - 43)); }
  }
  g.textBaseline = 'alphabetic';
}
function lancetta(g, x, y, a, lunga, larga, colore = '#fff') {
  g.save(); g.translate(x, y); g.rotate(a);
  g.beginPath(); g.moveTo(-larga, 14); g.lineTo(-larga * 0.7, -lunga * 0.8); g.lineTo(0, -lunga); g.lineTo(larga * 0.7, -lunga * 0.8); g.lineTo(larga, 14); g.closePath();
  g.fillStyle = colore; g.fill(); g.restore();
  g.beginPath(); g.arc(x, y, 11, 0, 7); g.fillStyle = '#20242a'; g.fill();
}
function finestrella(g, x, y, l, h, testo, colore = '#ffd23f') {
  g.fillStyle = '#000'; g.fillRect(x - l / 2, y - h / 2, l, h);
  g.strokeStyle = '#5b626c'; g.lineWidth = 3; g.strokeRect(x - l / 2, y - h / 2, l, h);
  g.fillStyle = colore; g.font = `800 ${h * 0.8}px ui-monospace, Consolas, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(testo, x, y + 2); g.textBaseline = 'alphabetic';
}

function velocita(g, x, y, r, kmh) {
  quadrante(g, x, y, r, 'km/h');
  scala(g, x, y, r, 50, 5, -2.36, 4.72, i => i % 2 ? false : i * 100);
  lancetta(g, x, y, -2.36 + 4.72 * Math.min(1000, kmh) / 1000, r - 22, 9);
  finestrella(g, x, y + r * 0.34, r * 0.6, r * 0.26, Math.round(kmh), '#fff');     // sopra la lancetta: la cifra si legge sempre
}
function orizzonte(g, x, y, r, becco, rollio) {
  quadrante(g, x, y, r);
  g.save(); g.beginPath(); g.arc(x, y, r - 9, 0, 7); g.clip();
  g.translate(x, y); g.rotate(-rollio);
  const k = r / 0.7, giu = ((becco * k) % (6.3 * k));
  g.fillStyle = '#2d83d6'; g.fillRect(-r * 2, -r * 3, r * 4, r * 3 + Math.max(-r * 0.85, Math.min(r * 0.85, giu)));
  const orizz = Math.max(-r * 0.85, Math.min(r * 0.85, giu));
  g.fillStyle = '#7a5230'; g.fillRect(-r * 2, orizz, r * 4, r * 3);
  g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(-r, orizz); g.lineTo(r, orizz); g.stroke();
  g.lineWidth = 3;
  for (const gr of [-30, -20, -10, 10, 20, 30]) {
    const yy = giu - gr * Math.PI / 180 * k, w = gr % 20 ? r * 0.18 : r * 0.3;
    g.beginPath(); g.moveTo(-w, yy); g.lineTo(w, yy); g.stroke();
  }
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -r + 12); g.lineTo(-11, -r + 34); g.lineTo(11, -r + 34); g.fill();
  g.restore();
  // il piccolo aeroplano fisso
  g.strokeStyle = '#ffd23f'; g.lineWidth = 9;
  g.beginPath(); g.moveTo(x - r * 0.55, y); g.lineTo(x - r * 0.18, y); g.lineTo(x, y + r * 0.14); g.lineTo(x + r * 0.18, y); g.lineTo(x + r * 0.55, y); g.stroke();
  g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill();
}
function altimetro(g, x, y, r, quota) {
  quadrante(g, x, y, r);
  g.fillStyle = '#9fb0c2'; g.font = '800 30px system-ui'; g.textAlign = 'center';
  g.fillText('ALT m', x, y - r * 0.3);
  scala(g, x, y, r, 50, 5, 0, Math.PI * 2, i => i === 10 ? false : i);
  lancetta(g, x, y, quota / 10000 * Math.PI * 2, r * 0.45, 13, '#c9d3de');    // migliaia
  lancetta(g, x, y, quota / 1000 * Math.PI * 2, r - 26, 7);                   // centinaia
  finestrella(g, x, y + r * 0.3, r * 0.9, r * 0.3, String(Math.max(0, Math.round(quota))));      // sopra le lancette
}
// le letture secondarie sono solo scritte: grandi e senza quadrante
function riquadro(g, x, y, l, testo, colore = '#eef3f8', fondo = '#0b0d10') {
  g.fillStyle = fondo; g.beginPath(); g.roundRect(x - l / 2, y - 33, l, 66, 12); g.fill();
  g.fillStyle = colore; g.font = '800 44px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(testo, x, y + 2); g.textBaseline = 'alphabetic';
}
const PUNTI = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

function disegna(g, v, jet, stretto) {
  const alto = stretto ? STRETTO : ALT;
  g.clearRect(0, 0, LAR, alto);
  // lamiera del cruscotto, con gli angoli in alto arrotondati
  g.beginPath(); g.roundRect(4, 4, LAR - 8, alto - 8, [120, 120, 24, 24]); g.fillStyle = jet ? '#2b3038' : '#3b3a38'; g.fill();
  g.strokeStyle = '#111418'; g.lineWidth = 8; g.stroke();
  // telefono in verticale: solo i tre strumenti che contano, grandi
  if (stretto) {
    velocita(g, 195, 190, 170, v.kmh);
    orizzonte(g, 578, 190, 170, v.becco, v.rollio);
    altimetro(g, 985, 190, 180, v.quota);
    riquadro(g, 985, 408, 370, `suolo ${Math.round(v.suolo)} m`, v.suolo < 40 ? '#ff6a5c' : '#8fe3a6');
    riquadro(g, 195, 408, 190, 'QUOTA', v.basso ? '#111' : '#6d7681', v.basso ? '#ffb02e' : '#1a1d22');
    return;
  }
  velocita(g, 215, 190, 160, v.kmh);
  orizzonte(g, 575, 190, 160, v.becco, v.rollio);
  altimetro(g, 960, 200, 180, v.quota);
  const y = 392;
  // fumo per le Frecce, avviso di quota bassa per tutti
  if (jet) riquadro(g, 115, y, 170, 'FUMO', v.fumo ? '#111' : '#6d7681', v.fumo ? '#7dffa0' : '#1a1d22');
  riquadro(g, jet ? 300 : 215, y, 180, 'QUOTA', v.basso ? '#111' : '#6d7681', v.basso ? '#ffb02e' : '#1a1d22');
  const salita = Math.round(v.vy);
  riquadro(g, 495, y, 170, `${salita > 0 ? '▲' : salita < 0 ? '▼' : '–'} ${Math.abs(salita)} m/s`);
  riquadro(g, 690, y, 200, `${PUNTI[Math.round(v.rotta / 45) % 8]} ${Math.round(v.rotta) % 360}°`, '#ffd23f');
  riquadro(g, 990, y, 370, `suolo ${Math.round(v.suolo)} m`, v.suolo < 40 ? '#ff6a5c' : '#8fe3a6');
}

// ---------- l'abitacolo
export class Cabina extends THREE.Group {
  constructor(jet) {
    super();
    this.jet = jet;
    this.visible = false;
    this.tela = document.createElement('canvas');
    this.tela.width = LAR; this.tela.height = ALT;
    this.g = this.tela.getContext('2d');
    this.foto = new THREE.CanvasTexture(this.tela);
    this.foto.colorSpace = THREE.SRGBColorSpace;
    this.foto.generateMipmaps = false;
    this.foto.minFilter = THREE.LinearFilter;
    this.attesa = 0;
    this.misure = '';
  }

  // rifatto solo quando cambiano le misure della finestra
  monta(camera, W, H) {
    for (const o of [...this.children]) { this.remove(o); o.geometry?.dispose(); o.children.forEach(c => c.geometry.dispose()); }
    const jet = this.jet, D = 0.7, t = Math.tan(camera.fov * Math.PI / 360);
    // punto (x, y) dello schermo, dal centro e con y in giù, alla profondità d
    const punto = (x, y, d) => new THREE.Vector3(x * 2 * d * t / H, -y * 2 * d * t / H, -d);
    const px = d => 2 * d * t / H;
    const piccolo = tocco(), alto = H > W;
    const largo = piccolo ? (alto ? Math.min(W * 0.8, 360) : Math.min(W - 470, 290)) : Math.min(W * 0.4, H * 0.68, 540);
    this.stretto = alto;
    const righe = alto ? STRETTO : ALT;
    if (this.tela.height !== righe) { this.tela.height = righe; this.foto.dispose(); }
    const altoP = largo * righe / LAR;
    // sul telefono in verticale il cruscotto sta sopra leva e pulsanti
    const sotto = piccolo ? (alto ? Math.min(204, H * 0.31) : 26) : 34;
    const cima = H / 2 - sotto - altoP;                                  // bordo alto del cruscotto, dal centro
    const aggiungi = (geo, mat, ordine) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = ordine; this.add(m); return m; };

    const pannello = aggiungi(new THREE.PlaneGeometry(largo * px(D), altoP * px(D)), piatto({ map: this.foto, transparent: true }), 4);
    pannello.position.copy(punto(0, cima + altoP / 2, D));

    // forma piana tracciata in punti dello schermo
    const sagoma = (punti, d, mat, ordine) => {
      const s = new THREE.Shape(punti.map(([x, y]) => { const p = punto(x, y, d); return new THREE.Vector2(p.x, p.y); }));
      const m = aggiungi(new THREE.ShapeGeometry(s), mat, ordine);
      m.position.z = -d;
      return m;
    };
    const meta = largo / 2;
    // palpebra antiriflesso e, sotto il cruscotto, la console
    sagoma([[-meta - 22, cima + 22], [-meta * 0.8, cima - 8], [-meta * 0.4, cima - 17], [0, cima - 20], [meta * 0.4, cima - 17], [meta * 0.8, cima - 8], [meta + 22, cima + 22], [meta, cima + 24], [meta * 0.6, cima + 4], [0, cima - 2], [-meta * 0.6, cima + 4], [-meta, cima + 24]],
      D - 0.012, piatto({ color: '#101216' }), 5);

    // muso: visto da dietro, si stringe andando avanti
    const lungo = jet ? 3.6 : 2.6, base = Math.min(meta * (jet ? 0.55 : 0.7), W * 0.27);
    const punta = Math.max(H * 0.015, cima - (alto ? H * 0.05 : H * (jet ? 0.09 : 0.08)));
    const N = 12, M = 16, pos = [], col = [], idx = [], c = new THREE.Color();
    for (let i = 0; i <= N; i++) {
      const u = i / N, d = 1 + (lungo - 1) * u, y = cima + 40 + (punta - cima - 40) * Math.pow(u, 0.8);
      const mezzo = base * (1 - Math.pow(u, jet ? 1.6 : 2.6) * (jet ? 0.96 : 0.6)), bombo = mezzo * (jet ? 0.3 : 0.36);
      for (let j = 0; j <= M; j++) {
        const a = Math.PI * j / M, v = -Math.cos(a), p = punto(v * mezzo, y - Math.sin(a) * bombo, d * 1);
        pos.push(p.x, p.y, p.z);
        const lato = Math.abs(v);
        if (jet) c.set(u > 0.93 ? '#15171c' : lato < 0.17 - u * 0.1 ? '#0e1420' : lato > 0.93 ? '#f2c200' : lato > 0.86 ? '#e9ecf2' : lato > 0.8 ? '#c8102e' : lato > 0.74 ? '#17924a' : '#1c3f8f');
        else c.set(lato < 0.14 ? '#2a2d31' : lato > 0.82 ? '#c8102e' : '#eef0f3');
        c.multiplyScalar(0.62 + 0.45 * Math.sin(a));
        col.push(c.r, c.g, c.b);
        if (i && j) { const k = i * (M + 1) + j; idx.push(k - M - 2, k - 1, k - M - 1, k - 1, k, k - M - 1); }
      }
    }
    // il fondo chiude il guscio: senza, sotto la punta si vedrebbe il cielo
    c.set(jet ? '#16336f' : '#d9dce1');
    const primo = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      for (const j of [0, M]) { const k = (i * (M + 1) + j) * 3; pos.push(pos[k], pos[k + 1], pos[k + 2]); col.push(c.r, c.g, c.b); }
      if (i) { const k = primo + i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
    }
    // e il tappo in punta
    const centro = pos.length / 3, ultimo = N * (M + 1);
    c.set(jet ? '#15171c' : '#b9bec6');
    for (const j of [-1, ...Array(M + 1).keys()]) {
      const k = (ultimo + Math.max(0, j)) * 3;
      pos.push(j < 0 ? (pos[ultimo * 3] + pos[(ultimo + M) * 3]) / 2 : pos[k], pos[k + 1], pos[k + 2]);
      col.push(c.r, c.g, c.b);
      if (j > 0) idx.push(centro, centro + j, centro + j + 1);
    }
    const muso = new THREE.BufferGeometry();
    muso.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    muso.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    muso.setIndex(idx);
    aggiungi(muso, piatto({ vertexColors: true, side: THREE.DoubleSide }), 0);
    this.elica = null;
    if (!jet) {
      this.elica = aggiungi(new THREE.CircleGeometry(base * 0.95 * px(lungo), 32), piatto({ map: disco(), transparent: true, depthWrite: false }), 2);
      this.elica.position.copy(punto(0, punta, lungo));
    }

    // tettuccio: un arco sottile (due montanti per l'aereo a elica) e un accenno di vetro
    const mezzoW = Math.min(W * 0.485, meta + H * 0.34), apice = -H * (jet ? 0.43 : 0.4);
    const telaio = lambert('#171a20'), spesso = Math.max(3.5, W * 0.0045), piede = cima + 40;
    const arco = (punti, d, r) => aggiungi(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(punti.map(([x, y]) => punto(x, y, d)), false, 'centripetal'), 48, r * px(d), 6), telaio, 3);
    const curva = jet
      ? [[-mezzoW, piede], [-mezzoW * 0.95, -H * 0.13], [-mezzoW * 0.7, apice * 0.86], [0, apice], [mezzoW * 0.7, apice * 0.86], [mezzoW * 0.95, -H * 0.13], [mezzoW, piede]]
      : [[-mezzoW, piede], [-mezzoW * 0.84, apice], [0, apice - 10], [mezzoW * 0.84, apice], [mezzoW, piede]];
    if (jet) arco(curva, 0.9, spesso);
    else for (let i = 1; i < curva.length; i++) arco([curva[i - 1], curva[i]], 0.9, spesso);
    const vetro = sagoma(curva, 1.05, piatto({ map: riflessi(), transparent: true, depthWrite: false }), 2);
    // le coordinate della texture seguono la forma del vetro
    const g = vetro.geometry, p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (mezzoW * 2 * px(1.05)) + 0.5, p.getY(i) / (H * px(1.05)) + 0.5);

    // fiancate con le console degli interruttori: si vedono guardandosi di lato o indietro
    const bordo = punto(0, cima + 40, D).y, x = Math.max(meta + 40, W * 0.5) * px(D);
    for (const s of [-1, 1]) {
      const sponda = aggiungi(new THREE.BoxGeometry(0.035, 0.035, 1.1), lambert(jet ? '#1c3f8f' : '#c9cdd4'), 3);
      sponda.position.set(s * (x + 0.1), bordo, 0.15);
      const parete = aggiungi(new THREE.PlaneGeometry(1.1, 0.42), piatto({ map: interruttori(), side: THREE.DoubleSide }), 1);
      parete.rotation.y = -s * Math.PI / 2;
      parete.position.set(s * (x + 0.11), bordo - 0.22, 0.15);
    }

    // cloche: parte da sotto lo schermo, impugnatura appena sotto il cruscotto
    const dC = 0.55, su = H / 2 - Math.max(8, sotto - 8), perno = punto(0, H / 2 + 110, dC);
    this.cloche = new THREE.Group();
    this.cloche.position.copy(perno);
    const l = punto(0, su, dC).y - perno.y, q = px(dC);
    const asta = new THREE.Mesh(new THREE.CylinderGeometry(6 * q, 8 * q, l, 10), lambert('#8b929b'));
    asta.position.y = l / 2;
    const impugnatura = new THREE.Mesh(new THREE.CapsuleGeometry(15 * q, 34 * q, 4, 12), lambert('#1a1c20'));
    impugnatura.position.y = l - 26 * q;
    const tasto = new THREE.Mesh(new THREE.SphereGeometry(7 * q, 10, 8), lambert('#d3202c'));
    tasto.position.set(8 * q, l + 2 * q, 8 * q);
    for (const m of [asta, impugnatura, tasto]) { m.renderOrder = 6; this.cloche.add(m); }
    this.add(this.cloche);
    // si disegna per ultimo, così i nomi dei paesi non passano sopra il cruscotto
    this.traverse(o => { if (o.material) { o.material.transparent = true; o.renderOrder += 1010; } });     // e dopo il velo della notte: strumenti accesi
  }

  // sguardo un po' in basso, perché sopra il cruscotto si veda il terreno (in radianti)
  static chino(W, H) { return H > W ? 0.22 : tocco() ? 0.12 : 0.08; }

  // valori: { kmh, quota, suolo, vy, rotta, becco, rollio, leva, barra, fumo, basso }
  aggiorna(dt, camera, W, H, v) {
    const misure = `${W}x${H}x${camera.fov}`;
    if (misure !== this.misure) { this.misure = misure; this.monta(camera, W, H); this.attesa = 0; }
    this.cloche.rotation.set(v.barra * 0.22, 0, -v.leva * 0.3);
    if (this.elica) this.elica.rotation.z += dt * 23;
    if ((this.attesa -= dt) > 0) return;
    this.attesa = 1 / 15;                          // gli strumenti bastano 15 volte al secondo
    disegna(this.g, v, this.jet, this.stretto);
    this.foto.needsUpdate = true;
  }
}

// disco dell'elica in moto: quasi invisibile
let dischi = null;
function disco() {
  if (dischi) return dischi;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(40,44,50,.07)';
  for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(128, 128); g.arc(128, 128, 126, i * Math.PI, i * Math.PI + 1.1); g.fill(); }
  g.strokeStyle = 'rgba(240,190,40,.22)'; g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.stroke();
  return dischi = new THREE.CanvasTexture(c);
}
let quadri = null;
function interruttori() {
  if (quadri) return quadri;
  const c = document.createElement('canvas'); c.width = 512; c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = '#2b3038'; g.fillRect(0, 0, 512, 192);
  g.strokeStyle = '#161a20'; g.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    g.strokeRect(8 + i * 126, 12, 118, 168);
    for (let k = 0; k < 6; k++) {
      const x = 36 + i * 126 + (k % 3) * 31, y = 48 + Math.floor(k / 3) * 46;
      g.fillStyle = '#6d7682'; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill();
      g.fillStyle = '#d5dae0'; g.fillRect(x - 2, y - 14 + (i + k) % 2 * 12, 4, 14);
    }
    g.fillStyle = ['#3ddc84', '#ffb02e', '#d3202c', '#3ddc84'][i]; g.fillRect(30 + i * 126, 142, 20, 12);
    g.fillStyle = '#9aa5b1'; g.fillRect(64 + i * 126, 145, 40, 6);
  }
  quadri = new THREE.CanvasTexture(c);
  quadri.colorSpace = THREE.SRGBColorSpace;
  return quadri;
}
let vetri = null;
function riflessi() {
  if (vetri) return vetri;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(150,200,255,.035)'; g.fillRect(0, 0, 256, 256);
  for (const [x, w, a] of [[30, 22, 0.1], [62, 7, 0.08], [205, 12, 0.07]]) {
    g.fillStyle = `rgba(255,255,255,${a})`;
    g.beginPath(); g.moveTo(x, 256); g.lineTo(x + 70, 0); g.lineTo(x + 70 + w, 0); g.lineTo(x + w, 256); g.fill();
  }
  vetri = new THREE.CanvasTexture(c);
  vetri.colorSpace = THREE.SRGBColorSpace;
  return vetri;
}

// quel che segnano gli strumenti, dal mezzo che si sta guidando
export function letture(ride, quota, suolo) {
  let becco, rollio;
  if (ride.q) {
    const u = new THREE.Vector3(0, 1, 0).applyQuaternion(ride.q), r = new THREE.Vector3(-1, 0, 0).applyQuaternion(ride.q);
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(ride.q);
    becco = Math.asin(Math.max(-1, Math.min(1, f.y))); rollio = Math.atan2(-r.y, u.y);
  } else { becco = Math.atan2(ride.vy, ride.speed); rollio = ride.lean; }
  return {
    kmh: Math.abs(ride.speed) * 3.6, quota, suolo, vy: ride.vy, becco, rollio,
    rotta: ((180 - ride.heading * 180 / Math.PI) % 360 + 360) % 360,      // 0 = nord, e il gioco ha il nord verso -z
    leva: ride.steer, barra: ride.barra || 0, fumo: !!ride.smoke, basso: !!ride.warn && suolo < 200,
  };
}
