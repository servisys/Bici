// Il joypad a schermo, uguale nelle città e sulla carta del Friuli.
// Comandi "nuovi": a terra gas e freno stanno nella levetta (nasce dove si appoggia il pollice);
// in volo c'è una manetta a destra che resta dove la si lascia. "Classici": levetta e pulsanti.
// Ogni dito è seguito per conto suo (per numero), ascoltando tutta la finestra: se il telefono
// interrompe un tocco senza avvisare il pulsante, il comando si rilascia lo stesso.
import { VELOCITA } from './velocita.js';

const $ = id => document.getElementById(id);
const limita = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v));
const leggi = (k, altro) => { try { return localStorage.getItem(k) || altro; } catch { return altro; } };
const scrivi = (k, v) => { try { localStorage.setItem(k, v); } catch { /* navigazione privata */ } };
const A_LEVA = ['treno'];                        // a terra, ma con la manetta che resta
const NAUTICI = ['motoscafo', 'offshore', 'vela', 'battello'];       // solo manetta: in alto avanti, lo scatto è il folle, sotto indietro
const RETRO = { motoscafo: 4, offshore: 4, vela: 1.8, battello: 2 };     // m/s in retromarcia a manetta tutta giù
const STERZI = { dolce: 0.7, normale: 1, pronto: 1.4 };
const aTocco = matchMedia('(pointer: coarse)').matches;

