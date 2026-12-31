// L'addestratore MB-339 della pattuglia acrobatica: rollio e looping liberi e,
// a richiesta, tre scie di fumo verde, bianca e rossa.
import { quandoServe } from './quando-serve.js';
import { VELOCITA, daManetta } from './velocita.js';
import { Cabina } from './cabina.js';
import { APP } from './app.js';
import { vernice, cromo, vetro, tra, anello, disco } from './officina.js';
import { ala, deriva } from './velivoli.js';
import * as THREE from '../vendor/three.module.min.js';
import { Ride, roofs } from './mezzi.js';

const BLUE = '#0c1646', GREEN = '#139a4a', WHITE = '#f4f4f2', RED = '#d3202c', SILVER = '#c3c8ce';
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const Q = new THREE.Quaternion();
const ease = (v, to, rate, dt) => v + (to - v) * Math.min(1, rate * dt);

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---- livrea vista di fianco: z da -5.6 (scarico) a 5.6 (muso), y da 0.6 a 4.2
const Z0 = -5.6, ZL = 11.2, Y0 = 0.6, YL = 3.6;
const livery = () => canvasTexture(1024, 512, (g, w, h) => {
  const P = (z, y) => [(z - Z0) / ZL * w, (1 - (y - Y0) / YL) * h];
  const band = (color, pts) => {
    g.fillStyle = color;
    g.beginPath();
    pts.forEach(([z, y], i) => g[i ? 'lineTo' : 'moveTo'](...P(z, y)));
    g.fill();
  };
  g.fillStyle = BLUE; g.fillRect(0, 0, w, h);
  // sottili al muso, si allargano verso la coda; verde e bianca salgono sulla deriva
  band(GREEN, [[5.1, 1.55], [0, 1.83], [-3, 1.92], [-5.6, 2.55], [-5.6, 2.25], [-3, 1.7], [0, 1.68]]);
  band(WHITE, [[5.1, 1.52], [0, 1.66], [-3, 1.68], [-5.6, 2.22], [-5.6, 1.85], [-3, 1.4], [0, 1.46]]);
  band(RED, [[5.1, 1.49], [0, 1.44], [-3, 1.38], [-5.5, 1.5], [-3, 1.08], [0, 1.28]]);
  // giunte fra i pannelli, con la fila di rivetti accanto
  const linea = (a, b) => {
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(...P(...a)); g.lineTo(...P(...b)); g.stroke();
    const [x0, y0] = P(...a), [x1, y1] = P(...b), n = Math.hypot(x1 - x0, y1 - y0) / 7;
    g.fillStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < n; i++) g.fillRect(x0 + (x1 - x0) * i / n + 2.5, y0 + (y1 - y0) * i / n, 1.4, 1.4);
  };
  for (const z of [4.3, 3.2, 0.7, -0.9, -2.4, -3.6, -4.7]) linea([z, 0.6], [z, 2.6]);
  for (const y of [1.2, 1.95]) linea([4.9, y], [-5.4, y + 0.1]);
  for (const z of [-3.9, -4.75]) linea([z, 2.1], [z - 0.45, 3.9]);
});

// sezioni della fusoliera: [z, semilarghezza, semialtezza, quota del centro]
const HULL = [[5.55, 0.02, 0.02, 1.42], [5.3, 0.22, 0.2, 1.44], [4.6, 0.43, 0.42, 1.5], [3.4, 0.56, 0.58, 1.55], [1.8, 0.66, 0.68, 1.58],
  [0, 0.72, 0.7, 1.6], [-1.6, 0.66, 0.66, 1.63], [-3.2, 0.48, 0.52, 1.66], [-4.6, 0.36, 0.38, 1.68], [-5.4, 0.29, 0.3, 1.68]];

