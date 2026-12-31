// L'interfaccia del mondo vivo: missione, obiettivo, distanza, pulsante d'azione, dialogo, premio.
// Solo elementi della pagina; si tocca o si clicca, niente dipende dal passaggio del mouse.
const STILE = `
#vivo-azione { position: fixed; z-index: 4; left: 50%; transform: translateX(-50%); bottom: calc(max(26px, var(--bordo-bottom, env(safe-area-inset-bottom))) + 24px);
  min-height: 48px; max-width: 80vw; padding: 12px 20px; border-radius: 26px; background: #ffd34d; color: #14181f; font: 800 16px system-ui, sans-serif; box-shadow: 0 3px 14px #0007; white-space: nowrap; }
#vivo-azione kbd { margin-right: 8px; }
#vivo-secondo { position: fixed; z-index: 4; left: 50%; transform: translateX(-50%); bottom: calc(max(26px, var(--bordo-bottom, env(safe-area-inset-bottom))) + 80px);
  min-height: 40px; padding: 8px 18px; border-radius: 22px; background: #14181fe6; color: #fff; font: 700 14px system-ui, sans-serif; white-space: nowrap; }
@media (pointer: coarse) { #vivo-secondo { bottom: calc(max(26px, var(--bordo-bottom, env(safe-area-inset-bottom))) + 228px); } }
@media (pointer: coarse) and (orientation: landscape) and (max-height: 500px) { #vivo-secondo { bottom: calc(max(26px, var(--bordo-bottom, env(safe-area-inset-bottom))) + 86px); } }
@media (pointer: coarse) { #vivo-azione { bottom: calc(max(26px, var(--bordo-bottom, env(safe-area-inset-bottom))) + 172px); } }
@media (pointer: coarse) and (orientation: landscape) and (max-height: 500px) { #vivo-azione { bottom: calc(max(26px, var(--bordo-bottom, env(safe-area-inset-bottom))) + 30px); } }
#vivo-pannello { position: fixed; z-index: 1; left: max(10px, var(--bordo-left, env(safe-area-inset-left))); top: 214px; max-width: min(46vw, 320px);
  background: #14181fd9; color: #fff; border-radius: 12px; padding: 7px 11px; font: 13px/1.35 system-ui, sans-serif; cursor: pointer; }
#vivo-pannello .come { display: block; margin-top: 3px; color: #cfd5df; font-size: 12px; }
#vivo-pannello b { display: block; color: #ffd34d; font-size: 12px; }
#vivo-pannello .dove { display: flex; gap: 6px; align-items: center; color: #cfd5df; }
#vivo-pannello .freccia { display: inline-block; font-size: 17px; font-weight: 800; color: #ffd34d; }
#vivo-premio { position: fixed; z-index: 6; left: 50%; top: 22%; transform: translateX(-50%); width: max-content; max-width: 88vw; text-align: center;
  background: #14181ff2; color: #fff; border-radius: 16px; padding: 14px 22px; font: 15px/1.45 system-ui, sans-serif; pointer-events: none; }
#vivo-premio b { display: block; font-size: 21px; color: #ffd34d; }
#vivo-velo { position: fixed; inset: 0; z-index: 7; display: flex; align-items: flex-end; justify-content: center; background: #0006;
  padding: 14px 14px calc(max(26px, var(--bordo-bottom, env(safe-area-inset-bottom))) + 14px); }
#vivo-velo > div { background: #14181f; color: #fff; border-radius: 18px; padding: 16px 18px; width: min(100%, 460px); max-height: 100%; overflow: auto;
  font: 15px/1.45 system-ui, sans-serif; display: flex; flex-direction: column; gap: 10px; }
#vivo-velo b { color: #ffd34d; }
#vivo-velo div div { display: flex; gap: 8px; }
#vivo-velo button { flex: 1; min-height: 46px; background: #2b3340; color: #fff; font-weight: 700; }
#vivo-velo button.si { background: #ffd34d; color: #14181f; }
#vivo-azione[hidden], #vivo-secondo[hidden], #vivo-pannello[hidden], #vivo-premio[hidden], #vivo-velo[hidden] { display: none; }
body:has(#menu:not([hidden])) :is(#vivo-secondo, #vivo-azione, #vivo-pannello, #vivo-premio, #vivo-velo), body:has(#bigmap:not([hidden])) :is(#vivo-azione, #vivo-pannello) { display: none; }
@media (orientation: landscape) and (max-height: 500px) {
  #vivo-pannello { top: 10px; left: calc(max(10px, var(--bordo-left, env(safe-area-inset-left))) + 190px); max-width: 30vw; }
  #vivo-velo { align-items: center; }
}
`;