const STILE = `
#zona, #manetta, #btn-altro { display: none; }
#knob { display: flex; align-items: center; justify-content: center; font: 700 11px system-ui, sans-serif; color: #222; }
body.nuovi #zona { display: block; left: 0; bottom: 44px; width: 52%; height: 34%; z-index: 1; touch-action: none; }
body.nuovi #stick { z-index: 3; pointer-events: auto; }
body.nuovi #stick.sprint #knob { background: #ffa03a; }
body.nuovi #stick::before { content: "▲\\A ◀          ▶\\A ▼"; white-space: pre; line-height: 3; text-align: center; }
body.nuovi #pad #pedal, body.nuovi #pad #brake, body.nuovi #pad #sprint, body.nuovi #pad #up, body.nuovi #pad #down, body.nuovi #pad #slow { display: none; }
body.nuovi[data-tipo=libero] #pad #pedal { display: block; right: max(18px, var(--bordo-right, env(safe-area-inset-right))); bottom: max(30px, var(--bordo-bottom, env(safe-area-inset-bottom))); }
body.nuovi #pad #jump { right: max(18px, var(--bordo-right, env(safe-area-inset-right))); bottom: max(34px, var(--bordo-bottom, env(safe-area-inset-bottom))); width: 96px; height: 96px; font-size: 16px; }
body.nuovi #pad #acro { right: calc(max(18px, var(--bordo-right, env(safe-area-inset-right))) + 108px); bottom: max(34px, var(--bordo-bottom, env(safe-area-inset-bottom))); width: 80px; height: 80px; font-size: 14px; }
body.nuovi #pad #hand { right: calc(max(18px, var(--bordo-right, env(safe-area-inset-right))) + 14px); bottom: calc(max(34px, var(--bordo-bottom, env(safe-area-inset-bottom))) + 110px); width: 80px; height: 80px; font-size: 13px; }
body.nuovi[data-tipo=volo] #manetta, body.nuovi[data-tipo=elicottero] #manetta, body.nuovi[data-tipo=treno] #manetta, body[data-tipo=nautica] #manetta { display: block; }
/* barche con la leva: c'è sempre, anche su PC e coi comandi classici; SALTA e ACRO le lasciano il posto */
body[data-tipo=nautica] #pad #pedal, body[data-tipo=nautica] #pad #brake, body[data-tipo=nautica] #pad #sprint { display: none; }
body[data-tipo=nautica] #pad #jump { right: calc(max(18px, var(--bordo-right, env(safe-area-inset-right))) + 90px); bottom: max(30px, var(--bordo-bottom, env(safe-area-inset-bottom))); width: 82px; height: 82px; }
body[data-tipo=nautica] #pad #hand { right: calc(max(18px, var(--bordo-right, env(safe-area-inset-right))) + 90px); bottom: calc(max(30px, var(--bordo-bottom, env(safe-area-inset-bottom))) + 92px); width: 74px; height: 74px; font-size: 12px; }
body[data-tipo=nautica] #pad #acro { right: calc(max(18px, var(--bordo-right, env(safe-area-inset-right))) + 196px); bottom: calc(max(30px, var(--bordo-bottom, env(safe-area-inset-bottom))) + 92px); width: 74px; height: 74px; font-size: 13px; }
@media (pointer: fine) {
  body[data-tipo=nautica] #pad { display: block; }
  body[data-tipo=nautica] #pad > :not(#manetta) { display: none !important; }
  /* col computer in volo a cloche: la manetta sta a schermo, coi tasti scritti sotto */
  body[data-tipo=volo] #pad { display: block; }
  body[data-tipo=volo] #pad > :not(#manetta) { display: none !important; }
  body[data-tipo=volo] #manetta { display: block; }
  /* in basso a sinistra, accanto all'elenco dei tasti: a destra c'è la colonna dei pulsanti */
  body[data-tipo=volo] #manetta, body[data-tipo=nautica] #manetta { right: auto; left: 224px; }
}
body.nuovi[data-tipo=nautica] #stick::before { content: "◀          ▶"; line-height: 9; }
body.nuovi[data-tipo=volo] #pad #acro { right: calc(max(18px, var(--bordo-right, env(safe-area-inset-right))) + 92px); bottom: calc(max(34px, var(--bordo-bottom, env(safe-area-inset-bottom))) + 92px); }
body.nuovi[data-tipo=volo] #pad #smoke { right: calc(max(18px, var(--bordo-right, env(safe-area-inset-right))) + 92px); bottom: max(34px, var(--bordo-bottom, env(safe-area-inset-bottom))); width: 80px; height: 80px; }
body.nuovi[data-tipo=volo] #pad #hand, body.nuovi[data-tipo=elicottero] #pad #hand { display: none; }
body.nuovi[data-tipo=elicottero] #stick::before { content: "SALI\\A ◀          ▶\\A SCENDI"; font-size: 12px; line-height: 3.8; }
#manetta { position: fixed; right: max(18px, var(--bordo-right, env(safe-area-inset-right))); bottom: max(34px, var(--bordo-bottom, env(safe-area-inset-bottom))); width: 76px; height: 250px; z-index: 2;
  border-radius: 20px; background: #1117; border: 2px solid #fff9; touch-action: none; color: #fff; text-align: center; font: 700 12px system-ui, sans-serif; }
#manetta .corsa { position: absolute; left: 0; right: 0; top: 46px; bottom: 26px; }
#manetta .piena { position: absolute; left: 32px; width: 8px; bottom: 0; background: #ffb12b; border-radius: 4px; }
#manetta .tacca { position: absolute; left: 14px; width: 44px; height: 2px; background: #fff8; }
#manetta .maniglia { position: absolute; left: 8px; width: 56px; height: 30px; margin-bottom: -15px; border-radius: 9px; background: #fffd; box-shadow: 0 2px 8px #0006; }
#manetta b { position: absolute; left: 0; right: 0; top: 7px; font-size: 19px; }
#manetta small { position: absolute; left: 0; right: 0; top: 29px; font-size: 10px; }
#manetta i { position: absolute; left: 0; right: 0; bottom: 6px; font-style: normal; }
/* la colonna in alto a destra si raccoglie: restano il mezzo e "Altro" */
/* su telefono: la quota di volo sta in basso, sopra i comandi, lontana dagli avvisi; con "Altro" aperto gli avvisi si tolgono */
@media (pointer: coarse) {
  #vario { top: auto !important; bottom: calc(max(34px, var(--bordo-bottom, env(safe-area-inset-bottom))) + 236px); }
  body:has(#tools.aperto) #toast { visibility: hidden; }
  body #toast { font-size: 16px; top: 216px; pointer-events: none; }
}
@media (pointer: coarse) and (orientation: landscape) and (max-height: 500px) {
  body #toast { top: 92px; max-width: 44vw; }
  #vario { left: 40% !important; }
}
@media (pointer: coarse) and (orientation: portrait) {
  /* il secondo selettore serve a battere quello della pagina, che con SU/GIÙ sposta l’occhio verso il centro */
  body.nuovi #pad #look, body.nuovi #pad #up:not([hidden]) ~ #look { left: max(18px, var(--bordo-left, env(safe-area-inset-left))); bottom: calc(max(34px, var(--bordo-bottom, env(safe-area-inset-bottom))) + 190px); }
}
body.nuovi #btn-altro { display: block; }
body.nuovi #tools:not(.aperto) button:not(#btn-ride):not(#btn-altro) { display: none; }
body.nuovi #tools.aperto #btn-slow:not([hidden]) { display: block; }
@media (orientation: landscape) and (max-height: 500px) {
  #vario { bottom: max(34px, var(--bordo-bottom, env(safe-area-inset-bottom))) !important; }
  body.nuovi #zona { width: 40%; height: 62%; bottom: 20px; }
  body.nuovi #pad #look, body.nuovi #pad #up:not([hidden]) ~ #look { left: auto; right: calc(max(18px, var(--bordo-right, env(safe-area-inset-right))) + 214px); bottom: max(34px, var(--bordo-bottom, env(safe-area-inset-bottom))); }
  #manetta { height: min(200px, calc(100% - 178px)); min-height: 160px; }
  #manetta .corsa { top: 42px; bottom: 22px; }
  body.nuovi #pad #hand { right: calc(max(18px, var(--bordo-right, env(safe-area-inset-right))) + 112px); bottom: calc(max(34px, var(--bordo-bottom, env(safe-area-inset-bottom))) + 88px); width: 72px; height: 72px; }
}
`;