function hull() {
  // fra le sezioni date se ne ricavano altre su una curva, sennò la fusoliera si vede a spicchi
  const N = 44, pos = [], uv = [], idx = [], S = [];
  const curva = new THREE.CatmullRomCurve3(HULL.map(([z, rx]) => new THREE.Vector3(rx, 0, z)), false, 'centripetal');
  const curva2 = new THREE.CatmullRomCurve3(HULL.map(([z, , ry, cy]) => new THREE.Vector3(ry, cy, z)), false, 'centripetal');
  for (let i = 0; i <= 54; i++) {
    const a = curva.getPoint(i / 54), b = curva2.getPoint(i / 54);
    S.push([a.z, Math.max(0.01, a.x), Math.max(0.01, b.x), b.y]);
  }
  S.forEach(([z, rx, ry, cy]) => {
    for (let i = 0; i <= N; i++) {
      const a = i / N * Math.PI * 2, x = Math.sin(a) * rx, y = cy + Math.cos(a) * ry;
      pos.push(x, y, z);
      uv.push((z - Z0) / ZL, (y - Y0) / YL);
    }
  });
  for (let j = 0; j + 1 < S.length; j++)
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + N + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// lamina di spessore t dal contorno [[a, b], ...]; flat: distesa (x, z), altrimenti di taglio (z, y)
function slab(pts, t, flat) {
  const shape = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
  g.translate(0, 0, -t / 2);
  if (flat) g.rotateX(Math.PI / 2);          // (a, b) -> (x, z)
  else g.rotateY(-Math.PI / 2);              // (a, b) -> (z, y)
  return g;
}

function model(root) {
  const lambert = (color, extra) => vernice(color, { side: THREE.DoubleSide, metalness: 0.2, ...extra });
  const add = (geometry, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    root.add(m);
    return m;
  };
  const map = livery(), paint = vernice('#ffffff', { map, side: THREE.DoubleSide, metalness: 0.25 });
  const blue = lambert(BLUE), white = lambert(WHITE), dark = lambert('#14161a'), silver = cromo(SILVER, 0.3);
  add(hull(), paint);
  // deriva, con la stessa proiezione di fianco della fusoliera
  const fin = deriva([[1.95, 1.3, 0.075, -4.15], [3.6, 0.6, 0.045, -4.85], [3.97, 0.42, 0.02, -5.03]]);
  const p = fin.attributes.position, uv = new THREE.Float32BufferAttribute(p.count * 2, 2);
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getZ(i) - Z0) / ZL, (p.getY(i) - Y0) / YL);
  fin.setAttribute('uv', uv);
  add(fin, paint);
  const number = canvasTexture(128, 128, g => {
    g.fillStyle = '#f5c518'; g.font = 'bold italic 116px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('7', 62, 68);
  });
  for (const s of [-1, 1]) {
    const m = add(new THREE.PlaneGeometry(0.85, 0.85), new THREE.MeshBasicMaterial({ map: number, transparent: true }), s * 0.075, 3.2, -4.78);
    m.rotation.y = s * Math.PI / 2;
  }
  // ali basse, piani di coda, pinne ventrali
  for (const s of [-1, 1]) {
    const lungo = sezioni => sezioni.sort((a, b) => a[0] - b[0]);
    add(ala(lungo([[s * 0.5, 1.175, 1.15, 1.29, -0.275], [s * 4.6, 0.65, 1.155, 1.285, -0.72], [s * 5.25, 0.55, 1.19, 1.25, -0.8]]), 5), blue);
    add(ala(lungo([[s * 0.3, 0.68, 1.735, 1.825, -4.42], [s * 2.1, 0.33, 1.75, 1.81, -4.82], [s * 2.35, 0.22, 1.77, 1.79, -4.9]]), 3), blue);
    for (const x of [1.9, 3.1, 4.3]) add(tra([s * x, 1.22, -1.43 + x * 0.03], [s * x, 1.22, -1.75 + x * 0.03], 0.012, 0.004, 6), dark);   // scaricatori
    add(slab([[-3.1, 1.25], [-4.6, 0.78], [-5.0, 0.78], [-5.0, 1.45]], 0.05, false), white, s * 0.28, 0, 0).rotation.z = s * 0.22;
    // fascia bianca e rossa vicino alla radice, coccarda tricolore più in fuori
    for (const [x, color] of [[1.45, WHITE], [1.78, RED]])
      add(slab([[s * x, 0.6], [s * (x + 0.3), 0.55], [s * (x + 0.3), -1.38], [s * x, -1.4]], 0.02, true), lambert(color), 0, 1.3, 0);
    [[0.52, GREEN], [0.36, WHITE], [0.2, RED]].forEach(([r, color], i) => {
      for (const [y, turn] of [[1.292 + i * 0.003, -1], [1.148 - i * 0.003, 1]]) add(new THREE.CircleGeometry(r, 24), lambert(color), s * 3.4, y, -0.65).rotation.x = turn * Math.PI / 2;
    });
    // serbatoi d'estremità, argentati e affusolati
    const tank = add(new THREE.LatheGeometry([[0, -1.9], [0.17, -1.5], [0.3, -0.6], [0.33, 0.3], [0.26, 1.2], [0, 1.85]].map(q => new THREE.Vector2(...q)), 16), silver, s * 5.45, 1.18, -0.6);
    tank.rotation.x = Math.PI / 2;
    // prese d'aria alla radice
    add(new THREE.SphereGeometry(0.42, 16, 10), blue, s * 0.62, 1.5, 0.35).scale.set(0.7, 0.8, 2.4);
    add(new THREE.CircleGeometry(0.22, 16), dark, s * 0.72, 1.5, 1.32);
  }
  add(new THREE.CylinderGeometry(0.28, 0.25, 0.45, 32, 1, true), cromo('#77706a', 0.45), 0, 1.68, -5.55).rotation.x = Math.PI / 2;      // l’ugello
  add(new THREE.CircleGeometry(0.25, 32), dark, 0, 1.68, -5.56).rotation.y = Math.PI;
  add(tra([0, 1.42, 5.5], [0, 1.42, 6.2], 0.022, 0.006, 8), silver);                                  // il tubo di Pitot

  // due posti in tandem, piloti col casco bianco, tettuccio lungo a bolla
  for (const [z, y] of [[2.55, 2.2], [1.05, 2.34]]) {
    const posto = new THREE.Group();
    posto.name = 'pilota';
    root.add(posto);
    const su = (geo, mat, x, dy, dz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, dy, dz); posto.add(m); };
    posto.position.set(0, y, z);
    su(new THREE.SphereGeometry(0.17, 24, 16), white, 0, 0, 0);
    su(new THREE.SphereGeometry(0.174, 24, 8, Math.PI * 0.12, Math.PI * 0.76, Math.PI * 0.36, Math.PI * 0.2), vetro('#101c28', 0.92), 0, 0, 0);   // visiera
    su(new THREE.BoxGeometry(0.08, 0.07, 0.07), dark, 0, -0.11, 0.13);                                  // maschera dell’ossigeno
    su(new THREE.BoxGeometry(0.34, 0.6, 0.1), dark, 0, -0.22, -0.26);                                   // seggiolino
    su(new THREE.CapsuleGeometry(0.2, 0.25, 4, 8), lambert('#33402c'), 0, -0.35, 0);
  }
  const glass = vetro('#bcd8ee', 0.3);
  add(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), glass, 0, 2.03, 1.75).scale.set(0.5, 0.62, 2.05);
  for (const z of [0.2, 1.8, 3.15]) {
    const r = Math.sqrt(1 - ((z - 1.75) / 2.05) ** 2);
    add(new THREE.TorusGeometry(1, 0.035, 6, 24, Math.PI), dark, 0, 2.03, z).scale.set(0.5 * r, 0.62 * r, 0.6);
  }
}

