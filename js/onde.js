// Il mare in rilievo attorno a chi naviga. È una sola maglia, fitta vicino e rada al largo, che
// segue la barca: le onde le alza la scheda video, e le barche leggono la stessa identica altezza
// (stesse formule, stesso orologio). Vicino a riva, moli, ponti e nella laguna l'onda si spegne,
// sennò coprirebbe la terra: lì resta l'acqua piatta di sempre.
import * as THREE from '../vendor/three.module.min.js';
import { tempo, stato, uniformiMare, altezzaOnda, ampiezza, ONDE_MARE, TRENI_GLSL, ACQUA_GLSL, ALZATA } from './mare.js';

const RAGGIO = 180;             // metri di mare in rilievo attorno alla barca
const LATO = 112;               // vertici per lato
const N = 128, CELLA = 4;       // il campo "quanto si è lontani da terra": 512 m a passi di 4
const v = n => n.toFixed(5);
const liscio = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const alza = { get value() { return ampiezza(); } };
const FONDO = 0.72;             // il mare mosso sta tutto sopra quello piatto, sennò il cavo sparirebbe

function materiale(uniformi) {
  // il colore lo calcola tutto acqua() (js/mare.js): qui niente luci della scena
  const m = new THREE.MeshBasicMaterial({ transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniformi, uniformiMare(), { uAmpiezza: alza });
    shader.vertexShader = `uniform sampler2D uCampo;
      uniform vec2 uCentro, uOrigine;
      uniform float uBase, uOnde, uAmpiezza;
      uniform vec2 uRotta;
      varying vec3 vMondo;
      varying vec4 vMare;          // x, z sull'acqua, quanto si alza, quanto si vede
      varying float vCalma;        // 0 in laguna, 1 in mare aperto
      varying float vRiva;         // 0 sotto costa, 1 al largo
      ` + TRENI_GLSL + shader.vertexShader.replace('#include <begin_vertex>', `
        vec2 p = position.xz + uCentro;
        // le onde si contano nelle coordinate della scena, come nel mare piatto: nella carta del
        // Friuli la città è spostata, e i due strati andrebbero sfasati (macchie a zig-zag)
        vec2 pm = (modelMatrix * vec4(position, 1.0)).xz;
        vec4 campo = texture2D(uCampo, (p - uOrigine) / ${v(N * CELLA)});
        float lontano = length(position.xz) / ${v(RAGGIO)};
        float passo = ${v(RAGGIO * 2 / (LATO - 1))} * (0.22 + 2.34 * lontano * lontano);
        float quanto = campo.r * uAmpiezza * (1.0 - smoothstep(0.55, 0.92, lontano));
        vMare = vec4(pm, quanto, campo.g * (1.0 - smoothstep(0.72, 1.0, lontano)));
        vCalma = campo.a;
        vRiva = campo.r / max(campo.a, 0.01);
        vec3 transformed = vec3(position.x, uBase + campo.b + quanto * (${v(FONDO)} + treni(pm, passo).x) + 0.03, position.z);
        vMondo = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = `uniform float uOnde;
      varying vec3 vMondo;
      varying vec4 vMare;
      varying float vCalma;
      varying float vRiva;
      ` + ONDE_MARE + TRENI_GLSL + ACQUA_GLSL + shader.fragmentShader
      .replace('#include <opaque_fragment>', `
        {
          vec2 p = vMare.xy;
          float passo = max(length(dFdx(p)), length(dFdy(p)));
          // la pendenza si calcola punto per punto: l'onda è liscia anche dove la maglia è rada
          vec3 o = onde(p, passo, cameraPosition - vMondo);
          // stesso disegno e stesso colore del mare piatto, anche dove la maglia è quasi ferma:
          // sennò a riva e sotto i ponti i due strati si vedono come macchie a zig-zag
          float amp = ${ALZATA} * (0.08 + 0.92 * vCalma);
          outgoingLight = acqua(p, o.yz * amp, o.x * amp / (0.55 * max(amp, 0.3)), normalize(cameraPosition - vMondo), passo, 0.75, vCalma * smoothstep(0.15, 0.7, vRiva));
          // sotto costa le onde si frangono: fasce di schiuma che corrono verso riva, l'acqua resta piana
          float sotto = (1.0 - smoothstep(0.02, 0.2, vRiva)) * smoothstep(0.35, 0.9, uForza) * vCalma * step(0.001, vRiva);
          if (sotto > 0.0) {
            float onda = fract(vRiva * 4.0 + uOnde * 0.21 + granaM(p / 14.0) * 0.55);
            float merletto = granaM(p * 0.9 + vec2(uOnde * 0.4, -uOnde * 0.3)) * 0.6 + granaM(p * 2.7 - uOnde * 0.5) * 0.4;
            float lingua = smoothstep(0.55, 0.8, onda) * (1.0 - smoothstep(0.86, 1.0, onda));
            float chiaro = clamp(dot(uMareOrizzonte, vec3(0.3, 0.55, 0.15)) * 1.45, 0.06, 1.0);
            outgoingLight = mix(outgoingLight, vec3(0.84, 0.88, 0.89) * chiaro, sotto * lingua * smoothstep(0.45, 0.72, merletto) * 0.8 * (1.0 - smoothstep(1.0, 3.0, passo)));
          }
          diffuseColor.a = smoothstep(0.05, 0.6, vMare.w);
          if (diffuseColor.a < 0.02) discard;
        }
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
        const calma = sonda.riparo(x0 + (k % N + 0.5) * CELLA, pz), alto = liscio(12, 90, m) * calma;     // a riva l'onda è quasi ferma
        dati[k * 4] = H(alto);
        dati[k * 4 + 1] = H(liscio(4, 10, m));
        dati[k * 4 + 2] = H(dist[k] ? suolo[k] : 0);       // la terra accanto non solleva l'acqua
        dati[k * 4 + 3] = H(calma);
      }
    },
  };
}

