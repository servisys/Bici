// Prove della macchina a stati del protagonista: node tools/test_stati.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Stati, STATI } from '../js/stati.js';

// durate vere, lette dalle animazioni esportate
const durate = sesso => {
  const b = readFileSync(new URL(`../assets/eroe/anim-${sesso}.glb`, import.meta.url));
  const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
  return Object.fromEntries(j.animations.map(a => [a.name, Math.max(...a.samplers.map(s => j.accessors[s.input].max[0]))]));
};

for (const sesso of ['m', 'f']) {
  const s = new Stati(durate(sesso));
  const visti = new Set();
  const va = (secondi, input = {}) => {
    for (let t = 0; t < secondi; t += 1 / 30) {
      s.aggiorna(1 / 30, input);
      visti.add(s.stato);
      for (const strato of [s.gambe, s.busto]) {
        assert.ok(Math.abs(strato.reduce((q, c) => q + c.peso, 0) - 1) < 1e-6, 'i pesi fanno 1');
        for (const c of strato) assert.ok(Number.isFinite(c.t) && c.t >= 0 && s.durate[c.clip] > 0, `ripresa ${c.clip}`);
      }
    }
  };
  const clip = strato => strato.slice().sort((a, b) => b.peso - a.peso)[0].clip;
  va(0.5); assert.equal(s.stato, 'idle');
  va(0.5, { velocita: 1.4 }); assert.equal(s.stato, 'walk');
  va(0.5, { velocita: 3.5 }); assert.equal(s.stato, 'run');
  va(0.5, { velocita: 6 }); assert.equal(s.stato, 'sprint');
  va(0.5);
  assert.ok(s.richiedi('jump')); va(0.2); assert.equal(s.stato, 'jump');
  va(2, { inAria: true }); assert.equal(s.stato, 'fall');
  va(0.15); assert.equal(s.stato, 'land'); va(1); assert.equal(s.stato, 'idle');
  // si tocca terra prima che la ripresa del salto finisca: niente posa in aria che scivola
  assert.ok(s.richiedi('jump')); va(0.8, { inAria: true }); va(1 / 30); assert.equal(s.stato, 'land', 'da fermo si atterra subito'); va(1); assert.equal(s.stato, 'idle');
  va(0.5, { velocita: 4.2 }); assert.ok(s.richiedi('jump')); va(0.8, { velocita: 4.2, inAria: true }); va(1 / 30, { velocita: 4.2 });
  assert.equal(s.stato, 'run', 'in corsa si riparte subito'); va(0.4, { velocita: 4.2 }); assert.equal(clip(s.gambe), 'run');
  va(1);
  assert.ok(s.richiedi('jump')); va(0.8, { inAria: true }); va(0.1); va(1 / 30, { velocita: 1.4 }); assert.equal(s.stato, 'walk', 'ripartendo si lascia l’atterraggio');
  va(1);
  va(0.5, { accovacciato: true }); assert.equal(s.stato, 'crouch'); va(0.5, { accovacciato: true, velocita: 0.8 }); assert.equal(clip(s.gambe), 'crouchWalk');
  va(0.5, { inAcqua: true, velocita: 1 }); assert.equal(s.stato, 'swim'); assert.equal(s.richiedi('jump'), false, 'in acqua non si salta');
  va(0.5);
  // mirare camminando: gambe che camminano, busto che mira
  va(0.6, { velocita: 1.4, mira: true }); assert.equal(clip(s.gambe), 'walk'); assert.equal(clip(s.busto), 'aim');
  va(0.6, { mira: true }); assert.equal(s.stato, 'aim');
  va(0.5);
  assert.ok(s.richiedi('pickup')); assert.equal(s.richiedi('jump'), false, 'occupato'); va(0.2); assert.equal(s.stato, 'pickup');
  assert.ok(s.richiedi('hitReaction'), 'un colpo interrompe'); va(0.1); assert.equal(s.stato, 'hitReaction'); va(3);
  assert.ok(s.richiedi('interact', 'porta')); va(0.1); assert.equal(s.stato, 'interact'); va(5);
  assert.ok(s.richiedi('climb')); va(0.1); assert.equal(s.stato, 'climb'); va(2);
  assert.equal(s.richiedi('exitVehicle'), false, 'non si scende se non si è saliti');
  assert.ok(s.richiedi('enterVehicle')); va(8); assert.equal(s.stato, 'enterVehicle'); assert.equal(clip(s.gambe), 'seated');
  assert.equal(s.richiedi('jump'), false, 'da seduti non si salta');
  assert.ok(s.richiedi('exitVehicle')); va(0.1); assert.equal(s.stato, 'exitVehicle'); va(8); assert.equal(s.stato, 'idle');
  assert.ok(s.richiedi('vault')); va(0.35); assert.equal(s.stato, 'vault'); assert.equal(clip(s.gambe), 'jump'); va(2);
  assert.equal(s.stato, 'idle'); assert.deepEqual(s.mancanti(), []);
  assert.deepEqual(STATI.filter(x => !visti.has(x)), []);
  console.log(sesso, 'bene:', visti.size, 'stati su', STATI.length);
}
