// Le nuvole vere, nello spazio: cumuli sparsi o strato coperto secondo il meteo, spinte dal vento.
// Si vedono da terra, ci si entra volando e da sopra si guarda il mare di nuvole.
// La scheda video fa quasi tutto: le celle di una griglia attorno alla telecamera, ognuna con o
// senza nuvola secondo una tabella fissa (così il conto si può rifare anche qui, per sapere
// quando si è dentro). Ogni nuvola è un mucchio di batuffoli sempre rivolti verso chi guarda.
import * as THREE from '../vendor/three.module.min.js';

const CELLA = 750, LATO = 64;                 // metri di una cella; la tabella si ripete ogni 64
const tocco = matchMedia('(pointer: coarse)').matches;
const N = tocco ? 14 : 16, K = tocco ? 8 : 10;      // celle per lato e batuffoli per nuvola
const BASE = 380;                             // metri sopra il suolo: l'aereo le attraversa, le Frecce le superano

const sfuma = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// numeri a caso sempre uguali
function caso(seme) {
  return () => (seme = (seme * 16807) % 2147483647) / 2147483647;
}

// il batuffolo: tanti cerchi sfumati, più sodo in mezzo e sfilacciato ai bordi
function batuffolo() {
  const c = document.createElement('canvas'), r = caso(11);
  c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 70; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 40, raggio = 8 + r() * 18 * (1 - d / 60);
    const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d * 0.8;
    const s = g.createRadialGradient(x, y, 0, x, y, raggio);
    s.addColorStop(0, 'rgba(255,255,255,0.34)');
    s.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = s;
    g.fillRect(x - raggio, y - raggio, raggio * 2, raggio * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  return t;
}

// con il cielo fotografico (js/aria.js) da terra bastano le nuvole della foto: quelle nello spazio
// compaiono salendo
export const velate = { value: 0 };

export function nuvole(scene) {
  const r = caso(4177);
  const tabella = new Float32Array(LATO * LATO * 4).map(() => r());      // c'è?, spostamento x e z, grandezza
  const dati = new THREE.DataTexture(tabella, LATO, LATO, THREE.RGBAFormat, THREE.FloatType);
  dati.needsUpdate = true;
  // i batuffoli di una nuvola: posizione dentro il mucchio (x, z in -1..1, y in 0..1) e grandezza
  const mucchio = Array.from({ length: K }, (_, k) => {
    const a = k * 2.4 + r(), d = k ? 0.25 + 0.75 * Math.sqrt(k / K) : 0;
    return [Math.cos(a) * d, (1 - d) * (0.6 + 0.4 * r()) + 0.15 * r(), Math.sin(a) * d, 1 - 0.45 * d + 0.2 * r()];
  });

  const g = new THREE.InstancedBufferGeometry();
  g.index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  const cella = new Float32Array(N * N * K * 2), posto = new Float32Array(N * N * K * 4);
  // dalle celle lontane a quelle vicine: la trasparenza si somma quasi nell'ordine giusto
  const celle = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) celle.push([i - N / 2, j - N / 2]);
  celle.sort((a, b) => Math.hypot(...b) - Math.hypot(...a));
  celle.forEach(([i, j], c) => mucchio.forEach((m, k) => {
    cella.set([i, j], (c * K + k) * 2);
    posto.set(m, (c * K + k) * 4);
  }));
  g.setAttribute('cella', new THREE.InstancedBufferAttribute(cella, 2));
  g.setAttribute('posto', new THREE.InstancedBufferAttribute(posto, 4));
  g.instanceCount = N * N * K;

  const lontano = CELLA * N / 2;
  const U = {
    mappa: { value: batuffolo() }, dati: { value: dati },
    vento: { value: new THREE.Vector2() }, quota: { value: BASE },
    quante: { value: 0 }, strato: { value: 0 }, sopra: { value: 0 },
    chiaro: { value: new THREE.Color(1, 1, 1) }, ombra: { value: new THREE.Color(0.55, 0.6, 0.7) },
    foschia: { value: new THREE.Color('#cfdfea') },
    velate,
  };
  const materiale = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec2 cella; attribute vec4 posto;
      uniform highp sampler2D dati; uniform vec2 vento; uniform float quota, quante, strato;
      varying vec2 vUv; varying float vAlto, vVelo, vLontano;
      void main() {
        vec2 qui = floor((cameraPosition.xz - vento) / ${CELLA.toFixed(1)}) + cella;
        vec4 t = texelFetch(dati, ivec2(mod(qui, ${LATO.toFixed(1)})), 0);
        if (t.r >= quante) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float raggio = mix(210.0 + 190.0 * t.a * t.a, 470.0, strato);
        float mezzo = raggio * mix(0.62, 0.82, strato) * posto.w;
        vec3 p;
        p.xz = (qui + 0.2 + 0.6 * t.gb) * ${CELLA.toFixed(1)} + vento + posto.xz * raggio * (t.g > 0.5 ? 1.0 : -1.0);
        p.y = quota + (t.b - 0.5) * mix(90.0, 20.0, strato) + posto.y * mix(raggio * 0.6, 45.0, strato);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float d = length(mv.xyz);
        // schiacciati se è uno strato
        mv.xy += position.xy * vec2(mezzo, mezzo * mix(0.72, 0.42, strato));
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
        vUv = vec2(t.a > 0.5 ? position.x : -position.x, position.y) * 0.5 + 0.5;
        vAlto = posto.y + position.y * 0.45;
        // svaniscono al bordo della griglia e quando arrivano addosso
        float piano = length(p.xz - cameraPosition.xz);
        vVelo = (1.0 - smoothstep(${(lontano * 0.7).toFixed(1)}, ${(lontano * 0.98).toFixed(1)}, piano)) * smoothstep(mezzo * 0.15, mezzo * 1.1, d);
        vLontano = smoothstep(1200.0, ${(lontano * 1.1).toFixed(1)}, piano);
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform sampler2D mappa; uniform vec3 chiaro, ombra, foschia; uniform float sopra, strato, quota, velate;
      varying vec2 vUv; varying float vAlto, vVelo, vLontano;
      void main() {
        #include <logdepthbuf_fragment>
        float a = texture2D(mappa, vUv).a * vVelo;
        a *= mix(1.0, smoothstep(50.0, 300.0, cameraPosition.y - quota + ${BASE.toFixed(1)}), velate);
        if (a < 0.012) discard;
        vec3 col = mix(ombra, chiaro, clamp(mix(vAlto, 0.75 + 0.35 * vAlto, sopra), 0.0, 1.0));
        col = mix(col, foschia, vLontano * 0.75);
        gl_FragColor = vec4(col, min(1.0, a * mix(1.5, 1.6, strato)));
        #include <colorspace_fragment>
      }`,
  });
  const ammasso = new THREE.Mesh(g, materiale);
  ammasso.frustumCulled = false;
  ammasso.renderOrder = 1001;         // dopo il velo della notte: il colore giusto lo hanno già

  // il mare di nuvole fino all'orizzonte, solo visto da sopra uno strato
  const distesa = new THREE.Mesh(new THREE.PlaneGeometry(80000, 80000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vQui;
      void main() {
        vQui = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vQui, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform vec2 vento; uniform float sopra, strato, quante; uniform vec3 chiaro, ombra, foschia; varying vec3 vQui;
      float h(vec2 p) { return fract(sin(dot(mod(p, 289.0), vec2(127.1, 311.7))) * 43758.5453); }
      float grana(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        #include <logdepthbuf_fragment>
        float d = length(vQui.xz - cameraPosition.xz);
        vec2 p = (vQui.xz - vento) / 900.0;
        float n = grana(p) * 0.6 + grana(p * 2.7) * 0.3 + grana(p * 7.0) * 0.1;
        float a = smoothstep(0.85 - quante * 0.75, 1.15 - quante * 0.75, n) * sopra * strato
          * smoothstep(${(lontano * 0.55).toFixed(1)}, ${(lontano * 0.95).toFixed(1)}, d);
        if (a < 0.012) discard;
        vec3 col = mix(ombra, chiaro, smoothstep(0.25, 0.8, n));
        gl_FragColor = vec4(mix(col, foschia, smoothstep(5000.0, 34000.0, d)), a * (1.0 - smoothstep(30000.0, 39000.0, d)));
        #include <colorspace_fragment>
      }`,
  }));
  distesa.frustumCulled = false;
  distesa.renderOrder = 1000.5;
  distesa.material.side = THREE.DoubleSide;

  // dentro la nuvola non si vede niente
  const bianco = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { colore: { value: new THREE.Color() }, quanto: { value: 0 } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform vec3 colore; uniform float quanto;
      void main() { gl_FragColor = vec4(colore, quanto);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, depthTest: false,
  }));
  bianco.frustumCulled = false;
  bianco.renderOrder = 1002.5;
  ammasso.visible = distesa.visible = bianco.visible = false;
  scene.add(ammasso, distesa, bianco);

  const occhio = new THREE.Vector3();
  let suoloLento = null, spingi = [0, 0], voluto = null;
  // il cielo cambia piano: le nuvole compaiono e spariscono poche alla volta
  function verso(dt) {
    if (!voluto) return;
    for (const k of ['quante', 'strato']) U[k].value += Math.max(-dt / 8, Math.min(dt / 8, voluto[k] - U[k].value));
    ammasso.visible = U.quante.value > 0.001;
    if (!ammasso.visible) distesa.visible = bianco.visible = false;
  }

  // quanto la telecamera è immersa in un batuffolo (0..1)
  function immersione() {
    const i0 = Math.floor((occhio.x - U.vento.value.x) / CELLA), j0 = Math.floor((occhio.z - U.vento.value.y) / CELLA);
    const s = U.strato.value, giro = v => ((v % LATO) + LATO) % LATO;
    let dentro = 0;
    for (let i = i0 - 1; i <= i0 + 1; i++)
      for (let j = j0 - 1; j <= j0 + 1; j++) {
        const o = (giro(j) * LATO + giro(i)) * 4, [c, gx, gz, a] = [tabella[o], tabella[o + 1], tabella[o + 2], tabella[o + 3]];
        if (c >= U.quante.value) continue;
        const raggio = THREE.MathUtils.lerp(210 + 190 * a * a, 470, s), verso = gx > 0.5 ? 1 : -1;
        const x = (i + 0.2 + 0.6 * gx) * CELLA + U.vento.value.x, z = (j + 0.2 + 0.6 * gz) * CELLA + U.vento.value.y;
        const y = U.quota.value + (gz - 0.5) * THREE.MathUtils.lerp(90, 20, s);
        for (const m of mucchio) {
          const mezzo = raggio * THREE.MathUtils.lerp(0.62, 0.82, s) * m[3];
          const e = Math.hypot(occhio.x - x - m[0] * raggio * verso, occhio.z - z - m[2] * raggio * verso,
            (occhio.y - y - m[1] * THREE.MathUtils.lerp(raggio * 0.6, 45, s)) / THREE.MathUtils.lerp(0.75, 0.45, s)) / mezzo;
          dentro = Math.max(dentro, 1 - sfuma(0.3, 0.85, e));
        }
      }
    return dentro;
  }

  return {
    // quante: parte di celle con la nuvola; strato: 0 cumuli, 1 coperto; vento in m/s verso x, z
    tempo({ quante, strato, x, z, chiaro, ombra, foschia }) {
      // la prima volta, o passando da niente, si mette subito
      if (!voluto || !quante && !voluto.quante) { U.quante.value = quante; U.strato.value = strato; }
      voluto = { quante, strato };
      spingi = [x, z];
      U.chiaro.value.copy(chiaro);
      U.ombra.value.copy(ombra);
      U.foschia.value.copy(foschia);
      bianco.material.uniforms.colore.value.copy(ombra).lerp(chiaro, 0.6);
      verso(0);
    },
    // a ogni fotogramma; suolo: quota del terreno sotto chi gioca. Torna quanto si è sopra le nuvole (0..1)
    muovi(dt, camera, suolo) {
      const giro = CELLA * LATO, v = U.vento.value;
      v.set((v.x + spingi[0] * dt) % giro, (v.y + spingi[1] * dt) % giro);
      // il suolo si segue piano, sennò le nuvole salirebbero e scenderebbero a ogni dosso
      suoloLento = suoloLento === null || Math.abs(suolo - suoloLento) > 1500 ? suolo : suoloLento + (suolo - suoloLento) * Math.min(1, dt / 6);
      U.quota.value = suoloLento + BASE - U.strato.value * 30;
      verso(dt);
      if (!ammasso.visible) return 0;
      camera.getWorldPosition(occhio);
      const cima = U.quota.value + THREE.MathUtils.lerp(170, 90, U.strato.value);
      const sopra = sfuma(cima - 40, cima + 90, occhio.y);
      U.sopra.value = sopra;
      distesa.visible = sopra > 0 && U.strato.value > 0;
      distesa.position.set(occhio.x, U.quota.value + 30, occhio.z);
      const dentro = Math.abs(occhio.y - U.quota.value - 70) < 420 ? immersione() : 0;
      bianco.visible = dentro > 0.01;
      bianco.material.uniforms.quanto.value = dentro * 0.86;
      return sopra;
    },
  };
}