// In burrasca il vento strappa spruzzi dalle creste: goccioline in una scatola attorno alla barca,
// che corrono col vento appena sopra l'acqua. Tutto mosso dalla scheda video.
function burrasca() {
  const n = matchMedia('(pointer: coarse)').matches ? 700 : 2200, semi = new Float32Array(n * 3);
  for (let i = 0; i < semi.length; i++) semi[i] = Math.random();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(semi, 3));
  const U = { uOnde: tempo, uForza: stato.forza, uRotta: stato.rotta, uDove: { value: new THREE.Vector3() }, uAlto: { value: 800 } };
  const punti = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `uniform float uOnde, uForza, uAlto;
      uniform vec2 uRotta;
      uniform vec3 uDove;
      varying float vA;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      ` + TRENI_GLSL + `
      void main() {
        const float L = 90.0;
        vec2 verso = vec2(uRotta.y, -uRotta.x);      // dove vanno le onde
        float vita = fract(uOnde * (0.55 + position.y * 0.5) + position.y * 7.0);
        vec2 p = position.xz * L + verso * (uOnde * (6.0 + 9.0 * uForza)) + vec2(-verso.y, verso.x) * sin(uOnde + position.y * 40.0) * 0.5;
        p = uDove.xz + mod(p - uDove.xz + L * 0.5, L) - L * 0.5;
        vec3 o = treni(p, 1.0) * ${ALZATA};
        float cima = smoothstep(0.1, 0.45, o.x);      // partono dalle creste
        vec3 qui = vec3(p.x, uDove.y + ${v(FONDO)} * ${ALZATA} + o.x + 0.15 + vita * (1.0 - vita) * (1.5 + 4.0 * position.y * position.y), p.y);
        vec4 mvPosition = viewMatrix * vec4(qui, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        vA = smoothstep(0.62, 0.95, uForza) * cima * (1.0 - vita) * (1.0 - smoothstep(30.0, 45.0, length(p - uDove.xz)));
        gl_PointSize = vA > 0.01 ? clamp((0.07 + 0.16 * vita) * projectionMatrix[1][1] * uAlto * 0.5 / max(-mvPosition.z, 1.0), 1.5, 40.0) : 0.0;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `varying float vA;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 c = gl_PointCoord * 2.0 - 1.0;
        float a = (1.0 - smoothstep(0.1, 1.0, dot(c, c))) * vA * 0.75;
        if (a < 0.02) discard;
        gl_FragColor = vec4(0.9, 0.93, 0.95, a);
        #include <colorspace_fragment>
      }` }));
  punti.frustumCulled = false;
  punti.renderOrder = 3;
  punti.visible = false;
  punti.onBeforeRender = renderer => { U.uAlto.value = renderer.domElement.height; };
  // x, z nelle coordinate di chi guida; nella carta del Friuli la città è spostata
  punti.userData.segui = (x, z, y, genitore) => {
    const m = genitore?.matrixWorld.elements;
    U.uDove.value.set(m ? m[0] * x + m[12] : x, y + (m ? m[13] : 0), m ? m[10] * z + m[14] : z);
    punti.visible = stato.forza.value > 0.6;
  };
  return punti;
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
  const schizzi = burrasca();
  scene.add(schizzi);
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
  const base = () => uniformi.uBase.value;
  return scene.userData.mareAlto = {
    segui(x, z, sonda) {
      stato.avanza();
      // un salto (partenza, teletrasporto, ingresso in città): il campo si rifà subito
      if (!ora || Math.hypot(x - ora.x, z - ora.z) > 100) {
        const c = campo(x, z, sonda);
        c.avanti(N);
        metti(c);
      } else {
        // si rifà anche se il fondo è cambiato dopo (la città che finisce di caricarsi)
        if (!nuovo && (Math.hypot(x - ora.x, z - ora.z) > 40 || Math.abs(sonda.quota(ora.x, ora.z) - ora.base) > 0.1)) nuovo = campo(x, z, sonda);
        if (nuovo?.avanti(10)) metti(nuovo);
      }
      const passo = RAGGIO * 2 * 0.22 / (LATO - 1);              // a scatti di maglia, sennò l'acqua vibra
      uniformi.uCentro.value.set(Math.round(x / passo) * passo, Math.round(z / passo) * passo);
      mesh.position.set(uniformi.uCentro.value.x, 0, uniformi.uCentro.value.y);
      mesh.visible = true;
      schizzi.userData.segui(x, z, base(), mesh.parent);
    },
    // di quanto l'acqua in (x, z) sta sopra il mare piatto
    sopra(x, z) {
      if (!ora) return 0;
      const quanto = leggi(x, z, 0) * ampiezza();
      const m = mesh.parent?.matrixWorld.elements;               // le stesse coordinate dello shader
      return quanto > 0.001 ? quanto * (FONDO + altezzaOnda(m ? m[0] * x + m[12] : x, m ? m[10] * z + m[14] : z, tempo.value)) + 0.03 : 0;
    },
    nascondi() { mesh.visible = schizzi.visible = false; ora = nuovo = null; },
  };
}