export function joypad(mezzo) {                  // mezzo(): quello che si sta guidando
  const touch = new Set();                       // i tasti "premuti" dai pulsanti a schermo
  const premuti = new Map();                     // dito → pulsante
  const stick = { id: null, x: 0, y: 0, steer: 0, pull: 0, ox: 0, oy: 0 };
  const manetta = { id: null, v: 0, nome: '', piano: false };
  const base = $('stick'), pomo = $('knob'), pad = $('pad');
  let nuovi = aTocco && leggi('comandi') !== 'classici', sterzo = leggi('sterzo', 'normale');
  if (!STERZI[sterzo]) sterzo = 'normale';

  document.head.append(Object.assign(document.createElement('style'), { textContent: STILE }));
  const zona = Object.assign(document.createElement('div'), { id: 'zona' });
  const leva = Object.assign(document.createElement('div'), { id: 'manetta' });
  leva.setAttribute('aria-label', 'Manetta: la velocità resta dove la lasci');
  leva.innerHTML = '<b></b><small>km/h</small><div class="corsa"><div class="piena"></div><div class="tacca"></div><div class="maniglia"></div></div><i>GAS</i>';
  pad.append(zona, leva);
  const parte = s => leva.querySelector(s);

  // ---- manetta: 0 in basso, 1 in alto
  const andature = () => VELOCITA[manetta.nome]?.[manetta.piano ? 'piano' : 'vera'];
  const obiettivo = () => {
    const a = andature();
    if (!a) return 0;
    const [c, , turbo, freno] = a;
    if (A_LEVA.includes(manetta.nome)) return manetta.v * a[1];      // da fermo al massimo
    if (NAUTICI.includes(manetta.nome)) return manetta.v < 0.2 ? -RETRO[manetta.nome] * (1 - manetta.v / 0.2) : a[1] * (manetta.v - 0.2) / 0.8;
    if (manetta.nome !== 'elicottero') return freno + manetta.v * (turbo - freno);
    return manetta.v < 0.2 ? freno * (1 - manetta.v / 0.2) : turbo * (manetta.v - 0.2) / 0.8;
  };
  const disegnaLeva = () => {
    parte('.piena').style.height = parte('.maniglia').style.bottom = `${manetta.v * 100}%`;
    // a vela la leva dà la tela, non i chilometri: li decide il vento
    const tela = manetta.nome === 'vela' && manetta.v >= 0.2;
    parte('small').textContent = tela ? '% vele' : 'km/h';
    parte('b').textContent = Math.round(tela ? (manetta.v - 0.2) / 0.8 * 100 : obiettivo() * 3.6);
  };
  // di partenza: andatura di crociera, o fermo in elicottero
  const riposo = () => {
    const a = andature();
    if (!a || A_LEVA.includes(manetta.nome)) return 0;
    return manetta.nome === 'elicottero' || NAUTICI.includes(manetta.nome) ? 0.2 : (a[0] - a[3]) / (a[2] - a[3]);
  };
  const spingi = e => {
    const r = parte('.corsa').getBoundingClientRect();
    manetta.v = limita(1 - (e.clientY - r.top) / r.height, 0, 1);
    if ((manetta.nome === 'elicottero' || NAUTICI.includes(manetta.nome)) && Math.abs(manetta.v - 0.2) < 0.05) manetta.v = 0.2;       // lo scatto del "fermo"
    if (A_LEVA.includes(manetta.nome) && manetta.v < 0.05) manetta.v = 0;
    disegnaLeva();
  };
  leva.addEventListener('pointerdown', e => { e.preventDefault(); manetta.id = e.pointerId; spingi(e); });

  // ---- la leva del motoscafo coi tasti: W la alza, S la abbassa (fermandosi sul folle finché non si
  // lascia il tasto), Maiusc la porta tutta avanti
  let ultimo = 0, folle = false;
  function timone(input) {
    const ora = performance.now(), dt = Math.min(0.1, (ora - ultimo) / 1000);
    ultimo = ora;
    if (manetta.piano !== !!input.slow) { manetta.piano = !!input.slow; disegnaLeva(); }
    const su = !!input.pedal, giu = !!input.brake, prima = manetta.v;
    if (!su && !giu) folle = false;
    if (input.sprint) manetta.v = 1;
    else if (su !== giu && !folle && manetta.id === null) {
      const dopo = limita(manetta.v + (su ? 0.45 : -0.45) * dt, 0, 1);
      if ((manetta.v - 0.2) * (dopo - 0.2) < 0) { manetta.v = 0.2; folle = true; }
      else manetta.v = dopo;
    }
    if (manetta.v !== prima) disegnaLeva();
    input.pedal = input.brake = input.sprint = false;
    input.manetta = obiettivo() / andature()[1];
    return input;
  }

  // ---- al computer, in volo a cloche: E (o Spazio, PagSu) alza la manetta, Q (o PagGiù) la abbassa,
  // Maiusc la porta tutta avanti; la velocità resta dove la si lascia. Si muove anche col mouse
  function manettaTasti(input) {
    const ora = performance.now(), dt = Math.min(0.1, (ora - ultimo) / 1000);
    ultimo = ora;
    if (manetta.piano !== !!input.slow) { manetta.piano = !!input.slow; disegnaLeva(); }
    const prima = manetta.v;
    if (input.sprint) manetta.v = 1;
    else if (manetta.id === null) manetta.v = limita(manetta.v + ((input.pedal ? 1 : 0) - (input.brake ? 1 : 0)) * 0.45 * dt, 0, 1);
    if (manetta.v !== prima) disegnaLeva();
    input.pedal = input.brake = false;
    input.manetta = manetta.v;
    input.sprint = manetta.v > 0.92;
    return input;
  }

  // ---- pulsanti
  const lascia = id => {
    const b = premuti.get(id);
    if (!b) return;
    premuti.delete(id);
    if ([...premuti.values()].includes(b)) return;
    touch.delete(b.dataset.key);
    b.classList.remove('on');
  };
  for (const b of document.querySelectorAll('[data-key]'))
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      premuti.set(e.pointerId, b);
      touch.add(b.dataset.key);
      b.classList.add('on');
    });

  // ---- levetta
  const center = () => {
    stick.id = null;
    stick.x = stick.y = stick.steer = stick.pull = 0;
    pomo.style.transform = '';
    pomo.textContent = '';
    base.classList.remove('sprint');
    base.style.left = base.style.bottom = '';
  };
  const piega = e => {
    const ride = mezzo(), corsa = base.offsetWidth * 0.36;
    stick.x = limita((e.clientX - stick.ox) / corsa);
    const y = (e.clientY - stick.oy) / corsa;
    stick.y = limita(y, -2, 2);
    const verticale = nuovi ? !ride.flies || ride.yoke : ride.yoke || ride.acro;
    stick.pull = ride.yoke || ride.acro ? limita(y) : 0;
    // zona morta al centro, poi sempre più deciso; in velocità lo sterzo si ammorbidisce
    const oltre = Math.max(0, Math.abs(stick.x) - 0.1) / 0.9;
    const calma = ride.flies ? 1 : 1 / (1 + Math.max(0, Math.abs(ride.speed || 0) - 12) / 35);
    stick.steer = limita(Math.sign(stick.x) * oltre ** 1.5 * calma * STERZI[sterzo]);
    pomo.style.transform = `translate(${stick.x * base.offsetWidth * 0.3}px, ${(verticale || nuovi ? limita(y) : 0) * base.offsetHeight * 0.3}px)`;
    if (!nuovi || ride.veleggia || ride.yoke) return;
    if (NAUTICI.includes(manetta.nome)) { pomo.style.transform = `translate(${stick.x * base.offsetWidth * 0.3}px, 0px)`; return; }
    const su = -stick.y, scatto = su > 1.25;
    base.classList.toggle('sprint', scatto && !ride.flies);
    pomo.textContent = ride.flies ? '' : scatto ? 'SPRINT' : su > 0.12 ? 'GAS' : stick.y > 0.4 ? 'FRENO' : '';
  };
  const prendi = (e, ox, oy) => {
    e.preventDefault();
    stick.id = e.pointerId;                      // l'ultimo dito comanda: la levetta non resta mai "occupata"
    stick.ox = ox; stick.oy = oy;
    piega(e);
  };
  base.addEventListener('pointerdown', e => {
    const r = base.getBoundingClientRect();
    prendi(e, r.left + r.width / 2, r.top + r.height / 2);
  });
  // nasce dove si appoggia il pollice
  zona.addEventListener('pointerdown', e => {
    const meta = base.offsetWidth / 2;
    base.style.left = `${limita(e.clientX - meta, 6, innerWidth / 2)}px`;
    base.style.bottom = `${limita(innerHeight - e.clientY - meta, 26, Math.min(innerHeight / 2, 205))}px`;
    prendi(e, e.clientX, e.clientY);
  });

  addEventListener('pointermove', e => {
    if (e.pointerId === stick.id) piega(e);
    if (e.pointerId === manetta.id) spingi(e);
  }, { passive: true });
  for (const ev of ['pointerup', 'pointercancel'])
    addEventListener(ev, e => {
      lascia(e.pointerId);
      if (e.pointerId === stick.id) center();
      if (e.pointerId === manetta.id) manetta.id = null;
    }, true);
  // rete di sicurezza: se non resta nessun dito sullo schermo, niente può restare premuto
  const tutto = () => { for (const id of [...premuti.keys()]) lascia(id); center(); manetta.id = null; };
  for (const ev of ['touchend', 'touchcancel'])
    addEventListener(ev, e => { if (!e.touches.length) setTimeout(tutto, 0); }, { capture: true, passive: true });
  addEventListener('blur', tutto);
  addEventListener('pagehide', tutto);
  document.addEventListener('visibilitychange', () => { if (document.hidden) tutto(); });
  // niente lente, menu o zoom di iOS tenendo premuto sui comandi
  pad.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  pad.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('gesturestart', e => e.preventDefault());
  // lo schermo non si spegne mentre si guida
  let sveglio = null;
  pad.addEventListener('pointerdown', () => {
    if (!sveglio || sveglio.released) navigator.wakeLock?.request('screen').then(s => { sveglio = s; }).catch(() => {});
  });

  // ---- colonna in alto a destra raccolta, e scelte nel menu
  const colonna = $('tools'), altro = Object.assign(document.createElement('button'), { id: 'btn-altro', textContent: '☰ Altro' });
  colonna.append(altro);
  colonna.addEventListener('click', e => {
    const b = e.target.closest('button');
    colonna.classList.toggle('aperto', b === altro && !colonna.classList.contains('aperto'));
    altro.textContent = colonna.classList.contains('aperto') ? '✕ Chiudi' : '☰ Altro';
  });
  const applica = () => { document.body.classList.toggle('nuovi', nuovi); tutto(); };
  if (aTocco) {
    const tasto = testo => Object.assign(document.createElement('button'), { type: 'button', textContent: testo, style: 'background:#eef0f3;font-size:14px' });
    const quali = tasto(''), quanto = tasto('');
    const scritte = () => {
      quali.textContent = nuovi ? '🕹️ Comandi sul telefono: nuovi' : '🕹️ Comandi sul telefono: classici';
      quanto.textContent = `↔️ Sterzo: ${sterzo}`;
    };
    quali.onclick = () => { nuovi = !nuovi; scrivi('comandi', nuovi ? 'nuovi' : 'classici'); applica(); scritte(); };
    quanto.onclick = () => {
      const tutti = Object.keys(STERZI);
      sterzo = tutti[(tutti.indexOf(sterzo) + 1) % tutti.length];
      scrivi('sterzo', sterzo);
      scritte();
    };
    scritte();
    $('share').before(quali, quanto);
  }
  applica();

  let avuti = [];                                // pulsanti ricevuti dal riquadro di prima
  return {
    touch, stick, center,
    // nello scambio fra carta e città (js/cornice.js): quello che si sta tenendo premuto
    premuto: () => ({
      x: stick.x, y: stick.y, steer: stick.steer, pull: stick.pull,
      leva: stick.id !== null && stick.id !== 'ereditata', tasti: [...touch], manetta: manetta.v,
      stile: base.style.cssText, pomo: pomo.style.transform,
      attivo: premuti.size > 0 || stick.id !== null || manetta.id !== null,
    }),
    eredita(s) {
      if (stick.id === null || stick.id === 'ereditata') {
        if (s.leva) {
          Object.assign(stick, { id: 'ereditata', x: s.x, y: s.y, steer: s.steer, pull: s.pull });
          base.style.cssText = s.stile;
          pomo.style.transform = s.pomo;
        } else if (stick.id === 'ereditata') center();
      }
      for (const k of avuti) if (!s.tasti.includes(k)) touch.delete(k);
      for (const k of s.tasti) touch.add(k);
      avuti = s.tasti;
      if (manetta.id === null) { manetta.v = s.manetta; disegnaLeva(); }
    },
    // cambiando mezzo: quali comandi mostrare
    mezzo(nome, ride) {
      document.body.dataset.tipo = ride.veleggia ? 'libero' : ride.yoke ? 'volo' : ride.flies ? 'elicottero' : 'terra';
      if (A_LEVA.includes(nome)) document.body.dataset.tipo = 'treno';
      if (NAUTICI.includes(nome)) document.body.dataset.tipo = 'nautica';
      leva.querySelector('i').textContent = NAUTICI.includes(nome) ? 'INDIETRO' : !aTocco && ride.yoke ? 'E ▲  Q ▼' : 'GAS';
      manetta.nome = nome;
      manetta.v = riposo();
      tutto();
      disegnaLeva();
    },
    // aggiunge ai comandi letti dalla tastiera quelli analogici di levetta e manetta
    completa(input, ride) {
      // motoscafo e battello: la velocità è quella della leva, che resta dove la si mette (niente
      // acceleratore e niente freno motore); la levetta è solo il timone. Tasti e pulsanti la muovono
      if (NAUTICI.includes(manetta.nome)) return timone(input);
      if (!aTocco && ride.yoke && !ride.veleggia) return manettaTasti(input);
      if (!nuovi) return input;
      if (ride.veleggia) return input;
      if (ride.flies) {
        if (manetta.piano !== !!input.slow) { manetta.piano = !!input.slow; disegnaLeva(); }
        if (!input.pedal && !input.brake) input.manetta = manetta.v;
        input.sprint ||= manetta.v > 0.92;
        if (!ride.yoke) { input.up ||= stick.y < -0.35; input.down ||= stick.y > 0.35; }
        return input;
      }
      // il treno ha la manetta: la velocità resta dove la si lascia; la levetta frena (e la manetta
      // torna a zero) oppure accelera (e la manetta la segue)
      if (A_LEVA.includes(manetta.nome)) {
        if (manetta.piano !== !!input.slow) { manetta.piano = !!input.slow; disegnaLeva(); }
        const spinta = stick.id === null ? 0 : -stick.y, top = andature()[1];
        if (input.brake || spinta < -0.4) { input.brake = true; if (manetta.v) { manetta.v = 0; disegnaLeva(); } return input; }
        if (input.pedal || spinta > 0.12) {
          input.pedal = true;
          input.gas = Math.min(1, 0.25 + 0.75 * (spinta - 0.12) / 0.6);
          if (spinta > 1.25) input.sprint = true;
          const fa = Math.min(1, Math.abs(ride.speed) / top);
          if (fa > manetta.v) { manetta.v = fa; disegnaLeva(); }
          return input;
        }
        input.manetta = manetta.v;
        return input;
      }
      if (stick.id === null) return input;
      const su = -stick.y;
      if (su > 0.12) {
        input.pedal = true;
        input.gas = Math.min(1, 0.25 + 0.75 * (su - 0.12) / 0.6);      // in diagonale si arriva lo stesso in fondo
        if (su > 1.25) input.sprint = true;
      } else if (stick.y > 0.4) input.brake = true;
      return input;
    },
  };
}
