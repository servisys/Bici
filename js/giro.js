// Il giro dei monumenti di Udine a tempo, per la pagina della città e per la carta unica.
import * as THREE from '../vendor/three.module.min.js';

// l'ordine delle tappe, come posizioni nell'elenco dei luoghi di Udine
export const TAPPE = [1, 2, 5, 6, 8, 7, 9, 10, 0];
const orologio = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// scena: dove mettere il fascio di luce (coordinate di Udine); mezzo(): quello in uso, un record per mezzo
export function creaGiro({ scena, mezzo, avviso, prefisso = '' }) {     // prefisso: record a parte per la base nuova
  const $ = id => document.getElementById(id);
  const fascio = new THREE.Mesh(
    new THREE.CylinderGeometry(3, 3, 120, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: '#ff8a00', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  fascio.visible = false;
  scena.add(fascio);
  const chiave = () => prefisso + (mezzo() === 'bici' ? 'udine-giro' : `udine-giro-${mezzo()}`);
  const migliore = () => { try { return +localStorage.getItem(chiave()) || 0; } catch { return 0; } };
  let tappe = [], quota = null;
  return {
    active: false, time: 0, step: 0,
    record: () => migliore() ? `Record del giro: ${orologio(migliore())}` : '',
    target() { return this.active ? tappe[this.step] : null; },
    begin(stops, height) {
      tappe = stops;
      quota = height;
      this.active = true;
      this.time = 0;
      this.step = 0;
      this.show();
    },
    stop() { this.active = false; fascio.visible = false; $('mission').hidden = true; },
    show() {
      const t = this.target();
      fascio.visible = true;
      fascio.position.set(t.x, quota(t.x, t.z) + 60, t.z);
    },
    update(dt, ride) {
      if (!this.active) return;
      this.time += dt;
      let t = this.target();
      if (Math.hypot(t.x - ride.x, t.z - ride.z) < 15) {
        if (++this.step === tappe.length) {
          const record = !migliore() || this.time < migliore();
          if (record) try { localStorage.setItem(chiave(), this.time); } catch { /* navigazione privata */ }
          avviso(`Giro completato in ${orologio(this.time)}${record ? ' · nuovo record!' : ''}`, 8000);
          return this.stop();
        }
        avviso(`${t.name} raggiunto!`);
        this.show();
        t = this.target();
      }
      // freccia relativa alla direzione di marcia
      const angolo = ride.heading - Math.atan2(t.x - ride.x, t.z - ride.z);
      $('mission').hidden = false;
      $('arrow').style.transform = `rotate(${angolo}rad)`;
      $('goal').textContent = `${this.step + 1}/${tappe.length} ${t.name}`;
      $('goaldist').textContent = `${Math.round(Math.hypot(t.x - ride.x, t.z - ride.z))} m · ${orologio(this.time)}`;
    },
  };
}
