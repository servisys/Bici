// Il mare in rilievo attorno a chi naviga. È una sola maglia, fitta vicino e rada al largo, che
// segue la barca: le onde le alza la scheda video, e le barche leggono la stessa identica altezza
// (stesse formule, stesso orologio). Vicino a riva, moli, ponti e nella laguna l'onda si spegne,
// sennò coprirebbe la terra: lì resta l'acqua piatta di sempre.
import * as THREE from '../vendor/three.module.min.js';
import { tempo, stato, ONDE_MARE } from './mare.js';

const RAGGIO = 180;             // metri di mare in rilievo attorno alla barca
const LATO = 112;               // vertici per lato
const N = 128, CELLA = 4;       // il campo "quanto si è lontani da terra": 512 m a passi di 4
// lunghezza (m), ampiezza (m), direzione rispetto a quella del vento
const TRENI = [[24, 0.30, 0.22, -1], [13, 0.16, -0.5, -0.87], [41, 0.14, 0.6, -0.8]];
const v = n => n.toFixed(5);
const liscio = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ampiezza = () => 0.5 + stato.forza.value * 1.3;
const alza = { get value() { return ampiezza(); } };
const FONDO = 0.62;             // il mare mosso sta tutto sopra quello piatto, sennò il cavo sparirebbe

// ---- la stessa onda scritta due volte: per le barche e per la scheda video
function altezza(x, z, t) {
  const [c, s] = stato.rotta.value.toArray();
  let h = 0;
  TRENI.forEach(([lunga, a, dx0, dz0], i) => {
    const l = Math.hypot(dx0, dz0), dx = (dx0 * c - dz0 * s) / l, dz = (dx0 * s + dz0 * c) / l;
    const k = 6.2832 / lunga, lungo = (x * dx + z * dz) * k, largo = (z * dx - x * dz) * k;
    const f = lungo - t * Math.sqrt(9.81 * k) * 0.75 + 1.4 * Math.sin(largo * 0.21 + i * 2.1);
    const onda = Math.sin(f), gruppo = 0.8 + 0.3 * Math.sin(lungo * 0.13 + largo * 0.31 - t * 0.21 + i);
    h += a * gruppo * (onda + 0.2 * (onda * onda - 0.5));
  });
  return h;
}

const GLSL_ONDA = `
uniform float uOnde, uAmpiezza;
uniform vec2 uRotta;
float ondaAlta(vec2 p, float passo) {
  float h = 0.0, lungo, largo, f, s;
  vec2 d; float k;
${TRENI.map(([lunga, a, dx0, dz0], i) => {
    const l = Math.hypot(dx0, dz0), k = 6.2832 / lunga;
    return `  d = vec2(${v(dx0 / l)} * uRotta.x - ${v(dz0 / l)} * uRotta.y, ${v(dx0 / l)} * uRotta.y + ${v(dz0 / l)} * uRotta.x);
  lungo = dot(p, d) * ${v(k)}; largo = (p.y * d.x - p.x * d.y) * ${v(k)};
  f = lungo - uOnde * ${v(Math.sqrt(9.81 * k) * 0.75)} + 1.4 * sin(largo * 0.21 + ${v(i * 2.1)});
  s = sin(f);
  h += ${v(a)} * (0.8 + 0.3 * sin(lungo * 0.13 + largo * 0.31 - uOnde * 0.21 + ${v(i)})) * (s + 0.2 * (s * s - 0.5)) * (1.0 - smoothstep(${v(lunga / 4)}, ${v(lunga / 2.2)}, passo));`;
  }).join('\n')}
  return h;
}
`;

