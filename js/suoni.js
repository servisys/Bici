// Suoni d'ambiente, per ora solo in prova (friuli.html?prova=grafica): brusio di città, vento che
// cresce con la velocità, pioggia, uccelli di giorno e grilli di notte. Tutti generati dal telefono,
// nessun file. Si spengono dal menu. Su iPhone l'interruttore silenzioso li zittisce comunque.
import { GRAFICA } from './grafica.js';
import { oggi } from './meteo.js';
import { interruttore } from './film.js';

export function creaSuoni() {
  const A = window.AudioContext || window.webkitAudioContext;
  if (!GRAFICA || !A || /(^|[?&])senza=[^&]*suoni/.test(location.search)) return null;
  let audio = null, voci = null, verso = 4;
  const scelta = interruttore('suoni', '🔊 Suoni d’ambiente', true, su => { if (su) avvia(); else audio?.suspend(); });

  // il browser lascia suonare solo dopo un tocco o un tasto
  function avvia() {
    if (!scelta.su) return;
    if (!audio) {
      audio = new A();
      const n = audio.sampleRate * 3, buffer = audio.createBuffer(1, n, audio.sampleRate), d = buffer.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const tutto = audio.createGain();
      tutto.gain.value = 0.7;
      tutto.connect(audio.destination);
      // lo stesso fruscio filtrato in tre modi
      const voce = (tipo, frequenza, q = 0.7) => {
        const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
        s.buffer = buffer;
        s.loop = true;
        f.type = tipo;
        f.frequency.value = frequenza;
        f.Q.value = q;
        g.gain.value = 0;
        s.connect(f).connect(g).connect(tutto);
        s.start(0, Math.random() * 2);
        return { f, g: g.gain };
      };
      voci = { tutto, buffer, citta: voce('lowpass', 220), vento: voce('bandpass', 450, 0.5), pioggia: voce('highpass', 1800, 0.3) };
    }
    if (audio.state !== 'running' && !document.hidden) audio.resume();
  }
  for (const ev of ['pointerup', 'touchend', 'keydown']) addEventListener(ev, avvia);
  document.addEventListener('visibilitychange', () => { if (document.hidden) audio?.suspend(); else if (audio) avvia(); });

  // un trillo: note brevissime che scivolano
  function trillo(frequenza, note, passo, forza, scivola) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + 0.05;
    g.gain.value = 0;
    o.connect(g).connect(voci.tutto);
    for (let i = 0; i < note; i++) {
      const s = t + i * passo;
      o.frequency.setValueAtTime(frequenza, s);
      o.frequency.linearRampToValueAtTime(frequenza * scivola, s + passo * 0.6);
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(forza, s + passo * 0.2);
      g.gain.linearRampToValueAtTime(0, s + passo * 0.7);
    }
    o.start(t);
    o.stop(t + note * passo);
  }

  // guida: si sta giocando (non nel menu); citta: si è dentro una città; alto: metri dal suolo
  function muovi(dt, { guida, citta, velocita, alto }) {
    if (!audio || audio.state !== 'running') return;
    const ora = audio.currentTime, vai = (g, v) => g.setTargetAtTime(guida ? v : 0, ora, 0.4);
    const v = Math.min(1, Math.abs(velocita) / 60), terra = Math.max(0, 1 - alto / 120);
    vai(voci.citta.g, (citta ? 0.22 : 0.08) * terra * (1 - 0.6 * oggi.notte));
    vai(voci.vento.g, 0.015 + 0.2 * v * v);
    voci.vento.f.frequency.setTargetAtTime(350 + 900 * v, ora, 0.4);
    vai(voci.pioggia.g, 0.11 * oggi.bagnato * (0.4 + 0.6 * terra));
    if (guida && (verso -= dt) <= 0) {
      verso = 2 + Math.random() * 6;
      if (terra < 0.6 || oggi.bagnato > 0) return;
      if (oggi.notte > 0.7) trillo(4300 + Math.random() * 300, 9, 0.055, 0.012 * terra, 1);
      else if (oggi.notte < 0.3) trillo(2300 + Math.random() * 1900, 2 + Math.floor(Math.random() * 4), 0.13, 0.022 * terra, 1.35 - Math.random() * 0.6);
    }
  }

  // il tuono arriva dopo il lampo, tanto più tardi quanto è lontano (lo annuncia js/aria.js)
  addEventListener('tuono', ({ detail: { ritardo, forza } }) => {
    if (!audio || audio.state !== 'running') return;
    const t = audio.currentTime + ritardo, s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
    s.buffer = voci.buffer;
    s.loop = true;
    s.playbackRate.value = 0.35;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(500 + 900 * forza, t);
    f.frequency.exponentialRampToValueAtTime(70, t + 2.5);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.25 + 0.55 * forza, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.08 + 0.2 * forza, t + 0.5);
    g.gain.linearRampToValueAtTime(0.14 + 0.3 * forza, t + 0.9);
    g.gain.exponentialRampToValueAtTime(0.001, t + 3.5);
    s.connect(f).connect(g).connect(voci.tutto);
    s.start(t);
    s.stop(t + 3.6);
  });

  return { muovi };
}