const el = (tipo, id, altro) => Object.assign(document.createElement(tipo), { id, hidden: true, ...altro });

export function creaUI({ premuto, secondo, aiuto }) {
  document.head.append(Object.assign(document.createElement('style'), { textContent: STILE }));
  const altro = el('button', 'vivo-secondo', { type: 'button', textContent: 'Lascia' });
  const azione = el('button', 'vivo-azione', { type: 'button' }), pannello = el('div', 'vivo-pannello');
  const premio = el('div', 'vivo-premio'), velo = el('div', 'vivo-velo');
  pannello.setAttribute('aria-live', 'polite');
  pannello.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); aiuto(); });
  altro.hidden = azione.hidden = true;
  document.body.append(altro, azione, pannello, premio, velo);
  altro.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); secondo(); });
  azione.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); premuto(); });
  const tocco = matchMedia('(pointer: coarse)').matches;
  let scritta = null, quadro = '', timer = 0;

  const riga = (tipo, testo, classe) => Object.assign(document.createElement(tipo), { textContent: testo, className: classe || '' });

  return {
    secondo(testo) {
      altro.hidden = !testo;
      if (testo && altro.dataset.testo !== testo) altro.textContent = `${testo}${tocco ? '' : ' (G)'}`, altro.dataset.testo = testo;
    },
    azione(testo) {
      if (testo === scritta) return;
      scritta = testo;
      azione.hidden = !testo;
      azione.replaceChildren(...testo ? [...tocco ? [] : [riga('kbd', 'E')], testo] : []);
    },
    // { titolo, testo, distanza, angolo } oppure null
    pannello(p) {
      const chiave = p ? `${p.titolo}|${p.testo}|${p.come}|${p.distanza}|${p.angolo?.toFixed(1)}` : '';
      if (chiave === quadro) return;
      quadro = chiave;
      pannello.hidden = !p;
      if (!p) return;
      const figli = [riga('b', p.titolo), riga('span', p.testo)];
      if (p.come) figli.push(riga('span', p.come, 'come'));
      if (p.distanza !== undefined) {
        const dove = riga('span', '', 'dove'), freccia = riga('span', '↑', 'freccia');
        freccia.style.transform = `rotate(${p.angolo}rad)`;
        dove.append(freccia, `${p.distanza} m`);
        figli.push(dove);
      }
      pannello.replaceChildren(...figli);
    },
    premio(titolo, testo, ms = 4500) {
      premio.replaceChildren(riga('b', titolo), testo);
      premio.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(() => { premio.hidden = true; }, ms);
    },
    // scelte: [{ testo, si, fai }]
    dialogo(nome, testo, scelte) {
      const card = document.createElement('div'), bottoni = document.createElement('div');
      for (const s of scelte) bottoni.append(Object.assign(document.createElement('button'), {
        type: 'button', textContent: s.testo, className: s.si ? 'si' : '',
        onclick: () => { velo.hidden = true; s.fai?.(); },
      }));
      card.append(riga('b', nome), riga('span', testo), bottoni);
      velo.replaceChildren(card);
      velo.hidden = false;
    },
    get aperto() { return !velo.hidden; },
    chiudi() { velo.hidden = true; },
    nascondi() { this.azione(null); this.secondo(null); this.pannello(null); velo.hidden = true; },
  };
}