function materiale(uniformi) {
  const m = new THREE.MeshPhongMaterial({ color: '#4f93b8', specular: '#0d161a', shininess: 120, transparent: true,
    emissive: '#04121a', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniformi, { uOnde: tempo, uForza: stato.forza, uCoperto: stato.coperto, uRotta: stato.rotta, uAmpiezza: alza });
    shader.vertexShader = `uniform sampler2D uCampo;
      uniform vec2 uCentro, uOrigine;
      uniform float uBase;
      varying vec3 vMare;          // x, z, altezza dell'onda
      varying vec3 vPendio;        // pendenza x, z; quanto si vede
      ` + GLSL_ONDA + shader.vertexShader.replace('#include <begin_vertex>', `
        vec2 p = position.xz + uCentro;
        vec4 campo = texture2D(uCampo, (p - uOrigine) / ${v(N * CELLA)});
        float lontano = length(position.xz) / ${v(RAGGIO)};
        float passo = ${v(RAGGIO * 2 / (LATO - 1))} * (0.22 + 2.34 * lontano * lontano);
        float quanto = campo.r * uAmpiezza * (1.0 - smoothstep(0.55, 0.92, lontano));
        float h = ondaAlta(p, passo);
        vPendio = vec3((ondaAlta(p + vec2(0.4, 0.0), passo) - h) / 0.4 * quanto, (ondaAlta(p + vec2(0.0, 0.4), passo) - h) / 0.4 * quanto,
          campo.g * (1.0 - smoothstep(0.72, 1.0, lontano)));
        vMare = vec3(p, h * quanto);
        vec3 transformed = vec3(position.x, uBase + campo.b + quanto * (${v(FONDO)} + h) + 0.03, position.z);`);
    shader.fragmentShader = `varying vec3 vMare;
      varying vec3 vPendio;
      uniform float uOnde;
      ` + ONDE_MARE + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 p = vMare.xy;
        float passo = max(length(dFdx(p)), length(dFdy(p)));
        {
          // lo stesso colore del mare tutt'intorno, più scuro nel cavo e turchese sulle creste
          vec3 mare = ondeMare(vec3(0.078, 0.292, 0.479), p, passo);
          float cima = clamp(vMare.z * 1.5, -1.0, 1.0);
          mare = mix(mare, vec3(0.015, 0.12, 0.23), clamp(-cima, 0.0, 1.0) * 0.45);
          mare = mix(mare, vec3(0.10, 0.50, 0.55), clamp(cima, 0.0, 1.0) * 0.5);
          // la schiuma sulle creste, di più quando c'è vento
          float bianco = smoothstep(0.62 - uForza * 0.42, 0.95 - uForza * 0.3, vMare.z)
            * smoothstep(0.42, 0.72, granaM(p * 0.9 - uOnde * 0.7) * 0.65 + granaM(p * 3.1 + uOnde) * 0.35);
          diffuseColor.rgb = mix(mare, vec3(0.82, 0.88, 0.9), bianco * (1.0 - smoothstep(1.0, 3.0, passo)));
          diffuseColor.a = smoothstep(0.05, 0.6, vPendio.z);
          if (diffuseColor.a < 0.02) discard;
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // le increspature, punto per punto: due treni corti e una grana, spenti dove sarebbero sfarfallio
          vec2 g = vPendio.xy;
          float storto = granaM(p / 3.0 + uOnde * 0.2) * 6.0 + granaM(p.yx / 1.3 - uOnde * 0.3) * 2.5;
          vec3 treni[3] = vec3[3](vec3(0.45, -0.89, 4.6), vec3(-0.8, -0.6, 2.1), vec3(0.94, -0.34, 0.95));
          for (int i = 0; i < 3; i++) {
            float k = 6.2832 / treni[i].z, peso = 1.0 - smoothstep(treni[i].z / 7.0, treni[i].z / 2.5, passo);
            g += treni[i].xy * cos(dot(p, treni[i].xy) * k - uOnde * sqrt(9.81 * k) * 0.75 + storto * float(i + 1)) * (0.06 + 0.05 * uForza) * peso
              * (0.35 + 1.3 * granaM(p / (treni[i].z * 2.3) - uOnde * 0.15));
          }
          normal = normalize((viewMatrix * vec4(-g.x, 1.0, -g.y, 0.0)).xyz);
        }`)
      .replace('#include <opaque_fragment>', `
        // di taglio l'acqua riflette il cielo
        outgoingLight = mix(outgoingLight, fogColor * vec3(0.86, 0.96, 1.08), pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 4.0) * 0.6);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'onde-rilievo';
  return m;
}

