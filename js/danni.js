// I danni che si vedono dopo una botta forte: il parabrezza si crepa a ragnatela, i finestrini vanno
// in frantumi, lo specchietto dalla parte colpita salta via. ripara() rimette tutto a posto.
import * as THREE from '../vendor/three.module.min.js';

const VETRO = /window|windshield|rearwindow|vetr|glass/i, NON_VETRO = /gasket|wiper|light|head|tail/i;
const caso = (a, b) => a + Math.random() * (b - a);

// la ragnatela si disegna sul vetro nelle misure del mezzo (non servono immagini)
function crepato(mat, inMezzo, centro, raggio) {
  const m = mat.clone();
  m.envMap = mat.envMap;
  m.transparent = true;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uInMezzo: { value: inMezzo }, uCentro: { value: centro }, uRaggio: { value: raggio } });
    s.vertexShader = 'uniform mat4 uInMezzo;\nvarying vec3 vCrepa;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCrepa = (uInMezzo * vec4(position, 1.0)).xyz;');
    s.fragmentShader = 'uniform vec3 uCentro;\nuniform float uRaggio;\nvarying vec3 vCrepa;\n' + s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
  vec3 d = (vCrepa - uCentro) / uRaggio;
  float r = length(d), a = atan(d.y, d.x + d.z * 0.7);
  float raggi = 1.0 - smoothstep(0.006, 0.017, abs(fract(a * 2.2282 + sin(r * 11.0 + a * 3.0) * 0.07) - 0.5) * r);
  float cerchi = (1.0 - smoothstep(0.004, 0.012, abs(fract(r * 6.0 + sin(a * 14.0) * 0.06) - 0.5) / 6.0)) * step(r, 0.55);
  float crepa = max(raggi, cerchi) * (1.0 - smoothstep(0.6, 1.0, r)) + (1.0 - smoothstep(0.03, 0.1, r));
  crepa = min(1.0, crepa);
  gl_FragColor = mix(gl_FragColor, vec4(0.85, 0.9, 0.93, 0.95), crepa * 0.85);`);
  };
  m.customProgramCacheKey = () => 'crepa';
  return m;
}

export function danni(ride) {
  let rotti = [], volanti = [];
  const nome = o => `${o.name} ${o.parent?.name || ''}`;
  const misura = (o, giu) => {
    const M = new THREE.Matrix4().multiplyMatrices(giu, o.matrixWorld);
    o.geometry.computeBoundingBox();
    const box = o.geometry.boundingBox.clone().applyMatrix4(M);
    return { M, box, c: box.getCenter(new THREE.Vector3()), s: box.getSize(new THREE.Vector3()) };
  };

  function vola(o, via, suolo) {
    const copia = new THREE.Mesh(o.geometry, o.material);
    o.matrixWorld.decompose(copia.position, copia.quaternion, copia.scale);
    // le forme hanno l'origine al centro del mezzo: si fa girare il pezzo attorno al suo centro
    const centro = o.geometry.boundingBox.getCenter(new THREE.Vector3());
    const perno = new THREE.Group();
    perno.position.copy(centro).applyMatrix4(o.matrixWorld);
    copia.position.sub(perno.position);
    perno.add(copia);
    ride.object.parent?.add(perno);
    volanti.push({ perno, v: via, suolo: suolo + 0.08, t: 12, giro: new THREE.Vector3(caso(-9, 9), caso(-9, 9), caso(-9, 9)) });
  }

  return {
    // c: forza della botta (m/s persi); lx, lz: punto colpito rispetto al mezzo; fx: le schegge di urti.js
    botta(c, lx, lz, fx) {
      if (c < 6) return;
      const root = ride.model.root;
      root.updateWorldMatrix(true, true);
      const giu = root.matrixWorld.clone().invert(), suolo = ride.object.position.y;
      const visibili = [];
      const cerca = o => {
        if (!o.visible || o.userData.guidatore) return;
        if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh) visibili.push(o);
        for (const f of o.children) cerca(f);
      };
      cerca(root);
      const colpito = new THREE.Vector3(lx, 1, lz), fianco = Math.sign(lx);
      for (const o of visibili) {
        const chi = nome(o);
        if (/mirror/i.test(chi)) {
          const { c: p } = misura(o, giu);
          if (c > 7 && Math.abs(lx) > 0.3 && Math.sign(p.x) === Math.sign(lx) && lz > -1) {
            const via = p.clone().setY(0).setZ(0).normalize().multiplyScalar(caso(2, 4)).applyQuaternion(ride.object.quaternion);
            via.y = caso(2, 3.5);
            o.visible = false;
            rotti.push({ o });
            vola(o, via, suolo);
          }
          continue;
        }
        if (NON_VETRO.test(chi) || !(VETRO.test(chi) || VETRO.test(o.material.name || '')) || rotti.some(r => r.o === o)) continue;
        const { M, box, c: p, s } = misura(o, giu);
        const tutto = s.x > 1.2 && s.z > 1.6;            // tutti i vetri in un pezzo solo (mezzi presi in giro, corriera)
        const davanti = !tutto && p.z > 0.2 && s.x > 0.9;
        if (davanti ? lz > 0 || c > 10 : tutto) {
          // si crepa dove ha preso
          const dove = colpito.clone().clamp(box.min, box.max);
          if (davanti) dove.set(THREE.MathUtils.clamp(lx * 0.6, box.min.x + 0.3, box.max.x - 0.3), p.y, p.z);
          else {
            // davanti o dietro del giro dei vetri: il punto più avanti (o indietro) nella metà alta,
            // che è il parabrezza (o il lunotto) e non il vetro di un faro
            const verso = lz > 0 ? 1 : -1, pos = o.geometry.attributes.position, v = new THREE.Vector3();
            let meglio = -Infinity;
            for (let i = 0; i < pos.count; i++) {
              v.fromBufferAttribute(pos, i).applyMatrix4(M);
              if (v.y > box.min.y + s.y * 0.5 && Math.abs(v.x) < 0.5 && v.z * verso > meglio) { meglio = v.z * verso; dove.set(lx * 0.4, v.y, v.z - 0.15 * verso); }
            }
          }
          rotti.push({ o, mat: o.material });
          o.material = crepato(o.material, M, dove, 0.75);
        } else if (!davanti && c > 9 && Math.sign(p.x) === fianco && s.z > 0.3) {     // il finestrino dalla parte presa
          o.visible = false;
          rotti.push({ o });
          const dove = p.clone().applyMatrix4(root.matrixWorld);
          for (let i = 0; i < 26; i++) fx?.lancia('vetro', dove.x + caso(-0.3, 0.3), dove.y + caso(-0.15, 0.15), dove.z + caso(-0.3, 0.3),
            caso(-2, 2), caso(0, 2.5), caso(-2, 2), caso(2, 5), suolo + 0.02);
        }
      }
    },
    passo(dt) {
      for (const v of volanti) {
        v.t -= dt;
        v.v.y -= 9.8 * dt;
        v.perno.position.addScaledVector(v.v, dt);
        if (v.perno.position.y < v.suolo) {
          v.perno.position.y = v.suolo;
          v.v.multiplyScalar(0.55).setY(Math.abs(v.v.y));
          v.giro.multiplyScalar(0.6);
        }
        v.perno.rotation.x += v.giro.x * dt;
        v.perno.rotation.y += v.giro.y * dt;
        v.perno.rotation.z += v.giro.z * dt;
        if (v.t <= 0) v.perno.removeFromParent();
      }
      volanti = volanti.filter(v => v.t > 0);
    },
    ripara() {
      for (const r of rotti) {
        if (r.mat) { r.o.material.dispose(); r.o.material = r.mat; }
        else r.o.visible = true;
      }
      rotti = [];
      for (const v of volanti) v.perno.removeFromParent();
      volanti = [];
    },
    get quanti() { return rotti.length; },
  };
}
