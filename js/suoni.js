// Suoni d'ambiente, per ora solo in prova (friuli.html?prova=grafica): brusio di città, vento che
// cresce con la velocità, pioggia, uccelli di giorno e grilli di notte. Generati dal telefono; solo
// l'aereo a elica usa una registrazione vera (assets/suoni/elica.mp3, dalla raccolta «Red Library:
// Aircraft Props» su archive.org, CC0). Si spengono dal menu. Su iPhone l'interruttore silenzioso li zittisce comunque.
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
      const n = audio.sampleRate * 7, buffer = audio.createBuffer(1, n, audio.sampleRate), d = buffer.getChannelData(0);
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
      voci = { tutto, buffer, citta: voce('lowpass', 220), vento: voce('bandpass', 450, 0.5), pioggia: voce('highpass', 1800, 0.3), elica: null, rotore: creaRotore(buffer, tutto) };
      caricaElica(tutto);
    }
    if (audio.state !== 'running' && !document.hidden) audio.resume();
  }
  for (const ev of ['pointerup', 'touchend', 'keydown']) addEventListener(ev, avvia);
  document.addEventListener('visibilitychange', () => { if (document.hidden) audio?.suspend(); else if (audio) avvia(); });

  // l'aereo a elica: un giro di registrazione, più veloce e più forte con la manetta
  async function caricaElica(uscita) {
    try {
      const dati = await (await fetch('assets/suoni/elica.mp3')).arrayBuffer();
      const s = audio.createBufferSource(), g = audio.createGain();
      s.buffer = await new Promise((ok, no) => audio.decodeAudioData(dati, ok, no));
      s.loop = true;
      s.loopStart = 0.05;                        // il file è un giro di 5,8 s, con un po' di margine attorno
      s.loopEnd = 5.85;
      g.gain.value = 0;
      s.connect(g).connect(uscita);
      s.start(0, 0.05);
      voci.elica = { g: g.gain, giri: s.playbackRate };
    } catch (e) { console.warn('suono dell’elica', e); }
  }

  // l'elicottero: il battito delle pale (13 al secondo) sopra il rombo del motore
  function creaRotore(buffer, uscita) {
    const aria = audio.createBufferSource(), basso = audio.createOscillator(), f = audio.createBiquadFilter();
    const pale = audio.createGain(), battito = audio.createOscillator(), quanto = audio.createGain(), g = audio.createGain();
    aria.buffer = buffer;
    aria.loop = true;
    basso.type = 'sawtooth';
    basso.frequency.value = 78;
    const piano = audio.createGain();
    piano.gain.value = 0.25;
    f.type = 'lowpass';
    f.frequency.value = 320;
    pale.gain.value = 0.55;
    quanto.gain.value = 0.45;
    battito.frequency.value = 13;
    battito.connect(quanto).connect(pale.gain);
    aria.connect(f);
    basso.connect(piano).connect(f);
    f.connect(pale).connect(g).connect(uscita);
    g.gain.value = 0;
    aria.start();
    basso.start();
    battito.start();
    return { g: g.gain, giri: battito.frequency };
  }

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
  function muovi(dt, { guida, citta, velocita, alto, mezzo }) {
    if (!audio || audio.state !== 'running') return;
    const ora = audio.currentTime, vai = (g, v) => g.setTargetAtTime(guida ? v : 0, ora, 0.4);
    const v = Math.min(1, Math.abs(velocita) / 60), terra = Math.max(0, 1 - alto / 120);
    vai(voci.citta.g, (citta ? 0.22 : 0.08) * terra * (1 - 0.6 * oggi.notte));
    // chi ha un motore in volo si sente lui: il vento forte sotto lo faceva sembrare una lavatrice
    const elica = !!mezzo?.prop && !!mezzo.yoke, rotore = !!mezzo?.flies && !mezzo.yoke && !mezzo.veleggia;
    const jet = !!mezzo?.acrobatic || !!mezzo?.spara;
    vai(voci.vento.g, (0.015 + 0.2 * v * v) * (elica || rotore ? 0.12 : jet ? 0.5 : 1));
    voci.vento.f.frequency.setTargetAtTime(350 + 900 * v * (jet ? 0.4 : 1), ora, 0.4);
    // quanto tira il motore, dalla velocità che segue la manetta (da 130 a 300 km/h)
    const tiro = Math.max(0, Math.min(1, (Math.abs(velocita) * 3.6 - 130) / 170));
    if (voci.elica) {
      vai(voci.elica.g, elica ? 0.32 + 0.22 * tiro : 0);
      voci.elica.giri.setTargetAtTime(0.68 + 0.3 * tiro, ora, 0.5);
    }
    vai(voci.rotore.g, rotore ? 0.5 : 0);
    voci.rotore.giri.setTargetAtTime(12.5 + Math.min(1, Math.abs(velocita) / 55) * 1.5, ora, 0.5);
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
