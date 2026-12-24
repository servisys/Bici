// Il joypad a schermo, uguale nelle città e sulla carta del Friuli. Ogni dito è seguito per conto
// suo (per numero), ascoltando tutta la finestra: se il telefono interrompe un tocco senza avvisare
// il pulsante (gesti di sistema, dito che scivola sul bordo), il comando si rilascia lo stesso.
const $ = id => document.getElementById(id);
const limita = v => Math.max(-1, Math.min(1, v));

export function joypad(mezzo) {                  // mezzo(): quello che si sta guidando
  const touch = new Set();                       // i tasti "premuti" dai pulsanti a schermo
  const premuti = new Map();                     // dito → pulsante
  const stick = { id: null, x: 0, y: 0, steer: 0, pull: 0 };
  const base = $('stick'), pomo = $('knob');

  const lascia = id => {
    const b = premuti.get(id);
    if (!b) return;
    premuti.delete(id);
    if ([...premuti.values()].includes(b)) return;
    touch.delete(b.dataset.key);
    b.classList.remove('on');
  };
  const center = () => { stick.id = null; stick.x = stick.y = stick.steer = stick.pull = 0; pomo.style.transform = ''; };
  const tutto = () => { for (const id of [...premuti.keys()]) lascia(id); center(); };

  for (const b of document.querySelectorAll('[data-key]'))
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      premuti.set(e.pointerId, b);
      touch.add(b.dataset.key);
      b.classList.add('on');
    });

  const piega = e => {
    const r = base.getBoundingClientRect(), mezzeria = r.width * 0.36;
    stick.x = limita((e.clientX - r.left - r.width / 2) / mezzeria);
    stick.y = limita((e.clientY - r.top - r.height / 2) / mezzeria);
    const ride = mezzo();
    stick.pull = ride.yoke || ride.acro ? stick.y : 0;
    // zona morta al centro, poi sempre più deciso; in velocità lo sterzo si ammorbidisce
    const oltre = Math.max(0, Math.abs(stick.x) - 0.1) / 0.9;
    const calma = ride.flies ? 1 : 1 / (1 + Math.max(0, Math.abs(ride.speed || 0) - 12) / 35);
    stick.steer = Math.sign(stick.x) * oltre ** 1.5 * calma;
    pomo.style.transform = `translate(${stick.x * r.width * 0.3}px, ${(ride.yoke || ride.acro ? stick.y : 0) * r.height * 0.3}px)`;
  };
  base.addEventListener('pointerdown', e => {
    e.preventDefault();
    stick.id = e.pointerId;                      // l'ultimo dito comanda: non resta mai "occupata"
    piega(e);
  });

  addEventListener('pointermove', e => { if (e.pointerId === stick.id) piega(e); }, { passive: true });
  for (const ev of ['pointerup', 'pointercancel'])
    addEventListener(ev, e => { lascia(e.pointerId); if (e.pointerId === stick.id) center(); }, true);
  // rete di sicurezza: se non resta nessun dito sullo schermo, niente può restare premuto
  for (const ev of ['touchend', 'touchcancel'])
    addEventListener(ev, e => { if (!e.touches.length) setTimeout(tutto, 0); }, { capture: true, passive: true });
  addEventListener('blur', tutto);
  addEventListener('pagehide', tutto);
  document.addEventListener('visibilitychange', () => { if (document.hidden) tutto(); });
  // niente lente, menu o zoom di iOS tenendo premuto sui comandi
  $('pad').addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  $('pad').addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('gesturestart', e => e.preventDefault());

  return { touch, stick, center };
}