// ---- fumo: un anello di particelle che si allargano e svaniscono
const PUFFS = 1600, LIFE = 24, GAP = 2.2;       // limite di particelle per scia, per i telefoni
class Smoke {
  constructor(scene) {
    const n = PUFFS * 3, g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.born = new THREE.BufferAttribute(new Float32Array(n).fill(-1e6), 1);
    const color = new Float32Array(n * 3);
    (APP ? [WHITE, WHITE, WHITE] : [GREEN, WHITE, RED]).forEach((hex, k) => {
      const c = new THREE.Color(hex).convertLinearToSRGB();
      for (let i = 0; i < PUFFS; i++) color.set([c.r, c.g, c.b], (k * PUFFS + i) * 3);
    });
    g.setAttribute('position', this.pos);
    g.setAttribute('born', this.born);
    g.setAttribute('tint', new THREE.BufferAttribute(color, 3));
    this.time = performance.now();
    const uniforms = { now: { value: 0 }, pixels: { value: 800 }, life: { value: LIFE } };
    const material = new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        attribute float born; attribute vec3 tint; uniform float now, pixels, life; varying vec3 c; varying float a;
        void main() {
          float age = now - born, k = clamp(age / life, 0.0, 1.0);
          vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, k * 3.0, 0.0), 1.0);
          gl_Position = projectionMatrix * mv;
          #include <logdepthbuf_vertex>
          float size = 1.1 + 11.5 * sqrt(k);
          gl_PointSize = age > life ? 0.0 : min(380.0, size * pixels / max(1.0, -mv.z));
          c = tint; a = 0.85 * (1.0 - k) * smoothstep(0.0, 0.08, age) * smoothstep(3.0, 9.0, -mv.z) * (0.45 + 0.55 * smoothstep(14.0, 60.0, -mv.z));
        }`,
      fragmentShader: `
        #include <logdepthbuf_pars_fragment>
        varying vec3 c; varying float a;
        void main() {
          #include <logdepthbuf_fragment>
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0 || a <= 0.0) discard;
          gl_FragColor = vec4(c * (1.0 - 0.12 * gl_PointCoord.y), a * (1.0 - d * d));
        }`,
    });
    this.points = new THREE.Points(g, material);
    this.points.frustumCulled = false;
    this.points.onBeforeRender = (renderer, s, camera) => {
      uniforms.now.value = (performance.now() - this.time) / 1000;
      uniforms.pixels.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
    };
    scene.add(this.points);
    this.next = 0;
  }
  puff(points) {
    const t = (performance.now() - this.time) / 1000, i = this.next;
    points.forEach((p, k) => {
      this.pos.setXYZ(k * PUFFS + i, p.x, p.y, p.z);
      this.born.setX(k * PUFFS + i, t);
    });
    this.next = (i + 1) % PUFFS;
    this.pos.needsUpdate = this.born.needsUpdate = true;
  }
  clear() { this.born.array.fill(-1e6); this.born.needsUpdate = true; }
}

// nell'app il jet non porta la livrea della pattuglia: tinta unita grigia, vetri com'erano
function neutra(root) {
  const grigio = new THREE.MeshStandardMaterial({ color: '#8f979f', metalness: 0.35, roughness: 0.45 });
  root.traverse(o => { if (o.isMesh && o.name !== 'pilota' && o.parent?.name !== 'pilota' && ![o.material].flat().some(m => m.transparent)) o.material = grigio; });
}

export class Frecce extends Ride {
  constructor(city, scene) {
    super(city, scene);
    Object.assign(this, { eye: 2.35, chase: { dist: 22, height: 6.5 }, flies: true, yoke: true, acrobatic: true, smoke: false, vy: 0, warn: '' });
    this.surface = roofs(city);
    model(this.model.root);
    if (APP && new.target === Frecce) neutra(this.model.root);
    // il modello vero (js/frecce-vera.js) sostituisce quello disegnato quando arriva; sennò resta questo
    // (non per i caccia, che partono dalla stessa classe ma ci mettono la loro nave)
    if (new.target === Frecce) quandoServe(this.model.root, () => import('./frecce-vera.js').then(m => m.monta(this.model.root)).then(() => APP && neutra(this.model.root)).catch(e => console.warn('frecce', e)));
    this.q = new THREE.Quaternion();
    this.trail = new Smoke(scene);
    this.since = 0;
    this.camUp = new THREE.Vector3(0, 1, 0);
    this.camDir = new THREE.Vector3(0, 0, 1);
    this.cabin = new Cabina(true);
    Object.assign(this, { vel: VELOCITA.frecce, tetto: 1100 });
  }

  place(x, z, heading) {
    Object.assign(this, { x, z, heading, speed: this.vel[this.slow ? 'piano' : 'vera'][0], steer: 0, vy: 0, lean: 0, warn: '' });
    this.q.setFromAxisAngle(Y, heading);
    this.object.position.set(x, this.city.height(x, z) + 130, z);
    this.camDir.set(Math.sin(heading), 0, Math.cos(heading));
    this.camUp.set(0, 1, 0);
    this.model.root.quaternion.copy(this.q);
  }

  update(dt, input) {
    const city = this.city, T = city.terrain, pos = this.object.position, q = this.q;
    const [crociera, gas, turbo, freno] = this.vel[input.slow ? 'piano' : 'vera'];
    const want = input.manetta !== undefined ? daManetta(input.manetta, [crociera, gas, turbo, freno])
      : input.pedal ? (input.sprint ? turbo : gas) : input.brake ? freno : crociera;
    this.speed = ease(this.speed, want, 0.8, dt);
    this.steer = ease(this.steer, input.steer, 7, dt);
    const stick = input.pitch || 0;
    this.barra = stick;
    const f = Z.clone().applyQuaternion(q), u = Y.clone().applyQuaternion(q), r = X.clone().negate().applyQuaternion(q);
    this.warn = '';
    // cosa c'è sotto la traiettoria dei prossimi due secondi e mezzo
    let floor = -Infinity, low = false;
    const passo = Math.min(0.25, 20 / Math.max(1, this.speed));      // un campione almeno ogni 20 m
    for (let t = 0; t <= 2.5; t += passo) {
      const under = this.surface(pos.x + f.x * this.speed * t, pos.z + f.z * this.speed * t);
      floor = Math.max(floor, under);
      if (pos.y + f.y * this.speed * t < under + 14) low = true;
    }
    // il giro della morte del pulsante sale e torna alla quota di partenza: non va interrotto in discesa
    if (low && !(input.giro && pos.y > this.surface(pos.x, pos.z) + 30)) {
      // vicino a terra comanda la protezione: ali livellate e muso su
      this.warn = 'Troppo basso: l’aereo si rimette da solo';
      q.multiply(Q.setFromAxisAngle(Z, -Math.atan2(-r.y, u.y) * Math.min(1, 4 * dt)));
      const climb = Math.asin(Math.max(-1, Math.min(1, f.y)));
      q.premultiply(Q.setFromAxisAngle(new THREE.Vector3(-f.z, 0, f.x).normalize(), Math.max(-1.6 * dt, Math.min(1.6 * dt, 0.35 - climb))));
    } else {
      // cloche: di lato si rolla, tirando si alza il muso (anche fino al giro della morte)
      q.multiply(Q.setFromAxisAngle(Z, this.steer * 2.6 * dt));
      q.multiply(Q.setFromAxisAngle(X, -stick * (stick > 0 ? 1.15 : 0.8) * dt));
      // a leva ferma ci si raddrizza piano
      if (Math.abs(input.steer) < 0.08 && Math.abs(stick) < 0.12 && Math.abs(f.y) < 0.92) {
        q.multiply(Q.setFromAxisAngle(Z, -Math.atan2(-r.y, u.y) * Math.min(1, 1.4 * dt)));
        if (u.y > 0) q.multiply(Q.setFromAxisAngle(X, Math.asin(f.y) * Math.min(1, 0.6 * dt)));
      }
    }
    // ad ali inclinate si vira
    let turn = Math.max(-1, Math.min(1, r.y)) * 0.75;
    // oltre il bordo del Comune non c'è niente: si vira verso casa
    const cx = T.x0 + (T.nx - 1) * T.cell / 2, cz = T.z0 + (T.nz - 1) * T.cell / 2;
    const margine = Math.max(600, this.speed * 4);      // più si corre, prima si comincia a virare
    if (!city.aperta && (Math.abs(pos.x - cx) > (T.nx - 1) * T.cell / 2 - margine || Math.abs(pos.z - cz) > (T.nz - 1) * T.cell / 2 - margine)) {
      const off = Math.atan2(cx - pos.x, cz - pos.z) - Math.atan2(f.x, f.z), e = Math.atan2(Math.sin(off), Math.cos(off));
      if (Math.abs(e) > 0.3) { turn = Math.sign(e) * 0.8; this.warn = 'Fine della mappa: si torna verso la città'; }
    }
    q.premultiply(Q.setFromAxisAngle(Y, turn * dt)).normalize();

    f.copy(Z).applyQuaternion(q);
    const ceiling = city.height(pos.x, pos.z) + this.tetto;
    this.vy = f.y * this.speed;
    pos.x += f.x * this.speed * dt;
    pos.z += f.z * this.speed * dt;
    pos.y = Math.max(this.surface(pos.x, pos.z) + 4, Math.min(ceiling, pos.y + this.vy * dt));
    this.x = pos.x; this.z = pos.z;
    this.distance += this.speed * dt;
    if (Math.hypot(f.x, f.z) > 0.25) this.heading = Math.atan2(f.x, f.z);
    this.model.root.quaternion.copy(q);

    // le scie partono dalla coda: verde a sinistra, bianca al centro, rossa a destra
    this.since += this.speed * dt;
    if (!this.smoke) this.since = 0;
    const salto = Math.max(GAP, this.speed * 0.025);      // veloci, gli sbuffi si distanziano: la scia resta lunga
    for (; this.since >= salto; this.since -= salto) {       // più sbuffi per fotogramma: la scia resta continua
      const back = this.since - salto;
      this.trail.puff([2.6, 0, -2.6].map(x => new THREE.Vector3(x, 1.6, -6.4).applyQuaternion(q).add(pos).addScaledVector(f, -back)));
    }
  }

  // visuale 0: dal posto davanti; 1: dietro l'aereo, seguendo anche rolli e looping
  aim(camera, mode, dt) {
    if (mode > 1) return false;
    const pos = this.object.position, q = this.q;
    if (mode === 0) {
      camera.position.set(0, this.eye, 2.5).applyQuaternion(q).add(pos);
      camera.quaternion.copy(q).multiply(Q.setFromAxisAngle(Y, Math.PI));
      return true;
    }
    const f = Z.clone().applyQuaternion(q), u = Y.clone().applyQuaternion(q);
    const level = u.y > 0.55 && Math.abs(f.y) < 0.6 ? Y : u;
    this.camDir.lerp(f, 1 - Math.exp(-dt * 4)).normalize();
    this.camUp.lerp(level, 1 - Math.exp(-dt * 2.5)).normalize();
    camera.position.copy(pos).addScaledVector(this.camDir, -this.chase.dist).addScaledVector(this.camUp, this.chase.height);
    camera.position.y = Math.max(camera.position.y, this.city.height(camera.position.x, camera.position.z) + 2);
    camera.up.copy(this.camUp);
    camera.lookAt(pos.clone().addScaledVector(this.camDir, 6).addScaledVector(this.camUp, 1.6));
    camera.up.set(0, 1, 0);
    return true;
  }
}