function maglia() {
  const pos = [], idx = [], nrm = [];
  const dove = i => { const u = i / (LATO - 1) * 2 - 1; return RAGGIO * (0.22 * u + 0.78 * u * u * u); };
  for (let j = 0; j < LATO; j++) for (let i = 0; i < LATO; i++) { pos.push(dove(i), 0, dove(j)); nrm.push(0, 1, 0); }
  for (let j = 0; j + 1 < LATO; j++)
    for (let i = 0; i + 1 < LATO; i++) {
      const a = j * LATO + i;
      idx.push(a, a + LATO, a + 1, a + 1, a + LATO, a + LATO + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

// Il campo attorno alla barca: per ogni casella quanto l'onda può alzarsi (r), se il mare in
// rilievo si vede (g) e il dislivello del suolo (b). Si calcola a poco a poco, per non scattare.
function campo(x, z, sonda) {
  const x0 = Math.round(x / CELLA - N / 2) * CELLA, z0 = Math.round(z / CELLA - N / 2) * CELLA;
  const dist = new Float32Array(N * N), suolo = new Float32Array(N * N), base = sonda.quota(x, z);
  let riga = 0;
  return {
    x, z, x0, z0, base,
    avanti(righe) {
      for (const fine = Math.min(N, riga + righe); riga < fine; riga++)
        for (let i = 0; i < N; i++) {
          const px = x0 + (i + 0.5) * CELLA, pz = z0 + (riga + 0.5) * CELLA, k = riga * N + i;
          const q = sonda.quota(px, pz) - base;
          suolo[k] = Math.max(-2, Math.min(2, q));
          // un dosso o uno scalino non è mare
          dist[k] = Math.abs(q) < 1.5 && sonda.acqua(px, pz) ? 1e3 : 0;
        }
      return riga >= N;
    },
    chiudi(dati) {
      // distanza da terra, in caselle: due passate
      const passa = (da, a, verso) => {
        for (let j = da; j !== a; j += verso)
          for (let i = verso > 0 ? 0 : N - 1; i >= 0 && i < N; i += verso) {
            const k = j * N + i;
            let d = dist[k];
            if (i - verso >= 0 && i - verso < N) d = Math.min(d, dist[k - verso] + 1);
            if (j - verso >= 0 && j - verso < N) {
              d = Math.min(d, dist[k - verso * N] + 1);
              if (i > 0) d = Math.min(d, dist[k - verso * N - 1] + 1.414);
              if (i < N - 1) d = Math.min(d, dist[k - verso * N + 1] + 1.414);
            }
            dist[k] = d;
          }
      };
      passa(0, N, 1);
      passa(N - 1, -1, -1);
      const H = THREE.DataUtils.toHalfFloat;
      for (let k = 0; k < N * N; k++) {
        const m = dist[k] * CELLA, j = k / N | 0, pz = z0 + (j + 0.5) * CELLA;
        const alto = liscio(8, 48, m) * sonda.riparo(x0 + (k % N + 0.5) * CELLA, pz);
        dati[k * 4] = H(alto);
        dati[k * 4 + 1] = H(liscio(4, 10, m));
        dati[k * 4 + 2] = H(suolo[k]);
        dati[k * 4 + 3] = H(1);
      }
    },
  };
}

// Uno per scena. "sonda" dice com'è il posto: acqua(x, z), quota(x, z) del mare piatto,
// riparo(x, z) da 0 (laguna) a 1 (mare aperto)
export function mareAlto(scene) {
  if (scene.userData.mareAlto) return scene.userData.mareAlto;
  const dati = new Uint16Array(N * N * 4);
  const foto = new THREE.DataTexture(dati, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  foto.magFilter = foto.minFilter = THREE.LinearFilter;
  const uniformi = { uCampo: { value: foto }, uCentro: { value: new THREE.Vector2() }, uOrigine: { value: new THREE.Vector2() }, uBase: { value: 0 } };
  const mesh = new THREE.Mesh(maglia(), materiale(uniformi));
  mesh.frustumCulled = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 0.5;
  mesh.visible = false;
  scene.add(mesh);
  let ora = null, nuovo = null;
  const metti = c => {
    c.chiudi(dati);
    foto.needsUpdate = true;
    uniformi.uOrigine.value.set(c.x0, c.z0);
    uniformi.uBase.value = c.base;
    ora = c;
    nuovo = null;
  };
  // il valore del campo in (x, z), come lo legge la scheda video
  const leggi = (x, z, canale) => {
    const u = Math.max(0, Math.min(N - 1.001, (x - ora.x0) / CELLA - 0.5)), w = Math.max(0, Math.min(N - 1.001, (z - ora.z0) / CELLA - 0.5));
    const i = u | 0, j = w | 0, a = u - i, b = w - j, D = (i, j) => THREE.DataUtils.fromHalfFloat(dati[(j * N + i) * 4 + canale]);
    return (D(i, j) * (1 - a) + D(i + 1, j) * a) * (1 - b) + (D(i, j + 1) * (1 - a) + D(i + 1, j + 1) * a) * b;
  };
  return scene.userData.mareAlto = {
    segui(x, z, sonda) {
      stato.avanza();
      // un salto (partenza, teletrasporto, ingresso in città): il campo si rifà subito
      if (!ora || Math.hypot(x - ora.x, z - ora.z) > 100) {
        const c = campo(x, z, sonda);
        c.avanti(N);
        metti(c);
      } else {
        if (!nuovo && Math.hypot(x - ora.x, z - ora.z) > 40) nuovo = campo(x, z, sonda);
        if (nuovo?.avanti(10)) metti(nuovo);
      }
      const passo = RAGGIO * 2 * 0.22 / (LATO - 1);              // a scatti di maglia, sennò l'acqua vibra
      uniformi.uCentro.value.set(Math.round(x / passo) * passo, Math.round(z / passo) * passo);
      mesh.position.set(uniformi.uCentro.value.x, 0, uniformi.uCentro.value.y);
      mesh.visible = true;
    },
    // di quanto l'acqua in (x, z) sta sopra il mare piatto
    sopra(x, z) {
      if (!ora) return 0;
      const quanto = leggi(x, z, 0) * ampiezza();
      return quanto > 0.001 ? quanto * (FONDO + altezza(x, z, tempo.value)) + 0.03 : 0;
    },
    nascondi() { mesh.visible = false; ora = nuovo = null; },
  };
}
